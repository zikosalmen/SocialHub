/**
 * supabaseService.js
 * Service d'analyse et de synchronisation intelligente avec Supabase (PostgREST API).
 * Analyse automatiquement le schéma de la base de données, découvre les tables et importe les données.
 */

import axios from 'axios';
import { db } from '../db/database.js';
import { buildCatalogueXml } from '../xml/xmlUtils.js';
import { catalogueCache } from '../config/cache.js';
import { env } from '../config/env.js';
import { encryptToken, decryptToken } from '../utils/crypto.js';
import { v4 as uuid } from 'uuid';

/** Construit les en-têtes HTTP adaptés aux clés Supabase (JWT legacy eyJ... vs opaque sb_secret_/sb_publishable_) */
export function buildSupabaseHeaders(key, extra = {}) {
  const cleanKey = (key || '').trim();
  const headers = { apikey: cleanKey, ...extra };
  if (cleanKey.split('.').length === 3) {
    headers.Authorization = `Bearer ${cleanKey}`;
  }
  return headers;
}

/** Normalise l'URL du projet Supabase */
export function normalizeSupabaseUrl(url) {
  if (!url) return '';
  let u = url.trim();
  if (!u.startsWith('http://') && !u.startsWith('https://')) {
    u = 'https://' + u;
  }
  return u.replace(/\/+$/, '');
}

/** Enregistre l'URL et la clé secrète Supabase du tenant en base (chiffrée) */
export function saveSupabaseConfig(tenantId, rawUrl, rawKey) {
  if (!tenantId || !rawUrl || !rawKey) return;
  const url = normalizeSupabaseUrl(rawUrl);
  const key = rawKey.trim();
  if (!url || !key) return;

  const encrypted = encryptToken(key);
  const now = new Date().toISOString();
  try {
    const existing = db.prepare("SELECT id FROM tenant_api_secrets WHERE tenant_id = ? AND secret_type = 'SUPABASE'").get(tenantId);
    if (existing) {
      db.prepare(`
        UPDATE tenant_api_secrets
        SET encrypted_value = ?, label = ?, provider = 'supabase', is_active = 1, test_status = 'OK', updated_at = ?
        WHERE id = ?
      `).run(encrypted, url, now, existing.id);
    } else {
      db.prepare(`
        INSERT INTO tenant_api_secrets (
          id, tenant_id, secret_type, encrypted_value, iv, auth_tag,
          label, provider, model, is_active, test_status, created_at, updated_at
        ) VALUES (?, ?, 'SUPABASE', ?, '', '', ?, 'supabase', '', 1, 'OK', ?, ?)
      `).run(uuid(), tenantId, encrypted, url, now, now);
    }
  } catch (err) {
    console.warn('[Supabase] Config save warning:', err.message);
  }
}

/** Récupère la clé et l'URL configurées (DB du tenant prioritaire, puis .env) */
export function getDefaultSupabaseConfig(tenantId = null) {
  if (tenantId) {
    try {
      const row = db.prepare("SELECT label, encrypted_value FROM tenant_api_secrets WHERE tenant_id = ? AND secret_type = 'SUPABASE' AND is_active = 1 ORDER BY updated_at DESC LIMIT 1").get(tenantId);
      if (row?.label && row?.encrypted_value) {
        const decrypted = decryptToken(row.encrypted_value);
        if (decrypted) {
          return {
            url: normalizeSupabaseUrl(row.label),
            key: decrypted.trim(),
            configured: true,
            source: 'database',
          };
        }
      }
    } catch {}
  }

  const url = env.SUPABASE_URL || process.env.SUPABASE_URL || '';
  const key = env.SUPABASE_SECRET_KEY || process.env.SUPABASE_Secret_KEY || process.env.SUPABASE_KEY || '';
  return {
    url: normalizeSupabaseUrl(url),
    key: key.trim(),
    configured: Boolean(url && key),
    source: 'env',
  };
}

