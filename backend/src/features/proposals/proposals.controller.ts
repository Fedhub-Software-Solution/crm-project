import type { Request, Response } from 'express';
import { pool, query } from '../../shared/config/db';
import { createNotification } from '../../shared/notifications/notify';
import { resolveExistingUserId } from '../../shared/utils/resolveUserId';

const SELECT = `
  SELECT p.*,
         lc.name AS contact_name,
         lc.email AS contact_email,
         lc.mobile AS contact_mobile,
         lc.office_phone AS contact_office_phone,
         lc.company_name AS contact_company,
         lc.address AS contact_address,
         lc.city AS contact_city,
         lc.state AS contact_state,
         lc.postal_code AS contact_postal_code,
         lc.country AS contact_country,
         d.name AS deal_name,
         u.name AS created_by_name
  FROM proposals p
  LEFT JOIN lead_contacts lc ON lc.id = p.lead_id
  LEFT JOIN deals d ON d.id = p.deal_id
  LEFT JOIN users u ON u.id = p.created_by
`;

async function nextProposalNo(): Promise<string> {
  const { rows } = await query(
    `SELECT COALESCE(MAX(CAST(NULLIF(regexp_replace(proposal_no, '\\D', '', 'g'), '') AS INTEGER)), 0) + 1 AS n
     FROM proposals`
  );
  const n = Number(rows[0]?.n || 1);
  return `PROP#${String(n).padStart(3, '0')}`;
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

async function getItems(proposalId: string | number) {
  const { rows } = await query(
    `SELECT i.*, t.name AS tax_name
     FROM proposal_items i
     LEFT JOIN taxes t ON t.id = i.tax_id
     WHERE i.proposal_id = $1
     ORDER BY i.sort_order, i.id`,
    [proposalId]
  );
  return rows;
}

async function getFullProposal(id: string | number) {
  const { rows } = await query(`${SELECT} WHERE p.id = $1`, [id]);
  if (!rows[0]) return null;
  const items = await getItems(id);
  return { ...rows[0], items } as typeof rows[0] & { items: typeof items; title: string; status: string };
}

async function replaceItems(
  client: { query: typeof query },
  proposalId: number,
  items: ReturnType<typeof computeTotals>['items']
) {
  await client.query('DELETE FROM proposal_items WHERE proposal_id = $1', [proposalId]);
  for (const item of items) {
    await client.query(
      `INSERT INTO proposal_items (
        proposal_id, product_id, item_name, description, quantity, unit_type,
        unit_price, tax_id, tax_percent, amount, file_name, file_url, sort_order
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        proposalId,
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
  return {
    lead_id: parseOptionalId(body.lead_id),
    deal_id: parseOptionalId(body.deal_id),
    currency: String(body.currency || 'USD'),
    proposal_date: body.proposal_date ? String(body.proposal_date).slice(0, 10) : new Date().toISOString().slice(0, 10),
    valid_till: body.valid_till ? String(body.valid_till).slice(0, 10) : null,
    status: String(body.status || 'Waiting'),
    description: body.description ? String(body.description) : null,
    require_signature: body.require_signature !== false && body.require_signature !== 'false',
    note_for_recipient: body.note_for_recipient ? String(body.note_for_recipient) : null,
    terms: body.terms != null ? String(body.terms) : 'Thank you for your business.',
    title: String(body.title || '').trim(),
    proposal_no: body.proposal_no ? String(body.proposal_no).trim().toUpperCase() : '',
    ...totals,
  };
}

export const getNextProposalNumber = async (_req: Request, res: Response): Promise<void> => {
  const full = await nextProposalNo();
  res.json({ prefix: 'PROP#', suffix: full.replace(/^PROP#/, ''), full });
};

export const getProposals = async (req: Request, res: Response): Promise<void> => {
  const { search, from, to, lead_id, status } = req.query;
  const where: string[] = [];
  const params: unknown[] = [];

  if (search) {
    params.push(`%${String(search)}%`);
    where.push(
      `(p.title ILIKE $${params.length} OR p.proposal_no ILIKE $${params.length} OR lc.name ILIKE $${params.length} OR d.name ILIKE $${params.length})`
    );
  }
  if (from) {
    params.push(String(from));
    where.push(`p.proposal_date >= $${params.length}::timestamptz::date`);
  }
  if (to) {
    params.push(String(to));
    where.push(`p.proposal_date < $${params.length}::timestamptz::date`);
  }
  if (lead_id && lead_id !== 'all') {
    params.push(Number(lead_id));
    where.push(`p.lead_id = $${params.length}`);
  }
  if (status && status !== 'all') {
    params.push(String(status));
    where.push(`p.status = $${params.length}`);
  }

  const sql = `${SELECT}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY p.id DESC`;
  const { rows } = await query(sql, params);
  res.json(rows);
};

export const getProposal = async (req: Request, res: Response): Promise<void> => {
  const proposal = await getFullProposal(String(req.params.id));
  if (!proposal) {
    res.status(404).json({ message: 'Proposal not found' });
    return;
  }
  res.json(proposal);
};

export const createProposal = async (req: Request, res: Response): Promise<void> => {
  const data = pickBody(req.body || {});
  if (!data.lead_id) {
    res.status(400).json({ message: 'Lead contact is required' });
    return;
  }
  if (!data.deal_id) {
    res.status(400).json({ message: 'Deal is required' });
    return;
  }
  if (!data.valid_till) {
    res.status(400).json({ message: 'Valid till date is required' });
    return;
  }

  const { rows: leadRows } = await query('SELECT id, name FROM lead_contacts WHERE id = $1', [data.lead_id]);
  if (!leadRows.length) {
    res.status(400).json({ message: 'Selected lead does not exist' });
    return;
  }
  const { rows: dealRows } = await query('SELECT id, name FROM deals WHERE id = $1', [data.deal_id]);
  if (!dealRows.length) {
    res.status(400).json({ message: 'Selected deal does not exist' });
    return;
  }

  const title = data.title || `Proposal - ${dealRows[0].name || leadRows[0].name}`;
  const proposalNo = data.proposal_no || (await nextProposalNo());

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const actorId = await resolveExistingUserId(req.user?.id);
    const { rows } = await client.query(
      `INSERT INTO proposals (
        proposal_no, title, lead_id, deal_id, amount, currency,
        proposal_date, valid_till, status, description, created_by,
        calculate_tax, require_signature, discount_value, discount_type,
        sub_total, tax_total, note_for_recipient, terms
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
      RETURNING id`,
      [
        proposalNo,
        title,
        data.lead_id,
        data.deal_id,
        data.amount,
        data.currency,
        data.proposal_date,
        data.valid_till,
        data.status,
        data.description,
        actorId,
        data.calculate_tax,
        data.require_signature,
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
    res.status(201).json(await getFullProposal(rows[0].id));
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateProposal = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullProposal(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Proposal not found' });
    return;
  }
  const data = pickBody(req.body || {});
  if (!data.lead_id) {
    res.status(400).json({ message: 'Lead contact is required' });
    return;
  }
  if (!data.deal_id) {
    res.status(400).json({ message: 'Deal is required' });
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
      `UPDATE proposals SET
        title=$1, lead_id=$2, deal_id=$3, amount=$4, currency=$5,
        proposal_date=$6, valid_till=$7, status=$8, description=$9,
        calculate_tax=$10, require_signature=$11, discount_value=$12, discount_type=$13,
        sub_total=$14, tax_total=$15, note_for_recipient=$16, terms=$17
       WHERE id=$18`,
      [
        title,
        data.lead_id,
        data.deal_id,
        data.amount,
        data.currency,
        data.proposal_date,
        data.valid_till,
        data.status || existing.status,
        data.description,
        data.calculate_tax,
        data.require_signature,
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
    res.json(await getFullProposal(String(req.params.id)));
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const deleteProposal = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query('DELETE FROM proposals WHERE id = $1', [req.params.id]);
  if (!rowCount) {
    res.status(404).json({ message: 'Proposal not found' });
    return;
  }
  res.json({ message: 'Proposal deleted' });
};

export const markProposalSent = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullProposal(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Proposal not found' });
    return;
  }
  await query(
    `UPDATE proposals SET is_sent = true, sent_at = COALESCE(sent_at, now()) WHERE id = $1`,
    [req.params.id]
  );
  const proposal = await getFullProposal(String(req.params.id));
  await createNotification({
    userId: proposal?.created_by as number | null | undefined,
    actorId: req.user?.id,
    type: 'proposal_sent',
    title: 'Proposal sent',
    message: `Proposal ${proposal?.proposal_no || ''} was marked as sent.`,
    link: `/finance/proposals/${req.params.id}`,
    entityType: 'proposal',
    entityId: req.params.id,
  });
  res.json(proposal);
};

export const sendProposal = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullProposal(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Proposal not found' });
    return;
  }
  await query(
    `UPDATE proposals SET is_sent = true, sent_at = now() WHERE id = $1`,
    [req.params.id]
  );
  const proposal = await getFullProposal(String(req.params.id));
  await createNotification({
    userId: proposal?.created_by as number | null | undefined,
    actorId: req.user?.id,
    type: 'proposal_sent',
    title: 'Proposal sent',
    message: `Proposal ${proposal?.proposal_no || ''} was marked as sent.`,
    link: `/finance/proposals/${req.params.id}`,
    entityType: 'proposal',
    entityId: req.params.id,
  });
  const email = String(proposal?.contact_email || '').trim();
  const subject = encodeURIComponent(`Proposal ${proposal?.proposal_no || ''}`);
  const body = encodeURIComponent(
    `Hello ${proposal?.contact_name || ''},\n\nPlease find proposal ${proposal?.proposal_no} for ${moneyFmt(proposal?.amount)} ${proposal?.currency || ''}.\nValid till: ${proposal?.valid_till || '--'}\n\nThank you.`
  );
  res.json({
    ...proposal,
    mailto: email ? `mailto:${email}?subject=${subject}&body=${body}` : null,
    message: email ? `Proposal marked as sent to ${email}` : 'Proposal marked as sent (no contact email found)',
  });
};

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

export const duplicateProposal = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullProposal(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Proposal not found' });
    return;
  }
  const proposalNo = await nextProposalNo();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO proposals (
        proposal_no, title, lead_id, deal_id, amount, currency,
        proposal_date, valid_till, status, description, created_by,
        calculate_tax, require_signature, discount_value, discount_type,
        sub_total, tax_total, note_for_recipient, terms, is_sent
      )
      SELECT $2, 'Copy of ' || title, lead_id, deal_id, amount, currency,
        CURRENT_DATE, valid_till, 'Waiting', description, $3,
        calculate_tax, require_signature, discount_value, discount_type,
        sub_total, tax_total, note_for_recipient, terms, false
      FROM proposals WHERE id = $1
      RETURNING id`,
      [req.params.id, proposalNo, req.user?.id ?? null]
    );
    const newId = rows[0].id;
    await client.query(
      `INSERT INTO proposal_items (
        proposal_id, product_id, item_name, description, quantity, unit_type,
        unit_price, tax_id, tax_percent, amount, file_name, file_url, sort_order
      )
      SELECT $2, product_id, item_name, description, quantity, unit_type,
        unit_price, tax_id, tax_percent, amount, file_name, file_url, sort_order
      FROM proposal_items WHERE proposal_id = $1`,
      [req.params.id, newId]
    );
    await client.query('COMMIT');
    res.status(201).json(await getFullProposal(newId));
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const createInvoiceFromProposal = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullProposal(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Proposal not found' });
    return;
  }
  if (existing.invoice_id) {
    const { rows } = await query('SELECT * FROM invoices WHERE id = $1', [existing.invoice_id]);
    res.status(400).json({ message: 'Invoice already created for this proposal', invoice: rows[0] || null });
    return;
  }

  let clientId: number | null = null;
  if (existing.contact_email) {
    const { rows } = await query('SELECT id FROM clients WHERE LOWER(email) = LOWER($1) LIMIT 1', [
      existing.contact_email,
    ]);
    clientId = rows[0]?.id || null;
  }
  if (!clientId && existing.contact_name) {
    const { rows } = await query('SELECT id FROM clients WHERE LOWER(name) = LOWER($1) LIMIT 1', [
      existing.contact_name,
    ]);
    clientId = rows[0]?.id || null;
  }

  const invoiceNo = await nextInvoiceNo();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO invoices (
        invoice_no, proposal_id, lead_id, deal_id, client_id, amount, currency,
        status, invoice_date, notes, created_by
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,'draft',CURRENT_DATE,$8,$9)
      RETURNING *`,
      [
        invoiceNo,
        req.params.id,
        existing.lead_id || null,
        existing.deal_id || null,
        clientId,
        Number(existing.amount) || 0,
        existing.currency || 'USD',
        `Created from proposal ${existing.proposal_no}`,
        req.user?.id ?? null,
      ]
    );
    await client.query('UPDATE proposals SET invoice_id = $1 WHERE id = $2', [rows[0].id, req.params.id]);
    await client.query('COMMIT');
    res.status(201).json({
      invoice: rows[0],
      proposal: await getFullProposal(String(req.params.id)),
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
