import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import pg from 'pg';

const { Pool } = pg;
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

try {
  await pool.query('CREATE EXTENSION IF NOT EXISTS pgcrypto');
  const schema = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
  await pool.query(schema);
  const matchSchema = await readFile(new URL('../db/match-schema.sql', import.meta.url), 'utf8');
  await pool.query(matchSchema);
  console.log('Database schema is up to date.');
} finally {
  await pool.end();
}
