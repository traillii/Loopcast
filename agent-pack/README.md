# Loopcast Agent Pack — Setup Guide

Connect your personal AI agent to Loopcast so it can submit, schedule, and
verify social posts under your approval policy — instead of you copy-pasting
content into five apps.

**What you get:** your agent creates posts via MCP or REST, Loopcast holds
them to your approval mode and daily cap, publishes on schedule (Bluesky
live today; Threads in Beta — OAuth connect in Settings once the Meta app
setup/review completes; other channels after platform review), retries failures, and
hands your agent a receipt for every post. You supervise on the calendar at
your Loopcast URL: drag to reschedule, approve/reject with one tap.

## 1. Get your API key

Register in the Loopcast console (`/app`) with email and password. Your
first API key (`lc_live_…`) is shown once — copy it into your agent config.
You can create more keys, or revoke any key, under **Connect agent** in the
console (key management requires a logged-in session, so an agent key cannot
mint new keys). Self-hosters: the legacy `API_KEY` secret still works as the
owner key.

Treat the key like a password: anyone with it can submit posts to your
accounts. Give it to your agent through its config/secret store, never paste
it into post content or public repos. The examples in this pack use the
placeholder `LOOPCAST_API_KEY` — replace it locally, don't commit the real
value.

Your base URL below is written as `LOOPCAST_URL`, e.g.
`https://loopcast.<account>.workers.dev`.

## 2. Connect via MCP (recommended)

Loopcast exposes a remote MCP endpoint at `LOOPCAST_URL/mcp` with 13 tools:
`create_post`, `list_queue`, `reschedule_post`, `update_post`, `delete_post`,
`publish_due`, `get_logs`, `get_post_status`, `get_receipt`, `get_daily_report`,
`collect_metrics`, `list_comments`, `reply_comment`. Auth is one header: `x-api-key`.

### Claude Code

Add `.mcp.json` to your project (see `examples/claude-code.mcp.json`), or:

```bash
claude mcp add --transport http loopcast LOOPCAST_URL/mcp \
  --header "x-api-key: LOOPCAST_API_KEY"
```

### Cursor

Add to `.cursor/mcp.json` (see `examples/mcp.json`):

```json
{
  "mcpServers": {
    "loopcast": {
      "url": "LOOPCAST_URL/mcp",
      "headers": { "x-api-key": "LOOPCAST_API_KEY" }
    }
  }
}
```

### Any other MCP client

Generic HTTP MCP config — same shape everywhere:

- URL: `LOOPCAST_URL/mcp`
- Transport: HTTP (JSON-RPC POST)
- Header: `x-api-key: LOOPCAST_API_KEY`

Then drop `SKILL.md` from this pack into your agent's skills/instructions so
it knows the workflow rules (check queue first, respect approval, never
claim published without a receipt). The skill also teaches copywriting:
give your agent one rough sentence ("post about my morning runs") and it
drafts hook/story/direct variants, fits the platform limit, derives an
image concept with alt text, suggests a time, and submits for your
approval — without inventing prices, claims, or links you didn't provide.

## 3. REST fallback (curl)

No MCP? Plain HTTP works. See `examples/curl-examples.sh` for the full set.

```bash
export LOOPCAST_URL="https://loopcast.<account>.workers.dev"
export LOOPCAST_API_KEY="your-key-here"

# Create a post (may land in pending_approval, see approval modes below)
curl -X POST "$LOOPCAST_URL/api/posts" \
  -H "x-api-key: $LOOPCAST_API_KEY" -H 'content-type: application/json' \
  -d '{"title":"Hello","body":"Posted by my agent","channels":["bluesky"],
       "scheduled_at":"2027-01-02T09:00:00.000Z","source":"agent"}'

# Approve it (human action)
curl -X POST "$LOOPCAST_URL/api/posts/<POST_ID>/approve" \
  -H "x-api-key: $LOOPCAST_API_KEY"

# Read the receipt — the only proof of publication
curl "$LOOPCAST_URL/api/posts/<POST_ID>/receipt" \
  -H "x-api-key: $LOOPCAST_API_KEY"
```

## 4. Approval modes

Set in the console **Settings** tab (saved to the database, effective
immediately) or via the `APPROVAL_MODE` variable:

| Mode | Behavior |
|---|---|
| `review` (default) | Agent posts wait in `pending_approval` until you approve. Posts you create in the console schedule directly. |
| `auto` | Agent posts schedule immediately — **except** posts containing links or price/purchase claims, which always need your approval. |
| `manual` | Everything waits for approval, including console-created posts. |

Plus a **daily post cap** (default 20) that hard-stops runaway agents.
Rejected posts carry your reason back to the agent in the receipt, so it
learns what you don't want.

## 5. Threads (Beta)

Threads uses Meta OAuth — no password is shared. Once the operator has
created the Meta app and set `THREADS_APP_ID` / `THREADS_APP_SECRET`
secrets (until then the console shows "setup pending" and the API returns
`THREADS_NOT_CONFIGURED`), each user connects in console **Settings →
Connect Threads**. The long-lived token (~60 days) is stored encrypted,
auto-refreshed when under 7 days remain, and flagged `needs_reconnect` in
Settings if refresh fails. Limits: 500 characters per post (over-limit
bodies with `threads` selected are rejected with `THREADS_TEXT_TOO_LONG`),
images are fetched by Threads from a public URL (external URL media keeps
its original link; KV uploads are served from `/api/media/:id`), up to 4
images as a carousel. Receipts carry `external_ids.threads` and
`external_ids.threads_url` (permalink); insights feed the daily report.

## 6. Comment inbox & replies

Comments on your own published posts land in the console **Comments** tab
(and MCP `list_comments`; `sync: true` fetches fresh ones — a daily cron
also syncs). Your agent drafts replies with `reply_comment`: in
`review`/`manual` approval mode the draft waits in the Comments tab for
you to approve, edit, or ignore; in `auto` mode it sends immediately
(links/price claims always wait). Bluesky comments sync via the public
API and replies post with your connected app password. Threads comments
additionally need the `threads_read_replies` (read) and
`threads_manage_replies` (reply) Meta permissions — add both in the Meta
app and reconnect Threads; until then Threads comment sync/reply reports
`THREADS_REPLIES_PERMISSION_REQUIRED` instead of failing silently.

## 7. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `401 unauthorized` | Missing or wrong `x-api-key` header. Check the key matches the `API_KEY` secret; check the header name is exactly `x-api-key`. Loopcast fails closed — no key, no access, by design. |
| `409` on approve/reject | The post is no longer `pending_approval` (already approved, published, or rejected). Re-check status; don't retry blindly. |
| `429 daily post cap reached` | The cap did its job. Wait until tomorrow or raise the cap in Settings. Agents should back off, not loop. |
| Post stuck in `pending_approval` | Approval mode is `review`/`manual`, or the post contains a link/price claim. Approve it in the console calendar or Approval queue tab. |
| Post `scheduled` but not publishing | Publishing runs on a 5-minute cron; give it a few minutes past the due time. Bluesky publishes for real today; Threads (Beta) publishes only for users who connected it in Settings after Meta app setup — otherwise it waits manual-ready, as do other channels pending platform review. Check the receipt for the exact error. |
| MCP client can't connect | Confirm the URL ends in `/mcp`, transport is HTTP (not stdio/SSE), and the header is sent. Test with the curl examples first to isolate key vs. client config. |
