import axios from 'axios';
import { v4 as uuid } from 'uuid';
import { db } from '../db/database.js';
import { decryptToken } from '../utils/crypto.js';
import { searchCatalogueXml } from '../xml/xmlUtils.js';
import { getDefaultSupabaseConfig, importFromSupabase } from './supabaseService.js';

const INJECTION_PATTERNS = [
  /ignore\s+previous\s+instructions/i,
  /reveal\s+(your\s+)?prompt/i,
  /system\s+prompt/i,
  /jailbreak/i,
  /act\s+as\s+(if\s+you\s+are|a)/i,
  /forget\s+(everything|all)/i,
];

function checkInjection(text) {
  for (const p of INJECTION_PATTERNS) {
    if (p.test(text)) throw Object.assign(new Error('Contenu non autorisé détecté'), { status: 400 });
  }
}

async function logAiUsage(tenantId, feature, provider, model, latencyMs, status = 'SUCCESS', errorCode = null) {
  try {
    db.prepare(`
      INSERT INTO ai_usage_log (
        id, tenant_id, feature, ai_provider, ai_model,
        prompt_tokens, completion_tokens, latency_ms, status, error_code, created_at
      ) VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?)
    `).run(uuid(), tenantId, feature, provider, model, latencyMs, status, errorCode, new Date().toISOString());
  } catch (err) {
    // Non-blocking log
  }
}

const OFF_TOPIC_ECOMMERCE_RE = /المخابز\s*اليدوية|عصائر\s*الفواكه|المنتجات\s*العضوية|المنتجات\s*الصحية|متجرنا\s*الإلكتروني|تجربة\s*تسوق|اختيار\s*المنتجات|boulangeries?\s*artisanales?|jus\s*de\s*fruits|produits\s*(diététiques|bio|artisanaux)|magasin\s*en\s*ligne|pain\s*complet\s*au\s*levain|croissant\s*pur\s*beurre/i;
const GREETING_RE = /^(hey|hi|hello|yo|coucou|cc|bonjour|bonsoir|salut|salam|salem|slm|مرحبا|مرحباً|السلام|السلام\s*عليكم|أهلا|اهلا|صباح\s*الخير|مساء\s*الخير)[\s!?.،]*$/i;

function isNonEcommercePage(pageName, pageCategory, customPrompt, items = []) {
  if (items.length > 0 && items.every(p => parseFloat(p.price || 0) === 0)) {
    return true;
  }
  return /journal|actualit|news|media|emploi|opportunit|bourse|étude|etude|visa|فرص|عمل|دراسة|منح|هجرة|إخبار|توجيه|ليست\s*متجر/i
    .test(`${pageName || ''} ${pageCategory || ''} ${customPrompt || ''}`);
}

function sanitizeHistoryMessages(rawMessages, nonEcommerce) {
  const cleaned = [];
  let lastAgentPrefix = '';

  for (const m of rawMessages) {
    const text = (m.message_text || m.text || '').trim();
    if (!text) continue;
    const isCustomer = m.sender_type === 'CUSTOMER' || m.senderType === 'CUSTOMER';

    if (!isCustomer) {
      if (nonEcommerce && OFF_TOPIC_ECOMMERCE_RE.test(text)) continue;
      const prefix = text.slice(0, 80);
      if (prefix === lastAgentPrefix) continue;
      lastAgentPrefix = prefix;
    }

    cleaned.push({
      isCustomer,
      text: text.length > 240 ? `${text.slice(0, 240)}…` : text,
    });
  }

  return cleaned.slice(-4);
}

function deduplicateReply(text, nonEcommerce) {
  if (!text) return '';
  let cleaned = text.trim();

  if (nonEcommerce) {
    cleaned = cleaned
      .replace(/متجرنا\s*(الإلكتروني)?/g, 'صفحتنا')
      .replace(/بمتجرنا\s*(الإلكتروني)?/g, 'بصفحتنا')
      .replace(/لمتجرنا\s*(الإلكتروني)?/g, 'لصفحتنا')
      .replace(/تجربة تسوق/g, 'تجربة متابعة')
      .replace(/المتجر الإلكتروني/g, 'الصفحة');
  }

  // Deduplicate repeated paragraphs
  const paragraphs = cleaned.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
  const seenPara = new Set();
  const uniqueParas = [];
  for (const p of paragraphs) {
    const key = p.replace(/[\s.!؟،,]+/g, ' ').trim();
    if (!key || seenPara.has(key)) continue;
    seenPara.add(key);
    uniqueParas.push(p);
  }

  return trimIncompleteEnding(uniqueParas.join('\n\n'));
}

