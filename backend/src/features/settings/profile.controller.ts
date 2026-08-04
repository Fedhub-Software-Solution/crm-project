import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import { query } from '../../shared/config/db';

const PROFILE_COLS = `
  id, name, email, role, designation, avatar_url,
  salutation, mobile, country, gender, language,
  email_notifications, google_calendar, updated_at
`;

function publicProfile(row: Record<string, unknown>) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    designation: row.designation ?? null,
    avatar_url: row.avatar_url ?? null,
    salutation: row.salutation ?? null,
    mobile: row.mobile ?? null,
    country: row.country ?? null,
    gender: row.gender ?? null,
    language: row.language ?? 'English',
    email_notifications: Boolean(row.email_notifications ?? true),
    google_calendar: Boolean(row.google_calendar ?? false),
    updated_at: row.updated_at,
  };
}

export const getProfile = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT ${PROFILE_COLS} FROM users WHERE id = $1`,
    [req.user!.id]
  );
  if (!rows[0]) {
    res.status(404).json({ message: 'User not found' });
    return;
  }
  res.json(publicProfile(rows[0]));
};

export const updateProfile = async (req: Request, res: Response): Promise<void> => {
  const body = req.body || {};
  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim();
  const password = body.password != null ? String(body.password) : '';

  if (!name) {
    res.status(400).json({ message: 'Name is required' });
    return;
  }
  if (!email) {
    res.status(400).json({ message: 'Email is required' });
    return;
  }
  if (password && password.length < 8) {
    res.status(400).json({ message: 'Password must be at least 8 characters' });
    return;
  }

  const emailTaken = await query(
    'SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND id <> $2',
    [email, req.user!.id]
  );
  if (emailTaken.rows[0]) {
    res.status(400).json({ message: 'Email is already in use' });
    return;
  }

  const salutation = body.salutation != null ? String(body.salutation).trim() || null : null;
  const mobile = body.mobile != null ? String(body.mobile).trim() || null : null;
  const country = body.country != null ? String(body.country).trim() || null : null;
  const gender = body.gender != null ? String(body.gender).trim() || null : null;
  const language = body.language != null ? String(body.language).trim() || 'English' : 'English';
  const avatarUrl = body.avatar_url != null ? String(body.avatar_url).trim() || null : null;
  const emailNotifications = body.email_notifications === false || body.email_notifications === 'false'
    ? false
    : true;
  const googleCalendar = body.google_calendar === true || body.google_calendar === 'true';

  const params: unknown[] = [
    name,
    email,
    salutation,
    mobile,
    country,
    gender,
    language,
    avatarUrl,
    emailNotifications,
    googleCalendar,
    req.user!.id,
  ];

  let sql = `
    UPDATE users SET
      name = $1,
      email = $2,
      salutation = $3,
      mobile = $4,
      country = $5,
      gender = $6,
      language = $7,
      avatar_url = $8,
      email_notifications = $9,
      google_calendar = $10
  `;

  if (password) {
    const hash = bcrypt.hashSync(password, 10);
    params.splice(10, 0, hash);
    sql += `, password_hash = $11 WHERE id = $12`;
  } else {
    sql += ` WHERE id = $11`;
  }

  sql += ` RETURNING ${PROFILE_COLS}`;

  const { rows } = await query(sql, params);
  if (!rows[0]) {
    res.status(404).json({ message: 'User not found' });
    return;
  }
  res.json(publicProfile(rows[0]));
};

export const getEmergencyContacts = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT * FROM user_emergency_contacts
     WHERE user_id = $1
     ORDER BY id ASC`,
    [req.user!.id]
  );
  res.json(rows);
};

