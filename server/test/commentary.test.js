import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createCommentaryPublisher, getCommentaryVariants, selectBallCommentary } from '../src/commentary.js';

describe('ball commentary', () => {
  it('has four randomized lines for every simulated outcome and the main cricket extras', () => {
    const cases = [
      [{ wicket: true }, 'Wicket!'],
      [{ extraType: 'wide', batterRuns: 0 }, 'Wide called.'],
      [{ extraType: 'no_ball', batterRuns: 0 }, 'No-ball called.'],
      [{ extraType: 'bye', batterRuns: 0 }, 'bye'],
      [{ extraType: 'leg_bye', batterRuns: 0 }, 'leg bye'],
      ...[0, 1, 2, 3, 4, 5, 6].map((batterRuns) => [{ batterRuns }, `${batterRuns}`]),
    ];
    for (const [ball] of cases) {
      const variants = getCommentaryVariants(ball);
      assert.equal(variants.length, 4);
      assert.ok(variants.every((line) => typeof line === 'string' && line.length > 0 && !/[\r\n]/.test(line)));
      assert.equal(selectBallCommentary(ball, () => 0), variants[0]);
      assert.equal(selectBallCommentary(ball, () => 0.99), variants[3]);
    }
  });

  it('persists and broadcasts one hard-coded line without making any model call', async () => {
    const saved = [];
    const events = [];
    let aiCalled = false;
    const publisher = createCommentaryPublisher({
      ai: { commentary: () => { aiCalled = true; } },
      matchStore: { saveCommentary: async (...args) => saved.push(args) },
      broadcast: (...args) => events.push(args),
      random: () => 0,
    });
    const line = await publisher.publish('demo', { seq: 42, batterRuns: 4 });

    assert.match(line, /Four!/);
    assert.equal(aiCalled, false);
    assert.deepEqual(saved, [['demo', 42, line]]);
    assert.deepEqual(events, [['demo', { type: 'commentary', seq: 42, text: line, source: 'hardcoded' }]]);
  });
});
