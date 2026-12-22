# Project instructions

- Read `AI_CONTEXT.md` before making changes; it is the source of truth for current progress and handoff.
- Read the relevant design notes in `docs/` before changing architecture.
- Keep the implementation small enough for a solo builder to understand and explain in the contest walkthrough.
- Preserve the exact API contract from the challenge brief. Add or update tests for behavior changed in each sprint.
- Never put secrets in source control. Add variable names and safe placeholders to `.env.example` only.
- Do not add Redis or multiple app instances until the single-instance mandatory behavior is working and tested.
- Keep AI provider integrations behind a provider-neutral interface. Match facts must come from persisted application data, not model memory.
- At the end of each sprint, update `AI_CONTEXT.md`, `docs/SPRINTS.md`, and relevant architecture/decision docs; run lint, tests, and build; then make one focused commit.
- Do not claim a check passed unless it was run and its output inspected.
