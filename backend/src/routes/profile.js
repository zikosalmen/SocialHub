import { Router } from 'express';
import { db } from '../db/database.js';
import { authenticate } from '../middleware/auth.js';
import { profileCache } from '../config/cache.js';
import { createError } from '../middleware/errorHandler.js';
import { parseXml, buildXml } from '../xml/xmlUtils.js';

const router = Router();

/** GET /api/profile — returns tenant profile as XML */
router.get('/', authenticate, (req, res) => {
  const { tenantId } = req.user;
  const cacheKey = `profile:${tenantId}`;
  const cached = profileCache.get(cacheKey);
  if (cached) return res.type('application/xml').send(cached);

  const row = db.prepare('SELECT id, name, default_language FROM tenants WHERE id = ?').get(tenantId);
  if (!row) throw createError(404, 'Profile not found', 'NOT_FOUND');

  const xml = `<?xml version="1.0" encoding="UTF-8"?><profileResponse><tenantId>${row.id}</tenantId><displayName><![CDATA[${row.name}]]></displayName><defaultLanguage>${row.default_language ?? 'fr'}</defaultLanguage></profileResponse>`;
  profileCache.set(cacheKey, xml);
  res.type('application/xml').send(xml);
});

/** PUT /api/profile — updates displayName and defaultLanguage (XML in) */
router.put('/', authenticate, async (req, res) => {
  const { tenantId } = req.user;
  const xmlBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
  const doc = await parseXml(xmlBody).catch(() => null);

  let name = doc?.profileUpdate?.displayName ?? doc?.displayName ?? '';
  let lang = doc?.profileUpdate?.defaultLanguage ?? doc?.defaultLanguage ?? 'fr';

  if (!name && req.body?.displayName) name = req.body.displayName;
  if (typeof name !== 'string' || name.trim() === '') throw createError(400, 'displayName is required', 'VALIDATION_ERROR');

  db.prepare('UPDATE tenants SET name = ?, default_language = ? WHERE id = ?').run(name.trim(), lang.trim(), tenantId);
  profileCache.del(`profile:${tenantId}`);

  res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?><updateResult><status>OK</status></updateResult>');
});

export default router;
