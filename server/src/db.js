import pg from 'pg';

const { Pool } = pg;

export function createDb(connectionString) {
  const pool = new Pool({ connectionString, max: 5, idleTimeoutMillis: 30_000 });
  return {
    query: (text, values) => pool.query(text, values),
    connect: () => pool.connect(),
    close: () => pool.end(),
  };
}
