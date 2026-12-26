# AI usage and guardrails

## Runtime model calls

The backend chooses its provider through `AI_PROVIDER` and keeps keys in server environment variables. The provider adapter currently supports Gemini. Feature code depends on a small common interface so a Claude adapter can be added without changing the match, chat, or summary routes.

| Feature | Data sent to model | Model output | Checks and fallback |
|---|---|---|---|
| Ball commentary | One persisted ball event: wicket/extra/run outcome | One short line selected randomly from four hard-coded options for that outcome | No model call. The line is saved and broadcast immediately, so commentary has no provider latency or outage dependency. |
| Ask the match | A question plus exact SQL-derived score/player facts | JSON answer and support flag | Direct fact handlers answer common score/current batter/current-innings scorer/match-wide scorer/wicket-taker questions. Match-wide scorer totals span both innings of the active cycle. Other answers are checked against supplied data; unsupported questions are refused and invented numbers are rejected. |
| Chat moderation | Proposed chat text | JSON allow/block decision | Runs before persistence/broadcast. Provider timeout/error uses a small explicit-abuse fallback; the API still enforces five messages per ten seconds. |
| Innings summary | Final score, top scorer, top wicket-taker, and highest-scoring over from stored balls | Exactly three highlight strings | Shape, numeric tokens, and key player names are checked. Invalid output or provider failure selects deterministic scorecard text. |

There is no RAG/vector store. Cricket facts are relational and retrieved directly from PostgreSQL; retrieval precedes generation. A model is never the source of truth for a score or player statistic.

## Model selection and operations

Set `AI_PROVIDER=gemini`, `GEMINI_MODEL`, and `GEMINI_API_KEY` in the backend environment. Do not put the key in the Vite client or commit it. Model availability is external and has been intermittent during development; core scoring, Q&A fallbacks, and innings summaries are designed to keep useful behavior when generation fails. Ball commentary is deterministic infrastructure-side wording selected at random; it does not call Gemini.

For a Claude migration, implement the existing methods (`moderate`, `answer`, `inningsSummary`) in a server provider module and select it in the provider factory. Preserve schemas, timeout/failure behavior, and grounding checks; keep route payloads and database facts unchanged. Add mocked provider tests before changing the configured provider.

## Coding assistant use

AI tools helped inspect the brief, draft and revise implementation code, and create test cases and project documentation. The participant reviewed and ran the code, including PostgreSQL integration tests, lint, production builds, and a 50-client WebSocket check. The walkthrough should explain the code and verify each displayed fact from the repository rather than treating generated suggestions as proof.
