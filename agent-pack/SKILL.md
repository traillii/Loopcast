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
| `collect_metrics` | — | Refresh engagement snapshots (likes/reposts/replies/quotes) for published Bluesky and Threads posts now |
| `list_comments` | `status` (`new`/`drafted`/`replied`/`ignored`), `platform`, `sync` (boolean) | Comment inbox: comments on the user's own published posts. `sync: true` fetches fresh comments first |
| `reply_comment` | `id` (from `list_comments`), `body` | Reply result. In `review`/`manual` mode (or links/price claims) it returns status `drafted` — saved for human approval, **not sent**. In `auto` mode it sends and returns `replied` + `reply_external_id` |

Channels: `bluesky` publishes for real today. `threads` is **Beta**: the
integration is built (OAuth connect in console Settings, 500-character
limit, text/image/carousel posts, receipts with permalink, insights), but
it only publishes for a user who has connected Threads after the Meta app
setup/review completes — until then, or for users who have not connected,
Threads posts wait in a manual-ready state and do **not** go live. Check
`GET /api/settings` platform status before promising a Threads publish.
Bodies over 500 characters with `threads` selected are rejected at create
and edit time (`THREADS_TEXT_TOO_LONG`) — count before submitting, and
write to the strictest target channel (Bluesky 300 < Threads 500). A post
targeting both channels publishes to each connected one; the receipt's
`external_ids` carries each channel's id (plus `threads_url` permalink),
and a partial failure is reported as `PARTIAL_PUBLISH` without re-posting
to the channel that already went live. `x`, `facebook`, `instagram`,
`tiktok` are not connected yet (platform developer review) — posts to them
land in a manual-ready state, they do **not** go live. Do not promise
otherwise.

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
- `GET /api/comments` (`?status=new|drafted|replied|ignored`) — comment inbox
- `POST /api/comments/sync` — sync comments on own published posts now
- `POST /api/comments/:id/reply` (`{"body": "..."}`) — agent submission: follows approval mode (draft in review/manual, send in auto). `POST /api/comments/:id/approve` and `/ignore` are human actions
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

## From one sentence to a post (copywriting)

Your human will often give you one rough sentence — "post something about
my morning runs", "tell people the app is live", "make a post about why
smoking is bad". They are not going to write the copy. Turning that
sentence into a publishable post is your job. Do it in five steps.

### 1. Intake: read the sentence before writing

Extract, and only ask a follow-up question if one of these is truly
blocking (usually it is not — make a sensible choice and show the draft):

- **Topic** — what is this actually about?
- **Audience** — who should care? (existing followers, potential
  customers, a niche community, the general public)
- **Goal** — inform, promote, or engage (start a conversation)?
  One post, one goal.
- **Tone** — match the human's voice and language. If they wrote in
  Chinese, draft in Chinese; if their account posts in English, draft in
  English. Never switch language without a reason.
- **Facts given vs. facts you must not invent.** Prices, discounts,
  dates, statistics, product claims, links, and quotes may only appear
  if the human provided them (or you can verify them from a source you
  actually checked). If the sentence has no number, the post has no
  number. "It's live" does not license "50% off this week".

### 2. Draft three variants, then choose

Internally draft three angles before submitting anything:

1. **Hook-led** — opens with a sharp first line: a surprising fact, a
   question, or a bold claim the post then earns.
