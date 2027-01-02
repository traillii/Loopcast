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


// layered media: external URL default + KV upload fallback (mock KV/fetch)
const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
assert((await call('/api/media', { method: 'POST', headers: { 'content-type': 'image/png' }, body: pngBytes })).status === 401, 'media upload unauthorized without key');
assert((await call('/api/media/url', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: 'https://images.example.com/chart.png' }) })).status === 401, 'url media unauthorized without key');
const noKv = await call('/api/media', { method: 'POST', headers: { ...H, 'content-type': 'image/png' }, body: pngBytes });
assert(noKv.status === 503 && noKv.body.error.includes('MEDIA_STORAGE_NOT_CONFIGURED') && noKv.body.error.includes('MEDIA_KV'), 'upload without KV binding 503: ' + JSON.stringify(noKv.body));
assert((await call('/health')).body.media_storage === 'url-only', 'health reports url-only without KV');
// SSRF guard: http, credentials, localhost, private/reserved IPs all blocked pre-fetch
globalThis.fetch = async (url) => { throw new Error('fetch must not run for blocked url ' + url); };
for (const bad of ['http://images.example.com/x.png', 'https://user:pass@images.example.com/x.png',
  'https://localhost/x.png', 'https://127.0.0.1/x.png', 'https://10.0.0.5/x.png',
  'https://192.168.1.9/x.png', 'https://169.254.169.254/latest/meta-data', 'https://[::1]/x.png', 'not-a-url']) {
  const r = await call('/api/media/url', { method: 'POST', headers: H, body: JSON.stringify({ url: bad }) });
  assert(r.status === 400 && /MEDIA_(INVALID_URL|URL_BLOCKED)/.test(r.body.error), 'blocked external url ' + bad + ': ' + JSON.stringify(r.body));
}
// external probe mock (HEAD): good png, deletable png, gone-at-publish, huge, html, redirect-to-private
const probeFetch = async (url, init) => {
  const u = String(url);
  if (u === 'https://images.example.com/chart.png' || u === 'https://images.example.com/delete-me.png'
    || u === 'https://images.example.com/gone.png') {
    return new Response(null, { headers: { 'content-type': 'image/png', 'content-length': String(pngBytes.length) } });
  }
  if (u === 'https://images.example.com/huge.png') {
    return new Response(null, { headers: { 'content-type': 'image/png', 'content-length': '1000001' } });
  }
  if (u === 'https://images.example.com/page.html') {
    return new Response(null, { headers: { 'content-type': 'text/html', 'content-length': '123' } });
  }
  if (u === 'https://images.example.com/redir.png') {
    return new Response(null, { status: 302, headers: { location: 'https://127.0.0.1/secret.png' } });
  }
  throw new Error('unexpected probe fetch ' + u + ' ' + (init && init.method));
};
globalThis.fetch = probeFetch;
// register external URL media WITHOUT any KV binding (env has no MEDIA_KV)
const ext1 = await call('/api/media/url', { method: 'POST', headers: H, body: JSON.stringify({ url: 'https://images.example.com/chart.png', alt: 'External chart' }) });
assert(ext1.status === 201 && ext1.body.source === 'url' && ext1.body.external_url === 'https://images.example.com/chart.png'
  && ext1.body.content_type === 'image/png' && ext1.body.size === pngBytes.length && ext1.body.filename === 'chart.png'
  && ext1.body.alt === 'External chart' && ext1.body.url === '/api/media/' + ext1.body.id && ext1.body.bluesky_ready === true,
  'register url media without KV: ' + JSON.stringify(ext1.body));
// preview of URL media redirects to the host, still without KV
const extPreview = await worker.fetch(new Request('http://localhost' + ext1.body.url), env, {});
assert(extPreview.status === 302 && extPreview.headers.get('location') === 'https://images.example.com/chart.png', 'url media preview 302');
// delete URL media without KV
const extDel = await call('/api/media/url', { method: 'POST', headers: H, body: JSON.stringify({ url: 'https://images.example.com/delete-me.png' }) });
assert(extDel.status === 201, 'register deletable url media');
assert((await call('/api/media/' + extDel.body.id, { method: 'DELETE', headers: H })).status === 200, 'delete url media without KV');
assert((await worker.fetch(new Request('http://localhost/api/media/' + extDel.body.id), env, {})).status === 404, 'deleted url media gone');
// probe rejects non-image content-type and redirect hops into private hosts
const htmlReg = await call('/api/media/url', { method: 'POST', headers: H, body: JSON.stringify({ url: 'https://images.example.com/page.html' }) });
assert(htmlReg.status === 400 && htmlReg.body.error.includes('MEDIA_FETCH_FAILED'), 'non-image url rejected: ' + JSON.stringify(htmlReg.body));
const redirReg = await call('/api/media/url', { method: 'POST', headers: H, body: JSON.stringify({ url: 'https://images.example.com/redir.png' }) });
assert(redirReg.status === 400 && redirReg.body.error.includes('MEDIA_URL_BLOCKED'), 'redirect to private blocked: ' + JSON.stringify(redirReg.body));
globalThis.fetch = realFetch;
// KV fallback upload (mock KV with metadata)
const kvstore = new Map();
const mockKV = {
  async put(k, v, opts) { kvstore.set(k, { bytes: new Uint8Array(v), metadata: opts && opts.metadata }); },
  async get(k, type) {
    const o = kvstore.get(k); if (!o) return null;
    return type === 'arrayBuffer' ? o.bytes.buffer.slice(o.bytes.byteOffset, o.bytes.byteOffset + o.bytes.byteLength) : o.bytes;
  },
  async getWithMetadata(k, opts) {
    const o = kvstore.get(k); if (!o) return { value: null, metadata: null };
    return { value: o.bytes.buffer.slice(o.bytes.byteOffset, o.bytes.byteOffset + o.bytes.byteLength), metadata: o.metadata };
  },
  async delete(k) { kvstore.delete(k); }
};
const mediaEnv = { API_KEY: 'test-key', MEDIA_KV: mockKV, BLUESKY_HANDLE: 'ma.bsky.social', BLUESKY_APP_PASSWORD: 'app-pw' };
assert((await call('/health', {}, mediaEnv)).body.media_storage === 'kv+url', 'health reports kv+url with KV');
// multipart upload with alt text
const fd = new FormData();
fd.append('file', new File([pngBytes], 'chart.png', { type: 'image/png' }));
fd.append('alt', 'A tiny test chart');
const up1 = await call('/api/media', { method: 'POST', headers: { 'x-api-key': 'test-key' }, body: fd }, mediaEnv);
assert(up1.status === 201 && up1.body.id && up1.body.url === '/api/media/' + up1.body.id
  && up1.body.source === 'kv' && up1.body.external_url === null
  && up1.body.content_type === 'image/png' && up1.body.size === pngBytes.length
  && up1.body.alt === 'A tiny test chart' && up1.body.warnings.length === 0 && up1.body.bluesky_ready === true,
  'multipart kv upload: ' + JSON.stringify(up1.body));
assert(kvstore.get('media/owner/' + up1.body.id).metadata.content_type === 'image/png', 'kv metadata content_type stored under owner namespace');
// raw body upload
const up2 = await call('/api/media', { method: 'POST', headers: { ...H, 'content-type': 'image/jpeg', 'x-filename': 'photo.jpg' }, body: new Uint8Array([255, 216, 255, 1]) }, mediaEnv);
assert(up2.status === 201 && up2.body.filename === 'photo.jpg' && up2.body.source === 'kv', 'raw kv upload');
// type + size rejection
assert((await call('/api/media', { method: 'POST', headers: { ...H, 'content-type': 'text/plain' }, body: 'hello' }, mediaEnv)).status === 415, 'bad type 415');
assert((await call('/api/media', { method: 'POST', headers: { ...H, 'content-type': 'image/png' }, body: new Uint8Array(10 * 1024 * 1024 + 1) }, mediaEnv)).status === 413, 'over 10MB 413');
// over Bluesky 1MB: stored with warning, not bluesky_ready
const big = await call('/api/media', { method: 'POST', headers: { ...H, 'content-type': 'image/png', 'x-filename': 'big.png' }, body: new Uint8Array(1000001) }, mediaEnv);
assert(big.status === 201 && big.body.bluesky_ready === false
  && big.body.warnings[0].includes('MEDIA_TOO_LARGE_FOR_BLUESKY'), 'big image warning');
// public preview GET (no key), unknown 404, list with sources, delete
const preview = await worker.fetch(new Request('http://localhost' + up1.body.url), mediaEnv, {});
assert(preview.status === 200 && preview.headers.get('content-type') === 'image/png'
  && new Uint8Array(await preview.arrayBuffer()).length === pngBytes.length, 'public kv media preview');
