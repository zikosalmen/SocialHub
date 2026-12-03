import { createHash } from 'crypto';
import bcrypt from 'bcryptjs';
import { v4 as uuid } from 'uuid';
import { db } from '../db/database.js';
import { signAccessToken } from '../middleware/auth.js';
import { createError } from '../middleware/errorHandler.js';

const BCRYPT_ROUNDS = 10;
const DEMO_EMAIL = 'admin@pagepilot.tn';
const DEMO_PASSWORD = 'Password123!';

function hashToken(token) {
  return createHash('sha256').update(token).digest('base64url').slice(0, 43);
}

function hashSync(token) {
  return createHash('sha256').update(token).digest('base64url').slice(0, 43);
}

/** Register a new user and create their tenant workspace */
export async function registerUser({ firstName, lastName, email, password, phone }) {
  const emailNorm = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email_normalized = ?').get(emailNorm);
  if (existing) return; // Silently ignore to prevent account enumeration

  const uid = uuid();
  const tid = uuid();
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const now = new Date().toISOString();

  const insert = db.transaction(() => {
    db.prepare(`INSERT INTO users (id,first_name,last_name,email,email_normalized,phone_e164,password_hash,email_verified_at,created_at) VALUES (?,?,?,?,?,?,?,?,?)`).run(uid, firstName, lastName, email, emailNorm, phone ?? '', passwordHash, now, now);
    db.prepare(`INSERT INTO tenants (id,name,default_language,created_at) VALUES (?,?,?,?)`).run(tid, `${firstName}'s Workspace`, 'fr', now);
    db.prepare(`INSERT INTO tenant_memberships (tenant_id,user_id,role,created_at) VALUES (?,?,?,?)`).run(tid, uid, 'OWNER', now);
    db.prepare(`INSERT INTO tenant_onboarding (tenant_id,brand_name,tone,languages_json,rules_text,examples_text,hours_text,shipping_policy,return_policy,enabled_services_json,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(tid, '', '', '["fr"]', '', '', '', '', '', '[]', now);
  });
  insert();
}

/** Login and return JWT + refresh token */
export async function loginUser({ email, password }) {
  const emailNorm = email.trim().toLowerCase();
  const user = db.prepare('SELECT * FROM users WHERE email_normalized = ?').get(emailNorm);

  if (!user) {
    // Constant-time dummy compare to prevent timing attacks
    await bcrypt.compare(password, '$2b$10$dummyhashforenumerationprotection12345678');
    throw createError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    throw createError(423, 'Account temporarily locked. Try again later.', 'ACCOUNT_LOCKED');
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    db.prepare('UPDATE users SET failed_login_count = failed_login_count + 1 WHERE id = ?').run(user.id);
    throw createError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  // Reset failed count
  db.prepare('UPDATE users SET failed_login_count = 0, locked_until = NULL WHERE id = ?').run(user.id);

  // Get tenant membership
  const membership = db.prepare('SELECT tenant_id, role FROM tenant_memberships WHERE user_id = ? LIMIT 1').get(user.id);
  if (!membership) throw createError(403, 'No workspace found for this user', 'NO_WORKSPACE');

  const accessToken = signAccessToken(user.id, membership.tenant_id);
  const refreshToken = uuid();
  const now = new Date();
  const refreshExpires = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000); // 60 days

  db.prepare(`INSERT INTO refresh_tokens (token_hash,family_id,user_id,expires_at,issued_at) VALUES (?,?,?,?,?)`).run(hashSync(refreshToken), uuid(), user.id, refreshExpires.toISOString(), now.toISOString());

  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      firstName: user.first_name,
      lastName: user.last_name,
      email: user.email,
      tenantId: membership.tenant_id,
      role: membership.role,
    },
  };
}

/** Demo login — returns JWT for the pre-seeded demo account (creates it with correct bcrypt hash on first call) */
export async function demoLogin() {
  const emailNorm = DEMO_EMAIL.toLowerCase();
  let user = db.prepare('SELECT * FROM users WHERE email_normalized = ?').get(emailNorm);

  if (!user) {
    throw createError(503, 'Demo account not configured', 'DEMO_UNAVAILABLE');
  }

  // Lazily fix the placeholder hash on first real attempt
  const isPlaceholder = user.password_hash.includes('placeholder');
  if (isPlaceholder) {
    const realHash = await bcrypt.hash(DEMO_PASSWORD, BCRYPT_ROUNDS);
    db.prepare('UPDATE users SET password_hash = ?, email_verified_at = ? WHERE id = ?').run(realHash, new Date().toISOString(), user.id);
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  }

  const membership = db.prepare('SELECT tenant_id, role FROM tenant_memberships WHERE user_id = ? LIMIT 1').get(user.id);
  const accessToken = signAccessToken(user.id, membership.tenant_id);

  return {
    accessToken,
    user: {
      id: user.id,
      firstName: user.first_name,
      lastName: user.last_name,
      email: user.email,
      tenantId: membership.tenant_id,
      role: membership.role,
    },
  };
}

/** Logout — revoke the refresh token from the cookie/body */
export function logoutUser(refreshToken) {
  if (!refreshToken) return;
  const hash = hashSync(refreshToken);
  db.prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ?').run(new Date().toISOString(), hash);
}

/** Rotate refresh token */
export async function refreshTokens(oldRefreshToken) {
  if (!oldRefreshToken) throw createError(400, 'Refresh token required', 'NO_REFRESH_TOKEN');
  const hash = hashSync(oldRefreshToken);
  const record = db.prepare('SELECT * FROM refresh_tokens WHERE token_hash = ?').get(hash);

  if (!record || record.revoked_at || new Date(record.expires_at) < new Date()) {
    // Token reuse detection: revoke the whole family
    if (record) {
      db.prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE family_id = ?').run(new Date().toISOString(), record.family_id);
    }
    throw createError(401, 'Refresh token is invalid or expired', 'REFRESH_TOKEN_INVALID');
  }

  const membership = db.prepare('SELECT tenant_id, role FROM tenant_memberships WHERE user_id = ? LIMIT 1').get(record.user_id);
  const accessToken = signAccessToken(record.user_id, membership.tenant_id);

  const newRefreshToken = uuid();
  const now = new Date();
  const refreshExpires = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
  const newHash = hashSync(newRefreshToken);

  db.transaction(() => {
    db.prepare('UPDATE refresh_tokens SET revoked_at = ?, replaced_by_hash = ? WHERE token_hash = ?').run(now.toISOString(), newHash, hash);
    db.prepare(`INSERT INTO refresh_tokens (token_hash,family_id,user_id,expires_at,issued_at) VALUES (?,?,?,?,?)`).run(newHash, record.family_id, record.user_id, refreshExpires.toISOString(), now.toISOString());
  })();

  return { accessToken, refreshToken: newRefreshToken };
}
