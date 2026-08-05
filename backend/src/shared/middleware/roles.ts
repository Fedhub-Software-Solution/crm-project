import type { NextFunction, Request, Response } from 'express';
import type { AuthUser } from '../types/express';

export const ROLES = ['admin', 'manager', 'employee'] as const;
export type AppRole = (typeof ROLES)[number];

export function normalizeRole(role: unknown): AppRole {
  const r = String(role || 'employee').trim().toLowerCase();
  if (r === 'admin' || r === 'manager' || r === 'employee') return r;
  return 'employee';
}

export function isRole(role: unknown, ...allowed: AppRole[]): boolean {
  return allowed.includes(normalizeRole(role));
}

/** Allow only the listed roles. Must run after `requireAuth`. */
export function requireRole(...allowed: AppRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const role = normalizeRole(req.user?.role);
    if (!allowed.includes(role)) {
      res.status(403).json({ message: 'You do not have permission to perform this action.' });
      return;
    }
    // Keep normalized role on the request for downstream handlers.
    if (req.user) req.user.role = role;
    next();
  };
}

export function getAuthRole(user?: AuthUser | null): AppRole {
  return normalizeRole(user?.role);
}
