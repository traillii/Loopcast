// Smoke test: bundles src/index.ts with esbuild, exercises hub in-memory (no DB).
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
const esbuild = existsSync('node_modules/.bin/esbuild') ? 'node_modules/.bin/esbuild' : 'esbuild';
execFileSync(esbuild, ['src/index.ts', '--bundle', '--format=esm', '--outfile=test/.bundle.mjs'], { stdio: 'inherit' });
const worker = (await import('./.bundle.mjs')).default;

const env = { API_KEY: 'test-key' }; // APPROVAL_MODE defaults to review
const H = { 'content-type': 'application/json', 'x-api-key': 'test-key' };
const call = async (path, init, e = env) => {
  const res = await worker.fetch(new Request('http://localhost' + path, init), e, {});
  return { status: res.status, body: await res.json().catch(() => null) };
};
const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exit(1); } };

// fail-closed auth
assert((await call('/api/posts')).status === 401, 'unauthorized without key');
assert((await call('/api/bootstrap')).status === 401, 'legacy unauthorized without key');
assert((await call('/api/posts', {}, { })).status === 401, 'fail closed when API_KEY unset');

// create via API -> pending_approval (review mode), channels sanitized
const created = await call('/api/posts', { method: 'POST', headers: H, body: JSON.stringify({ title: '<img src=x onerror=alert(1)>', body: 'hello world', channels: ['bluesky', 'evil'], scheduled_at: '2027-01-02T09:00:00.000Z', status: 'published', source: 'agent' }) });
assert(created.status === 201 && created.body.status === 'pending_approval' && created.body.channels.join() === 'bluesky', 'create -> pending_approval, sanitized');
const id = created.body.id;

// invalid date rejected
assert((await call('/api/posts', { method: 'POST', headers: H, body: JSON.stringify({ body: 'x', scheduled_at: 'not-a-date' }) })).status === 400, 'invalid date 400');

// approve -> scheduled; double approve -> 409
const approved = await call(`/api/posts/${id}/approve`, { method: 'POST', headers: H });
assert(approved.status === 200 && approved.body.status === 'scheduled' && approved.body.approved_at, 'approve -> scheduled');
assert((await call(`/api/posts/${id}/approve`, { method: 'POST', headers: H })).status === 409, 'double approve 409');

// reschedule
const moved = await call('/api/posts/' + id, { method: 'PATCH', headers: H, body: JSON.stringify({ scheduled_at: '2027-01-03T10:00:00.000Z' }) });
assert(moved.body.scheduled_at === '2027-01-03T10:00:00.000Z', 'reschedule');

// receipt lifecycle
const receipt = await call(`/api/posts/${id}/receipt`, { headers: H });
const actions = receipt.body.events.map(e => e.action);
assert(receipt.status === 200 && actions.join() === 'created,approved,rescheduled', 'receipt events: ' + actions);

// reject with reason
const c2 = await call('/api/posts', { method: 'POST', headers: H, body: JSON.stringify({ body: 'buy now, only $9 https://example.com', scheduled_at: '2027-01-04T09:00:00.000Z', source: 'agent' }) });
assert(c2.body.status === 'pending_approval', 'sensitive content pending');
const rej = await call(`/api/posts/${c2.body.id}/reject`, { method: 'POST', headers: H, body: JSON.stringify({ reason: 'too salesy' }) });
assert(rej.body.status === 'rejected' && rej.body.reject_reason === 'too salesy', 'reject stores reason');

// auto mode: plain post scheduled, link post still pending
const auto = { API_KEY: 'test-key', APPROVAL_MODE: 'auto' };
const a1 = await call('/api/posts', { method: 'POST', headers: H, body: JSON.stringify({ body: 'plain update', source: 'agent' }) }, auto);
assert(a1.body.status === 'scheduled', 'auto mode schedules plain post');
const a2 = await call('/api/posts', { method: 'POST', headers: H, body: JSON.stringify({ body: 'see https://example.com', source: 'agent' }) }, auto);
assert(a2.body.status === 'pending_approval', 'auto mode still reviews links');

// daily cap
const capped = { API_KEY: 'test-key', DAILY_POST_CAP: '1' };
const over = await call('/api/posts', { method: 'POST', headers: H, body: JSON.stringify({ body: 'one too many', source: 'agent' }) }, capped);
assert(over.status === 429, 'daily cap 429, got ' + over.status);

