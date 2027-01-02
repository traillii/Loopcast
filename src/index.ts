// Loopcast: personal AI Agent publishing hub (control layer) + legacy creator pipeline.
// Moat stage 1-2: approval policy + publish receipts/audit. Stage 4: metrics
// feedback loop + daily report. Stage 3 reliability:
// claim-before-publish, retry cap. Stage 5: human supervision calendar UI.
// Storage: D1 binding DB when present, in-memory fallback for local demo/smoke tests.
// @ts-nocheck -- pragmatic typing; wrangler/esbuild bundles, tsc not in deploy path.
import { runScheduleCron, runYoutubeLoopbackCron } from './cron';
import { HTML } from './ui';
import { LANDING_HTML } from './landing';

export interface Env {
  DB?: D1Database;
  MEDIA_KV?: KVNamespace;
  API_KEY?: string;
  ALLOW_OPEN_DEMO?: string;
  APPROVAL_MODE?: string; // auto | review (default) | manual
  DAILY_POST_CAP?: string;
  BLUESKY_HANDLE?: string;
  BLUESKY_APP_PASSWORD?: string;
  SESSION_SECRET?: string;
  ENCRYPTION_KEY?: string;
  THREADS_APP_ID?: string;
  THREADS_APP_SECRET?: string;
  THREADS_REDIRECT_URI?: string; // default: production callback (must match Meta app exactly)
  PUBLIC_BASE_URL?: string; // public origin for media URLs handed to Threads
  THREADS_POLL_MS?: string; // container status poll interval (tests)
  YOUTUBE_API_KEY?: string;
  YT_DAILY_QUOTA_LIMIT?: string;
  YT_UPLOAD_COST?: string;
}

const memory = { posts: [], logs: [], settings: {}, metrics: [], media: [], users: [], apiKeys: [], sessions: [], channels: [], comments: [] };
const OWNER_ID = 'owner';
const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-headers': 'content-type,authorization,x-api-key', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS' }
});

// ---- Multi-user accounts, API keys, sessions, channel connections ----
// Legacy env API_KEY resolves to the synthetic owner user so pre-multi-user
// data (backfilled user_id='owner') and Ma's console/agent keep working.
function b64url(bytes) {
  let bin = ''; for (const b of new Uint8Array(bytes)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64url(str) {
  const pad = '='.repeat((4 - str.length % 4) % 4);
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + pad);
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}
const randomToken = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));
async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function timingSafeEqual(a, b) {
  a = String(a || ''); b = String(b || '');
  if (a.length !== b.length) return false;
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, key, 256);
  return 'pbkdf2$100000$' + b64url(salt) + '$' + b64url(bits);
}
async function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = parseInt(parts[1], 10);
  if (!Number.isFinite(iterations) || iterations < 1 || iterations > 1000000) return false;
  try {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: unb64url(parts[2]), iterations, hash: 'SHA-256' }, key, 256);
    return timingSafeEqual(b64url(bits), parts[3]);
  } catch (e) { return false; }
}
function encryptionSecret(env) { return env.ENCRYPTION_KEY || env.SESSION_SECRET || env.API_KEY || ''; }
async function aesKey(env) {
  const secret = encryptionSecret(env);
  if (!secret) throw Object.assign(new Error('ENCRYPTION_NOT_CONFIGURED: set ENCRYPTION_KEY secret before connecting channel credentials'), { status: 503 });
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('loopcast-channel-v1:' + secret));
  return crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function encryptSecret(env, plaintext) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(env), new TextEncoder().encode(plaintext));
  return 'v1.' + b64url(iv) + '.' + b64url(cipher);
}
async function decryptSecret(env, stored) {
  const parts = String(stored || '').split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') throw new Error('stored channel credential is unreadable');
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64url(parts[1]) }, await aesKey(env), unb64url(parts[2]));
  return new TextDecoder().decode(plain);
}

let schemaReady = false;
async function ensureSchema(env) {
  if (!env.DB || schemaReady) return;
  const stmts = [
    `CREATE TABLE IF NOT EXISTS posts (id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL,
      channels TEXT NOT NULL DEFAULT '[]', media_ids TEXT NOT NULL DEFAULT '[]', scheduled_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending_approval', source TEXT NOT NULL DEFAULT 'api', external_id TEXT,
      error TEXT, attempts INTEGER NOT NULL DEFAULT 0, reject_reason TEXT, approved_at TEXT, published_at TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL, user_id TEXT NOT NULL DEFAULT 'owner')`,
    `CREATE TABLE IF NOT EXISTS agent_logs (id TEXT PRIMARY KEY, post_id TEXT, action TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, user_id TEXT NOT NULL DEFAULT 'owner')`,
    `CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, filename TEXT NOT NULL, content_type TEXT NOT NULL,
      size INTEGER NOT NULL, alt TEXT, created_at TEXT NOT NULL, source TEXT NOT NULL DEFAULT 'kv', external_url TEXT,
      user_id TEXT NOT NULL DEFAULT 'owner')`,
    `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS post_metrics (id TEXT PRIMARY KEY, post_id TEXT NOT NULL, platform TEXT NOT NULL,
      likes INTEGER NOT NULL DEFAULT 0, reposts INTEGER NOT NULL DEFAULT 0, replies INTEGER NOT NULL DEFAULT 0,
      quotes INTEGER NOT NULL DEFAULT 0, fetched_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT, display_name TEXT,
      plan_tier TEXT NOT NULL DEFAULT 'free', monthly_quota INTEGER NOT NULL DEFAULT 10,
      used_quota INTEGER NOT NULL DEFAULT 0, topup_remaining INTEGER NOT NULL DEFAULT 0,
      period_reset_at INTEGER, created_at TEXT, updated_at INTEGER, password_hash TEXT)`,
    `CREATE TABLE IF NOT EXISTS api_keys (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, key_hash TEXT NOT NULL UNIQUE,
      prefix TEXT NOT NULL, name TEXT, created_at TEXT NOT NULL, last_used_at TEXT, revoked_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL, expires_at TEXT NOT NULL, revoked_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS comments (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, post_id TEXT NOT NULL,
      platform TEXT NOT NULL, external_id TEXT NOT NULL, external_cid TEXT,
      parent_external_id TEXT, root_external_id TEXT, root_cid TEXT,
      author_handle TEXT, author_name TEXT, body TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new',
      reply_body TEXT, reply_external_id TEXT, replied_at TEXT, updated_at TEXT NOT NULL,
      UNIQUE(user_id, platform, external_id))`,
    `CREATE TABLE IF NOT EXISTS channel_connections (user_id TEXT NOT NULL, platform TEXT NOT NULL,
      handle TEXT NOT NULL, secret_encrypted TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT,
      external_user_id TEXT, expires_at TEXT, status TEXT NOT NULL DEFAULT 'connected',
      PRIMARY KEY (user_id, platform))`,
  ];
  for (const sql of stmts) await env.DB.prepare(sql).run();
  // Columns on pre-existing tables (guarded; duplicate-column = already applied).
  for (const sql of [
    "ALTER TABLE posts ADD COLUMN media_ids TEXT NOT NULL DEFAULT '[]'",
    "ALTER TABLE posts ADD COLUMN user_id TEXT NOT NULL DEFAULT 'owner'",
    "ALTER TABLE media ADD COLUMN source TEXT NOT NULL DEFAULT 'kv'",
    'ALTER TABLE media ADD COLUMN external_url TEXT',
    "ALTER TABLE media ADD COLUMN user_id TEXT NOT NULL DEFAULT 'owner'",
    "ALTER TABLE agent_logs ADD COLUMN user_id TEXT NOT NULL DEFAULT 'owner'",
    'ALTER TABLE users ADD COLUMN password_hash TEXT',
    'ALTER TABLE channel_connections ADD COLUMN external_user_id TEXT',
    'ALTER TABLE channel_connections ADD COLUMN expires_at TEXT',
    "ALTER TABLE channel_connections ADD COLUMN status TEXT NOT NULL DEFAULT 'connected'",
    "ALTER TABLE posts ADD COLUMN external_ids TEXT NOT NULL DEFAULT '{}'",
  ]) { try { await env.DB.prepare(sql).run(); } catch (e) { /* already there */ } }
  try { await env.DB.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_unique ON users(email) WHERE email IS NOT NULL').run(); } catch (e) { /* legacy duplicate emails: register still checks */ }
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_posts_user_due ON posts(user_id, status, scheduled_at)').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_media_user ON media(user_id, created_at)').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_agent_logs_user ON agent_logs(user_id, created_at)').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_api_keys_user ON api_keys(user_id, created_at)').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_post_metrics_post ON post_metrics(post_id, fetched_at)').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_comments_user_status ON comments(user_id, status, created_at)').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id, platform)').run();
  for (const table of ['posts', 'media', 'agent_logs']) {
    await env.DB.prepare(`UPDATE ${table} SET user_id='owner' WHERE user_id IS NULL OR user_id=''`).run();
  }
  await env.DB.prepare(`INSERT OR IGNORE INTO users (id, email, display_name, plan_tier, monthly_quota, created_at)
    VALUES ('owner', NULL, 'Owner', 'free', 10, ?)`).bind(now()).run();
  schemaReady = true;
}
function publicUser(u) {
  if (!u) return null;
  // users.created_at is unix seconds (integer) in the legacy D1 schema and
  // may come back as a numeric string from the fresh TEXT column; the
  // in-memory store keeps ISO strings. Normalize to ISO for display.
  let created = u.created_at ?? null;
  if (typeof created === 'number' || (typeof created === 'string' && /^\d+$/.test(created))) {
    created = new Date(Number(created) * 1000).toISOString();
  }
  return { id: u.id, email: u.email || null, created_at: created };
}
async function getUserById(env, id) {
  if (id === OWNER_ID && !env.DB) return { id: OWNER_ID, email: null, created_at: null };
  if (!env.DB) return memory.users.find(u => u.id === id) || null;
  await ensureSchema(env);
  return env.DB.prepare('SELECT id,email,created_at,password_hash FROM users WHERE id=?').bind(id).first();
}
async function getUserByEmail(env, email) {
  if (!env.DB) return memory.users.find(u => u.email === email) || null;
  await ensureSchema(env);
  return env.DB.prepare('SELECT id,email,created_at,password_hash FROM users WHERE email=?').bind(email).first();
}
async function createSession(env, userId) {
  const token = 'sess_' + randomToken(32);
  const row = { id: uid(), user_id: userId, token_hash: await sha256Hex(token), created_at: now(),
    expires_at: new Date(Date.now() + 30 * 86400e3).toISOString(), revoked_at: null };
  if (!env.DB) memory.sessions.unshift(row);
  else { await ensureSchema(env); await env.DB.prepare('INSERT INTO sessions(id,user_id,token_hash,created_at,expires_at,revoked_at) VALUES(?,?,?,?,?,?)')
    .bind(row.id, row.user_id, row.token_hash, row.created_at, row.expires_at, null).run(); }
  return token;
}
async function createApiKey(env, userId, name) {
  const key = 'lc_live_' + randomToken(32);
  const row = { id: uid(), user_id: userId, key_hash: await sha256Hex(key), prefix: key.slice(0, 8),
    name: String(name || 'Default').slice(0, 80), created_at: now(), last_used_at: null, revoked_at: null };
  if (!env.DB) memory.apiKeys.unshift(row);
  else { await ensureSchema(env); await env.DB.prepare('INSERT INTO api_keys(id,user_id,key_hash,prefix,name,created_at,last_used_at,revoked_at) VALUES(?,?,?,?,?,?,?,?)')
    .bind(row.id, row.user_id, row.key_hash, row.prefix, row.name, row.created_at, null, null).run(); }
  return { key, record: keyRecord(row) };
}
function keyRecord(r) {
  return { id: r.id, prefix: r.prefix, name: r.name || null, created_at: r.created_at,
    last_used_at: r.last_used_at || null, revoked_at: r.revoked_at || null };
}
async function listApiKeys(env, userId) {
  let rows;
  if (!env.DB) rows = memory.apiKeys.filter(k => k.user_id === userId);
  else { await ensureSchema(env); rows = (await env.DB.prepare('SELECT * FROM api_keys WHERE user_id=? ORDER BY created_at DESC').bind(userId).all()).results; }
  return rows.map(keyRecord);
}
async function revokeApiKey(env, userId, id) {
  if (!env.DB) {
    const row = memory.apiKeys.find(k => k.id === id && k.user_id === userId);
    if (!row) return null;
    if (!row.revoked_at) row.revoked_at = now();
    return keyRecord(row);
  }
  await ensureSchema(env);
  const row = await env.DB.prepare('SELECT * FROM api_keys WHERE id=? AND user_id=?').bind(id, userId).first();
  if (!row) return null;
  if (!row.revoked_at) {
    row.revoked_at = now();
    await env.DB.prepare('UPDATE api_keys SET revoked_at=? WHERE id=? AND user_id=?').bind(row.revoked_at, id, userId).run();
  }
  return keyRecord(row);
}
async function registerUser(env, input) {
  const email = String((input && input.email) || '').trim().toLowerCase();
  const password = String((input && input.password) || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw Object.assign(new Error('valid email is required'), { status: 400 });
  }
  if (password.length < 8) throw Object.assign(new Error('password must be at least 8 characters'), { status: 400 });
  if (await getUserByEmail(env, email)) throw Object.assign(new Error('email already registered'), { status: 409 });
  const nowSec = Math.floor(Date.now() / 1000);
  const user = { id: uid(), email, password_hash: await hashPassword(password), created_at: nowSec };
  if (!env.DB) memory.users.unshift(user);
  else {
    await ensureSchema(env);
    try {
      // Satisfy both schemas: legacy D1 users has display_name NOT NULL,
      // period_reset_at INTEGER NOT NULL (no default) and created_at
      // INTEGER unix seconds; the fresh schema accepts the same values.
      await env.DB.prepare(`INSERT INTO users(id,email,display_name,plan_tier,monthly_quota,used_quota,topup_remaining,period_reset_at,created_at,password_hash)
        VALUES(?,?,?,'free',10,0,0,?,?,?)`)
        .bind(user.id, email, email.split('@')[0], nowSec, nowSec, user.password_hash).run();
    } catch (e) {
      const msg = String((e && e.message) || e);
      if (/unique constraint failed:.*(users\.email|idx_users_email_unique)/i.test(msg)) {
        throw Object.assign(new Error('email already registered'), { status: 409 });
      }
      console.error('register insert failed:', msg);
      throw Object.assign(new Error('registration failed'), { status: 500 });
    }
  }
  const apiKey = await createApiKey(env, user.id, 'Default');
  const token = await createSession(env, user.id);
  return { token, api_key: apiKey.key, key: apiKey.record, user: publicUser(user) };
}
async function loginUser(env, input) {
  const email = String((input && input.email) || '').trim().toLowerCase();
  const password = String((input && input.password) || '');
  const user = email ? await getUserByEmail(env, email) : null;
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    throw Object.assign(new Error('invalid email or password'), { status: 401 });
  }
  return { token: await createSession(env, user.id), user: publicUser(user) };
}
async function resolveUser(req, env) {
  const apiKey = req.headers.get('x-api-key') || '';
  const bearer = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  // Legacy owner key (header or Bearer, as before).
  for (const candidate of [apiKey, bearer]) {
    if (candidate && env.API_KEY && timingSafeEqual(candidate, env.API_KEY)) {
      if (env.DB) await ensureSchema(env);
      return { id: OWNER_ID, email: null, auth_type: 'legacy' };
    }
  }
  if (!apiKey && !bearer && env.ALLOW_OPEN_DEMO === '1') return { id: OWNER_ID, email: null, auth_type: 'demo' };
  // Session token (Bearer sess_...).
  if (bearer.startsWith('sess_')) {
    const hash = await sha256Hex(bearer);
    let session = null;
    if (!env.DB) session = memory.sessions.find(x => x.token_hash === hash && !x.revoked_at && x.expires_at > now()) || null;
    else { await ensureSchema(env); session = await env.DB.prepare('SELECT * FROM sessions WHERE token_hash=? AND revoked_at IS NULL AND expires_at>?').bind(hash, now()).first(); }
    if (session) {
      const user = await getUserById(env, session.user_id);
      if (user) return { id: user.id, email: user.email || null, auth_type: 'session', session_id: session.id };
    }
    return null;
  }
  // Per-user API key (x-api-key or Bearer lc_live_...).
  const candidate = apiKey || bearer;
  if (candidate) {
    const hash = await sha256Hex(candidate);
    let row = null;
    if (!env.DB) row = memory.apiKeys.find(k => k.key_hash === hash && !k.revoked_at) || null;
    else { await ensureSchema(env); row = await env.DB.prepare('SELECT * FROM api_keys WHERE key_hash=? AND revoked_at IS NULL').bind(hash).first(); }
    if (row) {
      row.last_used_at = now();
      if (env.DB) { try { await env.DB.prepare('UPDATE api_keys SET last_used_at=? WHERE id=?').bind(row.last_used_at, row.id).run(); } catch (e) {} }
      const user = await getUserById(env, row.user_id);
      if (user) return { id: user.id, email: user.email || null, auth_type: 'api_key', key_id: row.id };
    }
  }
  return null;
}
async function logoutSession(env, user) {
  if (!user || user.auth_type !== 'session') return { ok: true };
  if (!env.DB) { const s = memory.sessions.find(x => x.id === user.session_id); if (s) s.revoked_at = now(); }
  else { await ensureSchema(env); await env.DB.prepare('UPDATE sessions SET revoked_at=? WHERE id=? AND user_id=?').bind(now(), user.session_id, user.id).run(); }
  return { ok: true };
}
function requireSession(user) {
  if (!user || user.auth_type !== 'session') {
    throw Object.assign(new Error('session login required for this action (API keys cannot manage keys or channel credentials)'), { status: 403 });
  }
}
// Channel connections (per-user Bluesky app password, AES-GCM encrypted).
async function getChannelConnection(env, userId, platform = 'bluesky') {
  if (!env.DB) return memory.channels.find(c => c.user_id === userId && c.platform === platform) || null;
  await ensureSchema(env);
  return env.DB.prepare('SELECT * FROM channel_connections WHERE user_id=? AND platform=?').bind(userId, platform).first();
}
async function blueskyCredentials(env, userId) {
  const conn = await getChannelConnection(env, userId, 'bluesky');
  if (conn) return { handle: conn.handle, app_password: await decryptSecret(env, conn.secret_encrypted), source: 'connection' };
  if (userId === OWNER_ID && env.BLUESKY_HANDLE && env.BLUESKY_APP_PASSWORD) {
    return { handle: env.BLUESKY_HANDLE, app_password: env.BLUESKY_APP_PASSWORD, source: 'env' };
  }
  return null;
}
async function connectBluesky(env, userId, input) {
  const handle = String((input && input.handle) || '').trim().replace(/^@/, '');
  const appPassword = String((input && (input.app_password || input.appPassword)) || '');
  if (!handle || !appPassword) throw Object.assign(new Error('handle and app_password are required'), { status: 400 });
  const login = await fetch('https://bsky.social/xrpc/com.atproto.server.createSession', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ identifier: handle, password: appPassword })
  });
  if (!login.ok) throw Object.assign(new Error('Bluesky login failed (' + login.status + '): check handle and app password'), { status: 400 });
  const row = { user_id: userId, platform: 'bluesky', handle, secret_encrypted: await encryptSecret(env, appPassword),
    created_at: now(), updated_at: now(), external_user_id: null, expires_at: null, status: 'connected' };
  if (!env.DB) {
    const i = memory.channels.findIndex(c => c.user_id === userId && c.platform === 'bluesky');
    if (i >= 0) { row.created_at = memory.channels[i].created_at; memory.channels[i] = row; } else memory.channels.unshift(row);
  } else {
    await ensureSchema(env);
    await env.DB.prepare(`INSERT INTO channel_connections(user_id,platform,handle,secret_encrypted,created_at,updated_at)
      VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,platform) DO UPDATE SET handle=excluded.handle,
      secret_encrypted=excluded.secret_encrypted, updated_at=excluded.updated_at`)
      .bind(row.user_id, row.platform, row.handle, row.secret_encrypted, row.created_at, row.updated_at).run();
  }
  await log(env, 'channel_connected', { platform: 'bluesky', handle }, null, userId);
  return { platform: 'bluesky', handle, connected: true, created_at: row.created_at };
}
async function listChannels(env, userId) {
  let rows;
  if (!env.DB) rows = memory.channels.filter(c => c.user_id === userId);
  else { await ensureSchema(env); rows = (await env.DB.prepare('SELECT user_id,platform,handle,created_at,updated_at,external_user_id,expires_at,status FROM channel_connections WHERE user_id=? ORDER BY platform').bind(userId).all()).results; }
  const out = rows.map(r => ({ platform: r.platform, handle: r.handle, username: r.handle,
    connected: (r.status || 'connected') === 'connected', status: r.status || 'connected',
    needs_reconnect: r.status === 'needs_reconnect', expires_at: r.expires_at || null,
    source: 'connection', created_at: r.created_at }));
  if (userId === OWNER_ID && env.BLUESKY_HANDLE && env.BLUESKY_APP_PASSWORD && !out.some(c => c.platform === 'bluesky')) {
    out.push({ platform: 'bluesky', handle: env.BLUESKY_HANDLE, connected: true, source: 'env', created_at: null });
  }
  return out;
}
async function disconnectChannel(env, userId, platform) {
  if (!env.DB) {
    const before = memory.channels.length;
    memory.channels = memory.channels.filter(c => !(c.user_id === userId && c.platform === platform));
    if (memory.channels.length === before) return null;
  } else {
    await ensureSchema(env);
    const res = await env.DB.prepare('DELETE FROM channel_connections WHERE user_id=? AND platform=?').bind(userId, platform).run();
    if (!res.meta || res.meta.changes !== 1) return null;
  }
  await log(env, 'channel_disconnected', { platform }, null, userId);
  return { ok: true, platform };
}



