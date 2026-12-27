# AI handoff context

Last updated: 2026-12-26

## Goal

Build Krikbuzz Live for the India AI Open Round 2 full-stack brief. This is a solo build. The participant must understand the code and explain structure, failures/fixes, and where AI helped in a one-attempt, 15–20 minute walkthrough. AI coding tools are allowed. Keep changes explainable and commits attributable to the participant.

## Required product

Mobile-first live cricket centre with fan/admin auth; simulated always-live `demo` match; correct score; persisted, sequenced ball feed; WebSocket fan-out within one second; ordered replay after reconnect using `since=<seq>`; over predictions and leaderboard; real-time rate-limited chat with AI moderation; one-line outcome-based commentary per ball; match Q&A grounded in stored data and refusal when data cannot answer; loading/empty/error/accessibility basics.

## Locked stack direction

- Frontend: React, Vite, JavaScript.
- Backend: Node.js, Express, raw WebSocket (`ws`), JavaScript.
- Database: PostgreSQL.
- AI: provider adapter selected through configuration, initially Gemini; later Claude must be pluggable without rewriting app features. Keep provider keys server-side. No vector database/RAG is planned: match facts are structured SQL data. Retrieve exact stats first, then use the model for grounded phrasing/intent as needed.
- Deployment target: one Render Node web service builds and serves the Vite client and API from the same origin. No separate Vercel service or cross-origin allowlist is needed. One backend instance first; Redis pub/sub only for G1 multi-instance scale. Production static serving is covered by an integration test. The first Render build failed because Vite devDependencies were omitted; Blueprint now uses `npm ci --include=dev` and is awaiting resync.

## Repo state

- User supplied repo: `https://github.com/Sajal234/Krikbuzz-Live-a-live-cricket-match-centre-with-AI.git`.
- Local path: `/Users/sajal/Study/Projects/Krikbuzz`.
- Vite React JavaScript app and Express API exist. The client connects auth, scoreboard, ball feed, predictions, leaderboard, chat, and Ask the match to the backend. PostgreSQL schema/database adapter, auth routes, demo match, ball sequence store, cricket score calculator, 3-second simulator, history endpoints, raw WebSocket fan-out/replay, predictions, persistent chat/rate limits, AI moderation with a provider-outage fallback, immediate hard-coded outcome commentary, SQL-grounded Q&A, and the offline scorecard PWA are implemented.
- `origin` points to the user-supplied GitHub repository. `.env` is local and ignored; it contains the user's Neon URL and a locally generated JWT secret. Never read or print it in outputs.
- Neon connectivity and schema migration succeeded. Current tests include live PostgreSQL integration.
- Current checks: Sprint 20 fixed same-sequence commentary delivery over WebSocket and added the outcome badge to the latest commentary card. Sprint 21 distinguishes current-innings scorer from match-wide scorer, aggregating both innings in the active cycle for match-scoped questions. Targeted Ask integration and full regression passed (46 tests, 0 skipped); lint and production build passed. The 50-client realtime check measured 50/50 receipt of the same sequence with 6 ms max and 2.4 ms average from server publish to client receive; reconnect replay delivered the missed ball in order. Current batter and scorer Q&A use stored PostgreSQL facts. The local Gemini default is `gemini-3.5-flash-lite`: availability was intermittent (one structured success, later 503); `gemini-3.8-flash` returned 429. An authenticated local API chat smoke test returned 201 in about 1.8 seconds using moderation fallback. Prediction window, leaderboard refresh, and offline PWA are implemented. Chat fallback covers only clear rule-based abuse.

## Work protocol

1. Work in short sprints. Before each sprint, state its goal and acceptance checks.
2. Implement only that slice, explain the code, and add unit/integration/regression tests for it.
3. Run lint, relevant tests, and production build; inspect all results.
4. Update this file and `docs/SPRINTS.md`; create a focused commit after a passing phase.
5. Push completed commits to the supplied repository when authentication is available.
6. Ask the user only when a real external value/action is needed (database URL, model key, hosting account action, etc.). Never print or commit secrets.

## Decisions to preserve

- The ball feed must not wait for AI. Persist and broadcast the ball first; select, persist, and broadcast one hard-coded outcome commentary line without any model request. This is now implemented with four variants for each delivery outcome.
- Store balls durably with monotonically increasing sequence numbers. On reconnect, query missed balls from storage before resuming live updates.
- In-memory fan-out is acceptable for one instance. Multi-instance fan-out requires shared pub/sub and one simulator producer.
- Q&A numbers must come from database results. Structured model output validates shape, not factual correctness; validate/limit answers and refuse unsupported questions.
- The demo uses two hard-coded, distinct 11-player XIs. Batters stay in until dismissed, strike rotates on odd runs/end of over, and bowling changes by over. The demo loops through T20 cycles; each innings stops at 20 overs or 10 wickets. `seq` remains monotonic across innings/cycles. Store cycle on balls, predictions, chat and summaries; retain completed-cycle records in PostgreSQL while the UI shows current-cycle activity.
- The offline cached scorecard PWA is implemented as a bonus feature. Next bonus candidate: wicket push notifications; G2 innings summary is a low-complexity good-to-have. Avoid G1 until core behavior is stable.

