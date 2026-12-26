import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createDb } from '../src/db.js';
import { scorePrediction } from '../src/predictions.js';

const canConnect = Boolean(process.env.DATABASE_URL && process.env.JWT_SECRET);
const db = canConnect ? createDb(process.env.DATABASE_URL) : null;
const app = db ? createApp({ db, jwtSecret: process.env.JWT_SECRET }) : null;

after(async () => {
  await db?.close();
});

describe('prediction scoring', () => {
  it('awards 10 for exact and 3 for adjacent buckets', () => {
    assert.equal(scorePrediction('6-10', '6-10'), 10);
    assert.equal(scorePrediction('0-5', '6-10'), 3);
    assert.equal(scorePrediction('11+', '0-5'), 0);
  });
});

describe('predictions API (PostgreSQL integration)', { skip: !canConnect }, () => {
  it('accepts one prediction before an over, locks at first ball, scores and ranks', async () => {
    const suffix = randomUUID();
    const matchId = `test-${suffix}`;
    const emails = [`p1-${suffix}@example.com`, `p2-${suffix}@example.com`];
    const userIds = [];
    await db.query(
      "INSERT INTO matches (id, home_team, away_team, status) VALUES ($1, 'Alpha', 'Beta', 'live')",
      [matchId],
    );
    try {
      const tokens = [];
      for (const [index, email] of emails.entries()) {
        const signup = await request(app).post('/api/auth/signup').send({
          email, password: 'correct-horse-42', name: `Predictor ${index + 1}`,
        });
        assert.equal(signup.status, 201);
        userIds.push(signup.body.user.id);
        tokens.push(signup.body.token);
      }

      const first = await request(app)
        .post(`/api/matches/${matchId}/predictions`)
        .set('Authorization', `Bearer ${tokens[0]}`)
        .send({ innings: 1, over: 1, bucket: '6-10' });
      assert.equal(first.status, 201);

      const duplicate = await request(app)
        .post(`/api/matches/${matchId}/predictions`)
        .set('Authorization', `Bearer ${tokens[0]}`)
        .send({ innings: 1, over: 1, bucket: '0-5' });
      assert.equal(duplicate.status, 409);

      const second = await request(app)
        .post(`/api/matches/${matchId}/predictions`)
        .set('Authorization', `Bearer ${tokens[1]}`)
        .send({ innings: 1, over: 1, bucket: '0-5' });
      assert.equal(second.status, 201);

      const { createMatchStore } = await import('../src/matchStore.js');
      const store = createMatchStore(db);
      await store.addBall(matchId, { batterRuns: 1 });
      const locked = await request(app)
        .post(`/api/matches/${matchId}/predictions`)
        .set('Authorization', `Bearer ${tokens[1]}`)
        .send({ innings: 1, over: 1, bucket: '6-10' });
      assert.equal(locked.status, 409);

      const nextOver = await request(app)
        .post(`/api/matches/${matchId}/predictions`)
        .set('Authorization', `Bearer ${tokens[1]}`)
        .send({ innings: 1, over: 2, bucket: '11+' });
      assert.equal(nextOver.status, 201);
      assert.equal(nextOver.body.prediction.over, 2);

      for (let index = 1; index < 6; index += 1) {
        await store.addBall(matchId, { batterRuns: 1 });
      }
      const leaderboard = await request(app).get(`/api/matches/${matchId}/leaderboard`);
      assert.deepEqual(leaderboard.body.leaderboard.map((row) => row.points), [10, 3]);
      assert.equal(leaderboard.body.leaderboard[0].name, 'Predictor 1');

      await db.query('UPDATE matches SET cycle = 2 WHERE id = $1', [matchId]);
      const newCycleLeaderboard = await request(app).get(`/api/matches/${matchId}/leaderboard`);
      assert.deepEqual(newCycleLeaderboard.body.leaderboard, []);
      const retained = await db.query('SELECT COUNT(*)::int AS count FROM predictions WHERE match_id = $1', [matchId]);
      assert.equal(retained.rows[0].count, 3);
    } finally {
      await db.query('DELETE FROM matches WHERE id = $1', [matchId]);
      await db.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [userIds]);
    }
  });
});
