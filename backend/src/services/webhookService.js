import { createHmac, timingSafeEqual } from 'crypto';
import { v4 as uuid } from 'uuid';
import { db } from '../db/database.js';
import { env } from '../config/env.js';

export function verifyChallenge(mode, verifyToken, challenge) {
  if (mode === 'subscribe' && verifyToken === env.META_WEBHOOK_VERIFY_TOKEN) {
    return challenge;
  }
  return null;
}

export function verifySignature(rawBody, signature) {
  if (!env.META_APP_SECRET) return true; // Skip in dev without app secret
  if (!signature?.startsWith('sha256=')) return false;

  const expected = createHmac('sha256', env.META_APP_SECRET)
    .update(rawBody)
    .digest('hex');
  const received = signature.slice(7);

  try {
    return timingSafeEqual(Buffer.from(expected), Buffer.from(received));
  } catch {
    return false;
  }
}

export function processWebhook(payload) {
  const { entry = [] } = payload || {};
  const now = new Date().toISOString();
  let count = 0;

  for (const ent of entry) {
    const pageId = ent.id;
    // Find tenant for this page
    const page = db.prepare('SELECT tenant_id FROM meta_pages WHERE external_page_id = ? AND enabled = 1').get(pageId);
    if (!page) continue;

    // Messaging events
    for (const messaging of (ent.messaging ?? [])) {
      const senderId = messaging.sender?.id;
      const body = messaging.message?.text ?? '';
      if (!body) continue;

      db.prepare(`
        INSERT INTO meta_webhook_events (
          id, tenant_id, external_page_id, external_event_key, source_id,
          sender_id, event_type, body_text, occurred_at,
          reply_window_expires_at, received_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        uuid(), page.tenant_id, pageId, messaging.message?.mid || uuid(),
        messaging.message?.mid || senderId,
        senderId, 'messenger',
        body, now,
        new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        now
      );
      count++;
    }

    // Comment events
    for (const change of (ent.changes ?? [])) {
      if (change.field !== 'feed') continue;
      const val = change.value;
      if (val?.item !== 'comment') continue;

      db.prepare(`
        INSERT INTO meta_webhook_events (
          id, tenant_id, external_page_id, external_event_key, source_id,
          sender_id, event_type, body_text, occurred_at,
          reply_window_expires_at, received_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        uuid(), page.tenant_id, pageId, val.comment_id || uuid(),
        val.comment_id ?? '',
        val.from?.id ?? '', 'comment',
        val.message ?? '', now,
        new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        now
      );
      count++;
    }
  }

  return count;
}
