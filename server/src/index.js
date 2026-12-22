import { createServer } from 'node:http';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb } from './db.js';

const config = loadConfig();
const db = config.DATABASE_URL ? createDb(config.DATABASE_URL) : null;
const server = createServer(createApp({ db, jwtSecret: config.JWT_SECRET }));

server.listen(config.PORT, () => {
  console.log(`Krikbuzz API listening on port ${config.PORT}`);
});

process.on('SIGTERM', () => {
  server.close(async () => {
    await db?.close();
    process.exit(0);
  });
});