// ---- Threads (Meta) channel: OAuth + container publish ----
// Mirrors the Bluesky per-user connection model: each user connects their own
// Threads account, the long-lived access token (~60 days) is AES-GCM encrypted
// in channel_connections (platform='threads', handle=username,
// external_user_id=Threads user id, expires_at tracked, status flips to
// 'needs_reconnect' when refresh fails). Until THREADS_APP_ID/SECRET are set
// (Meta app not created yet) everything degrades with THREADS_NOT_CONFIGURED.
const THREADS_GRAPH = 'https://graph.threads.com';
const THREADS_DEFAULT_REDIRECT = 'https://loopcast.qq596337481.workers.dev/auth/threads/callback';
// Reply inbox needs two extra permissions: threads_read_replies (GET
// /{media-id}/replies) and threads_manage_replies (POST reply container
// with reply_to_id). They must also be added in the Meta app dashboard;
// existing tokens without them degrade with THREADS_REPLIES_PERMISSION_REQUIRED
// until the user reconnects.
const THREADS_SCOPES = 'threads_basic,threads_content_publish,threads_manage_insights,threads_read_replies,threads_manage_replies';
const THREADS_TEXT_LIMIT = 500;
const threadsConfigured = (env) => Boolean(env.THREADS_APP_ID && env.THREADS_APP_SECRET);
const threadsRedirectUri = (env) => env.THREADS_REDIRECT_URI || THREADS_DEFAULT_REDIRECT;
function threadsNotConfigured() {
  return Object.assign(new Error('THREADS_NOT_CONFIGURED: Threads app is not set up yet (set THREADS_APP_ID and THREADS_APP_SECRET secrets after creating the Meta app)'), { status: 503 });
}
function validateThreadsText(body, channels) {
  if ((channels || []).includes('threads') && Array.from(String(body || '')).length > THREADS_TEXT_LIMIT) {
    throw Object.assign(new Error('THREADS_TEXT_TOO_LONG: Threads posts are limited to ' + THREADS_TEXT_LIMIT
      + ' characters (this body is ' + Array.from(String(body)).length + '); shorten it or remove the threads channel'), { status: 400 });
  }
}
// Signed OAuth state: base64url(payload).base64url(HMAC-SHA256). Payload binds
// the flow to the logged-in user + session and expires in 10 minutes, so the
// callback needs no cookie/session header (Meta redirects the browser).
async function hmacB64(env, text) {
  const secret = encryptionSecret(env);
  if (!secret) throw Object.assign(new Error('ENCRYPTION_NOT_CONFIGURED: set ENCRYPTION_KEY secret before connecting Threads'), { status: 503 });
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('loopcast-oauth-state-v1:' + secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text)));
}
async function makeThreadsState(env, user) {
  const payload = b64url(new TextEncoder().encode(JSON.stringify({
    uid: user.id, sid: user.session_id || null, exp: Date.now() + 10 * 60e3, nonce: randomToken(16)
  })));
  return payload + '.' + await hmacB64(env, payload);
}
async function verifyThreadsState(env, state) {
  const parts = String(state || '').split('.');
  if (parts.length !== 2) return null;
  if (!timingSafeEqual(await hmacB64(env, parts[0]).catch(() => ''), parts[1])) return null;
  let payload;
  try { payload = JSON.parse(new TextDecoder().decode(unb64url(parts[0]))); } catch (e) { return null; }
  if (!payload.uid || !payload.exp || payload.exp < Date.now()) return null;
  // The session that started the flow must still be alive.
  if (payload.sid) {
    let session = null;
    if (!env.DB) session = memory.sessions.find(x => x.id === payload.sid && x.user_id === payload.uid && !x.revoked_at && x.expires_at > now()) || null;
    else { await ensureSchema(env); session = await env.DB.prepare('SELECT id FROM sessions WHERE id=? AND user_id=? AND revoked_at IS NULL AND expires_at>?').bind(payload.sid, payload.uid, now()).first(); }
    if (!session) return null;
  }
  return payload;
}
async function threadsAuthorizeUrl(env, user) {
  if (!threadsConfigured(env)) throw threadsNotConfigured();
  const qs = new URLSearchParams({
    client_id: env.THREADS_APP_ID, redirect_uri: threadsRedirectUri(env),
    scope: THREADS_SCOPES, response_type: 'code', state: await makeThreadsState(env, user)
  });
  return 'https://www.threads.com/oauth/authorize?' + qs.toString();
}
async function saveChannelConnection(env, row) {
  row.updated_at = now();
  if (!env.DB) {
    const i = memory.channels.findIndex(c => c.user_id === row.user_id && c.platform === row.platform);
    if (i >= 0) { row.created_at = memory.channels[i].created_at; memory.channels[i] = row; } else memory.channels.unshift(row);
  } else {
    await ensureSchema(env);
    await env.DB.prepare(`INSERT INTO channel_connections(user_id,platform,handle,secret_encrypted,created_at,updated_at,external_user_id,expires_at,status)
      VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,platform) DO UPDATE SET handle=excluded.handle,
      secret_encrypted=excluded.secret_encrypted, updated_at=excluded.updated_at,
      external_user_id=excluded.external_user_id, expires_at=excluded.expires_at, status=excluded.status`)
      .bind(row.user_id, row.platform, row.handle, row.secret_encrypted, row.created_at, row.updated_at,
        row.external_user_id || null, row.expires_at || null, row.status || 'connected').run();
  }
  return row;
}
async function threadsGraphError(res, what) {
  let detail = '';
  try { const d = await res.json(); detail = (d && d.error && (d.error.message || d.error.code)) || ''; } catch (e) {}
  return new Error('THREADS_API_ERROR: ' + what + ' failed (' + res.status + (detail ? ': ' + detail : '') + ')');
}
// Callback: code -> short-lived token -> long-lived token (60d) -> profile.
async function connectThreads(env, code, state) {
  if (!threadsConfigured(env)) throw threadsNotConfigured();
  const payload = await verifyThreadsState(env, state);
  if (!payload) throw Object.assign(new Error('THREADS_OAUTH_STATE_INVALID: state missing, expired or session ended; start again from Settings'), { status: 400 });
  if (!code) throw Object.assign(new Error('THREADS_OAUTH_NO_CODE: Meta did not return an authorization code'), { status: 400 });
  const tokenRes = await fetch(THREADS_GRAPH + '/oauth/access_token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.THREADS_APP_ID, client_secret: env.THREADS_APP_SECRET,
      grant_type: 'authorization_code', redirect_uri: threadsRedirectUri(env), code
    }).toString()
  });
  if (!tokenRes.ok) throw await threadsGraphError(tokenRes, 'code exchange');
  const short = await tokenRes.json();
  if (!short.access_token) throw new Error('THREADS_API_ERROR: code exchange returned no access_token');
  // Exchange for a long-lived token; fall back to the short-lived one (with a
  // short expiry) rather than failing the whole connect.
  let accessToken = short.access_token, expiresIn = short.expires_in || 3600;
  const longQs = new URLSearchParams({ grant_type: 'th_exchange_token', client_secret: env.THREADS_APP_SECRET, access_token: short.access_token });
  const longRes = await fetch(THREADS_GRAPH + '/access_token?' + longQs.toString()).catch(() => null);
  if (longRes && longRes.ok) {
    const long = await longRes.json().catch(() => null);
    if (long && long.access_token) { accessToken = long.access_token; expiresIn = long.expires_in || 60 * 86400; }
  }
  const profileRes = await fetch(THREADS_GRAPH + '/v1.0/me?fields=id,username&access_token=' + encodeURIComponent(accessToken));
  if (!profileRes.ok) throw await threadsGraphError(profileRes, 'profile fetch');
  const profile = await profileRes.json();
  const row = await saveChannelConnection(env, {
    user_id: payload.uid, platform: 'threads',
    handle: profile.username || String(profile.id || short.user_id || ''),
    secret_encrypted: await encryptSecret(env, accessToken),
    created_at: now(), updated_at: now(),
    external_user_id: String(profile.id || short.user_id || ''),
    expires_at: new Date(Date.now() + expiresIn * 1000).toISOString(),
    status: 'connected'
  });
  await log(env, 'channel_connected', { platform: 'threads', handle: row.handle, expires_at: row.expires_at }, null, payload.uid);
  return { platform: 'threads', handle: row.handle, connected: true, expires_at: row.expires_at };
}
// Refresh a long-lived token (valid >24h, <60d). Returns the live token or
// throws; failures mark the connection needs_reconnect so the console prompts.
async function refreshThreadsToken(env, conn) {
  const current = await decryptSecret(env, conn.secret_encrypted);
  const qs = new URLSearchParams({ grant_type: 'th_refresh_token', access_token: current });
  const res = await fetch(THREADS_GRAPH + '/refresh_access_token?' + qs.toString()).catch(() => null);
  if (!res || !res.ok) {
    await saveChannelConnection(env, { ...conn, status: 'needs_reconnect' }).catch(() => {});
    await log(env, 'channel_needs_reconnect', { platform: 'threads', handle: conn.handle }, null, conn.user_id).catch(() => {});
    throw new Error('THREADS_TOKEN_EXPIRED: Threads token refresh failed; reconnect Threads in Settings');
  }
  const data = await res.json();
  const expiresIn = data.expires_in || 60 * 86400;
  await saveChannelConnection(env, {
    ...conn, secret_encrypted: await encryptSecret(env, data.access_token),
    expires_at: new Date(Date.now() + expiresIn * 1000).toISOString(), status: 'connected'
  });
  await log(env, 'channel_token_refreshed', { platform: 'threads', handle: conn.handle }, null, conn.user_id).catch(() => {});
  return data.access_token;
}
// Live credentials for publishing/metrics; refreshes on use when <7d remain.
async function threadsCredentials(env, userId) {
  if (!threadsConfigured(env)) return null;
  const conn = await getChannelConnection(env, userId, 'threads').catch(() => null);
  if (!conn || conn.status === 'needs_reconnect' || !conn.external_user_id) return null;
  let token = await decryptSecret(env, conn.secret_encrypted);
  const msLeft = conn.expires_at ? new Date(conn.expires_at).getTime() - Date.now() : Infinity;
  if (msLeft < 7 * 86400e3) token = await refreshThreadsToken(env, conn); // throws THREADS_TOKEN_EXPIRED
  return { user_id: conn.external_user_id, username: conn.handle, access_token: token, expires_at: conn.expires_at };
}
// Daily cron sweep: refresh every Threads token expiring within 7 days.
async function refreshExpiringThreadsTokens(env) {
  if (!threadsConfigured(env)) return { checked: 0, refreshed: 0, needs_reconnect: 0, configured: false };
  let rows;
  if (!env.DB) rows = memory.channels.filter(c => c.platform === 'threads');
  else { await ensureSchema(env); rows = (await env.DB.prepare("SELECT * FROM channel_connections WHERE platform='threads'").all()).results; }
  const soon = Date.now() + 7 * 86400e3;
  const due = rows.filter(c => c.status !== 'needs_reconnect' && c.expires_at && new Date(c.expires_at).getTime() < soon);
  let refreshed = 0, failed = 0;
  for (const conn of due) {
    try { await refreshThreadsToken(env, conn); refreshed++; } catch (e) { failed++; }
  }
  return { checked: due.length, refreshed, needs_reconnect: failed, configured: true };
}
function threadsMediaUrl(env, meta) {
  // Threads fetches image_url server-side: external media keeps its original
  // URL; KV media is served from our public /api/media/:id route.
  if (meta.source === 'url') return validateExternalUrl(meta.external_url).href;
  const base = String(env.PUBLIC_BASE_URL || 'https://loopcast.qq596337481.workers.dev').replace(/\/$/, '');
  return base + '/api/media/' + meta.id;
}
async function threadsContainer(env, creds, params) {
  const qs = new URLSearchParams({ ...params, access_token: creds.access_token });
  const res = await fetch(THREADS_GRAPH + '/v1.0/' + encodeURIComponent(creds.user_id) + '/threads?' + qs.toString(), { method: 'POST' });
  if (!res.ok) throw await threadsGraphError(res, 'container create');
  const data = await res.json();
  if (!data.id) throw new Error('THREADS_API_ERROR: container create returned no id');
  return data.id;
}
async function waitThreadsContainer(env, creds, containerId) {
  const pollMs = Math.max(0, parseInt(env.THREADS_POLL_MS ?? '2000', 10) || 0);
  for (let attempt = 0; attempt < 8; attempt++) {
    const res = await fetch(THREADS_GRAPH + '/v1.0/' + encodeURIComponent(containerId)
      + '?fields=status,error_message&access_token=' + encodeURIComponent(creds.access_token)).catch(() => null);
    if (res && res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data.status === 'FINISHED') return;
      if (data.status === 'ERROR' || data.status === 'EXPIRED') {
        throw new Error('THREADS_CONTAINER_' + data.status + ': ' + (data.error_message || 'media container failed'));
      }
    }
    if (pollMs) await new Promise(r => setTimeout(r, pollMs));
  }
  throw new Error('THREADS_CONTAINER_PROCESSING: container still processing; will retry');
}
async function publishThreads(env, p) {
  const creds = await threadsCredentials(env, p.user_id || OWNER_ID);
  if (!creds) throw new Error(threadsConfigured(env)
    ? 'THREADS_NOT_CONNECTED: connect Threads in Settings'
    : 'THREADS_NOT_CONFIGURED: Threads app is not set up yet');
  validateThreadsText(p.body, ['threads']);
  const mediaIds = parseMediaIds(p.media_ids);
  let containerId;
  if (!mediaIds.length) {
    containerId = await threadsContainer(env, creds, { media_type: 'TEXT', text: p.body });
  } else {
    const urls = [];
    for (const mid of mediaIds) {
      const meta = await getMediaMeta(env, mid, p.user_id || OWNER_ID);
      if (!meta) throw new Error('MEDIA_NOT_FOUND: media ' + mid + ' metadata missing');
      urls.push(threadsMediaUrl(env, meta));
    }
    if (urls.length === 1) {
      containerId = await threadsContainer(env, creds, { media_type: 'IMAGE', image_url: urls[0], text: p.body });
    } else {
      const children = [];
      for (const u of urls) children.push(await threadsContainer(env, creds, { media_type: 'IMAGE', image_url: u, is_carousel_item: 'true' }));
      containerId = await threadsContainer(env, creds, { media_type: 'CAROUSEL', children: children.join(','), text: p.body });
    }
  }
  await waitThreadsContainer(env, creds, containerId);
  const pubQs = new URLSearchParams({ creation_id: containerId, access_token: creds.access_token });
  const pubRes = await fetch(THREADS_GRAPH + '/v1.0/' + encodeURIComponent(creds.user_id) + '/threads_publish?' + pubQs.toString(), { method: 'POST' });
  if (!pubRes.ok) throw await threadsGraphError(pubRes, 'publish');
  const published = await pubRes.json();
  if (!published.id) throw new Error('THREADS_API_ERROR: publish returned no id');
  let permalink = null;
  const linkRes = await fetch(THREADS_GRAPH + '/v1.0/' + encodeURIComponent(published.id)
    + '?fields=permalink&access_token=' + encodeURIComponent(creds.access_token)).catch(() => null);
  if (linkRes && linkRes.ok) permalink = (await linkRes.json().catch(() => ({}))).permalink || null;
  return { external_id: String(published.id), permalink };
}
async function threadsInsights(env, userId, threadsPostId) {
  const creds = await threadsCredentials(env, userId);
  if (!creds) return null;
  const qs = new URLSearchParams({ metric: 'likes,replies,reposts,quotes,views', access_token: creds.access_token });
  const res = await fetch(THREADS_GRAPH + '/v1.0/' + encodeURIComponent(threadsPostId) + '/insights?' + qs.toString());
  if (!res.ok) throw await threadsGraphError(res, 'insights');
  const data = await res.json();
  const byName = {};
  for (const item of (data.data || [])) {
    const v = item.values && item.values[0] && item.values[0].value;
    byName[item.name] = typeof v === 'number' ? v : 0;
  }
  return { likes: byName.likes || 0, reposts: byName.reposts || 0, replies: byName.replies || 0, quotes: byName.quotes || 0 };
}