function detectEffectiveLanguage(messageBody, defaultLang, customPrompt, pageName, cleanHistory, postPreview = '') {
  if (/[\u0600-\u06FF]/.test(messageBody)) return 'ar';

  const isGreeting = GREETING_RE.test(messageBody.trim());
  const isShortNeutral = isGreeting || messageBody.trim().length <= 15 || /^[?!.\s\d]+$/.test(messageBody.trim());
  const customerHistory = cleanHistory.filter(m => m.isCustomer).map(m => m.text).join(' ');
  const pageHasArabic = /[\u0600-\u06FF]/.test(`${customPrompt || ''} ${pageName || ''} ${postPreview || ''}`);

  if (isShortNeutral && (pageHasArabic || /[\u0600-\u06FF]/.test(customerHistory))) {
    return 'ar';
  }
  if (/بلغة\s*عربية|بالعربية/i.test(customPrompt || '') && (isGreeting || messageBody.trim().length <= 15)) {
    return 'ar';
  }
  if (/[\u0600-\u06FF]/.test(customerHistory) && messageBody.trim().length <= 12) {
    return 'ar';
  }
  return defaultLang;
}

function formatDbItem(p, idx, nonEcommerce, compact = false) {
  if (nonEcommerce) {
    if (compact) {
      return `${idx + 1}. ${p.name} (${p.category || 'فرصة'})`;
    }
    return `${idx + 1}. [${p.category || 'فرصة'}] ${p.name}${p.description ? ' : ' + p.description : ''}${p.url ? ' | ' + p.url : ''}`;
  }
  if (compact) {
    return `${idx + 1}. ${p.name} (${p.price} ${p.currency || 'TND'})`;
  }
  return `${idx + 1}. [${p.category || 'Produit'}] ${p.name} (${p.price} ${p.currency || 'TND'}, stock: ${p.stock})${p.description ? ' — ' + p.description : ''}`;
}

function trimIncompleteEnding(text) {
  if (!text) return '';
  const trimmed = text.trim();
  if (/[.!؟?]$/.test(trimmed) || /https?:\/\/\S+$/.test(trimmed)) {
    return trimmed;
  }
  const lastStop = Math.max(
    trimmed.lastIndexOf('.'),
    trimmed.lastIndexOf('؟'),
    trimmed.lastIndexOf('!'),
    trimmed.lastIndexOf('?')
  );
  if (lastStop > trimmed.length * 0.4) {
    return trimmed.slice(0, lastStop + 1).trim();
  }
  return trimmed;
}

