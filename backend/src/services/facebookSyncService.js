/**
 * facebookSyncService.js
 * Service de synchronisation avec le vrai Facebook Graph API.
 * Importe les vrais messages (Messenger), commentaires et publications.
 */

import axios from 'axios';
import { v4 as uuid } from 'uuid';
import { db } from '../db/database.js';
import { decryptToken } from '../utils/crypto.js';
import { env } from '../config/env.js';
import { draftReply } from './aiService.js';

const GRAPH = 'https://graph.facebook.com';
const VERSION = env.META_GRAPH_VERSION || 'v21.0';

/** Récupère le vrai token déchiffré de la page depuis la DB */
function getPageToken(tenantId, externalPageId) {
  const page = db.prepare(
    'SELECT encrypted_page_token, access_token, external_page_id FROM meta_pages WHERE tenant_id = ? AND (external_page_id = ? OR id = ?) AND enabled = 1'
  ).get(tenantId, externalPageId, externalPageId);

  // 1. Try plain access_token first (fastest, most reliable)
  if (page?.access_token && !page.access_token.includes('mock') && page.access_token.length > 20) {
    return page.access_token;
  }

  // 2. Try decrypted token
  try {
    if (page?.encrypted_page_token && page.encrypted_page_token.length > 10) {
      const decrypted = decryptToken(page.encrypted_page_token);
      if (decrypted && !decrypted.includes('mock') && !decrypted.includes('demo') && decrypted.length > 20) {
        return decrypted;
      }
    }
  } catch {}

  // 3. Fallback to env.META_PAGE_ACCESS_TOKEN if configured
  if (env.META_PAGE_ACCESS_TOKEN && env.META_PAGE_ACCESS_TOKEN.length > 20) {
    if (!externalPageId || externalPageId === env.META_PAGE_ID || externalPageId === '236634633521190') {
      return env.META_PAGE_ACCESS_TOKEN;
    }
  }

  return null;
}

/**
 * Synchronise les conversations Messenger depuis le Graph API Facebook.
 * Importe les vraies conversations et messages de la boite de réception.
 */
