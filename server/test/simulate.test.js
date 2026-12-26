import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';

describe('admin match simulation route', () => {
  it('requires an admin bearer token before simulating a ball', async () => {
    const secret = 'test-secret-for-simulation-route';
    const simulatedMatches = [];
    const app = createApp({
      db: {},
      jwtSecret: secret,
      simulateMatch: async (matchId) => {
        simulatedMatches.push(matchId);
        return { type: 'ball', seq: 12 };
      },
    });
    const fanToken = jwt.sign({ sub: 'fan-1', role: 'fan' }, secret);
    const adminToken = jwt.sign({ sub: 'admin-1', role: 'admin' }, secret);

    const anonymous = await request(app).post('/api/matches/demo/simulate');
    assert.equal(anonymous.status, 401);

    const fan = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`);
    assert.equal(fan.status, 403);

    const admin = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(admin.status, 201);
    assert.deepEqual(admin.body, { ball: { type: 'ball', seq: 12 } });
    assert.deepEqual(simulatedMatches, ['demo']);
  });
});
