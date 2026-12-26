import { normalizeBall } from './scoring.js';

function toBall(row) {
  return {
    seq: Number(row.seq),
    innings: row.innings,
    batterRuns: row.batter_runs,
    extraRuns: row.extra_runs,
    extraType: row.extra_type,
    totalRuns: row.total_runs,
    wicket: row.is_wicket,
    legal: row.is_legal,
    outcome: row.outcome,
    striker: row.striker,
    bowler: row.bowler,
    createdAt: row.created_at,
  };
}

export function createMatchStore(db) {
  async function listMatches() {
    const result = await db.query(
      `SELECT m.id, m.home_team, m.away_team, m.status, m.innings,
              COALESCE(SUM(b.total_runs), 0)::int AS runs,
              COUNT(*) FILTER (WHERE b.is_wicket)::int AS wickets,
              COUNT(*) FILTER (WHERE b.is_legal)::int AS legal_balls,
              m.last_seq
       FROM matches m LEFT JOIN balls b ON b.match_id = m.id AND b.innings = m.innings
       GROUP BY m.id ORDER BY m.created_at DESC`,
    );
    return result.rows.map((row) => ({
      id: row.id,
      homeTeam: row.home_team,
      awayTeam: row.away_team,
      status: row.status,
      innings: row.innings,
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
      `SELECT seq, innings, batter_runs, extra_runs, extra_type, total_runs,
              is_wicket, is_legal, outcome, striker, bowler, created_at
       FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq ASC`,
      [matchId, since],
    );
    return result.rows.map(toBall);
  }

  async function hasMatch(matchId) {
    const result = await db.query('SELECT 1 FROM matches WHERE id = $1', [matchId]);
    return result.rowCount > 0;
  }

  async function addBall(matchId, input) {
    const ball = normalizeBall(input);
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const match = await client.query(
        'UPDATE matches SET last_seq = last_seq + 1 WHERE id = $1 RETURNING last_seq, innings',
        [matchId],
      );
      if (!match.rowCount) throw new Error('Match not found');
      const seq = Number(match.rows[0].last_seq);
      const row = await client.query(
        `INSERT INTO balls (match_id, seq, innings, batter_runs, extra_runs, extra_type,
                            total_runs, is_wicket, is_legal, outcome, striker, bowler)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         RETURNING seq, innings, batter_runs, extra_runs, extra_type, total_runs,
                   is_wicket, is_legal, outcome, striker, bowler, created_at`,
        [matchId, seq, match.rows[0].innings, ball.batterRuns, ball.extraRuns, ball.extraType,
          ball.totalRuns, ball.wicket, ball.legal, ball.outcome, ball.striker, ball.bowler],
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

  return { listMatches, getBalls, hasMatch, addBall };
}
