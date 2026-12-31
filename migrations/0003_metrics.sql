-- Engagement snapshots for published posts (likes/reposts/replies/quotes),
-- collected from the Bluesky public API by cron / POST /api/metrics/collect.
-- The worker also creates this table lazily, so deploying before running
-- this migration is safe. Safe to re-run.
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
