-- Dynamic Website Popup Management Schema
-- Compatible with Cloudflare D1 (SQLite) and standard SQL migrations

CREATE TABLE IF NOT EXISTS website_popups (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  headline TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  banner_image TEXT NOT NULL DEFAULT '',
  logo TEXT NOT NULL DEFAULT '',
  button_text TEXT NOT NULL DEFAULT 'Learn More',
  button_action_type TEXT NOT NULL DEFAULT 'WEBSITE' CHECK (button_action_type IN ('WEBSITE', 'EMAIL', 'PHONE')),
  button_destination TEXT NOT NULL DEFAULT '',
  email_subject TEXT NOT NULL DEFAULT '',
  open_in_new_tab INTEGER NOT NULL DEFAULT 1,
  popup_status TEXT NOT NULL DEFAULT 'draft' CHECK (popup_status IN ('published', 'draft', 'disabled')),
  is_enabled INTEGER NOT NULL DEFAULT 1,
  display_delay INTEGER NOT NULL DEFAULT 2,
  display_frequency TEXT NOT NULL DEFAULT 'once_per_session' CHECK (display_frequency IN ('once_per_session', 'once_per_visitor', 'every_visit')),
  start_date TEXT,
  end_date TEXT,
  background_color TEXT NOT NULL DEFAULT '#FFFFFF',
  button_color TEXT NOT NULL DEFAULT '#1E40AF',
  button_text_color TEXT NOT NULL DEFAULT '#FFFFFF',
  text_color TEXT NOT NULL DEFAULT '#0F172A',
  font_family TEXT NOT NULL DEFAULT 'Manrope',
  popup_width INTEGER NOT NULL DEFAULT 540,
  popup_height TEXT NOT NULL DEFAULT 'auto',
  border_radius INTEGER NOT NULL DEFAULT 18,
  close_on_overlay_click INTEGER NOT NULL DEFAULT 1,
  created_by TEXT DEFAULT '',
  updated_by TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_website_popups_status_enabled
  ON website_popups(popup_status, is_enabled, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_website_popups_schedule
  ON website_popups(start_date, end_date);
