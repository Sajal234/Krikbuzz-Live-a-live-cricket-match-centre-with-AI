import { WebSocketServer, WebSocket } from 'ws';

function messageFor(event) {
  return JSON.stringify(event.type ? event : { type: 'ball', ...event });
}

export function attachRealtime(server, matchStore) {
  const wss = new WebSocketServer({ noServer: true });
  const rooms = new Map();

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
      const history = await matchStore.getBalls(matchId, since);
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
    const hasSequence = Number.isSafeInteger(ball.seq);
    if (hasSequence && ball.seq <= entry.lastSeq) return;
    entry.ws.send(messageFor(ball));
    if (hasSequence) entry.lastSeq = ball.seq;
  }

  function broadcast(matchId, ball) {
    for (const entry of rooms.get(matchId) ?? []) {
      if (entry.ready) send(entry, ball);
      else entry.pending.push(ball);
    }
  }

  return { broadcast, close: () => wss.close() };
}
