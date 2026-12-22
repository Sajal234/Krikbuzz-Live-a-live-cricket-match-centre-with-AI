# Sprint plan

Keep sprints small enough to test and explain. Mark a sprint done only after its checks pass and its context/architecture notes are updated.

| Sprint | Scope | Exit checks |
|---|---|---|
| 0. Bootstrap | Fresh repo, frontend scaffold, contributor/AI handoff, architecture and sprint docs | lint, production build; clean Git status; commit |
| 1. Backend foundation | Express server, config validation, Postgres schema/migrations, health endpoint | unit config tests; DB integration; exact health contract; regression/build/lint |
| 2. Auth and roles | Signup/login, password hashing, bearer auth, fan/admin checks | auth unit/integration tests; unauthorized/role contract tests; regression |
| 3. Match model and scoring | Demo match, ball event model, legal-ball scoring, durable sequence numbers, ball history API | scoring unit tests incl. extras/wickets; DB integration; balls endpoint contract; regression |
| 4. Realtime feed | Socket.IO hub, simulator (>= 1 ball/3 sec), replay on reconnect before live messages | deterministic simulator tests; two-client integration; replay ordering/sequence tests; regression |
| 5. Predictions | One prediction per user/over, lock timing, scoring and leaderboard | rule unit tests; duplicate/lock integration tests; leaderboard contract; regression |
| 6. Chat and AI | Rate limits, provider-neutral AI service, commentary, grounded Q&A, moderation | AI adapter tests with mocked provider; grounding/refusal tests; chat 422/rate tests; regression |
| 7. Complete client | Mobile-first scoreboard, ball feed, prediction, leaderboard, chat, Ask match; loading/error/empty/accessibility basics | component tests; API integration; browser E2E for auth/live/reconnect/prediction/AI; full regression |
| 8. Bonus and delivery | Choose a small bonus; docs, deployment, env/config, live smoke test, architecture diagram and 3-line submission text | full test suite; production build; live-link smoke test; final README/ARCHITECTURE and honest AI usage log |
| Optional G1 | Redis pub/sub across two backend instances | two-instance fan-out/replay integration test and failure/reconnect check |
| Optional G2 | Three-highlight AI innings summary | deterministic input tests, mocked AI schema test, end-of-innings flow check |

Do not start optional scaling work before the single-instance requirements and contract tests pass. The explicit bonus rubric says a bonus feature must work live; prefer one bounded, demonstrable feature over several unfinished extras.
