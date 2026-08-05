import type { Request, Response } from 'express';
import { pool, query } from '../../shared/config/db';
import { resolveExistingUserId } from '../../shared/utils/resolveUserId';

const SELECT = `
  SELECT r.*,
    cl.name AS client_name, cl.company_name AS client_company,
    cl.avatar_url AS client_avatar, cl.email AS client_email,
    cl.address AS client_address, cl.city AS client_city,
    cl.state AS client_state, cl.postal_code AS client_postal_code,
    cl.country AS client_country,
    cp.name AS project_name, cp.code AS project_code,
    u.name AS created_by_name
  FROM recurring_invoices r
  LEFT JOIN clients cl ON cl.id = r.client_id
  LEFT JOIN client_projects cp ON cp.id = r.project_id
  LEFT JOIN users u ON u.id = r.created_by
`;

const FREQUENCIES = new Set([
  'daily', 'weekly', 'bi-weekly', 'monthly', 'quarterly', 'half-yearly', 'annually',
]);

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

function parseFrequency(value: unknown): string {
  const f = String(value || 'daily').toLowerCase().replace(/\s+/g, '-');
  if (f === 'biweekly' || f === 'bi_weekly') return 'bi-weekly';
  if (f === 'half_yearly' || f === 'halfyearly') return 'half-yearly';
  if (f === 'yearly' || f === 'annual') return 'annually';
  return FREQUENCIES.has(f) ? f : 'daily';
}

function addFrequency(date: Date, frequency: string): Date {
  const d = new Date(date);
  switch (frequency) {
    case 'weekly':
      d.setDate(d.getDate() + 7);
      break;
    case 'bi-weekly':
      d.setDate(d.getDate() + 14);
      break;
    case 'monthly':
      d.setMonth(d.getMonth() + 1);
      break;
    case 'quarterly':
      d.setMonth(d.getMonth() + 3);
      break;
    case 'half-yearly':
      d.setMonth(d.getMonth() + 6);
      break;
    case 'annually':
      d.setFullYear(d.getFullYear() + 1);
      break;
    default:
      d.setDate(d.getDate() + 1);
  }
  return d;
}

function toDateStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function calcNextInvoiceDate(startDate: string, frequency: string, immediateStart: boolean): string {
  const start = new Date(`${startDate}T00:00:00`);
  if (Number.isNaN(start.getTime())) return startDate;
  if (immediateStart) return toDateStr(addFrequency(start, frequency));
  return toDateStr(addFrequency(start, frequency));
}

