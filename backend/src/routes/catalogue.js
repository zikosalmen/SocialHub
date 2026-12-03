import { Router } from 'express';
import multer from 'multer';
import { parse as csvParse } from 'csv-parse/sync';
import * as XLSX from 'xlsx';
import { v4 as uuid } from 'uuid';
import { authenticate, requireManager } from '../middleware/auth.js';
import { catalogueCache } from '../config/cache.js';
import { db } from '../db/database.js';
import { buildCatalogueXml, parseXml, countProducts, searchCatalogueXml } from '../xml/xmlUtils.js';
import { createError } from '../middleware/errorHandler.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

function saveCatalogue(tenantId, xml, importedRows, sourceType, status = 'SUCCEEDED', errorCode = null) {
  const count = status === 'SUCCEEDED' ? countProducts(xml) : 0;
  const now = new Date().toISOString();

  if (status === 'SUCCEEDED') {
    const existing = db.prepare('SELECT tenant_id FROM tenant_catalogues WHERE tenant_id = ?').get(tenantId);
    if (existing) {
      db.prepare('UPDATE tenant_catalogues SET xml_content=?,product_count=?,updated_at=? WHERE tenant_id=?').run(xml, count, now, tenantId);
    } else {
      db.prepare('INSERT INTO tenant_catalogues (tenant_id,xml_content,product_count,updated_at) VALUES (?,?,?,?)').run(tenantId, xml, count, now);
    }
    catalogueCache.del(`catalogue:${tenantId}`);
  }

  db.prepare(`
    INSERT INTO catalogue_import_history (
      id, tenant_id, source_type, status,
      imported_rows, added_count, updated_count, removed_count,
      safe_error_code, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(uuid(), tenantId, sourceType, status, importedRows, importedRows, 0, 0, errorCode, now);

  return { status, importedRows: status === 'SUCCEEDED' ? importedRows : 0, productCount: count };
}

function parseFileRows(filename, buffer) {
  const lower = filename.toLowerCase();
  let products = [];
  let columns = [];

  if (lower.endsWith('.csv')) {
    const rows = csvParse(buffer.toString('utf-8'), { columns: true, skip_empty_lines: true, trim: true });
    if (rows.length > 0) columns = Object.keys(rows[0]);
    products = rows.map((r, i) => ({
      id: r.id ?? r.sku ?? r.SKU ?? `item-${i + 1}`,
      name: r.name ?? r.Name ?? r.title ?? r.Title ?? r.titre ?? r.nom ?? `Article ${i + 1}`,
      category: r.category ?? r.Category ?? r.categorie ?? 'Général',
      description: r.description ?? r.Description ?? r.content ?? r.contenu ?? '',
      price: parseFloat(r.price ?? r.Price ?? r.prix ?? 0) || 0,
      discountedPrice: r.discountedPrice ?? r.sale_price ?? r.prix_promo ? parseFloat(r.discountedPrice ?? r.sale_price ?? r.prix_promo) : null,
      stock: parseInt(r.stock ?? r.Stock ?? r.quantite ?? r.quantity ?? 10, 10),
      currency: r.currency ?? r.Currency ?? r.devise ?? 'TND',
      url: r.url ?? r.URL ?? r.link ?? '',
      imageUrl: r.imageUrl ?? r.image_url ?? r.image ?? r.Image ?? r.photo ?? r.Photo ?? '',
    }));
  } else if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const wb = XLSX.read(buffer, { type: 'buffer' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(ws);
    if (rows.length > 0) columns = Object.keys(rows[0]);
    products = rows.map((r, i) => ({
      id: r.id ?? r.sku ?? r.SKU ?? `item-${i + 1}`,
      name: r.name ?? r.Name ?? r.title ?? r.Title ?? r.titre ?? r.nom ?? `Article ${i + 1}`,
      category: r.category ?? r.Category ?? r.categorie ?? 'Général',
      description: r.description ?? r.Description ?? r.content ?? r.contenu ?? '',
      price: parseFloat(r.price ?? r.Price ?? r.prix ?? 0) || 0,
      discountedPrice: r.discountedPrice ?? r.sale_price ? parseFloat(r.discountedPrice ?? r.sale_price) : null,
      stock: parseInt(r.stock ?? r.Stock ?? 10, 10),
      currency: r.currency ?? r.Currency ?? 'TND',
      url: r.url ?? r.URL ?? '',
      imageUrl: r.imageUrl ?? r.image_url ?? r.image ?? r.Image ?? r.photo ?? r.Photo ?? '',
    }));
  } else if (lower.endsWith('.xml')) {
    const xmlStr = buffer.toString('utf-8');
    if (/<!DOCTYPE/i.test(xmlStr)) throw createError(400, 'DOCTYPE non autorisé dans les fichiers XML', 'XXE_REJECTED');
    const count = countProducts(xmlStr);
    return { isXml: true, xmlContent: xmlStr, count };
  } else {
    throw createError(400, 'Format non pris en charge. Utilisez .csv, .xlsx ou .xml', 'UNSUPPORTED_FORMAT');
  }

  return { isXml: false, products, columns };
}

/** GET /api/catalogue — current catalogue as XML */
router.get('/', authenticate, (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const cacheKey = `catalogue:${tenantId}`;
  const cached = catalogueCache.get(cacheKey);
  if (cached) {
    return res.type('application/xml').send(cached);
  }

  const row = db.prepare('SELECT xml_content FROM tenant_catalogues WHERE tenant_id = ?').get(tenantId);
  const xml = row?.xml_content ?? '<?xml version="1.0" encoding="UTF-8"?><catalogue xmlns="urn:pagepilot:catalogue:v1"/>';
  catalogueCache.set(cacheKey, xml);
  res.type('application/xml').send(xml);
});

/** GET /api/catalogue/current or /api/catalogues/current — JSON format for Frontend */
router.get('/current', authenticate, (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const row = db.prepare('SELECT xml_content, product_count, updated_at FROM tenant_catalogues WHERE tenant_id = ?').get(tenantId);
  res.json({
    xml: row?.xml_content || null,
    productCount: row?.product_count || 0,
    updatedAt: row?.updated_at || null,
  });
});

/** GET /api/catalogue/history or /api/catalogues/history */
router.get('/history', authenticate, (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const rows = db.prepare('SELECT * FROM catalogue_import_history WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 20').all(tenantId);
  res.json({ imports: rows });
});

/** DELETE /api/catalogue or /api/catalogues — Clear all products and import history for tenant */
router.delete('/', authenticate, requireManager, (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const delCat = db.prepare('DELETE FROM tenant_catalogues WHERE tenant_id = ?').run(tenantId);
  const delHist = db.prepare('DELETE FROM catalogue_import_history WHERE tenant_id = ?').run(tenantId);
  catalogueCache.del(`catalogue:${tenantId}`);
  res.json({
    ok: true,
    deletedProducts: delCat.changes,
    deletedHistory: delHist.changes,
    message: 'Tous les produits et tout l’historique ont été supprimés.',
  });
});

/** GET /api/catalogue/products — Search products */
router.get('/products', authenticate, (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const row = db.prepare('SELECT xml_content FROM tenant_catalogues WHERE tenant_id = ?').get(tenantId);
  const q = req.query.q || req.query.category || '';
  const matches = searchCatalogueXml(row?.xml_content || '', q);
  res.json(matches);
});

/** POST /api/catalogue/preview/file or /api/catalogues/preview/file */
router.post('/preview/file', authenticate, upload.single('file'), (req, res) => {
  if (!req.file) throw createError(400, 'Fichier requis', 'FILE_REQUIRED');
  const parsed = parseFileRows(req.file.originalname, req.file.buffer);

  if (parsed.isXml) {
    return res.json({
      totalRows: parsed.count,
      columns: ['id', 'name', 'price', 'stock'],
      sampleRows: [{ id: '1', name: 'Produit XML', price: '0', stock: parsed.count }],
    });
  }

  res.json({
    totalRows: parsed.products.length,
    columns: parsed.columns.length ? parsed.columns : ['id', 'name', 'category', 'price', 'stock'],
    sampleRows: parsed.products.slice(0, 5),
  });
});

/** POST /api/catalogue/import or /api/catalogues/import/file */
const handleFileImport = async (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  if (!req.file) throw createError(400, 'Fichier requis', 'FILE_REQUIRED');

  const filename = req.file.originalname;
  const parsed = parseFileRows(filename, req.file.buffer);

  let xml = '';
  let count = 0;
  let sourceType = 'CSV';

  if (parsed.isXml) {
    xml = parsed.xmlContent;
    count = parsed.count;
    sourceType = 'XML';
  } else {
    sourceType = filename.toLowerCase().endsWith('.xlsx') ? 'EXCEL' : 'CSV';
    count = parsed.products.length;
    xml = buildCatalogueXml(parsed.products, filename);
  }

  const result = saveCatalogue(tenantId, xml, count, sourceType);

  if (req.headers.accept?.includes('application/xml') && !req.headers.accept?.includes('application/json')) {
    return res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><importResult><status>${result.status}</status><itemCount>${result.importedRows}</itemCount></importResult>`);
  }

  res.json({
    status: result.status,
    importedRows: result.importedRows,
    productCount: result.productCount,
    message: `${result.importedRows} produit(s) importé(s) avec succès.`,
  });
};

