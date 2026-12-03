import { Router } from 'express';
import { createError } from '../middleware/errorHandler.js';
import { verifyChallenge, verifySignature, processWebhook } from '../services/webhookService.js';

const router = Router();

// GET /api/meta/webhooks — Hub verification challenge
router.get('/', (req, res) => {
  const mode = req.query['hub.mode'];
  const verifyToken = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  const result = verifyChallenge(mode, verifyToken, challenge);
  if (result) return res.send(result);
  throw createError(403, 'Vérification webhook échouée');
});

// POST /api/meta/webhooks — Receive events
router.post('/', (req, res) => {
  const signature = req.headers['x-hub-signature-256'];
  const rawBody = req.body; // Buffer from express.raw()

  if (!verifySignature(rawBody, signature)) {
    throw createError(401, 'Signature HMAC invalide');
  }

  let payload;
  try {
    payload = typeof rawBody === 'string' ? JSON.parse(rawBody) : JSON.parse(rawBody.toString('utf8'));
  } catch {
    payload = req.body;
  }

  const count = processWebhook(payload);
  res.json({ success: true, processed: count });
});

export default router;
