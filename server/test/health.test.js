import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';

describe('GET /api/health', () => {
  it('returns the required health contract', async () => {
    const response = await request(createApp()).get('/api/health');

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { status: 'ok' });
    assert.equal(response.headers['cache-control'], 'no-store');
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

  it('serves the built client and SPA routes from the same app when enabled', async () => {
    const clientDir = await mkdtemp(join(tmpdir(), 'krikbuzz-client-'));
    try {
      await writeFile(join(clientDir, 'index.html'), '<!doctype html><title>Krikbuzz</title>');
      const app = createApp({ serveClient: true, clientDir });
      const home = await request(app).get('/');
      const route = await request(app).get('/match/demo');
      assert.equal(home.status, 200);
      assert.match(home.text, /Krikbuzz/);
      assert.equal(route.status, 200);
      assert.match(route.text, /Krikbuzz/);
    } finally {
      await rm(clientDir, { recursive: true, force: true });
    }
  });
});
