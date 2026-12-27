import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { retryDeadlocks } from './migrationRetry.js';

const { Pool } = pg;
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

try {
  const migrateStep = async (name, operation) => retryDeadlocks(operation, {
    onRetry: ({ attempt, delayMs }) => {
      console.warn(`Database migration step "${name}" hit a transient deadlock; retry ${attempt + 1} in ${delayMs}ms.`);
    },
  });
  await migrateStep('pgcrypto extension', () => pool.query('CREATE EXTENSION IF NOT EXISTS pgcrypto'));
  const schema = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
  await migrateStep('base schema', () => pool.query(schema));
  const matchSchema = await readFile(new URL('../db/match-schema.sql', import.meta.url), 'utf8');
  await migrateStep('match schema', () => pool.query(matchSchema));
  console.log('Database schema is up to date.');
} finally {
  await pool.end();
}
