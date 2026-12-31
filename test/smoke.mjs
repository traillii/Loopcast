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
assert(kvstore.get('media/' + up1.body.id).metadata.content_type === 'image/png', 'kv metadata content_type stored');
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
assert(!kvstore.has('media/' + up2.body.id), 'kv key removed on delete');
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

// MCP tools/list (11), update_post, delete_post, get_post_status, get_receipt, get_daily_report, notification 202
const tools = await call('/mcp', { method: 'POST', headers: H, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) });
assert(tools.body.result.tools.length === 11, 'mcp 11 tools, got ' + tools.body.result.tools.length);
assert(tools.body.result.tools.some(t => t.name === 'get_daily_report') && tools.body.result.tools.some(t => t.name === 'collect_metrics'), 'mcp report tools listed');
assert(tools.body.result.tools.some(t => t.name === 'update_post') && tools.body.result.tools.some(t => t.name === 'delete_post'), 'mcp update/delete tools listed');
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
  'Bluesky <span class="badge">Live</span>', 'Coming soon', 'Permissions &amp; approval',
  'Drag-and-drop calendar', 'Publish receipts', 'Daily report feedback loop',
  'Connect your agent', 'mcpServers', 'YOUR_API_KEY', 'Early-access pricing',
  '$0', '$9', '$19', 'no checkout', 'prefers-reduced-motion', '#2563EB', '#EA580C']) {
  assert(landing.includes(marker), 'landing marker missing: ' + marker);
}
assert(!landing.includes('id="keyInput"'), 'landing is not the console');

// UI: in-page login (no prompt), calendar shell, stats, tabs, settings, create form
const html = await (await worker.fetch(new Request('http://localhost/app'), env, {})).text();
assert(!html.includes('prompt('), 'ui has no prompt() key flow');
for (const marker of ['id="keyInput"', 'id="connectBtn"', 'id="disconnectBtn"', "sessionStorage.getItem('loopcast_key')",
  'id="week"', 'No posts this day', 'id="statPending"', 'id="statScheduled"', 'id="statPublished"', 'id="statFailed"',
  'data-tab="calendar"', 'data-tab="approval"', 'data-tab="create"', 'data-tab="report"', 'data-tab="logs"', 'data-tab="settings"', 'data-tab="connect"',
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
  'update_post', 'delete_post', 'editable(p)']) {
  assert(html.includes(marker), 'ui marker missing: ' + marker);
}
assert(!html.includes("onclick=\"approvePost(\\'"), 'ui approve onclick quoting bug fixed');

console.log('smoke ok: landing homepage + /app console routing, fail-closed auth, approval flow, sensitive rule, daily cap, settings override, receipt, metrics+report, layered media url+kv image publish, edit/delete + approval re-check + published guards, MCP x11, legacy guard, console UI');
