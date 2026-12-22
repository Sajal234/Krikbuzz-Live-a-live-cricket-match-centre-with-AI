import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createDb } from '../src/db.js';

const canConnect = Boolean(process.env.DATABASE_URL && process.env.JWT_SECRET);
const db = canConnect ? createDb(process.env.DATABASE_URL) : null;
const app = db ? createApp({ db, jwtSecret: process.env.JWT_SECRET }) : null;

after(async () => {
  await db?.close();
});

describe('authentication API (PostgreSQL integration)', { skip: !canConnect }, () => {
  it('signs up a fan, logs in, and enforces server-side roles', async () => {
    const email = `test-${randomUUID()}@example.com`;
    let userId;

    try {
      const signup = await request(app)
        .post('/api/auth/signup')
        .send({ email, password: 'correct-horse-42', name: 'Test Fan', role: 'admin' });

      assert.equal(signup.status, 201);
      assert.equal(signup.body.user.role, 'fan');
      assert.equal(signup.body.user.email, email);
      assert.ok(signup.body.token);
      assert.equal('password_hash' in signup.body.user, false);
      userId = signup.body.user.id;

      const login = await request(app)
        .post('/api/auth/login')
        .send({ email: email.toUpperCase(), password: 'correct-horse-42' });
      assert.equal(login.status, 200);
      assert.equal(login.body.user.id, userId);

      const me = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${login.body.token}`);
      assert.deepEqual(me.body, { user: { id: userId, role: 'fan' } });

      const admin = await request(app)
        .get('/api/admin/check')
        .set('Authorization', `Bearer ${login.body.token}`);
      assert.equal(admin.status, 403);

      const badLogin = await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'wrong-password' });
      assert.equal(badLogin.status, 401);

      const duplicate = await request(app)
        .post('/api/auth/signup')
        .send({ email, password: 'correct-horse-42', name: 'Again' });
      assert.equal(duplicate.status, 409);
    } finally {
      if (userId) await db.query('DELETE FROM users WHERE id = $1', [userId]);
    }
  });

  it('rejects malformed signup input', async () => {
    const response = await request(app)
      .post('/api/auth/signup')
      .send({ email: 'nope', password: 'short', name: '' });
    assert.equal(response.status, 400);
  });

  it('rejects protected requests without a token', async () => {
    const response = await request(app).get('/api/auth/me');
    assert.equal(response.status, 401);
  });
});
