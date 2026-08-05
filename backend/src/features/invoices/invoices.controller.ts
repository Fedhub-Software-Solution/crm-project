import type { Request, Response } from 'express';
import { pool, query } from '../../shared/config/db';
import { createNotification } from '../../shared/notifications/notify';
import { resolveExistingUserId } from '../../shared/utils/resolveUserId';

const SELECT = `
  SELECT i.*,
    (COALESCE(i.amount, 0) - COALESCE(i.paid, 0)) AS unpaid,
    cl.name AS client_name, cl.email AS client_email, cl.mobile AS client_mobile,
    cl.office_phone AS client_office_phone, cl.company_name AS client_company,
    cl.avatar_url AS client_avatar, cl.address AS client_address,
    cl.city AS client_city, cl.state AS client_state, cl.postal_code AS client_postal_code,
    cl.country AS client_country,
    cp.name AS project_name, cp.code AS project_code,
    u.name AS created_by_name
  FROM invoices i
  LEFT JOIN clients cl ON cl.id = i.client_id
  LEFT JOIN client_projects cp ON cp.id = i.project_id
  LEFT JOIN users u ON u.id = i.created_by
`;

async function nextInvoiceNo(): Promise<string> {
  const { rows } = await query(
    `SELECT COALESCE(MAX(CAST(NULLIF(regexp_replace(invoice_no, '\\D', '', 'g'), '') AS INTEGER)), 0) + 1 AS n
     FROM invoices`
  );
  return `INV#${String(Number(rows[0]?.n || 1)).padStart(3, '0')}`;
}

