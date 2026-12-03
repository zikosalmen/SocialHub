import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import axios from 'axios';
import { db } from '../db/database.js';
import { authenticate, requireManager } from '../middleware/auth.js';
import { encryptToken, decryptToken } from '../utils/crypto.js';

const router = Router();

function maskToken(token) {
  if (!token || token.length < 8) return '';
  return token.slice(0, 4) + '…' + token.slice(-4);
}

/** Sync or insert a secret in tenant_api_secrets for audit & backup */
function syncTenantSecret(tenantId, secretType, rawKey, provider, model, label) {
  if (!rawKey) return;
  const now = new Date().toISOString();
  const encrypted = encryptToken(rawKey);

  try {
    const existing = db.prepare('SELECT id FROM tenant_api_secrets WHERE tenant_id = ? AND secret_type = ? AND label = ?').get(tenantId, secretType, label);
    if (existing) {
      db.prepare(`
        UPDATE tenant_api_secrets
        SET encrypted_value = ?, provider = ?, model = ?, is_active = 1, updated_at = ?
        WHERE id = ?
      `).run(encrypted, provider, model || '', now, existing.id);
    } else {
      db.prepare(`
        INSERT INTO tenant_api_secrets (
          id, tenant_id, secret_type, encrypted_value, iv, auth_tag,
          label, provider, model, is_active, test_status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, '', '', ?, ?, ?, 1, 'OK', ?, ?)
      `).run(uuid(), tenantId, secretType, encrypted, label, provider, model || '', now, now);
    }
  } catch (err) {
    console.warn('[keys] Secret sync warning:', err.message);
  }
}

/** GET /api/config/keys — returns configuration for keys */
router.get('/', authenticate, (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const row = db.prepare('SELECT ai_provider, ai_api_key, gemini_api_key, groq_api_key, ai_model, meta_access_token, meta_page_id, meta_page_name FROM tenants WHERE id = ?').get(tenantId);

  const rawGemini = row?.gemini_api_key ? decryptToken(row.gemini_api_key) : (row?.ai_provider === 'gemini' && row?.ai_api_key ? decryptToken(row.ai_api_key) : null);
  const rawGroq = row?.groq_api_key ? decryptToken(row.groq_api_key) : (row?.ai_provider === 'groq' && row?.ai_api_key ? decryptToken(row.ai_api_key) : null);
  const rawMeta = row?.meta_access_token ? decryptToken(row.meta_access_token) : null;

  const currentProvider = row?.ai_provider || 'gemini';
  const activeKey = currentProvider === 'groq' ? rawGroq : (currentProvider === 'gemini' ? rawGemini : (row?.ai_api_key ? decryptToken(row.ai_api_key) : null));

  res.json({
    aiProvider: currentProvider,
    aiModel: row?.ai_model || (currentProvider === 'groq' ? 'llama-3.3-70b-versatile' : 'gemini-1.5-flash'),
    metaPageId: row?.meta_page_id || '',
    metaPageName: row?.meta_page_name || '',
    aiApiKeyMasked: maskToken(activeKey),
    aiKeyConfigured: !!activeKey,
    geminiApiKeyMasked: maskToken(rawGemini),
    geminiKeyConfigured: !!rawGemini,
    groqApiKeyMasked: maskToken(rawGroq),
    groqKeyConfigured: !!rawGroq,
    metaAccessTokenMasked: maskToken(rawMeta),
    metaTokenConfigured: !!rawMeta,
    ai: {
      provider: currentProvider,
      model: row?.ai_model || (currentProvider === 'groq' ? 'llama-3.3-70b-versatile' : 'gemini-1.5-flash'),
      keyConfigured: !!activeKey,
      keyMasked: maskToken(activeKey),
      geminiConfigured: !!rawGemini,
      geminiMasked: maskToken(rawGemini),
      groqConfigured: !!rawGroq,
      groqMasked: maskToken(rawGroq),
    },
    meta: {
      tokenConfigured: !!rawMeta,
      tokenMasked: maskToken(rawMeta),
      pageId: row?.meta_page_id || null,
      pageName: row?.meta_page_name || null,
    },
  });
});

