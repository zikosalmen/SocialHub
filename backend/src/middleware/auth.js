import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { db } from '../db/database.js';

/**
 * Verifies Authorization: Bearer <token> and injects req.user = { userId, tenantId, role }
 */
export function authenticate(req, res, next) {
  const header = req.headers['authorization'];
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }
  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    const userId = payload.sub;
    const tenantId = payload.tenant_id;

    if (!userId || !tenantId) {
      return res.status(401).json({ error: 'Token missing required claims' });
    }

    // Live membership check (mirrors Java TenantContextResolver)
    const membership = db.prepare(
      'SELECT role FROM tenant_memberships WHERE tenant_id = ? AND user_id = ?'
    ).get(tenantId, userId);

    if (!membership) {
      return res.status(403).json({ error: 'User is not a member of this workspace' });
    }

    req.user = { userId, tenantId, role: membership.role };
    req.userId = userId;
    req.tenantId = tenantId;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired', code: 'TOKEN_EXPIRED' });
    }
    return res.status(401).json({ error: 'Invalid token' });
  }
}

/**
 * Requires OWNER or ADMIN role (manager gate)
 */
export function requireManager(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  if (!['OWNER', 'ADMIN'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Manager role required (OWNER or ADMIN)' });
  }
  next();
}

/**
 * Issues an access JWT (60d default)
 */
export function signAccessToken(userId, tenantId) {
  return jwt.sign({ sub: userId, tenant_id: tenantId }, env.JWT_SECRET, {
    expiresIn: env.JWT_ACCESS_TTL,
    issuer: 'pagepilot',
    audience: 'pagepilot-app',
  });
}
