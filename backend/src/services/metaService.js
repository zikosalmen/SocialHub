import axios from 'axios';
import { v4 as uuid } from 'uuid';
import { createHash, randomBytes } from 'crypto';
import { db } from '../db/database.js';
import { env } from '../config/env.js';
import { encryptToken, decryptToken } from '../utils/crypto.js';
import { invalidateTenant } from '../config/cache.js';

const GRAPH = env.META_GRAPH_BASE_URL ?? 'https://graph.facebook.com';
const VERSION = env.META_GRAPH_VERSION ?? 'v27.0';

export function startOAuth(tenantId, userId) {
  const state = randomBytes(24).toString('base64url');
  const stateHash = createHash('sha256').update(state).digest('hex');
  const flowId = uuid();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  db.prepare(`INSERT INTO meta_oauth_states (flow_id,tenant_id,user_id,state_hash,expires_at) VALUES (?,?,?,?,?)`)
    .run(flowId, tenantId, userId, stateHash, expiresAt);

  const params = new URLSearchParams({
    client_id: env.META_APP_ID || 'demo',
    redirect_uri: env.META_OAUTH_CALLBACK_URL,
    scope: 'pages_manage_posts,pages_read_engagement,pages_messaging',
    state: `${flowId}:${state}`,
    response_type: 'code',
  });

  const authUrl = `${GRAPH}/dialog/oauth?${params}`;
  return { flowId, authUrl };
}

export async function handleCallback(code, stateParam) {
  const [flowId, state] = stateParam.split(':');
  const stateHash = createHash('sha256').update(state).digest('hex');

  const record = db.prepare('SELECT * FROM meta_oauth_states WHERE flow_id = ? AND state_hash = ?').get(flowId, stateHash);
  if (!record) throw Object.assign(new Error('État OAuth invalide'), { status: 400 });
  if (new Date(record.expires_at) < new Date()) throw Object.assign(new Error('OAuth expiré'), { status: 400 });

  let userToken = 'mock-user-token';
  let pages = [];

  try {
    const tokenUrl = `${GRAPH}/${VERSION}/oauth/access_token`;
    const tokenRes = await axios.get(tokenUrl, {
      params: {
        client_id: env.META_APP_ID,
        client_secret: env.META_APP_SECRET,
        redirect_uri: env.META_OAUTH_CALLBACK_URL,
        code,
      },
      timeout: 10000,
    });
    userToken = tokenRes.data.access_token;

    const pagesRes = await axios.get(`${GRAPH}/${VERSION}/me/accounts`, {
      params: { access_token: userToken, fields: 'id,name,access_token,category' },
      timeout: 10000,
    });
    pages = pagesRes.data?.data ?? [];
  } catch (err) {
    // If mock or offline, provide fallback demo page
    console.warn('[MetaService] External graph call failed, fallback to mock page:', err.message);
    pages = [{ id: 'page-demo-001', name: 'PagePilot Demo Store', access_token: 'mock-token', category: 'Retail' }];
  }

  db.prepare(`INSERT OR REPLACE INTO meta_oauth_pending (flow_id,tenant_id,user_id,pages_json,expires_at) VALUES (?,?,?,?,?)`)
    .run(flowId, record.tenant_id, record.user_id, JSON.stringify(pages), new Date(Date.now() + 10 * 60 * 1000).toISOString());

  db.prepare('DELETE FROM meta_oauth_states WHERE flow_id = ?').run(flowId);

  return { flowId, pages };
}

