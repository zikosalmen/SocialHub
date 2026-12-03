-- Add AI and Meta API key configuration to tenants table
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS ai_provider VARCHAR(32) DEFAULT 'gemini';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS ai_api_key VARCHAR(512);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS ai_model VARCHAR(64) DEFAULT 'gemini-1.5-flash';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS meta_access_token VARCHAR(4096);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS meta_page_id VARCHAR(128);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS meta_page_name VARCHAR(256);

