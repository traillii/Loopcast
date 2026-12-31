-- Loopcast schema: publishing hub (posts/agent_logs) + legacy creator pipeline.
-- Safe to re-run: IF NOT EXISTS / INSERT OR IGNORE throughout.

CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  channels TEXT NOT NULL DEFAULT '[]',
  scheduled_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_approval', -- pending_approval|scheduled|publishing|published|ready|failed|rejected
  source TEXT NOT NULL DEFAULT 'api',
  external_id TEXT,
  error TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  reject_reason TEXT,
  approved_at TEXT,
  published_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_posts_due ON posts(status, scheduled_at);

CREATE TABLE IF NOT EXISTS agent_logs (
  id TEXT PRIMARY KEY,
  post_id TEXT,
  action TEXT NOT NULL, -- created|approved|rejected|rescheduled|published|failed|publish_retry|ready_manual|deleted
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_agent_logs_post ON agent_logs(post_id, created_at);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT,
  display_name TEXT,
  plan_tier TEXT NOT NULL DEFAULT 'free',
  monthly_quota INTEGER NOT NULL DEFAULT 10,
  used_quota INTEGER NOT NULL DEFAULT 0,
  topup_remaining INTEGER NOT NULL DEFAULT 0,
  period_reset_at INTEGER,
  created_at INTEGER,
  updated_at INTEGER
);

CREATE TABLE IF NOT EXISTS content_objects (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  stage INTEGER NOT NULL DEFAULT 0,
  source_type TEXT NOT NULL DEFAULT 'manual',
  difficulty TEXT NOT NULL DEFAULT 'low',
  expected_views INTEGER NOT NULL DEFAULT 0,
  score INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  render_count INTEGER NOT NULL DEFAULT 0,
  quota_charged INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER,
  created_at INTEGER,
  updated_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_content_user_stage ON content_objects(user_id, stage);

CREATE TABLE IF NOT EXISTS schedules (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  content_id TEXT NOT NULL,
  platform TEXT NOT NULL,
  aspect_ratio TEXT DEFAULT '9:16',
  custom_copy TEXT,
  scheduled_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled',
  platform_post_id TEXT,
  published_at INTEGER,
  fallback_bundle_key TEXT,
  error_message TEXT,
  created_at INTEGER,
  updated_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_schedules_due ON schedules(status, scheduled_at);

CREATE TABLE IF NOT EXISTS quota_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  content_id TEXT,
  action TEXT NOT NULL,
  delta_quota INTEGER NOT NULL DEFAULT 0,
  delta_topup INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER
);

CREATE TABLE IF NOT EXISTS quota_daily (
  day_key TEXT NOT NULL,
  platform TEXT NOT NULL,
  units_used INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER,
  PRIMARY KEY (day_key, platform)
);

CREATE TABLE IF NOT EXISTS platform_accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  platform TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'disconnected',
  created_at INTEGER,
  updated_at INTEGER
);

CREATE TABLE IF NOT EXISTS metrics_loopback (
  id TEXT PRIMARY KEY,
  content_id TEXT NOT NULL,
  platform TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  avg_watch_sec REAL NOT NULL DEFAULT 0,
  retention_3s REAL NOT NULL DEFAULT 0,
  completion_rate REAL NOT NULL DEFAULT 0,
  subscribers_gained INTEGER NOT NULL DEFAULT 0,
  fetched_at INTEGER
);

INSERT OR IGNORE INTO users (id, email, display_name, plan_tier, monthly_quota)
VALUES ('user_derek', NULL, 'Derek', 'free', 10);

-- Console settings (approval_mode, daily_post_cap); worker also creates lazily.
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Engagement snapshots for published posts (data feedback loop); worker
-- also creates lazily. See migrations/0003_metrics.sql.
CREATE TABLE IF NOT EXISTS post_metrics (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  platform TEXT NOT NULL,
  likes INTEGER NOT NULL DEFAULT 0,
  reposts INTEGER NOT NULL DEFAULT 0,
  replies INTEGER NOT NULL DEFAULT 0,
  quotes INTEGER NOT NULL DEFAULT 0,
  fetched_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_post_metrics_post ON post_metrics(post_id, fetched_at);

-- Image metadata for layered media storage: source='url' rows store only an
-- external_url (agent/host keeps the file); source='kv' rows have bytes in
-- the MEDIA_KV Workers KV namespace under media/<id>. Worker also creates
-- this lazily and adds posts.media_ids lazily on pre-existing DBs.
-- See migrations/0004_media.sql.
CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  alt TEXT,
  created_at TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'kv',
  external_url TEXT
);
