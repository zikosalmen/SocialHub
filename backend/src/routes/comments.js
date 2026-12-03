import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { db } from '../db/database.js';
import { authenticate } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimiter.js';
import { createError } from '../middleware/errorHandler.js';
import { draftReply } from '../services/aiService.js';
import { encryptToken } from '../utils/crypto.js';

const router = Router();
router.use(authenticate);

// GET /api/comments/pages
router.get('/pages', (req, res) => {
  const tenantId = req.tenantId;
  const pages = db.prepare('SELECT id, external_page_id, page_name, comments_auto_reply_enabled, comments_prompt, last_synced_at FROM meta_pages WHERE tenant_id = ? AND enabled = 1 ORDER BY connected_at DESC').all(tenantId);

  if (pages.length === 0) {
    return res.json([]);
  }

  const result = pages.map(p => {
    const unread = db.prepare('SELECT COUNT(*) as c FROM post_comments WHERE tenant_id = ? AND external_page_id = ? AND is_read = 0 AND reply_text IS NULL').get(tenantId, p.external_page_id)?.c || 0;
    const total = db.prepare('SELECT COUNT(*) as c FROM post_comments WHERE tenant_id = ? AND external_page_id = ?').get(tenantId, p.external_page_id)?.c || 0;
    const isArabicPage = /[\u0600-\u06FF]/.test(p.page_name || '');
    const defaultPrompt = isArabicPage
      ? 'أنت مدير صفحة محترف ولطيف. ردّ على تعليقات فيسبوك بجملة أو جملتين موجزتين ومفيدتين باللغة العربية مع توجيه المتابع للفرصة المناسبة.'
      : 'Tu es un community manager chaleureux et engageant. Réponds aux commentaires Facebook en 1 à 2 phrases polies et conviviales.';
    const prompt = p.comments_prompt || defaultPrompt;
    return {
      id: p.id,
      externalPageId: p.external_page_id,
      pageName: p.page_name,
      autoReplyEnabled: p.comments_auto_reply_enabled !== 0,
      unreadCount: unread,
      commentCount: total,
      commentsPrompt: prompt,
      lastSyncedAt: p.last_synced_at,
    };
  });
  res.json(result);
});

// PUT /api/comments/pages/:pageId/auto-reply
router.put('/pages/:pageId/auto-reply', (req, res) => {
  const tenantId = req.tenantId;
  const { enabled } = req.body;
  db.prepare('UPDATE meta_pages SET comments_auto_reply_enabled = ? WHERE tenant_id = ? AND (external_page_id = ? OR id = ?)').run(enabled ? 1 : 0, tenantId, req.params.pageId, req.params.pageId);
  res.json({ ok: true, autoReplyEnabled: !!enabled });
});

// PUT /api/comments/pages/:pageId/prompt — Update comments prompt for page
router.put('/pages/:pageId/prompt', (req, res) => {
  const tenantId = req.tenantId;
  const { pageId } = req.params;
  const { prompt } = req.body || {};
  db.prepare('UPDATE meta_pages SET comments_prompt = ? WHERE tenant_id = ? AND (external_page_id = ? OR id = ?)').run(prompt || '', tenantId, pageId, pageId);
  res.json({ ok: true, commentsPrompt: prompt });
});

