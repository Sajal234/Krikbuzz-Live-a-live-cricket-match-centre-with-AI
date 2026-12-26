import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createDb } from '../src/db.js';

const canConnect = Boolean(process.env.DATABASE_URL && process.env.JWT_SECRET);
const db = canConnect ? createDb(process.env.DATABASE_URL) : null;

after(async () => {
  await db?.close();
});

describe('fan chat (PostgreSQL integration)', { skip: !canConnect }, () => {
  it('moderates before save, broadcasts accepted messages, and enforces 5 per 10 seconds', async () => {
    const suffix = randomUUID();
    const matchId = `test-${suffix}`;
    const email = `chat-${suffix}@example.com`;
    const broadcasts = [];
    const ai = {
      moderate: async (text) => ({ blocked: text === 'block this' }),
    };
    const app = createApp({
      db,
      jwtSecret: process.env.JWT_SECRET,
      ai,
      broadcast: (id, event) => broadcasts.push({ id, event }),
    });
    let userId;
    await db.query(
      "INSERT INTO matches (id, home_team, away_team, status) VALUES ($1, 'Alpha', 'Beta', 'live')",
      [matchId],
    );
    try {
      const signup = await request(app).post('/api/auth/signup').send({
        email, password: 'correct-horse-42', name: 'Chat Fan',
      });
      assert.equal(signup.status, 201);
      userId = signup.body.user.id;
      const token = signup.body.token;

      const blocked = await request(app)
        .post(`/api/matches/${matchId}/chat`)
        .set('Authorization', `Bearer ${token}`)
        .send({ text: 'block this' });
      assert.equal(blocked.status, 422);

      for (let index = 0; index < 5; index += 1) {
        const sent = await request(app)
          .post(`/api/matches/${matchId}/chat`)
          .set('Authorization', `Bearer ${token}`)
          .send({ text: `message ${index + 1}` });
        assert.equal(sent.status, 201);
      }
      const limited = await request(app)
        .post(`/api/matches/${matchId}/chat`)
        .set('Authorization', `Bearer ${token}`)
        .send({ text: 'sixth message' });
      assert.equal(limited.status, 429);
      assert.equal(broadcasts.length, 5);
      assert.ok(broadcasts.every(({ id, event }) => id === matchId && event.type === 'chat'));

      const history = await request(app).get(`/api/matches/${matchId}/chat`);
      assert.equal(history.body.messages.length, 5);
      assert.equal(history.body.messages[0].text, 'message 1');
    } finally {
      await db.query('DELETE FROM matches WHERE id = $1', [matchId]);
      if (userId) await db.query('DELETE FROM users WHERE id = $1', [userId]);
    }
  });
});
