import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { retryDeadlocks } from '../src/migrationRetry.js';

describe('migration deadlock retries', () => {
  it('retries PostgreSQL deadlocks with backoff and returns after success', async () => {
    let calls = 0;
    const waits = [];
    const retries = [];
    const result = await retryDeadlocks(async () => {
      calls += 1;
      if (calls < 3) throw Object.assign(new Error('deadlock detected'), { code: '40P01' });
      return 'migrated';
    }, {
      wait: async (ms) => waits.push(ms),
      onRetry: (retry) => retries.push(retry),
    });

    assert.equal(result, 'migrated');
    assert.equal(calls, 3);
    assert.deepEqual(waits, [250, 500]);
    assert.deepEqual(retries.map(({ nextAttempt }) => nextAttempt), [2, 3]);
  });

  it('does not retry other errors', async () => {
    const failure = Object.assign(new Error('connection refused'), { code: 'ECONNREFUSED' });
    let calls = 0;

    await assert.rejects(retryDeadlocks(async () => {
      calls += 1;
      throw failure;
    }, { wait: async () => assert.fail('unexpected retry') }), failure);
    assert.equal(calls, 1);
  });

  it('stops after the configured maximum attempts', async () => {
    const failure = Object.assign(new Error('deadlock detected'), { code: '40P01' });
    let calls = 0;

    await assert.rejects(retryDeadlocks(async () => {
      calls += 1;
      throw failure;
    }, { maxAttempts: 3, wait: async () => {} }), failure);
    assert.equal(calls, 3);
  });
});
