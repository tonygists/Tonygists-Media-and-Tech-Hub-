-- Migration 0006: Normalized Newsletter Campaigns, Batch Execution Plans, and Per-Recipient Delivery Ledger
-- Preserves existing documents/subscribers/suppression_registry tables while enforcing
-- duplicate-proof UNIQUE(campaign_id, email) constraints and fast D1 queries.

CREATE TABLE IF NOT EXISTS newsletter_campaigns (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'allUpdates',
  schedule_mode TEXT NOT NULL DEFAULT 'scheduled',
  scheduled_for_utc TEXT,
  next_run_at_utc TEXT,
  timezone TEXT NOT NULL DEFAULT 'Africa/Lagos',
  recurrence TEXT NOT NULL DEFAULT 'none',
  status TEXT NOT NULL DEFAULT 'draft',
  batch_size INTEGER NOT NULL DEFAULT 200,
  batch_interval_minutes INTEGER NOT NULL DEFAULT 0,
  max_retries INTEGER NOT NULL DEFAULT 3,
  total_recipients INTEGER NOT NULL DEFAULT 0,
  total_batches INTEGER NOT NULL DEFAULT 1,
  current_batch INTEGER NOT NULL DEFAULT 0,
  sent_count INTEGER NOT NULL DEFAULT 0,
  delivered_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  pending_count INTEGER NOT NULL DEFAULT 0,
  next_batch_at_utc TEXT,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_nl_campaigns_status_next
  ON newsletter_campaigns(status, next_run_at_utc, next_batch_at_utc);

CREATE TABLE IF NOT EXISTS newsletter_campaign_batches (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL,
  batch_number INTEGER NOT NULL,
  start_serial INTEGER NOT NULL,
  end_serial INTEGER NOT NULL,
  recipient_count INTEGER NOT NULL,
  sent_count INTEGER NOT NULL DEFAULT 0,
  delivered_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  pending_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  scheduled_for_utc TEXT,
  started_at TEXT,
  completed_at TEXT,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(campaign_id, batch_number)
);

CREATE INDEX IF NOT EXISTS idx_nl_batches_campaign_status
  ON newsletter_campaign_batches(campaign_id, status, scheduled_for_utc);

CREATE TABLE IF NOT EXISTS newsletter_campaign_recipients (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL,
  batch_id TEXT,
  batch_number INTEGER,
  serial_number INTEGER,
  email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  resend_message_id TEXT,
  last_error TEXT,
  sent_at TEXT,
  delivered_at TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE(campaign_id, email)
);

CREATE INDEX IF NOT EXISTS idx_nl_recips_campaign_status
  ON newsletter_campaign_recipients(campaign_id, status);

CREATE INDEX IF NOT EXISTS idx_nl_recips_msg_id
  ON newsletter_campaign_recipients(resend_message_id);

CREATE INDEX IF NOT EXISTS idx_nl_recips_batch
  ON newsletter_campaign_recipients(batch_id);
