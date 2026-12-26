import { z } from 'zod';

const messageSchema = z.object({ text: z.string().trim().min(1).max(500) });
const fallbackAbusePatterns = [
  /\b(?:fuck(?:ing)?|shit|bitch|asshole|bastard)\b/i,
  /\b(?:idiot|moron|stupid)\b/i,
  /\b(?:i(?:'ll| will)|we(?:'ll| will))\s+(?:find|hurt|kill|attack)\s+(?:you|him|her|them)\b/i,
  /\b(?:kill|hurt|attack)\s+(?:you|him|her|them|the umpire|the player)\b/i,
];

function fallbackModeration(text) {
  const blocked = fallbackAbusePatterns.some((pattern) => pattern.test(text));
  return { blocked, reason: blocked ? 'Local fallback detected clear abuse' : 'Local fallback allowed message' };
}

export function createChatService({ db, ai, broadcast = () => {}, now = Date.now }) {
  const windows = new Map();

  async function send({ matchId, userId, text }) {
    const parsed = messageSchema.safeParse({ text });
    if (!parsed.success) return { status: 400, body: { error: 'Message must be 1 to 500 characters' } };
    const currentTime = now();
    const recent = (windows.get(userId) ?? []).filter((entry) => currentTime - entry.time < 10_000);
    if (recent.length >= 5) return { status: 429, body: { error: 'Chat rate limit exceeded' } };
    const reservation = { time: currentTime };
    windows.set(userId, [...recent, reservation]);

    let moderation;
    try {
      moderation = await ai.moderate(parsed.data.text);
    } catch {
      moderation = fallbackModeration(parsed.data.text);
    }
    if (moderation.blocked) {
      windows.set(userId, (windows.get(userId) ?? []).filter((entry) => entry !== reservation));
      return { status: 422, body: { error: 'Message blocked by moderation' } };
    }

    const result = await db.query(
      `INSERT INTO chat_messages (match_id, user_id, cycle, text)
       SELECT m.id, u.id, m.cycle, $3 FROM users u JOIN matches m ON m.id = $1 WHERE u.id = $2
       RETURNING id, match_id, user_id, cycle, text, created_at`,
      [matchId, userId, parsed.data.text],
    );
    if (!result.rowCount) return { status: 404, body: { error: 'User not found' } };
    const row = result.rows[0];
    const user = await db.query('SELECT name FROM users WHERE id = $1', [userId]);
    const message = {
      id: row.id,
      matchId: row.match_id,
      userId: row.user_id,
      cycle: row.cycle,
      name: user.rows[0].name,
      text: row.text,
      createdAt: row.created_at,
    };
    broadcast(matchId, { type: 'chat', message });
    return { status: 201, body: { message } };
  }

  async function history(matchId, limit = 50) {
    const result = await db.query(
      `SELECT c.id, c.match_id, c.user_id, c.cycle, u.name, c.text, c.created_at
       FROM chat_messages c JOIN users u ON u.id = c.user_id
       WHERE c.match_id = $1 AND c.cycle = (SELECT cycle FROM matches WHERE id = $1)
       ORDER BY c.created_at DESC LIMIT $2`,
      [matchId, limit],
    );
    return result.rows.reverse().map((row) => ({
      id: row.id,
      matchId: row.match_id,
      userId: row.user_id,
      cycle: row.cycle,
      name: row.name,
      text: row.text,
      createdAt: row.created_at,
    }));
  }

  return { send, history };
}