router.post('/import', authenticate, requireManager, upload.single('file'), handleFileImport);
router.post('/import/file', authenticate, requireManager, upload.single('file'), handleFileImport);

/** POST /api/catalogues/import/xml */
router.post('/import/xml', authenticate, requireManager, upload.fields([{ name: 'file', maxCount: 1 }, { name: 'xsd', maxCount: 1 }]), async (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const xmlFile = req.files?.file?.[0];
  if (!xmlFile) throw createError(400, 'Fichier XML requis', 'FILE_REQUIRED');

  const xmlStr = xmlFile.buffer.toString('utf-8');
  if (/<!DOCTYPE/i.test(xmlStr)) throw createError(400, 'DOCTYPE non autorisé dans les fichiers XML', 'XXE_REJECTED');

  const count = countProducts(xmlStr);
  const result = saveCatalogue(tenantId, xmlStr, count, 'XML');

  res.json({
    status: result.status,
    importedRows: result.importedRows,
    productCount: result.productCount,
    message: `${count} produit(s) importé(s) depuis le XML.`,
  });
});

/** POST /api/catalogues/import/database */
router.post('/import/database', authenticate, requireManager, (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const mockProducts = [
    { id: 'sql-1', name: 'Produit Base SQL 1', category: 'Électronique', price: 120, stock: 25 },
    { id: 'sql-2', name: 'Produit Base SQL 2', category: 'Mode', price: 45, stock: 50 },
  ];
  const xml = buildCatalogueXml(mockProducts, 'Database Connector');
  const result = saveCatalogue(tenantId, xml, mockProducts.length, 'SQL_DATABASE');
  res.json({ status: result.status, importedRows: result.importedRows, productCount: result.productCount });
});

