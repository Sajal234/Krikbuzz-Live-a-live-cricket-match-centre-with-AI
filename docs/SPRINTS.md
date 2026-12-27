# Sprint plan

Every sprint ends with a focused commit after lint, relevant unit/integration tests, production build, and regression checks for previously completed behavior. Keep this page current with status and actual test results.

| Sprint | Scope | Acceptance checks | Status |
|---|---|---|---|
| 0. Bootstrap | React/Vite scaffold, repository, AI handoff docs | lint + production build | Done |
| 1. Backend foundation | Express server, `/api/health`, config validation, API test harness | health contract test; lint + build + regression | Done locally |
| 2. Persistence and auth | PostgreSQL schema/migrations, signup/login, bearer auth, fan/admin server roles | auth integration tests, invalid input/role tests, regression | Done locally |
| 3. Match and scoring | demo match, ball event model, legal-ball scoring, simulator, persisted sequence | scoring unit tests, simulator/integration checks, regression | Done; T20 innings/cycles and batter stats covered |
| 4. Live delivery | Raw WebSocket `/ws`, one-second fan-out, reconnect replay from `since` | contract/reconnect integration tests; multi-client smoke/load check; regression | Done; 50-client check passed in Sprint 13 |
| 5. Predictions | lock on over start, one prediction/fan/over, scoring, leaderboard | lock/duplicate/scoring tests, regression | Done locally |
| 6. Fan chat | persisted realtime chat, five messages per ten seconds, AI moderation / HTTP 422 | rate-limit/moderation/API tests, regression | Implemented; provider-outage fallback in Sprint 11 |
| 7. AI features | provider-neutral Gemini adapter, per-ball commentary, grounded Q&A/refusal | adapter mock tests, grounding/refusal tests, regression | Done locally; Gemini generation returns HTTP 503 |
| 8. Product polish | responsive match-centre UI, accessibility/loading/empty/error states | browser/e2e checks, responsive smoke, full regression | Done locally |
| 9. Bonus and scale | innings summary; one explicit bonus feature; optional Redis pub/sub only if core is done | live demo checks; scale/reconnect checks if G1 is attempted | Offline PWA and G2 innings summary done; 50-client check passed; manual PWA check remains |
| 10. Submission | deployment, README/architecture/AI usage log, smoke checks and walkthrough prep | public repo and live URL work in clean browser; final test suite | Planned |

## Sprint log

### Sprint 0

- Goal: establish a clean React/Vite project and AI handoff conventions.
- Results: React/Vite scaffold, handoff docs, lint and production build passed.
- Commit: `b912f9c chore: bootstrap project and handoff docs`.

### Sprint 1

- Goal: add the Express API foundation and exact health contract.
- Results: `GET /api/health` returns `{ "status": "ok" }`; port configuration validation covered. `npm test` passed (4 tests), `npm run lint` passed, and `npm run build` passed.
- Commit: `3b91dff`.

### Sprint 2

- Goal: connect PostgreSQL and implement the required signup/login contract with server-enforced roles.
- Results: Neon connection verified without printing its URL; migration creates the users table; fan signup, login, bearer identity, admin-role denial, validation, duplicate email, and bad password covered. `npm test` passed (7 tests, including live Neon integration), `npm run lint` passed, and `npm run build` passed.
- Commit: `3a90576`.

### Sprint 3

- Goal: persist a demo match and sequenced balls, calculate the cricket score, and expose match/ball history APIs.
- Results: seeded `demo` match; atomic per-match sequence allocation; legal-ball scoring for wides/no-balls; 3-second server simulator; `GET /api/matches` and `GET /api/matches/:id/balls?since=`. The brief-required admin-only `POST /api/matches/:id/simulate` was added in a follow-up and is covered for anonymous, fan, and admin roles. T20 innings now end at 20 overs or 10 wickets and the endless demo advances through two-innings cycles without resetting ball sequence. Latest regression passed (27 tests); lint and build passed.
- Commit: `9274a06`.

### Sprint 4

- Goal: implement the raw WebSocket contract, fan-out, and replay without missing a ball across reconnect history loading.
- Results: `/ws?matchId=<id>&since=<seq>` validates the match and sequence, replays persisted events in order, queues live events during replay, deduplicates by sequence, and fans out to all clients. `npm test` passed (14 tests, including Neon integration and two-client WebSocket checks); lint and production build passed.
- Commit: `fc36f7f`.

### Sprint 5

- Goal: accept one prediction per fan before an over, lock on its first delivery, score when six legal balls complete the over, and expose a leaderboard.
- Results: prediction uniqueness and over locking enforced transactionally; exact bucket awards 10 points, adjacent bucket awards 3; leaderboard ranks users by points. `npm run db:migrate` succeeded; `npm test` passed (16 tests including Neon integration), lint and production build passed.
- Commit: `106a9b0`.

