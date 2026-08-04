// Runs schema.sql, pending migrations, then seed.sql against the configured database.
// Usage: npm run db:init
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool } from '../shared/config/db';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbDir = path.resolve(__dirname, '../../../database');
const migrationsDir = path.join(dbDir, 'migrations');

const runSqlFile = async (filePath: string): Promise<void> => {
  const sql = fs.readFileSync(filePath, 'utf8');
  console.log(`Applying ${path.relative(dbDir, filePath)} ...`);
  await pool.query(sql);
};

const run = async (): Promise<void> => {
  await runSqlFile(path.join(dbDir, 'schema.sql'));

  const migrationFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of migrationFiles) {
    await runSqlFile(path.join(migrationsDir, file));
  }

  await runSqlFile(path.join(dbDir, 'seed.sql'));

  console.log('Database initialized successfully.');
  await pool.end();
};

run().catch((err: Error) => {
  console.error('DB init failed:', err.message);
  process.exit(1);
});
