import type { Request, Response } from 'express';
import { pool, query } from '../../shared/config/db';
import { createNotification } from '../../shared/notifications/notify';
import { resolveExistingUserId } from '../../shared/utils/resolveUserId';

const SELECT = `
  SELECT p.*,
    cl.name AS client_name, cl.company_name AS client_company, cl.avatar_url AS client_avatar,
    cp.name AS project_name, cp.code AS project_code,
    inv.invoice_no, inv.amount AS invoice_amount, inv.paid AS invoice_paid,
    (COALESCE(inv.amount, 0) - COALESCE(inv.paid, 0)) AS invoice_unpaid,
    u.name AS created_by_name
  FROM payments p
  LEFT JOIN clients cl ON cl.id = p.client_id
  LEFT JOIN client_projects cp ON cp.id = p.project_id
  LEFT JOIN invoices inv ON inv.id = p.invoice_id
  LEFT JOIN users u ON u.id = p.created_by
`;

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

async function syncInvoicePaid(client: { query: typeof query }, invoiceId: number | null) {
  if (!invoiceId) return;
  const { rows } = await client.query(
    `SELECT COALESCE(SUM(amount), 0)::float AS paid FROM payments WHERE invoice_id = $1`,
    [invoiceId]
  );
  const paid = Number(rows[0]?.paid || 0);
  const { rows: invRows } = await client.query(
    `SELECT amount FROM invoices WHERE id = $1`,
    [invoiceId]
  );
  if (!invRows.length) return;
  const amount = Number(invRows[0].amount || 0);
  let status = 'Unpaid';
  if (paid >= amount && amount > 0) status = 'Paid';
  else if (paid > 0) status = 'Partial';
  await client.query(
    `UPDATE invoices SET paid = $1, status = $2, payment_received = $3 WHERE id = $4`,
    [Math.round(paid * 100) / 100, status, status === 'Paid', invoiceId]
  );
}

async function getFullPayment(id: string | number) {
  const { rows } = await query(`${SELECT} WHERE p.id = $1`, [id]);
  return rows[0] || null;
}

function pickBody(body: Record<string, unknown>) {
  return {
    project_id: parseOptionalId(body.project_id),
    invoice_id: parseOptionalId(body.invoice_id),
    client_id: parseOptionalId(body.client_id),
    order_no: body.order_no != null ? String(body.order_no).trim() || null : null,
    amount: Math.max(0, num(body.amount)),
    currency: String(body.currency || 'USD'),
    exchange_rate: Math.max(0, num(body.exchange_rate, 1)) || 1,
    paid_on: body.paid_on
      ? String(body.paid_on).slice(0, 10)
      : new Date().toISOString().slice(0, 10),
    transaction_id: body.transaction_id != null ? String(body.transaction_id).trim() || null : null,
    payment_gateway: body.payment_gateway != null ? String(body.payment_gateway).trim() || null : null,
    bank_account: body.bank_account != null ? String(body.bank_account).trim() || null : null,
    receipt_name: body.receipt_name != null ? String(body.receipt_name) : null,
    receipt_url: body.receipt_url != null ? String(body.receipt_url) : null,
    remark: body.remark != null ? String(body.remark) : null,
    status: String(body.status || 'Complete').trim() || 'Complete',
    code: body.code != null ? String(body.code).trim() || null : null,
  };
}

async function resolveLinks(data: ReturnType<typeof pickBody>) {
  let clientId = data.client_id;
  let projectId = data.project_id;
  let code = data.code;

  if (data.invoice_id) {
    const { rows } = await query(
      `SELECT id, client_id, project_id, code, invoice_no, amount, paid
       FROM invoices WHERE id = $1`,
      [data.invoice_id]
    );
    if (!rows.length) throw Object.assign(new Error('Selected invoice does not exist'), { status: 400 });
    clientId = clientId || rows[0].client_id;
    projectId = projectId || rows[0].project_id;
    code = code || rows[0].code || null;
  }

  if (projectId) {
    const { rows } = await query(
      `SELECT id, client_id, code FROM client_projects WHERE id = $1`,
      [projectId]
    );
    if (!rows.length) throw Object.assign(new Error('Selected project does not exist'), { status: 400 });
    clientId = clientId || rows[0].client_id;
    code = code || rows[0].code || null;
  }

  if (clientId) {
    const { rows } = await query('SELECT id FROM clients WHERE id = $1', [clientId]);
    if (!rows.length) throw Object.assign(new Error('Selected client does not exist'), { status: 400 });
  }

  return { ...data, client_id: clientId, project_id: projectId, code };
}

