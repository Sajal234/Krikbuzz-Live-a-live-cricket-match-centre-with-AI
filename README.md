# Krikbuzz Live

A mobile-first live cricket match centre built for the India AI Open Round 2 brief. The demo match is simulated locally by the backend and fans receive persisted, sequenced ball updates in real time.

## Project status

The repository is at the initial scaffold stage. See [AI_CONTEXT.md](AI_CONTEXT.md) for the current state, [docs/SPRINTS.md](docs/SPRINTS.md) for the build plan, and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the intended design. Update these files as decisions and implementation change.

## Planned stack

- React + Vite (JavaScript) for the mobile-first client.
- Node.js + Express + Socket.IO for REST endpoints and realtime delivery.
- PostgreSQL for durable users, balls, predictions, and chat.
- A provider-neutral server-side AI adapter, with Gemini as the first provider and a documented path to Claude.

## Local setup

Prerequisites: Node.js 22 or newer and npm.

```sh
npm install
npm run dev
```

The frontend scaffold is the only runnable app at this stage. Backend setup and additional scripts will be added in later sprints. Copy `.env.example` to `.env` when it exists; never commit real credentials.

## Quality gates

Each sprint ends with the relevant unit and integration tests, a production build, lint, and regression checks for completed features. End-to-end and load checks will be added as the corresponding app paths exist. Tests should be run before each sprint commit.

## Contest constraints

Build in this fresh repository and keep meaningful commits during the contest window. AI tools are allowed, but the builder must understand and explain the code, AI use, failures, and fixes in the walkthrough. Keep API keys out of source control.
