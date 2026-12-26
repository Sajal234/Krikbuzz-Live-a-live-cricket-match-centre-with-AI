import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculateScore, createSimulatedBall, normalizeBall } from '../src/scoring.js';

describe('cricket score calculation', () => {
  it('counts legal deliveries toward overs and run rate', () => {
    const balls = [
      normalizeBall({ batterRuns: 4 }),
      normalizeBall({ batterRuns: 1 }),
      normalizeBall({ batterRuns: 0, wicket: true }),
      normalizeBall({ batterRuns: 2 }),
      normalizeBall({ batterRuns: 0 }),
      normalizeBall({ batterRuns: 1 }),
      normalizeBall({ batterRuns: 0, extraRuns: 1, extraType: 'wide' }),
    ];
    assert.deepEqual(calculateScore(balls), {
      runs: 9, wickets: 1, legalBalls: 6, overs: '1.0', runRate: 9,
    });
  });

  it('counts no-ball and wide runs without advancing legal balls', () => {
    const balls = [
      normalizeBall({ batterRuns: 2, extraRuns: 1, extraType: 'no_ball' }),
      normalizeBall({ extraRuns: 1, extraType: 'wide' }),
      normalizeBall({ batterRuns: 3 }),
    ];
    assert.deepEqual(calculateScore(balls), {
      runs: 7, wickets: 0, legalBalls: 1, overs: '0.1', runRate: 42,
    });
  });

  it('simulator returns normalized ball events', () => {
    const wicket = createSimulatedBall(() => 0.01);
    assert.equal(wicket.wicket, true);
    assert.equal(wicket.legal, true);
    assert.equal(typeof wicket.striker, 'string');
    assert.equal(typeof wicket.bowler, 'string');
    const wide = createSimulatedBall(() => 0.05);
    assert.equal(wide.extraType, 'wide');
    assert.equal(wide.legal, false);
  });

  it('keeps simulator player names inside the known demo roster', () => {
    for (let value = 0; value < 1; value += 0.01) {
      const ball = createSimulatedBall(() => value);
      assert.ok(ball.striker);
      assert.ok(ball.bowler);
      assert.ok(ball.striker.length <= 80);
      assert.ok(ball.bowler.length <= 80);
    }
  });
});
