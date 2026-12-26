import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';

describe('GET /api/health', () => {
  it('returns the required health contract', async () => {
    const response = await request(createApp()).get('/api/health');

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { status: 'ok' });
  });

  it('allows only configured browser origins through the API CORS boundary', async () => {
    const app = createApp({ clientOrigins: ['https://krikbuzz.example'] });
    const allowed = await request(app).options('/api/health')
      .set('Origin', 'https://krikbuzz.example')
      .set('Access-Control-Request-Method', 'GET');
    assert.equal(allowed.status, 204);
    assert.equal(allowed.headers['access-control-allow-origin'], 'https://krikbuzz.example');

    const denied = await request(app).options('/api/health')
      .set('Origin', 'https://other.example')
      .set('Access-Control-Request-Method', 'GET');
    assert.equal(denied.status, 403);
  });
});
