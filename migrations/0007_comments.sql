-- Comment inbox: comments on the user's own published posts, synced from
-- Bluesky (public getPostThread) and Threads (GET /{media-id}/replies,
-- needs threads_read_replies; replying needs threads_manage_replies).
-- Status: new | drafted (agent reply awaiting human approval) | replied |
-- ignored. Dedupe via UNIQUE(user_id, platform, external_id); re-sync
-- refreshes content but never overwrites status/reply state.
-- The worker also creates this table lazily (ensureSchema), so deploying
-- before running this migration is safe.
CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  post_id TEXT NOT NULL,
  platform TEXT NOT NULL,
  external_id TEXT NOT NULL,
  external_cid TEXT,
  parent_external_id TEXT,
  root_external_id TEXT,
  root_cid TEXT,
  author_handle TEXT,
  author_name TEXT,
  body TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  reply_body TEXT,
  reply_external_id TEXT,
  replied_at TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, platform, external_id)
);
CREATE INDEX IF NOT EXISTS idx_comments_user_status ON comments(user_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id, platform);
