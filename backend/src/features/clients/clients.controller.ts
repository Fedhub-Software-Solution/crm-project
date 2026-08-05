import bcrypt from 'bcryptjs';
import { query } from '../../shared/config/db';
import type { Request, Response } from 'express';

const SELECT = `
  SELECT c.*,
         u.name AS added_by_name,
         u.avatar_url AS added_by_avatar,
         u.designation AS added_by_designation
  FROM clients c
  LEFT JOIN users u ON u.id = c.added_by
`;

const clientFields = async (body: Record<string, unknown>, existingHash?: string | null) => {
  let passwordHash: string | null = existingHash ?? null;
  const password = String(body.password || '').trim();
  if (password) {
    if (password.length < 8) {
      throw Object.assign(new Error('Password must have at least 8 characters'), { status: 400 });
    }
    passwordHash = await bcrypt.hash(password, 10);
  }

  return [
    body.salutation ?? null,
    body.name,
    body.email ?? null,
    passwordHash,
    body.country ?? null,
    body.mobile ?? null,
    body.mobile_country_code ?? null,
    body.gender ?? null,
    body.language || 'English',
    body.category ?? null,
    body.sub_category ?? null,
    Boolean(body.login_allowed),
    body.email_notifications === undefined ? true : Boolean(body.email_notifications),
    body.company_name ?? null,
    body.website ?? null,
    body.tax_name ?? null,
    body.gst_number ?? null,
    body.office_phone ?? null,
    body.city ?? null,
    body.state ?? null,
    body.postal_code ?? null,
    body.address ?? null,
    body.shipping_address ?? null,
    body.note ?? null,
    body.status || 'active',
    body.avatar_url ?? null,
    body.company_logo_url ?? null,
    body.added_by || null,
  ];
};

export const getClients = async (req: Request, res: Response): Promise<void> => {
  const { search, status, from, to, category, sub_category } = req.query;
  const where: string[] = [];
  const params: unknown[] = [];

  if (search) {
    params.push(`%${String(search)}%`);
    where.push(`(
      c.name ILIKE $${params.length}
      OR c.email ILIKE $${params.length}
      OR c.company_name ILIKE $${params.length}
      OR c.mobile ILIKE $${params.length}
      OR c.city ILIKE $${params.length}
    )`);
  }
  if (status && String(status) !== 'all') {
    params.push(String(status));
    where.push(`c.status = $${params.length}`);
  }
  if (from) {
    params.push(String(from));
    where.push(`c.created_at >= $${params.length}::timestamptz`);
  }
  if (to) {
    params.push(String(to));
    where.push(`c.created_at < $${params.length}::timestamptz`);
  }
  if (category && String(category) !== 'all') {
    params.push(String(category));
    where.push(`c.category = $${params.length}`);
  }
  if (sub_category && String(sub_category) !== 'all') {
    params.push(String(sub_category));
    where.push(`c.sub_category = $${params.length}`);
  }

  const sql = `${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY c.id DESC`;
  const { rows } = await query(sql, params);
  res.json(rows);
};

export const getClient = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(`${SELECT} WHERE c.id = $1`, [req.params.id]);
  if (!rows.length) {
    res.status(404).json({ message: 'Client not found' });
    return;
  }
  const client = { ...rows[0] } as Record<string, unknown>;
  delete client.password_hash;
  res.json(client);
};

export const createClient = async (req: Request, res: Response): Promise<void> => {
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ message: 'Client name is required' });
    return;
  }

  try {
    const values = await clientFields({ ...req.body, name });
    const { rows } = await query(
      `INSERT INTO clients (
         salutation, name, email, password_hash, country, mobile, mobile_country_code,
         gender, language, category, sub_category, login_allowed, email_notifications,
         company_name, website, tax_name, gst_number, office_phone, city, state, postal_code,
         address, shipping_address, note, status, avatar_url, company_logo_url, added_by
       ) VALUES (
         $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28
       ) RETURNING *`,
      values
    );
    const client = { ...rows[0] } as Record<string, unknown>;
    delete client.password_hash;
    res.status(201).json(client);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    if (e.status === 400) {
      res.status(400).json({ message: e.message });
      return;
    }
    throw err;
  }
};

export const updateClient = async (req: Request, res: Response): Promise<void> => {
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ message: 'Client name is required' });
    return;
  }

  const { rows: existingRows } = await query('SELECT password_hash FROM clients WHERE id = $1', [req.params.id]);
  if (!existingRows.length) {
    res.status(404).json({ message: 'Client not found' });
    return;
  }

  try {
    const existingHash = (existingRows[0] as { password_hash?: string | null }).password_hash;
    const values = await clientFields({ ...req.body, name }, existingHash);
    const { rows } = await query(
      `UPDATE clients SET
         salutation=$1, name=$2, email=$3, password_hash=$4, country=$5, mobile=$6, mobile_country_code=$7,
         gender=$8, language=$9, category=$10, sub_category=$11, login_allowed=$12, email_notifications=$13,
         company_name=$14, website=$15, tax_name=$16, gst_number=$17, office_phone=$18, city=$19, state=$20,
         postal_code=$21, address=$22, shipping_address=$23, note=$24, status=$25, avatar_url=$26,
         company_logo_url=$27, added_by=$28
       WHERE id=$29 RETURNING *`,
      [...values, req.params.id]
    );
    const client = { ...rows[0] } as Record<string, unknown>;
    delete client.password_hash;
    res.json(client);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    if (e.status === 400) {
      res.status(400).json({ message: e.message });
      return;
    }
    throw err;
  }
};

export const deleteClient = async (req: Request, res: Response): Promise<void> => {
  const { rowCount } = await query('DELETE FROM clients WHERE id=$1', [req.params.id]);
  if (!rowCount) {
    res.status(404).json({ message: 'Client not found' });
    return;
  }
  res.json({ message: 'Client deleted' });
};