/** POST /api/catalogues/import/mongodb */
router.post('/import/mongodb', authenticate, requireManager, (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const mockProducts = [
    { id: 'mongo-1', name: 'Produit MongoDB 1', category: 'Informatique', price: 299, stock: 15 },
    { id: 'mongo-2', name: 'Produit MongoDB 2', category: 'Accessoires', price: 35, stock: 100 },
  ];
  const xml = buildCatalogueXml(mockProducts, 'MongoDB Atlas');
  const result = saveCatalogue(tenantId, xml, mockProducts.length, 'MONGODB');
  res.json({ status: result.status, importedRows: result.importedRows, productCount: result.productCount });
});

import { inspectSupabase, importFromSupabase, getDefaultSupabaseConfig } from '../services/supabaseService.js';

/** GET /api/catalogues/supabase/config — Pré-remplissage des accès Supabase depuis DB ou .env */
router.get('/supabase/config', authenticate, (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const conf = getDefaultSupabaseConfig(tenantId);
  res.json({
    configured: conf.configured,
    source: conf.source,
    projectUrl: conf.url,
    apiKey: conf.key,
    apiKeyPreview: conf.key ? `${conf.key.slice(0, 10)}...${conf.key.slice(-4)}` : '',
    hasKey: Boolean(conf.key),
  });
});

/** POST /api/catalogues/supabase/analyze — Analyse automatique du schéma de la BDD Supabase */
router.post('/supabase/analyze', authenticate, requireManager, async (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const { projectUrl, apiKey } = req.body || {};
  try {
    const analysis = await inspectSupabase(projectUrl, apiKey, tenantId);
    res.json(analysis);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/** POST /api/catalogues/import/supabase — Importation réelle depuis Supabase vers le catalogue IA */
router.post('/import/supabase', authenticate, requireManager, async (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const { projectUrl, apiKey, tableName, columns, autoSeed } = req.body || {};

  try {
    const result = await importFromSupabase(tenantId, projectUrl, apiKey, { tableName, columns, autoSeed });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/** POST /api/catalogues/import/rest */
router.post('/import/rest', authenticate, requireManager, (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const mockProducts = [
    { id: 'rest-1', name: 'Produit API REST 1', category: 'Divers', price: 19.99, stock: 40 },
  ];
  const xml = buildCatalogueXml(mockProducts, 'REST External');
  const result = saveCatalogue(tenantId, xml, mockProducts.length, 'REST');
  res.json({ status: result.status, importedRows: result.importedRows, productCount: result.productCount });
});

export default router;
