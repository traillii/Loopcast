# Loopcast Agent Pack — Setup Guide

Connect your personal AI agent to Loopcast so it can submit, schedule, and
verify social posts under your approval policy — instead of you copy-pasting
content into five apps.

**What you get:** your agent creates posts via MCP or REST, Loopcast holds
them to your approval mode and daily cap, publishes on schedule (Bluesky
live today; other channels after platform review), retries failures, and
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

Loopcast exposes a remote MCP endpoint at `LOOPCAST_URL/mcp` with 11 tools:
`create_post`, `list_queue`, `reschedule_post`, `update_post`, `delete_post`,
`publish_due`, `get_logs`, `get_post_status`, `get_receipt`, `get_daily_report`,
`collect_metrics`. Auth is one header: `x-api-key`.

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

## 5. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `401 unauthorized` | Missing or wrong `x-api-key` header. Check the key matches the `API_KEY` secret; check the header name is exactly `x-api-key`. Loopcast fails closed — no key, no access, by design. |
| `409` on approve/reject | The post is no longer `pending_approval` (already approved, published, or rejected). Re-check status; don't retry blindly. |
| `429 daily post cap reached` | The cap did its job. Wait until tomorrow or raise the cap in Settings. Agents should back off, not loop. |
| Post stuck in `pending_approval` | Approval mode is `review`/`manual`, or the post contains a link/price claim. Approve it in the console calendar or Approval queue tab. |
| Post `scheduled` but not publishing | Publishing runs on a 5-minute cron; give it a few minutes past the due time. Only Bluesky publishes for real today — other channels wait for platform review and land in a manual-ready state. Check the receipt for the exact error. |
| MCP client can't connect | Confirm the URL ends in `/mcp`, transport is HTTP (not stdio/SSE), and the header is sent. Test with the curl examples first to isolate key vs. client config. |