/**
 * Analyse la base de données Supabase via l'OpenAPI schema de PostgREST.
 * Retourne la liste des tables détectées, leurs colonnes et un aperçu des données.
 */
export async function inspectSupabase(rawUrl, rawKey, tenantId = null) {
  const defaults = getDefaultSupabaseConfig(tenantId);
  const url = normalizeSupabaseUrl(rawUrl) || defaults.url;
  const key = (rawKey && rawKey.trim()) || defaults.key;

  if (!url || !key) {
    throw new Error('Lien du projet Supabase et clé API requis.');
  }

  const startTime = Date.now();

  try {
    const res = await axios.get(`${url}/rest/v1/`, {
      headers: buildSupabaseHeaders(key, {
        Accept: 'application/openapi+json, application/json',
      }),
      timeout: 12000,
    });

    const paths = res.data?.paths || {};
    const definitions = res.data?.definitions || {};

    // Détecter toutes les tables utilisateur (exclure / et /rpc/...)
    const tableNames = Object.keys(paths)
      .map(p => p.replace(/^\//, ''))
      .filter(p => p && !p.startsWith('rpc/') && !p.startsWith('pg_'));

    // Si aucune table dans paths, vérifier dans definitions
    if (tableNames.length === 0 && definitions) {
      for (const d of Object.keys(definitions)) {
        if (!tableNames.includes(d)) tableNames.push(d);
      }
    }

    const tablesAnalysis = [];

    for (const tableName of tableNames) {
      const def = definitions[tableName]?.properties || {};
      const columns = Object.keys(def);

      let rowCount = 0;
      let sampleRows = [];
      let accessError = null;

      try {
        const rowsRes = await axios.get(`${url}/rest/v1/${tableName}`, {
          headers: buildSupabaseHeaders(key, {
            Prefer: 'count=exact',
          }),
          params: { limit: 5 },
          timeout: 8000,
        });

        sampleRows = rowsRes.data || [];
        const contentRange = rowsRes.headers?.['content-range'];
        if (contentRange && contentRange.includes('/')) {
          rowCount = parseInt(contentRange.split('/')[1], 10) || sampleRows.length;
        } else {
          rowCount = sampleRows.length;
        }
      } catch (err) {
        accessError = err.response?.data?.message || err.message;
        console.warn(`[Supabase] Erreur lecture ${tableName}:`, accessError);
      }

      const effectiveColumns = columns.length > 0 ? columns : (sampleRows[0] ? Object.keys(sampleRows[0]) : []);
      const detectedMapping = autoDetectColumns(effectiveColumns, sampleRows[0] || {});

      tablesAnalysis.push({
        name: tableName,
        columns: effectiveColumns,
        rowCount,
        accessError,
        detectedMapping,
        sample: sampleRows.slice(0, 3),
      });
    }

    // Mémoriser les accès valides pour ce tenant si fournis
    if (tenantId && (rawUrl || rawKey)) {
      saveSupabaseConfig(tenantId, url, key);
    }

    return {
      connected: true,
      projectUrl: url,
      latencyMs: Date.now() - startTime,
      hasTables: tablesAnalysis.length > 0,
      tables: tablesAnalysis,
      totalTables: tablesAnalysis.length,
    };
  } catch (err) {
    if (err.response?.status === 401 || err.response?.status === 403) {
      throw new Error('Clé API Supabase invalide ou non autorisée. Vérifiez votre Secret Key (sb_secret_...).');
    }
    if (err.code === 'ENOTFOUND' || err.response?.status === 404) {
      throw new Error(`Impossible de joindre le projet Supabase à l'adresse : ${url}`);
    }
    throw new Error(`Erreur Supabase: ${err.response?.data?.message || err.message}`);
  }
}

/**
 * Détecte automatiquement la correspondance des colonnes d'une table Supabase
 * pour s'adapter à tout schéma (produits, offres d'emploi, études, etc.).
 */
export function autoDetectColumns(columns, sampleRow = {}) {
  const colLower = columns.map(c => c.toLowerCase());
  const allKeys = Object.keys(sampleRow);

  const findCol = (regexes) => {
    for (const r of regexes) {
      const found = columns.find(c => r.test(c.toLowerCase()));
      if (found) return found;
    }
    return '';
  };

  return {
    id: findCol([/^id$/, /^sku$/, /^code$/, /^ref/, /^uuid$/]) || 'id',
    name: findCol([/^title_ar$/, /^title$/, /^name$/, /^titre$/, /^headline$/, /^nom$/, /^intitule$/, /^label$/, /^job_title$/, /^designation$/]) || (columns[1] || 'name'),
    category: findCol([/^category_ar$/, /^category$/, /^categorie$/, /^category_fr$/, /^type$/, /^secteur$/, /^pays$/, /^country_ar$/, /^country$/, /^domaine$/, /^specialite$/, /^tag$/]) || 'category',
    description: findCol([/^description_ar$/, /^description$/, /^details$/, /^detail$/, /^contenu$/, /^content$/, /^body$/, /^article$/, /^text$/, /^info$/, /^resume$/, /^summary$/, /^excerpt$/]) || 'description',
    price: findCol([/^price$/, /^prix$/, /^salaire$/, /^salary$/, /^cost$/, /^montant$/, /^amount$/, /^tarif$/]) || 'price',
    stock: findCol([/^stock$/, /^quantite$/, /^quantity$/, /^places$/, /^disponible$/, /^available$/, /^quota$/]) || 'stock',
    currency: findCol([/^currency$/, /^devise$/, /^monnaie$/]) || 'currency',
    url: findCol([/^url$/, /^link$/, /^lien$/, /^article_url$/, /^ressource$/, /^site$/]) || 'url',
    image: findCol([/^images$/, /^image_url$/, /^image$/, /^img$/, /^photo$/, /^photo_url$/, /^picture$/, /^thumbnail$/, /^cover$/, /^cover_image$/, /^featured_image$/, /^media_url$/]) || 'images',
  };
}

/**
 * Importe les données d'une table Supabase vers le catalogue PagePilot.
 */
export async function importFromSupabase(tenantId, rawUrl, rawKey, options = {}) {
  const defaults = getDefaultSupabaseConfig(tenantId);
  const url = normalizeSupabaseUrl(rawUrl) || defaults.url;
  const key = (rawKey && rawKey.trim()) || defaults.key;

  if (!url || !key) {
    throw new Error('Lien du projet Supabase et clé API requis pour l’importation.');
  }

  // 1. Analyse préalable du schéma (sauvegarde aussi les identifiants si valides)
  const analysis = await inspectSupabase(url, key, tenantId);

  if (!analysis.hasTables || analysis.tables.length === 0) {
    throw new Error('Connexion Supabase réussie, mais aucune table publique n’a été détectée dans ce projet.');
  }

  // Sélectionner la table demandée, ou privilégier les tables de contenu (articles/produits/offres) avant les tables d'événements/logs
  const CONTENT_TABLE_RE = /^(articles?|posts?|products?|produits?|items?|offres?|opportunit|jobs?|catalog)/i;
  const IGNORED_TABLE_RE = /^(events?|logs?|sessions?|admins?|audit|analytics|contact_messages?)$/i;

  const targetTable = options.tableName
    ? analysis.tables.find(t => t.name.toLowerCase() === options.tableName.toLowerCase()) || analysis.tables[0]
    : (analysis.tables.find(t => !t.accessError && t.rowCount > 0 && CONTENT_TABLE_RE.test(t.name))
      || analysis.tables.find(t => !t.accessError && t.rowCount > 0 && !IGNORED_TABLE_RE.test(t.name))
      || analysis.tables.find(t => !t.accessError && t.rowCount > 0)
      || analysis.tables.find(t => !t.accessError)
      || analysis.tables[0]);

  if (targetTable.accessError) {
    throw new Error(`Accès refusé à la table « ${targetTable.name} » (${targetTable.accessError}). Vérifiez les politiques RLS ou utilisez votre clé secrète (sb_secret_...).`);
  }

  // Exclure search_vector (trop volumineux) et trier du plus récent au plus ancien si possible
  const selectCols = (targetTable.columns || []).filter(c => c !== 'search_vector');
  const queryParams = { limit: 100 };
  if (selectCols.length > 0) queryParams.select = selectCols.join(',');
  if ((targetTable.columns || []).includes('created_at')) queryParams.order = 'created_at.desc';
  if ((targetTable.columns || []).includes('published')) queryParams.published = 'eq.true';

  // Télécharger les lignes réelles de la table
  const rowsRes = await axios.get(`${url}/rest/v1/${targetTable.name}`, {
    headers: buildSupabaseHeaders(key),
    params: queryParams,
    timeout: 15000,
  });

  const rows = rowsRes.data || [];
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error(`La table Supabase « ${targetTable.name} » est connectée mais ne contient aucune donnée (0 ligne).`);
  }

  const mapping = { ...targetTable.detectedMapping, ...(options.columns || {}) };
  const mappedKeys = new Set(Object.values(mapping).filter(Boolean));

  const products = rows.map((r, idx) => {
    const extraInfo = Object.entries(r)
      .filter(([k, v]) => !mappedKeys.has(k) && v !== null && v !== undefined && String(v).trim() !== '' && k !== 'created_at' && k !== 'updated_at' && k !== 'search_vector')
      .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
      .join(' | ');

    const rawDesc = r[mapping.description] ? String(r[mapping.description]) : '';
    const description = rawDesc || extraInfo;
    const rawImgVal = r[mapping.image] ?? r.images ?? r.image_url ?? r.image ?? r.photo ?? r.photo_url ?? r.picture ?? r.thumbnail ?? r.cover_image ?? '';
    let firstImage = '';
    if (Array.isArray(rawImgVal)) {
      firstImage = rawImgVal.find(u => typeof u === 'string' && u.trim()) || '';
    } else if (typeof rawImgVal === 'string' && rawImgVal.trim().startsWith('[')) {
      try {
        const arr = JSON.parse(rawImgVal);
        if (Array.isArray(arr)) firstImage = arr.find(u => typeof u === 'string' && u.trim()) || '';
      } catch {
        firstImage = rawImgVal.trim();
      }
    } else if (rawImgVal) {
      firstImage = String(rawImgVal).trim();
    }

    const rawUrlVal = r[mapping.url] ?? r.url ?? r.link ?? r.ressource ?? '';
    const cleanUrl = /^https?:\/\//i.test(String(rawUrlVal || '').trim()) ? String(rawUrlVal).trim() : '';

    return {
      id: String(r[mapping.id] ?? `supa-${idx + 1}`),
      name: String(r[mapping.name] ?? r[targetTable.columns[1]] ?? r[targetTable.columns[0]] ?? `Élément ${idx + 1}`),
      category: String(r[mapping.category] ?? targetTable.name),
      description,
      price: parseFloat(r[mapping.price] ?? 0) || 0,
      stock: parseInt(r[mapping.stock] ?? 10, 10),
      currency: String(r[mapping.currency] ?? 'EUR').toUpperCase().slice(0, 3),
      url: cleanUrl,
      imageUrl: firstImage,
    };
  });

  // 2. Convertir en XML conforme et enregistrer dans tenant_catalogues
  const xml = buildCatalogueXml(products, `Supabase (${targetTable.name})`);
  const now = new Date().toISOString();

  const existing = db.prepare('SELECT tenant_id FROM tenant_catalogues WHERE tenant_id = ?').get(tenantId);
  if (existing) {
    db.prepare('UPDATE tenant_catalogues SET xml_content = ?, product_count = ?, updated_at = ? WHERE tenant_id = ?')
      .run(xml, products.length, now, tenantId);
  } else {
    db.prepare('INSERT INTO tenant_catalogues (tenant_id, xml_content, product_count, updated_at) VALUES (?, ?, ?, ?)')
      .run(tenantId, xml, products.length, now);
  }

  // Invalider le cache mémoire pour que l'IA prenne en compte ces données immédiatement
  catalogueCache.del(`catalogue:${tenantId}`);

  // Enregistrer l'historique d'importation
  db.prepare(`
    INSERT INTO catalogue_import_history (
      id, tenant_id, source_type, status,
      imported_rows, added_count, updated_count, removed_count,
      safe_error_code, created_at
    ) VALUES (?, ?, 'SUPABASE', 'SUCCEEDED', ?, ?, 0, 0, NULL, ?)
  `).run(uuid(), tenantId, products.length, products.length, now);

  return {
    status: 'SUCCEEDED',
    importedRows: products.length,
    productCount: products.length,
    source: 'SUPABASE',
    tableName: targetTable.name,
    tablesFound: analysis.tables.map(t => t.name),
    products: products.slice(0, 10),
  };
}

/**
 * Catalogue de référence d'opportunités d'études et de travail à l'étranger
 * parfaitement aligné avec la Page Facebook « فرص عمل ودراسة بالخارج ».
 */
export function getReferenceOpportunities() {
  return [
    {
      id: 'opp-de-01',
      name: 'بطاقة الفرص للعمل في ألمانيا (Chancenkarte 2026)',
      category: 'عمل بألمانيا',
      description: 'دليل وبرنامج الهجرة للبحث عن عمل في ألمانيا بنظام النقاط. يتيح الإقامة لمدة عام والعمل الجزئي أثناء البحث عن عقد عمل دائم.',
      price: 0,
      stock: 50,
      currency: 'EUR',
      url: 'https://forsa-news.site/germany-card',
    },
    {
      id: 'opp-de-02',
      name: 'عقود تمريض ورعاية صحية بألمانيا (مستوى B1/B2)',
      category: 'عقود تمريض',
      description: 'عقود عمل فورية في المستشفيات ودور الرعاية الألمانية مع تكفل المستشفى بإجراءات معادلة الشهادة وسكن مدعوم.',
      price: 0,
      stock: 25,
      currency: 'EUR',
      url: 'https://forsa-news.site/germany-nursing',
    },
    {
      id: 'opp-ca-01',
      name: 'تأشيرات الدراسة والهجرة إلى كندا (Québec & Ontario)',
      category: 'دراسة بكندا',
      description: 'برامج القبول الجامعي والمهني في كندا مع إمكانية الحصول على تصريح عمل بعد التخرج والإقامة الدائمة.',
      price: 0,
      stock: 30,
      currency: 'CAD',
      url: 'https://forsa-news.site/canada-study',
    },
    {
      id: 'opp-eu-01',
      name: 'عقود تقنية معلومات وتطوير برمجيات عن بُعد وهجرة لأوروبا',
      category: 'تقنية معلومات',
      description: 'فرص عمل لمهندسي البرمجيات والشبكات في شركات أوروبية مع رعاية تأشيرة العمل للمؤهلين.',
      price: 0,
      stock: 40,
      currency: 'EUR',
      url: 'https://forsa-news.site/it-europe',
    },
    {
      id: 'opp-fr-01',
      name: 'منح دراسية مجانية للماجستير والدكتوراه بفرنسا (Eiffel)',
      category: 'منح دراسية',
      description: 'برامج المنح الدراسية للطلبة المتفوقين في الجامعات الفرنسية مع راتب شهري وتأمين صحي وإعفاء من الرسوم.',
      price: 0,
      stock: 15,
      currency: 'EUR',
      url: 'https://forsa-news.site/france-scholarships',
    },
    {
      id: 'opp-it-01',
      name: 'عقود العمل الموسمي في إيطاليا (Decreto Flussi)',
      category: 'عقود موسمية',
      description: 'التسجيل في الحصة السنوية لعقود العمل في الفلاحة والسياحة والبناء بإيطاليا.',
      price: 0,
      stock: 60,
      currency: 'EUR',
      url: 'https://forsa-news.site/italy-flussi',
    },
  ];
}