// POST /api/comments/pages/:pageId/test-prompt — Test comments prompt live
router.post('/pages/:pageId/test-prompt', aiLimiter, async (req, res) => {
  const tenantId = req.tenantId || req.user?.tenantId;
  const { pageId } = req.params;
  const { testComment, prompt, apiKey, provider: reqProvider, model: reqModel } = req.body || {};
  const query = testComment?.trim() || 'Bonjour, pouvez-vous me donner plus de détails sur cette publication ?';
  const startTime = Date.now();

  try {
    const result = await draftReply(tenantId, query, 'fr', prompt, {
      pageId,
      isComment: true,
      throwOnError: true,
      apiKey: apiKey?.trim() || undefined,
      provider: reqProvider || undefined,
      model: reqModel || undefined,
    });

    if (apiKey?.trim()) {
      const p = reqProvider || result.provider || 'groq';
      const m = reqModel || result.model;
      const encrypted = encryptToken(apiKey.trim());
      const col = p === 'groq' ? 'groq_api_key' : 'gemini_api_key';
      try {
        db.prepare(`UPDATE tenants SET ai_provider = ?, ${col} = ?, ai_api_key = ?, ai_model = ? WHERE id = ?`)
          .run(p, encrypted, encrypted, m, tenantId);
      } catch {}
    }

    res.json({
      success: true,
      reply: result.draft,
      confidence: result.confidence || 0.95,
      provider: result.provider || 'groq',
      model: result.model || 'llama-3.3-70b-versatile',
      latencyMs: Date.now() - startTime,
      groundedProducts: result.groundedOn || [],
    });
  } catch (err) {
    const errorMsg = err.detail || err.message;
    res.json({
      success: false,
      error: errorMsg,
      message: errorMsg,
      provider: err.provider || reqProvider,
      model: err.model || reqModel,
      latencyMs: Date.now() - startTime,
    });
  }
});

// GET /api/comments/pages/:pageId/comments
router.get('/pages/:pageId/comments', (req, res) => {
  const tenantId = req.tenantId;
  const comments = db.prepare('SELECT * FROM post_comments WHERE tenant_id = ? AND external_page_id = ? ORDER BY created_at DESC').all(tenantId, req.params.pageId);
  res.json(comments);
});