export const getPayments = async (req: Request, res: Response): Promise<void> => {
  const { search, from, to, client_id, status } = req.query;
  const where: string[] = [];
  const params: unknown[] = [];

  if (search) {
    params.push(`%${String(search)}%`);
    where.push(
      `(p.code ILIKE $${params.length} OR inv.invoice_no ILIKE $${params.length} OR cl.name ILIKE $${params.length} OR cp.name ILIKE $${params.length} OR p.transaction_id ILIKE $${params.length})`
    );
  }
  if (from) {
    params.push(String(from));
    where.push(`p.paid_on >= $${params.length}::timestamptz::date`);
  }
  if (to) {
    params.push(String(to));
    where.push(`p.paid_on < $${params.length}::timestamptz::date`);
  }
  if (client_id && client_id !== 'all') {
    params.push(Number(client_id));
    where.push(`p.client_id = $${params.length}`);
  }
  if (status && status !== 'all') {
    params.push(String(status));
    where.push(`p.status = $${params.length}`);
  }

  const sql = `${SELECT}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY p.id DESC`;
  const { rows } = await query(sql, params);
  res.json(rows);
};

export const getPayment = async (req: Request, res: Response): Promise<void> => {
  const payment = await getFullPayment(String(req.params.id));
  if (!payment) {
    res.status(404).json({ message: 'Payment not found' });
    return;
  }
  res.json(payment);
};

export const createPayment = async (req: Request, res: Response): Promise<void> => {
  try {
    const data = await resolveLinks(pickBody(req.body || {}));
    if (data.amount <= 0) {
      res.status(400).json({ message: 'Amount is required' });
      return;
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const actorId = await resolveExistingUserId(req.user?.id);
      const { rows } = await client.query(
        `INSERT INTO payments (
          code, client_id, project_id, invoice_id, order_no, amount, currency, exchange_rate,
          paid_on, transaction_id, payment_gateway, bank_account, receipt_name, receipt_url,
          remark, status, created_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
        RETURNING id`,
        [
          data.code,
          data.client_id,
          data.project_id,
          data.invoice_id,
          data.order_no,
          data.amount,
          data.currency,
          data.exchange_rate,
          data.paid_on,
          data.transaction_id,
          data.payment_gateway,
          data.bank_account,
          data.receipt_name,
          data.receipt_url,
          data.remark,
          data.status,
          actorId,
        ]
      );
      await syncInvoicePaid(client, data.invoice_id);
      await client.query('COMMIT');
      const payment = await getFullPayment(rows[0].id);
      if (data.invoice_id) {
        const { rows: invRows } = await query(
          'SELECT id, invoice_no, created_by FROM invoices WHERE id = $1',
          [data.invoice_id]
        );
        await createNotification({
          userId: invRows[0]?.created_by,
          actorId: req.user?.id,
          type: 'payment_recorded',
          title: 'Payment recorded',
          message: `Payment of ${data.amount} recorded for invoice ${invRows[0]?.invoice_no || ''}.`,
          link: `/finance/payments/${rows[0].id}`,
          entityType: 'payment',
          entityId: rows[0].id,
        });
      }
      res.status(201).json(payment);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err: unknown) {
    const status = err && typeof err === 'object' && 'status' in err ? Number((err as { status: number }).status) : 500;
    if (status === 400) {
      res.status(400).json({ message: err instanceof Error ? err.message : 'Invalid payment' });
      return;
    }
    throw err;
  }
};

export const updatePayment = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullPayment(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Payment not found' });
    return;
  }

  try {
    const data = await resolveLinks(pickBody(req.body || {}));
    if (data.amount <= 0) {
      res.status(400).json({ message: 'Amount is required' });
      return;
    }

    const oldInvoiceId = existing.invoice_id ? Number(existing.invoice_id) : null;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `UPDATE payments SET
          code=$1, client_id=$2, project_id=$3, invoice_id=$4, order_no=$5, amount=$6,
          currency=$7, exchange_rate=$8, paid_on=$9, transaction_id=$10, payment_gateway=$11,
          bank_account=$12, receipt_name=$13, receipt_url=$14, remark=$15, status=$16
         WHERE id=$17`,
        [
          data.code ?? existing.code,
          data.client_id,
          data.project_id,
          data.invoice_id,
          data.order_no,
          data.amount,
          data.currency,
          data.exchange_rate,
          data.paid_on,
          data.transaction_id,
          data.payment_gateway,
          data.bank_account,
          data.receipt_name,
          data.receipt_url,
          data.remark,
          data.status || existing.status,
          req.params.id,
        ]
      );
      await syncInvoicePaid(client, data.invoice_id);
      if (oldInvoiceId && oldInvoiceId !== data.invoice_id) {
        await syncInvoicePaid(client, oldInvoiceId);
      }
      await client.query('COMMIT');
      res.json(await getFullPayment(String(req.params.id)));
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err: unknown) {
    const status = err && typeof err === 'object' && 'status' in err ? Number((err as { status: number }).status) : 500;
    if (status === 400) {
      res.status(400).json({ message: err instanceof Error ? err.message : 'Invalid payment' });
      return;
    }
    throw err;
  }
};