function parseOptionalId(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

type ItemInput = {
  product_id?: number | string | null;
  item_name?: string;
  description?: string | null;
  quantity?: number | string;
  unit_type?: string;
  unit_price?: number | string;
  tax_id?: number | string | null;
  tax_percent?: number | string;
  amount?: number | string;
  file_name?: string | null;
  file_url?: string | null;
  sort_order?: number;
};

function computeTotals(
  items: ItemInput[],
  discountValue: number,
  discountType: string,
  calculateTax: string
) {
  const mapped = items.map((item, index) => {
    const quantity = Math.max(0, num(item.quantity, 1));
    const unitPrice = Math.max(0, num(item.unit_price));
    const taxPercent = Math.max(0, num(item.tax_percent));
    const line = quantity * unitPrice;
    return {
      ...item,
      item_name: String(item.item_name || '').trim() || 'Item',
      quantity,
      unit_price: unitPrice,
      tax_percent: taxPercent,
      line,
      sort_order: item.sort_order ?? index,
    };
  });

  const subTotal = mapped.reduce((sum, row) => sum + row.line, 0);
  const discount =
    discountType === 'fixed'
      ? Math.min(subTotal, Math.max(0, discountValue))
      : Math.min(subTotal, (subTotal * Math.max(0, discountValue)) / 100);

  let taxTotal = 0;
  const withAmounts = mapped.map((row) => {
    let taxable = row.line;
    if (calculateTax === 'after_discount' && subTotal > 0) {
      taxable = row.line - (discount * row.line) / subTotal;
    }
    const taxAmount = (taxable * row.tax_percent) / 100;
    taxTotal += taxAmount;
    const amount =
      calculateTax === 'before_discount'
        ? row.line + (row.line * row.tax_percent) / 100
        : taxable + taxAmount;
    return { ...row, amount: Math.round(amount * 100) / 100 };
  });

  if (calculateTax === 'before_discount') {
    taxTotal = mapped.reduce((sum, row) => sum + (row.line * row.tax_percent) / 100, 0);
  }

  const total =
    calculateTax === 'before_discount'
      ? subTotal + taxTotal - discount
      : subTotal - discount + taxTotal;

  return {
    items: withAmounts,
    sub_total: Math.round(subTotal * 100) / 100,
    tax_total: Math.round(taxTotal * 100) / 100,
    amount: Math.round(Math.max(0, total) * 100) / 100,
    discount_value: discountValue,
    discount_type: discountType === 'fixed' ? 'fixed' : 'percent',
    calculate_tax: calculateTax === 'before_discount' ? 'before_discount' : 'after_discount',
  };
}

function deriveStatus(amount: number, paid: number, paymentReceived: boolean, requested?: string) {
  if (requested) {
    const s = String(requested).trim();
    if (s) return s;
  }
  if (paymentReceived || paid >= amount && amount > 0) return 'Paid';
  if (paid > 0 && paid < amount) return 'Partial';
  return 'Unpaid';
}

async function getItems(invoiceId: string | number) {
  const { rows } = await query(
    `SELECT it.*, t.name AS tax_name
     FROM invoice_items it
     LEFT JOIN taxes t ON t.id = it.tax_id
     WHERE it.invoice_id = $1
     ORDER BY it.sort_order, it.id`,
    [invoiceId]
  );
  return rows;
}

async function getFullInvoice(id: string | number) {
  const { rows } = await query(`${SELECT} WHERE i.id = $1`, [id]);
  if (!rows[0]) return null;
  const items = await getItems(id);
  return { ...rows[0], items } as typeof rows[0] & { items: typeof items };
}

async function replaceItems(
  client: { query: typeof query },
  invoiceId: number,
  items: ReturnType<typeof computeTotals>['items']
) {
  await client.query('DELETE FROM invoice_items WHERE invoice_id = $1', [invoiceId]);
  for (const item of items) {
    await client.query(
      `INSERT INTO invoice_items (
        invoice_id, product_id, item_name, description, quantity, unit_type,
        unit_price, tax_id, tax_percent, amount, file_name, file_url, sort_order
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        invoiceId,
        parseOptionalId(item.product_id),
        item.item_name,
        item.description || null,
        item.quantity,
        item.unit_type || 'Pcs',
        item.unit_price,
        parseOptionalId(item.tax_id),
        item.tax_percent,
        item.amount,
        item.file_name || null,
        item.file_url || null,
        item.sort_order,
      ]
    );
  }
}

function pickBody(body: Record<string, unknown>) {
  const items = Array.isArray(body.items) ? (body.items as ItemInput[]) : [];
  const discountValue = num(body.discount_value);
  const discountType = String(body.discount_type || 'percent');
  const calculateTax = String(body.calculate_tax || 'after_discount');
  const totals = computeTotals(items, discountValue, discountType, calculateTax);
  const paid = Math.max(0, num(body.paid));
  const paymentReceived = body.payment_received === true || body.payment_received === 'true';
  const effectivePaid = paymentReceived && paid <= 0 ? totals.amount : paid;

  return {
    client_id: parseOptionalId(body.client_id),
    project_id: parseOptionalId(body.project_id),
    estimate_id: parseOptionalId(body.estimate_id),
    proposal_id: parseOptionalId(body.proposal_id),
    currency: String(body.currency || 'USD'),
    invoice_date: body.invoice_date
      ? String(body.invoice_date).slice(0, 10)
      : new Date().toISOString().slice(0, 10),
    due_date: body.due_date ? String(body.due_date).slice(0, 10) : null,
    code: body.code != null ? String(body.code).trim() : null,
    title: String(body.title || '').trim(),
    invoice_no: body.invoice_no ? String(body.invoice_no).trim().toUpperCase() : '',
    exchange_rate: Math.max(0, num(body.exchange_rate, 1)) || 1,
    bank_account: body.bank_account != null ? String(body.bank_account) : null,
    payment_details: body.payment_details != null ? String(body.payment_details) : null,
    billing_address: body.billing_address != null ? String(body.billing_address) : null,
    shipping_address: body.shipping_address != null ? String(body.shipping_address) : null,
    generated_by: body.generated_by != null ? String(body.generated_by) : 'FedHub CRM',
    note_for_recipient: body.note_for_recipient ? String(body.note_for_recipient) : null,
    terms: body.terms != null ? String(body.terms) : 'Thank you for your business.',
    notes: body.notes != null ? String(body.notes) : null,
    payment_received: paymentReceived,
    use_custom_reminder: body.use_custom_reminder === true || body.use_custom_reminder === 'true',
    attachment_name: body.attachment_name != null ? String(body.attachment_name) : null,
    attachment_url: body.attachment_url != null ? String(body.attachment_url) : null,
    paid: effectivePaid,
    status: deriveStatus(totals.amount, effectivePaid, paymentReceived, body.status ? String(body.status) : undefined),
    ...totals,
  };
}

function moneyFmt(v: unknown) {
  return Number(v || 0).toFixed(2);
}

function defaultDueDate(invoiceDate: string) {
  const d = new Date(invoiceDate);
  if (Number.isNaN(d.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + 15);
    return fallback.toISOString().slice(0, 10);
  }
  d.setDate(d.getDate() + 15);
  return d.toISOString().slice(0, 10);
}

export const getNextInvoiceNumber = async (_req: Request, res: Response): Promise<void> => {
  const full = await nextInvoiceNo();
  res.json({ prefix: 'INV#', suffix: full.replace(/^INV#/, ''), full });
};

export const getTimelogPreview = async (req: Request, res: Response): Promise<void> => {
  const projectId = parseOptionalId(req.query.project_id);
  const from = req.query.from ? String(req.query.from).slice(0, 10) : '';
  const to = req.query.to ? String(req.query.to).slice(0, 10) : '';
  if (!projectId) {
    res.status(400).json({ message: 'Project is required' });
    return;
  }
  if (!from || !to) {
    res.status(400).json({ message: 'Time log from and to dates are required' });
    return;
  }
  if (from > to) {
    res.status(400).json({ message: 'Time log from must be on or before to' });
    return;
  }

  const { rows: projectRows } = await query(
    `SELECT p.id, p.name, p.code, p.client_id,
            cl.name AS client_name, cl.company_name AS client_company,
            cl.address, cl.city, cl.state, cl.postal_code, cl.country
     FROM client_projects p
     LEFT JOIN clients cl ON cl.id = p.client_id
     WHERE p.id = $1`,
    [projectId]
  );
  if (!projectRows.length) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }

  const { rows } = await query(
    `SELECT t.id AS task_id,
            t.title AS task_title,
            t.code AS task_code,
            COALESCE(SUM(ts.minutes), 0)::int AS total_minutes,
            COALESCE(AVG(NULLIF(pm.hourly_rate, 0)), 0)::float AS hourly_rate
     FROM task_timesheets ts
     INNER JOIN project_tasks t ON t.id = ts.task_id
     LEFT JOIN project_members pm
       ON pm.project_id = t.project_id AND pm.user_id = ts.user_id
     WHERE t.project_id = $1
       AND ts.is_running = false
       AND ts.minutes > 0
       AND (ts.started_at AT TIME ZONE 'UTC')::date >= $2::date
       AND COALESCE((ts.ended_at AT TIME ZONE 'UTC')::date, (ts.started_at AT TIME ZONE 'UTC')::date) <= $3::date
     GROUP BY t.id, t.title, t.code
     HAVING COALESCE(SUM(ts.minutes), 0) > 0
     ORDER BY t.id ASC`,
    [projectId, from, to]
  );

  const items = rows.map((row) => {
    const minutes = Number(row.total_minutes || 0);
    const hours = Math.round((minutes / 60) * 1000) / 1000;
    const rate = Math.round(Number(row.hourly_rate || 0) * 100) / 100;
    const amount = Math.round(hours * rate * 100) / 100;
    const code = row.task_code ? `${row.task_code} — ` : '';
    return {
      task_id: row.task_id,
      item_name: `${code}${row.task_title}`,
      description: `${hours} hour(s) logged (${minutes} minutes)`,
      quantity: hours,
      unit_type: 'Hrs',
      unit_price: rate,
      amount,
      total_minutes: minutes,
    };
  });

  const project = projectRows[0];
  res.json({
    project: {
      id: project.id,
      name: project.name,
      code: project.code,
      client_id: project.client_id,
      client_name: project.client_name,
      client_company: project.client_company,
    },
    from,
    to,
    items,
    total_minutes: items.reduce((sum: number, i: { total_minutes: number }) => sum + i.total_minutes, 0),
    total_hours: Math.round((items.reduce((sum: number, i: { total_minutes: number }) => sum + i.total_minutes, 0) / 60) * 1000) / 1000,
  });
};

export const getInvoices = async (req: Request, res: Response): Promise<void> => {
  const { search, from, to, client_id, status } = req.query;
  const where: string[] = [];
  const params: unknown[] = [];

  if (search) {
    params.push(`%${String(search)}%`);
    where.push(
      `(i.invoice_no ILIKE $${params.length} OR i.code ILIKE $${params.length} OR i.title ILIKE $${params.length} OR cl.name ILIKE $${params.length} OR cp.name ILIKE $${params.length})`
    );
  }
  if (from) {
    params.push(String(from));
    where.push(`i.invoice_date >= $${params.length}::timestamptz::date`);
  }
  if (to) {
    params.push(String(to));
    where.push(`i.invoice_date < $${params.length}::timestamptz::date`);
  }
  if (client_id && client_id !== 'all') {
    params.push(Number(client_id));
    where.push(`i.client_id = $${params.length}`);
  }
  if (status && status !== 'all') {
    params.push(String(status));
    where.push(`i.status = $${params.length}`);
  }

  const sql = `${SELECT}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY i.id DESC`;
  const { rows } = await query(sql, params);
  res.json(rows);
};

export const getInvoice = async (req: Request, res: Response): Promise<void> => {
  const invoice = await getFullInvoice(String(req.params.id));
  if (!invoice) {
    res.status(404).json({ message: 'Invoice not found' });
    return;
  }
  res.json(invoice);
};

export const createInvoice = async (req: Request, res: Response): Promise<void> => {
  const data = pickBody(req.body || {});
  if (!data.client_id) {
    res.status(400).json({ message: 'Client is required' });
    return;
  }

  const { rows: clientRows } = await query(
    'SELECT id, name, address, city, state, postal_code, country FROM clients WHERE id = $1',
    [data.client_id]
  );
  if (!clientRows.length) {
    res.status(400).json({ message: 'Selected client does not exist' });
    return;
  }

  let code = data.code;
  if (data.project_id) {
    const { rows: projectRows } = await query(
      'SELECT id, code FROM client_projects WHERE id = $1',
      [data.project_id]
    );
    if (!projectRows.length) {
      res.status(400).json({ message: 'Selected project does not exist' });
      return;
    }
    if (!code) code = projectRows[0].code || null;
  }

  const billing =
    data.billing_address ||
    [clientRows[0].address, [clientRows[0].city, clientRows[0].state, clientRows[0].postal_code].filter(Boolean).join(', '), clientRows[0].country]
      .filter(Boolean)
      .join('\n');

  const title = data.title || `Invoice - ${clientRows[0].name}`;
  const invoiceNo = data.invoice_no || (await nextInvoiceNo());
  const dueDate = data.due_date || defaultDueDate(data.invoice_date);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const actorId = await resolveExistingUserId(req.user?.id);
    const { rows } = await client.query(
      `INSERT INTO invoices (
        invoice_no, code, title, client_id, project_id, estimate_id, proposal_id,
        amount, paid, currency, status, invoice_date, due_date,
        calculate_tax, discount_value, discount_type, sub_total, tax_total,
        exchange_rate, bank_account, payment_details, billing_address, shipping_address,
        generated_by, note_for_recipient, terms, notes, payment_received,
        use_custom_reminder, attachment_name, attachment_url, created_by
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32
      ) RETURNING id`,
      [
        invoiceNo,
        code,
        title,
        data.client_id,
        data.project_id,
        data.estimate_id,
        data.proposal_id,
        data.amount,
        data.paid,
        data.currency,
        data.status,
        data.invoice_date,
        dueDate,
        data.calculate_tax,
        data.discount_value,
        data.discount_type,
        data.sub_total,
        data.tax_total,
        data.exchange_rate,
        data.bank_account,
        data.payment_details,
        billing,
        data.shipping_address,
        data.generated_by,
        data.note_for_recipient,
        data.terms,
        data.notes,
        data.payment_received,
        data.use_custom_reminder,
        data.attachment_name,
        data.attachment_url,
        actorId,
      ]
    );
    await replaceItems(client, rows[0].id, data.items);
    await client.query('COMMIT');
    res.status(201).json(await getFullInvoice(rows[0].id));
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateInvoice = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullInvoice(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Invoice not found' });
    return;
  }
  const data = pickBody(req.body || {});
  if (!data.client_id) {
    res.status(400).json({ message: 'Client is required' });
    return;
  }

  let code = data.code;
  if (data.project_id && !code) {
    const { rows: projectRows } = await query('SELECT code FROM client_projects WHERE id = $1', [data.project_id]);
    code = projectRows[0]?.code || existing.code || null;
  }

  const title = data.title || existing.title;
  const dueDate = data.due_date || existing.due_date || defaultDueDate(data.invoice_date);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE invoices SET
        code=$1, title=$2, client_id=$3, project_id=$4, amount=$5, paid=$6, currency=$7,
        status=$8, invoice_date=$9, due_date=$10, calculate_tax=$11, discount_value=$12,
        discount_type=$13, sub_total=$14, tax_total=$15, exchange_rate=$16,
        bank_account=$17, payment_details=$18, billing_address=$19, shipping_address=$20,
        generated_by=$21, note_for_recipient=$22, terms=$23, notes=$24,
        payment_received=$25, use_custom_reminder=$26, attachment_name=$27, attachment_url=$28
       WHERE id=$29`,
      [
        code ?? existing.code,
        title,
        data.client_id,
        data.project_id,
        data.amount,
        data.paid,
        data.currency,
        data.status || existing.status,
        data.invoice_date,
        dueDate,
        data.calculate_tax,
        data.discount_value,
        data.discount_type,
        data.sub_total,
        data.tax_total,
        data.exchange_rate,
        data.bank_account,
        data.payment_details,
        data.billing_address ?? existing.billing_address,
        data.shipping_address,
        data.generated_by,
        data.note_for_recipient,
        data.terms,
        data.notes,
        data.payment_received,
        data.use_custom_reminder,
        data.attachment_name,
        data.attachment_url,
        req.params.id,
      ]
    );
    await replaceItems(client, Number(req.params.id), data.items);
    await client.query('COMMIT');
    res.json(await getFullInvoice(String(req.params.id)));
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const deleteInvoice = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query('DELETE FROM invoices WHERE id = $1', [req.params.id]);
  if (!rowCount) {
    res.status(404).json({ message: 'Invoice not found' });
    return;
  }
  res.json({ message: 'Invoice deleted' });
};

export const sendInvoice = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullInvoice(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Invoice not found' });
    return;
  }
  await query(`UPDATE invoices SET is_sent = true, sent_at = now() WHERE id = $1`, [req.params.id]);
  const invoice = await getFullInvoice(String(req.params.id));
  await createNotification({
    userId: invoice?.created_by as number | null | undefined,
    actorId: req.user?.id,
    type: 'invoice_sent',
    title: 'Invoice sent',
    message: `Invoice ${invoice?.invoice_no || ''} was marked as sent.`,
    link: `/finance/invoices/${req.params.id}`,
    entityType: 'invoice',
    entityId: req.params.id,
  });
  const email = String(invoice?.client_email || '').trim();
  const subject = encodeURIComponent(`Invoice ${invoice?.invoice_no || ''}`);
  const body = encodeURIComponent(
    `Hello ${invoice?.client_name || ''},\n\nPlease find invoice ${invoice?.invoice_no} for ${moneyFmt(invoice?.amount)} ${invoice?.currency || ''}.\nDue date: ${invoice?.due_date || '--'}\n\nThank you.`
  );
  res.json({
    ...invoice,
    mailto: email ? `mailto:${email}?subject=${subject}&body=${body}` : null,
    message: email ? `Invoice marked as sent to ${email}` : 'Invoice marked as sent (no client email found)',
  });
};

export const duplicateInvoice = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullInvoice(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Invoice not found' });
    return;
  }
  const invoiceNo = await nextInvoiceNo();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO invoices (
        invoice_no, code, title, client_id, project_id, amount, paid, currency, status,
        invoice_date, due_date, calculate_tax, discount_value, discount_type,
        sub_total, tax_total, exchange_rate, bank_account, payment_details,
        billing_address, shipping_address, generated_by, note_for_recipient, terms,
        notes, payment_received, use_custom_reminder, created_by, is_sent
      )
      SELECT $2, code, 'Copy of ' || COALESCE(title, invoice_no), client_id, project_id, amount, 0, currency, 'Unpaid',
        CURRENT_DATE, CURRENT_DATE + INTERVAL '15 days', calculate_tax, discount_value, discount_type,
        sub_total, tax_total, exchange_rate, bank_account, payment_details,
        billing_address, shipping_address, generated_by, note_for_recipient, terms,
        notes, false, use_custom_reminder, $3, false
      FROM invoices WHERE id = $1
      RETURNING id`,
      [req.params.id, invoiceNo, req.user?.id ?? null]
    );
    const newId = rows[0].id;
    await client.query(
      `INSERT INTO invoice_items (
        invoice_id, product_id, item_name, description, quantity, unit_type,
        unit_price, tax_id, tax_percent, amount, file_name, file_url, sort_order
      )
      SELECT $2, product_id, item_name, description, quantity, unit_type,
        unit_price, tax_id, tax_percent, amount, file_name, file_url, sort_order
      FROM invoice_items WHERE invoice_id = $1`,
      [req.params.id, newId]
    );
    await client.query('COMMIT');
    res.status(201).json(await getFullInvoice(newId));
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateShippingAddress = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullInvoice(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Invoice not found' });
    return;
  }
  const shipping = req.body?.shipping_address != null ? String(req.body.shipping_address) : '';
  await query(`UPDATE invoices SET shipping_address = $1 WHERE id = $2`, [shipping || null, req.params.id]);
  res.json(await getFullInvoice(String(req.params.id)));
};

export const uploadInvoiceFile = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullInvoice(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Invoice not found' });
    return;
  }
  const attachment_name = req.body?.attachment_name != null ? String(req.body.attachment_name) : null;
  const attachment_url = req.body?.attachment_url != null ? String(req.body.attachment_url) : null;
  await query(
    `UPDATE invoices SET attachment_name = $1, attachment_url = $2 WHERE id = $3`,
    [attachment_name, attachment_url, req.params.id]
  );
  res.json(await getFullInvoice(String(req.params.id)));
};
