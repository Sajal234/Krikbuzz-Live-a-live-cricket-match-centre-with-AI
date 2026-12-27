# Krikbuzz Live

A mobile-first live cricket match centre with a simulated T20 match, live scorecard, ball-by-ball feed, predictions, fan chat, and match Q&A.

## Features

- Live scoreboard and batter/bowler scorecards backed by persisted ball events.
- WebSocket updates with ordered replay when a client reconnects.
- Fan accounts, over-by-over run predictions, and a points leaderboard.
- Match chat with rate limits and abuse moderation.
- Match Q&A grounded in stored match statistics, plus three-highlight innings summaries.
- Outcome-based ball commentary and an offline scorecard PWA.

Gemini is used for chat moderation, supported match answers, and innings summaries. Questions that map directly to player statistics are answered from PostgreSQL. Ball commentary uses local text variants so it never delays a live delivery. See [AI usage](docs/AI_USAGE.md) for the current behavior and fallbacks.

## Tech stack

- React, Vite, and JavaScript
- Node.js and Express
- Raw WebSockets using `ws`
- PostgreSQL
- Gemini API

## Requirements

- Node.js 22 or newer
- npm
- A PostgreSQL database
- A Gemini API key for Gemini-backed features (the app has fallbacks when Gemini is unavailable)

## Run locally

Install dependencies and create your environment file:

```sh
npm install
cp .env.example .env
```

Set the values in `.env`:

| Variable | Description |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string. |
| `JWT_SECRET` | A random secret of at least 32 characters for signing login tokens. |
| `AI_PROVIDER` | Set to `gemini`. |
| `GEMINI_MODEL` | Gemini model name, for example `gemini-3.5-flash-lite`. |
| `GEMINI_API_KEY` | API key for Gemini-backed features. |
| `PORT` | API port; defaults to `4000`. |
| `CLIENT_ORIGINS` | Optional comma-separated browser origins for cross-origin API access. |

Apply the database schema:

```sh
npm run db:migrate
```

Start the API and client in separate terminals:

```sh
npm run dev:api
npm run dev
```

Open <http://localhost:5173>. Vite proxies `/api` and `/ws` to the API at `http://localhost:4000`.

## Test accounts

There are no shared demo credentials. Create a fan account from the sign-up form; each fan account can make one prediction per over and join match chat. For multiple-fan testing, create accounts with separate email addresses and open them in separate browser profiles or private windows.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server. |
| `npm run dev:api` | Start the API with Node watch mode. |
| `npm run db:migrate` | Apply database migrations. |
| `npm start` | Start the production API server. |
| `npm run build` | Build the client into `dist/`. |
| `npm run lint` | Run Oxlint. |
| `npm test` | Run unit and integration tests. |
| `npm run check:realtime` | Run the 50-client WebSocket delivery check. |

## Deployment

The project includes a [Render Blueprint](render.yaml) that builds the client and serves it with the API from one Node web service. Create the service from the Blueprint and provide `DATABASE_URL` and `GEMINI_API_KEY`; Render generates `JWT_SECRET` from the Blueprint configuration.

The current Blueprint uses Render's free plan. Free services can spin down while idle, so the first request after inactivity may take longer. See [Render's free service limits](https://render.com/docs/free) for current details.

## Offline scorecard

The browser service worker caches the app shell and the latest match response after an online visit. If the network drops, the saved scorecard remains available. Live updates, chat, predictions, and AI requests require a connection. Use the browser's install option or, on iOS, **Share → Add to Home Screen**.

## Project documentation

- [Architecture and data model](ARCHITECTURE.md)
- [AI usage and guardrails](docs/AI_USAGE.md)
- [Development decisions](docs/DECISIONS.md)
