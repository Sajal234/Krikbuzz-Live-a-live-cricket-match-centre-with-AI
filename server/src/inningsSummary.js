function fallbackHighlights(facts) {
  const scorer = facts.topScorer?.runs > 0
    ? `${facts.topScorer.name} top-scored with ${facts.topScorer.runs} runs.`
    : 'No batter scored in the innings.';
  const bowler = facts.topBowler?.wickets > 0
    ? `${facts.topBowler.name} led the bowling with ${facts.topBowler.wickets} wicket${facts.topBowler.wickets === 1 ? '' : 's'}.`
    : 'No bowler took a wicket in the innings.';
  const over = facts.bestOver
    ? `Over ${facts.bestOver.over} was the highest-scoring over with ${facts.bestOver.runs} runs.`
    : 'The innings ended without a recorded over.';
  return [scorer, bowler, over];
}

function groundedHighlights(highlights, facts) {
  if (!Array.isArray(highlights) || highlights.length !== 3
    || highlights.some((highlight) => typeof highlight !== 'string' || !highlight.trim() || highlight.length > 180)) return false;
  const allowedNumbers = new Set((JSON.stringify(facts).match(/\d+(?:\.\d+)?/g) ?? []));
  const numbersAllowed = highlights.every((highlight) => {
    const numbers = highlight.match(/\d+(?:\.\d+)?/g) ?? [];
    return numbers.every((number) => allowedNumbers.has(number));
  });
  const mentionsTopScorer = !facts.topScorer?.name || facts.topScorer.runs === 0
    || highlights.some((highlight) => highlight.includes(facts.topScorer.name));
  const mentionsTopBowler = !facts.topBowler?.name || facts.topBowler.wickets === 0
    || highlights.some((highlight) => highlight.includes(facts.topBowler.name));
  return numbersAllowed && mentionsTopScorer && mentionsTopBowler;
}

export function createInningsSummaryService(matchStore, ai) {
  async function create(matchId, innings, cycle) {
    const facts = await matchStore.getInningsSummaryFacts(matchId, innings, cycle);
    if (!facts) return null;
    let highlights = fallbackHighlights(facts);
    try {
      const generated = await ai.inningsSummary(facts);
      if (groundedHighlights(generated.highlights, facts)) highlights = generated.highlights.map((highlight) => highlight.trim());
    } catch {
      // The deterministic highlights keep the innings recap available during AI outages.
    }
    return matchStore.saveInningsSummary({
      matchId,
      cycle,
      innings,
      team: facts.team,
      score: facts.score,
      highlights,
    });
  }

  async function list(matchId) {
    return matchStore.listInningsSummaries(matchId);
  }

  return { create, list };
}