// ---- Media (images): layered storage ----
// Default: external URL media (agent hosts the file, we store only the link).
// Fallback: uploaded bytes in Workers KV (MEDIA_KV). Metadata in D1/memory.
// External URL media works with no KV binding at all.
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MEDIA_MAX_BYTES = 10 * 1024 * 1024;
const BLUESKY_IMAGE_MAX_BYTES = 1000000; // Bluesky blob limit per image
async function ensureMediaSchema(env) { await ensureSchema(env); }
function parseMediaIds(v) {
  if (Array.isArray(v)) return v;
  try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
function decoratePost(p) {
  if (!p) return p;
  if (typeof p.external_ids === 'string') { try { p.external_ids = JSON.parse(p.external_ids || '{}'); } catch (e) { p.external_ids = {}; } }
  if (!p.external_ids || typeof p.external_ids !== 'object') p.external_ids = {};
  p.media_ids = parseMediaIds(p.media_ids);
  p.media_urls = p.media_ids.map(id => '/api/media/' + id);
  return p;
}
function normalizeMedia(m) {
  if (!m) return m;
  return { ...m, source: m.source === 'url' ? 'url' : 'kv', external_url: m.external_url || null };
}
function mediaResponse(m) {
  m = normalizeMedia(m);
  const warnings = m.size > BLUESKY_IMAGE_MAX_BYTES
    ? ['MEDIA_TOO_LARGE_FOR_BLUESKY: image is ' + m.size + ' bytes, Bluesky limit is ' + BLUESKY_IMAGE_MAX_BYTES + ' bytes; compress/resize before publishing to Bluesky']
    : [];
  const { user_id, ...pub } = m;
  return { ...pub, url: '/api/media/' + m.id, bluesky_ready: !warnings.length, warnings };
}
async function getMediaMeta(env, id, userId = null) {
  if (!env.DB) return normalizeMedia(memory.media.find(m => m.id === id && (!userId || (m.user_id || OWNER_ID) === userId)) || null);
  await ensureMediaSchema(env);
  const row = userId
    ? await env.DB.prepare('SELECT * FROM media WHERE id=? AND user_id=?').bind(id, userId).first()
    : await env.DB.prepare('SELECT * FROM media WHERE id=?').bind(id).first();
  return normalizeMedia(row);
}
const mediaKvKey = (meta) => 'media/' + (meta.user_id || OWNER_ID) + '/' + meta.id;
const legacyMediaKvKey = (id) => 'media/' + id;
async function saveMediaMeta(env, meta) {
  if (!env.DB) { memory.media.unshift(meta); return meta; }
  await ensureMediaSchema(env);
  await env.DB.prepare('INSERT INTO media(id,filename,content_type,size,alt,created_at,source,external_url,user_id) VALUES(?,?,?,?,?,?,?,?,?)')
    .bind(meta.id, meta.filename, meta.content_type, meta.size, meta.alt, meta.created_at, meta.source, meta.external_url, meta.user_id || OWNER_ID).run();
  return meta;
}
async function listMedia(env, userId = OWNER_ID) {
  let rows;
  if (!env.DB) rows = memory.media.filter(m => (m.user_id || OWNER_ID) === userId).sort((a, b) => b.created_at.localeCompare(a.created_at));
  else {
    await ensureMediaSchema(env);
    rows = (await env.DB.prepare('SELECT * FROM media WHERE user_id=? ORDER BY created_at DESC LIMIT 100').bind(userId).all()).results;
  }
  return rows.map(m => mediaResponse(m));
}
function mediaStorageError() {
  return Object.assign(new Error('MEDIA_STORAGE_NOT_CONFIGURED: KV namespace is not bound (MEDIA_KV); uploaded media is unavailable, but external URL media works via POST /api/media/url'), { status: 503 });
}

// SSRF guard for external media: https only, no embedded credentials, and no
// localhost / private / reserved IP hostnames. Applied to the initial URL and
// to every redirect hop (redirects are followed manually, max 5).
function isBlockedHost(hostname) {
  let h = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (v4.slice(1).some(x => Number(x) > 255)) return true;
    return a === 0 || a === 10 || a === 127 || a >= 224
      || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && (b === 168 || b === 0)) || (a === 198 && (b === 18 || b === 19 || b === 51))
      || (a === 203 && b === 0) || (a === 100 && b >= 64 && b <= 127);
  }
  if (h.includes(':')) { // IPv6 literal
    if (h === '::1' || h === '::' || h.startsWith('fe8') || h.startsWith('fe9') || h.startsWith('fea') || h.startsWith('feb')
      || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('ff') || h.startsWith('2001:db8')) return true;
    const mapped = h.match(/::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
    if (mapped) return isBlockedHost(mapped[1]);
    return false;
  }
  return false;
}
function validateExternalUrl(raw) {
  let u;
  try { u = new URL(String(raw || '')); }
  catch (e) { throw Object.assign(new Error('MEDIA_INVALID_URL: not a valid URL'), { status: 400 }); }
  if (u.protocol !== 'https:') {
    throw Object.assign(new Error('MEDIA_INVALID_URL: external media URL must use https'), { status: 400 });
  }
  if (u.username || u.password) {
    throw Object.assign(new Error('MEDIA_INVALID_URL: URLs with embedded credentials are not allowed'), { status: 400 });
  }
  if (isBlockedHost(u.hostname)) {
    throw Object.assign(new Error('MEDIA_URL_BLOCKED: localhost/private/reserved hosts are not allowed for external media'), { status: 400 });
  }
  return u;
}
async function fetchExternal(url, init = {}) {
  let current = validateExternalUrl(url);
  for (let hop = 0; hop <= 5; hop++) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 10000) : null;
    let res;
    try {
      res = await fetch(current.href, { ...init, redirect: 'manual', signal: ctrl ? ctrl.signal : undefined });
    } finally { if (timer) clearTimeout(timer); }
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get('location');
      if (!loc) return res;
      if (res.body && typeof res.body.cancel === 'function') { try { await res.body.cancel(); } catch (e) {} }
      // 303 (and 301/302 for non-GET) switch to GET; our probes are HEAD/GET.
      if (res.status === 303 || ((res.status === 301 || res.status === 302) && init.method && init.method !== 'GET' && init.method !== 'HEAD')) {
        init = { ...init, method: 'GET', body: undefined };
      }
      current = validateExternalUrl(new URL(loc, current).href); // re-check every hop
      continue;
    }
    return res;
  }
  throw new Error('MEDIA_FETCH_FAILED: too many redirects fetching external media');
}
function headerContentType(res) {
  return (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
}
async function probeExternalImage(u) {
  // HEAD first; fall back to a 1-byte range GET when HEAD is unsupported or
  // does not declare a content type. Returns { content_type, size } (size 0
  // when the host does not declare it; publish re-validates the real bytes).
  let res = await fetchExternal(u.href, { method: 'HEAD' }).catch(e => {
    if (/MEDIA_(INVALID_URL|URL_BLOCKED)/.test(String(e.message || e))) throw e;
    return null;
  });
  let contentType = res ? headerContentType(res) : '';
  let size = res ? parseInt(res.headers.get('content-length') || '', 10) : NaN;
  if (!res || res.status === 405 || res.status === 501 || !contentType) {
    res = await fetchExternal(u.href, { method: 'GET', headers: { range: 'bytes=0-0' } }).catch(e => {
      if (/MEDIA_(INVALID_URL|URL_BLOCKED)/.test(String(e.message || e))) throw e;
      throw Object.assign(new Error('MEDIA_FETCH_FAILED: could not fetch external media URL (' + String(e.message || e) + ')'), { status: 400 });
    });
    contentType = headerContentType(res);
    const range = res.headers.get('content-range') || '';
    const total = range.match(/\/(\d+)\s*$/);
    size = total ? parseInt(total[1], 10)
      : res.status === 200 ? parseInt(res.headers.get('content-length') || '', 10) : NaN;
    if (res.body && typeof res.body.cancel === 'function') { try { await res.body.cancel(); } catch (e) {} }
  }
  if (!res.ok && res.status !== 206) {
    throw Object.assign(new Error('MEDIA_FETCH_FAILED: external media URL returned HTTP ' + res.status), { status: 400 });
  }
  if (!IMAGE_TYPES.includes(contentType)) {
    throw Object.assign(new Error('MEDIA_FETCH_FAILED: external URL content-type "' + (contentType || 'unknown') + '" is not a supported image (jpeg, png, webp, gif)'), { status: 400 });
  }
  return { content_type: contentType, size: Number.isFinite(size) && size > 0 ? size : 0 };
}
async function registerUrlMedia(env, input, userId = OWNER_ID) {
  const u = validateExternalUrl(input && input.url);
  const probe = await probeExternalImage(u);
  let filename = String((input && input.filename) || '').trim();
  if (!filename) {
    try { filename = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || 'image'); }
    catch (e) { filename = 'image'; }
  }
  const meta = {
    id: uid(), filename: filename.slice(0, 200), content_type: probe.content_type,
    size: probe.size, alt: String((input && (input.alt || input.alt_text)) || '').slice(0, 1000) || null,
    created_at: now(), source: 'url', external_url: u.href, user_id: userId
  };
  await saveMediaMeta(env, meta);
  await log(env, 'media_registered_url', { media_id: meta.id, filename: meta.filename, content_type: meta.content_type, size: meta.size, external_url: meta.external_url }, null, userId);
  return mediaResponse(meta);
}
async function uploadMedia(env, req, userId = OWNER_ID) {
  if (!env.MEDIA_KV) throw mediaStorageError();
  const url = new URL(req.url);
  let bytes, contentType, filename, alt;
  const ct = (req.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (ct === 'multipart/form-data') {
    const form = await req.formData().catch(() => null);
    const file = form && (form.get('file') || form.get('media') || form.get('image'));
    if (!file || typeof file.arrayBuffer !== 'function') {
      throw Object.assign(new Error('multipart upload needs a file field named "file"'), { status: 400 });
    }
    bytes = new Uint8Array(await file.arrayBuffer());
    contentType = (file.type || '').split(';')[0].trim().toLowerCase();
    filename = file.name || 'image';
    alt = form.get('alt') || form.get('alt_text') || '';
  } else {
    bytes = new Uint8Array(await req.arrayBuffer());
    contentType = ct;
    filename = req.headers.get('x-filename') || url.searchParams.get('filename') || 'image';
    alt = req.headers.get('x-alt-text') || url.searchParams.get('alt') || '';
  }
  if (!IMAGE_TYPES.includes(contentType)) {
    throw Object.assign(new Error('unsupported media type "' + (contentType || 'unknown') + '": use jpeg, png, webp or gif'), { status: 415 });
  }
  if (!bytes.length) throw Object.assign(new Error('empty file'), { status: 400 });
  if (bytes.length > MEDIA_MAX_BYTES) {
    throw Object.assign(new Error('MEDIA_TOO_LARGE: ' + bytes.length + ' bytes exceeds the 10MB upload limit'), { status: 413 });
  }
  const meta = {
    id: uid(), filename: String(filename).slice(0, 200), content_type: contentType,
    size: bytes.length, alt: String(alt || '').slice(0, 1000) || null, created_at: now(),
    source: 'kv', external_url: null, user_id: userId
  };
  await env.MEDIA_KV.put(mediaKvKey(meta), bytes, {
    metadata: { content_type: contentType, filename: meta.filename.slice(0, 100) }
  });
  try { await saveMediaMeta(env, meta); }
  catch (e) { try { await env.MEDIA_KV.delete(mediaKvKey(meta)); } catch (_) {} throw e; }
  await log(env, 'media_uploaded', { media_id: meta.id, filename: meta.filename, content_type: meta.content_type, size: meta.size }, null, userId);
  return mediaResponse(meta);
}
async function serveMedia(env, id) {
  const meta = await getMediaMeta(env, id);
  if (!meta) return null;
  if (meta.source === 'url') {
    const target = validateExternalUrl(meta.external_url); // re-check stored link
    return new Response(null, {
      status: 302,
      headers: { location: target.href, 'cache-control': 'public, max-age=300' }
    });
  }
  if (!env.MEDIA_KV) throw mediaStorageError();
  let bytes = null, kvContentType = null;
  for (const kvKey of [mediaKvKey(meta), legacyMediaKvKey(id)]) {
    if (typeof env.MEDIA_KV.getWithMetadata === 'function') {
      const got = await env.MEDIA_KV.getWithMetadata(kvKey, { type: 'arrayBuffer' });
      if (got) { bytes = got.value; kvContentType = got.metadata && got.metadata.content_type; }
    } else {
      bytes = await env.MEDIA_KV.get(kvKey, 'arrayBuffer');
    }
    if (bytes) break;
  }
  if (!bytes) return null;
  const safeName = String(meta.filename || 'image').replace(/[^A-Za-z0-9._-]/g, '_');
  return new Response(bytes, {
    headers: {
      'content-type': meta.content_type || kvContentType || 'application/octet-stream',
      'cache-control': 'public, max-age=31536000, immutable',
      'content-disposition': 'inline; filename="' + safeName + '"'
    }
  });
}
async function deleteMedia(env, id, userId = OWNER_ID) {
  const meta = await getMediaMeta(env, id, userId);
  if (!meta) return false;
  if (meta.source === 'kv') {
    if (!env.MEDIA_KV) throw mediaStorageError();
    await env.MEDIA_KV.delete(mediaKvKey(meta));
    await env.MEDIA_KV.delete(legacyMediaKvKey(id));
  }
  if (!env.DB) memory.media = memory.media.filter(m => m.id !== id);
  else await env.DB.prepare('DELETE FROM media WHERE id=? AND user_id=?').bind(id, userId).run();
  await log(env, 'media_deleted', { media_id: id, filename: meta.filename, source: meta.source }, null, userId);
  return true;
}
// Resolve publishable bytes from either layer. External bytes are fetched at
// publish time (link must still be alive) and fully re-validated.
async function resolveMediaBytes(env, meta) {
  if (meta.size > BLUESKY_IMAGE_MAX_BYTES) {
    throw new Error('MEDIA_TOO_LARGE_FOR_BLUESKY: image ' + meta.filename + ' is ' + meta.size + ' bytes, Bluesky limit is ' + BLUESKY_IMAGE_MAX_BYTES + ' bytes');
  }
  if (meta.source === 'url') {
    let res;
    try { res = await fetchExternal(meta.external_url, { method: 'GET' }); }
    catch (e) {
      if (/^MEDIA_/.test(String(e.message || e))) throw e;
      throw new Error('MEDIA_FETCH_FAILED: could not fetch external media ' + meta.id + ' (' + String(e.message || e) + ')');
    }
    if (!res.ok) throw new Error('MEDIA_FETCH_FAILED: external media ' + meta.id + ' returned HTTP ' + res.status + ' at publish time');
    const contentType = headerContentType(res);
    if (!IMAGE_TYPES.includes(contentType)) {
      throw new Error('MEDIA_FETCH_FAILED: external media ' + meta.id + ' content-type "' + (contentType || 'unknown') + '" is not a supported image at publish time');
    }
    const declared = parseInt(res.headers.get('content-length') || '', 10);
    if (Number.isFinite(declared) && declared > BLUESKY_IMAGE_MAX_BYTES) {
      throw new Error('MEDIA_TOO_LARGE_FOR_BLUESKY: image ' + meta.filename + ' is ' + declared + ' bytes, Bluesky limit is ' + BLUESKY_IMAGE_MAX_BYTES + ' bytes');
    }
    const bytes = await res.arrayBuffer();
    if (!bytes.byteLength) throw new Error('MEDIA_FETCH_FAILED: external media ' + meta.id + ' returned an empty body at publish time');
    if (bytes.byteLength > BLUESKY_IMAGE_MAX_BYTES) {
      throw new Error('MEDIA_TOO_LARGE_FOR_BLUESKY: image ' + meta.filename + ' is ' + bytes.byteLength + ' bytes, Bluesky limit is ' + BLUESKY_IMAGE_MAX_BYTES + ' bytes');
    }
    return { bytes, content_type: contentType };
  }
  if (!env.MEDIA_KV) throw mediaStorageError();
  const bytes = await env.MEDIA_KV.get(mediaKvKey(meta), 'arrayBuffer') || await env.MEDIA_KV.get(legacyMediaKvKey(meta.id), 'arrayBuffer');
  if (!bytes) throw new Error('MEDIA_NOT_FOUND: media ' + meta.id + ' bytes missing from KV storage');
  if (bytes.byteLength > BLUESKY_IMAGE_MAX_BYTES) {
    throw new Error('MEDIA_TOO_LARGE_FOR_BLUESKY: image ' + meta.filename + ' is ' + bytes.byteLength + ' bytes, Bluesky limit is ' + BLUESKY_IMAGE_MAX_BYTES + ' bytes');
  }
  return { bytes, content_type: meta.content_type };
}

async function listPosts(env, userId = null) {
  if (!env.DB) return memory.posts.filter(p => !userId || (p.user_id || OWNER_ID) === userId)
    .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at)).map(p => decoratePost({ ...p }));
  await ensureMediaSchema(env);
  const { results } = userId
    ? await env.DB.prepare('SELECT * FROM posts WHERE user_id=? ORDER BY scheduled_at ASC').bind(userId).all()
    : await env.DB.prepare('SELECT * FROM posts ORDER BY scheduled_at ASC').all();
  return results.map(r => decoratePost({ ...r, channels: JSON.parse(r.channels || '[]') }));
}
async function getPost(env, id, userId = null) {
  if (!env.DB) { const p = memory.posts.find(p => p.id === id && (!userId || (p.user_id || OWNER_ID) === userId)); return p ? decoratePost({ ...p }) : null; }
  await ensureMediaSchema(env);
  const r = userId
    ? await env.DB.prepare('SELECT * FROM posts WHERE id=? AND user_id=?').bind(id, userId).first()
    : await env.DB.prepare('SELECT * FROM posts WHERE id=?').bind(id).first();
  return r ? decoratePost({ ...r, channels: JSON.parse(r.channels || '[]') }) : null;
}
async function savePost(env, p) {
  if (!env.DB) {
    p.user_id = p.user_id || OWNER_ID;
    const i = memory.posts.findIndex(x => x.id === p.id);
    if (i >= 0) memory.posts[i] = { ...p }; else memory.posts.push({ ...p });
    return p;
  }
  await ensureMediaSchema(env);
  decoratePost(p);
  p.user_id = p.user_id || OWNER_ID;
  await env.DB.prepare(`INSERT INTO posts(id,title,body,channels,media_ids,scheduled_at,status,source,external_id,external_ids,error,attempts,reject_reason,approved_at,published_at,created_at,updated_at,user_id)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,body=excluded.body,channels=excluded.channels,media_ids=excluded.media_ids,
    scheduled_at=excluded.scheduled_at,status=excluded.status,source=excluded.source,external_id=excluded.external_id,external_ids=excluded.external_ids,error=excluded.error,attempts=excluded.attempts,
    reject_reason=excluded.reject_reason,approved_at=excluded.approved_at,published_at=excluded.published_at,updated_at=excluded.updated_at
    WHERE posts.user_id=excluded.user_id`)
    .bind(p.id, p.title, p.body, JSON.stringify(p.channels), JSON.stringify(p.media_ids), p.scheduled_at, p.status, p.source, p.external_id || null,
      JSON.stringify(p.external_ids || {}), p.error || null, p.attempts || 0,
      p.reject_reason || null, p.approved_at || null, p.published_at || null, p.created_at, p.updated_at, p.user_id).run();
  return p;
}
async function deletePost(env, id, userId = OWNER_ID) {
  const p = await getPost(env, id, userId);
  if (!p) return null;
  if (p.status === 'published' || p.status === 'publishing') {
    throw Object.assign(new Error('published post cannot be deleted (receipts are kept)'), { status: 409 });
  }
  if (!env.DB) memory.posts = memory.posts.filter(x => x.id !== id);
  else await env.DB.prepare('DELETE FROM posts WHERE id=? AND user_id=?').bind(id, userId).run();
  await log(env, 'deleted', { title: p.title, status: p.status }, id, userId);
  return { ok: true, id };
}
async function log(env, action, detail, postId = null, userId = OWNER_ID) {
  const row = { id: uid(), post_id: postId, action, detail: typeof detail === 'string' ? detail : JSON.stringify(detail || {}), created_at: now(), user_id: userId || OWNER_ID };
  if (!env.DB) memory.logs.unshift(row);
  else { await ensureSchema(env); await env.DB.prepare('INSERT INTO agent_logs(id,post_id,action,detail,created_at,user_id) VALUES(?,?,?,?,?,?)').bind(row.id, row.post_id, row.action, row.detail, row.created_at, row.user_id).run(); }
  return row;
}
async function postReceipt(env, id, userId = OWNER_ID) {
  const post = await getPost(env, id, userId);
  if (!post) return null;
  let events;
  if (!env.DB) events = memory.logs.filter(l => l.post_id === id && (l.user_id || OWNER_ID) === userId).slice().reverse();
  else events = (await env.DB.prepare('SELECT * FROM agent_logs WHERE post_id=? AND user_id=? ORDER BY created_at ASC').bind(id, userId).all()).results;
  return { post, events };
}
async function listLogs(env, userId = OWNER_ID) {
  if (!env.DB) return memory.logs.filter(l => (l.user_id || OWNER_ID) === userId).slice(0, 50);
  await ensureSchema(env);
  const { results } = await env.DB.prepare('SELECT * FROM agent_logs WHERE user_id=? ORDER BY created_at DESC LIMIT 50').bind(userId).all();
  return results;
}

