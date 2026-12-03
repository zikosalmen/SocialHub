import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load root .env (3 levels up from backend/src/config/) then backend/.env, then cwd .env
dotenv.config({ path: path.resolve(__dirname, '../../../.env') }); // project root .env
dotenv.config({ path: path.resolve(__dirname, '../../.env') });   // backend/.env
dotenv.config();                                                    // cwd fallback

function require(key) {
  const v = process.env[key];
  if (!v) throw new Error(`Missing required environment variable: ${key}`);
  return v;
}

function optional(key, def = '') {
  return process.env[key] ?? def;
}

const backendRoot = path.resolve(__dirname, '../..');
const rawDbPath = process.env.DATABASE_PATH || './data/pagepilot.db';
const resolvedDbPath = path.isAbsolute(rawDbPath)
  ? rawDbPath
  : path.resolve(backendRoot, rawDbPath);

export const env = {
  PORT: parseInt(optional('PORT', '8080'), 10),
  NODE_ENV: optional('NODE_ENV', 'development'),
  FRONTEND_URL: optional('FRONTEND_URL', 'http://localhost:3000'),

  DATABASE_PATH: resolvedDbPath,

  JWT_SECRET: optional('JWT_SECRET', 'dev-secret-change-in-production-32chars'),
  JWT_ACCESS_TTL: optional('JWT_ACCESS_TTL', '60d'),
  JWT_REFRESH_TTL: optional('JWT_REFRESH_TTL', '60d'),

  TOKEN_ENCRYPTION_KEY: optional('TOKEN_ENCRYPTION_KEY', '0'.repeat(64)),

  META_APP_ID: optional('META_APP_ID'),
  META_APP_SECRET: optional('META_APP_SECRET'),
  META_WEBHOOK_VERIFY_TOKEN: optional('META_WEBHOOK_VERIFY_TOKEN', 'pagepilot-local-verify'),
  META_GRAPH_VERSION: optional('META_GRAPH_VERSION', 'v27.0'),
  META_GRAPH_BASE_URL: optional('META_GRAPH_BASE_URL', 'https://graph.facebook.com'),
  META_OAUTH_CALLBACK_URL: optional('META_OAUTH_CALLBACK_URL', 'http://localhost:8080/api/meta/oauth/callback'),

  RATE_LIMIT_WINDOW_MS: parseInt(optional('RATE_LIMIT_WINDOW_MS', '900000'), 10),
  RATE_LIMIT_MAX: parseInt(optional('RATE_LIMIT_MAX', '100'), 10),
  AUTH_RATE_LIMIT_MAX: parseInt(optional('AUTH_RATE_LIMIT_MAX', '10'), 10),

  CACHE_TTL_CATALOGUE: parseInt(optional('CACHE_TTL_CATALOGUE', '300'), 10),
  CACHE_TTL_PROFILE: parseInt(optional('CACHE_TTL_PROFILE', '120'), 10),
  CACHE_TTL_PAGES: parseInt(optional('CACHE_TTL_PAGES', '60'), 10),

  // Supabase integration
  SUPABASE_URL: optional('SUPABASE_URL', ''),
  SUPABASE_SECRET_KEY: optional('SUPABASE_Secret_KEY', optional('SUPABASE_KEY', '')),

  // AI / Groq
  GROQ_API_KEY: optional('GROQ_API_KEY', optional('GROQ_KEY', '')),

  // Facebook / Meta (extra aliases from root .env)
  META_PAGE_ACCESS_TOKEN: optional('META_PAGE_ACCESS_TOKEN', ''),
  META_PAGE_ID: optional('META_PAGE_ID', ''),
};
