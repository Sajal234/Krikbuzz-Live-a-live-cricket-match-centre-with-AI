import { z } from 'zod';

const questionSchema = z.string().trim().min(3).max(300);

function classify(question) {
  const text = question.toLowerCase()
    .replace(/\bwho[’']s\b/g, 'who is')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (/most wicket|wicket taker|most dismissals|best bowler/.test(text)) return 'topBowler';
  const asksTopScorer = /\b(?:top|highest|leading)\s+(?:run\s+)?(?:scorer|scorers|batter|batters|batsman|batsmen)\b/.test(text)
    || /\bmost\s+runs\b/.test(text)
    || /\bwho\s+(?:has\s+)?scored\s+(?:the\s+)?(?:most|highest)(?:\s+runs?)?\b/.test(text)
    || /\bwhich\s+(?:batter|batsman)\s+(?:has\s+)?(?:scored\s+)?(?:the\s+)?most\b/.test(text);
  if (asksTopScorer) {
    if (/\b(?:in|of)\s+(?:the\s+)?(?:match|game)\b|\bmatch\s+(?:top|highest|leading)\b/.test(text)) return 'matchTopScorer';
    return 'topScorer';
  }
  if (/\bwho\s+(?:is\s+|are\s+)?(?:the\s+)?current\s+batters?\b/.test(text)
    || /\bcurrent\s+batters?\b/.test(text)
    || /\bwho\s+(?:is\s+|are\s+)?(?:currently\s+|right\s+now\s+|now\s+)?(?:batting|on\s+strike|at\s+the\s+crease|at\s+the\s+wicket)(?:\s+(?:right\s+)?now)?\b/.test(text)
    || /\bwhich\s+(?:players?|batters?|batsmen)\s+(?:are\s+)?(?:currently\s+|right\s+now\s+)?batting(?:\s+now)?\b/.test(text)
    || /\bwho.*(?:on\s+strike|at\s+the\s+crease|at\s+the\s+wicket)\b/.test(text)) return 'currentBatters';
  if (/run rate|scoring rate/.test(text)) return 'runRate';
  if (/wicket/.test(text)) return 'wickets';
  if (/over|overs|legal ball/.test(text)) return 'overs';
  if (/last ball|latest ball/.test(text)) return 'lastBall';
  if (/score|how many runs|total runs/.test(text)) return 'score';
  return null;
}

function selectFact(intent, facts) {
  if (intent === 'topScorer') return facts.topScorer;
  if (intent === 'matchTopScorer') return facts.matchTopScorer;
  if (intent === 'topBowler') return facts.topBowler;
  if (intent === 'currentBatters') return facts.currentBatters;
  if (intent === 'lastBall') return facts.lastBall;
  if (intent === 'score') return { runs: facts.score.runs, wickets: facts.score.wickets };
  if (intent === 'runRate') return facts.score.runRate;
  if (intent === 'wickets') return facts.score.wickets;
  if (intent === 'overs') return facts.score.overs;
  return null;
}

function fallback(intent, fact) {
  if (intent === 'topScorer' || intent === 'matchTopScorer') return fact
    ? `${fact.name} is top scorer with ${fact.runs} runs and is ${fact.dismissed ? 'dismissed' : 'not out'}.`
    : 'No batter has scored a run in this innings yet.';
  if (intent === 'topBowler') return fact ? `${fact.name} has taken the most wickets with ${fact.wickets}.` : 'No bowler has taken a wicket in this innings yet.';
  if (intent === 'currentBatters') return fact.length ? `${fact.join(' and ')} are at the crease.` : 'No batters are currently at the crease.';
  if (intent === 'lastBall') return fact ? `The last recorded ball was ${fact.outcome}, worth ${fact.total_runs} runs.` : 'No ball has been recorded yet.';
  if (intent === 'score') return `The score is ${fact.runs} runs for ${fact.wickets} wicket${fact.wickets === 1 ? '' : 's'}.`;
  if (intent === 'runRate') return `The current run rate is ${fact}.`;
  if (intent === 'wickets') return `${fact} wickets have fallen.`;
  if (intent === 'overs') return `${fact} overs have been bowled.`;
  return 'I can answer questions about the score, wickets, overs, run rate, current batters, top scorer, or last ball.';
}

function isGrounded(answer, fact) {
  const allowed = new Set((JSON.stringify(fact).match(/\d+(?:\.\d+)?/g) ?? []));
  const numbers = answer.match(/\d+(?:\.\d+)?/g) ?? [];
  if (numbers.some((number) => !allowed.has(number))) return false;
  if (fact && typeof fact === 'object' && fact.name && !answer.includes(fact.name)) return false;
  return true;
}

export function createAskService({ matchStore, ai }) {
  async function ask(matchId, input) {
    const parsed = questionSchema.safeParse(input);
    if (!parsed.success) return { status: 400, body: { error: 'Question must be 3 to 300 characters' } };
    const facts = await matchStore.getFacts(matchId);
    if (!facts) return { status: 404, body: { error: 'Match not found' } };
    const intent = classify(parsed.data);
    if (!intent) return { status: 200, body: { answer: fallback(null, null), grounded: true } };
    const fact = selectFact(intent, facts);
  if (['topScorer', 'matchTopScorer', 'topBowler', 'currentBatters'].includes(intent)) {
      return { status: 200, body: { answer: fallback(intent, fact), grounded: true } };
    }
    if (fact === null) return { status: 200, body: { answer: fallback(intent, fact), grounded: true } };
    try {
      const result = await ai.answer(parsed.data, { intent, fact });
      if (result.supported && result.answer.trim() && isGrounded(result.answer, fact)) {
        return { status: 200, body: { answer: result.answer.trim(), grounded: true } };
      }
    } catch {
      // The stored-data fallback keeps match Q&A available during model outages.
    }
    return { status: 200, body: { answer: fallback(intent, fact), grounded: true } };
  }

  return { ask };
}