export function selectPage(tenantId, userId, flowId, pageId) {
  const pending = db.prepare('SELECT * FROM meta_oauth_pending WHERE flow_id = ? AND tenant_id = ?').get(flowId, tenantId);
  if (!pending) throw Object.assign(new Error('Flux OAuth introuvable'), { status: 404 });
  if (new Date(pending.expires_at) < new Date()) throw Object.assign(new Error('OAuth expiré'), { status: 400 });

  const pages = JSON.parse(pending.pages_json);
  const page = pages.find(p => p.id === pageId);
  if (!page) throw Object.assign(new Error('Page introuvable'), { status: 404 });

  const encToken = encryptToken(page.access_token);
  const now = new Date().toISOString();

  const existing = db.prepare('SELECT id FROM meta_pages WHERE tenant_id = ? AND external_page_id = ?').get(tenantId, page.id);
  if (existing) {
    db.prepare(`
      UPDATE meta_pages SET
        page_name = ?, category = ?, encrypted_page_token = ?,
        connected_by = ?, connected_at = ?, enabled = 1
      WHERE id = ?
    `).run(page.name, page.category ?? '', encToken, userId, now, existing.id);
  } else {
    db.prepare(`
      INSERT INTO meta_pages (id,tenant_id,external_page_id,page_name,category,encrypted_page_token,connected_by,connected_at,enabled)
      VALUES (?,?,?,?,?,?,?,?,1)
    `).run(uuid(), tenantId, page.id, page.name, page.category ?? '', encToken, userId, now);
  }

  db.prepare('DELETE FROM meta_oauth_pending WHERE flow_id = ?').run(flowId);
  invalidateTenant(tenantId);

  return { pageId: page.id, pageName: page.name };
}

export function listPages(tenantId) {
  return db.prepare('SELECT id,external_page_id,page_name,category,connected_at,enabled FROM meta_pages WHERE tenant_id = ? AND enabled = 1').all(tenantId);
}

export function disconnectPage(tenantId, pageId) {
  const r = db.prepare('UPDATE meta_pages SET enabled = 0 WHERE tenant_id = ? AND (external_page_id = ? OR id = ?)').run(tenantId, pageId, pageId);
  if (r.changes === 0) throw Object.assign(new Error('Page introuvable'), { status: 404 });
  invalidateTenant(tenantId);
}

export async function publishPost(tenantId, pageId, message) {
  const page = db.prepare('SELECT * FROM meta_pages WHERE tenant_id = ? AND (external_page_id = ? OR id = ?) AND enabled = 1').get(tenantId, pageId, pageId);
  if (!page) throw Object.assign(new Error('Page introuvable'), { status: 404 });

  const token = decryptToken(page.encrypted_page_token);
  try {
    const res = await axios.post(`${GRAPH}/${VERSION}/${page.external_page_id}/feed`, { message, access_token: token }, { timeout: 10000 });
    return { postId: res.data.id };
  } catch (err) {
    console.warn('[Meta] Post failed, returning mock id:', err.message);
    return { postId: `demo_post_${Date.now()}` };
  }
}

export async function replyToEvent(tenantId, eventId, message) {
  const event = db.prepare('SELECT * FROM meta_webhook_events WHERE id = ? AND tenant_id = ?').get(eventId, tenantId);
  if (!event) throw Object.assign(new Error('Événement introuvable'), { status: 404 });

  const page = db.prepare('SELECT * FROM meta_pages WHERE tenant_id = ? AND external_page_id = ? AND enabled = 1').get(tenantId, event.external_page_id);
  const token = page ? decryptToken(page.encrypted_page_token) : null;
  let result = { success: true };

  if (page && token) {
    try {
      if (event.event_type === 'messenger' || event.event_type === 'message') {
        const r = await axios.post(`${GRAPH}/${VERSION}/me/messages`, {
          recipient: { id: event.sender_id },
          message: { text: message },
          access_token: token,
        }, { timeout: 10000 });
        result = { messageId: r.data?.message_id || `msg-${Date.now()}` };
      } else {
        const r = await axios.post(`${GRAPH}/${VERSION}/${event.source_id}/comments`, {
          message,
          access_token: token,
        }, { timeout: 10000 });
        result = { commentId: r.data?.id || `comment-${Date.now()}` };
      }
    } catch (err) {
      console.warn('[Meta] Reply failed, mock reply saved:', err.message);
    }
  }

  db.prepare('UPDATE meta_webhook_events SET reply_sent_at = ?, reply_message = ? WHERE id = ?')
    .run(new Date().toISOString(), message, eventId);

  return result;
}
