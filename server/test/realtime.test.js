import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { describe, it } from 'node:test';
import WebSocket from 'ws';
import { attachRealtime } from '../src/realtime.js';

async function makeHub(matchStore) {
  const server = createServer();
  const hub = attachRealtime(server, matchStore);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  return {
    hub,
    url: `ws://127.0.0.1:${port}/ws`,
    close: async () => {
      hub.close();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

function nextBall(ws, timeoutMs = 900) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Ball was not delivered within the test window')), timeoutMs);
    ws.once('message', (data) => {
      clearTimeout(timer);
      resolve(JSON.parse(data.toString()));
    });
  });
}

function nextBalls(ws, count, timeoutMs = 900) {
  return new Promise((resolve, reject) => {
    const messages = [];
    const timer = setTimeout(() => reject(new Error('Expected balls were not delivered within the test window')), timeoutMs);
    ws.on('message', function collect(data) {
      messages.push(JSON.parse(data.toString()));
      if (messages.length === count) {
        clearTimeout(timer);
        ws.off('message', collect);
        resolve(messages);
      }
    });
  });
}

describe('WebSocket live feed', () => {
  it('fans out a ball to every connected client', async () => {
    const room = await makeHub({ hasMatch: async () => true, getLatestSeq: async () => 0, getBalls: async () => [] });
    const first = new WebSocket(`${room.url}?matchId=demo&since=0`);
    const second = new WebSocket(`${room.url}?matchId=demo&since=0`);
    try {
      await Promise.all([once(first, 'open'), once(second, 'open')]);
      const messages = Promise.all([nextBall(first), nextBall(second)]);
      room.hub.broadcast('demo', { seq: 1, outcome: '4' });
      const [a, b] = await messages;
      assert.equal(a.type, 'ball');
      assert.equal(a.seq, 1);
      assert.equal(a.outcome, '4');
      assert.ok(Number.isSafeInteger(a.publishedAt));
      assert.deepEqual(b, a);
    } finally {
      first.close();
      second.close();
      await room.close();
    }
  });

  it('delivers unsequenced leaderboard refreshes without changing ball replay sequence', async () => {
    const room = await makeHub({ hasMatch: async () => true, getLatestSeq: async () => 0, getBalls: async () => [] });
    const ws = new WebSocket(`${room.url}?matchId=demo&since=0`);
    try {
      await once(ws, 'open');
      const leaderboard = nextBall(ws);
      room.hub.broadcast('demo', { type: 'leaderboard' });
      assert.deepEqual(await leaderboard, { type: 'leaderboard' });

      const ball = nextBall(ws);
      room.hub.broadcast('demo', { seq: 1, outcome: '1' });
      const delivered = await ball;
      assert.equal(delivered.type, 'ball');
      assert.equal(delivered.seq, 1);
      assert.ok(Number.isSafeInteger(delivered.publishedAt));
    } finally {
      ws.close();
      await room.close();
    }
  });

  it('delivers commentary for a ball after that ball without advancing replay sequence', async () => {
    const room = await makeHub({ hasMatch: async () => true, getLatestSeq: async () => 0, getBalls: async () => [] });
    const ws = new WebSocket(`${room.url}?matchId=demo&since=0`);
    try {
      await once(ws, 'open');
      const events = nextBalls(ws, 3);
      room.hub.broadcast('demo', { seq: 1, outcome: '4', type: 'ball' });
      room.hub.broadcast('demo', { type: 'commentary', seq: 1, text: 'Timed to the rope.' });
      room.hub.broadcast('demo', { seq: 2, outcome: '1', type: 'ball' });
      const received = await events;
      assert.deepEqual(received.map(({ type, seq }) => [type, seq]), [['ball', 1], ['commentary', 1], ['ball', 2]]);
      assert.equal(received[1].text, 'Timed to the rope.');
    } finally {
      ws.close();
      await room.close();
    }
  });

  it('replays history before live balls and avoids a gap during reconnect', async () => {
    let releaseHistory;
    let markHistoryStarted;
    const historyGate = new Promise((resolve) => { releaseHistory = resolve; });
    const historyStarted = new Promise((resolve) => { markHistoryStarted = resolve; });
    const room = await makeHub({
      hasMatch: async () => true,
      getLatestSeq: async () => 2,
      getBalls: async () => {
        markHistoryStarted();
        await historyGate;
        return [{ seq: 2, outcome: '1' }];
      },
    });
    const ws = new WebSocket(`${room.url}?matchId=demo&since=1`);
    try {
      await once(ws, 'open');
      await historyStarted;
      room.hub.broadcast('demo', { seq: 3, outcome: 'W' });
      const messages = nextBalls(ws, 2);
      releaseHistory();
      const balls = await messages;
      assert.deepEqual(balls.map((ball) => ball.seq), [2, 3]);
      assert.ok(balls.every((ball) => ball.type === 'ball'));
    } finally {
      releaseHistory();
      ws.close();
      await room.close();
    }
  });

  it('skips redundant database replay for a client already at the latest sequence', async () => {
    let replayQueries = 0;
    const room = await makeHub({
      hasMatch: async () => true,
      getLatestSeq: async () => 42,
      getBalls: async () => { replayQueries += 1; return []; },
    });
    const ws = new WebSocket(`${room.url}?matchId=demo&since=42`);
    try {
      await once(ws, 'open');
      const received = nextBall(ws);
      room.hub.broadcast('demo', { seq: 43, outcome: '1' });
      assert.equal((await received).seq, 43);
      assert.equal(replayQueries, 0);
    } finally {
      ws.close();
      await room.close();
    }
  });
});
