import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { createError } from '../middleware/errorHandler.js';
import * as metaService from '../services/metaService.js';
import { env } from '../config/env.js';

const router = Router();

// POST /api/meta/oauth/start
router.post('/oauth/start', authenticate, async (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const userId = req.userId || req.user.userId;
  const result = metaService.startOAuth(tenantId, userId);
  res.json(result);
});

// GET /api/meta/oauth/callback — no auth required for OAuth redirect
router.get('/oauth/callback', async (req, res) => {
  const { code, state, error } = req.query;
  const frontendUrl = env.FRONTEND_URL || 'http://localhost:3000';

  if (error) {
    return res.redirect(`${frontendUrl}/config?error=${encodeURIComponent(error)}`);
  }
  if (!code || !state) {
    throw createError(400, 'code et state requis');
  }

  const { flowId, pages } = await metaService.handleCallback(code, state);
  res.redirect(`${frontendUrl}/config/meta-callback?flowId=${flowId}&pages=${encodeURIComponent(JSON.stringify(pages))}`);
});

// POST /api/meta/oauth/:flowId/select
router.post('/oauth/:flowId/select', authenticate, async (req, res) => {
  const { pageId } = req.body || {};
  if (!pageId) throw createError(400, 'pageId requis');

  const tenantId = req.tenantId || req.user.tenantId;
  const userId = req.userId || req.user.userId;
  const result = metaService.selectPage(tenantId, userId, req.params.flowId, pageId);
  res.json(result);
});

// GET /api/meta/pages
router.get('/pages', authenticate, (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  res.json(metaService.listPages(tenantId));
});

// DELETE /api/meta/pages/:pageId
router.delete('/pages/:pageId', authenticate, (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  metaService.disconnectPage(tenantId, req.params.pageId);
  res.json({ success: true });
});

// POST /api/meta/pages/:pageId/posts
router.post('/pages/:pageId/posts', authenticate, async (req, res) => {
  const { message } = req.body || {};
  if (!message) throw createError(400, 'message requis');

  const tenantId = req.tenantId || req.user.tenantId;
  const result = await metaService.publishPost(tenantId, req.params.pageId, message);
  res.json(result);
});

// POST /api/meta/events/:eventId/reply
router.post('/events/:eventId/reply', authenticate, async (req, res) => {
  const { message } = req.body || {};
  if (!message) throw createError(400, 'message requis');

  const tenantId = req.tenantId || req.user.tenantId;
  const result = await metaService.replyToEvent(tenantId, req.params.eventId, message);
  res.json(result);
});

export default router;
