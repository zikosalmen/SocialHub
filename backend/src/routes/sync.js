/**
 * sync.js — Routes de synchronisation avec le vrai Facebook Graph API
 * POST /api/sync/messages  → importer les vrais messages Messenger
 * POST /api/sync/comments  → importer les vrais commentaires
 * POST /api/sync/all       → tout synchroniser en une fois
 * GET  /api/sync/status    → état de la dernière synchronisation
 * POST /api/sync/connect-token → connecter une page avec un Page Access Token
 */

import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { db } from '../db/database.js';
import { authenticate } from '../middleware/auth.js';
import { createError } from '../middleware/errorHandler.js';
import { encryptToken, decryptToken } from '../utils/crypto.js';
import {
  syncFacebookMessages,
  syncFacebookComments,
  verifyFacebookToken,
  fetchFacebookPageInfo,
} from '../services/facebookSyncService.js';

const router = Router();
router.use(authenticate);

/** GET /api/sync/status — État de la synchronisation des pages connectées */
router.get('/status', (req, res) => {
  const tenantId = req.tenantId;
  const pages = db.prepare(`
    SELECT id, external_page_id, page_name, last_synced_at, encrypted_page_token, access_token
    FROM meta_pages WHERE tenant_id = ? AND enabled = 1
  `).all(tenantId);

  const result = pages.map(p => {
    let hasValidToken = false;
    try {
      const dec = decryptToken(p.encrypted_page_token);
      hasValidToken = !!(dec && !dec.includes('mock') && dec.length > 20);
    } catch {}
    if (!hasValidToken && p.access_token && !p.access_token.includes('mock') && p.access_token.length > 20) {
      hasValidToken = true;
    }

    const convCount = db.prepare('SELECT COUNT(*) as c FROM customer_conversations WHERE tenant_id = ? AND external_page_id = ?').get(tenantId, p.external_page_id)?.c || 0;
    const commentCount = db.prepare('SELECT COUNT(*) as c FROM post_comments WHERE tenant_id = ? AND external_page_id = ?').get(tenantId, p.external_page_id)?.c || 0;

    return {
      pageId: p.external_page_id,
      pageName: p.page_name,
      hasValidToken,
      lastSyncedAt: p.last_synced_at,
      conversationCount: convCount,
      commentCount: commentCount,
    };
  });

  res.json({ pages: result, connectedCount: pages.length });
});

/** POST /api/sync/connect-token — Connecter une page avec un token Facebook */
router.post('/connect-token', async (req, res) => {
  const tenantId = req.tenantId;
  const { pageAccessToken, pageId } = req.body || {};

  if (!pageAccessToken?.trim()) throw createError(400, 'Token de page Facebook requis');

  // 1. Verify token
  const verification = await verifyFacebookToken(pageAccessToken.trim());
  if (!verification.valid) {
    return res.json({
      success: false,
      error: `Token Facebook invalide : ${verification.error}`,
    });
  }

  // 2. Get page info
  const finalPageId = pageId?.trim() || verification.id;
  let pageInfo = { id: finalPageId, name: 'Ma Page Facebook', category: '', followers: 0, avatar: null };
  try {
    pageInfo = await fetchFacebookPageInfo(finalPageId, pageAccessToken.trim());
  } catch (e) {
    console.warn('[sync] Could not fetch page info:', e.message);
  }

  // 3. Save to DB
  const encToken = encryptToken(pageAccessToken.trim());
  const now = new Date().toISOString();
  const userId = req.userId || req.user?.userId;

  const existing = db.prepare('SELECT id FROM meta_pages WHERE tenant_id = ? AND external_page_id = ?').get(tenantId, pageInfo.id);

  if (existing) {
    db.prepare(`
      UPDATE meta_pages SET
        page_name = ?, category = ?, encrypted_page_token = ?,
        followers_count = ?, avatar_url = ?, enabled = 1, connected_at = ?
      WHERE id = ?
    `).run(pageInfo.name, pageInfo.category || '', encToken, pageInfo.followers, pageInfo.avatar, now, existing.id);
  } else {
    db.prepare(`
      INSERT INTO meta_pages (id, tenant_id, external_page_id, page_name, category, encrypted_page_token, connected_by, connected_at, enabled, auto_reply_enabled, followers_count, avatar_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)
    `).run(uuid(), tenantId, pageInfo.id, pageInfo.name, pageInfo.category || '', encToken, userId, now, pageInfo.followers, pageInfo.avatar);
  }

  res.json({
    success: true,
    page: {
      pageId: pageInfo.id,
      pageName: pageInfo.name,
      category: pageInfo.category,
      followers: pageInfo.followers,
    },
    message: `Page "${pageInfo.name}" connectée avec succès.`,
  });
});

