import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createDb } from '../src/db.js';
import { createMatchStore } from '../src/matchStore.js';

const canConnect = Boolean(process.env.DATABASE_URL && process.env.JWT_SECRET);
const db = canConnect ? createDb(process.env.DATABASE_URL) : null;

after(async () => {
  await db?.close();
});

describe('Ask the match (grounded PostgreSQL integration)', { skip: !canConnect }, () => {
  it('answers from stored facts, refuses unsupported questions, and rejects invented numbers', async () => {
    const matchId = `ask-${randomUUID()}`;
    const matchStore = createMatchStore(db);
    const ai = {
      answer: async (_question, _context) => {
        return { supported: true, answer: 'The score is 999 runs for 1 wicket.' };
      },
    };
    const app = createApp({ db, jwtSecret: process.env.JWT_SECRET, ai });
    await db.query(
      "INSERT INTO matches (id, home_team, away_team, status) VALUES ($1, 'Alpha', 'Beta', 'live')",
      [matchId],
    );
    try {
      await matchStore.addBall(matchId, { batterRuns: 4, striker: 'Asha Rao', bowler: 'B Kumar' });
      await matchStore.addBall(matchId, { batterRuns: 4, striker: 'Asha Rao', bowler: 'B Kumar' });
      await matchStore.addBall(matchId, { wicket: true, striker: 'Asha Rao', bowler: 'B Kumar' });

      const scorer = await request(app).post(`/api/matches/${matchId}/ask`).send({ question: 'Who is the top scorer?' });
      assert.equal(scorer.status, 200);
      assert.equal(scorer.body.answer, 'Asha Rao is top scorer with 8 runs and is dismissed.');
      assert.equal(scorer.body.grounded, true);

      const fallbackApp = createApp({
        db,
        jwtSecret: process.env.JWT_SECRET,
        ai: { answer: async () => { throw new Error('model unavailable'); } },
      });
      const storedScorer = await request(fallbackApp)
        .post(`/api/matches/${matchId}/ask`)
        .send({ question: 'Who has the most runs?' });
      assert.equal(storedScorer.status, 200);
      assert.equal(storedScorer.body.answer, 'Asha Rao is top scorer with 8 runs and is dismissed.');

      const bowler = await request(app)
        .post(`/api/matches/${matchId}/ask`)
        .send({ question: 'Who took the most wickets?' });
      assert.equal(bowler.body.answer, 'B Kumar has taken the most wickets with 1.');

      const score = await request(app).post(`/api/matches/${matchId}/ask`).send({ question: 'What is the score?' });
      assert.equal(score.status, 200);
      assert.equal(score.body.answer, 'The score is 8 runs for 1 wicket.');

      const unsupported = await request(app).post(`/api/matches/${matchId}/ask`).send({ question: 'Who will win the match?' });
      assert.equal(unsupported.status, 200);
      assert.match(unsupported.body.answer, /I can answer questions/);

      const missing = await request(app).post('/api/matches/unknown/ask').send({ question: 'What is the score?' });
      assert.equal(missing.status, 404);
    } finally {
      await db.query('DELETE FROM matches WHERE id = $1', [matchId]);
    }
  });
});
