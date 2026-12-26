import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createChatService } from '../src/chat.js';

function makeService() {
  const saved = [];
  const broadcasts = [];
  const db = {
    async query(sql, values) {
      if (sql.startsWith('INSERT INTO chat_messages')) {
        const row = {
          id: `message-${saved.length + 1}`,
          match_id: values[0],
          user_id: values[1],
          text: values[2],
          created_at: new Date('2026-12-26T00:00:00.000Z'),
        };
        saved.push(row);
        return { rowCount: 1, rows: [row] };
      }
      return { rowCount: 1, rows: [{ name: 'Test Fan' }] };
    },
  };
  const service = createChatService({
    db,
    ai: { moderate: async () => { throw new Error('Gemini is unavailable'); } },
    broadcast: (matchId, event) => broadcasts.push({ matchId, event }),
  });
  return { service, saved, broadcasts };
}

describe('chat moderation fallback', () => {
  it('keeps ordinary chat working when the AI moderation provider is unavailable', async () => {
    const { service, saved, broadcasts } = makeService();
    const result = await service.send({ matchId: 'demo', userId: 'fan-1', text: 'Great over!' });
    assert.equal(result.status, 201);
    assert.equal(saved.length, 1);
    assert.equal(broadcasts[0].event.type, 'chat');
  });

  it('blocks explicit abuse and threats when the AI moderation provider is unavailable', async () => {
    const { service, saved, broadcasts } = makeService();
    const result = await service.send({ matchId: 'demo', userId: 'fan-1', text: "I'll hurt you after the match" });
    assert.equal(result.status, 422);
    assert.equal(saved.length, 0);
    assert.equal(broadcasts.length, 0);
  });
});