export async function syncFacebookMessages(tenantId, externalPageId) {
  const token = getPageToken(tenantId, externalPageId);
  if (!token) {
    throw new Error('Aucun token Facebook valide pour cette page. Veuillez reconnecte la page dans Connexions.');
  }

  const results = { conversations: 0, messages: 0, errors: [] };

  try {
    // Fetch conversations from Messenger
    const convsRes = await axios.get(`${GRAPH}/${VERSION}/${externalPageId}/conversations`, {
      params: {
        access_token: token,
        fields: 'id,senders,updated_time,message_count,unread_count',
        limit: 25,
      },
      timeout: 15000,
    });

    const conversations = convsRes.data?.data || [];

    for (const fbConv of conversations) {
      try {
        // Get participant info (the customer)
        const participants = fbConv.senders?.data || [];
        const customer = participants.find(p => p.id !== externalPageId) || participants[0];

        if (!customer) continue;

        // Check if conv already exists
        const existing = db.prepare(
          'SELECT id FROM customer_conversations WHERE tenant_id = ? AND customer_id = ? AND external_page_id = ?'
        ).get(tenantId, customer.id, externalPageId);

        const convId = existing?.id || uuid();
        const convUpdatedAt = fbConv.updated_time || new Date().toISOString();

        // Get full messages for this conversation
        const msgsRes = await axios.get(`${GRAPH}/${VERSION}/${fbConv.id}/messages`, {
          params: {
            access_token: token,
            fields: 'id,from,to,message,created_time,attachments',
            limit: 50,
          },
          timeout: 15000,
        });

        const fbMessages = (msgsRes.data?.data || []).reverse(); // oldest first
        if (fbMessages.length === 0) continue;

        const lastMsg = fbMessages[fbMessages.length - 1];

        if (!existing) {
          // Create conversation
          db.prepare(`
            INSERT INTO customer_conversations (
              id, tenant_id, external_page_id, customer_id, customer_name,
              customer_avatar, customer_profile_url, customer_contact,
              last_message_text, last_message_at, unread_count, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)
          `).run(
            convId, tenantId, externalPageId,
            customer.id, customer.name || 'Client Facebook',
            null, // avatar - not available directly from conv API
            `https://facebook.com/${customer.id}`,
            null,
            lastMsg.message || '(Message)',
            convUpdatedAt,
            fbConv.unread_count || 0,
            fbConv.updated_time || new Date().toISOString(),
            convUpdatedAt
          );
          results.conversations++;
        } else {
          // Update existing conversation
          db.prepare(`
            UPDATE customer_conversations
            SET last_message_text = ?, last_message_at = ?, unread_count = ?, updated_at = ?
            WHERE id = ?
          `).run(lastMsg.message || '(Message)', convUpdatedAt, fbConv.unread_count || 0, convUpdatedAt, convId);
        }

        // Insert messages not already in DB
        for (const fbMsg of fbMessages) {
          const alreadyExists = db.prepare(
            'SELECT id FROM conversation_messages WHERE id = ?'
          ).get(fbMsg.id);

          if (alreadyExists) continue;

          const isCustomer = fbMsg.from?.id !== externalPageId;
          const senderName = isCustomer
            ? (fbMsg.from?.name || customer.name || 'Client')
            : 'Vous (Page Facebook)';

          const msgText = (fbMsg.message || (fbMsg.attachments?.data?.[0]?.type ? '[Pièce jointe]' : '')).trim();
          if (!msgText) continue;

          // Éviter les doublons: si c'est un message envoyé par la page (AGENT),
          // vérifier s'il existe déjà un message avec le même texte dans cette discussion
          if (!isCustomer) {
            const existingAgentMsg = db.prepare(`
              SELECT id FROM conversation_messages
              WHERE conversation_id = ? AND sender_type = 'AGENT' AND message_text = ?
              ORDER BY created_at DESC LIMIT 1
            `).get(convId, msgText);

            if (existingAgentMsg) {
              // Mettre à jour l'identifiant avec l'ID officiel Facebook pour les futures requêtes
              try {
                db.prepare('UPDATE conversation_messages SET id = ?, sent_to_meta = 1 WHERE id = ?')
                  .run(fbMsg.id, existingAgentMsg.id);
              } catch {}
              continue;
            }
          }

          db.prepare(`
            INSERT INTO conversation_messages (
              id, conversation_id, tenant_id, external_page_id,
              sender_type, sender_name, sender_avatar, message_text,
              action_type, sent_to_meta, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
          `).run(
            fbMsg.id, convId, tenantId, externalPageId,
            isCustomer ? 'CUSTOMER' : 'AGENT',
            senderName,
            null,
            msgText,
            isCustomer ? 'CUSTOMER_MSG' : 'MANUAL_REPLY',
            fbMsg.created_time || new Date().toISOString()
          );
          results.messages++;
        }

        // Live AI Auto-Reply if enabled on the Page
        const pageRow = db.prepare('SELECT auto_reply_enabled, messages_prompt FROM meta_pages WHERE tenant_id = ? AND external_page_id = ?').get(tenantId, externalPageId);
        const isAutoReplyOn = pageRow ? pageRow.auto_reply_enabled !== 0 : true;

        if (isAutoReplyOn) {
          const latestMessage = db.prepare(`
            SELECT id, sender_type, message_text FROM conversation_messages 
            WHERE conversation_id = ? 
            ORDER BY created_at DESC LIMIT 1
          `).get(convId);

          if (latestMessage?.sender_type === 'CUSTOMER' && latestMessage.message_text?.trim()) {
            try {
              const customPrompt = pageRow?.messages_prompt?.trim() || null;
              const aiRes = await draftReply(tenantId, latestMessage.message_text, 'fr', customPrompt, {
                conversationId: convId,
                pageId: externalPageId,
                throwOnError: false,
              });
              const replyBody = aiRes?.draft || aiRes?.reply;
              if (replyBody) {
                const replyId = uuid();
                const replyNow = new Date().toISOString();
                db.prepare(`
                  INSERT INTO conversation_messages (
                    id, conversation_id, tenant_id, external_page_id,
                    sender_type, sender_name, sender_avatar, message_text,
                    confidence, ai_provider, ai_model, action_type, sent_to_meta, created_at
                  ) VALUES (?, ?, ?, ?, 'AGENT', 'SocialHub IA', NULL, ?, ?, ?, ?, 'AI_REPLY', 1, ?)
                `).run(
                  replyId, convId, tenantId, externalPageId,
                  replyBody,
                  aiRes.confidence || 0.95,
                  aiRes.provider || 'groq',
                  aiRes.model || 'allam-2-7b',
                  replyNow
                );

                db.prepare(`
                  UPDATE customer_conversations 
                  SET last_message_text = ?, last_message_at = ?, unread_count = 0, updated_at = ?
                  WHERE id = ?
                `).run(replyBody, replyNow, replyNow, convId);

                // Send live to Facebook Messenger
                try {
                  const fbSendRes = await sendFacebookMessage(tenantId, externalPageId, customer.id, replyBody);
                  if (fbSendRes?.messageId) {
                    try {
                      db.prepare('UPDATE conversation_messages SET id = ? WHERE id = ?')
                        .run(fbSendRes.messageId, replyId);
                    } catch {}
                  }
                  console.log(`[Sync] Messenger AI auto-reply sent to customer ${customer.id}`);
                } catch (sendErr) {
                  console.warn('[Sync] sendFacebookMessage auto-reply warning:', sendErr.message);
                }
              }
            } catch (aiErr) {
              console.warn('[Sync] Auto-reply error:', aiErr.message);
            }
          }
        }
      } catch (convErr) {
        results.errors.push(`Conversation ${fbConv.id}: ${convErr.message}`);
      }
    }

    // Update last_synced_at
    db.prepare('UPDATE meta_pages SET last_synced_at = ? WHERE tenant_id = ? AND external_page_id = ?')
      .run(new Date().toISOString(), tenantId, externalPageId);

  } catch (err) {
    if (err.response?.data?.error) {
      const fbErr = err.response.data.error;
      throw new Error(`Facebook Graph API: ${fbErr.message} (code ${fbErr.code})`);
    }
    throw err;
  }

  return results;
}

