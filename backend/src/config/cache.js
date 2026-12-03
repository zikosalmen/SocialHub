import NodeCache from 'node-cache';
import { env } from '../config/env.js';

// Catalogue cache — per-tenant XML
export const catalogueCache = new NodeCache({ stdTTL: env.CACHE_TTL_CATALOGUE, checkperiod: 60 });

// Profile cache
export const profileCache = new NodeCache({ stdTTL: env.CACHE_TTL_PROFILE, checkperiod: 30 });

// Pages cache
export const pagesCache = new NodeCache({ stdTTL: env.CACHE_TTL_PAGES, checkperiod: 30 });

// General short-lived cache (60s)
export const shortCache = new NodeCache({ stdTTL: 60, checkperiod: 10 });

/** Invalidate all caches for a given tenant */
export function invalidateTenant(tenantId) {
  catalogueCache.del(`catalogue:${tenantId}`);
  profileCache.del(`profile:${tenantId}`);
  pagesCache.del(`pages:${tenantId}`);
}
