import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { db } from '../db/database.js';
import { authenticate } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimiter.js';
import { createError } from '../middleware/errorHandler.js';
import { draftReply } from '../services/aiService.js';
import { parseXml } from '../xml/xmlUtils.js';
import { encryptToken } from '../utils/crypto.js';

const router = Router();
router.use(authenticate);

/** GET /api/inbox/pages — List all connected Facebook pages for tenant */
router.get('/pages', (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;

  const pages = db.prepare(`
    SELECT id, external_page_id, page_name, category, enabled, auto_reply_enabled, followers_count, avatar_url, messages_prompt, last_synced_at
    FROM meta_pages
    WHERE tenant_id = ? AND enabled = 1
  `).all(tenantId);

  if (pages.length === 0) {
    // No connected page — return empty list, user must connect their page first
    return res.json([]);
  }

  const enrichedPages = pages.map(p => {
    const stats = db.prepare(`
      SELECT COUNT(*) as total, SUM(unread_count) as unread
      FROM customer_conversations
      WHERE tenant_id = ? AND external_page_id = ?
    `).get(tenantId, p.external_page_id);

    return {
      id: p.id,
      externalPageId: p.external_page_id,
      pageName: p.page_name,
      category: p.category || 'Page Facebook',
      autoReplyEnabled: p.auto_reply_enabled !== 0,
      conversationCount: stats?.total || 0,
      unreadCount: stats?.unread || 0,
      messagesPrompt: p.messages_prompt || 'Tu es un assistant service client professionnel et chaleureux. Réponds de façon concise, bienveillante et précise.',
      lastSyncedAt: p.last_synced_at,
      followersCount: p.followers_count || 0,
      avatarUrl: p.avatar_url,
    };
  });

  res.json(enrichedPages);
});

/** PUT /api/inbox/pages/:pageId/auto-reply — Toggle AI Auto-Reply ON / OFF */
router.put('/pages/:pageId/auto-reply', (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const { pageId } = req.params;
  const { enabled } = req.body || {};

  const numVal = enabled ? 1 : 0;

  db.prepare(`
    UPDATE meta_pages
    SET auto_reply_enabled = ?
    WHERE tenant_id = ? AND (external_page_id = ? OR id = ?)
  `).run(numVal, tenantId, pageId, pageId);

  // Sync tenant global flag
  try {
    db.prepare('UPDATE tenants SET ai_auto_reply_enabled = ? WHERE id = ?').run(numVal, tenantId);
  } catch {}

  res.json({
    success: true,
    pageId,
    autoReplyEnabled: Boolean(enabled),
    message: enabled
      ? 'La réponse automatique IA est maintenant activée pour cette Page.'
      : 'La réponse automatique IA est en pause. Vous répondrez manuellement aux clients.',
  });
});

/** PUT /api/inbox/pages/:pageId/prompt — Update AI instructions for this page */
router.put('/pages/:pageId/prompt', (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const { pageId } = req.params;
  const { prompt } = req.body || {};

  db.prepare(`
    UPDATE meta_pages
    SET messages_prompt = ?
    WHERE tenant_id = ? AND (external_page_id = ? OR id = ?)
  `).run(prompt || '', tenantId, pageId, pageId);

  res.json({ success: true, pageId, messagesPrompt: prompt });
});