export const deletePayment = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFullPayment(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Payment not found' });
    return;
  }
  const invoiceId = existing.invoice_id ? Number(existing.invoice_id) : null;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM payments WHERE id = $1', [req.params.id]);
    await syncInvoicePaid(client, invoiceId);
    await client.query('COMMIT');
    res.json({ message: 'Payment deleted' });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const createBulkPayments = async (req: Request, res: Response): Promise<void> => {
  const items = Array.isArray(req.body?.payments) ? req.body.payments : [];
  if (!items.length) {
    res.status(400).json({ message: 'At least one payment is required' });
    return;
  }

  const createdIds: number[] = [];
  const invoiceIds = new Set<number>();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const actorId = await resolveExistingUserId(req.user?.id);
    for (const raw of items) {
      const data = await resolveLinks(pickBody(raw || {}));
      if (!data.invoice_id || data.amount <= 0) continue;
      const { rows } = await client.query(
        `INSERT INTO payments (
          code, client_id, project_id, invoice_id, order_no, amount, currency, exchange_rate,
          paid_on, transaction_id, payment_gateway, bank_account, receipt_name, receipt_url,
          remark, status, created_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
        RETURNING id`,
        [
          data.code,
          data.client_id,
          data.project_id,
          data.invoice_id,
          data.order_no,
          data.amount,
          data.currency,
          data.exchange_rate,
          data.paid_on,
          data.transaction_id,
          data.payment_gateway || 'Offline Payment',
          data.bank_account,
          data.receipt_name,
          data.receipt_url,
          data.remark,
          data.status || 'Complete',
          actorId,
        ]
      );
      createdIds.push(rows[0].id);
      invoiceIds.add(data.invoice_id);
    }
    for (const invoiceId of invoiceIds) {
      await syncInvoicePaid(client, invoiceId);
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  if (!createdIds.length) {
    res.status(400).json({ message: 'No valid payments to save' });
    return;
  }

  const { rows } = await query(
    `${SELECT} WHERE p.id = ANY($1::int[]) ORDER BY p.id DESC`,
    [createdIds]
  );
  res.status(201).json(rows);
};