// stored media without KV binding: serve + delete are 503, metadata survives
assert((await worker.fetch(new Request('http://localhost' + up1.body.url), env, {})).status === 503, 'serve kv media without KV 503');
assert((await call('/api/media/' + up1.body.id, { method: 'DELETE', headers: H })).status === 503, 'delete kv media without KV 503');
assert((await worker.fetch(new Request('http://localhost/api/media/nope'), mediaEnv, {})).status === 404, 'unknown media 404');
const mediaList = await call('/api/media', { headers: H }, mediaEnv);
assert(mediaList.status === 200 && mediaList.body.length === 4 && mediaList.body.every(m => m.url && m.source)
  && mediaList.body.some(m => m.source === 'url') && mediaList.body.some(m => m.source === 'kv'), 'media list with sources: ' + JSON.stringify(mediaList.body.map(m => m.source)));
assert((await call('/api/media/' + up2.body.id, { method: 'DELETE', headers: H }, mediaEnv)).status === 200, 'kv media delete');
assert(!kvstore.has('media/owner/' + up2.body.id), 'kv key removed on delete');
assert((await worker.fetch(new Request('http://localhost/api/media/' + up2.body.id), mediaEnv, {})).status === 404, 'deleted kv media gone');
assert((await call('/api/media/' + up2.body.id, { method: 'DELETE', headers: H }, mediaEnv)).status === 404, 'delete unknown media 404');
// create post validation: unknown id, too many
assert((await call('/api/posts', { method: 'POST', headers: H, body: JSON.stringify({ body: 'x', media_ids: ['nope'] }) }, mediaEnv)).status === 400, 'unknown media id 400');
assert((await call('/api/posts', { method: 'POST', headers: H, body: JSON.stringify({ body: 'x', media_ids: ['a','b','c','d','e'] }) }, mediaEnv)).status === 400, 'more than 4 images 400');
// publish KV image: uploadBlob + embed asserted
let blobUploads = [], lastRecord = null;
const bskyFetch = (external) => async (url, init) => {
  const u = String(url);
  if (external && u.startsWith('https://images.example.com/')) return external(u, init);
  if (u.includes('createSession')) return Response.json({ accessJwt: 'jwt', did: 'did:plc:test' });
  if (u.includes('uploadBlob')) {
    blobUploads.push({ contentType: init.headers['content-type'], size: new Uint8Array(init.body).length });
    return Response.json({ blob: { $type: 'blob', ref: { $link: 'bafytest' }, mimeType: init.headers['content-type'], size: new Uint8Array(init.body).length } });
  }
  if (u.includes('createRecord')) { lastRecord = JSON.parse(init.body).record; return Response.json({ uri: 'at://did:plc:test/app.bsky.feed.post/img123' }); }
  throw new Error('unexpected fetch ' + u);
};
globalThis.fetch = bskyFetch(null);
const imgPost = await call('/api/posts', { method: 'POST', headers: H, body: JSON.stringify({ title: 'chart post', body: 'with image', channels: ['bluesky'], media_ids: [up1.body.id], scheduled_at: new Date(Date.now() - 60e3).toISOString(), source: 'ui' }) }, mediaEnv);
assert(imgPost.status === 201 && imgPost.body.media_ids.join() === up1.body.id
  && imgPost.body.media_urls[0] === up1.body.url, 'create post with media_ids + urls');
const imgDue = await call('/api/publish-due', { method: 'POST', headers: H }, mediaEnv);
const imgPub = imgDue.body.find(x => x.id === imgPost.body.id);
assert(imgPub && imgPub.status === 'published' && imgPub.external_id.endsWith('/img123'), 'kv image post published');
assert(blobUploads.length === 1 && blobUploads[0].contentType === 'image/png' && blobUploads[0].size === pngBytes.length, 'uploadBlob called with kv image bytes');
assert(lastRecord && lastRecord.embed && lastRecord.embed.$type === 'app.bsky.embed.images'
  && lastRecord.embed.images.length === 1 && lastRecord.embed.images[0].alt === 'A tiny test chart'
  && lastRecord.embed.images[0].image.ref.$link === 'bafytest', 'embed images with alt + blob: ' + JSON.stringify(lastRecord));
const imgReceipt = await call('/api/posts/' + imgPost.body.id + '/receipt', { headers: H }, mediaEnv);
assert(imgReceipt.body.post.media_ids.join() === up1.body.id && imgReceipt.body.post.media_urls[0] === up1.body.url, 'receipt includes media');
// publish external URL image WITHOUT KV: bytes fetched at publish time
blobUploads = []; lastRecord = null;
globalThis.fetch = bskyFetch(async (u) => {
  assert(u === 'https://images.example.com/chart.png', 'publish fetches external url');
  return new Response(pngBytes, { headers: { 'content-type': 'image/png', 'content-length': String(pngBytes.length) } });
});
const extEnv = { API_KEY: 'test-key', BLUESKY_HANDLE: 'ma.bsky.social', BLUESKY_APP_PASSWORD: 'app-pw' }; // no MEDIA_KV
const extPost = await call('/api/posts', { method: 'POST', headers: H, body: JSON.stringify({ title: 'external chart', body: 'with external image', channels: ['bluesky'], media_ids: [ext1.body.id], scheduled_at: new Date(Date.now() - 60e3).toISOString(), source: 'ui' }) }, extEnv);
assert(extPost.status === 201, 'create post with url media, no KV');
const extDue = await call('/api/publish-due', { method: 'POST', headers: H }, extEnv);
const extPub = extDue.body.find(x => x.id === extPost.body.id);
assert(extPub && extPub.status === 'published', 'external image post published without KV: ' + JSON.stringify(extPub));
assert(blobUploads.length === 1 && blobUploads[0].size === pngBytes.length
  && lastRecord.embed.images[0].alt === 'External chart', 'external bytes uploaded with alt');
// oversize KV image: structured failure, retry scheduled
globalThis.fetch = bskyFetch(null);
const bigPost = await call('/api/posts', { method: 'POST', headers: H, body: JSON.stringify({ title: 'big image', body: 'too big', channels: ['bluesky'], media_ids: [big.body.id], scheduled_at: new Date(Date.now() - 60e3).toISOString(), source: 'ui' }) }, mediaEnv);
const bigDue = await call('/api/publish-due', { method: 'POST', headers: H }, mediaEnv);
const bigOut = bigDue.body.find(x => x.id === bigPost.body.id);
assert(bigOut && bigOut.status === 'scheduled' && bigOut.attempts === 1
  && bigOut.error.includes('MEDIA_TOO_LARGE_FOR_BLUESKY'), 'oversize publish structured error: ' + JSON.stringify(bigOut));
const bigReceipt = await call('/api/posts/' + bigPost.body.id + '/receipt', { headers: H }, mediaEnv);
assert(bigReceipt.body.events.some(e => e.detail.includes('MEDIA_TOO_LARGE_FOR_BLUESKY')), 'receipt logs structured media error');
// external failures at publish: dead link -> MEDIA_FETCH_FAILED, huge -> MEDIA_TOO_LARGE_FOR_BLUESKY
globalThis.fetch = probeFetch;
const extGone = await call('/api/media/url', { method: 'POST', headers: H, body: JSON.stringify({ url: 'https://images.example.com/gone.png' }) }, extEnv);
const extHuge = await call('/api/media/url', { method: 'POST', headers: H, body: JSON.stringify({ url: 'https://images.example.com/huge.png' }) }, extEnv);
assert(extGone.status === 201 && extHuge.status === 201 && extHuge.body.bluesky_ready === false, 'register gone+huge url media');
const gonePost = await call('/api/posts', { method: 'POST', headers: H, body: JSON.stringify({ title: 'gone image', body: 'dead link', channels: ['bluesky'], media_ids: [extGone.body.id], scheduled_at: new Date(Date.now() - 60e3).toISOString(), source: 'ui' }) }, extEnv);
const hugePost = await call('/api/posts', { method: 'POST', headers: H, body: JSON.stringify({ title: 'huge external', body: 'too big external', channels: ['bluesky'], media_ids: [extHuge.body.id], scheduled_at: new Date(Date.now() - 60e3).toISOString(), source: 'ui' }) }, extEnv);
globalThis.fetch = bskyFetch(async (u) => new Response('not found', { status: 404, headers: { 'content-type': 'text/plain' } }));
const failDue = await call('/api/publish-due', { method: 'POST', headers: H }, extEnv);
const goneOut = failDue.body.find(x => x.id === gonePost.body.id);
const hugeOut = failDue.body.find(x => x.id === hugePost.body.id);
assert(goneOut && goneOut.status === 'scheduled' && goneOut.attempts === 1
  && goneOut.error.includes('MEDIA_FETCH_FAILED'), 'dead external link structured error: ' + JSON.stringify(goneOut));
assert(hugeOut && hugeOut.status === 'scheduled' && hugeOut.attempts === 1
  && hugeOut.error.includes('MEDIA_TOO_LARGE_FOR_BLUESKY'), 'huge external structured error: ' + JSON.stringify(hugeOut));
globalThis.fetch = realFetch;