const CHANNELS = ['bluesky','threads','x','instagram','facebook','tiktok','xiaohongshu','manual'];

// Settings: D1 table (lazily created so deploy alone works on the live DB),
// overriding env defaults. In-memory mirror for smoke tests / demo.
const APPROVAL_MODES = ['auto', 'review', 'manual'];
async function ensureSettingsTable(env) { await ensureSchema(env); }
const settingKey = (userId, key) => userId + ':' + key;
async function getSettings(env, userId = OWNER_ID) {
  let stored = {};
  if (env.DB) {
    await ensureSettingsTable(env);
    const { results } = await env.DB.prepare('SELECT key, value FROM settings WHERE key LIKE ? OR key IN (?,?)')
      .bind(userId + ':%', 'approval_mode', 'daily_post_cap').all();
    for (const r of results) {
      if (r.key.startsWith(userId + ':')) stored[r.key.slice(userId.length + 1)] = r.value;
      else if (userId === OWNER_ID && stored[r.key] === undefined) stored[r.key] = r.value; // pre-multi-user owner settings
    }
  } else stored = { ...(memory.settings[userId] || {}) };
  const mode = APPROVAL_MODES.includes(stored.approval_mode) ? stored.approval_mode
    : APPROVAL_MODES.includes((env.APPROVAL_MODE || '').toLowerCase()) ? env.APPROVAL_MODE.toLowerCase() : 'review';
  const capRaw = parseInt(stored.daily_post_cap ?? env.DAILY_POST_CAP ?? '20', 10);
  return { approval_mode: mode, daily_post_cap: Number.isFinite(capRaw) ? Math.min(1000, Math.max(1, capRaw)) : 20 };
}
async function updateSettings(env, input, userId = OWNER_ID) {
  const patch = {};
  if (input.approval_mode !== undefined) {
    if (!APPROVAL_MODES.includes(input.approval_mode)) throw Object.assign(new Error('approval_mode must be auto, review or manual'), { status: 400 });
    patch.approval_mode = input.approval_mode;
  }
  if (input.daily_post_cap !== undefined) {
    const cap = Number(input.daily_post_cap);
    if (!Number.isInteger(cap) || cap < 1 || cap > 1000) throw Object.assign(new Error('daily_post_cap must be an integer 1-1000'), { status: 400 });
    patch.daily_post_cap = String(cap);
  }
  if (!Object.keys(patch).length) throw Object.assign(new Error('nothing to update: send approval_mode and/or daily_post_cap'), { status: 400 });
  if (env.DB) {
    await ensureSettingsTable(env);
    for (const [k, v] of Object.entries(patch)) {
      await env.DB.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(settingKey(userId, k), v).run();
    }
  } else { memory.settings[userId] = { ...(memory.settings[userId] || {}), ...patch }; }
  await log(env, 'settings_updated', patch, null, userId);
  return getSettings(env, userId);
}
async function platformStatus(env, userId = OWNER_ID) {
  const conn = await getChannelConnection(env, userId, 'bluesky').catch(() => null);
  const envFallback = userId === OWNER_ID && env.BLUESKY_HANDLE && env.BLUESKY_APP_PASSWORD;
  const bluesky = Boolean(conn || envFallback);
  const handle = conn ? conn.handle : envFallback ? env.BLUESKY_HANDLE : null;
  const tConn = await getChannelConnection(env, userId, 'threads').catch(() => null);
  const tConfigured = threadsConfigured(env);
  const tConnected = Boolean(tConn && tConn.status !== 'needs_reconnect');
  const threads = {
    id: 'threads', name: 'Threads', connected: tConnected, configured: tConfigured,
    handle: tConn ? tConn.handle : null, username: tConn ? tConn.handle : null,
    expires_at: tConn ? (tConn.expires_at || null) : null,
    needs_reconnect: Boolean(tConn && tConn.status === 'needs_reconnect'),
    comments_note: 'Comment inbox/replies need threads_read_replies + threads_manage_replies; if replies fail with a permission error, add both permissions in the Meta app and reconnect Threads.',
    note: !tConfigured ? 'Beta — setup pending: Meta app not configured yet (THREADS_NOT_CONFIGURED)'
      : tConn && tConn.status === 'needs_reconnect' ? 'Beta — token expired, reconnect Threads below'
      : tConnected ? 'Beta — connected as @' + tConn.handle + (tConn.expires_at ? ', token expires ' + tConn.expires_at.slice(0, 10) : '')
      : 'Beta — connect your Threads account below'
  };
  return [
    { id: 'bluesky', name: 'Bluesky', connected: bluesky, handle, note: bluesky ? 'Connected as ' + handle : 'Connect your Bluesky handle + app password below' },
    threads,
    { id: 'x', name: 'X', connected: false, note: 'Not connected — API access required' },
    { id: 'facebook', name: 'Facebook', connected: false, note: 'Not connected — Meta developer review required' },
    { id: 'instagram', name: 'Instagram', connected: false, note: 'Not connected — Meta developer review required' },
    { id: 'tiktok', name: 'TikTok', connected: false, note: 'Not connected — developer review required' },
  ];
}
async function settingsResponse(env, userId = OWNER_ID) {
  return { ...(await getSettings(env, userId)), platforms: await platformStatus(env, userId) };
}
function validTime(v) { const d = new Date(v); return Number.isFinite(d.getTime()) ? d.toISOString() : null; }

