# AI handoff and current project state

Last updated: 2026-12-22

## Goal

Build Krikbuzz Live for the India AI Open Round 2 full-stack brief. The product is a mobile-first live cricket match centre with a continuously simulated `demo` match, accurate ball/score state, reconnect replay, predictions and leaderboard, realtime chat, and grounded AI commentary/Q&A/moderation.

## Participant and constraints

- Solo participant; JavaScript is the participant's known language.
- AI coding tools are allowed by the brief; the participant must explain where and why AI helped, architecture, and debugging during a one-attempt 15–20 minute walkthrough.
- Keep implementation understandable and explain each completed sprint before moving on.
- Competition submission expects a public repository created after the brief unlock, a live URL, a README, an architecture document, and a three-line project description.
- Never commit secrets. External credentials/URLs are requested only when a sprint needs them.

## Intended stack

- Client: React + Vite, JavaScript.
- Server: Node.js + Express + Socket.IO. One process will host the exact REST contract, WebSocket hub, and demo simulator for the first deployment.
- Persistence: PostgreSQL; ball events have monotonically increasing per-match `seq` values and are durable before fan-out.
- AI: server-only provider adapter, starting with Gemini if credentials are provided. Keep provider-neutral request/response contracts so Claude can be added/swapped without changing product routes/UI. Use structured match-stat lookups, not vector RAG, for match Q&A.
- Initial scaling: one backend instance for the 50-client evaluation. Multi-instance Redis pub/sub is an optional later sprint, after the single-instance core is tested.

## Current status

- Sprint 0 in progress: clean Vite React JavaScript scaffold created and npm dependencies installed.
- No product/API features implemented yet.
- Intended working directory: `/Users/sajal/Study/Projects/Krikbuzz`.
- GitHub remote has not yet been configured; participant is creating a blank public repo.
- Commands currently available from scaffold: `npm run lint`, `npm run build`.

## Required behavior from brief

- `GET /api/health` -> `{ "status": "ok" }`.
- Signup/login with bearer token; server-enforced fan/admin roles.
- `GET /api/matches`; `GET /api/matches/:id/balls?since=<seq>` -> `{ "balls": [...] }`.
- WebSocket `/ws?matchId=<id>&since=<seq>`; ball events contain `type: "ball"` and increasing integer `seq`. On reconnect, replay every missed ball in order before live balls.
- `POST /api/matches/:id/predictions` with `{innings, over, bucket}`; buckets `0-5`, `6-10`, `11+`; one per fan/over, locks when over starts; score 10 exact, 3 adjacent; expose leaderboard.
- Realtime match chat with 5 messages per 10 seconds and AI moderation; blocked abuse returns HTTP 422.
- `POST /api/matches/:id/ask` with `{question}`; answers grounded in stored match data, refuses unavailable stats.
- Admin-only `POST /api/matches/:id/simulate`.
- Demo simulator: at least one ball every 3 seconds, loops forever.
- Scoreboard: runs, wickets, overs counted by legal deliveries only, run rate.
- AI commentary: one line per ball using ball data only; must not block live feed.
- Responsive UI, loading/empty/error states, keyboard/screen-reader basics.

## Checks and delivery discipline

Each sprint must have a test gate: unit tests for domain logic, integration/API tests, contract tests for exact routes/events, regression suite, and browser end-to-end smoke coverage for key flows once the app is running. Run relevant checks after each phase, record actual results, then make a descriptive commit. Push each completed phase when a remote is set.

## Next actions

1. Complete Sprint 0 docs, repository initialization, lint/build check, first commit.
2. Add public Git remote when participant supplies it, then push.
3. Sprint 1: server skeleton, env validation, database connection/schema migration, health endpoint and API contract tests.