### Sprint 6

- Goal: persist chat, moderate before storage/broadcast, enforce the five-per-ten-seconds limit, and deliver accepted messages live.
- Results: REST send/history endpoints, WebSocket chat events, rate limiting with reservations during async moderation, HTTP 422 for blocked text, HTTP 503 if moderation is unavailable. Gemini is behind an adapter and returns schema-constrained JSON; keys travel in a request header. Tests passed (19 total, including Neon and mocked AI). Lint/build passed. Live Gemini model listing works, but generation currently returns HTTP 503.
- Commits: `e1196dd`, `961f3e5`.

### Sprint 7a: per-ball commentary

- Goal: generate one short commentary line from each ball event without delaying ball delivery.
- Results: balls broadcast immediately; Gemini commentary runs asynchronously, is persisted, then broadcast as a separate WebSocket event. Mocked provider tests and the full regression suite passed (20 tests); lint and build passed. Live model generation is returning HTTP 503, so external model availability remains unverified.
- Commit: `b872a2b`.

### Sprint 7b: grounded match Q&A

- Goal: answer match questions from PostgreSQL facts, reject unsupported question types, and prevent model-added numbers from reaching fans.
- Results: `/api/matches/:id/ask` retrieves score/top-scorer/last-ball facts; supported questions use the AI adapter and answers are checked against those facts, with deterministic fallback. Unknown question types are refused. Targeted Q&A/Gemini tests passed (5); the full regression suite passed immediately before the last adapter test was added (21 tests). Lint and build passed. Live Gemini generation remains HTTP 503.
- Commit: `45c5f16`.

### Sprint 8: match-centre client

- Goal: connect the browser app to the API and live socket for auth, scoreboard, ball feed, predictions, leaderboard, chat, and Ask the match.
- Results: responsive client preview loaded from Vite and displayed live Neon score/balls with an active WebSocket. Auth modal and match tools are wired to their API routes; loading, error, empty, and reconnect states are included. Manual browser preview passed. Full backend regression passed (23 tests); lint and build passed. Automated browser/e2e and 50-client latency checks remain to do.
- Commit: `ef70f97`.

### Sprint 9: prediction window and live leaderboard

- Goal: only accept forecasts for an unopened over and keep the leaderboard visible as fan predictions and scores change.
- Results: the API and UI now agree on the next open over; once an over starts, the form moves to the following over, and it closes for the final T20 over. Prediction and completed-over WebSocket events refresh the leaderboard without changing ball replay sequence. Added database-backed coverage for next-over submissions and realtime leaderboard events. Full regression passed (30 tests); lint and build passed.
- Commit: `c91dbae`.

### Sprint 10: offline scorecard PWA

- Goal: provide an installable app shell and make the last loaded match scorecard readable after a network loss.
- Results: added a web app manifest, SVG app icon, service worker caching for the shell/assets, network-first caching for `GET /api/matches`, offline fallback to the saved match response, and an offline status label. The browser install prompt is shown where supported. Service-worker tests cover shell caching and offline scorecard fallback; full regression passed (32 tests); lint and production build passed. Manual offline browser verification remains pending.
- Commit: `3f9efdb`.

### Sprint 11: keep fan chat working during AI outages

- Goal: allow ordinary fan messages to save and broadcast when Gemini moderation is unavailable while still blocking clear abuse.
- Results: AI moderation remains the primary check; a small local rule fallback blocks explicit profanity, insults, and direct threats if the provider fails. Moderation timeout is 2 seconds, shorter than general generation. Full regression passed (34 tests); lint and build passed. Focused fallback tests passed, and a local authenticated API smoke test returned HTTP 201 and persisted a message in about 1.8 seconds. The fallback does not catch every semantic abuse case.
- Commit: `b1ceb9f`.

### Sprint 12: reliable live-stat questions and Gemini model selection

- Goal: answer current-batter and highest-scorer questions from stored facts across common phrasing, and use a currently available Gemini model for other AI answers.
- Results: added deterministic intent matches for “Who are the current batters?”, “Who's batting now?”, and “Who scored highest?”; these routes bypass Gemini. Live API checks returned current batter and top scorer facts from PostgreSQL. The app default/local model is `gemini-3.5-flash-lite`, which returned one structured response during a live check; later calls to it returned 503, while `gemini-3.8-flash` returned 429. Full regression passed (35 tests); lint and build passed.
- Commit: `4dd333a`.

### Sprint 13: 50-client realtime fan-out check

