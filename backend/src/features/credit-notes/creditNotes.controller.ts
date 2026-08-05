import type { Request, Response } from 'express';
import { query } from '../../shared/config/db';
import { resolveExistingUserId } from '../../shared/utils/resolveUserId';

const SELECT = `
  SELECT cn.*,
    inv.invoice_no,
    cl.name AS client_name, cl.company_name AS client_company, cl.avatar_url AS client_avatar,
    u.name AS created_by_name
  FROM credit_notes cn
  LEFT JOIN invoices inv ON inv.id = cn.invoice_id
  LEFT JOIN clients cl ON cl.id = cn.client_id
  LEFT JOIN users u ON u.id = cn.created_by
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

function normalizeStatus(value: unknown, fallback = 'Open') {
  const s = String(value || fallback).trim();
  const lower = s.toLowerCase();
  if (lower === 'closed') return 'Closed';
  if (lower === 'open') return 'Open';
  if (lower === 'paid') return 'Paid';
  return s || fallback;
}

async function nextCreditNoteNo(): Promise<string> {
  const { rows } = await query(
    `SELECT COALESCE(MAX(CAST(NULLIF(regexp_replace(credit_note_no, '\\D', '', 'g'), '') AS INTEGER)), 0) + 1 AS n
     FROM credit_notes`
  );
  return `CN#${String(Number(rows[0]?.n || 1)).padStart(3, '0')}`;
}

async function getFull(id: string | number) {
  const { rows } = await query(`${SELECT} WHERE cn.id = $1`, [id]);
  return rows[0] || null;
}

function pickBody(body: Record<string, unknown>) {
  return {
    credit_note_no: body.credit_note_no ? String(body.credit_note_no).trim().toUpperCase() : '',
    invoice_id: parseOptionalId(body.invoice_id),
    client_id: parseOptionalId(body.client_id),
    name: body.name != null ? String(body.name).trim() || null : null,
    total: Math.max(0, num(body.total)),
    currency: String(body.currency || 'USD'),
    credit_note_date: body.credit_note_date
      ? String(body.credit_note_date).slice(0, 10)
      : new Date().toISOString().slice(0, 10),
    status: normalizeStatus(body.status, 'Open'),
    reason: body.reason != null ? String(body.reason).trim() || null : null,
    note: body.note != null ? String(body.note) : null,
  };
}

export const getNextCreditNoteNumber = async (_req: Request, res: Response): Promise<void> => {
  const full = await nextCreditNoteNo();
  res.json({ prefix: 'CN#', suffix: full.replace(/^CN#/, ''), full });
};

export const getCreditNotes = async (req: Request, res: Response): Promise<void> => {
  const { search, from, to, client_id, status } = req.query;
  const where: string[] = [];
  const params: unknown[] = [];

  if (search) {
    params.push(`%${String(search)}%`);
    where.push(
      `(cn.credit_note_no ILIKE $${params.length} OR cn.name ILIKE $${params.length} OR inv.invoice_no ILIKE $${params.length} OR cl.name ILIKE $${params.length})`
    );
  }
  if (from) {
    params.push(String(from));
    where.push(`cn.credit_note_date >= $${params.length}::timestamptz::date`);
  }
  if (to) {
    params.push(String(to));
    where.push(`cn.credit_note_date < $${params.length}::timestamptz::date`);
  }
  if (client_id && client_id !== 'all') {
    params.push(Number(client_id));
    where.push(`cn.client_id = $${params.length}`);
  }
  if (status && status !== 'all') {
    params.push(normalizeStatus(status));
    where.push(`cn.status = $${params.length}`);
  }

  const sql = `${SELECT}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY cn.id DESC`;
  const { rows } = await query(sql, params);
  res.json(rows);
};

export const getCreditNote = async (req: Request, res: Response): Promise<void> => {
  const row = await getFull(String(req.params.id));
  if (!row) {
    res.status(404).json({ message: 'Credit note not found' });
    return;
  }
  res.json(row);
};

export const createCreditNote = async (req: Request, res: Response): Promise<void> => {
  const data = pickBody(req.body || {});
  if (data.total <= 0) {
    res.status(400).json({ message: 'Total is required' });
    return;
  }

  let clientId = data.client_id;
  let name = data.name;
  let currency = data.currency;

  if (data.invoice_id) {
    const { rows } = await query(
      `SELECT id, client_id, invoice_no, currency, amount
       FROM invoices WHERE id = $1`,
      [data.invoice_id]
    );
    if (!rows.length) {
      res.status(400).json({ message: 'Selected invoice does not exist' });
      return;
    }
    clientId = clientId || rows[0].client_id;
    currency = rows[0].currency || currency;
    if (!name) name = `Credit for ${rows[0].invoice_no}`;
  }

  if (clientId) {
    const { rows } = await query('SELECT id, name FROM clients WHERE id = $1', [clientId]);
    if (!rows.length) {
      res.status(400).json({ message: 'Selected client does not exist' });
      return;
    }
    if (!name) name = rows[0].name;
  }

  const creditNoteNo = data.credit_note_no || (await nextCreditNoteNo());
  const actorId = await resolveExistingUserId(req.user?.id);
  const { rows } = await query(
    `INSERT INTO credit_notes (
      credit_note_no, invoice_id, client_id, name, total, currency,
      credit_note_date, status, reason, note, created_by
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
    RETURNING id`,
    [
      creditNoteNo,
      data.invoice_id,
      clientId,
      name,
      data.total,
      currency,
      data.credit_note_date,
      data.status,
      data.reason,
      data.note,
      actorId,
    ]
  );
  res.status(201).json(await getFull(rows[0].id));
};

export const updateCreditNote = async (req: Request, res: Response): Promise<void> => {
  const existing = await getFull(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Credit note not found' });
    return;
  }
  const data = pickBody(req.body || {});
  if (data.total <= 0) {
    res.status(400).json({ message: 'Total is required' });
    return;
  }

  let clientId = data.client_id;
  let name = data.name;
  let currency = data.currency;

  if (data.invoice_id) {
    const { rows } = await query(
      `SELECT id, client_id, invoice_no, currency FROM invoices WHERE id = $1`,
      [data.invoice_id]
    );
    if (!rows.length) {
      res.status(400).json({ message: 'Selected invoice does not exist' });
      return;
    }
    clientId = clientId || rows[0].client_id;
    currency = rows[0].currency || currency;
    if (!name) name = `Credit for ${rows[0].invoice_no}`;
  }

  await query(
    `UPDATE credit_notes SET
      invoice_id=$1, client_id=$2, name=$3, total=$4, currency=$5,
      credit_note_date=$6, status=$7, reason=$8, note=$9
     WHERE id=$10`,
    [
      data.invoice_id,
      clientId,
      name || existing.name,
      data.total,
      currency,
      data.credit_note_date,
      data.status || existing.status,
      data.reason,
      data.note,
      req.params.id,
    ]
  );
  res.json(await getFull(String(req.params.id)));
};

export const deleteCreditNote = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query('DELETE FROM credit_notes WHERE id = $1', [req.params.id]);
  if (!rowCount) {
    res.status(404).json({ message: 'Credit note not found' });
    return;
  }
  res.json({ message: 'Credit note deleted' });
};
