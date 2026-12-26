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
  bye: [
    'The ball beats the bat and they run a bye.',
    'They steal one as the ball runs past the keeper.',
    'A bye added after the ball evades the gloves.',
    'The batters take a bye while the ball gets away.',
  ],
  leg_bye: [
    'Off the pads and away for a leg bye.',
    'They collect a leg bye after it brushes the pads.',
    'A leg bye added as the ball runs into space.',
    'The batters hurry through for a leg bye.',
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
  if (ball.extraType === 'bye') return VARIANTS.bye;
  if (ball.extraType === 'leg_bye') return VARIANTS.leg_bye;
  return VARIANTS[ball.batterRuns] ?? VARIANTS.other;
}

export function selectBallCommentary(ball, random = Math.random) {
  const variants = getCommentaryVariants(ball);
  const index = Math.min(variants.length - 1, Math.floor(random() * variants.length));
  return variants[index];
}

export function createCommentaryPublisher({ matchStore, broadcast, random = Math.random }) {
  async function publish(matchId, ball) {
    const commentary = selectBallCommentary(ball, random);
    await matchStore.saveCommentary(matchId, ball.seq, commentary);
    broadcast(matchId, { type: 'commentary', seq: ball.seq, text: commentary, source: 'hardcoded' });
    return commentary;
  }

  return { publish };
}
