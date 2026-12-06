-- MadridPulse AI - initial schema (Phase 1).
-- Timestamps are unix epoch milliseconds (INTEGER).
-- No API secrets are stored in any table; api_connections holds status metadata only.

CREATE TABLE users (
  id                 TEXT PRIMARY KEY,
  email              TEXT NOT NULL UNIQUE,
  password_hash      TEXT NOT NULL,
  role               TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'admin', 'viewer')),
  failed_login_count INTEGER NOT NULL DEFAULT 0,
  locked_until       INTEGER,
  last_login_at      INTEGER,
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL
);

CREATE TABLE players (
  id            TEXT PRIMARY KEY,
  full_name     TEXT NOT NULL,
  position      TEXT CHECK (position IN ('GK', 'DF', 'MF', 'FW') OR position IS NULL),
  shirt_number  INTEGER CHECK (shirt_number IS NULL OR (shirt_number BETWEEN 1 AND 99)),
  photo_url     TEXT,
  photo_r2_key  TEXT,
  is_active     INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  source        TEXT NOT NULL DEFAULT 'manual',
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
CREATE INDEX players_active_idx ON players (is_active);
CREATE INDEX players_position_idx ON players (position);

CREATE TABLE news (
  id               TEXT PRIMARY KEY,
  x_post_id        TEXT NOT NULL UNIQUE,            -- duplicate detection key
  author_x_id      TEXT NOT NULL,
  text             TEXT NOT NULL,
  source_url       TEXT NOT NULL,
  posted_at        INTEGER NOT NULL,
  media_json       TEXT,
  category         TEXT CHECK (category IS NULL OR category IN (
                     'STARTING_XI', 'SQUAD_ANNOUNCEMENT', 'INJURY_UPDATE', 'TRANSFER_NEWS',
                     'PLAYER_ANNOUNCEMENT', 'MATCH_RESULT', 'MATCHDAY', 'TRAINING_NEWS',
                     'PRESS_CONFERENCE', 'CLUB_ANNOUNCEMENT', 'OTHER')),
  importance_score REAL,
  ai_summary       TEXT,
  status           TEXT NOT NULL DEFAULT 'DISCOVERED' CHECK (status IN (
                     'DISCOVERED', 'QUEUED', 'CLASSIFIED', 'IGNORED',
                     'NEEDS_REVIEW', 'CONTENT_READY', 'PUBLISHED', 'FAILED')),
  error_message    TEXT,
  created_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL
);
CREATE INDEX news_status_idx ON news (status);
CREATE INDEX news_posted_at_idx ON news (posted_at);

CREATE TABLE generated_content (
  id               TEXT PRIMARY KEY,
  news_id          TEXT NOT NULL REFERENCES news (id) ON DELETE CASCADE,
  category         TEXT NOT NULL,
  template         TEXT,
  caption          TEXT,
  caption_language TEXT NOT NULL DEFAULT 'en',
  image_r2_key     TEXT,
  image_public_url TEXT,
  status           TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN (
                     'DRAFT', 'READY', 'PUBLISHING', 'PUBLISHED', 'DELETED')),
  error_message    TEXT,
  created_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL
);
CREATE INDEX generated_content_news_idx ON generated_content (news_id);
CREATE INDEX generated_content_status_idx ON generated_content (status);

CREATE TABLE published_posts (
  id                    TEXT PRIMARY KEY,
  generated_content_id  TEXT NOT NULL UNIQUE REFERENCES generated_content (id), -- one publication per content
  news_id               TEXT NOT NULL REFERENCES news (id),
  x_post_id             TEXT NOT NULL UNIQUE,      -- X confirms creation before this row exists
  x_media_id            TEXT,
  published_at          INTEGER NOT NULL,
  created_at            INTEGER NOT NULL,
  updated_at            INTEGER NOT NULL
);
CREATE INDEX published_posts_published_at_idx ON published_posts (published_at);

