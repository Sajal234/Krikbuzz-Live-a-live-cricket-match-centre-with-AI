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
const app = db ? createApp({ db, jwtSecret: process.env.JWT_SECRET }) : null;

after(async () => {
  await db?.close();
});

describe('match and ball API (PostgreSQL integration)', { skip: !canConnect }, () => {
  it('lists the demo match and returns sequenced balls after since', async () => {
    const id = `test-${randomUUID()}`;
    const store = createMatchStore(db);
    await db.query(
      "INSERT INTO matches (id, home_team, away_team, status) VALUES ($1, 'Alpha', 'Beta', 'live')",
      [id],
    );
    try {
      const first = await store.addBall(id, { batterRuns: 4 });
      const second = await store.addBall(id, { batterRuns: 1 });
      assert.equal(second.seq, first.seq + 1);

      const listed = await request(app).get('/api/matches');
      assert.equal(listed.status, 200);
      assert.ok(listed.body.matches.some((match) => match.id === 'demo'));
      const savedMatch = listed.body.matches.find((match) => match.id === id);
      assert.equal(savedMatch.currentOver, 1);
      assert.deepEqual(savedMatch.score, {
        runs: 5, wickets: 0, legalBalls: 2, overs: '0.2', runRate: 15,
      });

      const replay = await request(app).get(`/api/matches/${id}/balls?since=${first.seq}`);
      assert.equal(replay.status, 200);
      assert.deepEqual(replay.body.balls.map((ball) => ball.seq), [second.seq]);

      const invalid = await request(app).get(`/api/matches/${id}/balls?since=-1`);
      assert.equal(invalid.status, 400);

      const missing = await request(app).get('/api/matches/missing-match/balls');
      assert.equal(missing.status, 404);
    } finally {
      await db.query('DELETE FROM matches WHERE id = $1', [id]);
    }
  });
});
