import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LINEUPS } from '../src/lineups.js';

describe('demo team lineups', () => {
  it('has eleven unique players on each team and five bowling options', () => {
    for (const lineup of Object.values(LINEUPS)) {
      assert.equal(lineup.batters.length, 11);
      assert.equal(new Set(lineup.batters).size, 11);
      assert.equal(lineup.bowlers.length, 5);
      assert.ok(lineup.bowlers.every((name) => lineup.batters.includes(name)));
    }
    assert.equal(new Set(Object.values(LINEUPS).flatMap((lineup) => lineup.batters)).size, 22);
  });
});