const SENSITIVE = /(https?:\/\/|www\.|\$\s?\d|€\s?\d|\bprice\b|\bdiscount\b|\bbuy now\b|价格|优惠|折扣|购买)/i;
function initialStatus(mode, body, source) {
  if (SENSITIVE.test(body)) return 'pending_approval'; // links/price claims always reviewed
  if (mode === 'auto') return 'scheduled';
  if (mode === 'manual') return 'pending_approval';
  return (source === 'ui' || source === 'human') ? 'scheduled' : 'pending_approval'; // review
}
async function validateMediaIds(env, ids, userId = OWNER_ID) {
  if (!Array.isArray(ids) || ids.some(x => typeof x !== 'string')) {
    throw Object.assign(new Error('media_ids must be an array of media id strings (register via POST /api/media/url or upload via POST /api/media first)'), { status: 400 });
  }
  const unique = [...new Set(ids)];
  if (unique.length > 4) throw Object.assign(new Error('at most 4 images per post'), { status: 400 });
  for (const mid of unique) {
    if (!(await getMediaMeta(env, mid, userId))) throw Object.assign(new Error('unknown media id: ' + mid), { status: 400 });
  }
  return unique;
}
async function createPost(env, input, source = 'api', userId = OWNER_ID) {
  const body = String(input.body || input.caption || '').trim();
  if (!body) throw Object.assign(new Error('body is required'), { status: 400 });
  const when = input.scheduled_at ? validTime(input.scheduled_at) : new Date(Date.now() + 3600e3).toISOString();
  if (!when) throw Object.assign(new Error('scheduled_at must be ISO 8601'), { status: 400 });
  const settings = await getSettings(env, userId);
  const cap = settings.daily_post_cap;
  const dayStart = now().slice(0, 10) + 'T00:00:00.000Z';
  await ensureSchema(env);
  const todayCount = env.DB
    ? (await env.DB.prepare('SELECT COUNT(*) AS n FROM posts WHERE created_at>=? AND user_id=?').bind(dayStart, userId).first()).n
    : memory.posts.filter(x => x.created_at >= dayStart && (x.user_id || OWNER_ID) === userId).length;
  if (todayCount >= cap) throw Object.assign(new Error('daily post cap reached (' + cap + ')'), { status: 429 });
  const channels = (Array.isArray(input.channels) ? input.channels : ['bluesky']).filter(c => CHANNELS.includes(c));
  validateThreadsText(body, channels.length ? channels : ['bluesky']);
  const mediaIds = input.media_ids !== undefined ? await validateMediaIds(env, input.media_ids, userId) : [];
  const p = {
    id: uid(),
    title: String(input.title || 'Untitled post').slice(0, 200),
    body: body.slice(0, 5000),
    channels: channels.length ? [...new Set(channels)] : ['bluesky'],
    media_ids: mediaIds,
    scheduled_at: when,
    status: initialStatus(settings.approval_mode, body, input.source || source), attempts: 0,
    source: input.source || source,
    external_id: null, external_ids: {}, error: null, reject_reason: null, approved_at: null, published_at: null,
    created_at: now(), updated_at: now(), user_id: userId
  };
  await savePost(env, p);
  await log(env, 'created', { source: p.source, title: p.title, scheduled_at: p.scheduled_at, status: p.status, channels: p.channels, media_ids: p.media_ids }, p.id, userId);
  return decoratePost(p);
}
async function reschedule(env, id, scheduled_at, userId = OWNER_ID) {
  scheduled_at = validTime(scheduled_at);
  if (!scheduled_at) throw Object.assign(new Error('scheduled_at must be ISO 8601'), { status: 400 });
  const p = await getPost(env, id, userId);
  if (!p) return null;
  if (p.status === 'published' || p.status === 'publishing') {
    throw Object.assign(new Error('published post cannot be rescheduled'), { status: 409 });
  }
  p.scheduled_at = scheduled_at; p.updated_at = now();
  if (p.status === 'failed' || p.status === 'ready') { p.status = 'scheduled'; p.error = null; p.attempts = 0; }
  await savePost(env, p);
  await log(env, 'rescheduled', { title: p.title, scheduled_at }, p.id, userId);
  return decoratePost(p);
}
// Edit any subset of title/body/channels/media_ids/scheduled_at.
// Published/publishing posts are immutable (409) so receipts stay truthful.
// Content edits to a scheduled post re-run the approval policy, so an agent
// cannot edit approved copy into something the human never saw.
async function updatePost(env, id, input, source = 'api', userId = OWNER_ID) {
  input = input || {};
  const p = await getPost(env, id, userId);
  if (!p) return null;
  if (p.status === 'published' || p.status === 'publishing') {
    throw Object.assign(new Error('published post cannot be edited'), { status: 409 });
  }
  const editable = ['title', 'body', 'caption', 'channels', 'media_ids', 'scheduled_at'];
  if (!editable.some(f => input[f] !== undefined)) {
    throw Object.assign(new Error('nothing to update: send title, body, channels, media_ids and/or scheduled_at'), { status: 400 });
  }
  const next = { ...p };
  if (input.title !== undefined) {
    next.title = String(input.title).trim().slice(0, 200);
    if (!next.title) throw Object.assign(new Error('title must not be empty'), { status: 400 });
  }
  if (input.body !== undefined || input.caption !== undefined) {
    next.body = String(input.body ?? input.caption).trim().slice(0, 5000);
    if (!next.body) throw Object.assign(new Error('body must not be empty'), { status: 400 });
  }
  if (input.channels !== undefined) {
    if (!Array.isArray(input.channels)) throw Object.assign(new Error('channels must be an array'), { status: 400 });
    next.channels = [...new Set(input.channels.filter(c => CHANNELS.includes(c)))];
    if (!next.channels.length) throw Object.assign(new Error('channels must include at least one known channel (' + CHANNELS.join(', ') + ')'), { status: 400 });
  }
  if (input.media_ids !== undefined) next.media_ids = await validateMediaIds(env, input.media_ids, userId);
  if (input.scheduled_at !== undefined) {
    next.scheduled_at = validTime(input.scheduled_at);
    if (!next.scheduled_at) throw Object.assign(new Error('scheduled_at must be ISO 8601'), { status: 400 });
  }
  validateThreadsText(next.body, next.channels);
  const fields = ['title', 'body', 'channels', 'media_ids', 'scheduled_at']
    .filter(f => JSON.stringify(next[f]) !== JSON.stringify(p[f]));
  if (!fields.length) return decoratePost(p); // no-op edit: nothing changed, no log noise
  const contentChanged = fields.some(f => f !== 'scheduled_at');
  if (fields.includes('scheduled_at') && (next.status === 'failed' || next.status === 'ready')) {
    next.status = 'scheduled'; next.error = null; next.attempts = 0; // reschedule-to-retry, as before
  }
  if (contentChanged && (next.status === 'scheduled'
    || (next.status === 'rejected' && (input.source === 'ui' || input.source === 'human' || source === 'ui' || source === 'human')))) {
    const settings = await getSettings(env, userId);
    next.status = initialStatus(settings.approval_mode, next.body, input.source || source);
    if (next.status === 'pending_approval') next.approved_at = null;
    next.reject_reason = null;
  }
  next.updated_at = now();
  await savePost(env, next);
  if (fields.length === 1 && fields[0] === 'scheduled_at') {
    await log(env, 'rescheduled', { title: next.title, scheduled_at: next.scheduled_at }, next.id, userId);
  } else {
    await log(env, 'edited', { title: next.title, fields, status: next.status }, next.id, userId);
  }
  return decoratePost(next);
}
async function approvePost(env, id, userId = OWNER_ID) {
  const p = await getPost(env, id, userId);
  if (!p) return null;
  if (p.status !== 'pending_approval') throw Object.assign(new Error('post is not pending approval (status=' + p.status + ')'), { status: 409 });
  p.status = 'scheduled'; p.approved_at = now(); p.reject_reason = null; p.updated_at = now();
  await savePost(env, p);
  await log(env, 'approved', { title: p.title, scheduled_at: p.scheduled_at }, p.id, userId);
  return p;
}
async function rejectPost(env, id, reason, userId = OWNER_ID) {
  const p = await getPost(env, id, userId);
  if (!p) return null;
  if (p.status === 'published') throw Object.assign(new Error('published post cannot be rejected'), { status: 409 });
  p.status = 'rejected'; p.reject_reason = String(reason || 'rejected by human').slice(0, 500); p.updated_at = now();
  await savePost(env, p);
  await log(env, 'rejected', { title: p.title, reason: p.reject_reason }, p.id, userId);
  return p;
}

async function publishBluesky(env, p) {
  const creds = await blueskyCredentials(env, p.user_id || OWNER_ID);
  if (!creds) throw new Error('BLUESKY_NOT_CONNECTED: connect a Bluesky handle + app password in Settings');
  const login = await fetch('https://bsky.social/xrpc/com.atproto.server.createSession', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ identifier: creds.handle, password: creds.app_password })
  });
  if (!login.ok) throw new Error('Bluesky login failed: ' + login.status);
  const session = await login.json();
  const record = { $type: 'app.bsky.feed.post', text: Array.from(p.body).slice(0, 300).join(''), createdAt: now() };
  const mediaIds = parseMediaIds(p.media_ids);
  if (mediaIds.length) {
    const images = [];
    for (const mid of mediaIds) {
      const meta = await getMediaMeta(env, mid, p.user_id || OWNER_ID);
      if (!meta) throw new Error('MEDIA_NOT_FOUND: media ' + mid + ' metadata missing');
      const { bytes, content_type } = await resolveMediaBytes(env, meta);
      const up = await fetch('https://bsky.social/xrpc/com.atproto.repo.uploadBlob', {
        method: 'POST',
        headers: { 'content-type': content_type, authorization: 'Bearer ' + session.accessJwt },
        body: bytes
      });
      if (!up.ok) throw new Error('Bluesky image upload failed: ' + up.status + ' ' + (await up.text()).slice(0, 200));
      const blob = (await up.json()).blob;
      images.push({ alt: meta.alt || p.title || '', image: blob });
    }
    record.embed = { $type: 'app.bsky.embed.images', images };
  }
  const res = await fetch('https://bsky.social/xrpc/com.atproto.repo.createRecord', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + session.accessJwt },
    body: JSON.stringify({ repo: session.did, collection: 'app.bsky.feed.post', record })
  });
  if (!res.ok) throw new Error('Bluesky publish failed: ' + res.status + ' ' + (await res.text()).slice(0, 200));
  return (await res.json()).uri;
}

async function publishDue(env, userId = null) {
  const due = (await listPosts(env, userId)).filter(p => p.status === 'scheduled' && p.scheduled_at <= now());
  const out = [];
  for (const p of due) {
    // Claim first so cron + manual publish cannot double-post the same item.
    if (env.DB) {
      const claim = await env.DB.prepare("UPDATE posts SET status='publishing', updated_at=? WHERE id=? AND status='scheduled'").bind(now(), p.id).run();
      if (!claim.meta || claim.meta.changes !== 1) continue;
    } else {
      if (p.status !== 'scheduled') continue;
      p.status = 'publishing';
    }
    p.external_ids = p.external_ids && typeof p.external_ids === 'object' ? p.external_ids : {};
    // Connected publishable channels only; channels already published on an
    // earlier partial attempt are skipped so retries never double-post.
    const targets = [];
    if (p.channels.includes('bluesky') && !p.external_ids.bluesky
      && await blueskyCredentials(env, p.user_id || OWNER_ID).catch(() => null)) targets.push('bluesky');
    if (p.channels.includes('threads') && !p.external_ids.threads
      && await getChannelConnection(env, p.user_id || OWNER_ID, 'threads').catch(() => null)) targets.push('threads');
    const alreadyPublished = Boolean(p.external_ids.bluesky || p.external_ids.threads);
    if (!targets.length && !alreadyPublished) {
      p.status = 'ready'; // no connected channel yet: human/agent publishes manually
      p.error = null;
    } else {
      const failures = [];
      for (const channel of targets) {
        try {
          if (channel === 'bluesky') {
            p.external_ids.bluesky = await publishBluesky(env, p);
          } else {
            const r = await publishThreads(env, p);
            p.external_ids.threads = r.external_id;
            if (r.permalink) p.external_ids.threads_url = r.permalink;
          }
        } catch (e) { failures.push(channel + ': ' + String(e.message || e)); }
      }
      // external_id stays the primary receipt id (Bluesky uri preferred for
      // back-compat); external_ids carries every channel's id + permalink.
      p.external_id = p.external_ids.bluesky || p.external_ids.threads || p.external_id || null;
      if (!failures.length) {
        p.status = 'published'; p.published_at = now(); p.error = null;
      } else if (p.external_ids.bluesky || p.external_ids.threads) {
        // Partial success: keep the published receipt, surface the failure,
        // never retry into a duplicate on the channel that went live.
        p.status = 'published'; p.published_at = p.published_at || now();
        p.error = 'PARTIAL_PUBLISH: ' + failures.join('; ');
      } else {
        p.attempts = (p.attempts || 0) + 1;
        p.error = failures.join('; ');
        if (p.attempts < 3) { // retry at +5m, then +15m
          p.status = 'scheduled';
          p.scheduled_at = new Date(Date.now() + (p.attempts === 1 ? 5 : 15) * 60e3).toISOString();
        } else p.status = 'failed';
      }
    }
    p.updated_at = now();
    await savePost(env, p);
    await log(env, p.status === 'published' ? 'published' : p.status === 'failed' ? 'failed' : p.status === 'ready' ? 'ready_manual' : 'publish_retry',
      { title: p.title, status: p.status, external_id: p.external_id, external_ids: p.external_ids, attempts: p.attempts, error: p.error ? { code: (/^([A-Z_]+):/.exec(p.error) || [])[1] || 'PUBLISH_ERROR', message: p.error } : null }, p.id, p.user_id || OWNER_ID);
    out.push(decoratePost(p));
  }
  return out;
}

// ---- Data feedback loop (moat stage 4): metrics snapshots + daily report ----
async function ensureMetricsTable(env) { await ensureSchema(env); }
async function saveMetric(env, m) {
  if (!env.DB) { memory.metrics.push(m); return m; }
  await ensureMetricsTable(env);
  await env.DB.prepare('INSERT INTO post_metrics(id,post_id,platform,likes,reposts,replies,quotes,fetched_at) VALUES(?,?,?,?,?,?,?,?)')
    .bind(m.id, m.post_id, m.platform, m.likes, m.reposts, m.replies, m.quotes, m.fetched_at).run();
  return m;
}
async function latestMetrics(env, userId = null) {
  const map = {};
  let rows;
  if (!env.DB) {
    const owned = new Set(memory.posts.filter(p => !userId || (p.user_id || OWNER_ID) === userId).map(p => p.id));
    rows = memory.metrics.filter(m => owned.has(m.post_id));
  } else {
    await ensureMetricsTable(env);
    rows = userId
      ? (await env.DB.prepare('SELECT m.* FROM post_metrics m JOIN posts p ON p.id=m.post_id WHERE p.user_id=? ORDER BY m.fetched_at ASC').bind(userId).all()).results
      : (await env.DB.prepare('SELECT * FROM post_metrics ORDER BY fetched_at ASC').all()).results;
  }
  for (const r of rows) map[r.post_id] = r; // ascending order: last write is latest snapshot
  return map;
}
async function externalUrl(env, p) {
  const ids = p.external_ids && typeof p.external_ids === 'object' ? p.external_ids : {};
  if (ids.threads_url) return ids.threads_url;
  const m = String(ids.bluesky || p.external_id || '').match(/^at:\/\/([^/]+)\/app\.bsky\.feed\.post\/([^/]+)$/);
  if (!m) return null;
  const conn = await getChannelConnection(env, p.user_id || OWNER_ID, 'bluesky').catch(() => null);
  const handle = conn ? conn.handle : (p.user_id || OWNER_ID) === OWNER_ID ? env.BLUESKY_HANDLE : null;
  return 'https://bsky.app/profile/' + (handle || m[1]) + '/post/' + m[2];
}
const engagement = m => m ? (m.likes || 0) + (m.reposts || 0) + (m.replies || 0) + (m.quotes || 0) : 0;