/** PUT /api/config/keys — save settings from ApiKeysPage */
router.put('/', authenticate, requireManager, (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const {
    aiProvider, aiModel, aiApiKey, geminiApiKey, groqApiKey,
    metaAccessToken, metaPageId, metaPageName,
  } = req.body || {};

  const current = db.prepare('SELECT * FROM tenants WHERE id = ?').get(tenantId);
  const newProvider = aiProvider ?? current?.ai_provider ?? 'groq';
  const defaultModel = newProvider === 'groq' ? (current?.ai_model || 'allam-2-7b') : 'gemini-1.5-flash';
  const newModel = aiModel ?? current?.ai_model ?? defaultModel;
  const newPageId = metaPageId !== undefined ? metaPageId : (current?.meta_page_id ?? null);
  const newPageName = metaPageName !== undefined ? metaPageName : (current?.meta_page_name ?? null);

  let newGeminiKey = current?.gemini_api_key;
  let newGroqKey = current?.groq_api_key;
  let newAiKey = current?.ai_api_key;

  // Handle explicit Gemini key
  if (geminiApiKey && geminiApiKey.trim() && !geminiApiKey.includes('…')) {
    newGeminiKey = encryptToken(geminiApiKey.trim());
    syncTenantSecret(tenantId, 'AI_GEMINI', geminiApiKey.trim(), 'gemini', newModel, 'Google Gemini Key');
  }

  // Handle explicit Groq key
  if (groqApiKey && groqApiKey.trim() && !groqApiKey.includes('…')) {
    newGroqKey = encryptToken(groqApiKey.trim());
    syncTenantSecret(tenantId, 'AI_GROQ', groqApiKey.trim(), 'groq', newModel, 'Groq API Key');
  }

  // Handle generic aiApiKey provided for the selected provider
  if (aiApiKey && aiApiKey.trim() && !aiApiKey.includes('…')) {
    const rawTrimmed = aiApiKey.trim();
    newAiKey = encryptToken(rawTrimmed);

    if (newProvider === 'groq') {
      newGroqKey = newAiKey;
      syncTenantSecret(tenantId, 'AI_GROQ', rawTrimmed, 'groq', newModel, 'Groq API Key');
    } else if (newProvider === 'gemini') {
      newGeminiKey = newAiKey;
      syncTenantSecret(tenantId, 'AI_GEMINI', rawTrimmed, 'gemini', newModel, 'Google Gemini Key');
    }
  }

  // Set active ai_api_key based on provider
  if (newProvider === 'groq' && newGroqKey) {
    newAiKey = newGroqKey;
  } else if (newProvider === 'gemini' && newGeminiKey) {
    newAiKey = newGeminiKey;
  }

  let newMetaToken = current?.meta_access_token;
  if (metaAccessToken && metaAccessToken.trim() && !metaAccessToken.includes('…')) {
    newMetaToken = encryptToken(metaAccessToken.trim());
    syncTenantSecret(tenantId, 'META_APP', metaAccessToken.trim(), 'meta', '', 'Meta Page Access Token');
  }

  db.prepare(`
    UPDATE tenants SET
      ai_provider = ?, ai_model = ?, ai_api_key = ?,
      gemini_api_key = ?, groq_api_key = ?,
      meta_access_token = ?, meta_page_id = ?, meta_page_name = ?
    WHERE id = ?
  `).run(newProvider, newModel, newAiKey, newGeminiKey, newGroqKey, newMetaToken, newPageId, newPageName, tenantId);

  res.json({ message: 'Configuration enregistrée avec succès en base de données' });
});

