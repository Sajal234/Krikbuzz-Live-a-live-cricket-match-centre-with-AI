import { WebSocketServer, WebSocket } from 'ws';

function messageFor(event) {
  return JSON.stringify(event.type ? event : { type: 'ball', ...event });
}

export function attachRealtime(server, matchStore) {
  const wss = new WebSocketServer({ noServer: true });
  const rooms = new Map();
  const latestSeqByMatch = new Map();
  const latestSeqLoads = new Map();

  async function latestSeq(matchId) {
    if (latestSeqByMatch.has(matchId)) return latestSeqByMatch.get(matchId);
    if (!latestSeqLoads.has(matchId)) {
      const load = matchStore.getLatestSeq(matchId).then((seq) => {
        latestSeqByMatch.set(matchId, seq);
        return seq;
      }).finally(() => latestSeqLoads.delete(matchId));
      latestSeqLoads.set(matchId, load);
    }
    return latestSeqLoads.get(matchId);
  }

  server.on('upgrade', async (request, socket, head) => {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname !== '/ws') return;
    const matchId = url.searchParams.get('matchId');
    const sinceText = url.searchParams.get('since') ?? '0';
    const since = Number(sinceText);
    if (!matchId || !Number.isSafeInteger(since) || since < 0) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }
    try {
      if (!(await matchStore.hasMatch(matchId))) {
        socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request, { matchId, since });
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', async (ws, _request, { matchId, since }) => {
    const entry = { ws, lastSeq: since, ready: false, pending: [] };
    if (!rooms.has(matchId)) rooms.set(matchId, new Set());
    rooms.get(matchId).add(entry);
    ws.on('close', () => {
      const room = rooms.get(matchId);
      room?.delete(entry);
      if (room?.size === 0) rooms.delete(matchId);
    });

    try {
      const currentSeq = await latestSeq(matchId);
      const history = since >= currentSeq ? [] : await matchStore.getBalls(matchId, since);
      for (const ball of history) send(entry, ball);
      for (const ball of entry.pending) send(entry, ball);
      entry.pending = [];
      entry.ready = true;
    } catch {
      ws.close(1011, 'Unable to load match history');
    }
  });

  function send(entry, ball) {
    if (entry.ws.readyState !== WebSocket.OPEN) return;
    // Commentary references its ball's seq, but is a second event for that
    // same delivery. Only ball events advance the replay cursor or dedupe.
    const hasSequence = ball.type === 'ball' && Number.isSafeInteger(ball.seq);
    if (hasSequence && ball.seq <= entry.lastSeq) return;
    entry.ws.send(messageFor(ball));
    if (hasSequence) entry.lastSeq = ball.seq;
  }

  function broadcast(matchId, ball) {
    if (Number.isSafeInteger(ball.seq)) {
      latestSeqByMatch.set(matchId, Math.max(latestSeqByMatch.get(matchId) ?? 0, ball.seq));
    }
    const event = ball.type ? ball : { type: 'ball', ...ball };
    const outbound = event.type === 'ball' ? { ...event, publishedAt: Date.now() } : event;
    for (const entry of rooms.get(matchId) ?? []) {
      if (entry.ready) send(entry, outbound);
      else entry.pending.push(outbound);
    }
  }

  return { broadcast, close: () => wss.close() };
}
