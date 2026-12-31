-- Console settings: approval_mode (auto|review|manual), daily_post_cap.
-- The worker also creates this table lazily, so deploying before running
-- this migration is safe. Safe to re-run.
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
