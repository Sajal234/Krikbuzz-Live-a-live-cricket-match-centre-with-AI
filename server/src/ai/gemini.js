export function createGeminiProvider({ apiKey, model = 'gemini-3.5-flash-lite', fetchImpl = fetch }) {
  async function generateJson({ system, input, schema, timeoutMs = 5000 }) {
    if (!apiKey) throw new Error('Gemini API key is not configured');
    const response = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: input }] }],
          generationConfig: { responseMimeType: 'application/json', responseSchema: schema },
        }),
      },
    );
    if (!response.ok) throw new Error(`Gemini request failed (${response.status})`);
    const data = await response.json();
    const textPart = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!textPart) throw new Error('Gemini returned no result');
    return JSON.parse(textPart);
  }

  async function moderate(text) {
    const result = await generateJson({
      system: 'Moderate a live cricket fan chat. Block only clear abuse, threats, slurs, or targeted harassment. Return only the requested JSON.',
      input: text,
      timeoutMs: 2000,
      schema: {
        type: 'OBJECT',
        properties: { blocked: { type: 'BOOLEAN' }, reason: { type: 'STRING' } },
        required: ['blocked'],
      },
    });
    if (typeof result.blocked !== 'boolean') throw new Error('Gemini moderation result had an invalid shape');
    return result;
  }

  async function commentary(ball) {
    const result = await generateJson({
      system: 'Write one short cricket commentary line from only the supplied ball event. Do not invent player names, match context, or statistics. Return only JSON.',
      input: JSON.stringify(ball),
      schema: {
        type: 'OBJECT',
        properties: { commentary: { type: 'STRING' } },
        required: ['commentary'],
      },
    });
    if (typeof result.commentary !== 'string' || result.commentary.trim().length < 1 || result.commentary.length > 160) {
      throw new Error('Gemini commentary result had an invalid shape');
    }
    return result.commentary.replace(/[\r\n]+/g, ' ').trim();
  }

  async function answer(question, facts) {
    const result = await generateJson({
      system: 'Answer only with facts in the supplied JSON. If it does not contain enough information, set supported=false and say you do not have that data. Do not add statistics or names. Return only JSON.',
      input: JSON.stringify({ question, facts }),
      schema: {
        type: 'OBJECT',
        properties: { answer: { type: 'STRING' }, supported: { type: 'BOOLEAN' } },
        required: ['answer', 'supported'],
      },
    });
    if (typeof result.answer !== 'string' || typeof result.supported !== 'boolean') {
      throw new Error('Gemini answer result had an invalid shape');
    }
    return result;
  }

  async function inningsSummary(facts) {
    const result = await generateJson({
      system: 'Summarize only the supplied completed cricket innings facts. Return exactly three concise highlights. Do not invent player names or statistics.',
      input: JSON.stringify(facts),
      schema: {
        type: 'OBJECT',
        properties: { highlights: { type: 'ARRAY', items: { type: 'STRING' } } },
        required: ['highlights'],
      },
    });
    if (!Array.isArray(result.highlights) || result.highlights.length !== 3
      || result.highlights.some((highlight) => typeof highlight !== 'string')) {
      throw new Error('Gemini innings summary had an invalid shape');
    }
    return result;
  }

  return { moderate, commentary, answer, inningsSummary };
}
