-- Migration 0002: AI Blog Automation, Category Registry, Genuine View Analytics & Comment Moderation
-- Safe & repeatable (CREATE TABLE IF NOT EXISTS / CREATE INDEX IF NOT EXISTS)

CREATE TABLE IF NOT EXISTS blog_categories (
  id TEXT PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  keywords TEXT,
  color TEXT,
  is_default INTEGER NOT NULL DEFAULT 0,
  post_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_blog_categories_slug ON blog_categories(slug);

CREATE TABLE IF NOT EXISTS blog_generation_jobs (
  job_id TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  settings TEXT NOT NULL,
  data TEXT NOT NULL,
  start_time TEXT NOT NULL,
  updated_time TEXT NOT NULL,
  end_time TEXT
);

CREATE INDEX IF NOT EXISTS idx_blog_generation_jobs_status ON blog_generation_jobs(status, updated_time);

CREATE TABLE IF NOT EXISTS post_views_daily (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  post_slug TEXT,
  view_date TEXT NOT NULL,
  genuine_views INTEGER NOT NULL DEFAULT 0,
  direct_views INTEGER NOT NULL DEFAULT 0,
  search_views INTEGER NOT NULL DEFAULT 0,
  social_views INTEGER NOT NULL DEFAULT 0,
  referral_views INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_post_views_daily_post_date ON post_views_daily(post_id, view_date);
CREATE INDEX IF NOT EXISTS idx_post_views_daily_date ON post_views_daily(view_date);

CREATE TABLE IF NOT EXISTS post_view_events (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  post_slug TEXT,
  visitor_hash TEXT,
  referrer TEXT,
  traffic_source TEXT NOT NULL,
  viewed_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_post_view_events_post ON post_view_events(post_id, viewed_at);

CREATE TABLE IF NOT EXISTS view_audit_logs (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  post_title TEXT,
  previous_views INTEGER NOT NULL DEFAULT 0,
  new_views INTEGER NOT NULL DEFAULT 0,
  genuine_views INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  admin_email TEXT,
  action_type TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_view_audit_logs_post ON view_audit_logs(post_id, created_at);

CREATE TABLE IF NOT EXISTS comment_moderation_rules (
  id TEXT PRIMARY KEY,
  auto_approve_clean INTEGER NOT NULL DEFAULT 1,
  auto_hide_spam INTEGER NOT NULL DEFAULT 1,
  spam_score_threshold INTEGER NOT NULL DEFAULT 60,
  block_links_threshold INTEGER NOT NULL DEFAULT 3,
  blocked_keywords TEXT,
  require_auth INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS comment_replies (
  id TEXT PRIMARY KEY,
  comment_id TEXT NOT NULL,
  post_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_email TEXT,
  is_admin_reply INTEGER NOT NULL DEFAULT 1,
  is_ai_drafted INTEGER NOT NULL DEFAULT 0,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_comment_replies_comment ON comment_replies(comment_id, created_at);
CREATE INDEX IF NOT EXISTS idx_comment_replies_post ON comment_replies(post_id, created_at);
