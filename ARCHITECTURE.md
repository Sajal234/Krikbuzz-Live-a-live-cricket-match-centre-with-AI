# Architecture

## First deployment

```text
React + Vite client
  ├─ HTTP REST ───────────────┐
  └─ WebSocket `/ws` ─────────┤
                              v
                   One Node/Express process
                    ├─ auth + API routes
                    ├─ demo simulator (single producer)
                    ├─ WebSocket match room
                    ├─ cricket scoring and sequence
                    ├─ AI provider adapter
                    ├─ innings summary worker
                    └─ PostgreSQL
```

## Data model

| Table | Purpose | Important rule |
|---|---|---|
| `users` | Fan/admin identities and password hashes | Signup creates a fan; admin role checks run on the server. |
| `matches` | Teams, current innings/cycle, batter state, and latest sequence | The demo has one `demo` row and a single simulator producer. |
| `balls` | Every persisted delivery and the ball-level player/score facts | Primary key `(match_id, seq)` makes sequence unique and replayable. Innings/cycle/over are stored with each ball. |
| `predictions` | One fan's bucket choice for one over | Unique `(match_id, user_id, cycle, innings, over_number)`; points set when the over completes. |
| `chat_messages` | Accepted match chat | Stored only after moderation and rate-limit checks; `cycle` partitions each new demo session while preserving history. |
| `innings_summaries` | Three validated highlights and final score per innings | Unique `(match_id, cycle, innings)` makes summary creation idempotent. |

The schema is in `server/db/schema.sql` and `server/db/match-schema.sql`; `npm run db:migrate` applies both idempotently.

Start with one long-running backend instance. The DB is the durable source of truth; the WebSocket sends low-latency notifications and ball events. A reconnect with its last sequence reads all missing persisted balls in order, then receives live events. The client initially loads the newest 80 balls for the active feed; reconnect replay still returns every ball after the supplied sequence. T20 demo innings stop after 20 overs or 10 wickets. After innings two, the demo starts a new cycle while keeping one increasing sequence across cycles. Current score, chat, prediction leaderboard, and Q&A queries filter to the active cycle and innings; balls, chat, predictions, and summaries from older cycles stay stored. The demo has two fixed 11-player XIs; striker/non-striker state is persisted, strike rotates on odd runs and over changes, and bowlers rotate by over.

## Multiple instances (optional G1)

If two backend instances are added, a client may connect to either one. Persist events in PostgreSQL, use Redis pub/sub to publish each committed event to both instances, and ensure exactly one simulator producer. Reconnect replay must continue to come from durable sequence data. Do not rely on per-process memory for cross-instance state.

## AI boundary

Feature code calls a provider-neutral interface (commentary, answer, moderation, summary). Provider modules translate to Gemini or Claude request formats. Keys and provider SDKs remain in the backend. Each call receives only the data it needs. The live score path never awaits AI. Every ball gets one random outcome-specific local commentary line immediately; Gemini may replace it asynchronously after a successful generation. Chat tries AI moderation first, then uses a small local fallback for explicit abuse when the provider is unavailable. Questions about the current batters, top scorer, and top wicket-taker are answered directly from PostgreSQL facts without a model call; other supported Q&A fetches trusted facts before asking the model to phrase the answer. Model JSON/schema validation does not replace factual checks.

## Offline client behavior

The browser service worker caches the static app shell and the latest public `GET /api/matches` response. On network failure it serves that saved response so the scoreboard and player cards remain readable; live ball delivery, chat, predictions, and AI calls still require a connection.

When an innings ends, the API starts a summary job without blocking ball delivery. It aggregates the final score, leading scorer, leading wicket-taker, and best-scoring over from stored balls. Gemini may phrase three highlights, but a validation step checks all numbers and requires the leading player names to appear. If generation fails or fails those checks, deterministic scorecard highlights are saved. The summary is unique per match, cycle, and innings, sent over WebSocket, and available from `GET /api/matches/:id/summaries` after reload.

Ball WebSocket messages include `publishedAt`, a server epoch timestamp used by the repeatable 50-client check to measure post-commit fan-out. The hub shares the startup latest-sequence lookup between concurrent connections and skips database replay for clients already at the latest sequence.

## Contract preservation

Keep endpoint paths, request fields, sequence behavior, and response shapes exactly as in the challenge brief. Record any implementation choice or deviation in `DECISIONS.md` and test it.

## Deployment trade-offs

Vercel serves the static Vite build; `VITE_API_URL` points at the Render Node service. The API allowlists exact browser origins through `CLIENT_ORIGINS`. One persistent process is used because it owns the demo simulator and in-memory socket fan-out. Render's free service can sleep and has a cold start; an always-on plan is needed for steadier availability. The database remains external PostgreSQL, so application data does not depend on an ephemeral service filesystem.
