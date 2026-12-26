import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createCommentaryPublisher, fallbackCommentary, getCommentaryVariants } from '../src/commentary.js';

describe('ball commentary', () => {
  it('has four randomized lines for every simulated outcome and the main cricket extras', () => {
    const cases = [
      [{ wicket: true }, 'Wicket!'],
      [{ extraType: 'wide', batterRuns: 0 }, 'Wide called.'],
      [{ extraType: 'no_ball', batterRuns: 0 }, 'No-ball called.'],
      ...[0, 1, 2, 3, 4, 5, 6].map((batterRuns) => [{ batterRuns }, `${batterRuns}`]),
    ];
    for (const [ball] of cases) {
      const variants = getCommentaryVariants(ball);
      assert.equal(variants.length, 4);
      assert.ok(variants.every((line) => typeof line === 'string' && line.length > 0));
      assert.equal(fallbackCommentary(ball, () => 0), variants[0]);
      assert.equal(fallbackCommentary(ball, () => 0.99), variants[3]);
    }
  });

  it('persists and broadcasts fallback commentary immediately when Gemini fails', async () => {
    const saved = [];
    const events = [];
    const publisher = createCommentaryPublisher({
      ai: { commentary: async () => { throw new Error('Gemini unavailable'); } },
      matchStore: { saveCommentary: async (...args) => saved.push(args) },
      broadcast: (...args) => events.push(args),
      random: () => 0,
    });
    const line = await publisher.publish('demo', { seq: 42, batterRuns: 4 });
    await new Promise((resolve) => setImmediate(resolve));

    assert.match(line, /Four!/);
    assert.deepEqual(saved, [['demo', 42, line]]);
    assert.deepEqual(events, [['demo', { type: 'commentary', seq: 42, text: line, source: 'fallback' }]]);
  });

  it('upgrades the fallback to AI commentary when generation succeeds', async () => {
    let finishGeneration;
    const saved = [];
    const events = [];
    const publisher = createCommentaryPublisher({
      ai: { commentary: () => new Promise((resolve) => { finishGeneration = resolve; }) },
      matchStore: { saveCommentary: async (...args) => saved.push(args) },
      broadcast: (...args) => events.push(args),
      random: () => 0,
    });
    await publisher.publish('demo', { seq: 43, wicket: true });
    assert.equal(events.length, 1);
    finishGeneration('Gemini calls the wicket.');
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(saved.length, 2);
    assert.equal(events[1][1].source, 'ai');
    assert.equal(events[1][1].text, 'Gemini calls the wicket.');
  });
});
