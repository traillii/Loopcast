# Loopcast — Personal AI Agent Publishing Hub

> Internal codename. Public brand TBD (other products already use "Loopcast").

Loopcast is not another scheduler. It is the **control layer** between a personal
AI agent and the owner's social accounts: the agent submits content, Loopcast
enforces approval policy, publishes reliably, and returns receipts the agent
can act on. The human supervises on a drag-to-reschedule calendar.

## Architecture

- Cloudflare Worker (`src/index.ts`) + D1 (`loopcast-db`, binding `DB`)
- Cron `*/5 * * * *`: publish due hub posts + legacy schedules
- Cron `0 2 * * *` (UTC): legacy YouTube metrics loopback
- Legacy creator pipeline (`src/cron.ts` + `/api/bootstrap` etc.) kept behind
  the same API-key auth

## Moat roadmap

1. **Permissions & approval** ✅ stage 1: `APPROVAL_MODE=auto|review|manual`
   (default `review`: agent posts wait for approval; links/price claims always
   need approval, even in `auto`), `DAILY_POST_CAP` (default 20),
   approve/reject with reason returned to the agent.
2. **Receipts & audit** ✅ stage 2: every transition logged to `agent_logs`
   (`created → approved/rejected → published/failed`), readable via
   `GET /api/posts/:id/receipt` or MCP `get_receipt`.
3. **Reliability** ✅ partial: claim-before-publish (no double-post), retry
   cap (3 attempts, +5m/+15m), Bluesky adapter live; more channels after
   platform developer review (Threads → Meta → TikTok).
4. **Feedback loop** ⏳: structured performance reports back to the agent
   (legacy YouTube loopback exists; hub analytics pending real publish volume).
5. **Human supervision UI** ✅: calendar at `/`, drag to reschedule,
   one-click approve/reject, edit/delete unpublished posts, agent log.

Not building: AI copywriting/image generation, template libraries — the agent
and model vendors already do that.

## Connect your agent

MCP (remote, JSON-RPC) at `https://<worker>/mcp`, header `x-api-key: <API_KEY>`:

```json
{
  "mcpServers": {
    "loopcast": {
      "url": "https://loopcast.<account>.workers.dev/mcp",
      "headers": { "x-api-key": "YOUR_API_KEY" }
    }
  }
}
```

Tools (11): `create_post`, `list_queue`, `reschedule_post`, `update_post`,
`delete_post`, `publish_due`, `get_logs`, `get_post_status`, `get_receipt`,
`get_daily_report`, `collect_metrics`. Published posts cannot be edited or deleted.

REST fallback: `POST /api/posts` with `x-api-key` (or `Authorization: Bearer`).
All `/api/*` and `/mcp` fail closed without a valid key.

### Agent pack

[`agent-pack/`](agent-pack/) is the ready-to-hand-out integration kit:
`SKILL.md` (workflow rules an agent loads: check queue first, respect
approval, never claim published without a receipt), a human setup guide
(Claude Code / Cursor / generic MCP + curl), and copy-paste examples in
`agent-pack/examples/`. Placeholders only — no real keys.

## Configuration

| Name | Kind | Required | Notes |
|---|---|---|---|
| `API_KEY` | secret | yes | `wrangler secret put API_KEY` |
| `BLUESKY_HANDLE` | secret | no | enables real Bluesky publishing |
| `BLUESKY_APP_PASSWORD` | secret | no | Bluesky app password, not account password |
| `APPROVAL_MODE` | var | no | `review` (default) / `auto` / `manual` |
| `DAILY_POST_CAP` | var | no | default `20` |
| `MEDIA_KV` | KV binding | no (upload fallback) | Images are layered: external URL media (`POST /api/media/url`, agent/host keeps the file, Loopcast stores only the link) needs no storage. Uploaded bytes (`POST /api/media`) go to this KV namespace under `media/<id>`. Create a namespace (dashboard → Workers & Pages → KV, or `npx wrangler kv namespace create loopcast-media`) and replace `REPLACE_WITH_KV_NAMESPACE_ID` in `wrangler.toml` with its id before deploying uploads. Without it, uploads/serving/deleting stored media return `503 MEDIA_STORAGE_NOT_CONFIGURED`; URL media and everything else keep working. |

## Deploy

```bash
npm install
npx wrangler login
npm run db:migrate:remote   # creates all tables in loopcast-db (idempotent)
npx wrangler secret put API_KEY
npm run deploy
npm test                    # smoke: auth, approval, receipt, MCP, UI
```

## Honest limits

- Single-user for now (one API key). Multi-user accounts, per-agent scoped
  keys, OAuth channel connect, billing: before public launch.
- Only Bluesky publishes for real; other channels land in `ready` (manual)
  until platform review passes. YouTube legacy path reports
  `YOUTUBE_UPLOAD_NOT_IMPLEMENTED` instead of faking success.