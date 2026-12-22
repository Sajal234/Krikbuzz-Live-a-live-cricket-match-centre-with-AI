# Working agreement

- Read `AI_CONTEXT.md` and `docs/SPRINTS.md` before making changes.
- Keep each sprint focused. After each feature phase, run the relevant unit, integration, contract, and regression checks; add end-to-end checks for user-visible flows where practical.
- Update `AI_CONTEXT.md`, architecture/decision notes, and sprint status when implementation or decisions change.
- Keep AI providers behind a small server-side adapter so provider changes do not spread through route handlers or UI components.
- Never expose provider keys or database credentials in client code, logs, commits, or screenshots. Update `.env.example` with names and safe placeholders only.
- Preserve the exact API contract in the competition brief. Add tests for each required endpoint and realtime sequence/replay behavior.
- Explain non-obvious code and trade-offs to the participant before marking a phase complete; the participant needs to be able to explain their own submission.
- Do not claim tests passed unless they were run. Record commands and outcomes in `AI_CONTEXT.md` or sprint notes.
- Make small, descriptive commits after a feature phase passes its checks. Push only to the participant's competition repository after its remote is configured.
