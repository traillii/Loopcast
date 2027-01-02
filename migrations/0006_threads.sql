-- Threads channel: OAuth long-lived token per user in channel_connections
-- (platform='threads', handle=username, external_user_id=Threads user id,
-- secret_encrypted=AES-GCM token, expires_at ~60d, status connected /
-- needs_reconnect), plus per-channel publish receipts on posts.
-- The worker also applies all of this lazily (ensureSchema), so deploying
-- before running this migration is safe. ALTERs are not idempotent in
-- SQLite; "duplicate column name" means already applied.
ALTER TABLE channel_connections ADD COLUMN external_user_id TEXT;
ALTER TABLE channel_connections ADD COLUMN expires_at TEXT;
ALTER TABLE channel_connections ADD COLUMN status TEXT NOT NULL DEFAULT 'connected';
ALTER TABLE posts ADD COLUMN external_ids TEXT NOT NULL DEFAULT '{}';
