import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { config } from './config.js';
import { HttpError } from './lib/http.js';
import { authenticate } from './middleware/auth.js';
import { apiLimiter } from './middleware/limits.js';
import authRoutes from './routes/auth.js';
import catalogRoutes, { publicRouter } from './routes/catalog.js';
import orderRoutes from './routes/orders.js';
import stockRoutes from './routes/stock.js';
import customerRoutes from './routes/customers.js';
import financeRoutes from './routes/finance.js';
import booksRoutes from './routes/books.js';
import userRoutes from './routes/users.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', 1);

  // Header keamanan: CSP ketat, HSTS, anti-clickjacking, nosniff, referrer policy.
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: config.isProd ? [] : null,
      },
    },
    strictTransportSecurity: config.isProd ? { maxAge: 31536000, includeSubDomains: true } : false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    crossOriginResourcePolicy: { policy: 'same-origin' },
  }));
  app.use((_req, res, next) => {
    res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // CORS allowlist ketat (hanya bila frontend dihosting di origin berbeda).
  app.use('/api', (req, res, next) => {
    const origin = req.get('origin');
    if (origin && config.corsOrigins.includes(origin)) {
      res.set({
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Credentials': 'true',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Requested-With',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE',
        Vary: 'Origin',
      });
      if (req.method === 'OPTIONS') return res.sendStatus(204);
    }
    next();
  });

  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use('/api', apiLimiter);
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api/public', publicRouter);
  app.use('/api', authenticate, catalogRoutes, orderRoutes, stockRoutes, customerRoutes, financeRoutes, booksRoutes, userRoutes);
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Endpoint tidak ditemukan.')));

  // Frontend hasil build (produksi): satu origin untuk web + API.
  const dist = resolve(import.meta.dirname, '../../frontend/dist');
  if (existsSync(dist)) {
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(resolve(dist, 'index.html')));
  }

  // Penanganan error terpusat: pesan aman untuk klien, detail hanya di log server.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    if (err?.code === 'LIMIT_FILE_SIZE') err = new HttpError(413, 'Ukuran file maksimal 5 MB.');
    else if (err?.name === 'MulterError') err = new HttpError(400, 'Unggahan tidak valid.');
    else if (err?.type === 'entity.parse.failed') err = new HttpError(400, 'Format JSON tidak valid.');
    else if (err?.type === 'entity.too.large') err = new HttpError(413, 'Data terlalu besar.');
    const status = err instanceof HttpError ? err.status : 500;
    if (status >= 500) console.error(`[error] ${req.method} ${req.originalUrl}`, err);
    res.status(status).json({
      error: status >= 500 ? 'Terjadi kesalahan pada server.' : err.message,
      ...(err.details && status < 500 ? { details: err.details } : {}),
    });
  });
  return app;
}
