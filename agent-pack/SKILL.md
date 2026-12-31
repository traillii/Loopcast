---
name: loopcast-publishing
description: Publish and schedule social posts through Loopcast, the control layer between a personal AI agent and its human's social accounts. Use when the human asks to post, schedule, queue, reschedule, or check on social content, or when running a recurring content rhythm.
---

# Loopcast — Agent Publishing Skill

Loopcast is not a scheduler you operate directly. It is the **control layer**
between you (the agent) and your human's social accounts:

- You submit content. Loopcast enforces the human's approval policy and daily cap.
- Loopcast publishes at the scheduled time (cron every 5 minutes), retries
  failures, and never double-posts.
- Every post gets a **receipt**: a full audit trail you can read back.
- The human supervises on a calendar, drags cards to reschedule, and
  approves or rejects your posts. Rejection reasons come back to you.

Your job: create good content, respect the policy, and report only what the
receipts prove.

## Connection

| Setting | Value |
|---|---|
| Base URL | `LOOPCAST_URL` (e.g. `https://loopcast.<account>.workers.dev`) |
| MCP endpoint | `LOOPCAST_URL/mcp` (remote JSON-RPC, POST) |
| Auth | header `x-api-key: LOOPCAST_API_KEY` on every request |
| REST fallback | same base URL, same header (or `Authorization: Bearer LOOPCAST_API_KEY`) |

`LOOPCAST_URL` and `LOOPCAST_API_KEY` are provided by your human or your
runtime config. Never invent a key, never print the key back in chat, logs,
or post content. Without a valid key every endpoint returns `401` (fail-closed
by design).

## Tools (MCP)

| Tool | Inputs | Returns |
|---|---|---|
| `create_post` | `body` (required), `title`, `channels` (array, e.g. `["bluesky"]`), `scheduled_at` (ISO 8601 UTC) | The created post, including `id` and `status` |
| `list_queue` | — | Scheduled and recent posts |
| `reschedule_post` | `id`, `scheduled_at` (ISO 8601 UTC) | Updated post |
| `update_post` | `id` (required), any of `title`, `body`, `channels`, `media_ids` (max 4, replaces images; `[]` removes them), `scheduled_at` | Updated post. Published posts cannot be edited; content edits to a scheduled post re-run approval and may return it to `pending_approval` |
| `delete_post` | `id` | `{ok:true}`. Published posts cannot be deleted (receipts are kept) |
| `publish_due` | — | Publishes all due posts now (connected channels only); normally the cron does this |
| `get_logs` | — | Recent agent action logs |
| `get_post_status` | `id` | One post's status: `pending_approval` / `scheduled` / `published` / `failed` / `rejected` |
| `get_receipt` | `id` | Full lifecycle audit events for one post |
| `get_daily_report` | — | Daily report: counts, last-24h published with engagement, top post, upcoming, failures, recommendations |
| `collect_metrics` | — | Refresh engagement snapshots (likes/reposts/replies/quotes) for published Bluesky posts now |

Channels: only `bluesky` publishes for real today. `threads`, `x`,
`facebook`, `instagram`, `tiktok` are not connected yet (platform developer
review) — posts to them land in a manual-ready state, they do **not** go
live. Do not promise otherwise.

## REST fallback

If MCP is unavailable, use HTTP with the same key:

- `POST /api/posts` — create (`title`, `body`, `channels`, `scheduled_at`, `source: "agent"`)
- `GET /api/posts` — list queue
- `PATCH /api/posts/:id` — edit any subset of `title`, `body`, `channels`, `media_ids`, `scheduled_at` (published → `409`; content edits may return a scheduled post to `pending_approval`)
- `DELETE /api/posts/:id` — delete an unpublished post (published → `409`)
- `POST /api/posts/:id/approve` / `POST /api/posts/:id/reject` (`{"reason": "..."}`) — human actions; do not approve your own posts unless the human explicitly tells you to
- `GET /api/posts/:id/receipt` — lifecycle events
- `GET /api/logs` — recent logs
- `GET /api/settings` — current approval mode, daily cap, channel connection status
- `GET /api/report/daily` — daily report (same as `get_daily_report`)
- `POST /api/metrics/collect` — refresh engagement snapshots now
- `POST /api/media/url` — register an external image URL (`{"url","alt"}`), preferred for images
- `POST /api/media` — upload image bytes (multipart/raw), KV fallback

## Workflow rules (non-negotiable)

1. **Check the queue before creating.** Call `list_queue` first. Do not create
   duplicates of content already pending or scheduled; reschedule instead.
2. **Respect `pending_approval`.** Depending on the human's approval mode
   (`review` default, `auto`, `manual`), your post may wait for human
   approval. A pending post is not scheduled and not published. Tell the
   human it is waiting; do not nag, do not recreate it.
3. **Sensitive content always needs approval.** Posts containing links or
   price/purchase claims go to `pending_approval` even in `auto` mode.
   Expect this; do not try to disguise links or prices to bypass it.
4. **Never claim published without a receipt.** After the scheduled time,
   call `get_receipt` (or `get_post_status`) and report only what it shows:
   `published` + platform post id/URL = published. Anything else is not.
   "Submitted", "scheduled", and "published" are three different states —
   use the exact word.
5. **Handle rejection as feedback.** If status is `rejected`, read the
   rejection reason from the receipt, revise the content accordingly, and
   only resubmit if the human's intent still stands. Never resubmit the
   same content unchanged.
