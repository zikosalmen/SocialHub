import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimiter.js';
import { createError } from '../middleware/errorHandler.js';
import { generatePostDrafts } from '../services/aiService.js';
import { parseXml } from '../xml/xmlUtils.js';

const router = Router();
router.use(authenticate);

// POST /api/content/generate-post — XML in → XML out
router.post('/generate-post', aiLimiter, async (req, res) => {
  const rawXml = typeof req.body === 'string' ? req.body : req.body?.toString();
  if (!rawXml) throw createError(400, 'Corps XML requis');

  const parsed = await parseXml(rawXml);
  const root = parsed?.generatePostRequest ?? parsed?.GeneratePostRequest;
  if (!root) throw createError(400, 'Élément <generatePostRequest> manquant');

  const objective = root.objective?.[0] ?? root.objective ?? root.Objective?.[0] ?? root.Objective ?? '';
  const language = root.language?.[0] ?? root.language ?? root.Language?.[0] ?? root.Language ?? 'fr';
  const variants = parseInt(root.variants?.[0] ?? root.variants ?? root.Variants?.[0] ?? root.Variants ?? '3', 10);
  const productIds = [].concat(root.productIds?.[0]?.productId ?? root.productId ?? []);

  if (!objective) throw createError(400, 'Objectif requis');

  const tenantId = req.tenantId || req.user.tenantId;
  const drafts = await generatePostDrafts(tenantId, objective, language, productIds, Math.min(Math.max(variants, 1), 5));

  let variantsXml = '';
  drafts.forEach((d, i) => {
    const id = `variant-${d.index || i + 1}`;
    const text = d.content || d.body || '';
    variantsXml += `  <variant>\n    <variantId>${id}</variantId>\n    <body><![CDATA[${text}]]></body>\n  </variant>\n`;
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<generatePostResponse>
${variantsXml}</generatePostResponse>`;

  res.set('Content-Type', 'application/xml').send(xml);
});

export default router;
