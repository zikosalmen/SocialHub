import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { db } from '../db/database.js';
import { authenticate } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimiter.js';
import { createError } from '../middleware/errorHandler.js';
import { generatePostDrafts, generateArticlePostPreview } from '../services/aiService.js';
import { publishFacebookPost } from '../services/facebookSyncService.js';
import { encryptToken } from '../utils/crypto.js';

const router = Router();
router.use(authenticate);

function getOrCreateSchedule(tenantId, pageId) {
  let s = db.prepare('SELECT * FROM autopost_schedules WHERE tenant_id = ? AND external_page_id = ?').get(tenantId, pageId);
  if (!s) {
    const id = uuid();
    const now = new Date().toISOString();
    db.prepare(`INSERT INTO autopost_schedules (id,tenant_id,external_page_id,is_enabled,posts_per_day,post_times_json,ai_prompt,language,include_products,created_at,updated_at) VALUES (?,?,?,0,4,'["08:00","12:00","17:00","20:00"]','Cr\u00E9e une publication engageante pour notre page Facebook en mettant en avant nos produits. Sois chaleureux, professionnel et proche des clients.','fr',1,?,?)`).run(id, tenantId, pageId, now, now);
    s = db.prepare('SELECT * FROM autopost_schedules WHERE id = ?').get(id);
  }
  return s;
}

// GET /api/autoposts/pages
router.get('/pages', (req, res) => {
  const tenantId = req.tenantId;
  let pages = db.prepare('SELECT id, external_page_id, page_name FROM meta_pages WHERE tenant_id = ? AND enabled = 1 ORDER BY connected_at DESC').all(tenantId);
  if (pages.length === 0) {
    pages = db.prepare('SELECT id, external_page_id, page_name FROM meta_pages WHERE tenant_id = ? ORDER BY connected_at DESC').all(tenantId);
  }
  const result = pages.map(p => {
    const s = getOrCreateSchedule(tenantId, p.external_page_id);
    const historyCount = db.prepare('SELECT COUNT(*) as c FROM autopost_history WHERE tenant_id = ? AND external_page_id = ?').get(tenantId, p.external_page_id)?.c || 0;
    return { id: p.id, externalPageId: p.external_page_id, pageName: p.page_name, isEnabled: s.is_enabled !== 0, postsPerDay: s.posts_per_day, historyCount, lastRunAt: s.last_run_at, nextRunAt: s.next_run_at };
  });
  res.json(result);
});

// GET /api/autoposts/pages/:pageId/schedule
router.get('/pages/:pageId/schedule', (req, res) => {
  const tenantId = req.tenantId;
  const s = getOrCreateSchedule(tenantId, req.params.pageId);
  const tenant = db.prepare('SELECT ai_provider, ai_model FROM tenants WHERE id = ?').get(tenantId);
  res.json({
    ...s,
    postTimes: JSON.parse(s.post_times_json || '["08:00","12:00","17:00","20:00"]'),
    isEnabled: s.is_enabled !== 0,
    includeProducts: s.include_products !== 0,
    defaultProvider: tenant?.ai_provider || 'groq',
    defaultModel: tenant?.ai_model || 'llama-3.3-70b-versatile',
  });
});

// PUT /api/autoposts/pages/:pageId/schedule
router.put('/pages/:pageId/schedule', (req, res) => {
  const tenantId = req.tenantId;
  const { pageId } = req.params;
  const { isEnabled, postTimes, aiPrompt, aiModel, aiProvider, language, includeProducts } = req.body;
  const s = getOrCreateSchedule(tenantId, pageId);
  const now = new Date().toISOString();
  const times = postTimes || JSON.parse(s.post_times_json);
  const timesJson = JSON.stringify(times);

  let nextRunAt = null;
  if (isEnabled) {
    const sorted = [...times].sort();
    const nowTime = new Date().toTimeString().slice(0, 5);
    const next = sorted.find(t => t > nowTime) || sorted[0];
    const tomorrow = next <= nowTime;
    const d = new Date();
    if (tomorrow) d.setDate(d.getDate() + 1);
    const [h, m] = next.split(':');
    d.setHours(parseInt(h), parseInt(m), 0, 0);
    nextRunAt = d.toISOString();
  }

  db.prepare(`UPDATE autopost_schedules SET is_enabled=?,posts_per_day=?,post_times_json=?,ai_prompt=?,ai_model=?,ai_provider=?,language=?,include_products=?,next_run_at=?,updated_at=? WHERE tenant_id=? AND external_page_id=?`)
    .run(isEnabled !== undefined ? (isEnabled ? 1 : 0) : s.is_enabled, times.length, timesJson, aiPrompt ?? s.ai_prompt, aiModel ?? s.ai_model, aiProvider ?? s.ai_provider, language ?? s.language, includeProducts !== undefined ? (includeProducts ? 1 : 0) : s.include_products, nextRunAt, now, tenantId, pageId);

  const updated = db.prepare('SELECT * FROM autopost_schedules WHERE tenant_id = ? AND external_page_id = ?').get(tenantId, pageId);
  res.json({ ok: true, schedule: { ...updated, postTimes: JSON.parse(updated.post_times_json), isEnabled: updated.is_enabled !== 0, includeProducts: updated.include_products !== 0 } });
});

