-- Migration 0001: Create permanent suppression registry table in Cloudflare D1
CREATE TABLE IF NOT EXISTS suppression_registry (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  reason TEXT NOT NULL, -- 'unsubscribed' | 'deleted'
  source TEXT NOT NULL, -- 'admin_deletion' | 'admin_unsubscribe' | 'user_unsubscribe' | 'api_unsubscribe' | 'bulk_import'
  resubscribe_token TEXT,
  resubscribe_expires_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_suppression_registry_email ON suppression_registry(email);
