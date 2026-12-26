const ILLEGAL_DELIVERIES = new Set(['wide', 'no_ball']);
const SIMULATED_BATTERS = ['Aarav Mehta', 'Kabir Shah', 'Rohan Iyer', 'Dev Malhotra', 'Arjun Rao'];
const SIMULATED_BOWLERS = ['Ishan Khan', 'Veer Singh', 'Yash Patel', 'Nikhil Das'];

export function normalizeBall(input) {
  const batterRuns = Number.isInteger(input.batterRuns) ? input.batterRuns : 0;
  const extraRuns = Number.isInteger(input.extraRuns) ? input.extraRuns : 0;
  const extraType = input.extraType ?? null;
  const legal = input.legal ?? !ILLEGAL_DELIVERIES.has(extraType);
  return {
    batterRuns,
    extraRuns,
    totalRuns: batterRuns + extraRuns,
    extraType,
    wicket: Boolean(input.wicket),
    legal,
    outcome: input.outcome ?? (input.wicket ? 'W' : String(batterRuns + extraRuns)),
    striker: input.striker ?? null,
    bowler: input.bowler ?? null,
  };
}

export function calculateScore(balls) {
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  for (const ball of balls) {
    runs += ball.totalRuns;
    if (ball.wicket) wickets += 1;
    if (ball.legal) legalBalls += 1;
  }
  const overs = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
  const runRate = legalBalls === 0 ? 0 : Number((runs * 6 / legalBalls).toFixed(2));
  return { runs, wickets, legalBalls, overs, runRate };
}

export function createSimulatedBall(random = Math.random) {
  const roll = random();
  const striker = SIMULATED_BATTERS[Math.floor(random() * SIMULATED_BATTERS.length)];
  const bowler = SIMULATED_BOWLERS[Math.floor(random() * SIMULATED_BOWLERS.length)];
  if (roll < 0.035) return normalizeBall({ wicket: true, outcome: 'W', striker, bowler });
  if (roll < 0.08) return normalizeBall({ batterRuns: 0, extraRuns: 1, extraType: 'wide', striker, bowler });
  if (roll < 0.11) return normalizeBall({ batterRuns: 0, extraRuns: 1, extraType: 'no_ball', striker, bowler });
  const choices = [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 3, 4, 6];
  const runs = choices[Math.floor(random() * choices.length)];
  return normalizeBall({ batterRuns: runs, outcome: String(runs), striker, bowler });
}
