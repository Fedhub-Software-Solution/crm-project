import pg from 'pg';
import dotenv from 'dotenv';
import type { QueryResult, QueryResultRow } from 'pg';

dotenv.config();

const { Pool } = pg;

const sslMode = (process.env.PGSSLMODE || '').toLowerCase();
const useSsl = sslMode === 'require' || sslMode === 'verify-ca' || sslMode === 'verify-full' || process.env.PGSSL === 'true';

export const pool = new Pool({
  host: process.env.PGHOST || 'localhost',
  port: Number(process.env.PGPORT) || 5432,
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || 'postgres',
  database: process.env.PGDATABASE || 'fhs_crm',
  // Aiven and most managed Postgres require TLS (`sslmode=require`).
  ssl: useSsl ? { rejectUnauthorized: false } : undefined,
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err);
});

export const query = <T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> => pool.query<T>(text, params);
