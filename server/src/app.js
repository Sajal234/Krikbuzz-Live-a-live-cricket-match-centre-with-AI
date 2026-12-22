import express from 'express';
import { createAuthService } from './auth.js';
import { createMatchStore } from './matchStore.js';

export function createApp({ db, jwtSecret } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok' });
  });

  if (db && jwtSecret) {
    const auth = createAuthService({ db, jwtSecret });
    app.post('/api/auth/signup', async (request, response, next) => {
      try {
        const result = await auth.signup(request.body);
        response.status(result.status).json(result.body);
      } catch (error) {
        next(error);
      }
    });
    app.post('/api/auth/login', async (request, response, next) => {
      try {
        const result = await auth.login(request.body);
        response.status(result.status).json(result.body);
      } catch (error) {
        next(error);
      }
    });
    app.get('/api/auth/me', auth.authenticate, (request, response) => {
      response.json({ user: { id: request.user.sub, role: request.user.role } });
    });
    app.get('/api/admin/check', auth.authenticate, auth.requireRole('admin'), (_request, response) => {
      response.json({ status: 'ok' });
    });
  }

  if (db) {
    const matches = createMatchStore(db);
    app.get('/api/matches', async (_request, response, next) => {
      try {
        response.json({ matches: await matches.listMatches() });
      } catch (error) {
        next(error);
      }
    });
    app.get('/api/matches/:id/balls', async (request, response, next) => {
      const since = request.query.since === undefined ? 0 : Number(request.query.since);
      if (!Number.isSafeInteger(since) || since < 0) {
        return response.status(400).json({ error: 'since must be a non-negative integer' });
      }
      try {
        const exists = await db.query('SELECT 1 FROM matches WHERE id = $1', [request.params.id]);
        if (!exists.rowCount) return response.status(404).json({ error: 'Match not found' });
        return response.json({ balls: await matches.getBalls(request.params.id, since) });
      } catch (error) {
        return next(error);
      }
    });
  }

  return app;
}