## Remaining work

1. Done: repeatable 50-client WebSocket delivery latency and reconnect/replay check; latest run measured 6 ms maximum post-publish latency, 50/50 recipients, and ordered reconnect replay.
2. Done: G2 three-highlight innings summaries are calculated from persisted scorecard facts, optionally phrased by Gemini, checked for unsupported numbers and required player names, persisted once per innings, and shown live and after reload. If Gemini fails or returns ungrounded output, deterministic facts are used.
3. Single-service Render config and production static serving are prepared. Full regression passed (47 tests, 0 skipped); lint and production build passed. Create the Render Blueprint service and provide the external database URL and Gemini key in its dashboard, then run public-link checks.
4. Finish the manual offline-browser check for the PWA and confirm the installed app opens the cached match scorecard. Automated service-worker tests pass; manual check steps are documented because browser access was unavailable in this session.
5. Walkthrough outline, AI usage log, data model, deployment trade-offs, and three-line project description are documented; rehearse them and make sure the participant can explain each decision.

## Latest change after Sprint 16

- Fixed innings summary card contrast after browser review: `.panel` had overridden the card background, making its pale text nearly invisible. The card now explicitly wins the shared panel style and uses higher-contrast highlight text.
- Added four randomized hard-coded lines for wickets, wides, no-balls, byes, leg-byes, 0–6 batter runs, and other totals. Each ball gets exactly one line saved and broadcast immediately, with no model request. A latest commentary strip sits directly beneath the scoreboard and every ball row keeps its own line.
- Preserved completed-cycle database history while scoping chat and leaderboard reads to the active cycle; new chat rows store the cycle. Added a Neon integration check that old chat/predictions remain stored while new-cycle views start empty and accept new entries.
- The client now loads only the newest 80 balls on first display, then uses the normal `since=<seq>` WebSocket replay for anything missed. The full `/balls?since=0` API replay contract remains unchanged.
- `npm test` passed (46 tests, 0 skipped); lint and production build passed. The local API is serving commentary.

## Latest dev-preview fix

- Found the local commentary visibility problem: the service worker used cache-first responses for Vite development modules, so localhost could keep showing a stale React bundle after edits.
- Development startup now unregisters the local worker and deletes only `krikbuzz-*` browser caches. The worker bypasses cache for Vite on port 5173; the shell cache version is bumped, and the HTML entry has a cache-busting query. Production app-shell/offline caching remains enabled.
- Vite serves the new entry URL; focused service-worker tests passed (3), lint and production build passed. The full regression had passed immediately before the final cache-version/query adjustment (47 tests, 0 skipped).

## Latest leaderboard and PWA discoverability update

- Leaderboard still refreshes immediately on prediction and WebSocket events; the client now also polls every five seconds so it recovers if a realtime event is missed during reconnect.
- The header always shows a PWA/offline action. Supported native install prompts open directly; otherwise it explains Chrome/Edge and iOS Safari install steps and what data is available offline.
- Existing PWA behavior caches the app shell and latest `/api/matches` scorecard after an online visit. The manual installed/offline browser check remains outstanding and must be run against the deployed HTTPS site.
- Before the service-worker cache correction, the leaderboard/pwa UI change passed 47 tests; the latest full run after the correction passed 48 tests, 0 failed, with lint and production build clean.
- Follow-up found and fixed the leaderboard symptom: the service worker had been caching the initial empty `/api/matches/:id/leaderboard` response. API routes now bypass the app-shell cache (except `/api/matches`, which keeps the documented network-first offline-scorecard behavior), and `krikbuzz-shell-v3` evicts older cached data. A regression test confirms repeated leaderboard reads reach the network and return distinct newly updated data.
- Further hardening for immediate live updates: the frontend sends API requests with `cache: no-store`, API responses carry `Cache-Control: no-store`, leaderboard refreshes on WebSocket reconnect, and a two-second polling fallback covers missed events. Request ordering prevents a slower stale fetch from replacing a newer leaderboard response.
- Removed the unused Vercel deployment config and stale Vercel deployment guidance. `render.yaml` is the sole deployment configuration; `.oxlintrc.json` remains because it configures the lint rules run by `npm run lint`.
- Reworked `README.md` into a standard project README with features, stack, setup, env variables, scripts, Render deployment, PWA behavior, and concise technical docs links. Contest submission and walkthrough instructions remain in their dedicated docs, not the main README.
- Render deploy commit `8998fe3` failed during `npm run db:migrate` with PostgreSQL SQLSTATE `40P01` (deadlock detected), likely between migration DDL locks and the currently running match simulator. The migration runner now retries only transient deadlocks with bounded exponential backoff; other errors still fail immediately. Focused retry tests passed; full regression passed (51 tests, 0 skipped), lint and production build passed. The retry fix is pushed; confirm its Render deploy succeeds.