/** POST /api/inbox/pages/:pageId/test-prompt — Test AI prompt live with sample message */
router.post('/pages/:pageId/test-prompt', aiLimiter, async (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const { pageId } = req.params;
  const { testMessage, prompt, apiKey, provider: reqProvider, model: reqModel } = req.body || {};

  const query = testMessage?.trim() || 'Bonjour, quelles informations ou offres proposez-vous ?';
  const startTime = Date.now();

  try {
    const result = await draftReply(tenantId, query, 'fr', prompt, {
      pageId,
      throwOnError: true,
      apiKey: apiKey?.trim() || undefined,
      provider: reqProvider || undefined,
      model: reqModel || undefined,
    });

    // If an API key was provided and worked, save it to DB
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

/** GET /api/inbox/pages/:pageId/conversations — List client discussions of a page */
router.get('/pages/:pageId/conversations', (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const { pageId } = req.params;

  const convs = db.prepare(`
    SELECT
      id, external_page_id, customer_id, customer_name,
      customer_avatar, customer_profile_url, customer_contact,
      last_message_text, last_message_at, unread_count, status
    FROM customer_conversations
    WHERE tenant_id = ? AND external_page_id = ?
    ORDER BY last_message_at DESC
  `).all(tenantId, pageId);

  res.json(convs);
});

/** GET /api/inbox/conversations/:conversationId/messages — Full chat history */
router.get('/conversations/:conversationId/messages', (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const { conversationId } = req.params;

  const conv = db.prepare('SELECT * FROM customer_conversations WHERE id = ? AND tenant_id = ?')
    .get(conversationId, tenantId);

  if (!conv) throw createError(404, 'Discussion introuvable');

  // Mark unread count as read
  db.prepare('UPDATE customer_conversations SET unread_count = 0 WHERE id = ?').run(conversationId);

  const messages = db.prepare(`
    SELECT
      id, conversation_id, sender_type, sender_name, sender_avatar,
      message_text, confidence, ai_provider, ai_model, action_type,
      grounded_products, created_at
    FROM conversation_messages
    WHERE conversation_id = ?
    ORDER BY created_at ASC
  `).all(conversationId);

  res.json({
    conversation: conv,
    messages: messages.map(m => ({
      ...m,
      groundedProducts: m.grounded_products ? JSON.parse(m.grounded_products) : [],
    })),
  });
});

/** POST /api/inbox/conversations/:conversationId/reply — Manager manually sends a reply */
router.post('/conversations/:conversationId/reply', async (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const { conversationId } = req.params;
  const { messageText } = req.body || {};

  if (!messageText || !messageText.trim()) throw createError(400, 'Texte du message requis');

  const conv = db.prepare('SELECT * FROM customer_conversations WHERE id = ? AND tenant_id = ?')
    .get(conversationId, tenantId);

  if (!conv) throw createError(404, 'Discussion introuvable');

  const now = new Date().toISOString();
  const msgId = uuid();

  db.prepare(`
    INSERT INTO conversation_messages (
      id, conversation_id, tenant_id, external_page_id,
      sender_type, sender_name, sender_avatar, message_text,
      action_type, sent_to_meta, created_at
    ) VALUES (?, ?, ?, ?, 'AGENT', 'Gérant (Vous)', NULL, ?, 'MANUAL_REPLY', 1, ?)
  `).run(msgId, conversationId, tenantId, conv.external_page_id, messageText.trim(), now);

  db.prepare(`
    UPDATE customer_conversations
    SET last_message_text = ?, last_message_at = ?, updated_at = ?
    WHERE id = ?
  `).run(messageText.trim(), now, now, conversationId);

  // Envoi réel vers le Facebook Graph API si token disponible
  if (conv?.customer_id && conv?.external_page_id) {
    try {
      const { sendFacebookMessage } = await import('../services/facebookSyncService.js');
      const fbRes = await sendFacebookMessage(tenantId, conv.external_page_id, conv.customer_id, messageText.trim());
      if (fbRes?.messageId) {
        try {
          db.prepare('UPDATE conversation_messages SET id = ? WHERE id = ?').run(fbRes.messageId, msgId);
        } catch {}
      }
    } catch (err) {
      console.warn('[inbox] Envoi Messenger Graph API:', err.message);
    }
  }

  res.json({
    success: true,
    message: {
      id: msgId,
      conversationId,
      senderType: 'AGENT',
      senderName: 'Gérant (Vous)',
      messageText: messageText.trim(),
      actionType: 'MANUAL_REPLY',
      createdAt: now,
    },
  });
});

/** POST /api/inbox/pages/:pageId/simulate-client-message — Client sends a message & AI replies if ON */
router.post('/pages/:pageId/simulate-client-message', aiLimiter, async (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const { pageId } = req.params;
  const { conversationId, customerName, messageText, customerContact } = req.body || {};

  if (!messageText || !messageText.trim()) throw createError(400, 'Texte du message client requis');

  // Verify page and auto-reply state
  const page = db.prepare('SELECT auto_reply_enabled FROM meta_pages WHERE tenant_id = ? AND external_page_id = ?')
    .get(tenantId, pageId);
  const autoReplyEnabled = page ? page.auto_reply_enabled !== 0 : true;

  let conv = null;
  if (conversationId) {
    conv = db.prepare('SELECT * FROM customer_conversations WHERE id = ? AND tenant_id = ?')
      .get(conversationId, tenantId);
  }

  const now = new Date().toISOString();

  // If no conversation found, create or find one by customerName
  if (!conv) {
    const cName = (customerName && customerName.trim()) || 'Client Facebook';
    const cId = `cust-${uuid().slice(0, 8)}`;
    const cAvatar = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80';
    const cContact = customerContact || '+216 90 000 000 • Tunis';
    const newConvId = uuid();

    db.prepare(`
      INSERT INTO customer_conversations (
        id, tenant_id, external_page_id, customer_id, customer_name,
        customer_avatar, customer_profile_url, customer_contact,
        last_message_text, last_message_at, unread_count, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'ACTIVE', ?, ?)
    `).run(newConvId, tenantId, pageId, cId, cName, cAvatar, `https://facebook.com/${cId}`, cContact, messageText.trim(), now, now, now);

    conv = db.prepare('SELECT * FROM customer_conversations WHERE id = ?').get(newConvId);
  }

  // 1. Insert customer message
  const customerMsgId = uuid();
  db.prepare(`
    INSERT INTO conversation_messages (
      id, conversation_id, tenant_id, external_page_id,
      sender_type, sender_name, sender_avatar, message_text,
      action_type, created_at
    ) VALUES (?, ?, ?, ?, 'CUSTOMER', ?, ?, ?, 'CUSTOMER_MSG', ?)
  `).run(customerMsgId, conv.id, tenantId, pageId, conv.customer_name, conv.customer_avatar, messageText.trim(), now);

  db.prepare(`
    UPDATE customer_conversations
    SET last_message_text = ?, last_message_at = ?, unread_count = unread_count + 1, updated_at = ?
    WHERE id = ?
  `).run(messageText.trim(), now, now, conv.id);

  const customerMsg = {
    id: customerMsgId,
    conversationId: conv.id,
    senderType: 'CUSTOMER',
    senderName: conv.customer_name,
    senderAvatar: conv.customer_avatar,
    messageText: messageText.trim(),
    createdAt: now,
  };

  // 2. If AI Auto-reply is ON: model responds automatically based on catalogue data!
  let aiReply = null;
  if (autoReplyEnabled) {
    try {
      const pageRow = db.prepare('SELECT messages_prompt FROM meta_pages WHERE tenant_id = ? AND (external_page_id = ? OR id = ?)').get(tenantId, pageId, pageId);
      const aiResult = await draftReply(tenantId, messageText.trim(), 'fr', pageRow?.messages_prompt, {
        conversationId: conv.id,
        pageId,
      });
      const tenant = db.prepare('SELECT ai_provider, ai_model FROM tenants WHERE id = ?').get(tenantId);
      const provider = tenant?.ai_provider || 'groq';
      const model = tenant?.ai_model || (provider === 'groq' ? 'allam-2-7b' : 'gemini-1.5-flash');

      const aiMsgId = uuid();
      const aiTime = new Date(Date.now() + 1200).toISOString();
      const replyText = aiResult.draft || 'Bonjour ! Merci pour votre message. Nous traitons votre demande immédiatement.';
      const groundedProducts = aiResult.groundedOn || [];

      db.prepare(`
        INSERT INTO conversation_messages (
          id, conversation_id, tenant_id, external_page_id,
          sender_type, sender_name, sender_avatar, message_text,
          confidence, ai_provider, ai_model, action_type,
          grounded_products, sent_to_meta, created_at
        ) VALUES (?, ?, ?, ?, 'AI', ?, NULL, ?, ?, ?, ?, 'AUTO_REPLY', ?, 1, ?)
      `).run(
        aiMsgId, conv.id, tenantId, pageId,
        provider === 'groq' ? 'Groq Llama 3.3' : 'Google Gemini',
        replyText,
        aiResult.confidence || 0.95,
        provider,
        model,
        JSON.stringify(groundedProducts),
        aiTime
      );

      db.prepare(`
        UPDATE customer_conversations
        SET last_message_text = ?, last_message_at = ?, unread_count = 0, updated_at = ?
        WHERE id = ?
      `).run(replyText, aiTime, aiTime, conv.id);

      aiReply = {
        id: aiMsgId,
        conversationId: conv.id,
        senderType: 'AI',
        senderName: provider === 'groq' ? 'Groq Llama 3.3' : 'Google Gemini',
        messageText: replyText,
        confidence: aiResult.confidence || 0.95,
        aiProvider: provider,
        aiModel: model,
        groundedProducts,
        actionType: 'AUTO_REPLY',
        createdAt: aiTime,
      };
    } catch (err) {
      console.warn('[inbox] AI auto-reply error:', err.message);
    }
  }

  res.json({
    success: true,
    autoReplied: autoReplyEnabled && Boolean(aiReply),
    conversationId: conv.id,
    customerMessage: customerMsg,
    aiReply,
  });
});

/** POST /api/inbox/conversations/:conversationId/draft-ai — Generate AI draft for manager review */
router.post('/conversations/:conversationId/draft-ai', aiLimiter, async (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const { conversationId } = req.params;

  const conv = db.prepare('SELECT * FROM customer_conversations WHERE id = ? AND tenant_id = ?')
    .get(conversationId, tenantId);

  if (!conv) throw createError(404, 'Discussion introuvable');

  // Find last customer message
  const lastCustomerMsg = db.prepare(`
    SELECT message_text FROM conversation_messages
    WHERE conversation_id = ? AND sender_type = 'CUSTOMER'
    ORDER BY created_at DESC LIMIT 1
  `).get(conversationId);

  const queryText = lastCustomerMsg?.message_text || conv.last_message_text || 'Bonjour, que proposez-vous ?';
  const pageRow = db.prepare('SELECT messages_prompt FROM meta_pages WHERE tenant_id = ? AND external_page_id = ?').get(tenantId, conv.external_page_id);
  const result = await draftReply(tenantId, queryText, 'fr', pageRow?.messages_prompt, {
    conversationId,
    pageId: conv.external_page_id,
  });

  const tenant = db.prepare('SELECT ai_provider, ai_model FROM tenants WHERE id = ?').get(tenantId);

  res.json({
    draftText: result.draft || '',
    confidence: result.confidence || 0.85,
    groundedProducts: result.groundedOn || [],
    provider: tenant?.ai_provider || 'groq',
    model: tenant?.ai_model || 'allam-2-7b',
  });
});

// Legacy XML in/out for SOAP/XML compliance tests
router.post('/process', aiLimiter, async (req, res) => {
  const rawXml = typeof req.body === 'string' ? req.body : req.body?.toString();
  if (!rawXml) throw createError(400, 'Corps XML requis');

  const parsed = await parseXml(rawXml);
  const root = parsed?.processMessage ?? parsed?.ProcessMessage;
  if (!root) throw createError(400, 'Élément <processMessage> manquant');

  const messageId = root.messageId?.[0] ?? root.messageId ?? root.MessageId?.[0] ?? root.MessageId ?? `msg-${Date.now()}`;
  const body = root.body?.[0] ?? root.body ?? root.Body?.[0] ?? root.Body ?? root.message?.[0] ?? root.message ?? '';
  const language = root.language?.[0] ?? root.language ?? root.Language?.[0] ?? root.Language ?? 'fr';

  if (!body) throw createError(400, 'Corps du message manquant');

  const tenantId = req.tenantId || req.user.tenantId;
  const result = await draftReply(tenantId, body, language);

  const action = result.action === 'human_handoff' ? 'HUMAN_HANDOFF' : 'DRAFT';
  const confidence = (result.confidence || 0.70).toFixed(2);
  const replyText = result.draft || 'Aucune réponse générée.';

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<processMessageResponse>
  <messageId>${messageId}</messageId>
  <action>${action}</action>
  <replyText><![CDATA[${replyText}]]></replyText>
  <confidence>${confidence}</confidence>
</processMessageResponse>`;

  res.set('Content-Type', 'application/xml').send(xml);
});

// GET /api/inbox/events
router.get('/events', (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const events = db.prepare(`
    SELECT e.*, p.page_name
    FROM meta_webhook_events e
    LEFT JOIN meta_pages p ON p.external_page_id = e.external_page_id AND p.tenant_id = e.tenant_id
    WHERE e.tenant_id = ?
    ORDER BY e.received_at DESC
    LIMIT 100
  `).all(tenantId);

  const now = new Date();
  const enriched = events.map(e => ({
    ...e,
    withinWindow: e.reply_window_expires_at ? new Date(e.reply_window_expires_at) > now : false,
  }));

  res.json(enriched);
});

export default router;