async function collectMetrics(env, userId = null) {
  const posts = (await listPosts(env, userId)).filter(p => p.status === 'published' && String(p.external_id || '').startsWith('at://'));
  const results = [];
  for (let i = 0; i < posts.length; i += 25) {
    const chunk = posts.slice(i, i + 25);
    try {
      const qs = chunk.map(p => 'uris=' + encodeURIComponent(p.external_id)).join('&');
      const res = await fetch('https://public.api.bsky.app/xrpc/app.bsky.feed.getPosts?' + qs);
      if (!res.ok) throw new Error('Bluesky public API ' + res.status);
      const data = await res.json();
      const byUri = {};
      for (const bp of (data.posts || [])) byUri[bp.uri] = bp;
      for (const p of chunk) {
        const bp = byUri[p.external_id];
        if (!bp) { results.push({ post_id: p.id, title: p.title, ok: false, error: 'post not returned by Bluesky public API (deleted?)' }); continue; }
        const m = {
          id: uid(), post_id: p.id, platform: 'bluesky',
          likes: bp.likeCount || 0, reposts: bp.repostCount || 0,
          replies: bp.replyCount || 0, quotes: bp.quoteCount || 0,
          fetched_at: now()
        };
        await saveMetric(env, m);
        results.push({ post_id: p.id, title: p.title, ok: true, platform: 'bluesky', likes: m.likes, reposts: m.reposts, replies: m.replies, quotes: m.quotes, engagement: engagement(m), fetched_at: m.fetched_at });
      }
    } catch (e) {
      for (const p of chunk) results.push({ post_id: p.id, title: p.title, ok: false, error: String(e.message || e) });
    }
  }
  // Threads insights (threads_manage_insights); skipped gracefully when the
  // app/token is unavailable, failures recorded per post like Bluesky's.
  const threadsPosts = (await listPosts(env, userId)).filter(p => p.status === 'published'
    && p.external_ids && p.external_ids.threads);
  for (const p of threadsPosts) {
    try {
      const ins = await threadsInsights(env, p.user_id || OWNER_ID, p.external_ids.threads);
      if (!ins) { results.push({ post_id: p.id, title: p.title, ok: false, platform: 'threads', error: 'THREADS_NOT_CONNECTED: no live Threads token for insights' }); continue; }
      const m = { id: uid(), post_id: p.id, platform: 'threads', ...ins, fetched_at: now() };
      await saveMetric(env, m);
      results.push({ post_id: p.id, title: p.title, ok: true, platform: 'threads', likes: m.likes, reposts: m.reposts, replies: m.replies, quotes: m.quotes, engagement: engagement(m), fetched_at: m.fetched_at });
    } catch (e) {
      results.push({ post_id: p.id, title: p.title, ok: false, platform: 'threads', error: String(e.message || e) });
    }
  }
  const updated = results.filter(r => r.ok).length;
  const checked = posts.length + threadsPosts.length;
  if (userId) await log(env, 'metrics_collected', { checked, updated }, null, userId);
  return { collected_at: now(), checked, updated, results };
}

async function dailyReport(env, userId = OWNER_ID) {
  const posts = await listPosts(env, userId);
  const metrics = await latestMetrics(env, userId);
  const nowMs = Date.now();
  const dayAgo = new Date(nowMs - 86400e3).toISOString();
  const dayAhead = new Date(nowMs + 86400e3).toISOString();
  const counts = { pending_approval: 0, scheduled: 0, publishing: 0, published: 0, ready: 0, failed: 0, rejected: 0 };
  for (const p of posts) if (p.status in counts) counts[p.status]++;
  const urlByPost = {}; for (const p of posts) urlByPost[p.id] = await externalUrl(env, p);
  const withMetrics = p => {
    const m = metrics[p.id] || null;
    return {
      id: p.id, title: p.title, status: p.status, channels: p.channels,
      scheduled_at: p.scheduled_at, published_at: p.published_at || null,
      external_id: p.external_id || null, external_ids: p.external_ids || {}, external_url: urlByPost[p.id] || null,
      media_ids: parseMediaIds(p.media_ids), media_urls: parseMediaIds(p.media_ids).map(id => '/api/media/' + id),
      metrics: m ? { likes: m.likes, reposts: m.reposts, replies: m.replies, quotes: m.quotes, engagement: engagement(m), fetched_at: m.fetched_at } : null
    };
  };
  const published24 = posts
    .filter(p => p.status === 'published' && (p.published_at || p.scheduled_at) >= dayAgo)
    .sort((a, b) => String(b.published_at || b.scheduled_at).localeCompare(String(a.published_at || a.scheduled_at)))
    .map(withMetrics);
  const totals = { likes: 0, reposts: 0, replies: 0, quotes: 0, engagement: 0 };
  for (const p of published24) if (p.metrics) for (const k of Object.keys(totals)) totals[k] += p.metrics[k] || 0;
  const topPost = published24.filter(p => p.metrics).sort((a, b) => b.metrics.engagement - a.metrics.engagement)[0] || null;
  const upcoming = posts
    .filter(p => p.status === 'scheduled' && p.scheduled_at > now() && p.scheduled_at <= dayAhead)
    .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
    .map(p => ({ id: p.id, title: p.title, channels: p.channels, scheduled_at: p.scheduled_at }));
  const failures = posts.filter(p => p.status === 'failed')
    .map(p => ({ id: p.id, title: p.title, error: p.error, attempts: p.attempts, scheduled_at: p.scheduled_at }));

  const recommendations = [];
  if (counts.pending_approval) recommendations.push(counts.pending_approval + ' post(s) waiting for human approval — approve or reject them so the agent can learn from the decision.');
  if (failures.length) recommendations.push(failures.length + ' failed post(s) need attention — check the error, fix the cause, then reschedule to retry.');
  const noMetrics = published24.filter(p => !p.metrics).length;
  if (noMetrics) recommendations.push(noMetrics + ' published post(s) have no metrics snapshot yet — run collect_metrics to refresh engagement data.');
  if (!upcoming.length) recommendations.push('Nothing scheduled in the next 24h — queue tomorrow\'s posts so the loop keeps running.');
  // Best posting hour (UTC) once there is enough measured data.
  const measured = posts.filter(p => p.status === 'published' && metrics[p.id]);
  if (measured.length >= 5) {
    const byHour = {};
    for (const p of measured) {
      const h = new Date(p.published_at || p.scheduled_at).getUTCHours();
      byHour[h] = byHour[h] || { n: 0, eng: 0 };
      byHour[h].n++; byHour[h].eng += engagement(metrics[p.id]);
    }
    const best = Object.entries(byHour).sort((a, b) => (b[1].eng / b[1].n) - (a[1].eng / a[1].n))[0];
    recommendations.push('Best posting hour so far: ' + String(best[0]).padStart(2, '0') + ':00 UTC (avg engagement ' + (best[1].eng / best[1].n).toFixed(1) + ' across ' + best[1].n + ' post(s)) — bias scheduling toward it.');
  } else {
    recommendations.push('Not enough measured posts yet for timing/topic patterns (' + measured.length + '/5) — keep publishing and collecting metrics.');
  }
  if (topPost && topPost.metrics.engagement > 0) recommendations.push('Top post got ' + topPost.metrics.engagement + ' engagement: "' + topPost.title + '" — make more like it.');

  const summary = 'Last 24h: ' + published24.length + ' published (' + totals.likes + ' likes, ' + totals.reposts + ' reposts, '
    + totals.replies + ' replies), ' + counts.pending_approval + ' pending approval, ' + upcoming.length
    + ' scheduled in the next 24h, ' + failures.length + ' failed.'
    + (topPost ? ' Top post: "' + topPost.title + '" (' + topPost.metrics.engagement + ' engagement).' : '');
  return {
    date: now().slice(0, 10), generated_at: now(), counts,
    published_last_24h: published24, totals, top_post: topPost,
    upcoming_next_24h: upcoming, failures, recommendations, summary
  };
}

// ---- Comment inbox + replies ----
// Only comments on the user's OWN published posts are synced. Bluesky reads
// via the public getPostThread API (no auth); Threads reads via
// GET /v1.0/{media-id}/replies, which requires threads_read_replies, and
// replies via a container with reply_to_id, which requires
// threads_manage_replies (+ threads_content_publish). Tokens granted before
// those scopes were added fail with a permission error: sync/reply then
// degrade with THREADS_REPLIES_PERMISSION_REQUIRED instead of pretending.
// Status flow: new -> drafted (agent reply waiting for human approval in
// review/manual mode, or sensitive content) -> replied; or ignored.
// Dedupe: UNIQUE(user_id, platform, external_id); re-sync never overwrites
// status/reply state.
const COMMENT_STATUSES = ['new', 'drafted', 'replied', 'ignored'];
function decorateComment(c) {
  if (!c) return c;
  const { user_id, ...pub } = c;
  return pub;
}
async function listComments(env, userId, filter = {}) {
  let rows;
  if (!env.DB) rows = memory.comments.filter(c => c.user_id === userId);
  else {
    await ensureSchema(env);
    rows = (await env.DB.prepare('SELECT * FROM comments WHERE user_id=? ORDER BY created_at DESC LIMIT 200').bind(userId).all()).results;
  }
  if (filter.status) rows = rows.filter(c => c.status === filter.status);
  if (filter.platform) rows = rows.filter(c => c.platform === filter.platform);
  return rows.slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).map(c => decorateComment({ ...c }));
}
async function getComment(env, id, userId) {
  if (!env.DB) return memory.comments.find(c => c.id === id && c.user_id === userId) || null;
  await ensureSchema(env);
  return env.DB.prepare('SELECT * FROM comments WHERE id=? AND user_id=?').bind(id, userId).first();
}
async function saveComment(env, c) {
  c.updated_at = now();
  if (!env.DB) {
    const i = memory.comments.findIndex(x => x.id === c.id);
    if (i >= 0) memory.comments[i] = { ...c }; else memory.comments.unshift({ ...c });
    return c;
  }
  await ensureSchema(env);
  await env.DB.prepare(`INSERT INTO comments(id,user_id,post_id,platform,external_id,external_cid,parent_external_id,root_external_id,root_cid,author_handle,author_name,body,created_at,status,reply_body,reply_external_id,replied_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET external_cid=excluded.external_cid,
    parent_external_id=excluded.parent_external_id, root_external_id=excluded.root_external_id, root_cid=excluded.root_cid,
    author_handle=excluded.author_handle, author_name=excluded.author_name, body=excluded.body,
    status=excluded.status, reply_body=excluded.reply_body, reply_external_id=excluded.reply_external_id,
    replied_at=excluded.replied_at, updated_at=excluded.updated_at WHERE comments.user_id=excluded.user_id`)
    .bind(c.id, c.user_id, c.post_id, c.platform, c.external_id, c.external_cid || null,
      c.parent_external_id || null, c.root_external_id || null, c.root_cid || null,
      c.author_handle || null, c.author_name || null, c.body || '', c.created_at, c.status,
      c.reply_body || null, c.reply_external_id || null, c.replied_at || null, c.updated_at).run();
  return c;
}
// Insert a synced comment or refresh its content fields; returns true when new.
async function upsertSyncedComment(env, incoming) {
  let existing = null;
  if (!env.DB) existing = memory.comments.find(c => c.user_id === incoming.user_id && c.platform === incoming.platform && c.external_id === incoming.external_id) || null;
  else {
    await ensureSchema(env);
    existing = await env.DB.prepare('SELECT * FROM comments WHERE user_id=? AND platform=? AND external_id=?')
      .bind(incoming.user_id, incoming.platform, incoming.external_id).first();
  }
  if (existing) {
    // Keep human/agent state (status, draft, reply receipt); refresh content.
    await saveComment(env, { ...existing,
      external_cid: incoming.external_cid || existing.external_cid,
      parent_external_id: incoming.parent_external_id || existing.parent_external_id,
      root_external_id: incoming.root_external_id || existing.root_external_id,
      root_cid: incoming.root_cid || existing.root_cid,
      author_handle: incoming.author_handle || existing.author_handle,
      author_name: incoming.author_name || existing.author_name,
      body: incoming.body || existing.body });
    return false;
  }
  await saveComment(env, { ...incoming, id: uid(), status: 'new', reply_body: null, reply_external_id: null, replied_at: null, updated_at: now() });
  return true;
}
function threadsPermissionError(message) {
  return /permission|scope|oauth|(#10)|(#200)|not authorized|unauthorized/i.test(String(message || ''));
}
async function syncBlueskyComments(env, post, rootUri) {
  const qs = new URLSearchParams({ uri: rootUri, depth: '10', parentHeight: '0' });
  const res = await fetch('https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread?' + qs.toString());
  if (!res.ok) throw new Error('Bluesky public API getPostThread ' + res.status);
  const data = await res.json();
  const thread = data.thread || {};
  const rootPost = thread.post || {};
  const rootDid = String(rootUri).match(/^at:\/\/([^/]+)\//)?.[1] || (rootPost.author && rootPost.author.did);
  let found = 0, created = 0;
  const walk = async (node, parentUri) => {
    for (const child of (node && node.replies) || []) {
      const cp = child && child.post;
      if (!cp || !cp.uri) continue;
      const author = cp.author || {};
      // Skip the post owner's own replies (including replies we sent).
      if (!(rootDid && author.did === rootDid)) {
        found++;
        const rec = cp.record || {};
        const isNew = await upsertSyncedComment(env, {
          user_id: post.user_id || OWNER_ID, post_id: post.id, platform: 'bluesky',
          external_id: cp.uri, external_cid: cp.cid || null,
          parent_external_id: (rec.reply && rec.reply.parent && rec.reply.parent.uri) || parentUri,
          root_external_id: (rec.reply && rec.reply.root && rec.reply.root.uri) || rootUri,
          root_cid: (rec.reply && rec.reply.root && rec.reply.root.cid) || rootPost.cid || null,
          author_handle: author.handle || null, author_name: author.displayName || null,
          body: String(rec.text || ''), created_at: rec.createdAt || cp.indexedAt || now()
        });
        if (isNew) created++;
      }
      await walk(child, cp.uri);
    }
  };
  await walk(thread, rootUri);
  return { found, created };
}
async function syncThreadsComments(env, post, mediaId) {
  const creds = await threadsCredentials(env, post.user_id || OWNER_ID).catch(e => { throw e; });
  if (!creds) {
    return { found: 0, created: 0, skipped: true,
      error: threadsConfigured(env)
        ? 'THREADS_NOT_CONNECTED: connect Threads in Settings to sync comments'
        : 'THREADS_NOT_CONFIGURED: Threads app is not set up yet' };
  }
  const qs = new URLSearchParams({
    fields: 'id,text,username,timestamp,root_post,replied_to,is_reply,is_reply_owned_by_me,hide_status',
    reverse: 'false', access_token: creds.access_token
  });
  const res = await fetch(THREADS_GRAPH + '/v1.0/' + encodeURIComponent(mediaId) + '/replies?' + qs.toString());
  if (!res.ok) {
    const err = await threadsGraphError(res, 'replies fetch');
    if (threadsPermissionError(err.message)) {
      return { found: 0, created: 0, skipped: true, permission_required: true,
        error: 'THREADS_REPLIES_PERMISSION_REQUIRED: reading Threads replies needs the threads_read_replies permission; add it (and threads_manage_replies for replying) in the Meta app, then reconnect Threads. Detail: ' + err.message };
    }
    throw err;
  }
  const data = await res.json();
  let found = 0, created = 0;
  for (const item of data.data || []) {
    if (!item || !item.id) continue;
    if (item.is_reply_owned_by_me || (item.username && creds.username && item.username === creds.username)) continue;
    found++;
    const isNew = await upsertSyncedComment(env, {
      user_id: post.user_id || OWNER_ID, post_id: post.id, platform: 'threads',
      external_id: String(item.id), external_cid: null,
      parent_external_id: item.replied_to ? String(item.replied_to.id || item.replied_to) : mediaId,
      root_external_id: item.root_post ? String(item.root_post.id || item.root_post) : mediaId,
      root_cid: null,
      author_handle: item.username || null, author_name: item.username || null,
      body: String(item.text || ''), created_at: item.timestamp || now()
    });
    if (isNew) created++;
  }
  return { found, created };
}
async function syncComments(env, userId = null) {
  const posts = (await listPosts(env, userId)).filter(p => p.status === 'published');
  const results = [];
  let found = 0, created = 0, checked = 0;
  for (const p of posts) {
    const ids = p.external_ids && typeof p.external_ids === 'object' ? p.external_ids : {};
    const bskyUri = ids.bluesky || (String(p.external_id || '').startsWith('at://') ? p.external_id : null);
    if (bskyUri) {
      checked++;
      try {
        const r = await syncBlueskyComments(env, p, bskyUri);
        found += r.found; created += r.created;
        results.push({ post_id: p.id, platform: 'bluesky', ok: true, ...r });
      } catch (e) { results.push({ post_id: p.id, platform: 'bluesky', ok: false, error: String(e.message || e) }); }
    }
    if (ids.threads) {
      checked++;
      try {
        const r = await syncThreadsComments(env, p, ids.threads);
        found += r.found; created += r.created;
        results.push({ post_id: p.id, platform: 'threads', ok: !r.skipped, ...r });
      } catch (e) { results.push({ post_id: p.id, platform: 'threads', ok: false, error: String(e.message || e) }); }
    }
  }
  if (userId) await log(env, 'comments_synced', { checked, found, created }, null, userId);
  return { synced_at: now(), checked_posts: checked, found, created, results };
}
async function blueskyCidFor(uri) {
  const res = await fetch('https://public.api.bsky.app/xrpc/app.bsky.feed.getPosts?uris=' + encodeURIComponent(uri)).catch(() => null);
  if (!res || !res.ok) return null;
  const data = await res.json().catch(() => ({}));
  const post = (data.posts || [])[0];
  return post ? post.cid || null : null;
}
async function sendBlueskyReply(env, comment, body) {
  if (Array.from(body).length > 300) {
    throw Object.assign(new Error('BLUESKY_TEXT_TOO_LONG: Bluesky replies are limited to 300 characters (this reply is ' + Array.from(body).length + ')'), { status: 400 });
  }
  const creds = await blueskyCredentials(env, comment.user_id);
  if (!creds) throw Object.assign(new Error('BLUESKY_NOT_CONNECTED: connect a Bluesky handle + app password in Settings'), { status: 503 });
  const post = await getPost(env, comment.post_id, comment.user_id);
  const rootUri = comment.root_external_id
    || (post && post.external_ids && post.external_ids.bluesky)
    || (post && String(post.external_id || '').startsWith('at://') ? post.external_id : null)
    || comment.parent_external_id || comment.external_id;
  let rootCid = comment.root_cid || null;
  let parentCid = comment.external_cid || null;
  if (!rootCid) rootCid = await blueskyCidFor(rootUri);
  if (!parentCid) parentCid = await blueskyCidFor(comment.external_id);
  if (!rootCid || !parentCid) throw new Error('BLUESKY_REPLY_REF_MISSING: could not resolve root/parent cid for reply; sync comments again and retry');
  const login = await fetch('https://bsky.social/xrpc/com.atproto.server.createSession', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ identifier: creds.handle, password: creds.app_password })
  });
  if (!login.ok) throw new Error('Bluesky login failed: ' + login.status);
  const session = await login.json();
  const record = {
    $type: 'app.bsky.feed.post', text: body, createdAt: now(),
    reply: { root: { uri: rootUri, cid: rootCid }, parent: { uri: comment.external_id, cid: parentCid } }
  };
  const res = await fetch('https://bsky.social/xrpc/com.atproto.repo.createRecord', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + session.accessJwt },
    body: JSON.stringify({ repo: session.did, collection: 'app.bsky.feed.post', record })
  });
  if (!res.ok) throw new Error('Bluesky reply failed: ' + res.status + ' ' + (await res.text()).slice(0, 200));
  return (await res.json()).uri;
}
async function sendThreadsReply(env, comment, body) {
  validateThreadsText(body, ['threads']);
  const creds = await threadsCredentials(env, comment.user_id);
  if (!creds) throw Object.assign(new Error(threadsConfigured(env)
    ? 'THREADS_NOT_CONNECTED: connect Threads in Settings'
    : 'THREADS_NOT_CONFIGURED: Threads app is not set up yet'), { status: 503 });
  let containerId;
  try {
    containerId = await threadsContainer(env, creds, { media_type: 'TEXT', text: body, reply_to_id: comment.external_id });
  } catch (e) {
    if (threadsPermissionError(e.message)) {
      throw Object.assign(new Error('THREADS_REPLIES_PERMISSION_REQUIRED: replying on Threads needs the threads_manage_replies permission (plus threads_content_publish); add it in the Meta app, then reconnect Threads. Detail: ' + e.message), { status: 403 });
    }
    throw e;
  }
  await waitThreadsContainer(env, creds, containerId);
  const pubQs = new URLSearchParams({ creation_id: containerId, access_token: creds.access_token });
  const pubRes = await fetch(THREADS_GRAPH + '/v1.0/' + encodeURIComponent(creds.user_id) + '/threads_publish?' + pubQs.toString(), { method: 'POST' });
  if (!pubRes.ok) {
    const err = await threadsGraphError(pubRes, 'reply publish');
    if (threadsPermissionError(err.message)) {
      throw Object.assign(new Error('THREADS_REPLIES_PERMISSION_REQUIRED: replying on Threads needs the threads_manage_replies permission; add it in the Meta app, then reconnect Threads. Detail: ' + err.message), { status: 403 });
    }
    throw err;
  }
  const published = await pubRes.json();
  if (!published.id) throw new Error('THREADS_API_ERROR: reply publish returned no id');
  return String(published.id);
}
async function deliverReply(env, comment, body) {
  const externalId = comment.platform === 'threads'
    ? await sendThreadsReply(env, comment, body)
    : await sendBlueskyReply(env, comment, body);
  comment.status = 'replied';
  comment.reply_body = body;
  comment.reply_external_id = externalId;
  comment.replied_at = now();
  await saveComment(env, comment);
  await log(env, 'comment_replied', { comment_id: comment.id, platform: comment.platform, author_handle: comment.author_handle, reply_external_id: externalId }, comment.post_id, comment.user_id);
  return decorateComment({ ...comment });
}
// Agent/API submissions follow approval_mode (review/manual -> drafted for
// human approval; auto -> send now). Sensitive replies (links/price claims)
// always wait for a human unless the human sends/approves directly.
// source 'ui'/'human' (console session) sends immediately.
async function submitReply(env, id, body, source = 'api', userId = OWNER_ID, opts = {}) {
  const text = String(body || '').trim();
  if (!text) throw Object.assign(new Error('body is required'), { status: 400 });
  const comment = await getComment(env, id, userId);
  if (!comment) return null;
  if (comment.status === 'replied') throw Object.assign(new Error('comment already replied'), { status: 409 });
  if (comment.status === 'ignored') throw Object.assign(new Error('comment is ignored; un-ignore by syncing is not supported, reply from the platform instead'), { status: 409 });
  const human = source === 'ui' || source === 'human';
  const settings = await getSettings(env, userId);
  const needsApproval = !human && (opts.draft === true || settings.approval_mode !== 'auto' || SENSITIVE.test(text));
  if (needsApproval) {
    comment.status = 'drafted';
    comment.reply_body = text;
    await saveComment(env, comment);
    await log(env, 'comment_reply_drafted', { comment_id: comment.id, platform: comment.platform, author_handle: comment.author_handle }, comment.post_id, userId);
    return decorateComment({ ...comment });
  }
  return deliverReply(env, comment, text);
}
async function approveCommentReply(env, id, bodyOverride, userId = OWNER_ID) {
  const comment = await getComment(env, id, userId);
  if (!comment) return null;
  if (comment.status === 'replied') throw Object.assign(new Error('comment already replied'), { status: 409 });
  const text = String(bodyOverride || comment.reply_body || '').trim();
  if (!text) throw Object.assign(new Error('no reply draft to approve: send body with the approval or draft a reply first'), { status: 400 });
  return deliverReply(env, comment, text);
}
async function ignoreComment(env, id, userId = OWNER_ID) {
  const comment = await getComment(env, id, userId);
  if (!comment) return null;
  if (comment.status === 'replied') throw Object.assign(new Error('comment already replied'), { status: 409 });
  comment.status = 'ignored';
  await saveComment(env, comment);
  await log(env, 'comment_ignored', { comment_id: comment.id, platform: comment.platform, author_handle: comment.author_handle }, comment.post_id, userId);
  return decorateComment({ ...comment });
}

