const BUCKETS = ['0-5', '6-10', '11+'];

export function scorePrediction(predictedBucket, actualBucket) {
  const predictedIndex = BUCKETS.indexOf(predictedBucket);
  const actualIndex = BUCKETS.indexOf(actualBucket);
  if (predictedIndex < 0 || actualIndex < 0) return 0;
  if (predictedIndex === actualIndex) return 10;
  return Math.abs(predictedIndex - actualIndex) === 1 ? 3 : 0;
}

export function createPredictionStore(db) {
  async function submit({ matchId, userId, innings, over, bucket }) {
    if (!Number.isInteger(innings) || ![1, 2].includes(innings)
      || !Number.isInteger(over) || over < 1 || !BUCKETS.includes(bucket)) {
      return { status: 400, body: { error: 'Invalid prediction' } };
    }
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const match = await client.query(
        'SELECT innings, cycle, current_over, over_started FROM matches WHERE id = $1 FOR UPDATE',
        [matchId],
      );
      if (!match.rowCount) {
        await client.query('ROLLBACK');
        return { status: 404, body: { error: 'Match not found' } };
      }
      const state = match.rows[0];
      if (innings !== state.innings) {
        await client.query('ROLLBACK');
        return { status: 409, body: { error: 'Innings is not active' } };
      }
      const predictionOver = state.over_started ? state.current_over + 1 : state.current_over;
      if (state.over_started && state.current_over >= 20) {
        await client.query('ROLLBACK');
        return { status: 409, body: { error: 'Predictions are closed for this innings' } };
      }
      if (over !== predictionOver) {
        await client.query('ROLLBACK');
        return { status: 409, body: { error: `Predictions are open for over ${predictionOver}` } };
      }
      const result = await client.query(
        `INSERT INTO predictions (match_id, user_id, innings, cycle, over_number, bucket)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, match_id, user_id, innings, cycle, over_number, bucket, points`,
        [matchId, userId, innings, state.cycle, over, bucket],
      );
      await client.query('COMMIT');
      const row = result.rows[0];
      return {
        status: 201,
        body: { prediction: { id: row.id, matchId: row.match_id, innings: row.innings, cycle: row.cycle, over: row.over_number, bucket: row.bucket, points: row.points } },
      };
    } catch (error) {
      await client.query('ROLLBACK');
      if (error.code === '23505') return { status: 409, body: { error: 'Prediction already submitted for this over' } };
      throw error;
    } finally {
      client.release();
    }
  }

  async function leaderboard(matchId) {
    const result = await db.query(
      `SELECT u.id, u.name, COALESCE(SUM(p.points), 0)::int AS points,
              COUNT(p.id) FILTER (WHERE p.points = 10)::int AS exact_predictions
       FROM users u JOIN predictions p ON p.user_id = u.id
       WHERE p.match_id = $1 AND p.cycle = (SELECT cycle FROM matches WHERE id = $1)
       GROUP BY u.id ORDER BY points DESC, exact_predictions DESC, u.name ASC`,
      [matchId],
    );
    return result.rows.map((row, index) => ({
      rank: index + 1,
      userId: row.id,
      name: row.name,
      points: row.points,
      exactPredictions: row.exact_predictions,
    }));
  }

  return { submit, leaderboard };
}