// edit + delete scheduled posts (PATCH subset, approval re-check, published guards)
const editMe = await call('/api/posts', { method: 'POST', headers: H, body: JSON.stringify({ title: 'draft', body: 'first version', channels: ['bluesky'], media_ids: [up1.body.id], scheduled_at: '2027-01-05T09:00:00.000Z', source: 'agent' }) }, mediaEnv);
assert(editMe.body.status === 'pending_approval', 'edit target pending');
const edited = await call('/api/posts/' + editMe.body.id, { method: 'PATCH', headers: H, body: JSON.stringify({ title: 'final title', body: 'second version', channels: ['bluesky', 'threads'], media_ids: [ext1.body.id], scheduled_at: '2027-01-06T10:30:00.000Z', source: 'ui' }) }, mediaEnv);
assert(edited.status === 200 && edited.body.title === 'final title' && edited.body.body === 'second version'
  && edited.body.channels.join() === 'bluesky,threads' && edited.body.media_ids.join() === ext1.body.id
  && edited.body.media_urls[0] === ext1.body.url && edited.body.scheduled_at === '2027-01-06T10:30:00.000Z'
  && edited.body.status === 'pending_approval', 'patch edits all fields: ' + JSON.stringify(edited.body));
const editReceipt = await call('/api/posts/' + editMe.body.id + '/receipt', { headers: H }, mediaEnv);
const editedEvent = editReceipt.body.events.find(e => e.action === 'edited');
assert(editedEvent && editedEvent.detail.includes('"title"') && editedEvent.detail.includes('"media_ids"')
  && editedEvent.detail.includes('"scheduled_at"'), 'edited event logs changed fields: ' + JSON.stringify(editReceipt.body.events));
// edit validation
assert((await call('/api/posts/' + editMe.body.id, { method: 'PATCH', headers: H, body: JSON.stringify({ channels: [] }) }, mediaEnv)).status === 400, 'edit empty channels 400');
assert((await call('/api/posts/' + editMe.body.id, { method: 'PATCH', headers: H, body: JSON.stringify({ channels: ['evil'] }) }, mediaEnv)).status === 400, 'edit unknown-only channels 400');
assert((await call('/api/posts/' + editMe.body.id, { method: 'PATCH', headers: H, body: JSON.stringify({ media_ids: ['nope'] }) }, mediaEnv)).status === 400, 'edit unknown media 400');
assert((await call('/api/posts/' + editMe.body.id, { method: 'PATCH', headers: H, body: JSON.stringify({ media_ids: ['a', 'b', 'c', 'd', 'e'] }) }, mediaEnv)).status === 400, 'edit >4 media 400');
assert((await call('/api/posts/' + editMe.body.id, { method: 'PATCH', headers: H, body: JSON.stringify({ body: '   ' }) }, mediaEnv)).status === 400, 'edit empty body 400');
assert((await call('/api/posts/' + editMe.body.id, { method: 'PATCH', headers: H, body: JSON.stringify({}) }, mediaEnv)).status === 400, 'edit nothing 400');
assert((await call('/api/posts/nope', { method: 'PATCH', headers: H, body: JSON.stringify({ title: 'x' }) }, mediaEnv)).status === 404, 'edit unknown post 404');
// removing images via empty media_ids
const noImg = await call('/api/posts/' + editMe.body.id, { method: 'PATCH', headers: H, body: JSON.stringify({ media_ids: [], source: 'ui' }) }, mediaEnv);
assert(noImg.status === 200 && noImg.body.media_ids.length === 0 && noImg.body.media_urls.length === 0, 'edit removes images');
// content edit of a scheduled post re-runs approval: agent edit -> pending, ui edit -> stays scheduled, sensitive ui edit -> pending
const sched = await call('/api/posts', { method: 'POST', headers: H, body: JSON.stringify({ title: 'sched', body: 'approved copy', channels: ['bluesky'], scheduled_at: '2027-01-07T09:00:00.000Z', source: 'ui' }) });
assert(sched.body.status === 'scheduled', 'ui post scheduled for edit test');
const agentEdit = await call('/api/posts/' + sched.body.id, { method: 'PATCH', headers: H, body: JSON.stringify({ body: 'agent changed copy', source: 'agent' }) });
assert(agentEdit.body.status === 'pending_approval', 'agent content edit returns to approval: ' + JSON.stringify(agentEdit.body));
await call('/api/posts/' + sched.body.id + '/approve', { method: 'POST', headers: H });
const uiEdit = await call('/api/posts/' + sched.body.id, { method: 'PATCH', headers: H, body: JSON.stringify({ body: 'human tweaked copy', source: 'ui' }) });
assert(uiEdit.body.status === 'scheduled', 'ui content edit stays scheduled in review mode');
const sensEdit = await call('/api/posts/' + sched.body.id, { method: 'PATCH', headers: H, body: JSON.stringify({ body: 'now with https://example.com link', source: 'ui' }) });
assert(sensEdit.body.status === 'pending_approval', 'sensitive edit returns to approval');
// time-only PATCH still logs rescheduled (drag path)
const dragEdit = await call('/api/posts/' + sched.body.id, { method: 'PATCH', headers: H, body: JSON.stringify({ scheduled_at: '2027-01-08T09:00:00.000Z', source: 'ui' }) });
assert(dragEdit.status === 200 && dragEdit.body.scheduled_at === '2027-01-08T09:00:00.000Z', 'time-only patch reschedules');
const schedReceipt = await call('/api/posts/' + sched.body.id + '/receipt', { headers: H });
assert(schedReceipt.body.events.some(e => e.action === 'rescheduled') && schedReceipt.body.events.some(e => e.action === 'edited'), 'receipt has edited + rescheduled');
// published post: edit, reschedule and delete all 409, receipt kept
assert((await call('/api/posts/' + pub.body.id, { method: 'PATCH', headers: H, body: JSON.stringify({ title: 'rewrite history' }) })).status === 409, 'edit published 409');
assert((await call('/api/posts/' + pub.body.id, { method: 'PATCH', headers: H, body: JSON.stringify({ scheduled_at: '2027-01-09T09:00:00.000Z' }) })).status === 409, 'reschedule published 409');
assert((await call('/api/posts/' + pub.body.id, { method: 'DELETE', headers: H })).status === 409, 'delete published 409');
assert((await call('/api/posts/' + pub.body.id + '/receipt', { headers: H })).status === 200, 'published receipt kept after delete attempt');
// delete unpublished: ok, then gone, second delete 404, deletion logged
const delMe = await call('/api/posts', { method: 'POST', headers: H, body: JSON.stringify({ title: 'delete me', body: 'bye', source: 'ui' }) });
const deleted = await call('/api/posts/' + delMe.body.id, { method: 'DELETE', headers: H });
assert(deleted.status === 200 && deleted.body.ok === true, 'delete unpublished ok');
assert((await call('/api/posts/' + delMe.body.id, { headers: H })).status === 404, 'deleted post gone');
assert((await call('/api/posts/' + delMe.body.id, { method: 'DELETE', headers: H })).status === 404, 'delete unknown post 404');
const logsAfterDelete = await call('/api/logs', { headers: H });
assert(logsAfterDelete.body.some(l => l.action === 'deleted' && l.post_id === delMe.body.id), 'deleted event logged');

