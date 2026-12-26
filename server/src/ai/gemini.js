export function createGeminiProvider({ apiKey, model = 'gemini-flash-latest', fetchImpl = fetch }) {
  async function moderate(text) {
    if (!apiKey) throw new Error('Gemini API key is not configured');
    const response = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: 'Moderate a live cricket fan chat. Block only clear abuse, threats, slurs, or targeted harassment. Return only the requested JSON.' }],
          },
          contents: [{ role: 'user', parts: [{ text }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'OBJECT',
              properties: {
                blocked: { type: 'BOOLEAN' },
                reason: { type: 'STRING' },
              },
              required: ['blocked'],
            },
          },
        }),
      },
    );
    if (!response.ok) throw new Error(`Gemini moderation request failed (${response.status})`);
    const data = await response.json();
    const textPart = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!textPart) throw new Error('Gemini returned no moderation result');
    const result = JSON.parse(textPart);
    if (typeof result.blocked !== 'boolean') throw new Error('Gemini moderation result had an invalid shape');
    return result;
  }

  return { moderate };
}