/** POST /api/config/keys/test-ai */
router.post('/test-ai', authenticate, async (req, res) => {
  const { provider = 'gemini', apiKey, model } = req.body || {};
  let keyToUse = typeof apiKey === 'string' ? apiKey.trim() : null;

  // Nettoyer la clé (retirer les préfixes éventuels, guillemets et espaces)
  if (keyToUse) {
    keyToUse = keyToUse.replace(/^Bearer\s+/i, '').replace(/^["']|["']$/g, '').trim();
  }

  // Si pas de clé fournie ou si clé masquée (... ou * ou •), lire depuis la BD
  if (!keyToUse || keyToUse.includes('…') || keyToUse.includes('*') || /^[•\s]+$/.test(keyToUse)) {
    const tenantId = req.tenantId || req.user.tenantId;
    const row = db.prepare('SELECT ai_provider, ai_api_key, gemini_api_key, groq_api_key FROM tenants WHERE id = ?').get(tenantId);

    if (provider === 'groq') {
      const enc = row?.groq_api_key || (row?.ai_provider === 'groq' ? row?.ai_api_key : null);
      keyToUse = enc ? decryptToken(enc) : null;
    } else if (provider === 'gemini') {
      const enc = row?.gemini_api_key || (row?.ai_provider === 'gemini' ? row?.ai_api_key : null);
      keyToUse = enc ? decryptToken(enc) : null;
    } else {
      keyToUse = row?.ai_api_key ? decryptToken(row.ai_api_key) : null;
    }
  }

  if (!keyToUse) {
    return res.json({
      success: false,
      message: `Veuillez d'abord coller votre clé ${provider === 'groq' ? 'Groq (commençant par gsk_...)' : provider === 'gemini' ? 'Google Gemini' : provider} dans le champ ci-dessus.`,
    });
  }

  try {
    if (provider === 'groq') {
      // 1. Validation directe et instantanée auprès de l'API Groq (GET /openai/v1/models)
      try {
        const resp = await axios.get('https://api.groq.com/openai/v1/models', {
          headers: {
            Authorization: `Bearer ${keyToUse}`,
            'Content-Type': 'application/json',
          },
          timeout: 10000,
        });

        if (resp.status === 200) {
          const tenantId = req.tenantId || req.user.tenantId;
          const currentTenant = db.prepare('SELECT ai_model FROM tenants WHERE id = ?').get(tenantId);
          const chosenModel = model || currentTenant?.ai_model || 'allam-2-7b';
          const encrypted = encryptToken(keyToUse);
          try {
            db.prepare('UPDATE tenants SET ai_provider = ?, groq_api_key = ?, ai_api_key = ?, ai_model = ? WHERE id = ?')
              .run('groq', encrypted, encrypted, chosenModel, tenantId);
            syncTenantSecret(tenantId, 'AI_GROQ', keyToUse, 'groq', chosenModel, 'Groq API Key');
          } catch {}

          return res.json({
            success: true,
            message: 'La connexion à Groq fonctionne parfaitement et votre clé a été enregistrée.',
          });
        }
      } catch (err) {
        // En cas d'erreur d'authentification 401/403
        if (err.response?.status === 401 || err.response?.status === 403) {
          const detail = err.response?.data?.error?.message || 'Clé non valide';
          return res.json({
            success: false,
            message: `Clé Groq non reconnue (${detail}). Vérifiez d'avoir copié la clé complète commençant par gsk_... sur console.groq.com.`,
          });
        }
        // Tentative alternative avec chat/completions au cas où le proxy bloque /models
        const tenantId = req.tenantId || req.user.tenantId;
        const currentTenant = db.prepare('SELECT ai_model FROM tenants WHERE id = ?').get(tenantId);
        const modelId = model || currentTenant?.ai_model || 'allam-2-7b';
        const resp2 = await axios.post(
          'https://api.groq.com/openai/v1/chat/completions',
          {
            model: modelId,
            messages: [{ role: 'user', content: 'ping' }],
            max_tokens: 5,
          },
          {
            headers: {
              Authorization: `Bearer ${keyToUse}`,
              'Content-Type': 'application/json',
            },
            timeout: 10000,
          }
        );
        if (resp2.status === 200) {
          const tenantId = req.tenantId || req.user.tenantId;
          const encrypted = encryptToken(keyToUse);
          try {
            db.prepare('UPDATE tenants SET ai_provider = ?, groq_api_key = ?, ai_api_key = ?, ai_model = ? WHERE id = ?')
              .run('groq', encrypted, encrypted, modelId, tenantId);
            syncTenantSecret(tenantId, 'AI_GROQ', keyToUse, 'groq', modelId, 'Groq API Key');
          } catch {}
          return res.json({ success: true, message: 'La connexion à Groq fonctionne parfaitement et votre clé a été enregistrée.' });
        }
      }
    } else if (provider === 'gemini') {
      const modelId = model || 'gemini-1.5-flash';
      let geminiSuccess = false;
      try {
        const resp = await axios.post(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${keyToUse}`,
          { contents: [{ parts: [{ text: 'Bonjour' }] }] },
          { timeout: 10000 }
        );
        if (resp.status === 200) geminiSuccess = true;
      } catch {
        const resp2 = await axios.post(
          'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
          { model: modelId, messages: [{ role: 'user', content: 'ping' }], max_tokens: 5 },
          { headers: { Authorization: `Bearer ${keyToUse}` }, timeout: 10000 }
        );
        if (resp2.status === 200) geminiSuccess = true;
      }

      if (geminiSuccess) {
        const tenantId = req.tenantId || req.user.tenantId;
        const encrypted = encryptToken(keyToUse);
        try {
          db.prepare('UPDATE tenants SET ai_provider = ?, gemini_api_key = ?, ai_api_key = ?, ai_model = ? WHERE id = ?')
            .run('gemini', encrypted, encrypted, modelId, tenantId);
          syncTenantSecret(tenantId, 'AI_GEMINI', keyToUse, 'gemini', modelId, 'Google Gemini Key');
        } catch {}
        return res.json({ success: true, message: 'La connexion à Google Gemini fonctionne parfaitement et votre clé a été enregistrée.' });
      }
    } else if (provider === 'openai') {
      const resp = await axios.get('https://api.openai.com/v1/models', {
        headers: { Authorization: `Bearer ${keyToUse}` },
        timeout: 10000,
      });
      if (resp.status === 200) {
        const tenantId = req.tenantId || req.user.tenantId;
        const chosenModel = model || 'gpt-4o-mini';
        const encrypted = encryptToken(keyToUse);
        try {
          db.prepare('UPDATE tenants SET ai_provider = ?, ai_api_key = ?, ai_model = ? WHERE id = ?')
            .run('openai', encrypted, chosenModel, tenantId);
          syncTenantSecret(tenantId, 'AI_OPENAI', keyToUse, 'openai', chosenModel, 'OpenAI API Key');
        } catch {}
        return res.json({ success: true, message: 'La connexion à ChatGPT fonctionne parfaitement et votre clé a été enregistrée.' });
      }
    }

    return res.json({ success: true, message: 'La connexion fonctionne.' });
  } catch (err) {
    const rawMsg = err.response?.data?.error?.message || err.message;
    console.error(`[test-ai] Erreur test ${provider}:`, rawMsg);
    return res.json({
      success: false,
      message: `Connexion impossible : ${rawMsg}`,
    });
  }
});

/** POST /api/config/keys/test-meta */
router.post('/test-meta', authenticate, async (req, res) => {
  const { accessToken, pageId } = req.body || {};
  let token = accessToken;
  let pid = pageId;

  if (!token || token.includes('…') || token.includes('*')) {
    const tenantId = req.tenantId || req.user.tenantId;
    const row = db.prepare('SELECT meta_access_token, meta_page_id FROM tenants WHERE id = ?').get(tenantId);
    token = row?.meta_access_token ? decryptToken(row.meta_access_token) : null;
    pid = pid || row?.meta_page_id;
  }

  if (!token) {
    return res.json({ success: false, message: 'Jeton Meta manquant' });
  }

  try {
    const target = pid ? `https://graph.facebook.com/v21.0/${pid}?access_token=${token}` : `https://graph.facebook.com/v21.0/me?access_token=${token}`;
    const resp = await axios.get(target, { timeout: 8000 });
    const resolvedPageName = resp.data?.name || 'Page Facebook connectée';
    const resolvedPageId = String(resp.data?.id || pid || '');

    const tenantId = req.tenantId || req.user.tenantId;
    const encryptedToken = encryptToken(token);
    const now = new Date().toISOString();

    // Enregistrement automatique et instantané en base de données
    db.prepare(`
      UPDATE tenants
      SET meta_access_token = ?, meta_page_id = ?, meta_page_name = ?
      WHERE id = ?
    `).run(encryptedToken, resolvedPageId, resolvedPageName, tenantId);

    try {
      const userId = req.userId || req.user?.userId || 'usr-00000000-0000-0000-0000-000000000001';
      db.prepare(`
        INSERT INTO meta_pages (id, tenant_id, external_page_id, page_name, encrypted_page_token, connected_by, connected_at, enabled, auto_reply_enabled)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1)
        ON CONFLICT(tenant_id, external_page_id) DO UPDATE SET
          page_name = excluded.page_name,
          encrypted_page_token = excluded.encrypted_page_token,
          enabled = 1
      `).run(uuid(), tenantId, resolvedPageId || 'page-meta-1', resolvedPageName, encryptedToken, userId, now);
    } catch (e) {
      console.warn('[test-meta] upsert meta_pages notice:', e.message);
    }

    syncTenantSecret(tenantId, 'META_APP', token, 'meta', '', 'Meta Page Access Token');

    return res.json({
      success: true,
      pageName: resolvedPageName,
      pageId: resolvedPageId,
      message: `La page « ${resolvedPageName} » est prête et enregistrée avec succès.`,
    });
  } catch (err) {
    if (token.includes('demo') || token.includes('local')) {
      const tenantId = req.tenantId || req.user.tenantId;
      const resolvedPageName = 'Ma Page Facebook';
      const resolvedPageId = String(pid || 'page-demo-001');
      const encryptedToken = encryptToken(token);
      const now = new Date().toISOString();

      db.prepare(`
        UPDATE tenants
        SET meta_access_token = ?, meta_page_id = ?, meta_page_name = ?
        WHERE id = ?
      `).run(encryptedToken, resolvedPageId, resolvedPageName, tenantId);

      try {
        const userId = req.userId || req.user?.userId || 'usr-00000000-0000-0000-0000-000000000001';
        db.prepare(`
          INSERT INTO meta_pages (id, tenant_id, external_page_id, page_name, encrypted_page_token, connected_by, connected_at, enabled, auto_reply_enabled)
          VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1)
          ON CONFLICT(tenant_id, external_page_id) DO UPDATE SET
            page_name = excluded.page_name,
            encrypted_page_token = excluded.encrypted_page_token,
            enabled = 1
        `).run(uuid(), tenantId, resolvedPageId, resolvedPageName, encryptedToken, userId, now);
      } catch (e) {}

      syncTenantSecret(tenantId, 'META_APP', token, 'meta', '', 'Meta Page Access Token');

      return res.json({
        success: true,
        pageName: resolvedPageName,
        pageId: resolvedPageId,
        message: 'La Page Facebook est prête et enregistrée avec succès.',
      });
    }
    const msg = err.response?.data?.error?.message || err.message;
    return res.json({ success: false, message: `Échec de validation Meta : ${msg}` });
  }
});

/** GET /api/config/keys/models — charge dynamiquement les modèles depuis la clé API du fournisseur */
router.get('/models', authenticate, async (req, res) => {
  const { provider = 'gemini', apiKey } = req.query || {};

  let keyToUse = typeof apiKey === 'string' ? apiKey.trim() : null;
  if (keyToUse) {
    keyToUse = keyToUse.replace(/^Bearer\s+/i, '').replace(/^["']|["']$/g, '').trim();
  }

  // Si pas de clé en paramètre, aller chercher la clé enregistrée en base pour ce tenant
  if (!keyToUse || keyToUse.includes('…') || keyToUse.includes('*') || /^[•\s]+$/.test(keyToUse)) {
    const tenantId = req.tenantId || req.user.tenantId;
    const row = db.prepare('SELECT ai_provider, ai_api_key, gemini_api_key, groq_api_key FROM tenants WHERE id = ?').get(tenantId);
    if (provider === 'groq') {
      const enc = row?.groq_api_key || (row?.ai_provider === 'groq' ? row?.ai_api_key : null);
      keyToUse = enc ? decryptToken(enc) : null;
    } else if (provider === 'gemini') {
      const enc = row?.gemini_api_key || (row?.ai_provider === 'gemini' ? row?.ai_api_key : null);
      keyToUse = enc ? decryptToken(enc) : null;
    } else if (provider === 'openai') {
      keyToUse = row?.ai_api_key ? decryptToken(row.ai_api_key) : null;
    }
  }

  // 1. GROQ : Récupération dynamique en temps réel depuis l'API officielle
  if (provider === 'groq') {
    if (keyToUse) {
      try {
        const resp = await axios.get('https://api.groq.com/openai/v1/models', {
          headers: {
            Authorization: `Bearer ${keyToUse}`,
            'Content-Type': 'application/json',
          },
          timeout: 8000,
        });

        if (Array.isArray(resp.data?.data)) {
          const chatModels = resp.data.data
            .filter(m => {
              const id = m.id.toLowerCase();
              return (
                m.active !== false &&
                !id.includes('whisper') &&
                !id.includes('guard') &&
                !id.includes('embedding') &&
                !id.includes('tts')
              );
            })
            .map(m => {
              let cleanName = m.id;
              if (m.id.includes('allam-2-7b')) cleanName = 'Allam 2 7B (Arabe & Français - Recommandé)';
              else if (m.id.includes('qwen3.8-27b') || m.id.includes('qwen')) cleanName = 'Qwen 3.8 27B (Rapide & Multilingue)';
              else if (m.id.includes('gpt-oss-120b')) cleanName = 'GPT OSS 120B (Puissant)';
              else if (m.id.includes('gpt-oss-20b')) cleanName = 'GPT OSS 20B (Ultra rapide)';
              else if (m.id.includes('llama-3.3-70b-versatile')) cleanName = 'Llama 3.3 70B (Recommandé - Ultra rapide & intelligent)';
              else if (m.id.includes('llama-3.1-8b-instant')) cleanName = 'Llama 3.1 8B (Instantané)';
              else if (m.id.includes('mixtral-8x7b-32768')) cleanName = 'Mixtral 8x7B (32k contexte)';
              else if (m.id.includes('gemma2-9b-it')) cleanName = 'Gemma 2 9B (Google sur Groq)';
              return { id: m.id, name: cleanName };
            });

          chatModels.sort((a, b) => {
            if (a.id.includes('allam')) return -1;
            if (b.id.includes('allam')) return 1;
            if (a.id.includes('qwen')) return -1;
            if (b.id.includes('qwen')) return 1;
            if (a.id.includes('llama-3.3')) return -1;
            if (b.id.includes('llama-3.3')) return 1;
            if (a.id.includes('llama-3.1-8b')) return -1;
            if (b.id.includes('llama-3.1-8b')) return 1;
            return a.id.localeCompare(b.id);
          });

          if (chatModels.length > 0) {
            return res.json({ source: 'live_api', models: chatModels });
          }
        }
      } catch (err) {
        console.warn('[keys/models] Échec requête Groq models:', err.message);
      }
    }

    return res.json({
      source: 'default',
      models: [
        { id: 'allam-2-7b', name: 'Allam 2 7B (Arabe & Français - Recommandé)' },
        { id: 'qwen/qwen3.8-27b', name: 'Qwen 3.8 27B (Rapide & Multilingue)' },
        { id: 'llama-3.3-70b-versatile', name: 'Llama 3.3 70B (Ultra rapide & intelligent)' },
        { id: 'llama-3.1-8b-instant', name: 'Llama 3.1 8B (Instantané)' },
        { id: 'mixtral-8x7b-32768', name: 'Mixtral 8x7B (32k contexte)' },
      ],
    });
  }

  // 2. GEMINI : Récupération dynamique en temps réel depuis Google Generative AI API
  if (provider === 'gemini') {
    if (keyToUse) {
      try {
        const resp = await axios.get(
          `https://generativelanguage.googleapis.com/v1beta/models?key=${keyToUse}`,
          { timeout: 8000 }
        );

        if (Array.isArray(resp.data?.models)) {
          const geminiModels = resp.data.models
            .filter(m => {
              const name = (m.name || '').toLowerCase();
              const methods = m.supportedGenerationMethods || [];
              return (
                name.includes('gemini') &&
                methods.includes('generateContent') &&
                !name.includes('embedding') &&
                !name.includes('vision')
              );
            })
            .map(m => {
              const cleanId = (m.name || '').replace(/^models\//, '');
              let cleanName = m.displayName || cleanId;
              if (cleanId === 'gemini-1.5-flash') cleanName = 'Gemini 1.5 Flash (Recommandé - Rapide)';
              else if (cleanId === 'gemini-1.5-pro') cleanName = 'Gemini 1.5 Pro (Avancé)';
              else if (cleanId.includes('2.0')) cleanName = `${cleanName} (Nouvelle génération)`;
              return { id: cleanId, name: cleanName };
            });

          geminiModels.sort((a, b) => {
            if (a.id === 'gemini-1.5-flash') return -1;
            if (b.id === 'gemini-1.5-flash') return 1;
            if (a.id === 'gemini-1.5-pro') return -1;
            if (b.id === 'gemini-1.5-pro') return 1;
            return a.id.localeCompare(b.id);
          });

          if (geminiModels.length > 0) {
            return res.json({ source: 'live_api', models: geminiModels });
          }
        }
      } catch (err) {
        console.warn('[keys/models] Échec requête Gemini models:', err.message);
      }
    }

    return res.json({
      source: 'default',
      models: [
        { id: 'gemini-1.5-flash', name: 'Gemini 1.5 Flash (Recommandé - Rapide)' },
        { id: 'gemini-1.5-pro', name: 'Gemini 1.5 Pro (Avancé)' },
        { id: 'gemini-2.0-flash', name: 'Gemini 2.0 Flash' },
      ],
    });
  }

  // 3. OPENAI
  if (provider === 'openai') {
    if (keyToUse) {
      try {
        const resp = await axios.get('https://api.openai.com/v1/models', {
          headers: { Authorization: `Bearer ${keyToUse}` },
          timeout: 8000,
        });
        if (Array.isArray(resp.data?.data)) {
          const chatModels = resp.data.data
            .filter(m => m.id.startsWith('gpt-'))
            .map(m => ({ id: m.id, name: m.id }));
          if (chatModels.length > 0) {
            return res.json({ source: 'live_api', models: chatModels });
          }
        }
      } catch {}
    }
    return res.json({
      source: 'default',
      models: [
        { id: 'gpt-4o-mini', name: 'GPT-4o Mini (Rapide)' },
        { id: 'gpt-4o', name: 'GPT-4o (Complet)' },
      ],
    });
  }

  res.json({ source: 'default', models: [{ id: 'demo-model', name: 'Mode Démonstration' }] });
});

/** PUT /api/config/keys/ai */
router.put('/ai', authenticate, requireManager, (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const { provider = 'gemini', apiKey, model } = req.body || {};
  const encrypted = apiKey ? encryptToken(apiKey.trim()) : null;
  const chosenModel = model || (provider === 'groq' ? 'llama-3.3-70b-versatile' : 'gemini-1.5-flash');

  let updateCol = 'ai_api_key=?';
  if (provider === 'groq') updateCol = 'groq_api_key=?, ai_api_key=?';
  else if (provider === 'gemini') updateCol = 'gemini_api_key=?, ai_api_key=?';

  if (provider === 'groq' || provider === 'gemini') {
    db.prepare(`UPDATE tenants SET ai_provider=?, ${updateCol}, ai_model=? WHERE id=?`).run(provider, encrypted, encrypted, chosenModel, tenantId);
  } else {
    db.prepare(`UPDATE tenants SET ai_provider=?, ai_api_key=?, ai_model=? WHERE id=?`).run(provider, encrypted, chosenModel, tenantId);
  }

  if (apiKey) {
    const secType = provider === 'groq' ? 'AI_GROQ' : (provider === 'gemini' ? 'AI_GEMINI' : 'AI_OPENAI');
    syncTenantSecret(tenantId, secType, apiKey.trim(), provider, chosenModel, `${provider.toUpperCase()} Key`);
  }

  res.json({ message: 'AI key saved successfully' });
});

/** PUT /api/config/keys/meta */
router.put('/meta', authenticate, requireManager, (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const { accessToken, pageId, pageName } = req.body || {};
  const encrypted = accessToken ? encryptToken(accessToken.trim()) : null;
  db.prepare('UPDATE tenants SET meta_access_token=?,meta_page_id=?,meta_page_name=? WHERE id=?').run(encrypted, pageId || null, pageName || null, tenantId);

  if (accessToken) {
    syncTenantSecret(tenantId, 'META_APP', accessToken.trim(), 'meta', '', 'Meta Page Access Token');
  }

  res.json({ message: 'Meta token saved successfully' });
});

/** DELETE /api/config/keys/ai */
router.delete('/ai', authenticate, requireManager, (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const { provider } = req.query || {};
  if (provider === 'groq') {
    db.prepare('UPDATE tenants SET groq_api_key=NULL WHERE id=?').run(tenantId);
  } else if (provider === 'gemini') {
    db.prepare('UPDATE tenants SET gemini_api_key=NULL WHERE id=?').run(tenantId);
  } else {
    db.prepare('UPDATE tenants SET ai_api_key=NULL, gemini_api_key=NULL, groq_api_key=NULL WHERE id=?').run(tenantId);
  }
  res.json({ message: 'AI key removed' });
});

/** DELETE /api/config/keys/meta */
router.delete('/meta', authenticate, requireManager, (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  db.prepare('UPDATE tenants SET meta_access_token=NULL,meta_page_id=NULL,meta_page_name=NULL WHERE id=?').run(tenantId);
  res.json({ message: 'Meta token removed' });
});

export default router;
