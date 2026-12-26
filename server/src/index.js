import { createServer } from 'node:http';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb } from './db.js';
import { createMatchStore } from './matchStore.js';
import { startDemoSimulator } from './simulator.js';
import { attachRealtime } from './realtime.js';
import { createAiProvider } from './ai/index.js';

const config = loadConfig();
const db = config.DATABASE_URL ? createDb(config.DATABASE_URL) : null;
const ai = createAiProvider();
let realtime;
const server = createServer(createApp({
  db,
  jwtSecret: config.JWT_SECRET,
  ai,
  broadcast: (matchId, event) => realtime?.broadcast(matchId, event),
}));
realtime = db ? attachRealtime(server, createMatchStore(db)) : null;
const stopSimulator = db ? startDemoSimulator(createMatchStore(db), {
  onBall: (matchId, ball) => realtime.broadcast(matchId, ball),
}) : () => {};

server.listen(config.PORT, () => {
  console.log(`Krikbuzz API listening on port ${config.PORT}`);
});

process.on('SIGTERM', () => {
  stopSimulator();
  realtime?.close();
  server.close(async () => {
    await db?.close();
    process.exit(0);
  });
});
