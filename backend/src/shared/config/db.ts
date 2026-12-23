import pg from 'pg';
import type { QueryResult, QueryResultRow } from 'pg';
import { env } from './env';

const { Pool } = pg;

export const pool = new Pool({
  host: env.pg.host,
  port: env.pg.port,
  user: env.pg.user,
  password: env.pg.password,
  database: env.pg.database,
  ssl: env.pg.useSsl ? { rejectUnauthorized: false } : undefined,
  max: env.pg.poolMax,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 15_000,
  // Keep the process alive in production so Cloud Run does not lose the instance while idle.
  allowExitOnIdle: !env.isProduction,
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err);
});

export const query = <T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> => pool.query<T>(text, params);
