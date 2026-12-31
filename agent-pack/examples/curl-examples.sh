#!/usr/bin/env bash
# Loopcast REST examples. Replace the placeholders, never commit a real key.
set -euo pipefail

export LOOPCAST_URL="https://loopcast.<account>.workers.dev"   # LOOPCAST_URL
export LOOPCAST_API_KEY="LOOPCAST_API_KEY"                     # your API key

AUTH=(-H "x-api-key: $LOOPCAST_API_KEY")

# 1. List the queue (always check before creating — no duplicates)
curl -s "$LOOPCAST_URL/api/posts" "${AUTH[@]}"

# 2. Create a post as the agent (may land in pending_approval)
curl -s -X POST "$LOOPCAST_URL/api/posts" "${AUTH[@]}" \
  -H 'content-type: application/json' \
  -d '{
    "title": "Hello from my agent",
    "body": "This post was submitted by a personal AI agent through Loopcast.",
    "channels": ["bluesky"],
    "scheduled_at": "2027-01-02T09:00:00.000Z",
    "source": "agent"
  }'
# -> note the returned "id" and "status"

POST_ID="<POST_ID_FROM_CREATE>"

# 3. Approve (human action) / reject with a reason the agent can learn from
curl -s -X POST "$LOOPCAST_URL/api/posts/$POST_ID/approve" "${AUTH[@]}"
# curl -s -X POST "$LOOPCAST_URL/api/posts/$POST_ID/reject" "${AUTH[@]}" \
#   -H 'content-type: application/json' -d '{"reason":"too salesy"}'

# 4. Reschedule
curl -s -X PATCH "$LOOPCAST_URL/api/posts/$POST_ID" "${AUTH[@]}" \
  -H 'content-type: application/json' \
  -d '{"scheduled_at":"2027-01-03T10:00:00.000Z"}'

# 5. Publish everything due right now (cron normally does this every 5 min)
curl -s -X POST "$LOOPCAST_URL/api/publish-due" "${AUTH[@]}"

# 6. Receipt: the only proof of publication (lifecycle audit events)
curl -s "$LOOPCAST_URL/api/posts/$POST_ID/receipt" "${AUTH[@]}"

# 7. Recent agent logs + current settings (approval mode, cap, channels)
curl -s "$LOOPCAST_URL/api/logs" "${AUTH[@]}"
curl -s "$LOOPCAST_URL/api/settings" "${AUTH[@]}"

# 8. MCP over HTTP: list tools / create a post via JSON-RPC
curl -s -X POST "$LOOPCAST_URL/mcp" "${AUTH[@]}" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'

curl -s -X POST "$LOOPCAST_URL/mcp" "${AUTH[@]}" \
  -H 'content-type: application/json' \
  -d '{
    "jsonrpc": "2.0", "id": 2, "method": "tools/call",
    "params": {
      "name": "create_post",
      "arguments": {
        "title": "Via MCP",
        "body": "Created through the Loopcast MCP endpoint.",
        "channels": ["bluesky"],
        "scheduled_at": "2027-01-02T09:00:00.000Z"
      }
    }
  }'
