import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';

const signupSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
  name: z.string().trim().min(1).max(80),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

function publicUser(user) {
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}

export function createAuthService({ db, jwtSecret }) {
  async function signup(input) {
    const parsed = signupSchema.safeParse(input);
    if (!parsed.success) return { status: 400, body: { error: 'Invalid signup details' } };

    const { email, password, name } = parsed.data;
    const passwordHash = await bcrypt.hash(password, 12);
    try {
      const result = await db.query(
        `INSERT INTO users (email, password_hash, name, role)
         VALUES (lower($1), $2, $3, 'fan')
         RETURNING id, email, name, role`,
        [email, passwordHash, name],
      );
      const user = publicUser(result.rows[0]);
      return { status: 201, body: { token: issueToken(user), user } };
    } catch (error) {
      if (error.code === '23505') return { status: 409, body: { error: 'Email already registered' } };
      throw error;
    }
  }

  async function login(input) {
    const parsed = loginSchema.safeParse(input);
    if (!parsed.success) return { status: 400, body: { error: 'Invalid login details' } };

    const { email, password } = parsed.data;
    const result = await db.query(
      'SELECT id, email, name, role, password_hash FROM users WHERE email = lower($1)',
      [email],
    );
    const row = result.rows[0];
    if (!row || !(await bcrypt.compare(password, row.password_hash))) {
      return { status: 401, body: { error: 'Invalid email or password' } };
    }
    const user = publicUser(row);
    return { status: 200, body: { token: issueToken(user), user } };
  }

  function issueToken(user) {
    return jwt.sign({ sub: user.id, role: user.role }, jwtSecret, { expiresIn: '7d' });
  }

  function authenticate(req, res, next) {
    const header = req.get('authorization');
    const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Authentication required' });
    try {
      req.user = jwt.verify(token, jwtSecret);
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
  }

  function requireRole(role) {
    return (req, res, next) => {
      if (req.user?.role !== role) return res.status(403).json({ error: 'Forbidden' });
      return next();
    };
  }

  return { signup, login, authenticate, requireRole };
}
