-- MFM International Headquarters Digital Innovation Department
-- Certificate Management and Verification System

CREATE TABLE IF NOT EXISTS mfm_trainings (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  default_certificate_type TEXT NOT NULL DEFAULT 'completion',
  commencement_date TEXT NOT NULL,
  completion_date TEXT NOT NULL,
  default_issue_date TEXT NOT NULL,
  facilitator TEXT NOT NULL DEFAULT '',
  venue TEXT NOT NULL DEFAULT '13 Olasimbo Street, Onike, Yaba',
  remarks TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  created_by TEXT DEFAULT '',
  updated_by TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mfm_trainings_status ON mfm_trainings(status, updated_at DESC);

CREATE TABLE IF NOT EXISTS mfm_certificates (
  id TEXT PRIMARY KEY,
  certificate_number TEXT UNIQUE NOT NULL,
  verification_token TEXT UNIQUE NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  parent_certificate_id TEXT,
  supersedes_certificate_number TEXT,
  superseded_by_certificate_id TEXT,
  training_id TEXT,
  training_title TEXT NOT NULL,
  certificate_type TEXT NOT NULL DEFAULT 'completion',
  student_name TEXT NOT NULL,
  student_email TEXT NOT NULL,
  commencement_date TEXT NOT NULL,
  completion_date TEXT NOT NULL,
  issue_date TEXT NOT NULL,
  remarks TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'valid',
  revocation_reason TEXT DEFAULT '',
  revoked_at TEXT,
  revoked_by TEXT DEFAULT '',
  verification_count INTEGER NOT NULL DEFAULT 0,
  last_verified_at TEXT,
  email_status TEXT NOT NULL DEFAULT 'not_sent',
  last_emailed_at TEXT,
  created_by TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mfm_certs_number ON mfm_certificates(certificate_number);
CREATE INDEX IF NOT EXISTS idx_mfm_certs_token ON mfm_certificates(verification_token);
CREATE INDEX IF NOT EXISTS idx_mfm_certs_status_issue ON mfm_certificates(status, issue_date DESC);
CREATE INDEX IF NOT EXISTS idx_mfm_certs_training ON mfm_certificates(training_id);
CREATE INDEX IF NOT EXISTS idx_mfm_certs_student_email ON mfm_certificates(student_email);

CREATE TABLE IF NOT EXISTS mfm_certificate_emails (
  id TEXT PRIMARY KEY,
  certificate_id TEXT NOT NULL,
  certificate_number TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  recipient_name TEXT NOT NULL,
  subject TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  provider TEXT NOT NULL DEFAULT 'resend',
  provider_message_id TEXT DEFAULT '',
  error_message TEXT DEFAULT '',
  attempt_count INTEGER NOT NULL DEFAULT 1,
  sent_by TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mfm_cert_emails_cert ON mfm_certificate_emails(certificate_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mfm_cert_emails_status ON mfm_certificate_emails(status, created_at DESC);

CREATE TABLE IF NOT EXISTS mfm_certificate_audit_logs (
  id TEXT PRIMARY KEY,
  certificate_id TEXT,
  certificate_number TEXT,
  training_id TEXT,
  action TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'system',
  actor_role TEXT NOT NULL DEFAULT 'system',
  details TEXT NOT NULL DEFAULT '',
  metadata_json TEXT NOT NULL DEFAULT '{}',
  ip_hash TEXT DEFAULT '',
  user_agent TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mfm_cert_audit_created ON mfm_certificate_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mfm_cert_audit_cert ON mfm_certificate_audit_logs(certificate_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mfm_cert_audit_action ON mfm_certificate_audit_logs(action, created_at DESC);
