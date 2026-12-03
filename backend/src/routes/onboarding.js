import { Router } from 'express';
import { db } from '../db/database.js';
import { authenticate } from '../middleware/auth.js';
import { invalidateTenant } from '../config/cache.js';

const router = Router();
router.use(authenticate);

// GET /api/onboarding
router.get('/', (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const row = db.prepare('SELECT * FROM tenant_onboarding WHERE tenant_id = ?').get(tenantId);
  if (!row) {
    return res.json({
      brandName: '',
      tone: 'professional',
      languages: ['fr'],
      rules: '',
      examples: '',
      hours: '',
      shippingPolicy: '',
      returnPolicy: '',
      enabledServices: [],
    });
  }
  res.json({
    brandName: row.brand_name ?? '',
    tone: row.tone ?? 'professional',
    languages: JSON.parse(row.languages_json ?? '["fr"]'),
    rules: row.rules_text ?? '',
    examples: row.examples_text ?? '',
    hours: row.hours_text ?? '',
    shippingPolicy: row.shipping_policy ?? '',
    returnPolicy: row.return_policy ?? '',
    enabledServices: JSON.parse(row.enabled_services_json ?? '[]'),
  });
});

// PUT /api/onboarding
router.put('/', (req, res) => {
  const tenantId = req.tenantId || req.user.tenantId;
  const {
    brandName = '',
    tone = 'professional',
    languages = ['fr'],
    rules = '',
    examples = '',
    hours = '',
    shippingPolicy = '',
    returnPolicy = '',
    enabledServices = []
  } = req.body || {};

  const now = new Date().toISOString();

  const existing = db.prepare('SELECT tenant_id FROM tenant_onboarding WHERE tenant_id = ?').get(tenantId);
  if (existing) {
    db.prepare(`
      UPDATE tenant_onboarding SET
        brand_name = ?, tone = ?, languages_json = ?,
        rules_text = ?, examples_text = ?, hours_text = ?,
        shipping_policy = ?, return_policy = ?,
        enabled_services_json = ?, updated_at = ?
      WHERE tenant_id = ?
    `).run(
      brandName, tone, JSON.stringify(languages),
      rules, examples, hours,
      shippingPolicy, returnPolicy,
      JSON.stringify(enabledServices), now, tenantId
    );
  } else {
    db.prepare(`
      INSERT INTO tenant_onboarding (
        tenant_id, brand_name, tone, languages_json,
        rules_text, examples_text, hours_text,
        shipping_policy, return_policy, enabled_services_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      tenantId, brandName, tone, JSON.stringify(languages),
      rules, examples, hours,
      shippingPolicy, returnPolicy,
      JSON.stringify(enabledServices), now
    );
  }

  invalidateTenant(tenantId);
  res.json({ success: true });
});

export default router;
