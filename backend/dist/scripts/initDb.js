// Runs schema.sql then seed.sql against the configured database.
// Usage: npm run db:init
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool } from '../shared/config/db';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbDir = path.resolve(__dirname, '../../../database');
const run = async () => {
    const schema = fs.readFileSync(path.join(dbDir, 'schema.sql'), 'utf8');
    const seed = fs.readFileSync(path.join(dbDir, 'seed.sql'), 'utf8');
    console.log('Applying schema.sql ...');
    await pool.query(schema);
    console.log('Applying seed.sql ...');
    await pool.query(seed);
    console.log('Database initialized successfully.');
    await pool.end();
};
run().catch((err) => {
    console.error('DB init failed:', err.message);
    process.exit(1);
});
//# sourceMappingURL=initDb.js.map