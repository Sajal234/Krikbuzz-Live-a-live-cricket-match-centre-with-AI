const VARIANTS = {
  wicket: [
    'Wicket! The fielding side breaks through.',
    'Gone! A timely wicket changes the over.',
    'The batter is out. The bowling side has a breakthrough.',
    'Wicket falls and the fielding side celebrates.',
  ],
  wide: [
    'Wide called. An extra run and another delivery to come.',
    'Strays down the leg side for a wide.',
    'Too wide to reach. The batting side gets an extra.',
    'The umpire signals wide; the over continues.',
  ],
  no_ball: [
    'No-ball called. An extra run and another delivery to come.',
    'Oversteps the mark: no-ball.',
    'A no-ball gives the batting side an extra run.',
    'The umpire calls no-ball; the over continues.',
  ],
  0: [
    'No run. The batter keeps it out.',
    'A dot ball, well held by the fielding side.',
    'Defended back into the field. No run taken.',
    'Beaten for pace, but safely through. No run.',
  ],
  1: [
    'A quick single taken.',
    'Worked into the gap for one.',
    'They jog through for a single.',
    'A gentle push and they swap ends.',
  ],
  2: [
    'Good running brings two.',
    'Placed into space and they come back for a second.',
    'Two runs added with sharp running.',
    'They find the gap and turn it into two.',
  ],
  3: [
    'Excellent running earns three.',
    'Chased down near the rope; they take three.',
    'A well-placed shot brings three runs.',
    'They keep running and collect three.',
  ],
  4: [
    'Four! Finds the boundary with a clean strike.',
    'Timed beautifully and away for four.',
    'Races to the rope for a boundary.',
    'Cracked through the gap for four runs.',
  ],
  5: [
    'Five runs taken with sharp running and an overthrow.',
    'A misfield lets them race back for five.',
    'The throw goes wide and five are completed.',
    'They turn the fielding error into five runs.',
  ],
  6: [
    'Six! Sent high and over the boundary.',
    'Launched cleanly for a maximum.',
    'That sails over the rope for six.',
    'A powerful hit clears the boundary.',
  ],
  other: [
    'Runs added with a placement into the field.',
    'The batters keep the scoreboard moving.',
    'A useful scoring shot finds space.',
    'The fielding side gathers as the batters complete the run.',
  ],
};

export function getCommentaryVariants(ball) {
  if (ball.wicket) return VARIANTS.wicket;
  if (ball.extraType === 'wide') return VARIANTS.wide;
  if (ball.extraType === 'no_ball') return VARIANTS.no_ball;
  return VARIANTS[ball.batterRuns] ?? VARIANTS.other;
}

export function fallbackCommentary(ball, random = Math.random) {
  const variants = getCommentaryVariants(ball);
  const index = Math.min(variants.length - 1, Math.floor(random() * variants.length));
  return variants[index];
}

export function createCommentaryPublisher({ ai, matchStore, broadcast, random = Math.random }) {
  async function publish(matchId, ball) {
    const fallback = fallbackCommentary(ball, random);
    await matchStore.saveCommentary(matchId, ball.seq, fallback);
    broadcast(matchId, { type: 'commentary', seq: ball.seq, text: fallback, source: 'fallback' });

    Promise.resolve()
      .then(() => ai.commentary(ball))
      .then(async (text) => {
        if (typeof text !== 'string' || !text.trim()) return;
        const commentary = text.trim();
        await matchStore.saveCommentary(matchId, ball.seq, commentary);
        broadcast(matchId, { type: 'commentary', seq: ball.seq, text: commentary, source: 'ai' });
      })
      .catch(() => {});

    return fallback;
  }

  return { publish };
}
