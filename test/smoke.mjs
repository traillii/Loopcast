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

// MCP tools/list (7), get_post_status, get_receipt, notification 202
const tools = await call('/mcp', { method: 'POST', headers: H, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) });
assert(tools.body.result.tools.length === 7, 'mcp 7 tools');
const st = await call('/mcp', { method: 'POST', headers: H, body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'get_post_status', arguments: { id } } }) });
assert(st.body.result.content[0].text.includes('"scheduled"'), 'mcp get_post_status');
const rc = await call('/mcp', { method: 'POST', headers: H, body: JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_receipt', arguments: { id } } }) });
assert(rc.body.result.content[0].text.includes('approved'), 'mcp get_receipt');
const notif = await worker.fetch(new Request('http://localhost/mcp', { method: 'POST', headers: H, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) }), env, {});
assert(notif.status === 202, 'mcp notification 202');

// legacy without DB -> 503 (not crash); unknown route 404
assert((await call('/api/bootstrap', { headers: H })).status === 503, 'legacy 503 without DB');
assert((await call('/api/nope', { headers: H })).status === 404, 'unknown 404');

// UI carries key, escapes, has approve/reject
const html = await (await worker.fetch(new Request('http://localhost/'), env, {})).text();
assert(html.includes("sessionStorage.getItem('loopcast_key')") && html.includes('esc(p.title)') && html.includes('approvePost'), 'ui auth + escaping + approval');

console.log('smoke ok: fail-closed auth, approval flow, sensitive rule, daily cap, receipt, MCP x7, legacy guard, UI');
