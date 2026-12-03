import { Router } from 'express';
import { db } from '../db/database.js';
import { authenticate } from '../middleware/auth.js';
import { pagesCache } from '../config/cache.js';
import { createError } from '../middleware/errorHandler.js';

const router = Router();

/** GET /api/pages — connected Facebook pages (XML) */
router.get('/', authenticate, (req, res) => {
  const { tenantId } = req.user;
  const cacheKey = `pages:${tenantId}`;
  const cached = pagesCache.get(cacheKey);
  if (cached) return res.type('application/xml').send(cached);

  const rows = db.prepare('SELECT id,external_page_id,page_name,connected_at,enabled FROM meta_pages WHERE tenant_id = ? AND enabled = 1').all(tenantId);

  let xml = '<?xml version="1.0" encoding="UTF-8"?><connectedPages>';
  for (const p of rows) {
    xml += `<page><id>${p.id}</id><externalPageId>${p.external_page_id}</externalPageId><pageName><![CDATA[${p.page_name}]]></pageName><connectedAt>${p.connected_at}</connectedAt><enabled>${p.enabled}</enabled></page>`;
  }
  xml += '</connectedPages>';
  pagesCache.set(cacheKey, xml);
  res.type('application/xml').send(xml);
});

/** DELETE /api/pages/:pageId — disconnect a page */
router.delete('/:pageId', authenticate, (req, res) => {
  const { tenantId } = req.user;
  const { pageId } = req.params;
  db.prepare('UPDATE meta_pages SET enabled = 0 WHERE tenant_id = ? AND external_page_id = ?').run(tenantId, pageId);
  pagesCache.del(`pages:${tenantId}`);
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><disconnectResult><status>OK</status><pageId>${pageId}</pageId></disconnectResult>`);
});

export default router;