// POST /api/comments/:commentId/reply
router.post('/:commentId/reply', async (req, res) => {
  const tenantId = req.tenantId;
  const { text } = req.body;
  if (!text?.trim()) throw createError(400, 'Réponse vide');
  const comment = db.prepare('SELECT * FROM post_comments WHERE id = ? AND tenant_id = ?').get(req.params.commentId, tenantId);
  if (!comment) throw createError(404, 'Commentaire introuvable');

  const trimmed = text.trim();
  const isSimulated = /^(sim-|cmt-)/i.test(comment.id);
  let sentToFacebook = false;

  if (!isSimulated && comment.external_page_id) {
    try {
      const { replyToFacebookComment } = await import('../services/facebookSyncService.js');
      await replyToFacebookComment(tenantId, comment.external_page_id, comment.id, trimmed);
      sentToFacebook = true;
    } catch (err) {
      const fbMsg = err.response?.data?.error?.message || err.message;
      return res.status(502).json({ ok: false, error: `Échec d'envoi sur Facebook : ${fbMsg}` });
    }
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE post_comments SET reply_text = ?, reply_sent_at = ?, is_read = 1, updated_at = ? WHERE id = ? AND tenant_id = ?')
    .run(trimmed, now, now, req.params.commentId, tenantId);
  const updated = db.prepare('SELECT * FROM post_comments WHERE id = ? AND tenant_id = ?').get(req.params.commentId, tenantId);

  res.json({ ok: true, sentToFacebook, comment: updated });
});

// POST /api/comments/:commentId/reply-ai — Directly answer a single comment with the real AI model
router.post('/:commentId/reply-ai', aiLimiter, async (req, res) => {
  const tenantId = req.tenantId || req.user?.tenantId;
  const comment = db.prepare('SELECT * FROM post_comments WHERE id = ? AND tenant_id = ?').get(req.params.commentId, tenantId);
  if (!comment) throw createError(404, 'Commentaire introuvable');

  const page = db.prepare('SELECT comments_prompt FROM meta_pages WHERE tenant_id = ? AND (external_page_id = ? OR id = ?)').get(tenantId, comment.external_page_id, comment.external_page_id);
  const customPrompt = page?.comments_prompt?.trim() || null;

  try {
    const result = await draftReply(tenantId, comment.comment_text, 'fr', customPrompt, {
      pageId: comment.external_page_id,
      isComment: true,
      postPreview: comment.post_preview || '',
      throwOnError: true,
    });
    const replyText = result.reply || result.draft || '';
    if (!replyText) {
      return res.status(500).json({ ok: false, error: 'Réponse vide du modèle' });
    }
    const now = new Date().toISOString();
    const isSimulated = /^(sim-|cmt-)/i.test(comment.id);
    let sentToFacebook = false;

    if (!isSimulated && comment.external_page_id) {
      try {
        const { replyToFacebookComment } = await import('../services/facebookSyncService.js');
        await replyToFacebookComment(tenantId, comment.external_page_id, comment.id, replyText);
        sentToFacebook = true;
      } catch (err) {
        const fbMsg = err.response?.data?.error?.message || err.message;
        db.prepare(`
          UPDATE post_comments
          SET ai_draft_text = ?, ai_confidence = ?, updated_at = ?
          WHERE id = ? AND tenant_id = ?
        `).run(replyText, result.confidence || 0.95, now, comment.id, tenantId);
        return res.status(502).json({ ok: false, error: `Brouillon prêt mais échec d'envoi sur Facebook : ${fbMsg}` });
      }
    }

    db.prepare(`
      UPDATE post_comments 
      SET reply_text = ?, reply_sent_at = ?, ai_draft_text = ?, ai_confidence = ?, is_read = 1, updated_at = ?
      WHERE id = ? AND tenant_id = ?
    `).run(replyText, now, replyText, result.confidence || 0.95, now, comment.id, tenantId);

    const updated = db.prepare('SELECT * FROM post_comments WHERE id = ? AND tenant_id = ?').get(comment.id, tenantId);
    res.json({ ok: true, sentToFacebook, comment: updated, reply: replyText, provider: result.provider, model: result.model });
  } catch (err) {
    const errorMsg = err.detail || err.message || 'Erreur lors de la génération de la réponse IA';
    res.status(500).json({ ok: false, error: errorMsg });
  }
});

// POST /api/comments/pages/:pageId/reply-all — Batch reply to all unanswered comments using AI
router.post('/pages/:pageId/reply-all', aiLimiter, async (req, res) => {
  const tenantId = req.tenantId || req.user?.tenantId;
  const { pageId } = req.params;

  const page = db.prepare('SELECT comments_prompt FROM meta_pages WHERE tenant_id = ? AND (external_page_id = ? OR id = ?)').get(tenantId, pageId, pageId);
  const customPrompt = page?.comments_prompt?.trim() || null;

  const unreplied = db.prepare(`
    SELECT * FROM post_comments 
    WHERE tenant_id = ? AND external_page_id = ? AND (reply_text IS NULL OR reply_text = '')
    ORDER BY created_at ASC
  `).all(tenantId, pageId);

  if (unreplied.length === 0) {
    const all = db.prepare('SELECT * FROM post_comments WHERE tenant_id = ? AND external_page_id = ? ORDER BY created_at DESC').all(tenantId, pageId);
    return res.json({ ok: true, repliedCount: 0, comments: all });
  }

  let count = 0;
  for (const c of unreplied) {
    try {
      const result = await draftReply(tenantId, c.comment_text, 'fr', customPrompt, {
        pageId,
        isComment: true,
        postPreview: c.post_preview || '',
        throwOnError: false,
      });
      const replyText = result.reply || result.draft;
      if (replyText) {
        const now = new Date().toISOString();
        const isSimulated = /^(sim-|cmt-)/i.test(c.id);
        let fbOk = isSimulated;

        if (!isSimulated) {
          try {
            const { replyToFacebookComment } = await import('../services/facebookSyncService.js');
            await replyToFacebookComment(tenantId, c.external_page_id, c.id, replyText);
            fbOk = true;
          } catch (err) {
            console.warn(`[comments] Live FB reply-all pour ${c.id}:`, err.response?.data?.error?.message || err.message);
            db.prepare('UPDATE post_comments SET ai_draft_text = ?, ai_confidence = ?, updated_at = ? WHERE id = ? AND tenant_id = ?')
              .run(replyText, result.confidence || 0.95, now, c.id, tenantId);
          }
        }

        if (fbOk) {
          db.prepare(`
            UPDATE post_comments 
            SET reply_text = ?, reply_sent_at = ?, ai_draft_text = ?, ai_confidence = ?, is_read = 1, updated_at = ?
            WHERE id = ? AND tenant_id = ?
          `).run(replyText, now, replyText, result.confidence || 0.95, now, c.id, tenantId);
          count++;
        }
      }
    } catch (err) {
      console.error(`Erreur réponse auto commentaire ${c.id}:`, err.message);
    }
  }

  const allComments = db.prepare('SELECT * FROM post_comments WHERE tenant_id = ? AND external_page_id = ? ORDER BY created_at DESC').all(tenantId, pageId);
  res.json({ ok: true, repliedCount: count, comments: allComments });
});

// POST /api/comments/:commentId/draft-ai
router.post('/:commentId/draft-ai', aiLimiter, async (req, res) => {
  const tenantId = req.tenantId;
  const comment = db.prepare('SELECT * FROM post_comments WHERE id = ? AND tenant_id = ?').get(req.params.commentId, tenantId);
  if (!comment) throw createError(404, 'Commentaire introuvable');

  const page = db.prepare('SELECT comments_prompt FROM meta_pages WHERE tenant_id = ? AND (external_page_id = ? OR id = ?)').get(tenantId, comment.external_page_id, comment.external_page_id);
  const prompt = page?.comments_prompt?.trim() || null;

  const start = Date.now();
  const result = await draftReply(tenantId, comment.comment_text, 'fr', prompt, {
    pageId: comment.external_page_id,
    isComment: true,
    postPreview: comment.post_preview || '',
  });
  const draft = result.reply || result.draft || '';
  const confidence = result.confidence || 0.9;
  const now = new Date().toISOString();
  db.prepare('UPDATE post_comments SET ai_draft_text = ?, ai_confidence = ?, updated_at = ? WHERE id = ?').run(draft, confidence, now, comment.id);
  res.json({ draft, confidence, latencyMs: Date.now() - start });
});

// POST /api/comments/pages/:pageId/simulate
router.post('/pages/:pageId/simulate', async (req, res) => {
  const tenantId = req.tenantId;
  const { commenterName, text, postPreview } = req.body;
  const page = db.prepare('SELECT comments_auto_reply_enabled, comments_prompt FROM meta_pages WHERE tenant_id = ? AND (external_page_id = ? OR id = ?)').get(tenantId, req.params.pageId, req.params.pageId);
  const autoReply = page ? page.comments_auto_reply_enabled !== 0 : true;
  const commentId = `sim-${uuid()}`;
  const now = new Date().toISOString();
  db.prepare(`INSERT INTO post_comments (id,tenant_id,external_page_id,external_post_id,post_preview,commenter_id,commenter_name,comment_text,is_read,auto_reply_enabled,created_at,updated_at) VALUES (?,?,?,'post-demo-001',?,?,?,?,0,1,?,?)`).run(commentId, tenantId, req.params.pageId, postPreview || 'Publication récente', `sim-${Date.now()}`, commenterName || 'Visiteur', text || 'Super !', now, now);
  let aiReply = null;
  if (autoReply && text) {
    try {
      const prompt = page?.comments_prompt?.trim() || null;
      const r = await draftReply(tenantId, text, 'fr', prompt, {
        pageId: req.params.pageId,
        isComment: true,
        postPreview: postPreview || '',
      });
      aiReply = r.reply || r.draft || '';
      if (aiReply) {
        db.prepare('UPDATE post_comments SET reply_text = ?, reply_sent_at = ?, ai_draft_text = ?, ai_confidence = ?, is_read = 1, updated_at = ? WHERE id = ?').run(aiReply, now, aiReply, r.confidence || 0.95, now, commentId);
      }
    } catch {}
  }
  const comment = db.prepare('SELECT * FROM post_comments WHERE id = ?').get(commentId);
  res.json({ comment, aiReply });
});

export default router;
