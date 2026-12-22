import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadConfig } from '../src/config.js';

describe('loadConfig', () => {
  it('uses the default port when none is provided', () => {
    assert.deepEqual(loadConfig({}), { PORT: 4000 });
  });

  it('parses a numeric port from the environment', () => {
    assert.deepEqual(loadConfig({ PORT: '4567' }), { PORT: 4567 });
  });

  it('rejects invalid ports', () => {
    assert.throws(() => loadConfig({ PORT: 'not-a-port' }));
  });
});