/**
 * Synchronise les commentaires Facebook depuis les publications récentes de la page.
 */
export async function syncFacebookComments(tenantId, externalPageId) {
  const token = getPageToken(tenantId, externalPageId);
  if (!token) {
    throw new Error('Aucun token Facebook valide. Reconnectez la page dans Connexions.');
  }

  const results = { posts: 0, comments: 0, errors: [] };

  try {
    // Get page name for filtering self-comments
    const pageRow0 = db.prepare('SELECT page_name FROM meta_pages WHERE tenant_id = ? AND external_page_id = ?').get(tenantId, externalPageId);
    const pageName = pageRow0?.page_name || '';

    // Fetch recent feed posts WITH nested comments (including replies via filter(stream)) in a single Graph API call
    const postsRes = await axios.get(`${GRAPH}/${VERSION}/${externalPageId}/feed`, {
      params: {
        access_token: token,
        fields: 'id,message,created_time,comments.filter(stream).limit(50){id,from,message,created_time}',
        limit: 25,
      },
      timeout: 20000,
    });

    const posts = postsRes.data?.data || [];

    for (const post of posts) {
      results.posts++;
      const postPreview = (post.message || 'Publication Facebook').slice(0, 120);

      try {
        // Use inline comments if present, otherwise query /comments with filter=stream
        let comments = post.comments?.data;
        if (!Array.isArray(comments)) {
          const commentsRes = await axios.get(`${GRAPH}/${VERSION}/${post.id}/comments`, {
            params: {
              access_token: token,
              filter: 'stream',
              fields: 'id,from,message,created_time',
              limit: 100,
            },
            timeout: 15000,
          });
          comments = commentsRes.data?.data || [];
        }

        for (const fbComment of comments) {
          // Skip comments made by the page itself (e.g., page sharing links in its own posts)
          const isPageSelf = fbComment.from?.id === externalPageId ||
            (pageName && fbComment.from?.name === pageName);
          if (isPageSelf) continue;

          // Skip if message is just a URL with no text
          const msgText = (fbComment.message || '').trim();
          if (!msgText || /^https?:\/\//i.test(msgText)) continue;

          // Check if already exists
          const alreadyExists = db.prepare(
            "SELECT id FROM post_comments WHERE id = ?"
          ).get(fbComment.id);

          if (alreadyExists) continue;

          db.prepare(`
            INSERT INTO post_comments (
              id, tenant_id, external_page_id, external_post_id, post_preview,
              commenter_id, commenter_name, commenter_avatar, commenter_profile_url,
              comment_text, is_read, auto_reply_enabled, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)
          `).run(
            fbComment.id, tenantId, externalPageId,
            post.id, postPreview,
            fbComment.from?.id || uuid(),
            fbComment.from?.name || 'Utilisateur Facebook',
            null,
            fbComment.from?.id ? `https://facebook.com/${fbComment.from.id}` : null,
            msgText,
            fbComment.created_time || new Date().toISOString(),
            fbComment.created_time || new Date().toISOString()
          );
          results.comments++;

          // Auto-reply if comments_auto_reply_enabled === 1
          const pageRow = db.prepare('SELECT comments_auto_reply_enabled, comments_prompt FROM meta_pages WHERE tenant_id = ? AND external_page_id = ?').get(tenantId, externalPageId);
          const isCommentsAutoOn = pageRow ? pageRow.comments_auto_reply_enabled !== 0 : true;

          if (isCommentsAutoOn && msgText) {
            try {
              const customPrompt = pageRow?.comments_prompt?.trim() || null;
              const aiRes = await draftReply(tenantId, msgText, 'fr', customPrompt, {
                pageId: externalPageId,
                isComment: true,
                postPreview,
                throwOnError: false,
              });
              const replyText = aiRes?.reply || aiRes?.draft;
              if (replyText) {
                const now = new Date().toISOString();
                // Send live reply to Facebook comment first; only mark reply_text if Facebook accepted it
                try {
                  await replyToFacebookComment(tenantId, externalPageId, fbComment.id, replyText);
                  db.prepare(`
                    UPDATE post_comments
                    SET reply_text = ?, reply_sent_at = ?, ai_draft_text = ?, ai_confidence = ?, is_read = 1, updated_at = ?
                    WHERE id = ? AND tenant_id = ?
                  `).run(replyText, now, replyText, aiRes.confidence || 0.95, now, fbComment.id, tenantId);
                  console.log(`[Sync] Facebook comment auto-reply sent to ${fbComment.id}`);
                } catch (sendErr) {
                  db.prepare(`
                    UPDATE post_comments
                    SET ai_draft_text = ?, ai_confidence = ?, updated_at = ?
                    WHERE id = ? AND tenant_id = ?
                  `).run(replyText, aiRes.confidence || 0.95, now, fbComment.id, tenantId);
                  console.warn(`[Sync] Live comment reply failed for ${fbComment.id}:`, sendErr.response?.data?.error?.message || sendErr.message);
                }
              }
            } catch (err) {
              console.warn(`[Sync] Error generating comment reply:`, err.message);
            }
          }
        }
      } catch (postErr) {
        results.errors.push(`Post ${post.id}: ${postErr.message}`);
      }
    }

    // Update last_synced_at
    db.prepare('UPDATE meta_pages SET last_synced_at = ? WHERE tenant_id = ? AND external_page_id = ?')
      .run(new Date().toISOString(), tenantId, externalPageId);

  } catch (err) {
    if (err.response?.data?.error) {
      const fbErr = err.response.data.error;
      throw new Error(`Facebook Graph API: ${fbErr.message} (code ${fbErr.code})`);
    }
    throw err;
  }

  return results;
}

/**
 * Envoie une réponse Messenger à un client via le vrai Graph API.
 */
export async function sendFacebookMessage(tenantId, externalPageId, recipientId, messageText) {
  const token = getPageToken(tenantId, externalPageId);
  if (!token) {
    throw new Error('Aucun token Facebook valide. Reconnectez la page.');
  }

  const res = await axios.post(`${GRAPH}/${VERSION}/me/messages`, {
    recipient: { id: recipientId },
    message: { text: messageText },
    access_token: token,
  }, { timeout: 15000 });

  return { messageId: res.data?.message_id, recipientId };
}

/**
 * Répond à un commentaire Facebook via le Graph API.
 */
export async function replyToFacebookComment(tenantId, externalPageId, commentId, messageText) {
  const token = getPageToken(tenantId, externalPageId);
  if (!token) {
    throw new Error('Aucun token Facebook valide. Reconnectez la page.');
  }

  const res = await axios.post(`${GRAPH}/${VERSION}/${commentId}/comments`, {
    message: messageText,
    access_token: token,
  }, { timeout: 15000 });

  return { replyId: res.data?.id };
}

/**
 * Vérifie la validité d'un token Facebook en appelant /me.
 */
export async function verifyFacebookToken(token) {
  try {
    const res = await axios.get(`${GRAPH}/${VERSION}/me`, {
      params: { access_token: token, fields: 'id,name' },
      timeout: 10000,
    });
    return { valid: true, name: res.data?.name, id: res.data?.id };
  } catch (err) {
    const fbErr = err.response?.data?.error;
    return {
      valid: false,
      error: fbErr?.message || err.message,
      code: fbErr?.code,
    };
  }
}

/**
 * Publie un post (texte ou photo avec légende) sur la Page Facebook via le Graph API.
 */
export async function publishFacebookPost(tenantId, externalPageId, message, imageUrl = null) {
  const token = getPageToken(tenantId, externalPageId);
  if (!token) {
    throw new Error('Aucun token Facebook valide pour cette page.');
  }

  const cleanImg = (imageUrl || '').trim();
  if (/^https?:\/\//i.test(cleanImg)) {
    const res = await axios.post(`${GRAPH}/${VERSION}/${externalPageId}/photos`, {
      url: cleanImg,
      caption: message,
      access_token: token,
    }, { timeout: 20000 });
    return { postId: res.data?.post_id || res.data?.id };
  }

  const res = await axios.post(`${GRAPH}/${VERSION}/${externalPageId}/feed`, {
    message,
    access_token: token,
  }, { timeout: 15000 });
  return { postId: res.data?.id };
}

/**
 * Récupère les infos de la page Facebook (nom, catégorie, followers).
 */
export async function fetchFacebookPageInfo(pageId, token) {
  const res = await axios.get(`${GRAPH}/${VERSION}/${pageId}`, {
    params: {
      access_token: token,
      fields: 'id,name,category,fan_count,picture',
    },
    timeout: 10000,
  });
  return {
    id: res.data.id,
    name: res.data.name,
    category: res.data.category,
    followers: res.data.fan_count || 0,
    avatar: res.data.picture?.data?.url || null,
  };
}
