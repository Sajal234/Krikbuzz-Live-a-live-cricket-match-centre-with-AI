import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createGeminiProvider } from '../src/ai/gemini.js';

describe('Gemini moderation adapter', () => {
  it('requests JSON moderation output and validates the response', async () => {
    let request;
    const provider = createGeminiProvider({
      apiKey: 'test-key',
      model: 'test-model',
      fetchImpl: async (url, options) => {
        request = { url, options, body: JSON.parse(options.body) };
        return {
          ok: true,
          json: async () => ({ candidates: [{ content: { parts: [{ text: '{"blocked":true,"reason":"abuse"}' }] } }] }),
        };
      },
    });

    assert.deepEqual(await provider.moderate('test text'), { blocked: true, reason: 'abuse' });
    assert.match(request.url, /models\/test-model:generateContent/);
    assert.equal(request.options.headers['x-goog-api-key'], 'test-key');
    assert.equal(request.url.includes('test-key'), false);
    assert.equal(request.body.generationConfig.responseMimeType, 'application/json');
  });

  it('fails clearly when no API key is configured', async () => {
    const provider = createGeminiProvider({ apiKey: '' });
    await assert.rejects(provider.moderate('hello'), /API key is not configured/);
  });

  it('uses the current Gemini Flash model by default', async () => {
    let requestedUrl;
    const provider = createGeminiProvider({
      apiKey: 'test-key',
      fetchImpl: async (url) => {
        requestedUrl = url;
        return {
          ok: true,
          json: async () => ({ candidates: [{ content: { parts: [{ text: '{"commentary":"Good timing."}' }] } }] }),
        };
      },
    });
    await provider.commentary({ seq: 1, outcome: '4' });
    assert.match(requestedUrl, /models\/gemini-3\.5-flash-lite:generateContent$/);
  });

  it('creates a one-line commentary from a ball event', async () => {
    const provider = createGeminiProvider({
      apiKey: 'test-key',
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({ candidates: [{ content: { parts: [{ text: '{"commentary":"A crisp boundary!\\nGreat timing."}' }] } }] }),
      }),
    });
    const result = await provider.commentary({ seq: 8, outcome: '4' });
    assert.equal(result, 'A crisp boundary! Great timing.');
  });

  it('returns a structured, supported match answer', async () => {
    const provider = createGeminiProvider({
      apiKey: 'test-key',
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({ candidates: [{ content: { parts: [{ text: '{"answer":"The score is 8 for 0.","supported":true}' }] } }] }),
      }),
    });
    assert.deepEqual(await provider.answer('What is the score?', { score: 8 }), {
      answer: 'The score is 8 for 0.',
      supported: true,
    });
  });

  it('requests exactly three innings highlights as structured JSON', async () => {
    const provider = createGeminiProvider({
      apiKey: 'test-key',
      fetchImpl: async (_url, options) => {
        const body = JSON.parse(options.body);
        assert.equal(body.generationConfig.responseMimeType, 'application/json');
        return {
          ok: true,
          json: async () => ({ candidates: [{ content: { parts: [{ text: '{"highlights":["one","two","three"]}' }] } }] }),
        };
      },
    });
    assert.deepEqual(await provider.inningsSummary({ score: { runs: 10 } }), {
      highlights: ['one', 'two', 'three'],
    });
  });
});
