import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createDb } from '../src/db.js';
import { createMatchStore } from '../src/matchStore.js';

const canConnect = Boolean(process.env.DATABASE_URL && process.env.JWT_SECRET);
const db = canConnect ? createDb(process.env.DATABASE_URL) : null;
const app = db ? createApp({ db, jwtSecret: process.env.JWT_SECRET }) : null;

after(async () => {
  await db?.close();
});

describe('match and ball API (PostgreSQL integration)', { skip: !canConnect }, () => {
  it('returns the full eleven-player live batting and bowling cards', async () => {
    const demo = (await createMatchStore(db).listMatches()).find((match) => match.id === 'demo');
    assert.ok(demo);
    assert.equal(demo.battingCard.length, 11);
    assert.equal(demo.bowlingCard.length, 5);
    assert.equal(demo.currentBatters.length, 2);
    assert.equal(demo.battingCard.filter((player) => player.active).length, 2);
    assert.ok(demo.bowlingCard.every((player) => Number.isFinite(player.wickets)));
  });

  it('lists the demo match and returns sequenced balls after since', async () => {
    const id = `test-${randomUUID()}`;
    const store = createMatchStore(db);
    await db.query(
      "INSERT INTO matches (id, home_team, away_team, status) VALUES ($1, 'Alpha', 'Beta', 'live')",
      [id],
    );
    try {
      const first = await store.addBall(id, { batterRuns: 4 });
      const second = await store.addBall(id, { batterRuns: 1 });
      assert.equal(second.seq, first.seq + 1);

      const listed = await request(app).get('/api/matches');
      assert.equal(listed.status, 200);
      assert.ok(listed.body.matches.some((match) => match.id === 'demo'));
      const savedMatch = listed.body.matches.find((match) => match.id === id);
      assert.equal(savedMatch.currentOver, 1);
      assert.deepEqual(savedMatch.score, {
        runs: 5, wickets: 0, legalBalls: 2, overs: '0.2', runRate: 15,
      });

      const replay = await request(app).get(`/api/matches/${id}/balls?since=${first.seq}`);
      assert.equal(replay.status, 200);
      assert.deepEqual(replay.body.balls.map((ball) => ball.seq), [second.seq]);

      const invalid = await request(app).get(`/api/matches/${id}/balls?since=-1`);
      assert.equal(invalid.status, 400);

      const missing = await request(app).get('/api/matches/missing-match/balls');
      assert.equal(missing.status, 404);
    } finally {
      await db.query('DELETE FROM matches WHERE id = $1', [id]);
    }
  });

  it('starts the next T20 innings at 20 overs instead of allowing a 21st', async () => {
    const id = `t20-limit-${randomUUID()}`;
    const store = createMatchStore(db);
    await db.query(
      "INSERT INTO matches (id, home_team, away_team, status) VALUES ($1, 'Alpha', 'Beta', 'live')",
      [id],
    );
    try {
      await db.query(
        `INSERT INTO balls (match_id, seq, innings, cycle, over_number, total_runs, is_legal, outcome)
         SELECT $1, seq, 1, 1, CEIL(seq / 6.0)::int, 0, true, '0' FROM generate_series(1, 119) AS seq`,
        [id],
      );
      await db.query('UPDATE matches SET last_seq = 119, current_over = 20, over_legal_balls = 5 WHERE id = $1', [id]);

      const lastBall = await store.addBall(id, { batterRuns: 1, striker: 'Aarav Mehta', bowler: 'Veer Singh' });
      const current = (await store.listMatches()).find((match) => match.id === id);

      assert.equal(lastBall.innings, 1);
      assert.equal(lastBall.over, 20);
      assert.equal(current.innings, 2);
      assert.equal(current.cycle, 1);
      assert.equal(current.currentOver, 1);
      assert.deepEqual(current.score, { runs: 0, wickets: 0, legalBalls: 0, overs: '0.0', runRate: 0 });
    } finally {
      await db.query('DELETE FROM matches WHERE id = $1', [id]);
    }
  });

  it('ends an innings immediately on the tenth wicket', async () => {
    const id = `wicket-limit-${randomUUID()}`;
    const store = createMatchStore(db);
    await db.query(
      "INSERT INTO matches (id, home_team, away_team, status) VALUES ($1, 'Alpha', 'Beta', 'live')",
      [id],
    );
    try {
      await db.query(
        `INSERT INTO balls (match_id, seq, innings, cycle, over_number, is_wicket, total_runs, is_legal, outcome)
         SELECT $1, seq, 1, 1, CEIL(seq / 6.0)::int, seq <= 9, 0, true, CASE WHEN seq <= 9 THEN 'W' ELSE '0' END
         FROM generate_series(1, 55) AS seq`,
        [id],
      );
      await db.query('UPDATE matches SET last_seq = 55, current_over = 10, over_legal_balls = 5 WHERE id = $1', [id]);

      await store.addBall(id, { wicket: true, striker: 'Aarav Mehta', bowler: 'Veer Singh' });
      const current = (await store.listMatches()).find((match) => match.id === id);

      assert.equal(current.innings, 2);
      assert.equal(current.score.wickets, 0);
      assert.equal(current.currentOver, 1);
    } finally {
      await db.query('DELETE FROM matches WHERE id = $1', [id]);
    }
  });

  it('loops a completed second T20 innings into a new demo cycle', async () => {
    const id = `cycle-limit-${randomUUID()}`;
    const store = createMatchStore(db);
    await db.query(
      "INSERT INTO matches (id, home_team, away_team, status, innings, cycle) VALUES ($1, 'Alpha', 'Beta', 'live', 2, 7)",
      [id],
    );
    try {
      await db.query(
        `INSERT INTO balls (match_id, seq, innings, cycle, over_number, total_runs, is_legal, outcome)
         SELECT $1, seq, 2, 7, CEIL(seq / 6.0)::int, 0, true, '0' FROM generate_series(1, 119) AS seq`,
        [id],
      );
      await db.query('UPDATE matches SET last_seq = 119, current_over = 20, over_legal_balls = 5 WHERE id = $1', [id]);

      const finalBall = await store.addBall(id, { batterRuns: 2, striker: 'Aarav Mehta', bowler: 'Veer Singh' });
      const current = (await store.listMatches()).find((match) => match.id === id);

      assert.equal(finalBall.innings, 2);
      assert.equal(finalBall.cycle, 7);
      assert.equal(current.innings, 1);
      assert.equal(current.cycle, 8);
      assert.equal(current.currentOver, 1);
      assert.equal(current.battingTeam, 'Alpha');
    } finally {
      await db.query('DELETE FROM matches WHERE id = $1', [id]);
    }
  });

  it('keeps the striker until out, rotates strike, replaces a dismissed batter, and records the bowler', async () => {
    const id = `player-state-${randomUUID()}`;
    const store = createMatchStore(db);
    await db.query(
      "INSERT INTO matches (id, home_team, away_team, status) VALUES ($1, 'Mumbai Meteors', 'Delhi Dynamos', 'live')",
      [id],
    );
    try {
      const single = await store.addBall(id, { batterRuns: 1 });
      assert.equal(single.striker, 'Aarav Mehta');
      assert.equal(single.bowler, 'Lakshya Roy');
      assert.deepEqual((await store.getFacts(id)).currentBatters, ['Kabir Shah', 'Aarav Mehta']);

      const wicket = await store.addBall(id, { wicket: true });
      assert.equal(wicket.striker, 'Kabir Shah');
      assert.equal(wicket.bowler, 'Lakshya Roy');
      const match = (await store.listMatches()).find((item) => item.id === id);
      assert.deepEqual(match.currentBatters, ['Rohan Iyer', 'Aarav Mehta']);
      assert.equal(match.battingCard.find((player) => player.name === 'Kabir Shah').dismissed, true);
      assert.equal(match.bowlingCard[0].wickets, 1);
      assert.deepEqual(await store.getFacts(id).then((facts) => facts.topBowler), { name: 'Lakshya Roy', wickets: 1 });
    } finally {
      await db.query('DELETE FROM matches WHERE id = $1', [id]);
    }
  });
});