async function nextCode(): Promise<string> {
  const { rows } = await query(
    `SELECT COALESCE(MAX(CAST(NULLIF(regexp_replace(code, '\\D', '', 'g'), '') AS INTEGER)), 0) + 1 AS n
     FROM recurring_invoices`
  );
  return `REC#${String(Number(rows[0]?.n || 1)).padStart(3, '0')}`;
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

async function getItems(id: string | number) {
  const { rows } = await query(
    `SELECT it.*, t.name AS tax_name
     FROM recurring_invoice_items it
     LEFT JOIN taxes t ON t.id = it.tax_id
     WHERE it.recurring_invoice_id = $1
     ORDER BY it.sort_order, it.id`,
    [id]
  );
  return rows;
}

async function getFull(id: string | number) {
  const { rows } = await query(`${SELECT} WHERE r.id = $1`, [id]);
  if (!rows[0]) return null;
  const items = await getItems(id);
  return { ...rows[0], items };
}

async function replaceItems(
  client: { query: typeof query },
  recurringId: number,
  items: ReturnType<typeof computeTotals>['items']
) {
  await client.query('DELETE FROM recurring_invoice_items WHERE recurring_invoice_id = $1', [recurringId]);
  for (const item of items) {
    await client.query(
      `INSERT INTO recurring_invoice_items (
         recurring_invoice_id, product_id, item_name, description, quantity, unit_type,
         unit_price, tax_id, tax_percent, amount, file_name, file_url, sort_order
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        recurringId,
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

function parseTotalCount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  if (n === -1) return null; // infinite
  return Math.max(1, Math.floor(n));
}

export const getRecurringInvoices = async (req: Request, res: Response): Promise<void> => {
  const { search, from, to, client_id, status } = req.query;
  const clauses: string[] = ['1=1'];
  const params: unknown[] = [];
  let i = 1;

  if (search) {
    clauses.push(`(r.code ILIKE $${i} OR cl.name ILIKE $${i} OR cl.company_name ILIKE $${i} OR cp.name ILIKE $${i})`);
    params.push(`%${String(search)}%`);
    i += 1;
  }
  if (from) {
    clauses.push(`r.start_date >= $${i}`);
    params.push(String(from).slice(0, 10));
    i += 1;
  }
  if (to) {
    clauses.push(`r.start_date <= $${i}`);
    params.push(String(to).slice(0, 10));
    i += 1;
  }
  if (client_id && client_id !== 'all') {
    clauses.push(`r.client_id = $${i}`);
    params.push(Number(client_id));
    i += 1;
  }
  if (status && status !== 'all') {
    clauses.push(`LOWER(r.status) = LOWER($${i})`);
    params.push(String(status));
    i += 1;
  }

  const { rows } = await query(
    `${SELECT} WHERE ${clauses.join(' AND ')} ORDER BY r.id DESC`,
    params
  );
  res.json(rows);
};

export const getRecurringInvoice = async (req: Request, res: Response): Promise<void> => {
  const row = await getFull(req.params.id);
  if (!row) {
    res.status(404).json({ message: 'Recurring invoice not found' });
    return;
  }
  res.json(row);
};

export const createRecurringInvoice = async (req: Request, res: Response): Promise<void> => {
  const clientId = parseOptionalId(req.body?.client_id);
  if (!clientId) {
    res.status(400).json({ message: 'Client is required' });
    return;
  }
  const frequency = parseFrequency(req.body?.billing_frequency);
  const startDate = req.body?.start_date ? String(req.body.start_date).slice(0, 10) : toDateStr(new Date());
  const immediateStart = Boolean(req.body?.immediate_start);
  const totalCount = parseTotalCount(req.body?.total_count);
  const items = Array.isArray(req.body?.items) ? (req.body.items as ItemInput[]) : [];
  if (!items.length) {
    res.status(400).json({ message: 'Add at least one item' });
    return;
  }

  const totals = computeTotals(
    items,
    num(req.body?.discount_value),
    String(req.body?.discount_type || 'percent'),
    String(req.body?.calculate_tax || 'after_discount')
  );
  const nextInvoiceDate = calcNextInvoiceDate(startDate, frequency, immediateStart);
  const code = req.body?.code ? String(req.body.code).trim() : await nextCode();
  const createdBy = await resolveExistingUserId(req.user?.id);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO recurring_invoices (
         code, client_id, project_id, currency, calculate_tax, bank_account,
         client_can_stop, show_shipping_address, enable_auto_pay,
         billing_frequency, start_date, immediate_start, total_count, next_invoice_date,
         status, discount_value, discount_type, sub_total, tax_total, amount,
         billing_address, shipping_address, note_for_recipient, terms, created_by
       ) VALUES (
         $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25
       ) RETURNING id`,
      [
        code,
        clientId,
        parseOptionalId(req.body?.project_id),
        String(req.body?.currency || 'USD'),
        totals.calculate_tax,
        req.body?.bank_account ? String(req.body.bank_account) : null,
        req.body?.client_can_stop !== false,
        Boolean(req.body?.show_shipping_address),
        Boolean(req.body?.enable_auto_pay),
        frequency,
        startDate,
        immediateStart,
        totalCount,
        nextInvoiceDate,
        String(req.body?.status || 'active'),
        totals.discount_value,
        totals.discount_type,
        totals.sub_total,
        totals.tax_total,
        totals.amount,
        req.body?.billing_address || null,
        req.body?.shipping_address || null,
        req.body?.note_for_recipient || null,
        req.body?.terms || 'Thank you for your business.',
        createdBy,
      ]
    );
    await replaceItems(client, rows[0].id, totals.items);
    await client.query('COMMIT');
    res.status(201).json(await getFull(rows[0].id));
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateRecurringInvoice = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFull(req.params.id);
  if (!existing) {
    res.status(404).json({ message: 'Recurring invoice not found' });
    return;
  }
  const clientId = parseOptionalId(req.body?.client_id) || Number(existing.client_id);
  if (!clientId) {
    res.status(400).json({ message: 'Client is required' });
    return;
  }
  const frequency = parseFrequency(req.body?.billing_frequency ?? existing.billing_frequency);
  const startDate = req.body?.start_date
    ? String(req.body.start_date).slice(0, 10)
    : String(existing.start_date).slice(0, 10);
  const immediateStart = req.body?.immediate_start != null
    ? Boolean(req.body.immediate_start)
    : Boolean(existing.immediate_start);
  const totalCount = req.body?.total_count !== undefined
    ? parseTotalCount(req.body.total_count)
    : (existing.total_count as number | null);
  const items = Array.isArray(req.body?.items) ? (req.body.items as ItemInput[]) : (existing.items as ItemInput[]);
  if (!items.length) {
    res.status(400).json({ message: 'Add at least one item' });
    return;
  }

  const totals = computeTotals(
    items,
    num(req.body?.discount_value ?? existing.discount_value),
    String(req.body?.discount_type ?? existing.discount_type ?? 'percent'),
    String(req.body?.calculate_tax ?? existing.calculate_tax ?? 'after_discount')
  );
  const nextInvoiceDate = calcNextInvoiceDate(startDate, frequency, immediateStart);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE recurring_invoices SET
         client_id=$1, project_id=$2, currency=$3, calculate_tax=$4, bank_account=$5,
         client_can_stop=$6, show_shipping_address=$7, enable_auto_pay=$8,
         billing_frequency=$9, start_date=$10, immediate_start=$11, total_count=$12,
         next_invoice_date=$13, status=$14, discount_value=$15, discount_type=$16,
         sub_total=$17, tax_total=$18, amount=$19, billing_address=$20, shipping_address=$21,
         note_for_recipient=$22, terms=$23
       WHERE id=$24`,
      [
        clientId,
        parseOptionalId(req.body?.project_id),
        String(req.body?.currency || existing.currency || 'USD'),
        totals.calculate_tax,
        req.body?.bank_account != null ? String(req.body.bank_account) : existing.bank_account,
        req.body?.client_can_stop !== false,
        Boolean(req.body?.show_shipping_address ?? existing.show_shipping_address),
        Boolean(req.body?.enable_auto_pay ?? existing.enable_auto_pay),
        frequency,
        startDate,
        immediateStart,
        totalCount,
        nextInvoiceDate,
        String(req.body?.status || existing.status || 'active'),
        totals.discount_value,
        totals.discount_type,
        totals.sub_total,
        totals.tax_total,
        totals.amount,
        req.body?.billing_address ?? existing.billing_address,
        req.body?.shipping_address ?? existing.shipping_address,
        req.body?.note_for_recipient ?? existing.note_for_recipient,
        req.body?.terms ?? existing.terms ?? 'Thank you for your business.',
        req.params.id,
      ]
    );
    await replaceItems(client, Number(req.params.id), totals.items);
    await client.query('COMMIT');
    res.json(await getFull(req.params.id));
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const deleteRecurringInvoice = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query('DELETE FROM recurring_invoices WHERE id = $1', [req.params.id]);
  if (!rowCount) {
    res.status(404).json({ message: 'Recurring invoice not found' });
    return;
  }
  res.json({ message: 'Recurring invoice deleted' });
};

export const stopRecurringInvoice = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `UPDATE recurring_invoices SET status = 'stopped' WHERE id = $1 RETURNING id`,
    [req.params.id]
  );
  if (!rows.length) {
    res.status(404).json({ message: 'Recurring invoice not found' });
    return;
  }
  res.json(await getFull(rows[0].id));
};
