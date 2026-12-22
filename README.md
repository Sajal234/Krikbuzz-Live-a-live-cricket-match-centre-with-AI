# Krikbuzz Live

A mobile-first live cricket match centre built for the India AI Open Round 2 brief.

## Status

Sprint 0: repository bootstrap and project documentation. Product features are not implemented yet.

## Planned stack

- React + Vite (JavaScript) for the web client
- Node.js + Express + Socket.IO for HTTP and realtime APIs
- PostgreSQL for durable match, user, prediction, and chat data
- A provider-neutral AI service, with Gemini as the first provider and Claude as a possible later adapter

## Local development

```sh
npm install
npm run dev
```

Current checks:

```sh
npm run lint
npm run build
```

Backend setup and environment variables will be documented as those sprints land. Never commit real API keys, database credentials, or JWT secrets.

## Project notes for future contributors and AI tools

- [AGENTS.md](./AGENTS.md) gives repository-wide working rules.
- [AI_CONTEXT.md](./AI_CONTEXT.md) is the compact, provider-neutral handoff: goals, architecture, decisions, and current state.
- [CLAUDE.md](./CLAUDE.md) and [GEMINI.md](./GEMINI.md) point other assistants to the same context.
- [docs/SPRINTS.md](./docs/SPRINTS.md) lists milestones and test gates.
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) and [docs/DECISIONS.md](./docs/DECISIONS.md) record the evolving design and trade-offs.

## Competition constraints

Build during the competition window. The participant must understand the implementation and be able to explain architecture, failures/fixes, and AI assistance in the walkthrough. Keep commits attributable and honest; do not add secrets or copied third-party project code.
