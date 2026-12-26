# Architecture decisions

## 2026-12-21: JavaScript stack

Use React/Vite and Node/Express/`ws` in JavaScript because the participant already knows JavaScript and must explain the code. Use raw WebSocket to match the required `/ws` contract exactly. Avoid introducing TypeScript or a large framework during the short contest window.

## 2026-12-21: SQL-grounded match Q&A

Use PostgreSQL queries for structured score/player facts rather than document RAG or a vector database. Let the configured LLM understand/phrase supported answers; refuse when the DB cannot supply the requested fact. This is simpler, more accurate, and easier to explain for match statistics.

## 2026-12-21: Provider-neutral AI

Place Gemini and Claude behind the same app-owned interface and config. Do not let feature routes depend directly on one provider's SDK or response format. Structured output is an optional provider implementation detail; validate content against retrieved stats too.

## 2026-12-21: One backend instance first

Start with one persistent backend service. This avoids Redis and duplicate simulator concerns while implementing the required 50-client test. Add Redis pub/sub only after core single-instance behavior passes and time remains.

## 2026-12-26: Chat moderation outage fallback

Try AI moderation first with a short timeout. If the provider is unavailable, use local rules to block clear profanity, insults, and direct threats so ordinary chat remains available. The fallback is deliberately small and does not replace semantic AI moderation; mention that limitation in the walkthrough.
