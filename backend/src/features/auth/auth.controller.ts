import bcrypt from 'bcryptjs';
import { query } from '../../shared/config/db';
import { signToken } from '../../shared/middleware/auth';
import type { Request, Response } from 'express';
import type { QueryResultRow } from 'pg';

interface UserRow extends QueryResultRow {
  id: number;
  name: string;
  email: string;
  role: string;
  designation: string | null;
  avatar_url: string | null;
  password_hash: string | null;
  is_active?: boolean;
  salutation?: string | null;
  mobile?: string | null;
  country?: string | null;
  gender?: string | null;
  language?: string | null;
  email_notifications?: boolean;
  google_calendar?: boolean;
}

const publicUser = (u: UserRow) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: String(u.role || 'employee').toLowerCase(),
  designation: u.designation,
  avatar_url: u.avatar_url,
  salutation: u.salutation ?? null,
  mobile: u.mobile ?? null,
  country: u.country ?? null,
  gender: u.gender ?? null,
  language: u.language ?? 'English',
  email_notifications: Boolean(u.email_notifications ?? true),
  google_calendar: Boolean(u.google_calendar ?? false),
});

export const login = async (req: Request, res: Response): Promise<void> => {
  const { email, password } = req.body || {};

  if (!email || !password) {
    res.status(400).json({ message: 'Email and password are required' });
    return;
  }

  const { rows } = await query<UserRow>(
    `SELECT * FROM users WHERE LOWER(email) = LOWER($1)`,
    [email.trim()]
  );
  const user = rows[0];

  if (!user || !user.password_hash || !bcrypt.compareSync(password, user.password_hash)) {
    res.status(401).json({ message: 'Invalid email or password' });
    return;
  }

  if (user.is_active === false) {
    res.status(403).json({ message: 'This account is inactive. Contact an administrator.' });
    return;
  }

  res.json({ token: signToken(user), user: publicUser(user) });
};

export const me = async (req: Request, res: Response): Promise<void> => {
  const { rows } = await query<UserRow>(
    `SELECT id, name, email, role, designation, avatar_url,
            salutation, mobile, country, gender, language,
            email_notifications, google_calendar
     FROM users WHERE id = $1`,
    [req.user!.id]
  );
  if (!rows[0]) {
    res.status(401).json({ message: 'User no longer exists' });
    return;
  }
  res.json(publicUser(rows[0]));
};

// JWT is stateless; the client discards the token. This endpoint exists so the
// frontend has an explicit logout call (and a place to add token blacklisting later).
export const logout = async (_req: Request, res: Response): Promise<void> => {
  res.json({ message: 'Logged out' });
};
