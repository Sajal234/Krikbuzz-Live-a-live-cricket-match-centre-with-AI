import { createGeminiProvider } from './gemini.js';

export function createAiProvider(env = process.env) {
  if (env.AI_PROVIDER === 'gemini') {
    return createGeminiProvider({ apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL });
  }
  throw new Error(`Unsupported AI provider: ${env.AI_PROVIDER}`);
}
