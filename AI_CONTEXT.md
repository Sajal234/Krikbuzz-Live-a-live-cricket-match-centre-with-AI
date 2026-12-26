# AI handoff context

Last updated: 2026-12-26

## Goal

Build Krikbuzz Live for the India AI Open Round 2 full-stack brief. This is a solo build. The participant must understand the code and explain structure, failures/fixes, and where AI helped in a one-attempt, 15–20 minute walkthrough. AI coding tools are allowed. Keep changes explainable and commits attributable to the participant.

## Required product

Mobile-first live cricket centre with fan/admin auth; simulated always-live `demo` match; correct score; persisted, sequenced ball feed; WebSocket fan-out within one second; ordered replay after reconnect using `since=<seq>`; over predictions and leaderboard; real-time rate-limited chat with AI moderation; one-line AI commentary per ball from ball data only; match Q&A grounded in stored data and refusal when data cannot answer; loading/empty/error/accessibility basics.

## Locked stack direction

- Frontend: React, Vite, JavaScript.
- Backend: Node.js, Express, raw WebSocket (`ws`), JavaScript.
- Database: PostgreSQL.
- AI: provider adapter selected through configuration, initially Gemini; later Claude must be pluggable without rewriting app features. Keep provider keys server-side. No vector database/RAG is planned: match facts are structured SQL data. Retrieve exact stats first, then use the model for grounded phrasing/intent as needed.
- Deployment target direction: persistent Node backend on Render and static frontend on Vercel; confirm hosting and database plan fit before production setup. One backend instance first; Redis pub/sub only for G1 multi-instance scale.

## Repo state

- User supplied repo: `https://github.com/Sajal234/Krikbuzz-Live-a-live-cricket-match-centre-with-AI.git`.
- Local path: `/Users/sajal/Study/Projects/Krikbuzz`.
- Vite React JavaScript app and Express API exist. The client connects auth, scoreboard, ball feed, predictions, leaderboard, chat, and Ask the match to the backend. PostgreSQL schema/database adapter, auth routes, demo match, ball sequence store, cricket score calculator, 3-second simulator, history endpoints, raw WebSocket fan-out/replay, predictions, persistent chat/rate limits, Gemini moderation, async commentary, and SQL-grounded Q&A are implemented.
- `origin` points to the user-supplied GitHub repository. `.env` is local and ignored; it contains the user's Neon URL and a locally generated JWT secret. Never read or print it in outputs.
- Neon connectivity and schema migration succeeded. Current tests include live PostgreSQL integration.
- Current checks: full `npm test` passed (32 tests, 0 skipped); `npm run lint` and `npm run build` passed cleanly. Prediction targets follow the unopened-over window, and the leaderboard refreshes on prediction and over completion. The PWA shell and latest `/api/matches` response are cached for offline scorecards. Migration succeeded. Browser preview confirmed 11-batter and 5-bowler scorecards, stable batters across deliveries, grounded dismissed/top-wicket answers, and fixed-height scroll regions. Gemini API key can list models, but generation requests returned HTTP 503.

## Work protocol

1. Work in short sprints. Before each sprint, state its goal and acceptance checks.
2. Implement only that slice, explain the code, and add unit/integration/regression tests for it.
3. Run lint, relevant tests, and production build; inspect all results.
4. Update this file and `docs/SPRINTS.md`; create a focused commit after a passing phase.
5. Push completed commits to the supplied repository when authentication is available.
6. Ask the user only when a real external value/action is needed (database URL, model key, hosting account action, etc.). Never print or commit secrets.

## Decisions to preserve

- The ball feed must not wait for AI. Persist and broadcast ball first; generate commentary asynchronously and broadcast it as a separate message.
- Store balls durably with monotonically increasing sequence numbers. On reconnect, query missed balls from storage before resuming live updates.
- In-memory fan-out is acceptable for one instance. Multi-instance fan-out requires shared pub/sub and one simulator producer.
- Q&A numbers must come from database results. Structured model output validates shape, not factual correctness; validate/limit answers and refuse unsupported questions.
- The demo uses two hard-coded, distinct 11-player XIs. Batters stay in until dismissed, strike rotates on odd runs/end of over, and bowling changes by over. The demo loops through T20 cycles; each innings stops at 20 overs or 10 wickets. `seq` remains monotonic across innings/cycles. Store cycle on balls/predictions so history stays replayable while the active scoreboard counts only the current innings.
- The offline cached scorecard PWA is implemented as a bonus feature. Next bonus candidate: wicket push notifications; G2 innings summary is a low-complexity good-to-have. Avoid G1 until core behavior is stable.

## Current next action

Next: run a 50-client delivery latency check, add an innings summary and one working bonus feature, resolve Gemini generation availability, then deploy and prepare the walkthrough.
