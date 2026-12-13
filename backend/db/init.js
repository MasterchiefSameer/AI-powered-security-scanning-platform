import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function initDb() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set. Copy .env.example to .env and configure DATABASE_URL.');
  }

  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = await fs.readFile(schemaPath, 'utf8');
  await pool.query(sql);
  console.log('Database schema applied cleanly.');
}

initDb()
  .catch((err) => {
    console.error('Failed to apply database schema:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
