import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'fs';
import { dirname } from 'path';
import { env } from '../config/env.js';

function initDb() {
  mkdirSync(dirname(env.DATABASE_PATH), { recursive: true });
  const db = new DatabaseSync(env.DATABASE_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA synchronous = NORMAL;');

  // Compatibility transaction wrapper
  db.transaction = (fn) => (...args) => {
    db.exec('BEGIN IMMEDIATE;');
    try {
      const res = fn(...args);
      db.exec('COMMIT;');
      return res;
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  };

  applySchema(db);
  return db;
}

function applySchema(db) {
  // =========================================================
  // DOMAIN 1 — Auth & IAM
  // =========================================================
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      email TEXT NOT NULL,
      email_normalized TEXT NOT NULL UNIQUE,
      phone_e164 TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      email_verified_at TEXT,
      failed_login_count INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tenants (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      default_language TEXT DEFAULT 'fr',
      ai_provider TEXT DEFAULT 'gemini',
      ai_api_key TEXT,
      gemini_api_key TEXT,
      groq_api_key TEXT,
      ai_model TEXT DEFAULT 'gemini-1.5-flash',
      meta_access_token TEXT,
      meta_page_id TEXT,
      meta_page_name TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subscription_plans (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      display_name TEXT NOT NULL,
      price_monthly REAL NOT NULL DEFAULT 0,
      price_yearly REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'TND',
      max_pages INTEGER NOT NULL DEFAULT 3,
      max_ai_replies_per_month INTEGER NOT NULL DEFAULT 50,
      max_messages_per_month INTEGER NOT NULL DEFAULT 500,
      max_members INTEGER NOT NULL DEFAULT 2,
      max_catalogue_products INTEGER NOT NULL DEFAULT 100,
      features_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tenant_memberships (
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('OWNER', 'ADMIN', 'AGENT', 'READER')),
      created_at TEXT NOT NULL,
      PRIMARY KEY (tenant_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS tenant_memberships_user_idx
      ON tenant_memberships(user_id, tenant_id);

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      token_hash TEXT PRIMARY KEY,
      family_id TEXT NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      issued_at TEXT NOT NULL,
      revoked_at TEXT,
      replaced_by_hash TEXT
    );

    CREATE INDEX IF NOT EXISTS refresh_tokens_user_idx ON refresh_tokens(user_id);
    CREATE INDEX IF NOT EXISTS refresh_tokens_family_idx ON refresh_tokens(family_id);

    CREATE TABLE IF NOT EXISTS email_verification_tokens (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      consumed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      consumed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      tenant_id TEXT REFERENCES tenants(id),
      session_token_hash TEXT NOT NULL UNIQUE,
      ip_address TEXT,
      user_agent TEXT,
      device_type TEXT CHECK(device_type IN ('desktop','mobile','tablet','api')),
      last_active_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_audit_log (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id),
      tenant_id TEXT REFERENCES tenants(id),
      action TEXT NOT NULL,
      ip_address TEXT,
      user_agent TEXT,
      metadata_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS member_invitations (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      invited_email TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('ADMIN','AGENT','READER')),
      token_hash TEXT NOT NULL UNIQUE,
      invited_by TEXT NOT NULL REFERENCES users(id),
      expires_at TEXT NOT NULL,
      accepted_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS user_sessions_user_idx ON user_sessions(user_id, expires_at);
    CREATE INDEX IF NOT EXISTS user_audit_log_tenant_idx ON user_audit_log(tenant_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS user_audit_log_user_idx ON user_audit_log(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS member_invitations_token_idx ON member_invitations(token_hash);
    CREATE INDEX IF NOT EXISTS member_invitations_tenant_idx ON member_invitations(tenant_id, expires_at);
  `);

  // ALTER TABLE — new columns on users (try/catch each, SQLite errors if column already exists)
  for (const col of [
    'ALTER TABLE users ADD COLUMN updated_at TEXT',
    'ALTER TABLE users ADD COLUMN deleted_at TEXT',
    'ALTER TABLE users ADD COLUMN avatar_url TEXT',
    "ALTER TABLE users ADD COLUMN locale TEXT DEFAULT 'fr'",
    "ALTER TABLE users ADD COLUMN timezone TEXT DEFAULT 'Africa/Tunis'",
  ]) { try { db.exec(col); } catch {} }

  // ALTER TABLE — new columns on tenants
  for (const col of [
    'ALTER TABLE tenants ADD COLUMN slug TEXT',
    'ALTER TABLE tenants ADD COLUMN plan_id TEXT REFERENCES subscription_plans(id)',
    'ALTER TABLE tenants ADD COLUMN trial_ends_at TEXT',
    'ALTER TABLE tenants ADD COLUMN deleted_at TEXT',
    'ALTER TABLE tenants ADD COLUMN updated_at TEXT',
    'ALTER TABLE tenants ADD COLUMN logo_url TEXT',
    'ALTER TABLE tenants ADD COLUMN website_url TEXT',
    "ALTER TABLE tenants ADD COLUMN country TEXT DEFAULT 'TN'",
    "ALTER TABLE tenants ADD COLUMN currency TEXT DEFAULT 'TND'",
    'ALTER TABLE tenants ADD COLUMN gemini_api_key TEXT',
    'ALTER TABLE tenants ADD COLUMN groq_api_key TEXT',
  ]) { try { db.exec(col); } catch {} }

  // Try to add UNIQUE index on tenants.slug (may already exist)
  try { db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS tenants_slug_uidx ON tenants(slug) WHERE slug IS NOT NULL;`); } catch {}

  // ALTER TABLE — new columns on tenant_memberships
  for (const col of [
    'ALTER TABLE tenant_memberships ADD COLUMN invited_by TEXT REFERENCES users(id)',
    'ALTER TABLE tenant_memberships ADD COLUMN updated_at TEXT',
  ]) { try { db.exec(col); } catch {} }

  // =========================================================
  // DOMAIN 2 — SaaS Billing & Plans
  // =========================================================
  db.exec(`
    CREATE TABLE IF NOT EXISTS tenant_subscriptions (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL UNIQUE REFERENCES tenants(id) ON DELETE CASCADE,
      plan_id TEXT NOT NULL REFERENCES subscription_plans(id),
      status TEXT NOT NULL CHECK(status IN ('TRIALING','ACTIVE','PAST_DUE','CANCELED','EXPIRED')) DEFAULT 'TRIALING',
      current_period_start TEXT NOT NULL,
      current_period_end TEXT NOT NULL,
      cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
      canceled_at TEXT,
      stripe_subscription_id TEXT UNIQUE,
      stripe_customer_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tenant_usage (
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      period TEXT NOT NULL DEFAULT (strftime('%Y-%m', 'now')),
      ai_replies_count INTEGER NOT NULL DEFAULT 0,
      messages_received_count INTEGER NOT NULL DEFAULT 0,
      posts_generated_count INTEGER NOT NULL DEFAULT 0,
      ai_tokens_used INTEGER NOT NULL DEFAULT 0,
      pages_connected INTEGER NOT NULL DEFAULT 0,
      catalogue_products INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (tenant_id, period)
    );

    CREATE TABLE IF NOT EXISTS usage_snapshots (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      period TEXT NOT NULL,
      ai_replies_count INTEGER NOT NULL DEFAULT 0,
      messages_received_count INTEGER NOT NULL DEFAULT 0,
      posts_generated_count INTEGER NOT NULL DEFAULT 0,
      ai_tokens_used INTEGER NOT NULL DEFAULT 0,
      snapshot_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      subscription_id TEXT REFERENCES tenant_subscriptions(id),
      invoice_number TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL CHECK(status IN ('DRAFT','OPEN','PAID','VOID','UNCOLLECTIBLE')) DEFAULT 'DRAFT',
      currency TEXT NOT NULL DEFAULT 'TND',
      subtotal_amount REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      due_date TEXT,
      paid_at TEXT,
      stripe_invoice_id TEXT UNIQUE,
      pdf_url TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS invoice_line_items (
      id TEXT PRIMARY KEY,
      invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      description TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL,
      total_price REAL NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS tenant_subscriptions_plan_idx ON tenant_subscriptions(plan_id, status);
    CREATE INDEX IF NOT EXISTS tenant_usage_period_idx ON tenant_usage(tenant_id, period);
    CREATE INDEX IF NOT EXISTS invoices_tenant_idx ON invoices(tenant_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS invoices_status_idx ON invoices(status, due_date);
  `);

  // =========================================================
  // DOMAIN 3 — Tenant Configuration
  // =========================================================
  db.exec(`
    CREATE TABLE IF NOT EXISTS tenant_catalogues (
      tenant_id TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
      xml_content TEXT NOT NULL,
      product_count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS catalogue_import_history (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      source_type TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('SUCCEEDED', 'FAILED')),
      imported_rows INTEGER NOT NULL DEFAULT 0,
      added_count INTEGER NOT NULL DEFAULT 0,
      updated_count INTEGER NOT NULL DEFAULT 0,
      removed_count INTEGER NOT NULL DEFAULT 0,
      safe_error_code TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS catalogue_import_history_tenant_idx
      ON catalogue_import_history(tenant_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS tenant_onboarding (
      tenant_id TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
      brand_name TEXT NOT NULL DEFAULT '',
      tone TEXT NOT NULL DEFAULT '',
      languages_json TEXT NOT NULL DEFAULT '["fr"]',
      rules_text TEXT NOT NULL DEFAULT '',
      examples_text TEXT NOT NULL DEFAULT '',
      hours_text TEXT NOT NULL DEFAULT '',
      shipping_policy TEXT NOT NULL DEFAULT '',
      return_policy TEXT NOT NULL DEFAULT '',
      enabled_services_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tenant_api_secrets (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      secret_type TEXT NOT NULL CHECK(secret_type IN ('AI_GEMINI','AI_GROQ','AI_OPENAI','META_APP','SUPABASE','CUSTOM')),
      encrypted_value TEXT NOT NULL,
      iv TEXT NOT NULL,
      auth_tag TEXT NOT NULL,
      label TEXT NOT NULL DEFAULT '',
      provider TEXT NOT NULL DEFAULT '',
      model TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      last_tested_at TEXT,
      test_status TEXT CHECK(test_status IN ('OK','FAILED','UNKNOWN')) DEFAULT 'UNKNOWN',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(tenant_id, secret_type, label)
    );

    CREATE TABLE IF NOT EXISTS tenant_notifications (
      tenant_id TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
      email_new_message INTEGER NOT NULL DEFAULT 1,
      email_weekly_report INTEGER NOT NULL DEFAULT 1,
      email_billing INTEGER NOT NULL DEFAULT 1,
      push_new_message INTEGER NOT NULL DEFAULT 0,
      webhook_url TEXT DEFAULT '',
      webhook_secret TEXT DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tenant_integrations (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      integration_type TEXT NOT NULL CHECK(integration_type IN ('SUPABASE','REST_API','MONGODB','WOOCOMMERCE','SHOPIFY','CUSTOM')),
      name TEXT NOT NULL,
      config_json TEXT NOT NULL DEFAULT '{}',
      encrypted_credentials TEXT DEFAULT '',
      iv TEXT DEFAULT '',
      auth_tag TEXT DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('ACTIVE','INACTIVE','ERROR')) DEFAULT 'INACTIVE',
      last_sync_at TEXT,
      last_sync_status TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(tenant_id, integration_type, name)
    );

    CREATE INDEX IF NOT EXISTS tenant_api_secrets_tenant_idx ON tenant_api_secrets(tenant_id, secret_type, is_active);
  `);

  // =========================================================
  // DOMAIN 4 — Meta / Facebook
  // =========================================================
  db.exec(`
    CREATE TABLE IF NOT EXISTS meta_oauth_states (
      flow_id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      state_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meta_oauth_pending (
      flow_id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      pages_json TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meta_pages (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      external_page_id TEXT NOT NULL,
      page_name TEXT NOT NULL,
      category TEXT DEFAULT '',
      encrypted_page_token TEXT NOT NULL,
      token_expires_at TEXT,
      connected_by TEXT NOT NULL REFERENCES users(id),
      connected_at TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      auto_reply_enabled INTEGER NOT NULL DEFAULT 1,
      avatar_url TEXT,
      access_token TEXT,
      UNIQUE(tenant_id, external_page_id)
    );

    CREATE INDEX IF NOT EXISTS meta_pages_tenant_idx ON meta_pages(tenant_id, enabled);

    CREATE TABLE IF NOT EXISTS customer_conversations (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      external_page_id TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_avatar TEXT,
      customer_profile_url TEXT,
      customer_contact TEXT,
      last_message_text TEXT,
      last_message_at TEXT NOT NULL,
      unread_count INTEGER DEFAULT 0,
      status TEXT DEFAULT 'ACTIVE',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(tenant_id, external_page_id, customer_id)
    );

    CREATE INDEX IF NOT EXISTS idx_conversations_page ON customer_conversations(tenant_id, external_page_id, last_message_at DESC);

    CREATE TABLE IF NOT EXISTS conversation_messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES customer_conversations(id) ON DELETE CASCADE,
      tenant_id TEXT NOT NULL,
      external_page_id TEXT NOT NULL,
      sender_type TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      sender_avatar TEXT,
      message_text TEXT NOT NULL,
      confidence REAL,
      ai_provider TEXT,
      ai_model TEXT,
      action_type TEXT DEFAULT 'REPLY',
      grounded_products TEXT,
      sent_to_meta INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_messages_conv ON conversation_messages(conversation_id, created_at ASC);

    CREATE TABLE IF NOT EXISTS meta_webhook_events (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      external_page_id TEXT NOT NULL,
      external_event_key TEXT,
      source_id TEXT,
      sender_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      body_text TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      reply_window_expires_at TEXT,
      received_at TEXT NOT NULL,
      reply_sent_at TEXT,
      reply_message TEXT,
      reply_external_id TEXT
    );

    CREATE INDEX IF NOT EXISTS meta_webhook_events_tenant_idx
      ON meta_webhook_events(tenant_id, occurred_at DESC);

    CREATE TABLE IF NOT EXISTS meta_webhook_deliveries (
      id TEXT PRIMARY KEY,
      payload_json TEXT,
      status TEXT NOT NULL CHECK (status IN ('PENDING', 'PROCESSING', 'PROCESSED', 'FAILED')),
      attempts INTEGER NOT NULL DEFAULT 0,
      received_at TEXT NOT NULL,
      processed_at TEXT,
      last_error TEXT
    );

    CREATE TABLE IF NOT EXISTS meta_ai_drafts (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES meta_webhook_events(id) ON DELETE CASCADE,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      draft_text TEXT NOT NULL,
      ai_provider TEXT NOT NULL DEFAULT 'gemini',
      ai_model TEXT NOT NULL DEFAULT 'gemini-1.5-flash',
      prompt_tokens INTEGER DEFAULT 0,
      completion_tokens INTEGER DEFAULT 0,
      was_sent INTEGER NOT NULL DEFAULT 0,
      sent_at TEXT,
      discarded_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meta_post_scheduler (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      page_id TEXT NOT NULL REFERENCES meta_pages(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      media_urls_json TEXT NOT NULL DEFAULT '[]',
      scheduled_at TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('PENDING','PUBLISHING','PUBLISHED','FAILED','CANCELED')) DEFAULT 'PENDING',
      external_post_id TEXT,
      error_message TEXT,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      published_at TEXT
    );

    CREATE INDEX IF NOT EXISTS meta_ai_drafts_event_idx ON meta_ai_drafts(event_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS meta_post_scheduler_tenant_idx ON meta_post_scheduler(tenant_id, status, scheduled_at);
  `);

  // ALTER TABLE — new columns on meta_pages
  for (const col of [
    'ALTER TABLE meta_pages ADD COLUMN followers_count INTEGER DEFAULT 0',
    "ALTER TABLE meta_pages ADD COLUMN page_category TEXT DEFAULT ''",
    'ALTER TABLE meta_pages ADD COLUMN last_synced_at TEXT',
    'ALTER TABLE meta_pages ADD COLUMN auto_reply_enabled INTEGER NOT NULL DEFAULT 1',
    'ALTER TABLE meta_pages ADD COLUMN avatar_url TEXT',
    'ALTER TABLE meta_pages ADD COLUMN access_token TEXT',
    'ALTER TABLE tenants ADD COLUMN ai_auto_reply_enabled INTEGER NOT NULL DEFAULT 1',
    "ALTER TABLE meta_pages ADD COLUMN messages_prompt TEXT DEFAULT 'Tu es un assistant service client professionnel et chaleureux. Réponds de façon concise, bienveillante et précise.'",
    "ALTER TABLE meta_pages ADD COLUMN comments_prompt TEXT DEFAULT 'Tu es un community manager chaleureux et engageant. Réponds aux commentaires Facebook en 1 à 2 phrases polies et conviviales.'",
  ]) { try { db.exec(col); } catch {} }

  // =========================================================
  // DOMAIN 5 — AI Content Generation
  // =========================================================
  db.exec(`
    CREATE TABLE IF NOT EXISTS post_generation_jobs (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      page_id TEXT REFERENCES meta_pages(id),
      topic TEXT NOT NULL,
      context_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL CHECK(status IN ('PENDING','PROCESSING','COMPLETED','FAILED')) DEFAULT 'PENDING',
      drafts_count INTEGER NOT NULL DEFAULT 0,
      ai_provider TEXT NOT NULL DEFAULT 'gemini',
      ai_model TEXT NOT NULL DEFAULT 'gemini-1.5-flash',
      prompt_tokens INTEGER DEFAULT 0,
      completion_tokens INTEGER DEFAULT 0,
      error_message TEXT,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS post_generation_drafts (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL REFERENCES post_generation_jobs(id) ON DELETE CASCADE,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      hashtags_json TEXT NOT NULL DEFAULT '[]',
      tone TEXT NOT NULL DEFAULT '',
      score REAL DEFAULT 0,
      is_selected INTEGER NOT NULL DEFAULT 0,
      selected_at TEXT,
      published_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_content_cache (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      prompt_hash TEXT NOT NULL,
      response_text TEXT NOT NULL,
      ai_provider TEXT NOT NULL,
      ai_model TEXT NOT NULL,
      prompt_tokens INTEGER DEFAULT 0,
      completion_tokens INTEGER DEFAULT 0,
      hit_count INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      UNIQUE(tenant_id, prompt_hash)
    );

    CREATE TABLE IF NOT EXISTS ai_usage_log (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      user_id TEXT REFERENCES users(id),
      feature TEXT NOT NULL CHECK(feature IN ('INBOX_REPLY','POST_GENERATION','CATALOGUE_ANALYSIS','CUSTOM')),
      ai_provider TEXT NOT NULL,
      ai_model TEXT NOT NULL,
      prompt_tokens INTEGER NOT NULL DEFAULT 0,
      completion_tokens INTEGER NOT NULL DEFAULT 0,
      latency_ms INTEGER DEFAULT 0,
      status TEXT NOT NULL CHECK(status IN ('SUCCESS','ERROR')) DEFAULT 'SUCCESS',
      error_code TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS post_generation_jobs_tenant_idx ON post_generation_jobs(tenant_id, created_at DESC, status);
    CREATE INDEX IF NOT EXISTS post_generation_drafts_job_idx ON post_generation_drafts(job_id, is_selected);
    CREATE INDEX IF NOT EXISTS ai_content_cache_lookup_idx ON ai_content_cache(tenant_id, prompt_hash, expires_at);
    CREATE INDEX IF NOT EXISTS ai_usage_log_tenant_idx ON ai_usage_log(tenant_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS ai_usage_log_feature_idx ON ai_usage_log(tenant_id, feature, created_at DESC);
  `);

  // =========================================================
  // DOMAIN 6 — Operations & Observability
  // =========================================================
  db.exec(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      tenant_id TEXT REFERENCES tenants(id) ON DELETE SET NULL,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      resource_id TEXT,
      old_value_json TEXT,
      new_value_json TEXT,
      ip_address TEXT,
      user_agent TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS system_logs (
      id TEXT PRIMARY KEY,
      level TEXT NOT NULL CHECK(level IN ('DEBUG','INFO','WARN','ERROR','FATAL')),
      service TEXT NOT NULL DEFAULT 'api',
      message TEXT NOT NULL,
      stack_trace TEXT,
      context_json TEXT,
      tenant_id TEXT,
      user_id TEXT,
      request_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS feature_flags (
      id TEXT PRIMARY KEY,
      key TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      is_enabled INTEGER NOT NULL DEFAULT 0,
      rollout_percentage INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tenant_feature_flags (
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      flag_key TEXT NOT NULL REFERENCES feature_flags(key) ON DELETE CASCADE,
      is_enabled INTEGER NOT NULL DEFAULT 1,
      override_reason TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      PRIMARY KEY (tenant_id, flag_key)
    );

    CREATE TABLE IF NOT EXISTS rate_limit_violations (
      id TEXT PRIMARY KEY,
      ip_address TEXT NOT NULL,
      user_id TEXT REFERENCES users(id),
      endpoint TEXT NOT NULL,
      violation_count INTEGER NOT NULL DEFAULT 1,
      first_violation_at TEXT NOT NULL,
      last_violation_at TEXT NOT NULL,
      blocked_until TEXT
    );

    CREATE INDEX IF NOT EXISTS audit_logs_tenant_idx ON audit_logs(tenant_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS audit_logs_resource_idx ON audit_logs(resource_type, resource_id);
    CREATE INDEX IF NOT EXISTS system_logs_level_idx ON system_logs(level, created_at DESC);
    CREATE INDEX IF NOT EXISTS system_logs_tenant_idx ON system_logs(tenant_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS rate_limit_violations_ip_idx ON rate_limit_violations(ip_address, last_violation_at);
  `);

  // =========================================================
  // DOMAIN 8 — Comments & AutoPosts
  // =========================================================
  db.exec(`
    CREATE TABLE IF NOT EXISTS post_comments (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      external_page_id TEXT NOT NULL,
      external_post_id TEXT NOT NULL DEFAULT 'post-demo-001',
      post_preview TEXT NOT NULL DEFAULT 'Publication r\u00E9cente',
      commenter_id TEXT NOT NULL,
      commenter_name TEXT NOT NULL,
      commenter_avatar TEXT,
      commenter_profile_url TEXT,
      comment_text TEXT NOT NULL,
      reply_text TEXT,
      reply_sent_at TEXT,
      ai_draft_text TEXT,
      ai_confidence REAL,
      is_read INTEGER NOT NULL DEFAULT 0,
      auto_reply_enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS post_comments_page_idx ON post_comments(tenant_id, external_page_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS post_comments_post_idx ON post_comments(external_post_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS autopost_schedules (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      external_page_id TEXT NOT NULL,
      is_enabled INTEGER NOT NULL DEFAULT 0,
      posts_per_day INTEGER NOT NULL DEFAULT 4,
      post_times_json TEXT NOT NULL DEFAULT '["08:00","12:00","17:00","20:00"]',
      ai_prompt TEXT NOT NULL DEFAULT 'Cr\u00E9e une publication engageante pour notre page Facebook.',
      ai_model TEXT,
      ai_provider TEXT,
      language TEXT NOT NULL DEFAULT 'fr',
      include_products INTEGER NOT NULL DEFAULT 1,
      last_run_at TEXT,
      next_run_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(tenant_id, external_page_id)
    );

    CREATE TABLE IF NOT EXISTS autopost_history (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      external_page_id TEXT NOT NULL,
      schedule_id TEXT REFERENCES autopost_schedules(id),
      post_content TEXT NOT NULL,
      ai_model TEXT,
      ai_provider TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','PUBLISHED','FAILED','DRAFT')),
      scheduled_at TEXT,
      published_at TEXT,
      fb_post_id TEXT,
      error_message TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS autopost_history_page_idx ON autopost_history(tenant_id, external_page_id, created_at DESC);
  `);

  // ALTER TABLE — comments_auto_reply_enabled on meta_pages & title/image_url on autopost_history
  try { db.exec('ALTER TABLE meta_pages ADD COLUMN comments_auto_reply_enabled INTEGER NOT NULL DEFAULT 1'); } catch {}
  try { db.exec('ALTER TABLE autopost_history ADD COLUMN title TEXT'); } catch {}
  try { db.exec('ALTER TABLE autopost_history ADD COLUMN image_url TEXT'); } catch {}

  // =========================================================
  // SEED DATA
  // =========================================================
  db.exec(`
    -- Subscription plans
    INSERT OR IGNORE INTO subscription_plans
      (id, name, display_name, price_monthly, price_yearly, currency, max_pages, max_ai_replies_per_month, max_messages_per_month, max_members, max_catalogue_products, features_json, sort_order, created_at)
    VALUES
      ('plan-free',       'FREE',       'Gratuit',        0,  0,   'TND',  3,  50,    500,    2,  100,   '["inbox_replies","post_generation"]', 0, datetime('now')),
      ('plan-starter',    'STARTER',    'Starter',       29, 290,  'TND', 10, 500,   5000,    5, 1000,   '["inbox_replies","post_generation","catalogue_import","analytics_basic"]', 1, datetime('now')),
      ('plan-pro',        'PRO',        'Professionnel', 99, 990,  'TND', 50, 5000, 50000,   20, 10000,  '["inbox_replies","post_generation","catalogue_import","analytics_advanced","api_access","priority_support"]', 2, datetime('now')),
      ('plan-enterprise', 'ENTERPRISE', 'Entreprise',     0,  0,   'TND', -1,   -1,    -1,   -1,    -1,  '["all"]', 3, datetime('now'));

    -- Feature flags
    INSERT OR IGNORE INTO feature_flags
      (id, key, description, is_enabled, rollout_percentage, created_at, updated_at)
    VALUES
      ('ff-001', 'ENABLE_SUPABASE_IMPORT',  'Activer l''import depuis Supabase',           1, 100, datetime('now'), datetime('now')),
      ('ff-002', 'ENABLE_REST_IMPORT',      'Activer l''import depuis une API REST externe', 1, 100, datetime('now'), datetime('now')),
      ('ff-003', 'ENABLE_POST_SCHEDULER',   'Activer la planification de posts',            0,   0, datetime('now'), datetime('now')),
      ('ff-004', 'ENABLE_AI_CACHE',         'Activer le cache des réponses AI',             1, 100, datetime('now'), datetime('now')),
      ('ff-005', 'ENABLE_BILLING',          'Activer la facturation Stripe',                0,   0, datetime('now'), datetime('now'));
  `);

  // =========================================================
  // SEED — Demo user & tenant (if not present)
  // =========================================================
  const existing = db.prepare('SELECT id FROM users WHERE email_normalized = ?').get('admin@pagepilot.tn');
  if (!existing) {
    const DEMO_HASH = '$2b$10$g6TxMN6owIXy2FEOsugMj.s5yYztPKFdHA/7yV.N5JUwUB2lj87D6';
    const uid = 'usr-00000000-0000-0000-0000-000000000001';
    const tid = 'ten-00000000-0000-0000-0000-000000000001';
    const now = new Date().toISOString();
    db.prepare(`INSERT OR IGNORE INTO users (id,first_name,last_name,email,email_normalized,phone_e164,password_hash,email_verified_at,created_at) VALUES (?,?,?,?,?,?,?,?,?)`)
      .run(uid, 'Admin', 'Demo', 'admin@pagepilot.tn', 'admin@pagepilot.tn', '', DEMO_HASH, now, now);
    db.prepare(`INSERT OR IGNORE INTO tenants (id,name,slug,plan_id,default_language,created_at) VALUES (?,?,?,?,?,?)`)
      .run(tid, 'PagePilot Demo', 'pagepilot-demo', 'plan-pro', 'fr', now);
    db.prepare(`INSERT OR IGNORE INTO tenant_memberships (tenant_id,user_id,role,created_at) VALUES (?,?,?,?)`)
      .run(tid, uid, 'OWNER', now);
    db.prepare(`INSERT OR IGNORE INTO tenant_onboarding (tenant_id,brand_name,tone,languages_json,rules_text,examples_text,hours_text,shipping_policy,return_policy,enabled_services_json,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
      .run(tid, 'PagePilot Demo', 'Professionnel et chaleureux', '["fr","ar"]', '', '', '', '', '', '["MESSENGER_REPLIES","POST_GENERATION"]', now);
  }

  // Demo tenant billing seed (always OR IGNORE — safe to re-run)
  db.exec(`
    INSERT OR IGNORE INTO tenant_subscriptions
      (id, tenant_id, plan_id, status, current_period_start, current_period_end, created_at, updated_at)
    VALUES
      ('sub-demo-001', 'ten-00000000-0000-0000-0000-000000000001', 'plan-pro', 'ACTIVE',
       datetime('now'), datetime('now', '+365 days'), datetime('now'), datetime('now'));

    INSERT OR IGNORE INTO tenant_usage
      (tenant_id, period, updated_at)
    VALUES
      ('ten-00000000-0000-0000-0000-000000000001', strftime('%Y-%m', 'now'), datetime('now'));

    INSERT OR IGNORE INTO tenant_notifications
      (tenant_id, updated_at)
    VALUES
      ('ten-00000000-0000-0000-0000-000000000001', datetime('now'));
  `);
}

export const db = initDb();