- Goal: verify all connected fans receive the same ball within one second and reconnect replay is ordered.
- Results: added `npm run check:realtime`, a repeatable 50-client load check against the running API. Ball WebSocket events carry a server `publishedAt` timestamp for direct fan-out measurement. The hub coalesces the initial latest-sequence lookup and skips redundant DB replay when a client is already current. Latest run: 50/50 clients received the same ball; max publish-to-client latency 6 ms, average 2.4 ms; reconnect replayed the missed ball in sequence. Full regression passed (36 tests); lint and build passed.
- Commit: `250cfa7`.

### Sprint 14: grounded innings summaries (G2)

- Goal: generate and persist three useful highlights when a T20 innings ends, show them immediately and after reload, and keep the feature available if Gemini is down.
- Results: innings completion triggers a non-blocking summary job. PostgreSQL scorecard facts supply the team, total, top scorer, top wicket-taker, and highest-scoring over. Gemini returns three structured highlights; number and player-name checks reject unsupported output and select deterministic facts instead. Summaries are saved once by match/cycle/innings, delivered as a WebSocket event, and restored from `GET /api/matches/:id/summaries`. Unit tests cover AI outage and hallucinated figures; a Neon integration test covers fact aggregation, idempotent persistence, history API, and missing match. Full regression passed (41 tests, 0 skipped); lint and production build passed.
- Commit: `3115d90`.

### Sprint 15: deployment readiness

- Goal: make the split static-client/persistent-API deployment repeatable and safe for cross-origin auth, REST, and WebSocket clients.
- Results: added Render Blueprint config for the Node API and database migration, Vercel static build config, an `npm start` command, and a comma-separated exact-origin CORS allowlist. README now lists deployment steps and the free-service cold-start constraint. Full regression passed (43 tests, 0 skipped); lint and build passed. Public deployment still needs the user's Render/Vercel dashboard actions and environment values.
- Commit: `9bb2ee3`.

### Sprint 16: submission handoff and walkthrough

- Goal: document AI inputs and guardrails, data model/deployment trade-offs, the required three-line project description, and a concise 15–20 minute walkthrough.
- Results: added `docs/AI_USAGE.md`, `docs/WALKTHROUGH.md`, and `docs/PWA_MANUAL_CHECK.md`; moved the main architecture document to the root as required by the submission checklist; README now links setup, account testing, model usage, and walkthrough docs. Manual browser installation/offline toggle remains outstanding because the browser surface was unavailable in this development session; automated service-worker checks passed in the latest 43-test regression.
- Commit: `bb05a5c` (deployment origin clarification: `922623f`).

### Sprint 17: readable summaries and always-present commentary

- Goal: fix the innings summary contrast issue and ensure every ball has useful commentary even when Gemini is unavailable.
- Results: made the summary panel's dark background override the generic panel rule and increased highlight contrast. Added four random text options for wickets, wides, no-balls, 0–6 run outcomes, and other totals. At this stage Gemini could replace the immediate fallback; Sprint 19 removes that slow path. Added a latest commentary strip under the scoreboard and retained one commentary line per ball in the feed. The UI loads the newest 80 balls first, then reconnect replay uses the exact sequence contract. New cycles keep old rows in PostgreSQL while chat history and prediction leaderboard begin from the active cycle. Neon integration tests confirmed cycle-two rows stay stored but are not mixed into the active views. Full regression passed (46 tests, 0 skipped); lint and production build passed.
- Commit: `b804a49` (commentary engine); `949716f` (cycle scoping and visible panel).

### Sprint 18: make local preview show current code

- Goal: fix the stale localhost UI that kept hiding newly added ball commentary.
- Results: traced it to the PWA service worker returning cache-first Vite modules. Development startup unregisters that worker and clears only app-owned browser caches; the worker bypasses local Vite requests, the shell cache version changed, and the HTML entry URL is cache-busted. Production offline caching remains active. Vite was verified to serve the new entry, the API returned per-ball commentary, the focused service-worker suite passed (3 tests), lint/build passed, and full regression had passed immediately before the final cache-version/query adjustment (47 tests, 0 skipped).
- Commit: pending commit.

### Sprint 19: instant hard-coded ball commentary

- Goal: remove Gemini latency from per-ball commentary while keeping one varied, outcome-specific line for every delivery.
- Results: the publisher now selects exactly one line from a four-line pool for wickets, wides, no-balls, byes, leg-byes, dot balls, and batter-run outcomes 1–6. It persists and broadcasts the line directly after the ball; the Gemini provider no longer exposes a commentary method. Other Gemini features remain unchanged. Targeted commentary/provider tests passed (7 tests); full regression passed (45 tests, 0 skipped); lint and production build passed.
- Commit: pending.

### Sprint 20: keep commentary flowing on the live socket

