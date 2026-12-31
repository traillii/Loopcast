-- Layered media + image publishing: image metadata table + posts.media_ids.
-- source='url' (default path): only external_url is stored; the agent/host
-- keeps the file and Loopcast fetches it at publish time. No storage needed.
-- source='kv' (fallback): uploaded bytes live in the MEDIA_KV Workers KV
-- namespace under media/<id>; create the namespace and put its real id in
-- wrangler.toml (replacing REPLACE_WITH_KV_NAMESPACE_ID) before deploying
-- uploads. External URL media works without KV.
-- The worker also creates the media table lazily (adding source/external_url
-- to pre-existing tables) and adds posts.media_ids with a guarded
-- ALTER TABLE, so deploying before running this migration is safe.
-- NOTE: the ALTER TABLE below is NOT idempotent in SQLite; if it errors with
-- "duplicate column name", the column already exists (worker lazy-add or a
-- previous run) and the rest of this file has still applied.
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
ALTER TABLE posts ADD COLUMN media_ids TEXT NOT NULL DEFAULT '[]';
