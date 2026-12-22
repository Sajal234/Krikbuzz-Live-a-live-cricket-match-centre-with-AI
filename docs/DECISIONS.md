# Architecture decisions

## 2026-12-22 — JavaScript stack for a solo build

Use React/Vite on the client and Node/Express/Socket.IO on the server. The participant already knows JavaScript; a shared language reduces context switching and supports a persistent process for the simulator and WebSockets.

## 2026-12-22 — PostgreSQL as the source of truth

Persist ball events and sequence numbers so reconnect replay works after process restarts. Do not rely on in-memory arrays for match history or authoritative scores.

## 2026-12-22 — Provider-neutral AI boundary

Routes call an application AI service interface. Vendor adapters own SDK calls, prompts, schemas, and response normalization. Keep the model, API key, and endpoint configurable on the server; use one provider first and add another only when needed.

## 2026-12-22 — One instance before horizontal scaling

Build and test the mandatory realtime contract on one always-on backend instance. Add Redis only if pursuing G1 after the core passes; multiple instances also need one simulator leader and shared event state.