6. **Daily cap is a hard limit.** Creating beyond the cap returns `429`.
   Back off: stop creating for today, tell the human the cap was hit, and
   queue the idea for tomorrow instead of retrying in a loop.
7. **Failures:** `failed` posts are retried automatically (up to 3 attempts).
   Check the receipt error before acting; do not create a duplicate to
   "fix" a failure that is still retrying.
8. **Times are UTC** in `scheduled_at`. Convert from the human's timezone
   explicitly and state both when confirming ("09:00 Berlin = 08:00 UTC").

## Example daily rhythm

A typical heartbeat/cron cycle for a personal agent:

1. **Morning:** `collect_metrics`, then `get_daily_report` — what published
   overnight, how it performed (likes/reposts/replies), top post, failures,
   recommendations. Report the summary to the human and adjust today's
   topics and timing from the data (more like the top post, bias toward the
   best posting hour when the report names one). Do not invent performance
   claims the metrics do not show.
2. **Create:** draft today's posts, `create_post` each with a sensible
   `scheduled_at` spread across the day. Note which ones landed in
   `pending_approval` and tell the human they need a tap.
3. **After due times:** `get_receipt` for each due post. Confirm published
   with the platform link; surface failures or rejections with reasons.
4. **Evening:** summarize the day from receipts only — published count,
   links, anything still pending. Queue tomorrow's ideas if the cap allows.

## Error quick reference

| Code | Meaning | Your move |
|---|---|---|
| `401` | Missing/wrong API key | Stop. Ask the human to check `LOOPCAST_API_KEY`. Do not guess keys. |
| `409` | State conflict (e.g. approving a post that is not pending) | Re-read status with `get_post_status`; the state already changed. |
| `429` | Daily post cap reached | Back off until tomorrow; tell the human. |
| `400` | Invalid input (e.g. bad date) | Fix the payload (ISO 8601 UTC) and retry once. |

## Images: external URL first, upload as fallback

Generation is your job (your own image tools/models) and so is hosting:
Loopcast's default is to store **only the link** to media you host. The
human previews it for approval, and Loopcast fetches the bytes at publish
time. Uploading bytes into Loopcast KV storage is the fallback for when
you have nowhere to host.

1. **Register the image URL (preferred).** Host the generated image at a
   public **https** URL (jpeg/png/webp/gif, **Bluesky limit 1,000,000
   bytes per image** — compress first), then:

   ```bash
   curl -X POST "$LOOPCAST_URL/api/media/url" \
     -H "x-api-key: $LOOPCAST_API_KEY" -H "content-type: application/json" \
     -d '{"url":"https://your-host.example/image.png","alt":"Describe the image"}'
   # -> 201 { "id": "...", "url": "/api/media/<id>", "source": "url",
   #          "external_url": "https://...", "size": ..., "warnings": [] }
   ```

   Loopcast probes the URL (content-type must be a supported image;
   localhost/private/reserved hosts and URLs with embedded credentials are
   rejected) and stores only metadata — no bytes. **The link must stay
   alive and unchanged until the post publishes**: Loopcast re-fetches and
   re-validates it at publish time, and a dead/changed link fails with
   `MEDIA_FETCH_FAILED` (or `MEDIA_TOO_LARGE_FOR_BLUESKY`) in the receipt
   instead of silently posting without the image. Signed/expiring URLs are
   therefore risky for far-future schedules.
2. **Or upload bytes (KV fallback)** when you cannot host:

   ```bash
   curl -X POST "$LOOPCAST_URL/api/media" \
     -H "x-api-key: $LOOPCAST_API_KEY" \
     -F "file=@/path/to/image.png" \
     -F "alt=Describe the image for accessibility"
   # -> 201 { "id": "...", "url": "/api/media/<id>", "source": "kv", ... }
   ```

   Raw body also works: `curl -X POST "$LOOPCAST_URL/api/media" -H "x-api-key: ..." -H "content-type: image/png" -H "x-filename: chart.png" --data-binary @chart.png`.
   Max 10MB stored; the response warns with `MEDIA_TOO_LARGE_FOR_BLUESKY`
   when over the Bluesky limit. `503 MEDIA_STORAGE_NOT_CONFIGURED` means
   the human has not bound the KV namespace — use URL media instead of
   retrying uploads.
   `GET /api/media` lists media (each with `source: "url" | "kv"`);
   `DELETE /api/media/:id` removes one. `GET /api/media/:id` previews:
   KV media is served directly, URL media redirects to your host.
3. **Create the post with `media_ids`** (max 4), via MCP `create_post` or
   REST `POST /api/posts`: `{ "body": "...", "channels": ["bluesky"], "media_ids": ["<id>"], "scheduled_at": "..." }`.
   Unknown ids are rejected with `400` — register/upload first, never
   invent ids.
4. **Approval preview:** the human sees image thumbnails in the calendar
   and a large preview in the approval queue. If the post lands in
   `pending_approval`, tell the human the image is waiting for their tap;
   do not describe it as published.
5. **Publish + receipt:** at the due time Loopcast resolves each image
   (fetch external URL, or read KV), uploads it to Bluesky (`uploadBlob`,
   alt text from registration/upload or post title) and embeds it.
   Verify with `get_receipt` as usual. Oversize fails with
   `MEDIA_TOO_LARGE_FOR_BLUESKY`; a dead link fails with
   `MEDIA_FETCH_FAILED` — fix the hosting or compress, register a fresh
   media id, and create a fresh post rather than retrying blindly.
