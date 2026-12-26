import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadConfig } from '../src/config.js';

describe('loadConfig', () => {
  it('uses the default port when none is provided', () => {
    assert.deepEqual(loadConfig({}), { PORT: 4000, CLIENT_ORIGINS: [] });
  });

  it('parses a numeric port from the environment', () => {
    assert.deepEqual(loadConfig({ PORT: '4567' }), { PORT: 4567, CLIENT_ORIGINS: [] });
  });

  it('parses a comma-separated browser origin allowlist', () => {
    assert.deepEqual(loadConfig({ CLIENT_ORIGINS: 'https://one.example, https://two.example ' }).CLIENT_ORIGINS,
      ['https://one.example', 'https://two.example']);
  });

  it('rejects invalid ports', () => {
    assert.throws(() => loadConfig({ PORT: 'not-a-port' }));
  });
});
