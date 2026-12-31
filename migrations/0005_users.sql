-- Multi-user accounts + API key issuance + per-user channel connections.
-- The worker also applies all of this lazily (ensureSchema), so deploying
-- before running this migration is safe; existing rows are backfilled to
-- user_id='owner' and the legacy env API_KEY keeps resolving to that owner.
-- NOTE: the ALTER TABLE statements are NOT idempotent in SQLite; a
-- "duplicate column name" error means the column already exists (worker
-- lazy-add or a previous run) and the rest of this file has still applied.

-- Auth columns/tables. users is the legacy creator-pipeline table; password
-- auth adds password_hash and a partial unique index on email.
ALTER TABLE users ADD COLUMN password_hash TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_unique ON users(email) WHERE email IS NOT NULL;
INSERT OR IGNORE INTO users (id, email, display_name, plan_tier, monthly_quota)
VALUES ('owner', NULL, 'Owner', 'free', 10);

CREATE TABLE IF NOT EXISTS api_keys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE, -- SHA-256 hex of lc_live_... (full key shown once)
  prefix TEXT NOT NULL,          -- first 8 chars, for display only
  name TEXT,
  created_at TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_api_keys_user ON api_keys(user_id, created_at);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE, -- SHA-256 hex of sess_... bearer token
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,        -- 30 days
  revoked_at TEXT
);

CREATE TABLE IF NOT EXISTS channel_connections (
  user_id TEXT NOT NULL,
  platform TEXT NOT NULL,          -- 'bluesky'
  handle TEXT NOT NULL,
  secret_encrypted TEXT NOT NULL,  -- AES-GCM v1.<iv>.<cipher>, key from ENCRYPTION_KEY
  created_at TEXT NOT NULL,
  updated_at TEXT,
  PRIMARY KEY (user_id, platform)
);

-- Data isolation: owner backfill for pre-multi-user rows.
ALTER TABLE posts ADD COLUMN user_id TEXT NOT NULL DEFAULT 'owner';
ALTER TABLE media ADD COLUMN user_id TEXT NOT NULL DEFAULT 'owner';
ALTER TABLE agent_logs ADD COLUMN user_id TEXT NOT NULL DEFAULT 'owner';
UPDATE posts SET user_id='owner' WHERE user_id IS NULL OR user_id='';
UPDATE media SET user_id='owner' WHERE user_id IS NULL OR user_id='';
UPDATE agent_logs SET user_id='owner' WHERE user_id IS NULL OR user_id='';
CREATE INDEX IF NOT EXISTS idx_posts_user_due ON posts(user_id, status, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_media_user ON media(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_agent_logs_user ON agent_logs(user_id, created_at);

-- Settings stay in the settings table with per-user keys
-- ('<user_id>:approval_mode', '<user_id>:daily_post_cap'); unprefixed
-- legacy keys are read as the owner's. post_metrics is scoped via posts.
-- Media bytes in KV move to media/<user_id>/<id> (legacy media/<id> read
-- fallback for owner uploads).
