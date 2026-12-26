import { normalizeBall } from './scoring.js';
import { getLineup } from './lineups.js';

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
      `SELECT m.id, m.home_team, m.away_team, m.status, m.innings, m.cycle, m.current_over, m.over_started,
              m.current_striker, m.current_non_striker,
              COALESCE(SUM(b.total_runs), 0)::int AS runs,
              COUNT(*) FILTER (WHERE b.is_wicket)::int AS wickets,
              COUNT(*) FILTER (WHERE b.is_legal)::int AS legal_balls,
              m.last_seq
       FROM matches m LEFT JOIN balls b ON b.match_id = m.id AND b.innings = m.innings AND b.cycle = m.cycle
       GROUP BY m.id ORDER BY m.created_at DESC`,
    );
    return Promise.all(result.rows.map(async (row) => {
      const battingTeam = row.innings === 1 ? row.home_team : row.away_team;
      const bowlingTeam = row.innings === 1 ? row.away_team : row.home_team;
      const battingLineup = getLineup(battingTeam);
      const bowlingLineup = getLineup(bowlingTeam);
      const [battingStats, bowlingStats] = await Promise.all([
        db.query(
          `SELECT striker AS name, SUM(batter_runs)::int AS runs,
                  COUNT(*) FILTER (WHERE extra_type IS DISTINCT FROM 'wide')::int AS balls,
                  COUNT(*) FILTER (WHERE batter_runs = 4)::int AS fours,
                  COUNT(*) FILTER (WHERE batter_runs = 6)::int AS sixes,
                  BOOL_OR(is_wicket) AS dismissed
           FROM balls WHERE match_id = $1 AND innings = $2 AND cycle = $3 AND striker IS NOT NULL
           GROUP BY striker`,
          [row.id, row.innings, row.cycle],
        ),
        db.query(
          `SELECT bowler AS name, COUNT(*) FILTER (WHERE is_legal)::int AS legal_balls,
                  SUM(total_runs)::int AS runs, COUNT(*) FILTER (WHERE is_wicket)::int AS wickets
           FROM balls WHERE match_id = $1 AND innings = $2 AND cycle = $3 AND bowler IS NOT NULL
           GROUP BY bowler`,
          [row.id, row.innings, row.cycle],
        ),
      ]);
      const batterRows = new Map(battingStats.rows.map((stat) => [stat.name, stat]));
      const bowlerRows = new Map(bowlingStats.rows.map((stat) => [stat.name, stat]));
      const battingCard = (battingLineup?.batters ?? []).map((name) => {
        const stat = batterRows.get(name);
        return {
          name,
          runs: stat?.runs ?? 0,
          balls: stat?.balls ?? 0,
          fours: stat?.fours ?? 0,
          sixes: stat?.sixes ?? 0,
          dismissed: stat?.dismissed ?? false,
          active: name === row.current_striker || name === row.current_non_striker,
        };
      });
      const bowlingCard = (bowlingLineup?.bowlers ?? []).map((name) => {
        const stat = bowlerRows.get(name);
        const legalBalls = stat?.legal_balls ?? 0;
        return {
          name,
          runs: stat?.runs ?? 0,
          wickets: stat?.wickets ?? 0,
          overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
        };
      });
      return {
        id: row.id,
        homeTeam: row.home_team,
        awayTeam: row.away_team,
        status: row.status,
        innings: row.innings,
        cycle: row.cycle,
        battingTeam,
        currentOver: row.current_over,
        overStarted: row.over_started,
        predictionOver: row.over_started && row.current_over >= 20 ? null : row.current_over + Number(row.over_started),
        currentBatters: [row.current_striker, row.current_non_striker].filter(Boolean),
        battingCard,
        bowlingCard,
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
      };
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

  async function getLatestSeq(matchId) {
    const result = await db.query('SELECT last_seq FROM matches WHERE id = $1', [matchId]);
    return result.rowCount ? Number(result.rows[0].last_seq) : null;
  }

  async function getInningsSummaryFacts(matchId, innings, cycle) {
    const result = await db.query(
      `SELECT m.home_team, m.away_team,
              COALESCE(SUM(b.total_runs), 0)::int AS runs,
              COUNT(*) FILTER (WHERE b.is_wicket)::int AS wickets,
              COUNT(*) FILTER (WHERE b.is_legal)::int AS legal_balls
       FROM matches m LEFT JOIN balls b
         ON b.match_id = m.id AND b.innings = $2 AND b.cycle = $3
       WHERE m.id = $1 GROUP BY m.id`,
      [matchId, innings, cycle],
    );
    if (!result.rowCount) return null;
    const row = result.rows[0];
    const battingTeam = innings === 1 ? row.home_team : row.away_team;
    const [scorer, bowler, bestOver] = await Promise.all([
      db.query(
        `SELECT striker AS name, SUM(batter_runs)::int AS runs
         FROM balls WHERE match_id = $1 AND innings = $2 AND cycle = $3 AND striker IS NOT NULL
         GROUP BY striker ORDER BY runs DESC, name ASC LIMIT 1`,
        [matchId, innings, cycle],
      ),
      db.query(
        `SELECT bowler AS name, COUNT(*) FILTER (WHERE is_wicket)::int AS wickets
         FROM balls WHERE match_id = $1 AND innings = $2 AND cycle = $3 AND bowler IS NOT NULL
         GROUP BY bowler ORDER BY wickets DESC, name ASC LIMIT 1`,
        [matchId, innings, cycle],
      ),
      db.query(
        `SELECT over_number AS over, SUM(total_runs)::int AS runs
         FROM balls WHERE match_id = $1 AND innings = $2 AND cycle = $3
         GROUP BY over_number ORDER BY runs DESC, over_number ASC LIMIT 1`,
        [matchId, innings, cycle],
      ),
    ]);
    return {
      matchId,
      cycle,
      innings,
      team: battingTeam,
      score: { runs: row.runs, wickets: row.wickets, overs: `${Math.floor(row.legal_balls / 6)}.${row.legal_balls % 6}` },
      topScorer: scorer.rows[0] ?? null,
      topBowler: bowler.rows[0] ?? null,
      bestOver: bestOver.rows[0] ?? null,
    };
  }

  async function saveInningsSummary(summary) {
    const saved = await db.query(
      `INSERT INTO innings_summaries (match_id, cycle, innings, team, score_runs, wickets, overs, highlights)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
       ON CONFLICT (match_id, cycle, innings) DO NOTHING
       RETURNING match_id, cycle, innings, team, score_runs, wickets, overs, highlights, created_at`,
      [summary.matchId, summary.cycle, summary.innings, summary.team, summary.score.runs,
        summary.score.wickets, summary.score.overs, JSON.stringify(summary.highlights)],
    );
    if (saved.rowCount) return toSummary(saved.rows[0]);
    const existing = await db.query(
      `SELECT match_id, cycle, innings, team, score_runs, wickets, overs, highlights, created_at
       FROM innings_summaries WHERE match_id = $1 AND cycle = $2 AND innings = $3`,
      [summary.matchId, summary.cycle, summary.innings],
    );
    return existing.rowCount ? toSummary(existing.rows[0]) : null;
  }

  async function listInningsSummaries(matchId) {
    const result = await db.query(
      `SELECT match_id, cycle, innings, team, score_runs, wickets, overs, highlights, created_at
       FROM innings_summaries WHERE match_id = $1 ORDER BY cycle DESC, innings DESC LIMIT 10`,
      [matchId],
    );
    return result.rows.map(toSummary);
  }

  async function saveCommentary(matchId, seq, commentary) {
    await db.query('UPDATE balls SET commentary = $3 WHERE match_id = $1 AND seq = $2', [matchId, seq, commentary]);
  }

  async function getFacts(matchId) {
    const match = await db.query(
      `SELECT m.id, m.home_team, m.away_team, m.innings, m.cycle,
              m.current_striker, m.current_non_striker,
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
      `SELECT striker AS name, SUM(batter_runs)::int AS runs, BOOL_OR(is_wicket) AS dismissed
       FROM balls WHERE match_id = $1 AND innings = $2 AND cycle = $3 AND striker IS NOT NULL
       GROUP BY striker HAVING SUM(batter_runs) > 0 ORDER BY runs DESC, name ASC LIMIT 1`,
      [matchId, row.innings, row.cycle],
    );
    const matchTop = await db.query(
      `SELECT striker AS name, SUM(batter_runs)::int AS runs, BOOL_OR(is_wicket) AS dismissed
       FROM balls WHERE match_id = $1 AND cycle = $2 AND striker IS NOT NULL
       GROUP BY striker HAVING SUM(batter_runs) > 0 ORDER BY runs DESC, name ASC LIMIT 1`,
      [matchId, row.cycle],
    );
    const topBowler = await db.query(
      `SELECT bowler AS name, COUNT(*) FILTER (WHERE is_wicket)::int AS wickets
       FROM balls WHERE match_id = $1 AND innings = $2 AND cycle = $3 AND bowler IS NOT NULL
       GROUP BY bowler HAVING COUNT(*) FILTER (WHERE is_wicket) > 0
       ORDER BY wickets DESC, name ASC LIMIT 1`,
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
      matchTopScorer: matchTop.rows[0] ?? null,
      topBowler: topBowler.rows[0] ?? null,
      currentBatters: [row.current_striker, row.current_non_striker].filter(Boolean),
      lastBall: latest.rows[0] ?? null,
    };
  }

  async function addBall(matchId, input) {
    const ball = normalizeBall(input);
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const match = await client.query(
        `SELECT last_seq, innings, cycle, current_over, over_legal_balls,
                home_team, away_team, current_striker, current_non_striker, next_batter_index
         FROM matches WHERE id = $1 FOR UPDATE`,
        [matchId],
      );
      if (!match.rowCount) throw new Error('Match not found');
      const seq = Number(match.rows[0].last_seq) + 1;
      const overNumber = match.rows[0].current_over;
      const nextLegalBalls = match.rows[0].over_legal_balls + Number(ball.legal);
      const overComplete = nextLegalBalls === 6;
      const state = match.rows[0];
      const battingTeam = state.innings === 1 ? state.home_team : state.away_team;
      const bowlingTeam = state.innings === 1 ? state.away_team : state.home_team;
      const battingLineup = getLineup(battingTeam);
      const bowlingLineup = getLineup(bowlingTeam);
      const striker = state.current_striker ?? ball.striker ?? battingLineup?.batters[0] ?? null;
      const nonStriker = state.current_non_striker ?? battingLineup?.batters[1] ?? null;
      const bowler = bowlingLineup?.bowlers[(overNumber - 1) % bowlingLineup.bowlers.length] ?? ball.bowler ?? null;
      const row = await client.query(
        `INSERT INTO balls (match_id, seq, innings, cycle, over_number, batter_runs, extra_runs, extra_type,
                            total_runs, is_wicket, is_legal, outcome, striker, bowler)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING seq, innings, cycle, over_number, batter_runs, extra_runs, extra_type, total_runs,
                   is_wicket, is_legal, outcome, striker, bowler, commentary, created_at`,
        [matchId, seq, match.rows[0].innings, match.rows[0].cycle, overNumber, ball.batterRuns, ball.extraRuns,
          ball.extraType, ball.totalRuns, ball.wicket, ball.legal, ball.outcome, striker, bowler],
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
      let nextStriker = striker;
      let nextNonStriker = nonStriker;
      let nextBatterIndex = state.next_batter_index ?? 2;
      if (inningsComplete) {
        const nextInnings = state.innings === 1 ? 2 : 1;
        const nextBattingTeam = nextInnings === 1 ? state.home_team : state.away_team;
        const nextLineup = getLineup(nextBattingTeam);
        nextStriker = nextLineup?.batters[0] ?? null;
        nextNonStriker = nextLineup?.batters[1] ?? null;
        nextBatterIndex = 2;
      } else {
        if (ball.wicket && battingLineup && nextBatterIndex < battingLineup.batters.length) {
          nextStriker = battingLineup.batters[nextBatterIndex];
          nextBatterIndex += 1;
        }
        if (!ball.wicket && ball.totalRuns % 2 === 1) [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
        if (overComplete) [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
      }
      await client.query(
        `UPDATE matches SET last_seq = $2,
           innings = CASE WHEN $5 AND innings = 1 THEN 2 WHEN $5 AND innings = 2 THEN 1 ELSE innings END,
           cycle = CASE WHEN $5 AND innings = 2 THEN cycle + 1 ELSE cycle END,
           current_over = CASE WHEN $5 THEN 1 WHEN $4 THEN current_over + 1 ELSE current_over END,
           over_legal_balls = CASE WHEN $5 OR $4 THEN 0 ELSE $3 END,
           over_started = NOT ($5 OR $4), current_striker = $6, current_non_striker = $7,
           next_batter_index = $8
         WHERE id = $1`,
        [matchId, seq, nextLegalBalls, overComplete, inningsComplete,
          nextStriker, nextNonStriker, nextBatterIndex],
      );
      await client.query('COMMIT');
      return { ...toBall(row.rows[0]), overComplete, inningsComplete };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  return {
    listMatches, getBalls, hasMatch, getLatestSeq, addBall, saveCommentary, getFacts,
    getInningsSummaryFacts, saveInningsSummary, listInningsSummaries,
  };
}

function toSummary(row) {
  return {
    matchId: row.match_id,
    cycle: row.cycle,
    innings: row.innings,
    team: row.team,
    score: { runs: row.score_runs, wickets: row.wickets, overs: row.overs },
    highlights: row.highlights,
    createdAt: row.created_at,
  };
}
