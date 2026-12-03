-- Add optional default_language column to tenants table for REST profile management
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS default_language VARCHAR(8) DEFAULT 'fr';
