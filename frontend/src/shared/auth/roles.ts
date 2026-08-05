export type AppRole = 'admin' | 'manager' | 'employee';

export const ROLES: AppRole[] = ['admin', 'manager', 'employee'];

export function normalizeRole(role?: string | null): AppRole {
  const r = String(role || 'employee').trim().toLowerCase();
  if (r === 'admin' || r === 'manager' || r === 'employee') return r;
  return 'employee';
}

export function hasRole(role: string | null | undefined, ...allowed: AppRole[]): boolean {
  return allowed.includes(normalizeRole(role));
}

/** Modules each role may open in the app shell. */
export function canAccessPath(role: string | null | undefined, path: string): boolean {
  const r = normalizeRole(role);
  if (r === 'admin' || r === 'manager') return true;

  // employee
  if (path === '/' || path.startsWith('/calendar')) return true;
  if (path.startsWith('/work/tasks')) return true;
  if (path.startsWith('/finance/expenses')) return true;
  if (path.startsWith('/settings')) return true; // sub-routes gated in SettingsLayout
  if (path === '/notifications') return true;
  return false;
}

export function roleLabel(role: string | null | undefined): string {
  const r = normalizeRole(role);
  if (r === 'admin') return 'Admin';
  if (r === 'manager') return 'Manager';
  return 'Employee';
}