// GET /api/autoposts/pages/:pageId/history
router.get('/pages/:pageId/history', (req, res) => {
  const tenantId = req.tenantId;
  const history = db.prepare('SELECT * FROM autopost_history WHERE tenant_id = ? AND external_page_id = ? ORDER BY created_at DESC LIMIT 20').all(tenantId, req.params.pageId);
  res.json(history);
});

// POST /api/autoposts/pages/:pageId/generate-preview
router.post('/pages/:pageId/generate-preview', aiLimiter, async (req, res) => {
  const tenantId = req.tenantId;
  const { pageId } = req.params;
  const s = getOrCreateSchedule(tenantId, pageId);
  const { customPrompt, language, provider, model, articleId } = req.body || {};

  try {
    const preview = await generateArticlePostPreview(tenantId, pageId, {
      customPrompt: customPrompt ?? s.ai_prompt,
      language: language || s.language || 'fr',
      explicitLanguage: language && language !== 'fr' ? language : undefined,
      provider: provider || s.ai_provider || undefined,
      model: model || s.ai_model || undefined,
      articleId,
    });

    res.json({
      title: preview.title,
      content: preview.content,
      imageUrl: preview.imageUrl,
      sourceArticle: preview.sourceArticle,
      provider: preview.provider,
      model: preview.model,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message });
  }
});

// POST /api/autoposts/pages/:pageId/test-prompt
router.post('/pages/:pageId/test-prompt', aiLimiter, async (req, res) => {
  const tenantId = req.tenantId || req.user?.tenantId;
  const s = getOrCreateSchedule(tenantId, req.params.pageId);
  const { testTopic, prompt, apiKey, provider: reqProvider, model: reqModel } = req.body || {};
  const fullPrompt = testTopic?.trim()
    ? `${prompt || s.ai_prompt}\nSujet spécifique : ${testTopic.trim()}`
    : (prompt || s.ai_prompt || 'Crée une publication Facebook engageante');
  const language = s.language || 'fr';
  const startTime = Date.now();

  try {
    const drafts = await generatePostDrafts(tenantId, fullPrompt, language, [], 1, {
      throwOnError: true,
      apiKey: apiKey?.trim() || undefined,
      provider: reqProvider || undefined,
      model: reqModel || undefined,
    });

    const content = drafts[0]?.content || drafts[0]?.body || `✨ ${fullPrompt}`;
    const p = reqProvider || 'groq';
    const m = reqModel || 'llama-3.3-70b-versatile';

    if (apiKey?.trim()) {
      const encrypted = encryptToken(apiKey.trim());
      const col = p === 'groq' ? 'groq_api_key' : 'gemini_api_key';
      try {
        db.prepare(`UPDATE tenants SET ai_provider = ?, ${col} = ?, ai_api_key = ?, ai_model = ? WHERE id = ?`)
          .run(p, encrypted, encrypted, m, tenantId);
      } catch {}
    }

    res.json({
      success: true,
      content,
      provider: p,
      model: m,
      latencyMs: Date.now() - startTime,
      generatedAt: new Date().toISOString(),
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

// POST /api/autoposts/pages/:pageId/publish-now
router.post('/pages/:pageId/publish-now', aiLimiter, async (req, res) => {
  const tenantId = req.tenantId;
  const { pageId } = req.params;
  const { title, content, imageUrl } = req.body || {};
  const s = getOrCreateSchedule(tenantId, pageId);

  let postTitle = title?.trim() || '';
  let postContent = content?.trim() || '';
  let postImage = imageUrl?.trim() || '';

  if (!postContent) {
    const preview = await generateArticlePostPreview(tenantId, pageId, {
      customPrompt: s.ai_prompt,
      language: s.language || 'fr',
      provider: s.ai_provider || undefined,
      model: s.ai_model || undefined,
    });
    postTitle = postTitle || preview.title;
    postContent = preview.content;
    postImage = postImage || preview.imageUrl;
  }

  const fullMessage = postTitle && !postContent.startsWith(postTitle)
    ? `${postTitle}\n\n${postContent}`
    : postContent;

  let status = 'DRAFT';
  let fbPostId = null;
  let errorMessage = null;

  try {
    const fbRes = await publishFacebookPost(tenantId, pageId, fullMessage, postImage || null);
    fbPostId = fbRes?.postId || null;
    status = 'PUBLISHED';
  } catch (err) {
    errorMessage = err.response?.data?.error?.message || err.message;
    status = 'FAILED';
  }

  const historyId = uuid();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO autopost_history (
      id, tenant_id, external_page_id, schedule_id, title, image_url,
      post_content, ai_model, ai_provider, status, scheduled_at, published_at,
      fb_post_id, error_message, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(historyId, tenantId, pageId, s.id, postTitle || null, postImage || null, postContent, s.ai_model, s.ai_provider, status, now, status === 'PUBLISHED' ? now : null, fbPostId, errorMessage, now);

  db.prepare('UPDATE autopost_schedules SET last_run_at = ?, updated_at = ? WHERE tenant_id = ? AND external_page_id = ?').run(now, now, tenantId, pageId);
  const item = db.prepare('SELECT * FROM autopost_history WHERE id = ?').get(historyId);
  res.json({ ok: status === 'PUBLISHED', post: item, error: errorMessage });
});

export default router;
