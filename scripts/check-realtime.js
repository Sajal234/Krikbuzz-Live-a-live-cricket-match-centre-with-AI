import { WebSocket } from 'ws';

const apiUrl = process.env.CHECK_API_URL || 'http://127.0.0.1:4000';
const matchId = process.env.CHECK_MATCH_ID || 'demo';
const clientCount = Number(process.env.CHECK_CLIENTS || 50);
const deadlineMs = 10_000;

if (!Number.isInteger(clientCount) || clientCount < 1) {
  throw new Error('CHECK_CLIENTS must be a positive integer');
}

async function loadMatch() {
  const response = await fetch(`${apiUrl}/api/matches`);
  if (!response.ok) throw new Error(`Match API returned HTTP ${response.status}`);
  const { matches } = await response.json();
  const match = matches.find((item) => item.id === matchId);
  if (!match) throw new Error(`Match "${matchId}" was not found`);
  return match;
}

function openSocket(since) {
  const base = new URL(apiUrl);
  const scheme = base.protocol === 'https:' ? 'wss:' : 'ws:';
  const socket = new WebSocket(`${scheme}//${base.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.terminate();
      reject(new Error('WebSocket open timed out'));
    }, deadlineMs);
    socket.once('open', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

function waitForBall(socket, afterSeq, timeoutMs = deadlineMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('message', onMessage);
      reject(new Error(`No ball after sequence ${afterSeq} within ${timeoutMs}ms`));
    }, timeoutMs);
    function onMessage(raw) {
      let event;
      try { event = JSON.parse(raw.toString()); } catch { return; }
      if (event.type !== 'ball' || event.seq <= afterSeq) return;
      clearTimeout(timer);
      socket.off('message', onMessage);
      resolve({ event, receivedAt: Date.now() });
    }
    socket.on('message', onMessage);
  });
}

function waitForReplayThrough(socket, fromSeq, targetSeq) {
  return new Promise((resolve, reject) => {
    const balls = [];
    const timer = setTimeout(() => {
      socket.off('message', onMessage);
      reject(new Error(`Reconnect replay did not reach sequence ${targetSeq}`));
    }, deadlineMs);
    function onMessage(raw) {
      let event;
      try { event = JSON.parse(raw.toString()); } catch { return; }
      if (event.type !== 'ball') return;
      if (event.seq > fromSeq) balls.push(event);
      if (event.seq >= targetSeq) {
        clearTimeout(timer);
        socket.off('message', onMessage);
        resolve(balls);
      }
    }
    socket.on('message', onMessage);
  });
}

const sockets = [];
try {
  const startingMatch = await loadMatch();
  const startSeq = startingMatch.seq;
  const opened = await Promise.all(Array.from({ length: clientCount }, () => openSocket(startSeq)));
  sockets.push(...opened);

  // Start all listeners before the next simulated ball so this measures the fan-out itself.
  const expectedSeq = (await loadMatch()).seq;
  const deliveries = await Promise.all(sockets.map((socket) => waitForBall(socket, expectedSeq)));
  const deliveredSeqs = new Set(deliveries.map(({ event }) => event.seq));
  if (deliveredSeqs.size !== 1) throw new Error(`Clients received different ball sequences: ${[...deliveredSeqs].join(', ')}`);
  const latencies = deliveries.map(({ event, receivedAt }) => {
    if (!Number.isSafeInteger(event.publishedAt)) throw new Error('Ball messages must include a server publish timestamp for this check.');
    return Math.max(0, receivedAt - event.publishedAt);
  });
  const maxLatency = Math.max(...latencies);
  const averageLatency = latencies.reduce((sum, value) => sum + value, 0) / latencies.length;
  console.log(`Post-commit fan-out: ${clientCount}/${clientCount} clients received seq ${[...deliveredSeqs][0]}; max ${maxLatency}ms, avg ${averageLatency.toFixed(1)}ms.`);

  const replaySocket = sockets[0];
  const reconnectFrom = deliveries[0].event.seq;
  replaySocket.close();
  await new Promise((resolve) => replaySocket.once('close', resolve));
  const laterBallPromises = sockets.slice(1).map((socket) => waitForBall(socket, reconnectFrom));
  const laterDeliveries = await Promise.all(laterBallPromises);
  const targetSeq = Math.min(...laterDeliveries.map(({ event }) => event.seq));
  const reconnected = await openSocket(reconnectFrom);
  sockets[0] = reconnected;
  const replay = await waitForReplayThrough(reconnected, reconnectFrom, targetSeq);
  const sequences = replay.map((ball) => ball.seq);
  for (let index = 1; index < sequences.length; index += 1) {
    if (sequences[index] !== sequences[index - 1] + 1) {
      throw new Error(`Reconnect replay has a sequence gap: ${sequences.join(', ')}`);
    }
  }
  console.log(`Reconnect: replayed ${replay.length} ball(s) in order from ${reconnectFrom + 1} through ${targetSeq}.`);

  if (maxLatency >= 1000) throw new Error(`Fan-out exceeded the 1 second target (${maxLatency}ms).`);
} finally {
  for (const socket of sockets) {
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) socket.terminate();
  }
}
