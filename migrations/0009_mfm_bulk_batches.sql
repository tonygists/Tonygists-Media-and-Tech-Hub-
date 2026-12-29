-- Migration: 0009_mfm_bulk_batches.sql
-- Adds bulk generation batch history table and optional certificate metadata columns
-- for MFM International Headquarters Digital Innovation Department.

CREATE TABLE IF NOT EXISTS mfm_certificate_batches (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL DEFAULT 'email_paste',
  training_id TEXT,
  training_title TEXT NOT NULL,
  certificate_type TEXT NOT NULL DEFAULT 'completion',
  category_label TEXT DEFAULT '',
  signatory TEXT DEFAULT '',
  institution_name TEXT DEFAULT '',
  template TEXT DEFAULT 'official_mfm_v1',
  total_recipients INTEGER NOT NULL DEFAULT 0,
  generated_count INTEGER NOT NULL DEFAULT 0,
  skipped_duplicate_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  emails_sent_count INTEGER NOT NULL DEFAULT 0,
  emails_failed_count INTEGER NOT NULL DEFAULT 0,
  certificate_ids_json TEXT NOT NULL DEFAULT '[]',
  download_count INTEGER NOT NULL DEFAULT 0,
  last_downloaded_at TEXT,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mfm_batches_created ON mfm_certificate_batches(created_at DESC);

ALTER TABLE mfm_certificates ADD COLUMN student_id TEXT DEFAULT '';
ALTER TABLE mfm_certificates ADD COLUMN signatory TEXT DEFAULT '';
ALTER TABLE mfm_certificates ADD COLUMN institution_name TEXT DEFAULT '';
ALTER TABLE mfm_certificates ADD COLUMN template TEXT DEFAULT 'official_mfm_v1';
ALTER TABLE mfm_certificates ADD COLUMN category_label TEXT DEFAULT '';
ALTER TABLE mfm_certificates ADD COLUMN batch_id TEXT;
