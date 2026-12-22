# Architecture (evolving)

## Initial deployment shape

```text
React/Vite browser
  ├─ HTTPS REST: signup, login, matches, ball history, predictions, chat, ask
  └─ WSS Socket.IO: match room; sequenced ball/chat/prediction events
           │
           ▼
Node/Express + Socket.IO (single instance first)
  ├─ domain services: scoring, predictions, moderation, Q&A
  ├─ demo simulator: one timer per process/match
  ├─ provider-neutral AI adapter (Gemini first; Claude adapter possible)
  └─ PostgreSQL: users, matches, ball events, predictions, chat
```

## Invariants

- A ball is validated and persisted with the next sequence number before it is broadcast.
- A reconnect supplies `since`; history is replayed in sequence order before subscribing to events newer than the replay boundary.
- Legal balls, rather than every delivery, advance the over count.
- Match state in PostgreSQL is authoritative; Socket.IO is a delivery channel.
- AI output is supplementary and never blocks score persistence or live ball fan-out.
- Match Q&A uses SQL/domain lookups over stored match data. It does not require embeddings/vector search. The model receives only the relevant facts and is instructed to refuse unsupported questions; outputs are validated and can fall back to a deterministic response.
- Provider credentials stay on the server. UI and route handlers depend on the app's AI service interface, not a vendor SDK.
- One instance needs no Redis. Multi-instance fan-out requires shared pub/sub/stream and an exactly-once/single-leader simulator strategy; persistence remains the replay source.

## Planned module boundaries

```text
client/src/{components,pages,api,realtime}
server/src/{config,db,auth,matches,scoring,predictions,chat,ai,realtime,simulator}
server/test/{unit,integration,contract}
client/e2e/
```

Finalize exact packages and schema in the relevant sprint rather than front-loading dependencies.
