import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import type { NextFunction, Request, Response } from 'express';
import type { AuthUser } from '../types/express';

dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET || 'fedhub-crm-dev-secret';

interface UserLike {
  id: number;
  email: string;
  role: string;
}

export const signToken = (user: UserLike): string =>
  jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '7d' });

export const requireAuth = (req: Request, res: Response, next: NextFunction): void => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    res.status(401).json({ message: 'Authentication required' });
    return;
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET) as AuthUser;
    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired token' });
  }
};