/** POST /api/sync/messages — Synchroniser les messages Messenger de la page */
router.post('/messages', async (req, res) => {
  const tenantId = req.tenantId;
  const { pageId } = req.body || {};

  const pages = pageId
    ? [db.prepare('SELECT external_page_id FROM meta_pages WHERE tenant_id = ? AND (external_page_id = ? OR id = ?) AND enabled = 1').get(tenantId, pageId, pageId)]
    : db.prepare('SELECT external_page_id FROM meta_pages WHERE tenant_id = ? AND enabled = 1').all(tenantId);

  if (!pages.length || !pages[0]) throw createError(404, 'Aucune page connectée');

  const allResults = [];
  for (const page of pages) {
    if (!page) continue;
    try {
      const result = await syncFacebookMessages(tenantId, page.external_page_id);
      allResults.push({ pageId: page.external_page_id, ...result });
    } catch (err) {
      allResults.push({ pageId: page.external_page_id, error: err.message });
    }
  }

  const totalConvs = allResults.reduce((s, r) => s + (r.conversations || 0), 0);
  const totalMsgs = allResults.reduce((s, r) => s + (r.messages || 0), 0);

  res.json({
    ok: true,
    syncedConversations: totalConvs,
    syncedMessages: totalMsgs,
    details: allResults,
  });
});

/** POST /api/sync/comments — Synchroniser les commentaires Facebook */
router.post('/comments', async (req, res) => {
  const tenantId = req.tenantId;
  const { pageId } = req.body || {};

  const pages = pageId
    ? [db.prepare('SELECT external_page_id FROM meta_pages WHERE tenant_id = ? AND (external_page_id = ? OR id = ?) AND enabled = 1').get(tenantId, pageId, pageId)]
    : db.prepare('SELECT external_page_id FROM meta_pages WHERE tenant_id = ? AND enabled = 1').all(tenantId);

  if (!pages.length || !pages[0]) throw createError(404, 'Aucune page connectée');

  const allResults = [];
  for (const page of pages) {
    if (!page) continue;
    try {
      const result = await syncFacebookComments(tenantId, page.external_page_id);
      allResults.push({ pageId: page.external_page_id, ...result });
    } catch (err) {
      allResults.push({ pageId: page.external_page_id, error: err.message });
    }
  }

  const totalComments = allResults.reduce((s, r) => s + (r.comments || 0), 0);

  res.json({
    ok: true,
    syncedComments: totalComments,
    details: allResults,
  });
});

/** POST /api/sync/all — Synchroniser messages ET commentaires en une seule requête */
router.post('/all', async (req, res) => {
  const tenantId = req.tenantId;
  const { pageId } = req.body || {};

  const pages = pageId
    ? [db.prepare('SELECT external_page_id FROM meta_pages WHERE tenant_id = ? AND (external_page_id = ? OR id = ?) AND enabled = 1').get(tenantId, pageId, pageId)]
    : db.prepare('SELECT external_page_id FROM meta_pages WHERE tenant_id = ? AND enabled = 1').all(tenantId);

  if (!pages.length || !pages[0]) throw createError(404, 'Aucune page connectée. Ajoutez d\'abord votre token Facebook dans Connexions.');

  const results = { messages: { conversations: 0, messages: 0 }, comments: { comments: 0, posts: 0 }, errors: [] };

  for (const page of pages) {
    if (!page) continue;
    try {
      const msgResult = await syncFacebookMessages(tenantId, page.external_page_id);
      results.messages.conversations += msgResult.conversations || 0;
      results.messages.messages += msgResult.messages || 0;
      if (msgResult.errors?.length) results.errors.push(...msgResult.errors);
    } catch (e) {
      results.errors.push(`Messages (${page.external_page_id}): ${e.message}`);
    }

    try {
      const cmtResult = await syncFacebookComments(tenantId, page.external_page_id);
      results.comments.comments += cmtResult.comments || 0;
      results.comments.posts += cmtResult.posts || 0;
      if (cmtResult.errors?.length) results.errors.push(...cmtResult.errors);
    } catch (e) {
      results.errors.push(`Commentaires (${page.external_page_id}): ${e.message}`);
    }
  }

  res.json({
    ok: true,
    syncedAt: new Date().toISOString(),
    messages: results.messages,
    comments: results.comments,
    errors: results.errors,
  });
});

export default router;
