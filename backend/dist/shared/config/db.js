import pg from 'pg';
import dotenv from 'dotenv';
dotenv.config();
const { Pool } = pg;
export const pool = new Pool({
    host: process.env.PGHOST || 'localhost',
    port: Number(process.env.PGPORT) || 5432,
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD || 'postgres',
    database: process.env.PGDATABASE || 'fhs_crm',
});
pool.on('error', (err) => {
    console.error('Unexpected PostgreSQL pool error:', err);
});
export const query = (text, params) => pool.query(text, params);
//# sourceMappingURL=db.js.map