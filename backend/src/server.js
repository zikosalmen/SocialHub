import 'express-async-errors';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './config/env.js';
import { db } from './db/database.js';
import { globalLimiter } from './middleware/rateLimiter.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestLogger } from './middleware/requestLogger.js';

// Routes
import authRoutes from './routes/auth.js';
import catalogueRoutes from './routes/catalogue.js';
import inboxRoutes from './routes/inbox.js';
import contentRoutes from './routes/content.js';
import pagesRoutes from './routes/pages.js';
import profileRoutes from './routes/profile.js';
import keysRoutes from './routes/keys.js';
import onboardingRoutes from './routes/onboarding.js';
import metaRoutes from './routes/meta.js';
import webhookRoutes from './routes/webhooks.js';
import commentsRoutes from './routes/comments.js';
import autopostsRoutes from './routes/autoposts.js';
import syncRoutes from './routes/sync.js';

const app = express();

// ── Security headers (Helmet) ──────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: false, // Configured separately for the frontend proxy
}));

// ── CORS ───────────────────────────────────────────────────────────────────
app.use(cors({
  origin: env.FRONTEND_URL,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Hub-Signature-256'],
}));

// ── Body parsers ───────────────────────────────────────────────────────────
// Webhooks need raw body for HMAC-SHA256 verification
app.use('/api/meta/webhooks', express.raw({ type: 'application/json', limit: '1mb' }));
// Everything else
app.use(express.json({ limit: '10mb' }));
app.use(express.text({ type: 'application/xml', limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ── Rate limiting (global) ─────────────────────────────────────────────────
app.use(globalLimiter);

// ── Request logging ────────────────────────────────────────────────────────
app.use(requestLogger);

// ── Health check ───────────────────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', version: '1.0.0', node: process.version, env: env.NODE_ENV });
});

// ── API Routes ─────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/catalogue', catalogueRoutes);
app.use('/api/catalogues', catalogueRoutes);
app.use('/api/inbox', inboxRoutes);
app.use('/api/content', contentRoutes);
app.use('/api/pages', pagesRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/config/keys', keysRoutes);
app.use('/api/onboarding', onboardingRoutes);
app.use('/api/meta', metaRoutes);
app.use('/api/meta/webhooks', webhookRoutes);
app.use('/api/comments', commentsRoutes);
app.use('/api/autoposts', autopostsRoutes);
app.use('/api/sync', syncRoutes);

// ── 404 handler ────────────────────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: 'Not Found', path: _req.path });
});

// ── Global error handler ───────────────────────────────────────────────────
app.use(errorHandler);

// ── Start server ───────────────────────────────────────────────────────────
const PORT = env.PORT || 8080;
app.listen(PORT, '127.0.0.1', () => {
  console.log(`\n🚀 SocialHub API  listening on http://localhost:${PORT}`);
  console.log(`   Environment  : ${env.NODE_ENV}`);
  console.log(`   Database     : ${env.DATABASE_PATH}`);
  console.log(`   Frontend URL : ${env.FRONTEND_URL}\n`);
});

export default app;