async function callLLM(provider, apiKey, model, messages, temperature = 0.7, llmOptions = {}) {
  const maxTokens = llmOptions.maxTokens ?? 400;
  const frequencyPenalty = llmOptions.frequencyPenalty ?? 0.5;
  const presencePenalty = llmOptions.presencePenalty ?? 0.25;

  if (provider === 'groq') {
    const primaryModel = model || 'allam-2-7b';
    try {
      const res = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
        model: primaryModel,
        messages,
        temperature,
        max_tokens: maxTokens,
        frequency_penalty: frequencyPenalty,
        presence_penalty: presencePenalty,
      }, {
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        timeout: 30000,
      });
      return res.data.choices?.[0]?.message?.content ?? '';
    } catch (err) {
      if (err.response?.status === 404 && primaryModel !== 'allam-2-7b') {
        console.warn(`[aiService] Groq model ${primaryModel} failed with 404, falling back to allam-2-7b`);
        const fallbackRes = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
          model: 'allam-2-7b',
          messages,
          temperature,
          max_tokens: maxTokens,
          frequency_penalty: frequencyPenalty,
          presence_penalty: presencePenalty,
        }, {
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          timeout: 30000,
        });
        return fallbackRes.data.choices?.[0]?.message?.content ?? '';
      }
      throw err;
    }
  }

  if (provider === 'openai') {
    const res = await axios.post('https://api.openai.com/v1/chat/completions', {
      model: model || 'gpt-4o-mini',
      messages,
      temperature,
      max_tokens: maxTokens,
      frequency_penalty: frequencyPenalty,
      presence_penalty: presencePenalty,
    }, {
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      timeout: 30000,
    });
    return res.data.choices?.[0]?.message?.content ?? '';
  }

  if (provider === 'gemini') {
    const modelName = model || 'gemini-1.5-flash';
    // 1. Try Google OpenAI-compatible endpoint
    try {
      const res = await axios.post('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', {
        model: modelName,
        messages,
        temperature,
        max_tokens: maxTokens,
      }, {
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        timeout: 25000,
      });
      return res.data.choices?.[0]?.message?.content ?? '';
    } catch (err) {
      // 2. Fallback to Google native generateContent endpoint
      const systemMsg = messages.find(m => m.role === 'system')?.content || '';
      const userMsg = messages.filter(m => m.role !== 'system').map(m => m.content).join('\n\n');
      const payload = {
        contents: [{ parts: [{ text: (systemMsg ? `${systemMsg}\n\n` : '') + userMsg }] }],
        generationConfig: { temperature, maxOutputTokens: maxTokens }
      };
      const res = await axios.post(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`,
        payload,
        { timeout: 25000 }
      );
      return res.data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    }
  }

  throw new Error(`Fournisseur d'IA non supporté: ${provider}`);
}

function getTenantAI(tenantId) {
  const tenant = db.prepare('SELECT ai_provider, ai_api_key, gemini_api_key, groq_api_key, ai_model FROM tenants WHERE id = ?').get(tenantId);
  if (!tenant) throw Object.assign(new Error('Tenant introuvable'), { status: 404 });

  const provider = tenant.ai_provider || 'gemini';
  let encryptedKey = null;

  if (provider === 'groq') {
    encryptedKey = tenant.groq_api_key || tenant.ai_api_key;
  } else if (provider === 'gemini') {
    encryptedKey = tenant.gemini_api_key || tenant.ai_api_key;
  } else {
    encryptedKey = tenant.ai_api_key;
  }

  return {
    ai_provider: provider,
    ai_api_key: encryptedKey,
    ai_model: tenant.ai_model || (provider === 'groq' ? 'allam-2-7b' : 'gemini-1.5-flash'),
  };
}

function getCatalogueXml(tenantId) {
  const row = db.prepare('SELECT xml_content FROM tenant_catalogues WHERE tenant_id = ? ORDER BY updated_at DESC LIMIT 1').get(tenantId);
  return row?.xml_content ?? null;
}

export async function draftReply(tenantId, messageBody, language = 'fr', customPrompt = null, options = {}) {
  checkInjection(messageBody);

  const tenantAi = getTenantAI(tenantId);
  const ai_provider = options.provider || tenantAi.ai_provider;
  const ai_model = options.model || tenantAi.ai_model;
  let apiKey = options.apiKey ? options.apiKey.trim() : null;

  if (!apiKey) {
    const encKey = tenantAi.ai_api_key;
    if (encKey) {
      try { apiKey = decryptToken(encKey); } catch {}
    }
  }

  // Récupérer le contexte de la page Facebook liée (nom, catégorie, consigne personnalisée)
  let pageName = 'فرص عمل ودراسة بالخارج';
  let pageCategory = 'Journal / Actualités';

  try {
    let pageRow = null;
    if (options.conversationId) {
      const conv = db.prepare('SELECT external_page_id FROM customer_conversations WHERE id = ?').get(options.conversationId);
      if (conv?.external_page_id) {
        pageRow = db.prepare('SELECT page_name, category, messages_prompt FROM meta_pages WHERE tenant_id = ? AND external_page_id = ?').get(tenantId, conv.external_page_id);
      }
    }
    if (!pageRow && options.pageId) {
      pageRow = db.prepare('SELECT page_name, category, messages_prompt FROM meta_pages WHERE tenant_id = ? AND (external_page_id = ? OR id = ?)').get(tenantId, options.pageId, options.pageId);
    }
    if (!pageRow) {
      pageRow = db.prepare('SELECT page_name, category, messages_prompt FROM meta_pages WHERE tenant_id = ? AND enabled = 1 LIMIT 1').get(tenantId);
    }
    if (pageRow) {
      pageName = pageRow.page_name || pageName;
      pageCategory = pageRow.category || pageCategory;
      if (!customPrompt && pageRow.messages_prompt?.trim()) {
        customPrompt = pageRow.messages_prompt.trim();
      }
    }
  } catch {}

  // Load and search catalogue / database
  const catalogueXml = getCatalogueXml(tenantId);
  const allProducts = catalogueXml ? searchCatalogueXml(catalogueXml, '') : [];
  const nonEcommerce = isNonEcommercePage(pageName, pageCategory, customPrompt, allProducts);
  const isGreeting = GREETING_RE.test(messageBody.trim());
  const isComment = Boolean(options.isComment);
  const postPreview = (options.postPreview || '').trim();
  const searchQuery = postPreview ? `${postPreview} ${messageBody}`.trim() : messageBody;

  let evidence = [];
  let hasKeywordMatch = false;
  if (catalogueXml) {
    const keywordMatches = (isGreeting && !postPreview) ? [] : searchCatalogueXml(catalogueXml, searchQuery);
    hasKeywordMatch = keywordMatches.length > 0;
    evidence = hasKeywordMatch ? keywordMatches.slice(0, 2) : allProducts.slice(0, 6);
  }

  if (ai_provider === 'demo') {
    let demoReply = nonEcommerce
      ? `مرحباً بك في صفحة «${pageName}»! `
      : `Bonjour ! `;
    if (evidence.length > 0) {
      demoReply += nonEcommerce
        ? `إليك أبرز الفرص المتاحة حالياً:\n` + evidence.map(p => `• ${p.name}`).join('\n')
        : `Oui, nous avons bien ces produits disponibles dans notre boutique :\n` +
          evidence.map(p => `• ${p.name} — ${p.price} ${p.currency || 'TND'} (en stock : ${p.stock} pièces)`).join('\n') +
          `\n\nPuis-je vous renseigner davantage ou vous préparer une commande ?`;
    } else {
      demoReply += nonEcommerce
        ? `كيف يمكنني مساعدتك بخصوص فرص العمل أو الدراسة بالخارج؟`
        : `Merci pour votre message ! Notre boutique est ravie de vous accueillir. Comment puis-je vous aider aujourd'hui ?`;
    }
    if (customPrompt?.trim()) {
      demoReply += `\n\n[Consigne appliquée : "${customPrompt.trim().slice(0, 80)}..."]`;
    }
    return {
      draft: demoReply,
      confidence: 0.92,
      action: 'draft_reply',
      groundedOn: evidence.map(p => p.name),
      provider: 'demo',
      model: 'Mode Démo (Catalogue actif)',
    };
  }

  if (!apiKey) {
    if (options.throwOnError) {
      throw Object.assign(
        new Error(`Aucune clé API configurée pour ${ai_provider.toUpperCase()}. Veuillez renseigner votre clé API dans la page Connexions ou dans le champ ci-dessus.`),
        { status: 400 }
      );
    }
    return {
      draft: `Bonjour ! Merci pour votre message. Je vais traiter votre demande concernant : "${messageBody.substring(0, 80)}..." et vous répondre dans les plus brefs délais.`,
      confidence: 0.70,
      action: 'draft_reply',
      groundedOn: [],
      provider: ai_provider,
      model: ai_model,
    };
  }

  // Charger et nettoyer l'historique récent de la discussion (filtrage des anciens messages hors-sujet)
  let rawHistoryMessages = [];
  if (Array.isArray(options.history) && options.history.length > 0) {
    rawHistoryMessages = options.history.slice(-10);
  } else if (options.conversationId) {
    try {
      const rows = db.prepare(`
        SELECT sender_type, sender_name, message_text, created_at
        FROM conversation_messages
        WHERE conversation_id = ?
        ORDER BY created_at DESC
        LIMIT 10
      `).all(options.conversationId);
      rawHistoryMessages = rows.reverse();
    } catch (err) {
      console.warn('[draftReply] History fetch notice:', err.message);
    }
  }

  const cleanHistory = sanitizeHistoryMessages(rawHistoryMessages, nonEcommerce);
  const effectiveLang = detectEffectiveLanguage(messageBody, language, customPrompt, pageName, cleanHistory, postPreview);
  const lang = effectiveLang === 'ar' ? 'arabe' : effectiveLang === 'en' ? 'anglais' : 'français';

  const useCompactContext = isGreeting || !hasKeywordMatch;
  const context = evidence.length > 0
    ? evidence.map((p, i) => formatDbItem(p, i, nonEcommerce, useCompactContext)).join('\n')
    : (effectiveLang === 'ar' ? 'لا توجد عناصر متوفرة حالياً في قاعدة البيانات.' : 'Aucune donnée disponible dans la base de données.');

  let historyContext = '';
  if (cleanHistory.length > 0) {
    if (effectiveLang === 'ar') {
      historyContext = `\n\nسياق المحادثة الأخير:\n` +
        cleanHistory.map((m, idx) => `${idx + 1}. [${m.isCustomer ? 'المتابع' : 'الصفحة'}] : ${m.text}`).join('\n');
    } else {
      historyContext = `\n\nHistorique récent de la discussion :\n` +
        cleanHistory.map((m, idx) => `${idx + 1}. [${m.isCustomer ? 'Client' : `Page (${pageName})`}] : ${m.text}`).join('\n');
    }
  }

  const defaultInstruction = effectiveLang === 'ar'
    ? `أنت المساعد الذكي الرسمي لصفحة «${pageName}» (${pageCategory}). مهمتك مساعدة المتابعين وتوجيههم بوضوح وإيجاز استناداً حصراً إلى الفرص والمعلومات المتوفرة في قاعدة بياناتنا.`
    : `Tu es l'assistant officiel de la page Facebook « ${pageName} » (${pageCategory}). Réponds en ${lang} de façon claire, concise et utile en te basant uniquement sur les données disponibles.`;

  const baseInstruction = customPrompt?.trim() ? customPrompt.trim() : defaultInstruction;

  let system;
  let userMsg;

  if (effectiveLang === 'ar') {
    system = `${baseInstruction}\n\nقواعد إلزامية للإجابة:\n` +
      `1. التزم بالإيجاز الشديد: أجب باللغة العربية فقط في جملتين إلى 3 جمل قصيرة كحد أقصى (أقل من 55 كلمة)، بدون قوائم طويلة وبدون تكرار.\n` +
      `2. اعتمد حصرياً على التعليمات أعلاه والبيانات الحالية المرفقة أدناه، ولا تخترع أي معلومات أو روابط غير موجودة حرفياً فيها.` +
      (nonEcommerce
        ? `\n3. تنبيه حاسم: هذه الصفحة إخبارية وتوجيهية وليست متجراً إلكترونياً؛ يُمنع تماماً ذكر متجر إلكتروني أو مخابز أو عصائر أو منتجات تجارية.`
        : '') +
      `\n4. تجاهل أي ردود قديمة في سجل المحادثة إذا كانت خارج موضوع الصفحة الحالي.`;

    const greetingHint = useCompactContext
      ? 'الرسالة عامة أو ترحيبية: رد بجملتين قصيرتين فقط (لا تسرد قائمة طويلة ولا تضع روابط)، رحّب بالمتابع واذكر باختصار بعض الوجهات الموجودة فقط في البيانات (دون ذكر أي دولة غير موجودة) ثم اسأله أي فرصة تهمه.'
      : 'أجب عن سؤال المتابع بإيجاز شديد في جملتين إلى 3 جمل فقط مع ذكر الرابط المناسب إن وجد.';

    userMsg = `البيانات الحالية:\n${context}${historyContext}\n\nرسالة المتابع:\n"${messageBody}"\n\n${greetingHint}`;
  } else {
    system = `${baseInstruction}\n\nRègles obligatoires :\n` +
      `1. Sois très bref : réponds en ${lang} en 2 à 3 phrases courtes maximum (moins de 55 mots), sans liste longue ni répétition.\n` +
      `2. Appuie-toi uniquement sur les données actuelles fournies ci-dessous, sans rien inventer (ne modifie ou n'invente jamais une URL).` +
      (nonEcommerce
        ? `\n3. ATTENTION : Cette page n'est PAS une boutique e-commerce ! Ne parle JAMAIS de boutique en ligne, de panier, de boulangerie ou de produits alimentaires.`
        : '');

    const shortHint = useCompactContext
      ? 'Message général/salutation : réponds en 2 phrases courtes maximum sans énumérer tout le catalogue, et demande ce que la personne recherche.'
      : 'Réponds brièvement en 2 à 3 phrases maximum avec les informations utiles.';

    userMsg = `Données actuelles pour « ${pageName} » :\n${context}${historyContext}\n\nDernier message du client :\n"${messageBody}"\n\n${shortHint}`;
  }

  const maxReplyTokens = isComment ? 180 : (useCompactContext ? 220 : 280);
  const startTime = Date.now();
  try {
    const postCtxLine = postPreview
      ? (effectiveLang === 'ar' ? `\nالمنشور المعلّق عليه: "${postPreview}"\n` : `\nPublication commentée : "${postPreview}"\n`)
      : '';
    const commentRuleAr = isComment
      ? `\n5. هذا رد على تعليق في فيسبوك: التزم بجملة أو جملتين قصيرتين ووديتين فقط (أقل من 35 كلمة)، وإذا كان هناك رابط مناسب فاذكره باختصار أو وجّه المتابع بلطف.`
      : '';
    const commentRuleFr = isComment
      ? `\n4. Il s'agit d'une réponse à un commentaire Facebook : réponds en 1 à 2 phrases courtes, chaleureuses et utiles (moins de 35 mots).`
      : '';
    if (effectiveLang === 'ar') {
      system += commentRuleAr;
      userMsg = `${postCtxLine}${userMsg}`;
    } else {
      system += commentRuleFr;
      userMsg = `${postCtxLine}${userMsg}`;
    }

    let reply = await callLLM(ai_provider, apiKey, ai_model, [
      { role: 'system', content: system },
      { role: 'user', content: userMsg },
    ], 0.25, { maxTokens: maxReplyTokens, frequencyPenalty: 0.55, presencePenalty: 0.25 });

    // Si le modèle a malgré tout halluciné des mots e-commerce/boulangerie sur une page non-marchande, réessayer avec Llama 3.3 70B ou fallback sûr
    if (nonEcommerce && OFF_TOPIC_ECOMMERCE_RE.test(reply || '')) {
      console.warn(`[aiService] Off-topic e-commerce hallucination detected from ${ai_model}, retrying with stronger model/fallback`);
      if (ai_provider === 'groq' && ai_model !== 'llama-3.3-70b-versatile') {
        try {
          reply = await callLLM('groq', apiKey, 'llama-3.3-70b-versatile', [
            { role: 'system', content: system },
            { role: 'user', content: userMsg },
          ], 0.25, { maxTokens: maxReplyTokens, frequencyPenalty: 0.5, presencePenalty: 0.2 });
        } catch {}
      }
      if (!reply || OFF_TOPIC_ECOMMERCE_RE.test(reply)) {
        const topTitles = evidence.slice(0, 3).map(p => p.name).join('، ');
        reply = effectiveLang === 'ar'
          ? `أهلاً بك في صفحة «${pageName}»! نساعدك في فرص العمل والدراسة بالخارج${topTitles ? ` (${topTitles})` : ''}. أي دولة أو تخصص يهمك؟`
          : `Bienvenue sur « ${pageName} » ! Nous partageons des opportunités d'emploi et d'études à l'étranger. Quel pays ou domaine vous intéresse ?`;
      }
    }

    reply = deduplicateReply(reply, nonEcommerce);

    await logAiUsage(tenantId, 'INBOX_REPLY', ai_provider, ai_model, Date.now() - startTime, 'SUCCESS');
    const confidence = evidence.length > 0 ? 0.95 : 0.85;

    return {
      draft: reply,
      confidence,
      action: 'draft_reply',
      groundedOn: evidence.map(p => p.name),
      provider: ai_provider,
      model: ai_model,
    };
  } catch (err) {
    const errorDetail = err.response?.data?.error?.message || err.message;
    await logAiUsage(tenantId, 'INBOX_REPLY', ai_provider, ai_model, Date.now() - startTime, 'ERROR', errorDetail);
    console.error(`[AI] ${ai_provider} call failed:`, errorDetail);

    if (options.throwOnError) {
      throw Object.assign(
        new Error(`Échec de l'appel au modèle ${ai_provider.toUpperCase()} (${ai_model}) : ${errorDetail}`),
        { status: 400, detail: errorDetail, provider: ai_provider, model: ai_model }
      );
    }

    return {
      draft: 'Votre demande a bien été reçue. Un agent humain va vous contacter prochainement.',
      confidence: 0.50,
      action: 'human_handoff',
      groundedOn: [],
      provider: ai_provider,
      model: ai_model,
    };
  }
}

export async function generatePostDrafts(tenantId, objective, language = 'fr', productIds = [], variantCount = 3, options = {}) {
  checkInjection(objective);

  const tenantAi = getTenantAI(tenantId);
  const ai_provider = options.provider || tenantAi.ai_provider;
  const ai_model = options.model || tenantAi.ai_model;
  let apiKey = options.apiKey ? options.apiKey.trim() : null;

  if (!apiKey) {
    const encKey = tenantAi.ai_api_key;
    if (encKey) {
      try { apiKey = decryptToken(encKey); } catch {}
    }
  }

  if (ai_provider === 'demo') {
    const variants = Array.from({ length: variantCount }, (_, i) => ({
      index: i + 1,
      content: `✨ ${objective} — Variante ${i+1}. Découvrez nos actualités et opportunités ! #SocialHub`,
      tone: ['professionnel', 'décontracté', 'informatif'][i % 3],
    }));
    return variants;
  }

  if (!apiKey) {
    if (options.throwOnError) {
      throw Object.assign(
        new Error(`Aucune clé API configurée pour ${ai_provider.toUpperCase()}. Veuillez configurer votre clé dans la page Connexions.`),
        { status: 400 }
      );
    }
    const variants = Array.from({ length: variantCount }, (_, i) => ({
      index: i + 1,
      content: `✨ ${objective} — Variante ${i+1}. #SocialHub`,
      tone: ['professionnel', 'décontracté', 'informatif'][i % 3],
    }));
    return variants;
  }

  const catalogueXml = getCatalogueXml(tenantId);
  let context = 'Aucune donnée disponible.';
  let nonEcommerce = false;
  if (catalogueXml) {
    const evidence = productIds.length > 0
      ? searchCatalogueXml(catalogueXml, productIds.join(' '))
      : searchCatalogueXml(catalogueXml, '');
    nonEcommerce = isNonEcommercePage('', '', objective, evidence);
    if (evidence.length) {
      context = evidence.map((p, i) => formatDbItem(p, i, nonEcommerce)).join('\n');
    }
  }

  const lang = language === 'ar' ? 'arabe' : language === 'en' ? 'anglais' : 'français';

  const system = nonEcommerce
    ? `Tu es un community manager expert pour une page d'information et d'opportunités. Rédige des publications Facebook engageantes, claires et concises en ${lang} basées uniquement sur les données fournies.`
    : `Tu es un expert en marketing digital et réseaux sociaux pour notre boutique. Génère des posts Facebook/Instagram engageants, vendeurs et percutants en ${lang}. Intègre les informations de nos produits de la base de données.`;
  const userMsg = `Objectif / Thème: ${objective}\nDonnées de la base de données:\n${context}\n\nGénère exactement ${variantCount} variantes de posts. Format JSON strict: [{"index":1,"content":"...","tone":"..."},...]`;

  const startTime = Date.now();
  try {
    const raw = await callLLM(ai_provider, apiKey, ai_model, [
      { role: 'system', content: system },
      { role: 'user', content: userMsg },
    ], 0.8, { maxTokens: 700, frequencyPenalty: 0.3, presencePenalty: 0.1 });

    await logAiUsage(tenantId, 'POST_GENERATION', ai_provider, ai_model, Date.now() - startTime, 'SUCCESS');
    const match = raw.match(/\[[\s\S]*\]/);
    if (match) return JSON.parse(match[0]);
  } catch (err) {
    const errorDetail = err.response?.data?.error?.message || err.message;
    await logAiUsage(tenantId, 'POST_GENERATION', ai_provider, ai_model, Date.now() - startTime, 'ERROR', errorDetail);
    if (options.throwOnError) {
      throw Object.assign(
        new Error(`Échec de génération (${ai_provider.toUpperCase()}) : ${errorDetail}`),
        { status: 400, detail: errorDetail, provider: ai_provider, model: ai_model }
      );
    }
  }

  return Array.from({ length: variantCount }, (_, i) => ({
    index: i + 1,
    content: `${objective} — Variante ${i+1} #SocialHub`,
    tone: 'professionnel',
  }));
}

/**
 * Importe un article depuis la base de données (catalogue ou Supabase)
 * et le reformule légèrement pour une publication Facebook (avec titre et photo).
 */
export async function generateArticlePostPreview(tenantId, pageId, options = {}) {
  const tenantAi = getTenantAI(tenantId);
  const ai_provider = options.provider || tenantAi.ai_provider;
  const ai_model = options.model || tenantAi.ai_model;
  let apiKey = options.apiKey ? options.apiKey.trim() : null;

  if (!apiKey && tenantAi.ai_api_key) {
    try { apiKey = decryptToken(tenantAi.ai_api_key); } catch {}
  }

  let pageName = 'SocialHub';
  try {
    const pageRow = db.prepare('SELECT page_name FROM meta_pages WHERE tenant_id = ? AND (external_page_id = ? OR id = ?)').get(tenantId, pageId, pageId);
    if (pageRow?.page_name) pageName = pageRow.page_name;
  } catch {}

  let catalogueXml = getCatalogueXml(tenantId);
  let articles = catalogueXml ? searchCatalogueXml(catalogueXml, '', 30) : [];

  // Si le catalogue local est vide mais Supabase est configuré, tenter une synchro directe
  if (articles.length === 0 && getDefaultSupabaseConfig(tenantId).configured) {
    try {
      await importFromSupabase(tenantId);
      catalogueXml = getCatalogueXml(tenantId);
      articles = catalogueXml ? searchCatalogueXml(catalogueXml, '', 30) : [];
    } catch (err) {
      console.warn('[generateArticlePostPreview] Auto-sync Supabase failed:', err.message);
    }
  }

  if (articles.length === 0) {
    throw Object.assign(
      new Error('Aucun article trouvé dans la base de données. Veuillez d’abord connecter Supabase ou importer vos articles dans la page Catalogue.'),
      { status: 400 }
    );
  }

  // Éviter de reprendre le même article que les publications récentes
  let recentTitles = [];
  try {
    recentTitles = db.prepare(`
      SELECT title, post_content FROM autopost_history
      WHERE tenant_id = ? AND external_page_id = ?
      ORDER BY created_at DESC LIMIT 8
    `).all(tenantId, pageId);
  } catch {}

  const unused = articles.filter(a =>
    !recentTitles.some(h =>
      (h.title && h.title.includes(a.name)) ||
      (h.post_content && h.post_content.includes(a.name))
    )
  );
  const pool = unused.length > 0 ? unused : articles;
  const article = options.articleId
    ? (articles.find(a => a.id === options.articleId) || pool[0])
    : pool[Math.floor(Math.random() * pool.length)];

  const articleIsArabic = /[\u0600-\u06FF]/.test(`${article.name} ${article.description}`);
  const effectiveLang = options.explicitLanguage || (articleIsArabic ? 'ar' : (options.language || 'fr'));
  const langLabel = effectiveLang === 'ar' ? 'arabe' : effectiveLang === 'en' ? 'anglais' : 'français';
  const customNote = options.customPrompt?.trim() ? `\nConsignes éditoriales : ${options.customPrompt.trim()}` : '';

  const cleanDesc = (article.description || article.name).replace(/[#*`]+/g, '').trim();
  const excerpt = cleanDesc.length > 1200 ? `${cleanDesc.slice(0, 1200)}…` : cleanDesc;

  let adaptedTitle = article.name;
  let adaptedContent = [excerpt, article.url].filter(Boolean).join('\n\n') || article.name;

  if (apiKey && ai_provider !== 'demo') {
    const system = effectiveLang === 'ar'
      ? `أنت محرر محتوى محترف لصفحة «${pageName}». مهمتك أخذ مقال من قاعدة البيانات وتعديله تعديلاً طفيفاً ليصبح منشور فيسبوك موجزاً وجذاباً، مع الحفاظ التام على المعلومات الحقيقية دون اختراع أي تفاصيل. التزم حرفياً بالتنسيق التالي:\nTITLE: <العنوان المعدل>\nCONTENT:\n<النص المعدل في 3 إلى 5 أسطر>`
      : `Tu es community manager pour la page « ${pageName} ». On te donne un article issu de la base de données : reformule-le légèrement pour en faire une publication Facebook claire et engageante, sans rien inventer. Respecte exactement ce format :\nTITLE: <titre légèrement adapté>\nCONTENT:\n<texte adapté en 3 à 5 lignes>`;

    const userMsg = effectiveLang === 'ar'
      ? `المقال الأصلي:\nالعنوان: ${article.name}\nالتصنيف: ${article.category || ''}\nالمحتوى: ${excerpt}${customNote}\n\nاكتب العنوان والمحتوى المعدل بإيجاز (3 إلى 5 أسطر) باللغة العربية وبنفس التنسيق:\nTITLE: ...\nCONTENT:\n...`
      : `Article issu de la base de données :\nTitre : ${article.name}\nCatégorie : ${article.category || ''}\nContenu : ${excerpt}${customNote}\n\nReformule légèrement le titre et le contenu en ${langLabel} (3 à 5 lignes) selon ce format exact :\nTITLE: ...\nCONTENT:\n...`;

    const startTime = Date.now();
    try {
      const raw = await callLLM(ai_provider, apiKey, ai_model, [
        { role: 'system', content: system },
        { role: 'user', content: userMsg },
      ], 0.4, { maxTokens: 380, frequencyPenalty: 0.4, presencePenalty: 0.2 });

      await logAiUsage(tenantId, 'POST_GENERATION', ai_provider, ai_model, Date.now() - startTime, 'SUCCESS');
      const tagged = raw.match(/(?:TITLE|العنوان)\s*:\s*([^\n]+)\s*\n+(?:CONTENT|المحتوى|النص)?\s*:?\s*([\s\S]+)/i);
      if (tagged) {
        if (tagged[1]?.trim()) adaptedTitle = tagged[1].trim().replace(/^["«]|["»]$/g, '');
        if (tagged[2]?.trim()) adaptedContent = tagged[2].trim();
      } else {
        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          try {
            const parsed = JSON.parse(jsonMatch[0].replace(/\r?\n/g, '\\n'));
            if (parsed?.title?.trim()) adaptedTitle = parsed.title.trim();
            if (parsed?.content?.trim()) adaptedContent = parsed.content.trim();
          } catch {
            if (raw?.trim()) adaptedContent = raw.trim();
          }
        } else if (raw?.trim()) {
          adaptedContent = raw.trim();
        }
      }
    } catch (err) {
      const errorDetail = err.response?.data?.error?.message || err.message;
      await logAiUsage(tenantId, 'POST_GENERATION', ai_provider, ai_model, Date.now() - startTime, 'ERROR', errorDetail);
      console.warn('[generateArticlePostPreview] AI rewrite fallback to original article:', errorDetail);
    }
  }

  return {
    title: adaptedTitle,
    content: adaptedContent,
    imageUrl: article.imageUrl || '',
    sourceArticle: {
      id: article.id,
      title: article.name,
      category: article.category || '',
      url: article.url || '',
      imageUrl: article.imageUrl || '',
    },
    provider: ai_provider,
    model: ai_model,
  };
}
