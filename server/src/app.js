import express from 'express';
import { fileURLToPath } from 'node:url';
import { createAuthService } from './auth.js';
import { createMatchStore } from './matchStore.js';
import { createPredictionStore } from './predictions.js';
import { createChatService } from './chat.js';
import { createAskService } from './ask.js';
import { createInningsSummaryService } from './inningsSummary.js';

export function createApp({ db, jwtSecret, ai, clientOrigins = [], broadcast = () => {}, simulateMatch = async () => null,
  serveClient = process.env.NODE_ENV === 'production',
  clientDir = fileURLToPath(new URL('../../dist/', import.meta.url)) } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use((request, response, next) => {
    const origin = request.get('origin');
    if (origin && clientOrigins.includes(origin)) {
      response.set('Access-Control-Allow-Origin', origin);
      response.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      response.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      response.vary('Origin');
    }
    if (request.method === 'OPTIONS') return response.sendStatus(origin && clientOrigins.includes(origin) ? 204 : 403);
    return next();
  });
  app.use(express.json({ limit: '32kb' }));
  app.use('/api', (_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });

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
    app.post('/api/matches/:id/simulate', auth.authenticate, auth.requireRole('admin'), async (request, response, next) => {
      try {
        const ball = await simulateMatch(request.params.id);
        return response.status(201).json({ ball });
      } catch (error) {
        return next(error);
      }
    });
  }

  if (db) {
    const matches = createMatchStore(db);
    const predictions = createPredictionStore(db);
    const summaries = createInningsSummaryService(matches, ai ?? {});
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
    app.post('/api/matches/:id/predictions', (request, response, next) => {
      if (!jwtSecret) return response.status(503).json({ error: 'Authentication is not configured' });
      const auth = createAuthService({ db, jwtSecret });
      return auth.authenticate(request, response, async () => {
        try {
          const { innings, over, bucket } = request.body ?? {};
          const result = await predictions.submit({
            matchId: request.params.id,
            userId: request.user.sub,
            innings,
            over,
            bucket,
          });
          if (result.status === 201) broadcast(request.params.id, { type: 'leaderboard' });
          return response.status(result.status).json(result.body);
        } catch (error) {
          return next(error);
        }
      });
    });
    app.get('/api/matches/:id/leaderboard', async (request, response, next) => {
      try {
        response.json({ leaderboard: await predictions.leaderboard(request.params.id) });
      } catch (error) {
        next(error);
      }
    });
    app.get('/api/matches/:id/summaries', async (request, response, next) => {
      try {
        const exists = await db.query('SELECT 1 FROM matches WHERE id = $1', [request.params.id]);
        if (!exists.rowCount) return response.status(404).json({ error: 'Match not found' });
        return response.json({ summaries: await summaries.list(request.params.id) });
      } catch (error) {
        return next(error);
      }
    });
    if (ai && jwtSecret) {
      const auth = createAuthService({ db, jwtSecret });
      const chat = createChatService({ db, ai, broadcast });
      const ask = createAskService({ matchStore: matches, ai });
      app.post('/api/matches/:id/chat', auth.authenticate, async (request, response, next) => {
        try {
          const result = await chat.send({
            matchId: request.params.id,
            userId: request.user.sub,
            text: request.body?.text,
          });
          return response.status(result.status).json(result.body);
        } catch (error) {
          return next(error);
        }
      });
      app.get('/api/matches/:id/chat', async (request, response, next) => {
        try {
          const exists = await db.query('SELECT 1 FROM matches WHERE id = $1', [request.params.id]);
          if (!exists.rowCount) return response.status(404).json({ error: 'Match not found' });
          return response.json({ messages: await chat.history(request.params.id) });
        } catch (error) {
          return next(error);
        }
      });
      app.post('/api/matches/:id/ask', async (request, response, next) => {
        try {
          const result = await ask.ask(request.params.id, request.body?.question);
          return response.status(result.status).json(result.body);
        } catch (error) {
          return next(error);
        }
      });
    }
  }

  if (serveClient) {
    app.use(express.static(clientDir, { index: false }));
    app.get(/^(?!\/api(?:\/|$)).*/, (_request, response, next) => {
      response.sendFile('index.html', { root: clientDir }, (error) => {
        if (error) next(error);
      });
    });
  }

  return app;
}
