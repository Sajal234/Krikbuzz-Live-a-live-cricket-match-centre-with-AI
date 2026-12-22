import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { startDemoSimulator } from '../src/simulator.js';

describe('demo simulator', () => {
  it('writes demo balls on the configured interval and stops cleanly', async () => {
    const writes = [];
    const stop = startDemoSimulator({
      addBall: async (matchId, ball) => writes.push({ matchId, ball }),
    }, { intervalMs: 5 });
    await new Promise((resolve) => setTimeout(resolve, 24));
    stop();
    const countWhenStopped = writes.length;
    await new Promise((resolve) => setTimeout(resolve, 12));
    assert.ok(countWhenStopped >= 2);
    assert.equal(writes.length, countWhenStopped);
    assert.ok(writes.every((item) => item.matchId === 'demo'));
  });
});
