import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { authLimiter } from '../middleware/rateLimiter.js';
import { authenticate } from '../middleware/auth.js';
import {
  registerUser, loginUser, demoLogin, logoutUser, refreshTokens,
} from '../services/authService.js';

const router = Router();

/** POST /api/auth/register */
router.post('/register', authLimiter,
  body('firstName').trim().notEmpty().isLength({ max: 80 }),
  body('lastName').trim().notEmpty().isLength({ max: 80 }),
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8, max: 128 }),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: 'Validation failed', details: errors.array() });

    await registerUser(req.body);
    res.status(202).json({ message: 'If this address can be registered, a verification email will be sent.' });
  }
);

/** POST /api/auth/login */
router.post('/login', authLimiter,
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: 'Validation failed', details: errors.array() });

    const result = await loginUser(req.body);
    res.json(result);
  }
);

/** POST /api/auth/demo — instant demo access */
router.post('/demo', authLimiter, async (_req, res) => {
  const result = await demoLogin();
  res.json(result);
});

/** POST /api/auth/refresh — rotate refresh token */
router.post('/refresh', async (req, res) => {
  const refreshToken = req.body.refreshToken ?? req.cookies?.PP_REFRESH;
  const result = await refreshTokens(refreshToken);
  res.json(result);
});

/** POST /api/auth/logout */
router.post('/logout', authenticate, (req, res) => {
  const refreshToken = req.body.refreshToken ?? req.cookies?.PP_REFRESH;
  logoutUser(refreshToken);
  res.status(204).end();
});

/** GET /api/auth/me — current user info */
router.get('/me', authenticate, (req, res) => {
  res.json({ userId: req.user.userId, tenantId: req.user.tenantId, role: req.user.role });
});

export default router;
