import type { Request, Response } from 'express';
import { query } from '../../shared/config/db';

async function ensureCompanyRow() {
  const { rows } = await query('SELECT * FROM company_settings ORDER BY id ASC LIMIT 1');
  if (rows[0]) return rows[0];
  const inserted = await query(
    `INSERT INTO company_settings (company_name, company_email, company_phone, company_website)
     VALUES ('FedHub', '', '', '')
     RETURNING *`
  );
  return inserted.rows[0];
}

export const getCompanySettings = async (_req: Request, res: Response): Promise<void> => {
  const row = await ensureCompanyRow();
  res.json(row);
};

export const updateCompanySettings = async (req: Request, res: Response): Promise<void> => {
  const body = req.body || {};
  const companyName = String(body.company_name || '').trim();
  const companyEmail = String(body.company_email || '').trim();
  const companyPhone = String(body.company_phone || '').trim();
  const companyWebsite = body.company_website != null ? String(body.company_website).trim() || null : null;

  if (!companyName) {
    res.status(400).json({ message: 'Company name is required' });
    return;
  }
  if (!companyEmail) {
    res.status(400).json({ message: 'Company email is required' });
    return;
  }
  if (!companyPhone) {
    res.status(400).json({ message: 'Company phone is required' });
    return;
  }

  const existing = await ensureCompanyRow();
  const { rows } = await query(
    `UPDATE company_settings
     SET company_name = $1, company_email = $2, company_phone = $3, company_website = $4
     WHERE id = $5
     RETURNING *`,
    [companyName, companyEmail, companyPhone, companyWebsite, existing.id]
  );
  res.json(rows[0]);
};

export const getBusinessAddresses = async (_req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT * FROM business_addresses
     ORDER BY is_default DESC, id ASC`
  );
  res.json(rows);
};

export const getBusinessAddress = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query('SELECT * FROM business_addresses WHERE id = $1', [req.params.id]);
  if (!rows[0]) {
    res.status(404).json({ message: 'Address not found' });
    return;
  }
  res.json(rows[0]);
};

function pickAddress(body: Record<string, unknown>) {
  return {
    location: String(body.location || '').trim(),
    address: String(body.address || '').trim(),
    country: body.country != null ? String(body.country).trim() || null : null,
    tax_name: body.tax_name != null ? String(body.tax_name).trim() || null : null,
    tax_number: body.tax_number != null ? String(body.tax_number).trim() || null : null,
    latitude: body.latitude != null ? String(body.latitude).trim() || null : null,
    longitude: body.longitude != null ? String(body.longitude).trim() || null : null,
    is_default: Boolean(body.is_default),
  };
}

export const createBusinessAddress = async (req: Request, res: Response): Promise<void> => {
  const data = pickAddress(req.body || {});
  if (!data.location) {
    res.status(400).json({ message: 'Location is required' });
    return;
  }
  if (!data.address) {
    res.status(400).json({ message: 'Address is required' });
    return;
  }

  const { rows: countRows } = await query('SELECT COUNT(*)::int AS n FROM business_addresses');
  const makeDefault = data.is_default || Number(countRows[0]?.n || 0) === 0;

  if (makeDefault) {
    await query('UPDATE business_addresses SET is_default = false');
  }

  const { rows } = await query(
    `INSERT INTO business_addresses
      (location, address, country, tax_name, tax_number, latitude, longitude, is_default)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     RETURNING *`,
    [
      data.location,
      data.address,
      data.country,
      data.tax_name,
      data.tax_number,
      data.latitude,
      data.longitude,
      makeDefault,
    ]
  );
  res.status(201).json(rows[0]);
};

export const updateBusinessAddress = async (req: Request, res: Response): Promise<void> => {
  const existing = await query('SELECT * FROM business_addresses WHERE id = $1', [req.params.id]);
  if (!existing.rows[0]) {
    res.status(404).json({ message: 'Address not found' });
    return;
  }

  const data = pickAddress({ ...existing.rows[0], ...(req.body || {}) });
  if (!data.location) {
    res.status(400).json({ message: 'Location is required' });
    return;
  }
  if (!data.address) {
    res.status(400).json({ message: 'Address is required' });
    return;
  }

  if (data.is_default) {
    await query('UPDATE business_addresses SET is_default = false WHERE id <> $1', [req.params.id]);
  }

  const { rows } = await query(
    `UPDATE business_addresses SET
      location = $1, address = $2, country = $3, tax_name = $4, tax_number = $5,
      latitude = $6, longitude = $7, is_default = $8
     WHERE id = $9
     RETURNING *`,
    [
      data.location,
      data.address,
      data.country,
      data.tax_name,
      data.tax_number,
      data.latitude,
      data.longitude,
      data.is_default || existing.rows[0].is_default,
      req.params.id,
    ]
  );
  res.json(rows[0]);
};

export const setDefaultBusinessAddress = async (req: Request, res: Response): Promise<void> => {
  const existing = await query('SELECT id FROM business_addresses WHERE id = $1', [req.params.id]);
  if (!existing.rows[0]) {
    res.status(404).json({ message: 'Address not found' });
    return;
  }
  await query('UPDATE business_addresses SET is_default = false');
  const { rows } = await query(
    `UPDATE business_addresses SET is_default = true WHERE id = $1 RETURNING *`,
    [req.params.id]
  );
  res.json(rows[0]);
};

export const deleteBusinessAddress = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    'DELETE FROM business_addresses WHERE id = $1 RETURNING *',
    [req.params.id]
  );
  if (!rows[0]) {
    res.status(404).json({ message: 'Address not found' });
    return;
  }
  if (rows[0].is_default) {
    await query(
      `UPDATE business_addresses SET is_default = true
       WHERE id = (SELECT id FROM business_addresses ORDER BY id ASC LIMIT 1)`
    );
  }
  res.json({ message: 'Address deleted' });
};