- Goal: show each ball's outcome and commentary in the latest-ball card and preserve commentary events throughout a live session.
- Results: fixed WebSocket replay deduplication so a commentary event that shares its ball's sequence number is delivered after the ball instead of being discarded. The latest-ball card now shows the outcome badge beside its one-line commentary. Added a regression test for ball → same-sequence commentary → next ball ordering; full regression passed (46 tests, 0 skipped), lint and production build passed.
- Commit: pending.

### Sprint 21: match-wide highest scorer answers

- Goal: distinguish current-innings top scorer questions from match-wide highest scorer questions.
- Results: Ask the match now aggregates batter runs across both innings in the active cycle for explicitly match-scoped questions, while unscoped scorer questions continue to report the current innings. Added a Neon integration regression with different winners in innings one and two. Targeted integration and full regression passed (46 tests, 0 skipped); lint and production build passed.
- Commit: pending.

### Sprint 22: serve frontend and API from one Render service

- Goal: use one Render web service for the built Vite client, Express API, and WebSocket endpoint.
- Results: Render now builds the client before migration/start. Express serves `dist/` and falls back to `index.html` for client routes only in production; local Vite development remains unchanged. Same-origin `/api` and `/ws` remove the need for a separate frontend host or CORS setup. Added a static-client/SPA fallback test. Full regression passed (47 tests, 0 skipped); lint and production build passed.
- Commit: pending.

### Sprint 23: include frontend build tooling on Render

- Goal: fix the first Render Blueprint build, which skipped Vite because the host omitted dev dependencies.
- Results: changed the Blueprint install command to `npm ci --include=dev`, so Vite is installed before `npm run build`; migration and start commands remain unchanged. Awaiting automatic Blueprint sync and hosted build result.
- Commit: pending.

### Sprint 24: resilient leaderboard and visible PWA entry point

- Goal: recover leaderboard updates when a WebSocket event is missed and make install/offline scorecard support discoverable across browsers.
- Results: added a five-second leaderboard refresh as a recovery path alongside immediate WebSocket refreshes. Added a visible PWA/offline button with install guidance for Chrome, Edge, and iOS Safari; browsers that expose the native install prompt still launch it directly. The help explains that the latest scorecard is cached after opening online and live actions need a connection. Full regression passed (47 tests, 0 skipped); lint and production build passed.
- Commit: pending.

### Sprint 25: prevent stale leaderboard cache

- Goal: ensure every fan sees newly accepted predictions and updated points even when their browser has an active service worker.
- Results: found that the service worker cached the leaderboard API on its first read, so a cached empty response hid later predictions. All same-origin API routes except the intentionally network-first, offline-cached match scorecard now bypass the shell cache. Bumped the shell cache version so installed clients discard old API responses. Added a regression test that seeds an empty cached leaderboard and confirms subsequent reads fetch fresh entries.
- Verification: full regression passed (48 tests, 0 skipped); lint and production build passed.
- Commit: pending.

### Sprint 26: refresh leaderboard immediately and prevent stale HTTP responses

- Goal: make newly submitted predictions visible without manual page refresh and reduce delay after socket reconnect.
- Results: API fetches use `cache: no-store`, and API responses send `Cache-Control: no-store`. Leaderboard refreshes immediately when a WebSocket reconnects and falls back to a two-second refresh. Older overlapping requests cannot overwrite a newer leaderboard response. Added an API cache-header regression assertion.
- Verification: full regression passed (48 tests, 0 skipped); lint and production build passed.
- Commit: pending.

### Sprint 27: retry transient Render migration deadlocks

- Goal: prevent an active match transaction from causing an otherwise healthy deploy to fail during idempotent PostgreSQL migrations.
- Results: added bounded exponential-backoff retries for PostgreSQL deadlock SQLSTATE `40P01` around each migration step. Other errors still fail immediately, and repeated deadlocks still fail after the configured attempt limit. Added unit coverage for retry, non-retry, and exhaustion behavior.
- Verification: deadlock retry tests passed (3); full regression passed (51 tests, 0 skipped); lint and production build passed.
- Commit: pending.

### Data integrity follow-up: T20 innings and grounded scorer data

- Goal: stop the demo score at valid T20 innings boundaries and make top-scorer answers available from stored ball events.
- Results: each hard-coded XI has 11 distinct players. Batters retain their place until dismissed, strike rotates on odd runs and over changes, and bowlers rotate by over. Live batting/bowling cards expose figures; top-scorer, dismissal status, current batters, and most-wickets answers use stored facts. Ball feed and scorecards have fixed-height scroll regions. T20 innings end on 20 overs or 10 wickets; after innings two, the demo advances to a new cycle with monotonic sequence numbers. Migration archives prior invalid demo data and resets the active score. Full regression passed (29 tests); lint and build passed.
- Commit: `71559c9`.
