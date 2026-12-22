import express from 'express';
import { createAuthService } from './auth.js';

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

  return app;
}