const TOOLS = [
  { name: 'create_post', description: 'Create and schedule a post for the personal agent hub. Channels: bluesky (300 chars) and threads (500 chars, Beta — only publishes when the user connected Threads in Settings) publish for real; other channels land manual-ready. Bodies over 500 chars with threads selected are rejected (THREADS_TEXT_TOO_LONG). For images, register an external image URL first via REST POST /api/media/url (preferred; Loopcast stores only the link) or upload via POST /api/media (KV fallback), then pass the returned ids as media_ids (max 4).', inputSchema: { type: 'object', properties: { title: { type: 'string' }, body: { type: 'string' }, channels: { type: 'array', items: { type: 'string' } }, scheduled_at: { type: 'string', description: 'ISO 8601 UTC' }, media_ids: { type: 'array', items: { type: 'string' }, description: 'Media ids from POST /api/media/url or POST /api/media, max 4' } }, required: ['body'] } },
  { name: 'list_queue', description: 'List scheduled and recent posts', inputSchema: { type: 'object', properties: {} } },
  { name: 'reschedule_post', description: 'Move a post to a new time', inputSchema: { type: 'object', properties: { id: { type: 'string' }, scheduled_at: { type: 'string' } }, required: ['id', 'scheduled_at'] } },
  { name: 'update_post', description: 'Edit an unpublished post: any subset of title, body, channels, media_ids (max 4, from POST /api/media/url or /api/media), scheduled_at. Published posts cannot be edited. Content edits to a scheduled post re-run the approval policy and may return it to pending_approval.', inputSchema: { type: 'object', properties: { id: { type: 'string' }, title: { type: 'string' }, body: { type: 'string' }, channels: { type: 'array', items: { type: 'string' } }, scheduled_at: { type: 'string', description: 'ISO 8601 UTC' }, media_ids: { type: 'array', items: { type: 'string' }, description: 'Replacement media ids, max 4; empty array removes images' } }, required: ['id'] } },
  { name: 'delete_post', description: 'Delete an unpublished post. Published posts cannot be deleted (receipts are kept).', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
  { name: 'publish_due', description: 'Publish all due posts now (connected channels only)', inputSchema: { type: 'object', properties: {} } },
  { name: 'get_logs', description: 'Read recent agent action logs', inputSchema: { type: 'object', properties: {} } },
  { name: 'get_post_status', description: 'Get one post status (pending_approval/scheduled/published/failed/rejected)', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
  { name: 'get_receipt', description: 'Get full lifecycle receipt (audit events) for one post', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
  { name: 'get_daily_report', description: 'Daily report: counts, last-24h published with engagement metrics, top post, upcoming, failures, recommendations. Read every morning and adjust topics/timing.', inputSchema: { type: 'object', properties: {} } },
  { name: 'collect_metrics', description: 'Collect fresh engagement metrics (likes/reposts/replies/quotes) for published Bluesky and Threads posts now', inputSchema: { type: 'object', properties: {} } },
  { name: 'list_comments', description: 'List comments on the user\'s own published posts (comment inbox). Set sync=true to fetch fresh comments first (Bluesky public API; Threads needs threads_read_replies, otherwise results report THREADS_REPLIES_PERMISSION_REQUIRED). Filter by status: new, drafted (reply waiting for human approval), replied, ignored.', inputSchema: { type: 'object', properties: { status: { type: 'string', description: 'new | drafted | replied | ignored' }, platform: { type: 'string', description: 'bluesky | threads' }, sync: { type: 'boolean', description: 'Sync fresh comments before listing' } } } },
  { name: 'reply_comment', description: 'Reply to a comment from list_comments. Follows approval_mode: in review/manual mode (or for links/price claims) the reply is saved as a draft (status drafted) for the human to approve in the console; in auto mode it sends immediately. Bluesky replies max 300 chars, Threads max 500. Never claim a drafted reply was sent.', inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'Comment id from list_comments' }, body: { type: 'string' } }, required: ['id', 'body'] } }
];

async function mcp(env, body, user) {
  const userId = user.id;
  const { id, method, params } = body || {};
  const reply = result => json({ jsonrpc: '2.0', id: id ?? null, result });
  if (typeof method === 'string' && method.startsWith('notifications/')) return new Response(null, { status: 202 });
  if (method === 'initialize') return reply({ protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'loopcast', version: '0.1.0' } });
  if (method === 'tools/list') return reply({ tools: TOOLS });
  if (method === 'tools/call') {
    const { name, arguments: args = {} } = params || {};
    let result;
    if (name === 'create_post') result = await createPost(env, args, 'mcp', userId);
    else if (name === 'list_queue') result = await listPosts(env, userId);
    else if (name === 'reschedule_post') result = (await reschedule(env, args.id, args.scheduled_at, userId)) || { error: 'not found' };
    else if (name === 'update_post') result = (await updatePost(env, args.id, args, 'mcp', userId)) || { error: 'not found' };
    else if (name === 'delete_post') result = (await deletePost(env, args.id, userId)) || { error: 'not found' };
    else if (name === 'publish_due') result = await publishDue(env, userId);
    else if (name === 'get_logs') result = await listLogs(env, userId);
    else if (name === 'get_post_status') { const p = await getPost(env, args.id, userId); result = p ? { id: p.id, status: p.status, scheduled_at: p.scheduled_at, external_id: p.external_id, external_ids: p.external_ids, error: p.error, reject_reason: p.reject_reason, media_ids: p.media_ids, media_urls: p.media_urls } : { error: 'not found' }; }
    else if (name === 'get_receipt') result = (await postReceipt(env, args.id, userId)) || { error: 'not found' };
    else if (name === 'get_daily_report') result = await dailyReport(env, userId);
    else if (name === 'collect_metrics') result = await collectMetrics(env, userId);
    else if (name === 'list_comments') {
      const syncResult = args.sync ? await syncComments(env, userId) : null;
      result = { comments: await listComments(env, userId, { status: args.status, platform: args.platform }), sync: syncResult };
    }
    else if (name === 'reply_comment') result = (await submitReply(env, args.id, args.body, 'mcp', userId)) || { error: 'not found' };
    else return json({ jsonrpc: '2.0', id: id ?? null, error: { code: -32602, message: 'Unknown tool ' + name } });
    return reply({ content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] });
  }
  return json({ jsonrpc: '2.0', id: id ?? null, error: { code: -32601, message: 'Method not found' } });
}

