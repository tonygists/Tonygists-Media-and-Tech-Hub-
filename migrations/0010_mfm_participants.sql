-- D1 migration: MFM Participant Import & Extraction tables
CREATE TABLE IF NOT EXISTS mfm_import_batches (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  source_file_name TEXT NOT NULL DEFAULT '',
  source_file_mime TEXT NOT NULL DEFAULT '',
  source_file_size INTEGER NOT NULL DEFAULT 0,
  private_storage_key TEXT,
  forms_slug TEXT,
  forms_title TEXT,
  training_id TEXT,
  training_title TEXT NOT NULL DEFAULT '',
  total_detected INTEGER NOT NULL DEFAULT 0,
  extracted_count INTEGER NOT NULL DEFAULT 0,
  saved_count INTEGER NOT NULL DEFAULT 0,
  updated_count INTEGER NOT NULL DEFAULT 0,
  skipped_duplicate_count INTEGER NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  invalid_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'completed',
  error_message TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mfm_import_batches_created
  ON mfm_import_batches(created_at DESC);

CREATE TABLE IF NOT EXISTS mfm_participants (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  first_name TEXT NOT NULL DEFAULT '',
  middle_name TEXT NOT NULL DEFAULT '',
  last_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  gender TEXT NOT NULL DEFAULT '',
  organisation TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  position TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  registration_number TEXT NOT NULL DEFAULT '',
  training_id TEXT,
  training_title TEXT NOT NULL DEFAULT '',
  certificate_type TEXT NOT NULL DEFAULT '',
  custom_fields_json TEXT NOT NULL DEFAULT '{}',
  source TEXT NOT NULL DEFAULT 'manual',
  source_file_name TEXT NOT NULL DEFAULT '',
  import_batch_id TEXT,
  forms_submission_id TEXT,
  forms_slug TEXT,
  status TEXT NOT NULL DEFAULT 'approved',
  confidence_score REAL,
  extraction_warnings_json TEXT NOT NULL DEFAULT '[]',
  extraction_errors_json TEXT NOT NULL DEFAULT '[]',
  certificate_id TEXT,
  certificate_number TEXT,
  created_by TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mfm_participants_email
  ON mfm_participants(email);
CREATE INDEX IF NOT EXISTS idx_mfm_participants_training
  ON mfm_participants(training_title);
CREATE INDEX IF NOT EXISTS idx_mfm_participants_batch
  ON mfm_participants(import_batch_id);
CREATE INDEX IF NOT EXISTS idx_mfm_participants_forms_sub
  ON mfm_participants(forms_submission_id);
