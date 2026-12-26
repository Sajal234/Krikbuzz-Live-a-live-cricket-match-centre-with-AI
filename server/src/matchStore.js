import { normalizeBall } from './scoring.js';

function toBall(row) {
  return {
    seq: Number(row.seq),
    innings: row.innings,
    cycle: row.cycle,
    over: row.over_number,
    batterRuns: row.batter_runs,
    extraRuns: row.extra_runs,
    extraType: row.extra_type,
    totalRuns: row.total_runs,
    wicket: row.is_wicket,
    legal: row.is_legal,
    outcome: row.outcome,
    commentary: row.commentary,
    striker: row.striker,
    bowler: row.bowler,
    createdAt: row.created_at,
  };
}

export function createMatchStore(db) {
  async function listMatches() {
    const result = await db.query(
      `SELECT m.id, m.home_team, m.away_team, m.status, m.innings, m.cycle, m.current_over,
              COALESCE(SUM(b.total_runs), 0)::int AS runs,
              COUNT(*) FILTER (WHERE b.is_wicket)::int AS wickets,
              COUNT(*) FILTER (WHERE b.is_legal)::int AS legal_balls,
              m.last_seq
       FROM matches m LEFT JOIN balls b ON b.match_id = m.id AND b.innings = m.innings AND b.cycle = m.cycle
       GROUP BY m.id ORDER BY m.created_at DESC`,
    );
    return result.rows.map((row) => ({
      id: row.id,
      homeTeam: row.home_team,
      awayTeam: row.away_team,
      status: row.status,
      innings: row.innings,
      cycle: row.cycle,
      battingTeam: row.innings === 1 ? row.home_team : row.away_team,
      currentOver: row.current_over,
      score: {
        runs: row.runs,
        wickets: row.wickets,
        legalBalls: row.legal_balls,
        overs: `${Math.floor(row.legal_balls / 6)}.${row.legal_balls % 6}`,
        runRate: row.legal_balls === 0 ? 0 : Number((row.runs * 6 / row.legal_balls).toFixed(2)),
      },
      wickets: row.wickets,
      legalBalls: row.legal_balls,
      seq: Number(row.last_seq),
    }));
  }

  async function getBalls(matchId, since = 0) {
    const result = await db.query(
      `SELECT seq, innings, cycle, over_number, batter_runs, extra_runs, extra_type, total_runs,
              is_wicket, is_legal, outcome, striker, bowler, commentary, created_at
       FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq ASC`,
      [matchId, since],
    );
    return result.rows.map(toBall);
  }

  async function hasMatch(matchId) {
    const result = await db.query('SELECT 1 FROM matches WHERE id = $1', [matchId]);
    return result.rowCount > 0;
  }

  async function saveCommentary(matchId, seq, commentary) {
    await db.query('UPDATE balls SET commentary = $3 WHERE match_id = $1 AND seq = $2', [matchId, seq, commentary]);
  }

  async function getFacts(matchId) {
    const match = await db.query(
      `SELECT m.id, m.home_team, m.away_team, m.innings, m.cycle,
              COALESCE(SUM(b.total_runs), 0)::int AS runs,
              COUNT(*) FILTER (WHERE b.is_wicket)::int AS wickets,
              COUNT(*) FILTER (WHERE b.is_legal)::int AS legal_balls
       FROM matches m LEFT JOIN balls b ON b.match_id = m.id AND b.innings = m.innings AND b.cycle = m.cycle
       WHERE m.id = $1 GROUP BY m.id`,
      [matchId],
    );
    if (!match.rowCount) return null;
    const row = match.rows[0];
    const top = await db.query(
      `SELECT striker AS name, SUM(batter_runs)::int AS runs
       FROM balls WHERE match_id = $1 AND innings = $2 AND cycle = $3 AND striker IS NOT NULL
       GROUP BY striker ORDER BY runs DESC, name ASC LIMIT 1`,
      [matchId, row.innings, row.cycle],
    );
    const latest = await db.query(
      `SELECT seq, outcome, total_runs, is_wicket FROM balls
       WHERE match_id = $1 AND innings = $2 AND cycle = $3 ORDER BY seq DESC LIMIT 1`,
      [matchId, row.innings, row.cycle],
    );
    const legalBalls = row.legal_balls;
    return {
      matchId: row.id,
      teams: [row.home_team, row.away_team],
      innings: row.innings,
      cycle: row.cycle,
      score: {
        runs: row.runs,
        wickets: row.wickets,
        overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
        runRate: legalBalls === 0 ? 0 : Number((row.runs * 6 / legalBalls).toFixed(2)),
      },
      topScorer: top.rows[0] ?? null,
      lastBall: latest.rows[0] ?? null,
    };
  }

  async function addBall(matchId, input) {
    const ball = normalizeBall(input);
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const match = await client.query(
        'SELECT last_seq, innings, cycle, current_over, over_legal_balls FROM matches WHERE id = $1 FOR UPDATE',
        [matchId],
      );
      if (!match.rowCount) throw new Error('Match not found');
      const seq = Number(match.rows[0].last_seq) + 1;
      const overNumber = match.rows[0].current_over;
      const nextLegalBalls = match.rows[0].over_legal_balls + Number(ball.legal);
      const overComplete = nextLegalBalls === 6;
      const row = await client.query(
        `INSERT INTO balls (match_id, seq, innings, cycle, over_number, batter_runs, extra_runs, extra_type,
                            total_runs, is_wicket, is_legal, outcome, striker, bowler)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING seq, innings, cycle, over_number, batter_runs, extra_runs, extra_type, total_runs,
                   is_wicket, is_legal, outcome, striker, bowler, commentary, created_at`,
        [matchId, seq, match.rows[0].innings, match.rows[0].cycle, overNumber, ball.batterRuns, ball.extraRuns,
          ball.extraType, ball.totalRuns, ball.wicket, ball.legal, ball.outcome, ball.striker, ball.bowler],
      );
      const inningTotals = await client.query(
        `SELECT COUNT(*) FILTER (WHERE is_wicket)::int AS wickets,
                COUNT(*) FILTER (WHERE is_legal)::int AS legal_balls
         FROM balls WHERE match_id = $1 AND innings = $2 AND cycle = $3`,
        [matchId, match.rows[0].innings, match.rows[0].cycle],
      );
      const inningsComplete = inningTotals.rows[0].legal_balls >= 120 || inningTotals.rows[0].wickets >= 10;
      if (overComplete || inningsComplete) {
        const overRuns = await client.query(
          'SELECT COALESCE(SUM(total_runs), 0)::int AS runs FROM balls WHERE match_id = $1 AND innings = $2 AND cycle = $3 AND over_number = $4',
          [matchId, match.rows[0].innings, match.rows[0].cycle, overNumber],
        );
        const actualBucket = overRuns.rows[0].runs <= 5 ? '0-5' : overRuns.rows[0].runs <= 10 ? '6-10' : '11+';
        await client.query(
          `UPDATE predictions SET points = CASE
             WHEN bucket = $5 THEN 10
             WHEN abs(CASE bucket WHEN '0-5' THEN 0 WHEN '6-10' THEN 1 ELSE 2 END - $6) = 1 THEN 3
             ELSE 0 END
           WHERE match_id = $1 AND innings = $2 AND cycle = $3 AND over_number = $4`,
          [matchId, match.rows[0].innings, match.rows[0].cycle, overNumber, actualBucket,
            actualBucket === '0-5' ? 0 : actualBucket === '6-10' ? 1 : 2],
        );
      }
      await client.query(
        `UPDATE matches SET last_seq = $2,
           innings = CASE WHEN $5 AND innings = 1 THEN 2 WHEN $5 AND innings = 2 THEN 1 ELSE innings END,
           cycle = CASE WHEN $5 AND innings = 2 THEN cycle + 1 ELSE cycle END,
           current_over = CASE WHEN $5 THEN 1 WHEN $4 THEN current_over + 1 ELSE current_over END,
           over_legal_balls = CASE WHEN $5 OR $4 THEN 0 ELSE $3 END,
           over_started = NOT ($5 OR $4)
         WHERE id = $1`,
        [matchId, seq, nextLegalBalls, overComplete, inningsComplete],
      );
      await client.query('COMMIT');
      return toBall(row.rows[0]);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  return { listMatches, getBalls, hasMatch, addBall, saveCommentary, getFacts };
}