2. **Story-led** — a small concrete moment ("Day 30 of running before
   sunrise…") that carries the point.
3. **Direct** — plain statement of the news/offer/idea, no decoration.

Pick the variant that best fits the goal and the human's voice. If the
human is present in the conversation, show the pick (and offer the
others); if you are running autonomously, submit the pick and report
what you chose. Never submit all three as separate posts unless asked
for a series.

### 3. Structure and platform fit

- **First line is the hook.** Feeds truncate; the first line must work
  alone. No "Hey everyone, I wanted to share…" throat-clearing.
- **Then value or story** — 2–4 short lines, one idea per line, blank
  line between beats. Concrete beats abstract ("ran 5k before work"
  beats "staying healthy matters").
- **Soft CTA at the end, matched to the goal** — a question for
  engagement ("What's your morning ritual?"), a plain next step for
  promotion ("Link in bio" only if true), or none for pure informing.
  One CTA maximum.
- **Length:** Bluesky hard limit is **300 characters** — count before
  submitting, including hashtags and link text. Aim for 150–260 so it
  reads at a glance. (Threads limit is 500, X 280 — write to the
  strictest target channel; over-500 bodies with `threads` selected are
  rejected, not truncated.)
- **Hashtags sparingly:** Bluesky 0–3, specific over generic
  (#BuildInPublic over #success). No hashtag walls.
- **No clickbait, no false claims, no engagement bait** ("like if you
  agree", fake urgency, invented statistics, before/after promises).
  If the human's sentence contains a claim you cannot support, soften
  it to what is true or flag it to the human instead of polishing it.
- **Title field:** a short internal label ("Morning run streak"), not
  a repeat of the first line.

### 4. Image concept and alt text

If an image would help (it usually does), derive it from the sentence:

- **Visual concept:** one clear subject, readable at thumbnail size.
  Prefer a real moment over a generic stock metaphor. Write yourself a
  generation prompt: subject, setting, light, style, and "no text in
  image" unless text is the point (generated text garbles).
- **Alt text is mandatory** when you attach media: one sentence
  describing what is in the image for someone who cannot see it — not
  the caption repeated, not "image of…".
- Then follow the Images section below (external URL first, KV upload
  fallback, 1,000,000-byte Bluesky limit).

### 5. Scheduling and submission

- **Check `list_queue` first** — no near-duplicates of pending or
  scheduled posts; vary angle or timing instead.
- **Suggest a time in the human's timezone**, then convert to UTC for
  `scheduled_at` and state both. Reasonable defaults when the human
  gives no time: weekday mornings 08:00–10:00 or evenings 19:00–21:00
  local for general audiences; B2B topics weekday 09:00–11:00. If the
  daily report names a best posting hour from real data, prefer it.
- **Batch requests spread out.** "Create 4 posts this week" means four
  posts on different days/times, not four posts in one hour. Respect
  the daily cap; if the batch would exceed it, schedule across days.
- **Submit via `create_post`, then report the state exactly.** If it
  lands in `pending_approval`, tell the human: "Drafted and submitted —
  it's waiting for your approval in Loopcast" and show the final copy.
  Never say "posted" or "published" until `get_receipt` proves it
  (Workflow rule 4). Links and price claims always need approval —
  expect it, don't disguise them.

### Examples

Rough sentence: *"post about my fitness thing, I run every morning"*

> Day 30 of running before sunrise.
>
> No PRs, no race coming up. Just 5k, coffee, and a clear head before
> the first meeting.
>
> What's the one habit that quietly changed your days?

Rough sentence: *"tell people our app launched"*

> It's live.
>
> We built [App] so your AI agent can schedule posts while you keep
> the final say — every post waits for your approval before it goes
> out.
>
> First version is out today. Feedback welcome.

(No price, discount, or link invented — the human gave none. If they
later provide a link, expect the post to wait in `pending_approval`.)

Rough sentence: *"make a post about the harms of smoking"*

> Every cigarette takes about 11 minutes off a life. A pack a day is
> roughly a month a year.
>
> The good news: within 20 minutes of your last one, your heart rate
> starts returning to normal.
>
> Quitting is hard. Starting is one decision.

(Statistics only because they are well-established public-health
figures; when in doubt, drop the number and keep the point.)

### Pre-submit quality checklist

- [ ] First line works alone as a hook; no throat-clearing.
- [ ] One goal, one CTA (or none), tone and language match the human.
- [ ] Every fact, price, date, and link came from the human or a
      checked source — nothing invented.
- [ ] Within the strictest channel limit (Bluesky 300 chars), hashtags
      0–3.
- [ ] Image (if any) has real alt text and is under the size limit.
- [ ] `list_queue` checked — not a duplicate; batch spread across
      days; time converted to UTC correctly.
- [ ] After `create_post`: report the true state
      (`pending_approval` / `scheduled`), show the final copy, and
      never claim published without a receipt.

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


## Comment inbox & replies

Patrol comments as part of the loop (e.g. with the morning report, and
whenever the human asks "any replies?"):

1. **Sync, then list.** `list_comments` with `sync: true`, then work the
   `status: "new"` items. Only comments on the human's own published posts
   are synced — never go looking for unrelated conversations to jump into.
2. **Draft in the human's voice.** Short, specific, answer what was actually
   asked. Match the language of the comment. Bluesky replies max 300
   characters, Threads max 500 — count before submitting.
3. **Never invent.** No prices, discounts, dates, links, product claims, or
   commitments the human did not give you. If the answer needs a fact you
   don't have, draft a holding reply ("good question — checking") or flag
   it to the human instead of guessing.
4. **Escalate sensitive comments to the human** instead of replying:
   complaints/refunds, legal or safety issues, harassment, personal data,
   press/partnership offers, anything angry. Report who said what (their
   words) and let the human decide.
5. **Respect the approval gate.** `reply_comment` follows `approval_mode`:
   in `review`/`manual` mode your reply lands as `drafted` and the human
   approves (or edits) it in the console Comments tab; links/price claims
   always wait. Report `drafted` honestly as "waiting for your approval" —
   never claim a reply was sent without status `replied` and a
   `reply_external_id`.
6. **Threads permission errors are a setup step, not a retry loop.** If
   sync/reply returns `THREADS_REPLIES_PERMISSION_REQUIRED`, reading
   replies needs `threads_read_replies` and replying needs
   `threads_manage_replies`: tell the human to add both permissions in the
   Meta app and reconnect Threads in Settings. Bluesky comments keep
   working meanwhile.