CREATE TABLE automation_settings (
  id                            INTEGER PRIMARY KEY CHECK (id = 1), -- single-row settings
  monitoring_enabled            INTEGER NOT NULL DEFAULT 1 CHECK (monitoring_enabled IN (0, 1)),
  monitoring_interval_minutes   INTEGER NOT NULL DEFAULT 5 CHECK (monitoring_interval_minutes BETWEEN 1 AND 60),
  publishing_enabled            INTEGER NOT NULL DEFAULT 0 CHECK (publishing_enabled IN (0, 1)), -- off until explicitly enabled
  kill_switch                   INTEGER NOT NULL DEFAULT 0 CHECK (kill_switch IN (0, 1)),       -- emergency stop, overrides everything
  daily_publish_limit           INTEGER NOT NULL DEFAULT 5 CHECK (daily_publish_limit BETWEEN 0 AND 50),
  ai_confidence_threshold       REAL NOT NULL DEFAULT 0.90 CHECK (ai_confidence_threshold BETWEEN 0 AND 1),
  enabled_categories            TEXT NOT NULL DEFAULT '["STARTING_XI","SQUAD_ANNOUNCEMENT","INJURY_UPDATE","TRANSFER_NEWS","PLAYER_ANNOUNCEMENT","MATCH_RESULT","MATCHDAY","PRESS_CONFERENCE","CLUB_ANNOUNCEMENT"]',
  graphic_style                 TEXT NOT NULL DEFAULT 'modern-sports-media',
  caption_language              TEXT NOT NULL DEFAULT 'en',
  max_retry_attempts            INTEGER NOT NULL DEFAULT 5 CHECK (max_retry_attempts BETWEEN 0 AND 20),
  updated_at                    INTEGER NOT NULL
);
INSERT INTO automation_settings (id, updated_at) VALUES (1, 0);

CREATE TABLE api_connections (
  id              TEXT PRIMARY KEY,
  provider        TEXT NOT NULL UNIQUE CHECK (provider IN ('x', 'openai', 'cloudflare_r2')),
  account_id      TEXT,
  display_name    TEXT,
  status          TEXT NOT NULL DEFAULT 'NOT_CONNECTED' CHECK (status IN (
                    'NOT_CONNECTED', 'CONNECTED', 'ERROR', 'RATE_LIMITED', 'MOCK')),
  last_checked_at INTEGER,
  last_error      TEXT,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
INSERT INTO api_connections (id, provider, status, created_at, updated_at) VALUES
  ('conn_x', 'x', 'NOT_CONNECTED', 0, 0),
  ('conn_openai', 'openai', 'NOT_CONNECTED', 0, 0),
  ('conn_r2', 'cloudflare_r2', 'NOT_CONNECTED', 0, 0);

CREATE TABLE processing_logs (
  id            TEXT PRIMARY KEY,
  level         TEXT NOT NULL CHECK (level IN ('DEBUG', 'INFO', 'WARN', 'ERROR')),
  event         TEXT NOT NULL,
  message       TEXT NOT NULL,
  entity_type   TEXT,
  entity_id     TEXT,
  metadata_json TEXT,
  created_at    INTEGER NOT NULL
);
CREATE INDEX processing_logs_created_idx ON processing_logs (created_at);
CREATE INDEX processing_logs_event_idx ON processing_logs (event);

CREATE TABLE queue_jobs (
  id              TEXT PRIMARY KEY,
  queue_name      TEXT NOT NULL,
  job_type        TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,            -- prevents duplicate job processing
  entity_type     TEXT,
  entity_id       TEXT,
  status          TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN (
                    'PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'DEAD')),
  attempts        INTEGER NOT NULL DEFAULT 0,
  last_error      TEXT,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE INDEX queue_jobs_status_idx ON queue_jobs (status);

CREATE TABLE scheduled_tasks (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL UNIQUE,
  cron_expression TEXT NOT NULL,
  enabled         INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  last_run_at     INTEGER,
  next_run_at     INTEGER,
  last_status     TEXT,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
INSERT INTO scheduled_tasks (id, name, cron_expression, enabled, created_at, updated_at)
  VALUES ('task_news_monitor', 'news_monitor', '*/5 * * * *', 1, 0, 0);
