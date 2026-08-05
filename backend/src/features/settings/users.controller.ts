import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import type { QueryResultRow } from 'pg';
import { query } from '../../shared/config/db';
import { normalizeRole, type AppRole } from '../../shared/middleware/roles';

interface ManagedUserRow extends QueryResultRow {
  id: number;
  name: string;
  email: string;
  role: string;
  designation: string | null;
  avatar_url: string | null;
  mobile: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

function publicManagedUser(u: ManagedUserRow) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: normalizeRole(u.role),
    designation: u.designation,
    avatar_url: u.avatar_url,
    mobile: u.mobile,
    is_active: u.is_active !== false,
    created_at: u.created_at,
    updated_at: u.updated_at,
  };
}

export const listUsers = async (_req: Request, res: Response): Promise<void> => {
  const { rows } = await query<ManagedUserRow>(
    `SELECT id, name, email, role, designation, avatar_url, mobile,
            COALESCE(is_active, true) AS is_active, created_at, updated_at
     FROM users
     ORDER BY name ASC`
  );
  res.json(rows.map(publicManagedUser));
};

export const createUser = async (req: Request, res: Response): Promise<void> => {
  const body = req.body || {};
  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const role = normalizeRole(body.role) as AppRole;
  const designation = body.designation != null ? String(body.designation).trim() || null : null;
  const mobile = body.mobile != null ? String(body.mobile).trim() || null : null;

  if (!name) {
    res.status(400).json({ message: 'Name is required' });
    return;
  }
  if (!email) {
    res.status(400).json({ message: 'Email is required' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ message: 'Password must be at least 6 characters' });
    return;
  }

  const existing = await query('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [email]);
  if (existing.rows.length) {
    res.status(400).json({ message: 'A user with this email already exists' });
    return;
  }

  const hash = await bcrypt.hash(password, 10);
  const { rows } = await query<ManagedUserRow>(
    `INSERT INTO users (name, email, password_hash, role, designation, mobile, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, true)
     RETURNING id, name, email, role, designation, avatar_url, mobile,
               COALESCE(is_active, true) AS is_active, created_at, updated_at`,
    [name, email, hash, role, designation, mobile]
  );
  res.status(201).json(publicManagedUser(rows[0]));
};

export const updateUser = async (req: Request, res: Response): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ message: 'Invalid user id' });
    return;
  }

  const { rows: found } = await query<ManagedUserRow>(
    `SELECT id, name, email, role, designation, avatar_url, mobile,
            COALESCE(is_active, true) AS is_active, created_at, updated_at
     FROM users WHERE id = $1`,
    [id]
  );
  if (!found[0]) {
    res.status(404).json({ message: 'User not found' });
    return;
  }

  const body = req.body || {};
  const name = body.name != null ? String(body.name).trim() : found[0].name;
  const email =
    body.email != null ? String(body.email).trim().toLowerCase() : found[0].email;
  const role = body.role != null ? normalizeRole(body.role) : normalizeRole(found[0].role);
  const designation =
    body.designation !== undefined
      ? String(body.designation || '').trim() || null
      : found[0].designation;
  const mobile =
    body.mobile !== undefined ? String(body.mobile || '').trim() || null : found[0].mobile;
  const isActive =
    body.is_active !== undefined ? Boolean(body.is_active) : found[0].is_active !== false;

  if (!name) {
    res.status(400).json({ message: 'Name is required' });
    return;
  }
  if (!email) {
    res.status(400).json({ message: 'Email is required' });
    return;
  }

  // Prevent removing the last active admin.
  if (normalizeRole(found[0].role) === 'admin' && (role !== 'admin' || !isActive)) {
    const { rows: admins } = await query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM users
       WHERE role = 'admin' AND COALESCE(is_active, true) = true AND id <> $1`,
      [id]
    );
    if (Number(admins[0]?.count || 0) < 1) {
      res.status(400).json({ message: 'Cannot remove or deactivate the last active admin.' });
      return;
    }
  }

  if (req.user?.id === id && role !== 'admin' && normalizeRole(found[0].role) === 'admin') {
    res.status(400).json({ message: 'You cannot remove your own admin role.' });
    return;
  }

  const dup = await query('SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND id <> $2', [
    email,
    id,
  ]);
  if (dup.rows.length) {
    res.status(400).json({ message: 'A user with this email already exists' });
    return;
  }

  const password = body.password != null ? String(body.password) : '';
  if (password && password.length < 6) {
    res.status(400).json({ message: 'Password must be at least 6 characters' });
    return;
  }

  let rows: ManagedUserRow[];
  if (password) {
    const hash = await bcrypt.hash(password, 10);
    ({ rows } = await query<ManagedUserRow>(
      `UPDATE users SET
         name=$1, email=$2, role=$3, designation=$4, mobile=$5, is_active=$6, password_hash=$7
       WHERE id=$8
       RETURNING id, name, email, role, designation, avatar_url, mobile,
                 COALESCE(is_active, true) AS is_active, created_at, updated_at`,
      [name, email, role, designation, mobile, isActive, hash, id]
    ));
  } else {
    ({ rows } = await query<ManagedUserRow>(
      `UPDATE users SET
         name=$1, email=$2, role=$3, designation=$4, mobile=$5, is_active=$6
       WHERE id=$7
       RETURNING id, name, email, role, designation, avatar_url, mobile,
                 COALESCE(is_active, true) AS is_active, created_at, updated_at`,
      [name, email, role, designation, mobile, isActive, id]
    ));
  }

  res.json(publicManagedUser(rows[0]));
};