// multi-user accounts + API keys + isolation + per-user Bluesky
const authEnv = { API_KEY: 'test-key', ENCRYPTION_KEY: 'test-encryption-secret', MEDIA_KV: mockKV };
assert((await call('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'bad', password: 'longenough' }) }, authEnv)).status === 400, 'register bad email 400');
assert((await call('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'alice@example.com', password: 'short' }) }, authEnv)).status === 400, 'register short password 400');
const regA = await call('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'Alice@Example.com', password: 'alice-password' }) }, authEnv);
assert(regA.status === 201 && regA.body.token.startsWith('sess_') && regA.body.api_key.startsWith('lc_live_')
  && regA.body.api_key.length >= 40 && regA.body.key.prefix === regA.body.api_key.slice(0, 8)
  && regA.body.user.email === 'alice@example.com' && regA.body.user.id !== 'owner', 'register alice + key once: ' + JSON.stringify(regA.body.user));
assert((await call('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'alice@example.com', password: 'alice-password' }) }, authEnv)).status === 409, 'duplicate email 409');
const regB = await call('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'bob@example.com', password: 'bob-password-1' }) }, authEnv);
assert(regB.status === 201 && regB.body.api_key !== regA.body.api_key, 'register bob distinct key');
// regression: production legacy D1 users schema (display_name/period_reset_at
// NOT NULL, integer created_at) must accept registration, and only a UNIQUE
// email conflict maps to 409 (other constraint errors -> generic 500).
{
  const { DatabaseSync } = await import('node:sqlite');
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL, plan_tier TEXT NOT NULL DEFAULT 'solo',
    monthly_quota INTEGER NOT NULL DEFAULT 30, used_quota INTEGER NOT NULL DEFAULT 0,
    topup_remaining INTEGER NOT NULL DEFAULT 0, period_reset_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (unixepoch()), password_hash TEXT)`);
  const legacyDB = { prepare(sql) {
    const stmt = sqlite.prepare(sql);
    const wrap = (params) => ({
      bind: (...args) => wrap(args),
      run: async () => stmt.run(...params),
      first: async () => stmt.get(...params) || null,
      all: async () => ({ results: stmt.all(...params) }),
    });
    return wrap([]);
  } };
  const legacyEnv = { API_KEY: 'test-key', ENCRYPTION_KEY: 'test-encryption-secret', DB: legacyDB };
  const beforeSec = Math.floor(Date.now() / 1000);
  const regLegacy = await call('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'Carol@Example.com', password: 'carol-password' }) }, legacyEnv);
  assert(regLegacy.status === 201 && regLegacy.body.api_key.startsWith('lc_live_')
    && /^\d{4}-\d{2}-\d{2}T/.test(regLegacy.body.user.created_at),
    'register against legacy users schema: ' + regLegacy.status + ' ' + JSON.stringify(regLegacy.body));
  const row = sqlite.prepare('SELECT * FROM users WHERE email=?').get('carol@example.com');
  assert(row && row.display_name === 'carol' && row.plan_tier === 'free' && row.monthly_quota === 10
    && Number.isInteger(row.period_reset_at) && row.period_reset_at >= beforeSec
    && Number.isInteger(row.created_at) && row.created_at >= beforeSec,
    'legacy row values: ' + JSON.stringify(row));
  assert((await call('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'carol@example.com', password: 'carol-password' }) }, legacyEnv)).status === 409,
    'legacy duplicate email 409');
  // simulate D1 error messages at insert time (past the existence pre-check)
  sqlite.exec(`CREATE TRIGGER fail_unique BEFORE INSERT ON users WHEN NEW.email='dupe@example.com'
    BEGIN SELECT RAISE(ABORT, 'UNIQUE constraint failed: users.email'); END;
    CREATE TRIGGER fail_notnull BEFORE INSERT ON users WHEN NEW.email='boom@example.com'
    BEGIN SELECT RAISE(ABORT, 'NOT NULL constraint failed: users.display_name'); END;`);
  const regDupe = await call('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'dupe@example.com', password: 'dupe-password' }) }, legacyEnv);
  assert(regDupe.status === 409 && regDupe.body.error === 'email already registered', 'unique email insert conflict -> 409');
  const regBoom = await call('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'boom@example.com', password: 'boom-password' }) }, legacyEnv);
  assert(regBoom.status === 500 && regBoom.body.error === 'registration failed'
    && !JSON.stringify(regBoom.body).includes('NOT NULL'), 'other constraint error -> generic 500, no detail leak');
}
const HA = { 'content-type': 'application/json', 'x-api-key': regA.body.api_key };
const HB = { 'content-type': 'application/json', 'x-api-key': regB.body.api_key };
const SA = { 'content-type': 'application/json', authorization: 'Bearer ' + regA.body.token };
const SB = { 'content-type': 'application/json', authorization: 'Bearer ' + regB.body.token };
// login / me / wrong password
assert((await call('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'alice@example.com', password: 'wrong-password' }) }, authEnv)).status === 401, 'login wrong password 401');
const loginA = await call('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'alice@example.com', password: 'alice-password' }) }, authEnv);
assert(loginA.status === 200 && loginA.body.token.startsWith('sess_') && !loginA.body.api_key, 'login returns session only');
const meA = await call('/api/auth/me', { headers: SA }, authEnv);
assert(meA.status === 200 && meA.body.user.email === 'alice@example.com' && meA.body.auth_type === 'session', 'me via session');
// key management: session only, list never shows full key, create + revoke
assert((await call('/api/keys', { method: 'POST', headers: HA, body: JSON.stringify({ name: 'agent-minted' }) }, authEnv)).status === 403, 'api key cannot mint keys');
const keysA = await call('/api/keys', { headers: SA }, authEnv);
assert(keysA.status === 200 && keysA.body.length === 1 && keysA.body[0].prefix === regA.body.key.prefix
  && !JSON.stringify(keysA.body).includes(regA.body.api_key), 'key list prefix only');
const key2 = await call('/api/keys', { method: 'POST', headers: SA, body: JSON.stringify({ name: 'second agent' }) }, authEnv);
assert(key2.status === 201 && key2.body.api_key.startsWith('lc_live_') && key2.body.key.name === 'second agent', 'create second key shown once');
assert((await call('/api/posts', { headers: { 'x-api-key': key2.body.api_key } }, authEnv)).status === 200, 'second key authenticates');
assert((await call('/api/keys/' + key2.body.key.id, { method: 'DELETE', headers: SB }, authEnv)).status === 404, 'bob cannot revoke alice key');
assert((await call('/api/keys/' + key2.body.key.id, { method: 'DELETE', headers: SA }, authEnv)).status === 200, 'revoke second key');
assert((await call('/api/posts', { headers: { 'x-api-key': key2.body.api_key } }, authEnv)).status === 401, 'revoked key rejected');
// post isolation
const postA = await call('/api/posts', { method: 'POST', headers: HA, body: JSON.stringify({ title: 'alice post', body: 'alice only', channels: ['bluesky'], scheduled_at: '2027-02-01T09:00:00.000Z', source: 'agent' }) }, authEnv);
assert(postA.status === 201 && postA.body.status === 'pending_approval' && postA.body.user_id === regA.body.user.id, 'alice agent post pending');
const bobList = await call('/api/posts', { headers: HB }, authEnv);
assert(!bobList.body.some(x => x.id === postA.body.id), 'bob list excludes alice post');
assert((await call('/api/posts/' + postA.body.id, { headers: HB }, authEnv)).status === 404, 'bob get alice post 404');
assert((await call('/api/posts/' + postA.body.id, { method: 'PATCH', headers: HB, body: JSON.stringify({ title: 'hijack' }) }, authEnv)).status === 404, 'bob edit alice post 404');
assert((await call('/api/posts/' + postA.body.id, { method: 'DELETE', headers: HB }, authEnv)).status === 404, 'bob delete alice post 404');
assert((await call('/api/posts/' + postA.body.id + '/approve', { method: 'POST', headers: HB }, authEnv)).status === 404, 'bob approve alice post 404');
assert((await call('/api/posts/' + postA.body.id + '/receipt', { headers: HB }, authEnv)).status === 404, 'bob receipt alice post 404');
assert((await call('/api/posts/' + postA.body.id + '/approve', { method: 'POST', headers: SA }, authEnv)).status === 200, 'alice session approves own post');
// legacy owner still works and does not see alice data
const ownerList = await call('/api/posts', { headers: H }, authEnv);
assert(ownerList.status === 200 && ownerList.body.some(x => x.id === id) && !ownerList.body.some(x => x.id === postA.body.id), 'legacy owner key scoped to owner data');
// media isolation + namespaced KV key
const upA = await call('/api/media', { method: 'POST', headers: { ...HA, 'content-type': 'image/png', 'x-filename': 'alice.png' }, body: pngBytes }, authEnv);
assert(upA.status === 201 && kvstore.has('media/' + regA.body.user.id + '/' + upA.body.id), 'alice media kv namespaced');
assert(!(await call('/api/media', { headers: HB }, authEnv)).body.some(m => m.id === upA.body.id), 'bob media list excludes alice');
assert((await call('/api/media/' + upA.body.id, { method: 'DELETE', headers: HB }, authEnv)).status === 404, 'bob delete alice media 404');
assert((await call('/api/posts', { method: 'POST', headers: HB, body: JSON.stringify({ body: 'steal image', media_ids: [upA.body.id] }) }, authEnv)).status === 400, 'bob cannot attach alice media');
// settings isolation
await call('/api/settings', { method: 'PUT', headers: SA, body: JSON.stringify({ approval_mode: 'manual' }) }, authEnv);
assert((await call('/api/settings', { headers: SA }, authEnv)).body.approval_mode === 'manual', 'alice settings manual');
assert((await call('/api/settings', { headers: SB }, authEnv)).body.approval_mode === 'review', 'bob settings unaffected');
await call('/api/settings', { method: 'PUT', headers: SA, body: JSON.stringify({ approval_mode: 'review' }) }, authEnv);
// per-user Bluesky connect (mock verify) + publish uses alice creds
let bskyLogins = [];
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.includes('createSession')) {
    const creds = JSON.parse(init.body); bskyLogins.push(creds);
    if (creds.identifier === 'alice.bsky.social' && creds.password === 'alice-app-pw') return Response.json({ accessJwt: 'jwt-alice', did: 'did:plc:alice' });
    return Response.json({ error: 'Invalid identifier or password' }, { status: 401 });
  }
  if (u.includes('createRecord')) return Response.json({ uri: 'at://did:plc:alice/app.bsky.feed.post/alice123' });
  throw new Error('unexpected fetch ' + u);
};
assert((await call('/api/channels/bluesky', { method: 'POST', headers: HA, body: JSON.stringify({ handle: 'alice.bsky.social', app_password: 'alice-app-pw' }) }, authEnv)).status === 403, 'api key cannot connect channel');
assert((await call('/api/channels/bluesky', { method: 'POST', headers: SA, body: JSON.stringify({ handle: 'alice.bsky.social', app_password: 'wrong' }) }, authEnv)).status === 400, 'bluesky connect verifies credentials');
const connA = await call('/api/channels/bluesky', { method: 'POST', headers: SA, body: JSON.stringify({ handle: 'alice.bsky.social', app_password: 'alice-app-pw' }) }, authEnv);
assert(connA.status === 201 && connA.body.connected === true && !JSON.stringify(connA.body).includes('alice-app-pw'), 'bluesky connected, secret not returned');
const channelsA = await call('/api/channels', { headers: SA }, authEnv);
assert(channelsA.body.some(c => c.platform === 'bluesky' && c.handle === 'alice.bsky.social')
  && !JSON.stringify(channelsA.body).includes('alice-app-pw'), 'channel list no secret');
assert((await call('/api/channels', { headers: SB }, authEnv)).body.length === 0, 'bob has no channels');
assert((await call('/api/settings', { headers: SB }, authEnv)).body.platforms.find(x => x.id === 'bluesky').connected === false, 'bob bluesky not connected');
assert((await call('/api/settings', { headers: SA }, authEnv)).body.platforms.find(x => x.id === 'bluesky').connected === true, 'alice bluesky connected in settings');
const dueA = await call('/api/posts', { method: 'POST', headers: SA, body: JSON.stringify({ title: 'alice due', body: 'alice publishes', channels: ['bluesky'], scheduled_at: new Date(Date.now() - 60e3).toISOString(), source: 'ui' }) }, authEnv);
bskyLogins = [];
const pubA = await call('/api/publish-due', { method: 'POST', headers: HA }, authEnv);
assert(pubA.body.some(x => x.id === dueA.body.id && x.status === 'published' && x.external_id.endsWith('/alice123')), 'alice post published via own connection');
assert(bskyLogins.length === 1 && bskyLogins[0].identifier === 'alice.bsky.social' && bskyLogins[0].password === 'alice-app-pw', 'publish used alice credentials');
assert((await call('/api/channels/bluesky', { method: 'DELETE', headers: SB }, authEnv)).status === 404, 'bob cannot disconnect alice channel');
assert((await call('/api/channels/bluesky', { method: 'DELETE', headers: SA }, authEnv)).status === 200, 'alice disconnects bluesky');
globalThis.fetch = realFetch;
// logout revokes session
assert((await call('/api/auth/logout', { method: 'POST', headers: { authorization: 'Bearer ' + loginA.body.token } }, authEnv)).status === 200, 'logout ok');
assert((await call('/api/auth/me', { headers: { authorization: 'Bearer ' + loginA.body.token } }, authEnv)).status === 401, 'logged-out session rejected');


// Threads Beta: not-configured degrade, OAuth state, container publish,
// 500-char validation, insights, token refresh + needs_reconnect
const thStartNoCfg = await call('/auth/threads/start?format=json', { headers: SA }, authEnv);
assert(thStartNoCfg.status === 503 && thStartNoCfg.body.error.includes('THREADS_NOT_CONFIGURED'), 'threads start not configured 503: ' + JSON.stringify(thStartNoCfg.body));
const thSettingsNoCfg = await call('/api/settings', { headers: SA }, authEnv);
const thPlatNoCfg = thSettingsNoCfg.body.platforms.find(x => x.id === 'threads');
assert(thPlatNoCfg.connected === false && thPlatNoCfg.configured === false && thPlatNoCfg.note.includes('setup pending'), 'threads platform setup pending: ' + JSON.stringify(thPlatNoCfg));
const thEnv = { ...authEnv, THREADS_APP_ID: 'app123', THREADS_APP_SECRET: 'app-secret', THREADS_POLL_MS: '0' };
assert((await call('/auth/threads/start?format=json', { headers: HA }, thEnv)).status === 403, 'api key cannot start threads oauth');
assert((await call('/auth/threads/start?format=json', {}, thEnv)).status === 401, 'threads start requires auth');
const thStart = await call('/auth/threads/start?format=json', { headers: SA }, thEnv);
assert(thStart.status === 200 && thStart.body.authorize_url.startsWith('https://www.threads.com/oauth/authorize?'), 'threads authorize url');
const thAuthUrl = new URL(thStart.body.authorize_url);
assert(thAuthUrl.searchParams.get('client_id') === 'app123'
  && thAuthUrl.searchParams.get('redirect_uri') === 'https://loopcast.qq596337481.workers.dev/auth/threads/callback'
  && thAuthUrl.searchParams.get('scope') === 'threads_basic,threads_content_publish,threads_manage_insights,threads_read_replies,threads_manage_replies'
  && thAuthUrl.searchParams.get('response_type') === 'code'
  && thAuthUrl.searchParams.get('state').includes('.'), 'threads authorize params: ' + thStart.body.authorize_url);
const thStartRedirect = await worker.fetch(new Request('http://localhost/auth/threads/start', { headers: SA }), thEnv, {});
assert(thStartRedirect.status === 302 && thStartRedirect.headers.get('location').startsWith('https://www.threads.com/oauth/authorize?'), 'threads start 302 redirect');
// tampered state rejected at callback (redirects to console with reason, no connect)
const badState = thAuthUrl.searchParams.get('state').slice(0, -2) + 'xx';
const thBadCb = await worker.fetch(new Request('http://localhost/auth/threads/callback?code=abc&state=' + encodeURIComponent(badState)), thEnv, {});
assert(thBadCb.status === 302 && thBadCb.headers.get('location').includes('threads=error')
  && thBadCb.headers.get('location').includes('THREADS_OAUTH_STATE_INVALID'), 'tampered state rejected');
// mock Meta graph: code exchange, long-lived exchange, profile, container,
// status poll, publish, permalink, insights, refresh (switchable)
let thLongExpires = 60 * 86400, thRefreshOk = true, thCalls = [], thContainerParams = null;
globalThis.fetch = async (url, init) => {
  const u = String(url); thCalls.push(u);
  if (u === 'https://graph.threads.com/oauth/access_token') {
    const form = new URLSearchParams(init.body);
    assert(form.get('grant_type') === 'authorization_code' && form.get('client_id') === 'app123'
      && form.get('redirect_uri') === 'https://loopcast.qq596337481.workers.dev/auth/threads/callback', 'code exchange form');
    return Response.json({ access_token: 'short-token', user_id: 4242 });
  }
  if (u.startsWith('https://graph.threads.com/access_token?')) {
    assert(u.includes('grant_type=th_exchange_token'), 'long-lived exchange');
    return Response.json({ access_token: 'long-token', token_type: 'bearer', expires_in: thLongExpires });
  }
  if (u.startsWith('https://graph.threads.com/refresh_access_token?')) {
    assert(u.includes('grant_type=th_refresh_token'), 'refresh grant');
    return thRefreshOk
      ? Response.json({ access_token: 'refreshed-token', token_type: 'bearer', expires_in: 60 * 86400 })
      : Response.json({ error: { message: 'token expired' } }, { status: 400 });
  }
  if (u.startsWith('https://graph.threads.com/v1.0/me?')) return Response.json({ id: '4242', username: 'alice.threads' });
  if (/\/v1\.0\/4242\/threads\?/.test(u)) { thContainerParams = new URL(u).searchParams; return Response.json({ id: 'container1' }); }
  if (u.startsWith('https://graph.threads.com/v1.0/container1?')) return Response.json({ status: 'FINISHED' });
  if (/\/v1\.0\/4242\/threads_publish\?/.test(u)) {
    assert(new URL(u).searchParams.get('creation_id') === 'container1', 'publish creation_id');
    return Response.json({ id: 'th_post_1' });
  }
  if (u.startsWith('https://graph.threads.com/v1.0/th_post_1?')) return Response.json({ permalink: 'https://www.threads.net/@alice.threads/post/xyz' });
  if (u.startsWith('https://graph.threads.com/v1.0/th_post_1/insights?')) {
    return Response.json({ data: [
      { name: 'likes', values: [{ value: 11 }] }, { name: 'replies', values: [{ value: 2 }] },
      { name: 'reposts', values: [{ value: 3 }] }, { name: 'quotes', values: [{ value: 1 }] },
      { name: 'views', values: [{ value: 500 }] }] });
  }
  throw new Error('unexpected threads fetch ' + u);
};
const thCb = await worker.fetch(new Request('http://localhost/auth/threads/callback?code=authcode&state='
  + encodeURIComponent(thAuthUrl.searchParams.get('state'))), thEnv, {});
assert(thCb.status === 302 && thCb.headers.get('location').includes('threads=connected')
  && thCb.headers.get('location').includes('alice.threads'), 'threads callback connected: ' + thCb.headers.get('location'));
const thChannels = await call('/api/channels', { headers: SA }, thEnv);
const thConn = thChannels.body.find(c => c.platform === 'threads');
assert(thConn && thConn.handle === 'alice.threads' && thConn.connected === true && thConn.needs_reconnect === false
  && new Date(thConn.expires_at).getTime() > Date.now() + 59 * 86400e3
  && !JSON.stringify(thChannels.body).includes('long-token'), 'threads channel listed, expiry ~60d, token hidden');
const thPlat = (await call('/api/settings', { headers: SA }, thEnv)).body.platforms.find(x => x.id === 'threads');
assert(thPlat.connected === true && thPlat.configured === true && thPlat.note.includes('Beta') && thPlat.note.includes('@alice.threads'), 'threads platform beta connected');
// 500-char validation at create + edit; exactly 500 passes
const thLong = await call('/api/posts', { method: 'POST', headers: HA, body: JSON.stringify({ body: 'x'.repeat(501), channels: ['threads'], source: 'agent' }) }, thEnv);
assert(thLong.status === 400 && thLong.body.error.includes('THREADS_TEXT_TOO_LONG'), 'threads 501 chars rejected');
const thExact = await call('/api/posts', { method: 'POST', headers: SA, body: JSON.stringify({ title: 'exact', body: 'y'.repeat(500), channels: ['threads'], scheduled_at: '2027-03-01T09:00:00.000Z', source: 'ui' }) }, thEnv);
assert(thExact.status === 201, 'threads 500 chars accepted');
assert((await call('/api/posts/' + thExact.body.id, { method: 'PATCH', headers: SA, body: JSON.stringify({ body: 'z'.repeat(501), source: 'ui' }) }, thEnv)).status === 400, 'threads edit over limit 400');
await call('/api/posts/' + thExact.body.id, { method: 'DELETE', headers: SA }, thEnv);
// publish image post to Threads: KV media -> public /api/media URL
const thPost = await call('/api/posts', { method: 'POST', headers: SA, body: JSON.stringify({ title: 'threads img', body: 'hello threads', channels: ['threads'], media_ids: [upA.body.id], scheduled_at: new Date(Date.now() - 60e3).toISOString(), source: 'ui' }) }, thEnv);
assert(thPost.status === 201 && thPost.body.status === 'scheduled', 'threads post scheduled');
thCalls = [];
const thDue = await call('/api/publish-due', { method: 'POST', headers: HA }, thEnv);
const thPub = thDue.body.find(x => x.id === thPost.body.id);
assert(thPub && thPub.status === 'published' && thPub.external_id === 'th_post_1'
  && thPub.external_ids.threads === 'th_post_1'
  && thPub.external_ids.threads_url === 'https://www.threads.net/@alice.threads/post/xyz',
  'threads published with receipt ids: ' + JSON.stringify(thPub));
assert(thContainerParams.get('media_type') === 'IMAGE' && thContainerParams.get('text') === 'hello threads'
  && thContainerParams.get('image_url') === 'https://loopcast.qq596337481.workers.dev/api/media/' + upA.body.id,
  'threads container image_url public: ' + thContainerParams.get('image_url'));
const thReceipt = await call('/api/posts/' + thPost.body.id + '/receipt', { headers: HA }, thEnv);
assert(thReceipt.body.events.some(e => e.action === 'published' && e.detail.includes('th_post_1')), 'threads receipt event');
// insights via collect + daily report external_url
const thCollected = await call('/api/metrics/collect', { method: 'POST', headers: HA }, thEnv);
const thMetric = thCollected.body.results.find(r => r.post_id === thPost.body.id);
assert(thMetric && thMetric.ok && thMetric.platform === 'threads' && thMetric.likes === 11 && thMetric.engagement === 17,
  'threads insights collected: ' + JSON.stringify(thCollected.body.results));
const thReport = await call('/api/report/daily', { headers: HA }, thEnv);
const thRp = thReport.body.published_last_24h.find(x => x.id === thPost.body.id);
assert(thRp && thRp.external_url === 'https://www.threads.net/@alice.threads/post/xyz' && thRp.metrics.likes === 11, 'report threads url+metrics');
// token refresh sweep: bob connects with 1h expiry, cron refresh extends it
thLongExpires = 3600;
const bobStart = await call('/auth/threads/start?format=json', { headers: SB }, thEnv);
const bobState = new URL(bobStart.body.authorize_url).searchParams.get('state');
const bobCb = await worker.fetch(new Request('http://localhost/auth/threads/callback?code=authcode&state=' + encodeURIComponent(bobState)), thEnv, {});
assert(bobCb.status === 302 && bobCb.headers.get('location').includes('threads=connected'), 'bob threads connected short expiry');
const bobBefore = (await call('/api/channels', { headers: SB }, thEnv)).body.find(c => c.platform === 'threads');
assert(new Date(bobBefore.expires_at).getTime() < Date.now() + 2 * 3600e3, 'bob token expires soon');
const sweep = await call('/api/cron/run?mode=threads-refresh', { method: 'POST', headers: H }, thEnv);
assert(sweep.status === 200 && sweep.body.threads_refresh.refreshed >= 1, 'refresh sweep: ' + JSON.stringify(sweep.body));
const bobAfter = (await call('/api/channels', { headers: SB }, thEnv)).body.find(c => c.platform === 'threads');
assert(new Date(bobAfter.expires_at).getTime() > Date.now() + 59 * 86400e3 && bobAfter.connected === true, 'bob token refreshed to ~60d');
// refresh failure -> needs_reconnect (dave)
const regD = await call('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'dave@example.com', password: 'dave-password' }) }, thEnv);
const SD = { 'content-type': 'application/json', authorization: 'Bearer ' + regD.body.token };
const daveStart = await call('/auth/threads/start?format=json', { headers: SD }, thEnv);
const daveState = new URL(daveStart.body.authorize_url).searchParams.get('state');
await worker.fetch(new Request('http://localhost/auth/threads/callback?code=authcode&state=' + encodeURIComponent(daveState)), thEnv, {});
thRefreshOk = false;
const sweep2 = await call('/api/cron/run?mode=threads-refresh', { method: 'POST', headers: H }, thEnv);
assert(sweep2.body.threads_refresh.needs_reconnect >= 1, 'refresh failure counted: ' + JSON.stringify(sweep2.body));
const daveConn = (await call('/api/channels', { headers: SD }, thEnv)).body.find(c => c.platform === 'threads');
assert(daveConn.needs_reconnect === true && daveConn.connected === false, 'dave needs_reconnect flagged');
const davePlat = (await call('/api/settings', { headers: SD }, thEnv)).body.platforms.find(x => x.id === 'threads');
assert(davePlat.needs_reconnect === true && davePlat.note.includes('reconnect'), 'dave platform reconnect note');
thRefreshOk = true; thLongExpires = 60 * 86400;
globalThis.fetch = realFetch;
// disconnect threads (session only, isolation)
assert((await call('/api/channels/threads', { method: 'DELETE', headers: HA }, thEnv)).status === 403, 'api key cannot disconnect threads');
assert((await call('/api/channels/threads', { method: 'DELETE', headers: SB }, thEnv)).status === 200, 'bob disconnects own threads');
assert(!(await call('/api/channels', { headers: SB }, thEnv)).body.some(c => c.platform === 'threads'), 'bob threads gone');



// Comment inbox + replies: Bluesky sync/dedupe, review-mode draft -> approve
// sends with reply root/parent refs, auto-mode direct + sensitive draft,
// Threads permission degrade then success, cross-user isolation, ignore.
let thRepliesPermitted = false, replyRecords = [], thReplyContainer = null;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.includes('app.bsky.feed.getPostThread')) {
    assert(decodeURIComponent(u).includes('at://did:plc:alice/app.bsky.feed.post/alice123'), 'getPostThread uri');
    const mk = (rkey, handle, did, text, parent) => ({ post: {
      uri: 'at://' + did + '/app.bsky.feed.post/' + rkey, cid: 'cid-' + rkey,
      author: { did, handle, displayName: handle.split('.')[0] },
      record: { text, createdAt: '2027-01-02T10:00:00.000Z',
        reply: { root: { uri: 'at://did:plc:alice/app.bsky.feed.post/alice123', cid: 'cid-root' },
                 parent: { uri: parent, cid: 'cid-parent' } } }
    }, replies: [] });
    const c1 = mk('c1', 'fan.bsky.social', 'did:plc:fan', 'Approval step is what I trust. Do receipts change your drafts?', 'at://did:plc:alice/app.bsky.feed.post/alice123');
    c1.replies = [mk('c2', 'nested.bsky.social', 'did:plc:nested', 'Nested question here', 'at://did:plc:fan/app.bsky.feed.post/c1')];
    const own = mk('own1', 'alice.bsky.social', 'did:plc:alice', 'my own reply, skip me', 'at://did:plc:alice/app.bsky.feed.post/alice123');
    const c3 = mk('c3', 'spam.bsky.social', 'did:plc:spam', 'ignore me please', 'at://did:plc:alice/app.bsky.feed.post/alice123');
    return Response.json({ thread: { post: {
      uri: 'at://did:plc:alice/app.bsky.feed.post/alice123', cid: 'cid-root',
      author: { did: 'did:plc:alice', handle: 'alice.bsky.social' },
      record: { text: 'alice publishes', createdAt: '2027-01-02T09:00:00.000Z' }
    }, replies: [c1, own, c3] } });
  }
  if (u.includes('createSession')) {
    const creds = JSON.parse(init.body);
    if (creds.identifier === 'alice.bsky.social' && creds.password === 'alice-app-pw') return Response.json({ accessJwt: 'jwt-alice', did: 'did:plc:alice' });
    return Response.json({ error: 'Invalid identifier or password' }, { status: 401 });
  }
  if (u.includes('createRecord')) {
    replyRecords.push(JSON.parse(init.body));
    return Response.json({ uri: 'at://did:plc:alice/app.bsky.feed.post/reply' + replyRecords.length });
  }
  if (/\/v1\.0\/th_post_1\/replies\?/.test(u)) {
    if (!thRepliesPermitted) return Response.json({ error: { message: '(#10) Application does not have permission for this action', code: 10 } }, { status: 400 });
    return Response.json({ data: [
      { id: 'th_c1', text: 'Threads fan comment', username: 'threads.fan', timestamp: '2027-01-02T11:00:00.000Z', is_reply: true },
      { id: 'th_own', text: 'own reply', username: 'alice.threads', timestamp: '2027-01-02T11:01:00.000Z', is_reply: true, is_reply_owned_by_me: true }
    ] });
  }
  if (/\/v1\.0\/4242\/threads\?/.test(u)) { thReplyContainer = new URL(u).searchParams; return Response.json({ id: 'container1' }); }
  if (u.startsWith('https://graph.threads.com/v1.0/container1?')) return Response.json({ status: 'FINISHED' });
  if (/\/v1\.0\/4242\/threads_publish\?/.test(u)) return Response.json({ id: 'th_reply_1' });
  throw new Error('unexpected comments fetch ' + u);
};
// alice reconnects Bluesky (disconnected above) so replies can send
assert((await call('/api/channels/bluesky', { method: 'POST', headers: SA, body: JSON.stringify({ handle: 'alice.bsky.social', app_password: 'alice-app-pw' }) }, thEnv)).status === 201, 'alice reconnects bluesky for replies');
const sync1 = await call('/api/comments/sync', { method: 'POST', headers: HA }, thEnv);
const syncBsky = sync1.body.results.find(r => r.platform === 'bluesky');
assert(syncBsky && syncBsky.ok && syncBsky.found === 3 && syncBsky.created === 3, 'bluesky comments synced (own reply skipped): ' + JSON.stringify(sync1.body));
const syncTh = sync1.body.results.find(r => r.platform === 'threads');
assert(syncTh && syncTh.ok === false && syncTh.permission_required === true && syncTh.error.includes('THREADS_REPLIES_PERMISSION_REQUIRED'), 'threads replies permission degrade: ' + JSON.stringify(syncTh));
const commentsA = await call('/api/comments', { headers: HA }, thEnv);
assert(commentsA.body.length === 3 && commentsA.body.every(c => c.status === 'new' && c.platform === 'bluesky'), 'alice inbox 3 new: ' + JSON.stringify(commentsA.body));
assert((await call('/api/comments', { headers: SB }, thEnv)).body.length === 0, 'bob inbox empty (isolation)');
const fanComment = commentsA.body.find(c => c.author_handle === 'fan.bsky.social');
const nestedComment = commentsA.body.find(c => c.author_handle === 'nested.bsky.social');
const spamComment = commentsA.body.find(c => c.author_handle === 'spam.bsky.social');
assert(fanComment && nestedComment && spamComment, 'comment authors parsed');
assert((await call('/api/comments/' + fanComment.id + '/reply', { method: 'POST', headers: HB, body: JSON.stringify({ body: 'bob hijack' }) }, thEnv)).status === 404, 'bob cannot reply to alice comment');
// re-sync dedupes by external_id
const sync2 = await call('/api/comments/sync', { method: 'POST', headers: HA }, thEnv);
assert(sync2.body.created === 0 && (await call('/api/comments', { headers: HA }, thEnv)).body.length === 3, 'comment sync dedupe');
// review mode: agent reply via MCP lands as draft, nothing sent
replyRecords = [];
const mcpDraft = await call('/mcp', { method: 'POST', headers: HA, body: JSON.stringify({ jsonrpc: '2.0', id: 11, method: 'tools/call', params: { name: 'reply_comment', arguments: { id: fanComment.id, body: 'Exactly — approval is the safety gate.' } } }) }, thEnv);
assert(mcpDraft.body.result.content[0].text.includes('"drafted"'), 'review mode reply drafted: ' + JSON.stringify(mcpDraft.body));
assert(replyRecords.length === 0, 'drafted reply not sent');
// human approves with edited text -> sends with root/parent refs
const approvedReply = await call('/api/comments/' + fanComment.id + '/approve', { method: 'POST', headers: SA, body: JSON.stringify({ body: 'Exactly — approval is the safety gate. Receipts make me pause before approving.' }) }, thEnv);
assert(approvedReply.body.status === 'replied' && approvedReply.body.reply_external_id.endsWith('/reply1'), 'approved reply sent: ' + JSON.stringify(approvedReply.body));
assert(replyRecords.length === 1
  && replyRecords[0].record.reply.root.uri === 'at://did:plc:alice/app.bsky.feed.post/alice123'
  && replyRecords[0].record.reply.root.cid === 'cid-root'
  && replyRecords[0].record.reply.parent.uri === 'at://did:plc:fan/app.bsky.feed.post/c1'
  && replyRecords[0].record.reply.parent.cid === 'cid-c1', 'bluesky reply root/parent refs: ' + JSON.stringify(replyRecords[0]));
assert((await call('/api/comments/' + fanComment.id + '/reply', { method: 'POST', headers: HA, body: JSON.stringify({ body: 'again' }) }, thEnv)).status === 409, 'double reply 409');
// auto mode: sensitive reply still drafts; approve sends it
await call('/api/settings', { method: 'PUT', headers: SA, body: JSON.stringify({ approval_mode: 'auto' }) }, thEnv);
const sensitiveReply = await call('/api/comments/' + nestedComment.id + '/reply', { method: 'POST', headers: HA, body: JSON.stringify({ body: 'Details at https://example.com' }) }, thEnv);
assert(sensitiveReply.body.status === 'drafted' && replyRecords.length === 1, 'auto mode sensitive reply drafted');
const nestedApproved = await call('/api/comments/' + nestedComment.id + '/approve', { method: 'POST', headers: SA, body: JSON.stringify({}) }, thEnv);
assert(nestedApproved.body.status === 'replied' && replyRecords.length === 2
  && replyRecords[1].record.reply.parent.uri === 'at://did:plc:nested/app.bsky.feed.post/c2', 'nested reply parent ref');
// ignore flow
assert((await call('/api/comments/' + spamComment.id + '/ignore', { method: 'POST', headers: SA }, thEnv)).body.status === 'ignored', 'comment ignored');
assert((await call('/api/comments/' + spamComment.id + '/reply', { method: 'POST', headers: HA, body: JSON.stringify({ body: 'late' }) }, thEnv)).status === 409, 'ignored comment reply 409');
assert((await call('/api/comments?status=replied', { headers: HA }, thEnv)).body.length === 2, 'status filter replied');
// Threads: permission granted -> sync + draft (back to review) + approve sends reply_to_id container
await call('/api/settings', { method: 'PUT', headers: SA, body: JSON.stringify({ approval_mode: 'review' }) }, thEnv);
thRepliesPermitted = true;
const sync3 = await call('/api/comments/sync', { method: 'POST', headers: HA }, thEnv);
const syncTh3 = sync3.body.results.find(r => r.platform === 'threads');
assert(syncTh3 && syncTh3.ok && syncTh3.found === 1 && syncTh3.created === 1, 'threads comments synced (own skipped): ' + JSON.stringify(syncTh3));
const thComment = (await call('/api/comments?platform=threads', { headers: HA }, thEnv)).body[0];
assert(thComment && thComment.author_handle === 'threads.fan' && thComment.external_id === 'th_c1', 'threads comment parsed');
const thDraft = await call('/mcp', { method: 'POST', headers: HA, body: JSON.stringify({ jsonrpc: '2.0', id: 12, method: 'tools/call', params: { name: 'reply_comment', arguments: { id: thComment.id, body: 'Thanks for the comment!' } } }) }, thEnv);
assert(thDraft.body.result.content[0].text.includes('"drafted"'), 'threads reply drafted in review mode');
const thApproved = await call('/api/comments/' + thComment.id + '/approve', { method: 'POST', headers: SA, body: JSON.stringify({}) }, thEnv);
assert(thApproved.body.status === 'replied' && thApproved.body.reply_external_id === 'th_reply_1', 'threads reply sent: ' + JSON.stringify(thApproved.body));
assert(thReplyContainer && thReplyContainer.get('reply_to_id') === 'th_c1' && thReplyContainer.get('media_type') === 'TEXT'
  && thReplyContainer.get('text') === 'Thanks for the comment!', 'threads reply container reply_to_id');
// MCP list_comments
const mcpComments = await call('/mcp', { method: 'POST', headers: HA, body: JSON.stringify({ jsonrpc: '2.0', id: 13, method: 'tools/call', params: { name: 'list_comments', arguments: { status: 'replied' } } }) }, thEnv);
assert(mcpComments.body.result.content[0].text.includes('fan.bsky.social') && mcpComments.body.result.content[0].text.includes('threads.fan'), 'mcp list_comments');
globalThis.fetch = realFetch;


// MCP tools/list (13), update_post, delete_post, get_post_status, get_receipt, get_daily_report, notification 202
const tools = await call('/mcp', { method: 'POST', headers: H, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) });
assert(tools.body.result.tools.length === 13, 'mcp 13 tools, got ' + tools.body.result.tools.length);
assert(tools.body.result.tools.some(t => t.name === 'get_daily_report') && tools.body.result.tools.some(t => t.name === 'collect_metrics'), 'mcp report tools listed');
assert(tools.body.result.tools.some(t => t.name === 'update_post') && tools.body.result.tools.some(t => t.name === 'delete_post'), 'mcp update/delete tools listed');
assert(tools.body.result.tools.some(t => t.name === 'list_comments') && tools.body.result.tools.some(t => t.name === 'reply_comment'), 'mcp comment tools listed');
assert(tools.body.result.tools.find(t => t.name === 'update_post').inputSchema.properties.media_ids, 'mcp update_post media_ids schema');
const mcpEdit = await call('/mcp', { method: 'POST', headers: H, body: JSON.stringify({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'update_post', arguments: { id: editMe.body.id, title: 'mcp edited', scheduled_at: '2027-01-10T09:00:00.000Z' } } }) }, mediaEnv);
assert(mcpEdit.body.result.content[0].text.includes('"mcp edited"') && mcpEdit.body.result.content[0].text.includes('2027-01-10'), 'mcp update_post: ' + JSON.stringify(mcpEdit.body));
const mcpEditPub = await call('/mcp', { method: 'POST', headers: H, body: JSON.stringify({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'update_post', arguments: { id: pub.body.id, title: 'nope' } } }) });
assert(mcpEditPub.status === 409, 'mcp update published 409, got ' + mcpEditPub.status);
const mcpDel = await call('/mcp', { method: 'POST', headers: H, body: JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'delete_post', arguments: { id: editMe.body.id } } }) }, mediaEnv);
assert(mcpDel.body.result.content[0].text.includes('"ok": true'), 'mcp delete_post: ' + JSON.stringify(mcpDel.body));
assert((await call('/api/posts/' + editMe.body.id, { headers: H })).status === 404, 'mcp deleted post gone');
const mcpDelPub = await call('/mcp', { method: 'POST', headers: H, body: JSON.stringify({ jsonrpc: '2.0', id: 8, method: 'tools/call', params: { name: 'delete_post', arguments: { id: pub.body.id } } }) });
assert(mcpDelPub.status === 409, 'mcp delete published 409, got ' + mcpDelPub.status);
assert(tools.body.result.tools.find(t => t.name === 'create_post').inputSchema.properties.media_ids, 'mcp create_post media_ids schema');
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

// Landing: / is marketing homepage, /app is console
const landingRes = await worker.fetch(new Request('http://localhost/'), env, {});
assert(landingRes.status === 200, 'landing 200');
const landing = await landingRes.text();
for (const marker of ['Your AI Agent posts. You approve.', 'Tell Your <span>AI Agent</span> What to <em>Create</em>',
  'id="modeToggle"', 'I need agentic scheduling', 'I need classic scheduling', 'role="switch"',
  'id="demoPanel"', 'id="demoCaption"', 'via your AI Agent', 'via drag-and-drop calendar',
  'id="agentDemo"', 'id="demoTyped"', 'demo-card', 'id="demoApproveBtn"', 'Approve all',
  'id="classicDemo"', 'drag-card', 'setMode', 'requestAnimationFrame', 'prefers-reduced-motion',
  'href="/app"', 'Open console',
  'id="features"', 'id="how"', 'id="platforms"', 'id="pricing"', 'id="faq"', 'id="connect"',
  'Bluesky <span class="badge">Live</span>', 'Threads <span class="badge soon">Beta</span>', 'Coming soon', 'Permissions &amp; approval',
  'Drag-and-drop calendar', 'Publish receipts', 'Daily report feedback loop',
  'Connect your agent', 'mcpServers', 'YOUR_API_KEY', 'Early-access pricing', 'Registration is open for early access', 'How do I get an API key?',
  '$0', '$9', '$19', 'no checkout', 'prefers-reduced-motion', '#2563EB', '#EA580C']) {
  assert(landing.includes(marker), 'landing marker missing: ' + marker);
}
assert(!landing.includes('id="keyInput"'), 'landing is not the console');

// UI: in-page login (no prompt), calendar shell, stats, tabs, settings, create form
const html = await (await worker.fetch(new Request('http://localhost/app'), env, {})).text();
assert(!html.includes('prompt('), 'ui has no prompt() key flow');
for (const marker of ['id="keyInput"', 'id="connectBtn"', 'id="disconnectBtn"', "sessionStorage.getItem('loopcast_key')",
  'id="authTabs"', 'data-auth="login"', 'data-auth="register"', 'data-auth="apikey"', 'id="emailInput"', 'id="passwordInput"', 'id="authSubmitBtn"',
  'id="newKeyPanel"', 'id="newKeyValue"', 'id="copyNewKeyBtn"', 'shown', 'id="keyList"', 'id="createKeyBtn"', 'id="mcpConfig"', 'loadKeys', 'createKey',
  'id="bskyHandle"', 'id="bskyAppPassword"', 'id="bskyConnectBtn"', 'id="bskyDisconnectBtn"', 'connectBluesky', 'loopcast_session',
  'id="threadsConnectBtn"', 'id="threadsDisconnectBtn"', 'connectThreads', 'disconnectThreads', 'Threads (Beta, 500 chars)', '/auth/threads/start?format=json',
  'id="week"', 'No posts this day', 'id="statPending"', 'id="statScheduled"', 'id="statPublished"', 'id="statFailed"',
  'data-tab="calendar"', 'data-tab="approval"', 'data-tab="comments"', 'data-tab="create"', 'data-tab="report"', 'data-tab="logs"', 'data-tab="settings"', 'data-tab="connect"',
  'Daily report', 'id="collectBtn"', 'Collect metrics now', 'id="reportBody"', 'id="reportSummary"', 'loadReport', 'collectMetricsNow',
  'Approval queue', 'id="approvalList"', 'Create post', 'id="postTitle"', 'id="postBody"', 'value="bluesky"', 'value="threads"', 'value="x"',
  'id="postWhen"', 'Settings', 'id="approvalMode"', 'id="dailyCap"', 'id="saveSettingsBtn"', 'id="platformList"',
  'Connect your agent', 'id="mcpEndpoint"', 'data-copy', 'esc(p.title)', 'approvePost', 'rejectPost', 'addEventListener',
  'id="postImages"', 'accept="image/jpeg,image/png,image/webp,image/gif"', 'id="postAlt"', 'id="selectedPreview"',
  'id="mediaLibrary"', 'Media library', 'uploadMediaFiles', 'thumbsEl', 'preview-imgs', 'existingMedia', 'media_ids',
  'id="postImageUrl"', 'id="addImageUrlBtn"', 'Add URL', 'addImageUrl', 'addedUrlMedia', 'id="urlPreview"',
  "/api/media/url", "m.source==='url'?'URL':'KV'",
  'id="editModal"', 'id="editTitle"', 'id="editBody"', 'id="editWhen"', 'id="editMedia"',
  'name="editChannel"', 'id="editSaveBtn"', 'id="editCancelBtn"', 'openEdit', 'saveEdit',
  'deletePostUi', 'editDeleteRow', "confirm('Delete", "method:'DELETE'", "method:'PATCH'",
  'update_post', 'delete_post', 'editable(p)', 'id="commentsList"', 'id="syncCommentsBtn"', 'Sync comments now', 'Comment inbox', 'loadComments', 'renderComments', 'sendCommentReply', 'ignoreCommentUi', 'syncCommentsNow', 'threads_read_replies', 'list_comments', 'reply_comment']) {
  assert(html.includes(marker), 'ui marker missing: ' + marker);
}
assert(!html.includes("onclick=\"approvePost(\\'"), 'ui approve onclick quoting bug fixed');

console.log('smoke ok: multi-user register/login/keys/isolation/bluesky-connect, threads-beta oauth/container/500-char/insights/refresh,  landing homepage + /app console routing, fail-closed auth, approval flow, sensitive rule, daily cap, settings override, receipt, metrics+report, layered media url+kv image publish, edit/delete + approval re-check + published guards, comment inbox+replies (bluesky/threads, draft-approve, permission degrade), MCP x13, legacy guard, console UI');
