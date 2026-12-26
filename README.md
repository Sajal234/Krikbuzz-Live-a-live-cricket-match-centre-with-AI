# Krikbuzz Live

A mobile-first live cricket match centre built for the India AI Open Round 2 brief. The demo match is simulated locally by the backend and fans receive persisted, sequenced ball updates in real time.

## Project status

See [AI_CONTEXT.md](AI_CONTEXT.md) for the current state, [docs/SPRINTS.md](docs/SPRINTS.md) for the build plan, [ARCHITECTURE.md](ARCHITECTURE.md) for the data model and design, and [docs/AI_USAGE.md](docs/AI_USAGE.md) for model inputs and guardrails.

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

## Deploy

The repository includes a Render Blueprint for the persistent Node API (`render.yaml`) and a Vercel configuration for the static client (`vercel.json`). Create the Render service first and provide `DATABASE_URL` and `GEMINI_API_KEY` when prompted. Since the final Vercel URL is not known yet, set `CLIENT_ORIGINS` temporarily to `https://placeholder.invalid`. Render runs the idempotent database migration during build and starts the API with `npm start`.

Then import the same repository into Vercel, set `VITE_API_URL` to the Render service URL (for example `https://krikbuzz-api.onrender.com`, without a trailing slash), and deploy. Once Vercel gives the final site URL, replace the temporary `CLIENT_ORIGINS` value with that exact origin (for example `https://krikbuzz-live.vercel.app`, no path or trailing slash) and redeploy the API. Verify `/api/health`, sign-up/login, balls, predictions, leaderboard, chat, Ask the match, summaries, and WebSocket reconnect from a private browser window.

The current Render Blueprint uses its free plan. Render free services can sleep after 15 minutes without incoming traffic and may take about a minute to wake, so an always-on plan gives more dependable cold-start behavior. Vercel supports WebSockets in Functions now, but this app's API also owns a continuous demo simulator; keep the API on the persistent Node service and use Vercel for the static client.

## Install and offline scorecard

The client is an installable PWA where the browser supports installation. After opening it online once, the service worker saves the app shell and latest match response. If the network drops, the page shows the saved scorecard and an offline status; live updates, chat, predictions, and AI requests need a connection. Use the browser's Install app menu (or Add to Home Screen on iOS) to install it.

## Quality gates

Each sprint ends with the relevant unit and integration tests, a production build, lint, and regression checks for completed features. End-to-end and load checks will be added as the corresponding app paths exist. Tests should be run before each sprint commit.

## Local test account

There are no committed demo credentials. Create a fan account through the app or `POST /api/auth/signup`, then sign in through `POST /api/auth/login`. To test admin-only simulation locally, promote a disposable local account in PostgreSQL with `UPDATE users SET role = 'admin' WHERE email = '<your-test-email>';`; do not promote a public contest account or expose database credentials. Integration tests create and clean up their own unique rows.

## Walkthrough and AI use

The 15–20 minute walkthrough and three-line submission description are in [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md). Runtime model inputs, grounding checks, fallbacks, and provider-switch notes are in [docs/AI_USAGE.md](docs/AI_USAGE.md). The manual deployed PWA offline check is in [docs/PWA_MANUAL_CHECK.md](docs/PWA_MANUAL_CHECK.md).

## Contest constraints

Build in this fresh repository and keep meaningful commits during the contest window. AI tools are allowed, but the builder must understand and explain the code, AI use, failures, and fixes in the walkthrough. Keep API keys out of source control.
