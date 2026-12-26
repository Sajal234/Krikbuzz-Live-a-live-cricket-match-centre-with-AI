# Krikbuzz Live

A mobile-first live cricket match centre built for the India AI Open Round 2 brief. The demo match is simulated locally by the backend and fans receive persisted, sequenced ball updates in real time.

## Project status

See [AI_CONTEXT.md](AI_CONTEXT.md) for the current state, [docs/SPRINTS.md](docs/SPRINTS.md) for the build plan, and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design. Update these files as decisions and implementation change.

## Stack

- React + Vite (JavaScript) for the mobile-first client.
- Node.js + Express + raw WebSocket (`ws`) for the exact `/ws` contract.
- PostgreSQL for durable users, balls, predictions, and chat.
- A provider-neutral server-side AI adapter, with Gemini as the first provider and a documented path to Claude.

## Local setup

Prerequisites: Node.js 22 or newer and npm.

```sh
npm install
```

Copy `.env.example` to `.env`, then set `DATABASE_URL`, `JWT_SECRET`, and `GEMINI_API_KEY`. Run `npm run db:migrate`. Start the API and browser client in separate terminals:

```sh
npm run dev:api
npm run dev
```

The Vite client proxies `/api` and `/ws` to the API on `http://localhost:4000`.

## Install and offline scorecard

The client is an installable PWA where the browser supports installation. After opening it online once, the service worker saves the app shell and latest match response. If the network drops, the page shows the saved scorecard and an offline status; live updates, chat, predictions, and AI requests need a connection. Use the browser's Install app menu (or Add to Home Screen on iOS) to install it.

## Quality gates

Each sprint ends with the relevant unit and integration tests, a production build, lint, and regression checks for completed features. End-to-end and load checks will be added as the corresponding app paths exist. Tests should be run before each sprint commit.

## Contest constraints

Build in this fresh repository and keep meaningful commits during the contest window. AI tools are allowed, but the builder must understand and explain the code, AI use, failures, and fixes in the walkthrough. Keep API keys out of source control.