// settings: defaults from env, platform status, auth, validation
assert((await call('/api/settings')).status === 401, 'settings unauthorized without key');
const s0 = await call('/api/settings', { headers: H });
assert(s0.status === 200 && s0.body.approval_mode === 'review' && s0.body.daily_post_cap === 20, 'settings defaults');
assert(Array.isArray(s0.body.platforms) && s0.body.platforms.find(p => p.id === 'bluesky').connected === false
  && s0.body.platforms.find(p => p.id === 'threads').connected === false, 'platform status not connected');
const sBsky = await call('/api/settings', { headers: H }, { API_KEY: 'test-key', BLUESKY_HANDLE: 'ma.bsky.social', BLUESKY_APP_PASSWORD: 'secret-value' });
assert(sBsky.body.platforms.find(p => p.id === 'bluesky').connected === true
  && !JSON.stringify(sBsky.body).includes('secret-value'), 'bluesky connected, secret not exposed');
assert((await call('/api/settings', { method: 'PUT', headers: H, body: JSON.stringify({ approval_mode: 'yolo' }) })).status === 400, 'invalid approval_mode 400');
assert((await call('/api/settings', { method: 'PUT', headers: H, body: JSON.stringify({ daily_post_cap: 0 }) })).status === 400, 'invalid cap 400');

// settings override env policy: manual -> even ui posts wait for approval
const s1 = await call('/api/settings', { method: 'PUT', headers: H, body: JSON.stringify({ approval_mode: 'manual' }) }, auto);
assert(s1.body.approval_mode === 'manual', 'settings PUT approval_mode');
const uiPost = await call('/api/posts', { method: 'POST', headers: H, body: JSON.stringify({ body: 'from console', source: 'ui' }) }, auto);
assert(uiPost.body.status === 'pending_approval', 'manual setting overrides auto env for ui post');

// settings cap override: cap=1 already exceeded today -> 429; restore after
await call('/api/settings', { method: 'PUT', headers: H, body: JSON.stringify({ daily_post_cap: 1 }) });
assert((await call('/api/posts', { method: 'POST', headers: H, body: JSON.stringify({ body: 'over settings cap', source: 'agent' }) })).status === 429, 'settings cap 429');
const s2 = await call('/api/settings', { method: 'PUT', headers: H, body: JSON.stringify({ approval_mode: 'review', daily_post_cap: 100 }) });
assert(s2.body.approval_mode === 'review' && s2.body.daily_post_cap === 100, 'settings restored');


// metrics feedback loop + daily report (mocked Bluesky fetch, in-memory)
assert((await call('/api/report/daily')).status === 401, 'report unauthorized without key');
assert((await call('/api/metrics/collect', { method: 'POST' })).status === 401, 'collect unauthorized without key');
const realFetch = globalThis.fetch;
const bskyEnv = { API_KEY: 'test-key', BLUESKY_HANDLE: 'ma.bsky.social', BLUESKY_APP_PASSWORD: 'app-pw' };
globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.includes('createSession')) return Response.json({ accessJwt: 'jwt', did: 'did:plc:test' });
  if (u.includes('createRecord')) return Response.json({ uri: 'at://did:plc:test/app.bsky.feed.post/abc123' });
  if (u.includes('public.api.bsky.app')) return Response.json({ posts: [{ uri: 'at://did:plc:test/app.bsky.feed.post/abc123', likeCount: 7, repostCount: 2, replyCount: 3, quoteCount: 1 }] });
  throw new Error('unexpected fetch ' + u);
};
const pub = await call('/api/posts', { method: 'POST', headers: H, body: JSON.stringify({ title: 'metrics post', body: 'hello metrics', channels: ['bluesky'], scheduled_at: new Date(Date.now() - 60e3).toISOString(), source: 'ui' }) }, bskyEnv);
assert(pub.body.status === 'scheduled', 'ui post scheduled for metrics test');
const dueOut = await call('/api/publish-due', { method: 'POST', headers: H }, bskyEnv);
assert(dueOut.body.some(x => x.id === pub.body.id && x.status === 'published' && x.external_id.endsWith('/abc123')), 'published with at-uri');
const collected = await call('/api/metrics/collect', { method: 'POST', headers: H }, bskyEnv);
assert(collected.status === 200 && collected.body.updated === 1 && collected.body.results[0].likes === 7
  && collected.body.results[0].engagement === 13, 'collect metrics snapshot: ' + JSON.stringify(collected.body));