export const createEmergencyContact = async (req: Request, res: Response): Promise<void> => {
  const body = req.body || {};
  const name = String(body.name || '').trim();
  const mobile = String(body.mobile || '').trim();
  const relationship = String(body.relationship || '').trim();
  const email = body.email != null ? String(body.email).trim() || null : null;
  const address = body.address != null ? String(body.address).trim() || null : null;

  if (!name) {
    res.status(400).json({ message: 'Name is required' });
    return;
  }
  if (!mobile) {
    res.status(400).json({ message: 'Mobile is required' });
    return;
  }
  if (!relationship) {
    res.status(400).json({ message: 'Relationship is required' });
    return;
  }

  const { rows } = await query(
    `INSERT INTO user_emergency_contacts
      (user_id, name, email, mobile, relationship, address)
     VALUES ($1,$2,$3,$4,$5,$6)
     RETURNING *`,
    [req.user!.id, name, email, mobile, relationship, address]
  );
  res.status(201).json(rows[0]);
};

export const updateEmergencyContact = async (req: Request, res: Response): Promise<void> => {
  const existing = await query(
    'SELECT * FROM user_emergency_contacts WHERE id = $1 AND user_id = $2',
    [req.params.id, req.user!.id]
  );
  if (!existing.rows[0]) {
    res.status(404).json({ message: 'Contact not found' });
    return;
  }

  const body = req.body || {};
  const name = String(body.name ?? existing.rows[0].name).trim();
  const mobile = String(body.mobile ?? existing.rows[0].mobile).trim();
  const relationship = String(body.relationship ?? existing.rows[0].relationship).trim();
  const email =
    body.email !== undefined
      ? String(body.email || '').trim() || null
      : existing.rows[0].email;
  const address =
    body.address !== undefined
      ? String(body.address || '').trim() || null
      : existing.rows[0].address;

  if (!name || !mobile || !relationship) {
    res.status(400).json({ message: 'Name, mobile and relationship are required' });
    return;
  }

  const { rows } = await query(
    `UPDATE user_emergency_contacts SET
      name = $1, email = $2, mobile = $3, relationship = $4, address = $5
     WHERE id = $6 AND user_id = $7
     RETURNING *`,
    [name, email, mobile, relationship, address, req.params.id, req.user!.id]
  );
  res.json(rows[0]);
};

export const deleteEmergencyContact = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    'DELETE FROM user_emergency_contacts WHERE id = $1 AND user_id = $2 RETURNING id',
    [req.params.id, req.user!.id]
  );
  if (!rows[0]) {
    res.status(404).json({ message: 'Contact not found' });
    return;
  }
  res.json({ message: 'Contact deleted' });
};

export const getProfileDocuments = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    `SELECT * FROM user_documents WHERE user_id = $1 ORDER BY id DESC`,
    [req.user!.id]
  );
  res.json(rows);
};

export const createProfileDocument = async (req: Request, res: Response): Promise<void> => {
  const body = req.body || {};
  const fileName = String(body.file_name || '').trim();
  const fileUrl = String(body.file_url || '').trim();
  if (!fileName) {
    res.status(400).json({ message: 'File name is required' });
    return;
  }
  if (!fileUrl) {
    res.status(400).json({ message: 'Upload file is required' });
    return;
  }

  const fileSize = body.file_size != null ? Number(body.file_size) || null : null;
  const mimeType = body.mime_type != null ? String(body.mime_type).trim() || null : null;

  const { rows } = await query(
    `INSERT INTO user_documents (user_id, file_name, file_url, file_size, mime_type)
     VALUES ($1,$2,$3,$4,$5)
     RETURNING *`,
    [req.user!.id, fileName, fileUrl, fileSize, mimeType]
  );
  res.status(201).json(rows[0]);
};

export const deleteProfileDocument = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query(
    'DELETE FROM user_documents WHERE id = $1 AND user_id = $2 RETURNING id',
    [req.params.id, req.user!.id]
  );
  if (!rows[0]) {
    res.status(404).json({ message: 'Document not found' });
    return;
  }
  res.json({ message: 'Document deleted' });
};
