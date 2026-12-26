export function createGeminiProvider({ apiKey, model = 'gemini-flash-latest', fetchImpl = fetch }) {
  async function generateJson({ system, input, schema }) {
    if (!apiKey) throw new Error('Gemini API key is not configured');
    const response = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(5000),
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

  return { moderate, commentary };
}