const report = await call('/api/report/daily', { headers: H }, bskyEnv);
assert(report.status === 200 && report.body.date && report.body.counts.published >= 1, 'report counts');
const rp = report.body.published_last_24h.find(x => x.id === pub.body.id);
assert(rp && rp.metrics.likes === 7 && rp.metrics.engagement === 13
  && rp.external_url === 'https://bsky.app/profile/ma.bsky.social/post/abc123', 'report published+metrics+url');
assert(report.body.totals.likes >= 7 && report.body.top_post && report.body.top_post.id === pub.body.id, 'report totals + top post');
assert(Array.isArray(report.body.upcoming_next_24h) && Array.isArray(report.body.failures)
  && Array.isArray(report.body.recommendations) && report.body.recommendations.length > 0
  && typeof report.body.summary === 'string' && report.body.summary.includes('published'), 'report shape');
globalThis.fetch = realFetch;

// MCP tools/list (9), get_post_status, get_receipt, get_daily_report, notification 202
const tools = await call('/mcp', { method: 'POST', headers: H, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) });
assert(tools.body.result.tools.length === 9, 'mcp 9 tools');
assert(tools.body.result.tools.some(t => t.name === 'get_daily_report') && tools.body.result.tools.some(t => t.name === 'collect_metrics'), 'mcp report tools listed');
const st = await call('/mcp', { method: 'POST', headers: H, body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'get_post_status', arguments: { id } } }) });
assert(st.body.result.content[0].text.includes('"scheduled"'), 'mcp get_post_status');
const rc = await call('/mcp', { method: 'POST', headers: H, body: JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_receipt', arguments: { id } } }) });
assert(rc.body.result.content[0].text.includes('approved'), 'mcp get_receipt');
const dr = await call('/mcp', { method: 'POST', headers: H, body: JSON.stringify({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_daily_report', arguments: {} } }) }, { API_KEY: 'test-key', BLUESKY_HANDLE: 'ma.bsky.social' });
assert(dr.body.result.content[0].text.includes('published_last_24h') && dr.body.result.content[0].text.includes('recommendations'), 'mcp get_daily_report');
const notif = await worker.fetch(new Request('http://localhost/mcp', { method: 'POST', headers: H, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) }), env, {});
assert(notif.status === 202, 'mcp notification 202');

// legacy without DB -> 503 (not crash); unknown route 404
assert((await call('/api/bootstrap', { headers: H })).status === 503, 'legacy 503 without DB');
assert((await call('/api/nope', { headers: H })).status === 404, 'unknown 404');

// UI: in-page login (no prompt), calendar shell, stats, tabs, settings, create form
const html = await (await worker.fetch(new Request('http://localhost/'), env, {})).text();
assert(!html.includes('prompt('), 'ui has no prompt() key flow');
for (const marker of ['id="keyInput"', 'id="connectBtn"', 'id="disconnectBtn"', "sessionStorage.getItem('loopcast_key')",
  'id="week"', 'No posts this day', 'id="statPending"', 'id="statScheduled"', 'id="statPublished"', 'id="statFailed"',
  'data-tab="calendar"', 'data-tab="approval"', 'data-tab="create"', 'data-tab="report"', 'data-tab="logs"', 'data-tab="settings"', 'data-tab="connect"',
  'Daily report', 'id="collectBtn"', 'Collect metrics now', 'id="reportBody"', 'id="reportSummary"', 'loadReport', 'collectMetricsNow',
  'Approval queue', 'id="approvalList"', 'Create post', 'id="postTitle"', 'id="postBody"', 'value="bluesky"', 'value="threads"', 'value="x"',
  'id="postWhen"', 'Settings', 'id="approvalMode"', 'id="dailyCap"', 'id="saveSettingsBtn"', 'id="platformList"',
  'Connect your agent', 'id="mcpEndpoint"', 'data-copy', 'esc(p.title)', 'approvePost', 'rejectPost', 'addEventListener']) {
  assert(html.includes(marker), 'ui marker missing: ' + marker);
}
assert(!html.includes("onclick=\"approvePost(\\'"), 'ui approve onclick quoting bug fixed');

console.log('smoke ok: fail-closed auth, approval flow, sensitive rule, daily cap, settings override, receipt, metrics+report, MCP x9, legacy guard, console UI');
