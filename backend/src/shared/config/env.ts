import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === 'production';

/**
 * Env loading rules:
 * - Production (Cloud Run): process env from the platform wins; `.env` is not required.
 * - Local/dev: load `backend/.env` and override leftover shell PG_* vars so local config wins.
 */
dotenv.config({
  path: path.resolve(__dirname, '../../../.env'),
  override: !isProduction,
});

const read = (key: string, fallback = ''): string => {
  const value = process.env[key];
  return value === undefined || value === null ? fallback : String(value);
};

const parseOrigins = (raw: string): true | string[] => {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '*') return true;
  const list = trimmed.split(',').map((o) => o.trim()).filter(Boolean);
  return list.length ? list : true;
};

const host = read('PGHOST', 'localhost');
const sslMode = read('PGSSLMODE').toLowerCase();

/** Explicit PGSSLMODE/PGSSL wins; otherwise enable TLS for any non-local host (Aiven, Cloud SQL, etc.). */
const useSsl = (() => {
  if (sslMode === 'disable' || sslMode === 'false' || sslMode === 'off') return false;
  if (
    sslMode === 'require' ||
    sslMode === 'verify-ca' ||
    sslMode === 'verify-full' ||
    read('PGSSL').toLowerCase() === 'true'
  ) {
    return true;
  }
  const h = host.toLowerCase();
  return Boolean(h && h !== 'localhost' && h !== '127.0.0.1' && h !== '::1');
})();

export const env = {
  isProduction,
  port: Number(read('PORT', isProduction ? '8080' : '5000')) || (isProduction ? 8080 : 5000),
  jwtSecret: read('JWT_SECRET', 'change-me'),
  clientOrigins: parseOrigins(
    read(
      'CLIENT_ORIGIN',
      'http://localhost:5173,http://localhost:5174'
    )
  ),
  pg: {
    host,
    port: Number(read('PGPORT', '5432')) || 5432,
    user: read('PGUSER', 'postgres'),
    password: read('PGPASSWORD', 'postgres'),
    database: read('PGDATABASE', 'fhs_crm'),
    sslMode: sslMode || (useSsl ? 'require' : 'disable'),
    useSsl,
    poolMax: Math.max(1, Number(read('PGPOOL_MAX', isProduction ? '3' : '10')) || 3),
  },
} as const;

export type AppEnv = typeof env;
