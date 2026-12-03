import { createHash, createCipheriv, createDecipheriv, randomBytes } from 'crypto';
import { env } from '../config/env.js';

// Derive an exact 32-byte key for AES-256-GCM safely
function getEncryptionKey() {
  const raw = env.TOKEN_ENCRYPTION_KEY || 'pagepilot-default-secret-encryption-key-2026';
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return createHash('sha256').update(raw).digest();
}

const KEY = getEncryptionKey();

export function hashToken(token) {
  return createHash('sha256').update(token).digest('base64url').slice(0, 43);
}

export function encryptToken(plaintext) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', KEY, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString('base64');
}

export function decryptToken(ciphertext) {
  const buf = Buffer.from(ciphertext, 'base64');
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const enc = buf.subarray(28);
  const decipher = createDecipheriv('aes-256-gcm', KEY, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
}
