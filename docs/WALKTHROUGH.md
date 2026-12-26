# Round 2 walkthrough notes

Target length: 15–20 minutes. Show the running app and explain the implementation in your own words; do not read this page as a script.

## Suggested flow

1. **Problem and app (2 min):** introduce the mobile-first match centre, the two fixed 11-player XIs, and the continuously simulated demo match.
2. **Live path (3 min):** follow one delivery through `server/src/scoring.js`, the transaction in `server/src/matchStore.js`, and `server/src/realtime.js`. Explain the durable increasing `seq`, legal-ball score calculation, and immediate broadcast with one locally selected outcome commentary line.
3. **Reconnect and scale (2 min):** show `/ws?matchId=demo&since=<seq>` and `GET /api/matches/demo/balls?since=<seq>`. Explain that PostgreSQL is the replay source. `npm run check:realtime` connected 50 clients and measured 50/50 delivery, 6 ms maximum and 2.4 ms average post-publish latency in the recorded local run. At 100,000 fans, the in-process hub and one Node instance are the first constraint; use multiple API instances with Redis pub/sub, retain one simulator producer, and keep replay backed by PostgreSQL.
4. **Auth, predictions, and chat (3 min):** show signup/login bearer auth and server-side roles; then explain the prediction window lock, unique user/over constraint, scoring, and leaderboard. Explain the five-per-ten-seconds chat limit and moderation-before-save behavior.
5. **AI judgment (4 min):** show `server/src/ai/` and `server/src/ask.js`. SQL retrieves facts; the model only formats supported answers. Point out deterministic direct answers for current batters and leaders, rejection of unsupported numbers, and refusal when facts are missing. Commentary is four hard-coded one-line choices per outcome and makes no model call. For chat, describe the provider-outage rule fallback and its limits. For innings summaries, show the persisted facts, structured three-highlight output, validation, and deterministic fallback. There is no vector search because match facts already live in relational tables.
6. **PWA and resilience (2 min):** show the app manifest and `public/sw.js`; explain cached shell and last match response. Run the manual offline checklist if the browser is available.
7. **Close (1 min):** explain one actual failure and fix from the git history, where AI assisted, how you checked changes, and one next improvement.

## Be ready to answer

- **How does reconnect replay work?** Client sends its last sequence; the server queries stored balls after it in ascending order and then resumes live delivery.
- **How do you prevent invented stats?** Query PostgreSQL first, give the model only those facts, validate returned figures against the facts, and refuse when the question is unsupported.
- **What breaks at 100,000 fans?** Memory and outbound socket work on one process, DB replay load, and the single simulator. Add horizontally scaled fan-out via Redis pub/sub, one simulator lease/producer, connection/load management, and indexed/retained event history.
- **Why keep AI out of the live scoring path?** The ball transaction and broadcast must finish even when a provider is slow or unavailable.

## Submission description (three lines)

Krikbuzz Live is a mobile-first cricket match centre with a persisted ball feed, scorecards, predictions, leaderboard, and fan chat. A Node/Express API uses PostgreSQL for durable stats and WebSockets for live delivery and reconnect replay. Gemini powers moderation, Q&A, and innings highlights; one-line outcome commentary is selected locally from four hard-coded options.
