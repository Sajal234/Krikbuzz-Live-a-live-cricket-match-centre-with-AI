import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import 'dotenv/config';
import request from 'supertest';
import { after, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { createDb } from '../src/db.js';
import { createMatchStore } from '../src/matchStore.js';
import { createInningsSummaryService } from '../src/inningsSummary.js';

const facts = {
  matchId: 'demo',
  cycle: 2,
  innings: 1,
  team: 'Mumbai Meteors',
  score: { runs: 155, wickets: 8, overs: '20.0' },
  topScorer: { name: 'Aarav Mehta', runs: 54 },
  topBowler: { name: 'Veer Singh', wickets: 3 },
  bestOver: { over: 16, runs: 18 },
};

function service(ai) {
  let saved;
  const matchStore = {
    getInningsSummaryFacts: async () => facts,
    saveInningsSummary: async (summary) => { saved = summary; return summary; },
    listInningsSummaries: async () => saved ? [saved] : [],
  };
  return { summaryService: createInningsSummaryService(matchStore, ai), getSaved: () => saved };
}

describe('three-highlight innings summary', () => {
  it('uses deterministic scorecard highlights when Gemini is unavailable', async () => {
    const { summaryService } = service({ inningsSummary: async () => { throw new Error('Gemini unavailable'); } });
    const summary = await summaryService.create('demo', 1, 2);
    assert.deepEqual(summary.highlights, [
      'Aarav Mehta top-scored with 54 runs.',
      'Veer Singh led the bowling with 3 wickets.',
      'Over 16 was the highest-scoring over with 18 runs.',
    ]);
  });

  it('accepts three AI highlights only when their numbers and key player names match stored facts', async () => {
    const { summaryService } = service({
      inningsSummary: async () => ({ highlights: [
        'Aarav Mehta led the batting with 54 runs.',
        'Veer Singh took 3 wickets.',
        'Over 16 produced 18 runs.',
      ] }),
    });
    const summary = await summaryService.create('demo', 1, 2);
    assert.equal(summary.highlights[0], 'Aarav Mehta led the batting with 54 runs.');
    assert.equal(summary.highlights.length, 3);
  });

  it('rejects invented figures and falls back to match facts', async () => {
    const { summaryService, getSaved } = service({
      inningsSummary: async () => ({ highlights: [
        'Aarav Mehta scored 90 runs.',
        'Veer Singh took 3 wickets.',
        'Over 16 produced 18 runs.',
      ] }),
    });
    await summaryService.create('demo', 1, 2);
    assert.equal(getSaved().highlights[0], 'Aarav Mehta top-scored with 54 runs.');
  });
});

const canConnect = Boolean(process.env.DATABASE_URL);
const db = canConnect ? createDb(process.env.DATABASE_URL) : null;
const app = db ? createApp({ db }) : null;

after(async () => {
  await db?.close();
});

describe('innings summary persistence (PostgreSQL integration)', { skip: !canConnect }, () => {
  it('derives stored scorecard facts, saves one summary per innings, and serves it after reload', async () => {
    const id = `summary-${randomUUID()}`;
    await db.query(
      "INSERT INTO matches (id, home_team, away_team, status) VALUES ($1, 'Mumbai Meteors', 'Delhi Dynamos', 'live')",
      [id],
    );
    try {
      await db.query(
        `INSERT INTO balls (match_id, seq, innings, cycle, over_number, batter_runs, total_runs,
                            is_wicket, is_legal, outcome, striker, bowler)
         VALUES ($1, 1, 1, 4, 1, 4, 4, false, true, '4', 'Aarav Mehta', 'Lakshya Roy'),
                ($1, 2, 1, 4, 1, 1, 1, true, true, 'W', 'Kabir Shah', 'Lakshya Roy'),
                ($1, 3, 1, 4, 1, 6, 6, false, true, '6', 'Aarav Mehta', 'Lakshya Roy')`,
        [id],
      );
      const store = createMatchStore(db);
      const summaries = createInningsSummaryService(store, {});
      const summary = await summaries.create(id, 1, 4);
      assert.deepEqual(summary.score, { runs: 11, wickets: 1, overs: '0.3' });
      assert.deepEqual(summary.highlights, [
        'Aarav Mehta top-scored with 10 runs.',
        'Lakshya Roy led the bowling with 1 wicket.',
        'Over 1 was the highest-scoring over with 11 runs.',
      ]);
      assert.equal((await summaries.create(id, 1, 4)).createdAt.toISOString(), summary.createdAt.toISOString());

      const response = await request(app).get(`/api/matches/${id}/summaries`);
      assert.equal(response.status, 200);
      assert.equal(response.body.summaries.length, 1);
      assert.deepEqual(response.body.summaries[0].highlights, summary.highlights);
      assert.equal((await request(app).get('/api/matches/not-a-match/summaries')).status, 404);
    } finally {
      await db.query('DELETE FROM matches WHERE id = $1', [id]);
    }
  });
});
