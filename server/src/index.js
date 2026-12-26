import { createServer } from 'node:http';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb } from './db.js';
import { createMatchStore } from './matchStore.js';
import { startDemoSimulator } from './simulator.js';
import { attachRealtime } from './realtime.js';
import { createAiProvider } from './ai/index.js';
import { createSimulatedBall } from './scoring.js';
import { createInningsSummaryService } from './inningsSummary.js';

const config = loadConfig();
const db = config.DATABASE_URL ? createDb(config.DATABASE_URL) : null;
const matchStore = db ? createMatchStore(db) : null;
const ai = createAiProvider();
const summaryService = db ? createInningsSummaryService(matchStore, ai) : null;
let realtime;
async function publishBall(matchId, ball) {
  realtime?.broadcast(matchId, ball);
  if (ball.overComplete) realtime?.broadcast(matchId, { type: 'leaderboard' });
  if (ball.inningsComplete) {
    summaryService.create(matchId, ball.innings, ball.cycle)
      .then((summary) => { if (summary) realtime?.broadcast(matchId, { type: 'inningsSummary', summary }); })
      .catch((error) => console.error('Innings summary unavailable', error.message));
  }
  ai.commentary(ball).then(async (text) => {
    await matchStore.saveCommentary(matchId, ball.seq, text);
    realtime?.broadcast(matchId, { type: 'commentary', seq: ball.seq, text });
  }).catch(() => console.error('AI commentary unavailable for ball', ball.seq));
}
const server = createServer(createApp({
  db,
  jwtSecret: config.JWT_SECRET,
  clientOrigins: config.CLIENT_ORIGINS,
  ai,
  broadcast: (matchId, event) => realtime?.broadcast(matchId, event),
  simulateMatch: async (matchId) => {
    const ball = await matchStore.addBall(matchId, createSimulatedBall());
    await publishBall(matchId, ball);
    return ball;
  },
}));
realtime = db ? attachRealtime(server, matchStore) : null;
const stopSimulator = db ? startDemoSimulator(matchStore, {
  onBall: publishBall,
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
