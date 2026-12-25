import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import { config, rootDir } from './config.js';
import { authRouter } from './routes/auth.js';
import { createMatchesRouter } from './routes/matches.js';
import { createPredictionsRouter } from './routes/predictions.js';
import { createChatRouter } from './routes/chat.js';
import { createAskRouter } from './routes/ask.js';
import { createAdminRouter } from './routes/admin.js';

export function createApp({ db, simulator, moderation, askService }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'", 'ws:', 'wss:'],
        workerSrc: ["'self'", 'blob:'],
        manifestSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: config.isProd ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
  }));
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  app.get('/api/config', (req, res) => res.json({
    demoLogin: config.demoLogin
      ? { email: config.demoLogin.email, password: config.demoLogin.password }
      : null,
  }));

  app.use('/api/auth', authRouter);
  app.use('/api', createMatchesRouter({ db, simulator }));
  app.use('/api', createPredictionsRouter({ db, simulator }));
  app.use('/api', createChatRouter({ db, moderation }));
  app.use('/api', createAskRouter({ askService }));
  app.use('/api', createAdminRouter({ simulator }));

  app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));

  const dist = path.join(rootDir, 'client', 'dist');
  const indexFile = path.join(dist, 'index.html');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist, {
      index: false,
      setHeaders(res, filePath) {
        if (/(?:sw|workbox-[^/]+)\.js$/.test(filePath)) res.setHeader('Cache-Control', 'no-cache');
      },
    }));
  }

  // Non-API GETs fall back to the SPA shell (Express 5 middleware, not a '*' route).
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
    if (path.extname(req.path)) return next();
    if (fs.existsSync(indexFile)) return res.sendFile(indexFile);
    return res.status(503).json({ error: 'Client build not found. Run npm run build first.' });
  });

  app.use((req, res) => res.status(404).json({ error: 'Not found.' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid JSON body.' });
    }
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request body is too large.' });
    }
    console.error('[http] unhandled error:', err);
    if (res.headersSent) return next(err);
    return res.status(500).json({ error: 'Something went wrong on our side.' });
  });

  return app;
}
