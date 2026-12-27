# Architecture decisions

## 2026-12-21: JavaScript stack

Use React/Vite and Node/Express/`ws` in JavaScript because the participant already knows JavaScript and must explain the code. Use raw WebSocket to match the required `/ws` contract exactly. Avoid introducing TypeScript or a large framework during the short contest window.

## 2026-12-21: SQL-grounded match Q&A

Use PostgreSQL queries for structured score/player facts rather than document RAG or a vector database. Let the configured LLM understand/phrase supported answers; refuse when the DB cannot supply the requested fact. This is simpler, more accurate, and easier to explain for match statistics.

## 2026-12-21: Provider-neutral AI

Place Gemini and Claude behind the same app-owned interface and config. Do not let feature routes depend directly on one provider's SDK or response format. Structured output is an optional provider implementation detail; validate content against retrieved stats too.

## 2026-12-21: One backend instance first

Start with one persistent backend service. This avoids Redis and duplicate simulator concerns while implementing the required 50-client test. Add Redis pub/sub only after core single-instance behavior passes and time remains.

## 2026-12-27: Single Render web service

Build the Vite client as part of the Render service build and serve `dist/` from Express in production. The browser then calls `/api` and `/ws` on the same origin, avoiding a separate Vercel deployment and cross-origin configuration. Keep Vite's dev server/proxy for local development.

## 2026-12-26: Chat moderation outage fallback

Try AI moderation first with a short timeout. If the provider is unavailable, use local rules to block clear profanity, insults, and direct threats so ordinary chat remains available. The fallback is deliberately small and does not replace semantic AI moderation; mention that limitation in the walkthrough.

## 2026-12-26: Critical match statistics stay deterministic

Answer current batters, highest scorer, and top wicket-taker from the persisted scorecard facts without calling Gemini. Expand intent matching for common phrasing so these live values remain accurate even while generation is rate-limited or unavailable. Use Gemini for phrasing other fact-backed answers, never as the source of scores or names.

## 2026-12-26: Gemini Flash-Lite default

Configure `gemini-3.5-flash-lite` as the default after it returned a structured response with the participant's key. A live `gemini-3.8-flash` request returned HTTP 429, and later Flash-Lite calls returned HTTP 503, so provider availability remains an external limitation. Keep exact score and player-name answers independent from these calls.

## 2026-12-27: Retry transient deploy-time migration deadlocks

Render runs idempotent schema migrations while the existing service can still be processing live match traffic. PostgreSQL may detect a brief deadlock between DDL locks and an active simulator transaction. Retry only SQLSTATE `40P01` with bounded exponential backoff; fail immediately on other errors and after the retry limit. This keeps migrations safe and avoids masking persistent failures.