// ---- Legacy Loopcast creator pipeline (kept, now behind API_KEY auth) ----
const DIFFICULTY_COST = { low: 1.0, mid: 1.6, high: 2.4 };
function computeScore(expectedViews, difficulty, sourceType, expiresAt, nowSec) {
  const cost = DIFFICULTY_COST[difficulty] ?? 1.5;
  let base = (expectedViews / 1000) * 18 / cost;
  if (sourceType === 'loopback') base *= 1.15;
  if (sourceType === 'hot' && expiresAt && nowSec > expiresAt) base *= 0.55;
  return Math.max(1, Math.min(99, Math.round(base)));
}
async function legacyRoutes(request, env, url, user) {
  const path = url.pathname;
  const isLegacy = path === '/api/bootstrap' || path === '/api/ideas/rescore' || path === '/api/schedules'
    || path === '/api/insights/loopback' || /^\/api\/(assets|contents|schedules)\/[^/]+\/(to-idea|render|fallback-export)$/.test(path);
  if (!isLegacy) return null;
  if (!user || user.id !== OWNER_ID) return json({ error: 'not found' }, 404); // legacy pipeline is owner-only
  if (!env.DB) return json({ error: 'D1 binding DB not configured' }, 503);
  const userId = request.headers.get('X-User-Id') || 'user_derek';
  const nowSec = Math.floor(Date.now() / 1000);

  if (request.method === 'GET' && path === '/api/bootstrap') {
    const user = await env.DB.prepare(
      'SELECT id, email, display_name, plan_tier, monthly_quota, used_quota, topup_remaining, period_reset_at FROM users WHERE id = ?'
    ).bind(userId).first();
    const ideas = await env.DB.prepare(
      'SELECT * FROM content_objects WHERE user_id = ? AND stage >= 1 ORDER BY score DESC, updated_at DESC'
    ).bind(userId).all();
    const schedules = await env.DB.prepare(
      `SELECT s.*, c.title FROM schedules s JOIN content_objects c ON c.id = s.content_id
       WHERE s.user_id = ? ORDER BY s.scheduled_at ASC`
    ).bind(userId).all();
    return json({ user, ideas: ideas.results, schedules: schedules.results });
  }
  const toIdea = path.match(/^\/api\/assets\/([^/]+)\/to-idea$/);
  if (request.method === 'POST' && toIdea) {
    const row = await env.DB.prepare('SELECT * FROM content_objects WHERE id = ? AND user_id = ?').bind(toIdea[1], userId).first();
    if (!row) return json({ error: 'Asset not found' }, 404);
    const score = computeScore(row.expected_views, row.difficulty, row.source_type, row.expires_at, nowSec);
    await env.DB.prepare('UPDATE content_objects SET stage = MAX(stage, 1), score = ?, updated_at = ? WHERE id = ? AND user_id = ?')
      .bind(score, nowSec, toIdea[1], userId).run();
    return json({ ok: true, id: toIdea[1], stage: Math.max(row.stage, 1), score });
  }
  if (request.method === 'POST' && path === '/api/ideas/rescore') {
    const rows = await env.DB.prepare(
      'SELECT id, expected_views, difficulty, source_type, expires_at FROM content_objects WHERE user_id = ? AND stage >= 1'
    ).bind(userId).all();
    const stmts = (rows.results || []).map(r => env.DB.prepare('UPDATE content_objects SET score = ?, updated_at = ? WHERE id = ?')
      .bind(computeScore(r.expected_views, r.difficulty, r.source_type, r.expires_at, nowSec), nowSec, r.id));
    if (stmts.length) await env.DB.batch(stmts);
    return json({ ok: true, updated: stmts.length });
  }
  const render = path.match(/^\/api\/contents\/([^/]+)\/render$/);
  if (request.method === 'POST' && render) {
    const body = await request.json().catch(() => ({}));
    const pipeline = body.pipeline === 'ai_video' ? 'ai_video' : 'motion_graphics';
    const content = await env.DB.prepare('SELECT * FROM content_objects WHERE id = ? AND user_id = ?').bind(render[1], userId).first();
    if (!content) return json({ error: 'Content not found' }, 404);
    const user = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first();
    if (!user) return json({ error: 'User not found' }, 404);
    const nextRenderCount = (content.render_count || 0) + 1;
    let chargeMode = 'free_rerender', deltaQuota = 0, deltaTopup = 0;
    if (!content.quota_charged) {
      if (user.used_quota < user.monthly_quota) { chargeMode = 'initial_monthly'; deltaQuota = 1; }
      else if (user.topup_remaining > 0) { chargeMode = 'initial_topup'; deltaTopup = -1; }
      else return json({ error: 'QUOTA_EXCEEDED', message: 'monthly quota and topup exhausted' }, 402);
    } else if (nextRenderCount > 3) {
      if (user.topup_remaining <= 0) return json({ error: 'RERENDER_TOPUP_REQUIRED', message: 'free rerenders exhausted' }, 402);
      chargeMode = 'paid_rerender'; deltaTopup = -1;
    }
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET used_quota = used_quota + ?, topup_remaining = topup_remaining + ? WHERE id = ?').bind(deltaQuota, deltaTopup, userId),
      env.DB.prepare('UPDATE content_objects SET render_count = ?, quota_charged = 1, stage = MAX(stage, 3), updated_at = ? WHERE id = ?').bind(nextRenderCount, nowSec, render[1]),
      env.DB.prepare('INSERT INTO quota_ledger (id, user_id, content_id, action, delta_quota, delta_topup, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind('ql_' + crypto.randomUUID(), userId, render[1], chargeMode, deltaQuota, deltaTopup, nowSec),
    ]);
    return json({ ok: true, pipeline, render_count: nextRenderCount, charge_mode: chargeMode, delta_quota: deltaQuota, delta_topup: deltaTopup });
  }
  if (request.method === 'POST' && path === '/api/schedules') {
    const body = await request.json().catch(() => ({}));
    if (!body.content_id || !body.platform || !Number.isFinite(body.scheduled_at)) return json({ error: 'content_id, platform, scheduled_at (unix seconds) required' }, 400);
    const id = 'sch_' + crypto.randomUUID();
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO schedules (id, user_id, content_id, platform, aspect_ratio, custom_copy, scheduled_at, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'scheduled')`)
        .bind(id, userId, body.content_id, body.platform, body.aspect_ratio || '9:16', body.custom_copy || null, body.scheduled_at),
      env.DB.prepare('UPDATE content_objects SET stage = MAX(stage, 4), updated_at = ? WHERE id = ? AND user_id = ?').bind(nowSec, body.content_id, userId),
    ]);
    return json({ ok: true, id }, 201);
  }
  const fb = path.match(/^\/api\/schedules\/([^/]+)\/fallback-export$/);
  if (request.method === 'POST' && fb) {
    const bundleKey = `exports/${userId}/${fb[1]}.zip`;
    await env.DB.prepare("UPDATE schedules SET status = 'failed_fallback', fallback_bundle_key = ? WHERE id = ? AND user_id = ?")
      .bind(bundleKey, fb[1], userId).run();
    return json({ ok: true, status: 'failed_fallback', bundle_key: bundleKey, download_url: '/api/exports/' + encodeURIComponent(bundleKey) });
  }
  if (request.method === 'POST' && path === '/api/insights/loopback') {
    const body = await request.json().catch(() => ({}));
    const titles = body.titles?.length ? body.titles : [
      'Hook with the conclusion in 3 seconds + contrast + closing question (template)',
      'Why the most hands-off tools get cancelled first',
    ];
    const created = titles.map(t => {
      const id = 'cnt_' + crypto.randomUUID();
      const score = computeScore(9500, 'low', 'loopback', null, nowSec);
      return { id, title: t, score, stmt: env.DB.prepare(
        `INSERT INTO content_objects (id, user_id, title, stage, source_type, difficulty, expected_views, score, status, created_at, updated_at)
         VALUES (?, ?, ?, 1, 'loopback', 'low', 9500, ?, 'draft', ?, ?)`).bind(id, userId, t, score, nowSec, nowSec) };
    });
    await env.DB.batch(created.map(c => c.stmt));
    return json({ ok: true, items: created.map(({ id, title, score }) => ({ id, title, score })) }, 201);
  }
  return json({ error: 'Not found' }, 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return json({});
    if (url.pathname === '/') return new Response(LANDING_HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    if (url.pathname === '/app') return new Response(HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    if (url.pathname === '/health') return json({ ok: true, storage: env.DB ? 'd1' : 'memory-demo', media_storage: env.MEDIA_KV ? 'kv+url' : 'url-only', threads: threadsConfigured(env) ? 'configured' : 'not-configured', time: now() });
    const mediaFile = url.pathname.match(/^\/api\/media\/([^/]+)$/);
    if (mediaFile && req.method === 'GET') {
      // Public preview/platform fetch: unguessable uuid id, no key required.
      try {
        const fileRes = await serveMedia(env, mediaFile[1]);
        return fileRes || json({ error: 'media not found' }, 404);
      } catch (e) { return json({ error: String(e.message || e) }, e.status || 500); }
    }
    try {
    // Public auth endpoints (registration open, early access).
    if (url.pathname === '/api/auth/register' && req.method === 'POST') {
      return json(await registerUser(env, await req.json().catch(() => ({}))), 201);
    }
    if (url.pathname === '/api/auth/login' && req.method === 'POST') {
      return json(await loginUser(env, await req.json().catch(() => ({}))));
    }
    if (url.pathname === '/auth/threads/callback' && req.method === 'GET') {
      // Meta redirects the browser here; the signed state identifies the user.
      try {
        if (url.searchParams.get('error')) throw new Error('THREADS_OAUTH_DENIED: ' + (url.searchParams.get('error_description') || url.searchParams.get('error')));
        const out = await connectThreads(env, url.searchParams.get('code'), url.searchParams.get('state'));
        return new Response(null, { status: 302, headers: { location: '/app?threads=connected&handle=' + encodeURIComponent(out.handle) } });
      } catch (e) {
        const detail = String(e.message || e).slice(0, 300);
        return new Response(null, { status: 302, headers: { location: '/app?threads=error&reason=' + encodeURIComponent(detail) } });
      }
    }
    const user = await resolveUser(req, env);
    if (!user) return json({ error: 'unauthorized' }, 401);
    const userId = user.id;
    if (url.pathname === '/api/auth/me' && req.method === 'GET') {
      return json({ user: { id: user.id, email: user.email || null }, auth_type: user.auth_type });
    }
    if (url.pathname === '/api/auth/logout' && req.method === 'POST') {
      return json(await logoutSession(env, user));
    }
    if (url.pathname === '/api/keys' && req.method === 'GET') {
      requireSession(user); return json(await listApiKeys(env, userId));
    }
    if (url.pathname === '/api/keys' && req.method === 'POST') {
      requireSession(user);
      const body = await req.json().catch(() => ({}));
      const created = await createApiKey(env, userId, body.name);
      return json({ api_key: created.key, key: created.record }, 201);
    }
    const keyRoute = url.pathname.match(/^\/api\/keys\/([^/]+)$/);
    if (keyRoute && req.method === 'DELETE') {
      requireSession(user);
      const out = await revokeApiKey(env, userId, keyRoute[1]);
      return out ? json({ ok: true, key: out }) : json({ error: 'not found' }, 404);
    }
    if (url.pathname === '/api/channels' && req.method === 'GET') {
      return json(await listChannels(env, userId));
    }
    if (url.pathname === '/auth/threads/start' && req.method === 'GET') {
      requireSession(user); // API keys cannot connect channel credentials
      const authorizeUrl = await threadsAuthorizeUrl(env, user); // 503 THREADS_NOT_CONFIGURED until Meta app exists
      if (url.searchParams.get('format') === 'json') return json({ authorize_url: authorizeUrl });
      return new Response(null, { status: 302, headers: { location: authorizeUrl } });
    }
    if (url.pathname === '/api/channels/bluesky' && req.method === 'POST') {
      requireSession(user);
      return json(await connectBluesky(env, userId, await req.json().catch(() => ({}))), 201);
    }
    const channelRoute = url.pathname.match(/^\/api\/channels\/([^/]+)$/);
    if (channelRoute && req.method === 'DELETE') {
      requireSession(user);
      const out = await disconnectChannel(env, userId, channelRoute[1]);
      return out ? json(out) : json({ error: 'not found' }, 404);
    }
    if (url.pathname === '/api/media/url' && req.method === 'POST') return json(await registerUrlMedia(env, await req.json().catch(() => ({})), userId), 201);
    if (url.pathname === '/api/media' && req.method === 'POST') return json(await uploadMedia(env, req, userId), 201);
    if (url.pathname === '/api/media' && req.method === 'GET') return json(await listMedia(env, userId));
    if (mediaFile && req.method === 'DELETE') {
      return (await deleteMedia(env, mediaFile[1], userId)) ? json({ ok: true }) : json({ error: 'media not found' }, 404);
    }
    if (url.pathname === '/mcp' && req.method === 'POST') return await mcp(env, await req.json().catch(() => ({})), user);
    if (url.pathname === '/api/posts' && req.method === 'GET') return json(await listPosts(env, userId));
    if (url.pathname === '/api/posts' && req.method === 'POST') return json(await createPost(env, await req.json().catch(() => ({})), 'api', userId), 201);
    if (url.pathname === '/api/logs' && req.method === 'GET') return json(await listLogs(env, userId));
    if (url.pathname === '/api/settings' && req.method === 'GET') return json(await settingsResponse(env, userId));
    if (url.pathname === '/api/settings' && req.method === 'PUT') {
      await updateSettings(env, await req.json().catch(() => ({})), userId);
      return json(await settingsResponse(env, userId));
    }
    if (url.pathname === '/api/publish-due' && req.method === 'POST') return json(await publishDue(env, userId));
    if (url.pathname === '/api/metrics/collect' && req.method === 'POST') return json(await collectMetrics(env, userId));
    if (url.pathname === '/api/report/daily' && req.method === 'GET') return json(await dailyReport(env, userId));
    if (url.pathname === '/api/comments' && req.method === 'GET') {
      return json(await listComments(env, userId, { status: url.searchParams.get('status') || undefined, platform: url.searchParams.get('platform') || undefined }));
    }
    if (url.pathname === '/api/comments/sync' && req.method === 'POST') return json(await syncComments(env, userId));
    const commentAct = url.pathname.match(/^\/api\/comments\/([^/]+)\/(reply|approve|ignore)$/);
    if (commentAct && req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      let out = null;
      if (commentAct[2] === 'reply') {
        // Console session = human sending directly; API key / legacy key =
        // agent submission, which follows approval_mode (draft in review).
        const source = user.auth_type === 'session' ? 'ui' : 'api';
        out = await submitReply(env, commentAct[1], body.body, body.source || source, userId, { draft: body.draft === true });
      } else if (commentAct[2] === 'approve') {
        out = await approveCommentReply(env, commentAct[1], body.body, userId);
      } else {
        out = await ignoreComment(env, commentAct[1], userId);
      }
      return out ? json(out) : json({ error: 'not found' }, 404);
    }
    const act = url.pathname.match(/^\/api\/posts\/([^/]+)\/(approve|reject|receipt)$/);
    if (act && act[2] === 'receipt' && req.method === 'GET') {
      const r = await postReceipt(env, act[1], userId);
      return r ? json(r) : json({ error: 'not found' }, 404);
    }
    if (act && act[2] === 'approve' && req.method === 'POST') {
      const p = await approvePost(env, act[1], userId);
      return p ? json(p) : json({ error: 'not found' }, 404);
    }
    if (act && act[2] === 'reject' && req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const p = await rejectPost(env, act[1], body.reason, userId);
      return p ? json(p) : json({ error: 'not found' }, 404);
    }
    if (url.pathname === '/api/cron/run' && req.method === 'POST') {
      if (userId !== OWNER_ID) return json({ error: 'not found' }, 404);
      const mode = url.searchParams.get('mode') || 'all';
      const nowSec = Math.floor(Date.now() / 1000);
      const out = {};
      if (mode === 'all' || mode === 'hub') out.hub = await publishDue(env);
      if (env.DB && (mode === 'all' || mode === 'schedule')) out.schedule = await runScheduleCron(env, nowSec);
      if (env.DB && (mode === 'all' || mode === 'loopback')) out.loopback = await runYoutubeLoopbackCron(env, nowSec);
      if (mode === 'all' || mode === 'metrics') out.metrics = await collectMetrics(env);
      if (mode === 'all' || mode === 'threads-refresh') out.threads_refresh = await refreshExpiringThreadsTokens(env);
      if (mode === 'all' || mode === 'comments') out.comments = await syncComments(env);
      return json(out);
    }
    const legacy = await legacyRoutes(req, env, url, user);
    if (legacy) return legacy;
    const m = url.pathname.match(/^\/api\/posts\/([^/]+)$/);
    if (m && req.method === 'PATCH') {
      const body = await req.json().catch(() => ({}));
      const p = await updatePost(env, m[1], body, body.source || 'api', userId);
      return p ? json(p) : json({ error: 'not found' }, 404);
    }
    if (m && req.method === 'GET') { const p = await getPost(env, m[1], userId); return p ? json(p) : json({ error: 'not found' }, 404); }
    if (m && req.method === 'DELETE') {
      const out = await deletePost(env, m[1], userId);
      return out ? json(out) : json({ error: 'not found' }, 404);
    }
    return json({ error: 'not found' }, 404);
    } catch (e) { return json({ error: String(e.message || e) }, e.status || 500); }
  },
  async scheduled(event, env, ctx) {
    const nowSec = Math.floor(Date.now() / 1000);
    if (event.cron === '0 2 * * *') {
      ctx.waitUntil((async () => {
        await refreshExpiringThreadsTokens(env).catch(() => {}); // keep 60d Threads tokens alive
        await collectMetrics(env); // daily engagement snapshots feed the report
        await syncComments(env).catch(() => {}); // daily comment inbox sync (own posts only)
        if (env.DB) await runYoutubeLoopbackCron(env, nowSec);
      })());
    } else {
      ctx.waitUntil((async () => {
        await publishDue(env);
        if (env.DB) await runScheduleCron(env, nowSec);
      })());
    }
  }
};
