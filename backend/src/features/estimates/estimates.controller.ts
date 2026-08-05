import type { Request, Response } from 'express';
import { pool, query } from '../../shared/config/db';
import { createNotification } from '../../shared/notifications/notify';
import { resolveExistingUserId } from '../../shared/utils/resolveUserId';

const SELECT = `
  SELECT e.*,
    cl.name AS client_name, cl.email AS client_email, cl.mobile AS client_mobile,
    cl.office_phone AS client_office_phone, cl.company_name AS client_company,
    cl.avatar_url AS client_avatar, cl.address AS client_address,
    cl.city AS client_city, cl.state AS client_state, cl.postal_code AS client_postal_code,
    cl.country AS client_country,
    cp.name AS project_name,
    u.name AS created_by_name
  FROM estimates e
  LEFT JOIN clients cl ON cl.id = e.client_id
  LEFT JOIN client_projects cp ON cp.id = e.project_id
  LEFT JOIN users u ON u.id = e.created_by
`;

async function nextEstimateNo(): Promise<string> {
  const { rows } = await query(
    `SELECT COALESCE(MAX(CAST(NULLIF(regexp_replace(estimate_no, '\\D', '', 'g'), '') AS INTEGER)), 0) + 1 AS n
     FROM estimates`
  );
  const n = Number(rows[0]?.n || 1);
  return `EST#${String(n).padStart(3, '0')}`;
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
  item_selected?: boolean | string;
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
      item_selected: item.item_selected !== false && item.item_selected !== 'false',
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

async function getItems(estimateId: string | number) {
  const { rows } = await query(
    `SELECT i.*, t.name AS tax_name
     FROM estimate_items i
     LEFT JOIN taxes t ON t.id = i.tax_id
     WHERE i.estimate_id = $1
     ORDER BY i.sort_order, i.id`,
    [estimateId]
  );
  return rows;
}

async function getFullEstimate(id: string | number) {
  const { rows } = await query(`${SELECT} WHERE e.id = $1`, [id]);
  if (!rows[0]) return null;
  const items = await getItems(id);
  return { ...rows[0], items } as typeof rows[0] & { items: typeof items; title: string; status: string };
}

async function replaceItems(
  client: { query: typeof query },
  estimateId: number,
  items: ReturnType<typeof computeTotals>['items']
) {
  await client.query('DELETE FROM estimate_items WHERE estimate_id = $1', [estimateId]);
  for (const item of items) {
    await client.query(
      `INSERT INTO estimate_items (
        estimate_id, product_id, item_name, description, quantity, unit_type,
        unit_price, tax_id, tax_percent, amount, file_name, file_url, item_selected, sort_order
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [
        estimateId,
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
        item.item_selected !== false,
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
  return {
    client_id: parseOptionalId(body.client_id),
    project_id: parseOptionalId(body.project_id),
    currency: String(body.currency || 'USD'),
    estimate_date: body.estimate_date
      ? String(body.estimate_date).slice(0, 10)
      : new Date().toISOString().slice(0, 10),
    valid_till: body.valid_till ? String(body.valid_till).slice(0, 10) : null,
    status: String(body.status || 'Waiting'),
    description: body.description ? String(body.description) : null,
    note_for_recipient: body.note_for_recipient ? String(body.note_for_recipient) : null,
    terms: body.terms != null ? String(body.terms) : 'Thank you for your business.',
    title: String(body.title || '').trim(),
    estimate_no: body.estimate_no ? String(body.estimate_no).trim().toUpperCase() : '',
    ...totals,
  };
}

function moneyFmt(v: unknown) {
  return Number(v || 0).toFixed(2);
}

async function nextInvoiceNo(): Promise<string> {
  const { rows } = await query(
    `SELECT COALESCE(MAX(CAST(NULLIF(regexp_replace(invoice_no, '\\D', '', 'g'), '') AS INTEGER)), 0) + 1 AS n
     FROM invoices`
  );
  return `INV#${String(Number(rows[0]?.n || 1)).padStart(3, '0')}`;
}

export const getNextEstimateNumber = async (_req: Request, res: Response): Promise<void> => {
  const full = await nextEstimateNo();
  res.json({ prefix: 'EST#', suffix: full.replace(/^EST#/, ''), full });
};

export const getEstimates = async (req: Request, res: Response): Promise<void> => {
  const { search, from, to, client_id, status } = req.query;
  const where: string[] = [];
  const params: unknown[] = [];

  if (search) {
    params.push(`%${String(search)}%`);
    where.push(
      `(e.title ILIKE $${params.length} OR e.estimate_no ILIKE $${params.length} OR cl.name ILIKE $${params.length} OR cp.name ILIKE $${params.length})`
    );
  }
  if (from) {
    params.push(String(from));
    where.push(`e.estimate_date >= $${params.length}::timestamptz::date`);
  }
  if (to) {
    params.push(String(to));
    where.push(`e.estimate_date < $${params.length}::timestamptz::date`);
  }
  if (client_id && client_id !== 'all') {
    params.push(Number(client_id));
    where.push(`e.client_id = $${params.length}`);
  }
  if (status && status !== 'all') {
    params.push(String(status));
    where.push(`e.status = $${params.length}`);
  }

  const sql = `${SELECT}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY e.id DESC`;
  const { rows } = await query(sql, params);
  res.json(rows);
};

export const getEstimate = async (req: Request, res: Response): Promise<void> => {
  const estimate = await getFullEstimate(String(req.params.id));
  if (!estimate) {
    res.status(404).json({ message: 'Estimate not found' });
    return;
  }
  res.json(estimate);
};

export const createEstimate = async (req: Request, res: Response): Promise<void> => {
  const data = pickBody(req.body || {});
  if (!data.client_id) {
    res.status(400).json({ message: 'Client is required' });
    return;
  }
  if (!data.valid_till) {
    res.status(400).json({ message: 'Valid till date is required' });
    return;
  }

  const { rows: clientRows } = await query('SELECT id, name FROM clients WHERE id = $1', [data.client_id]);
  if (!clientRows.length) {
    res.status(400).json({ message: 'Selected client does not exist' });
    return;
  }
  if (data.project_id) {
    const { rows: projectRows } = await query('SELECT id FROM client_projects WHERE id = $1', [data.project_id]);
    if (!projectRows.length) {
      res.status(400).json({ message: 'Selected project does not exist' });
      return;
    }
  }

  const title = data.title || `Estimate - ${clientRows[0].name}`;
  const estimateNo = data.estimate_no || (await nextEstimateNo());

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const actorId = await resolveExistingUserId(req.user?.id);
    const { rows } = await client.query(
      `INSERT INTO estimates (
        estimate_no, title, client_id, project_id, amount, currency,
        estimate_date, valid_till, status, description, created_by,
        calculate_tax, discount_value, discount_type,
        sub_total, tax_total, note_for_recipient, terms
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
      RETURNING id`,
      [
        estimateNo,
        title,
        data.client_id,
        data.project_id,
        data.amount,
        data.currency,
        data.estimate_date,
        data.valid_till,
        data.status,
        data.description,
        actorId,
        data.calculate_tax,
        data.discount_value,
        data.discount_type,
        data.sub_total,
        data.tax_total,
        data.note_for_recipient,
        data.terms,
      ]
    );
    await replaceItems(client, rows[0].id, data.items);
    await client.query('COMMIT');
    res.status(201).json(await getFullEstimate(rows[0].id));
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateEstimate = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullEstimate(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Estimate not found' });
    return;
  }
  const data = pickBody(req.body || {});
  if (!data.client_id) {
    res.status(400).json({ message: 'Client is required' });
    return;
  }
  if (!data.valid_till) {
    res.status(400).json({ message: 'Valid till date is required' });
    return;
  }

  const title = data.title || existing.title;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE estimates SET
        title=$1, client_id=$2, project_id=$3, amount=$4, currency=$5,
        estimate_date=$6, valid_till=$7, status=$8, description=$9,
        calculate_tax=$10, discount_value=$11, discount_type=$12,
        sub_total=$13, tax_total=$14, note_for_recipient=$15, terms=$16
       WHERE id=$17`,
      [
        title,
        data.client_id,
        data.project_id,
        data.amount,
        data.currency,
        data.estimate_date,
        data.valid_till,
        data.status || existing.status,
        data.description,
        data.calculate_tax,
        data.discount_value,
        data.discount_type,
        data.sub_total,
        data.tax_total,
        data.note_for_recipient,
        data.terms,
        req.params.id,
      ]
    );
    await replaceItems(client, Number(req.params.id), data.items);
    await client.query('COMMIT');
    res.json(await getFullEstimate(String(req.params.id)));
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const deleteEstimate = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query('DELETE FROM estimates WHERE id = $1', [req.params.id]);
  if (!rowCount) {
    res.status(404).json({ message: 'Estimate not found' });
    return;
  }
  res.json({ message: 'Estimate deleted' });
};

export const sendEstimate = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullEstimate(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Estimate not found' });
    return;
  }
  await query(`UPDATE estimates SET is_sent = true, sent_at = now() WHERE id = $1`, [req.params.id]);
  const estimate = await getFullEstimate(String(req.params.id));
  await createNotification({
    userId: estimate?.created_by as number | null | undefined,
    actorId: req.user?.id,
    type: 'estimate_sent',
    title: 'Estimate sent',
    message: `Estimate ${estimate?.estimate_no || ''} was marked as sent.`,
    link: `/finance/estimates/${req.params.id}`,
    entityType: 'estimate',
    entityId: req.params.id,
  });
  const email = String(estimate?.client_email || '').trim();
  const subject = encodeURIComponent(`Estimate ${estimate?.estimate_no || ''}`);
  const body = encodeURIComponent(
    `Hello ${estimate?.client_name || ''},\n\nPlease find estimate ${estimate?.estimate_no} for ${moneyFmt(estimate?.amount)} ${estimate?.currency || ''}.\nValid till: ${estimate?.valid_till || '--'}\n\nThank you.`
  );
  res.json({
    ...estimate,
    mailto: email ? `mailto:${email}?subject=${subject}&body=${body}` : null,
    message: email ? `Estimate marked as sent to ${email}` : 'Estimate marked as sent (no client email found)',
  });
};

export const duplicateEstimate = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullEstimate(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Estimate not found' });
    return;
  }
  const estimateNo = await nextEstimateNo();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO estimates (
        estimate_no, title, client_id, project_id, amount, currency,
        estimate_date, valid_till, status, description, created_by,
        calculate_tax, discount_value, discount_type,
        sub_total, tax_total, note_for_recipient, terms, is_sent
      )
      SELECT $2, 'Copy of ' || title, client_id, project_id, amount, currency,
        CURRENT_DATE, valid_till, 'Waiting', description, $3,
        calculate_tax, discount_value, discount_type,
        sub_total, tax_total, note_for_recipient, terms, false
      FROM estimates WHERE id = $1
      RETURNING id`,
      [req.params.id, estimateNo, req.user?.id ?? null]
    );
    const newId = rows[0].id;
    await client.query(
      `INSERT INTO estimate_items (
        estimate_id, product_id, item_name, description, quantity, unit_type,
        unit_price, tax_id, tax_percent, amount, file_name, file_url, item_selected, sort_order
      )
      SELECT $2, product_id, item_name, description, quantity, unit_type,
        unit_price, tax_id, tax_percent, amount, file_name, file_url, item_selected, sort_order
      FROM estimate_items WHERE estimate_id = $1`,
      [req.params.id, newId]
    );
    await client.query('COMMIT');
    res.status(201).json(await getFullEstimate(newId));
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const createInvoiceFromEstimate = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullEstimate(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Estimate not found' });
    return;
  }
  if (existing.invoice_id) {
    const { rows } = await query('SELECT * FROM invoices WHERE id = $1', [existing.invoice_id]);
    res.status(400).json({ message: 'Invoice already created for this estimate', invoice: rows[0] || null });
    return;
  }

  const invoiceNo = await nextInvoiceNo();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO invoices (
        invoice_no, title, client_id, project_id, estimate_id, amount, paid, currency, status,
        invoice_date, due_date, calculate_tax, discount_value, discount_type,
        sub_total, tax_total, note_for_recipient, terms, notes, created_by
      ) VALUES (
        $1,$2,$3,$4,$5,$6,0,$7,'Unpaid',CURRENT_DATE,CURRENT_DATE + INTERVAL '15 days',
        $8,$9,$10,$11,$12,$13,$14,$15,$16
      ) RETURNING id`,
      [
        invoiceNo,
        `Invoice from ${existing.estimate_no}`,
        existing.client_id || null,
        existing.project_id || null,
        req.params.id,
        Number(existing.amount) || 0,
        existing.currency || 'USD',
        existing.calculate_tax || 'after_discount',
        Number(existing.discount_value) || 0,
        existing.discount_type || 'percent',
        Number(existing.sub_total) || 0,
        Number(existing.tax_total) || 0,
        existing.note_for_recipient || null,
        existing.terms || 'Thank you for your business.',
        `Created from estimate ${existing.estimate_no}`,
        req.user?.id ?? null,
      ]
    );
    const invoiceId = rows[0].id;
    await client.query(
      `INSERT INTO invoice_items (
        invoice_id, product_id, item_name, description, quantity, unit_type,
        unit_price, tax_id, tax_percent, amount, file_name, file_url, sort_order
      )
      SELECT $2, product_id, item_name, description, quantity, unit_type,
        unit_price, tax_id, tax_percent, amount, file_name, file_url, sort_order
      FROM estimate_items WHERE estimate_id = $1`,
      [req.params.id, invoiceId]
    );
    await client.query('UPDATE estimates SET invoice_id = $1 WHERE id = $2', [invoiceId, req.params.id]);
    await client.query('COMMIT');
    const { rows: invRows } = await query('SELECT * FROM invoices WHERE id = $1', [invoiceId]);
    res.status(201).json({
      invoice: invRows[0],
      estimate: await getFullEstimate(String(req.params.id)),
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const cancelEstimate = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullEstimate(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Estimate not found' });
    return;
  }
  await query(`UPDATE estimates SET status = 'Canceled' WHERE id = $1`, [req.params.id]);
  res.json(await getFullEstimate(String(req.params.id)));
};
