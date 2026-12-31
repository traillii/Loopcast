// Loopcast: personal AI Agent publishing hub (control layer) + legacy creator pipeline.
// Moat stage 1-2: approval policy + publish receipts/audit. Stage 3 reliability:
// claim-before-publish, retry cap. Stage 5: human supervision calendar UI.
// Storage: D1 binding DB when present, in-memory fallback for local demo/smoke tests.
// @ts-nocheck -- pragmatic typing; wrangler/esbuild bundles, tsc not in deploy path.
import { runScheduleCron, runYoutubeLoopbackCron } from './cron';

export interface Env {
  DB?: D1Database;
  MEDIA_BUCKET?: R2Bucket;
  API_KEY?: string;
  ALLOW_OPEN_DEMO?: string;
  APPROVAL_MODE?: string; // auto | review (default) | manual
  DAILY_POST_CAP?: string;
  BLUESKY_HANDLE?: string;
  BLUESKY_APP_PASSWORD?: string;
  YOUTUBE_API_KEY?: string;
  YT_DAILY_QUOTA_LIMIT?: string;
  YT_UPLOAD_COST?: string;
}

const memory = { posts: [], logs: [] };
const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-headers': 'content-type,authorization,x-api-key', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS' }
});

async function listPosts(env) {
  if (!env.DB) return [...memory.posts].sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  const { results } = await env.DB.prepare('SELECT * FROM posts ORDER BY scheduled_at ASC').all();
  return results.map(r => ({ ...r, channels: JSON.parse(r.channels || '[]') }));
}
async function getPost(env, id) {
  if (!env.DB) return memory.posts.find(p => p.id === id) || null;
  const r = await env.DB.prepare('SELECT * FROM posts WHERE id=?').bind(id).first();
  return r ? { ...r, channels: JSON.parse(r.channels || '[]') } : null;
}
async function savePost(env, p) {
  if (!env.DB) {
    const i = memory.posts.findIndex(x => x.id === p.id);
    if (i >= 0) memory.posts[i] = p; else memory.posts.push(p);
    return p;
  }
  await env.DB.prepare(`INSERT INTO posts(id,title,body,channels,scheduled_at,status,source,external_id,error,attempts,reject_reason,approved_at,published_at,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,body=excluded.body,channels=excluded.channels,
    scheduled_at=excluded.scheduled_at,status=excluded.status,source=excluded.source,external_id=excluded.external_id,error=excluded.error,attempts=excluded.attempts,
    reject_reason=excluded.reject_reason,approved_at=excluded.approved_at,published_at=excluded.published_at,updated_at=excluded.updated_at`)
    .bind(p.id, p.title, p.body, JSON.stringify(p.channels), p.scheduled_at, p.status, p.source, p.external_id || null, p.error || null, p.attempts || 0,
      p.reject_reason || null, p.approved_at || null, p.published_at || null, p.created_at, p.updated_at).run();
  return p;
}
async function deletePost(env, id) {
  if (!env.DB) memory.posts = memory.posts.filter(p => p.id !== id);
  else await env.DB.prepare('DELETE FROM posts WHERE id=?').bind(id).run();
}
async function log(env, action, detail, postId = null) {
  const row = { id: uid(), post_id: postId, action, detail: typeof detail === 'string' ? detail : JSON.stringify(detail || {}), created_at: now() };
  if (!env.DB) memory.logs.unshift(row);
  else await env.DB.prepare('INSERT INTO agent_logs(id,post_id,action,detail,created_at) VALUES(?,?,?,?,?)').bind(row.id, row.post_id, row.action, row.detail, row.created_at).run();
  return row;
}
async function postReceipt(env, id) {
  const post = await getPost(env, id);
  if (!post) return null;
  let events;
  if (!env.DB) events = memory.logs.filter(l => l.post_id === id).slice().reverse();
  else events = (await env.DB.prepare('SELECT * FROM agent_logs WHERE post_id=? ORDER BY created_at ASC').bind(id).all()).results;
  return { post, events };
}
async function listLogs(env) {
  if (!env.DB) return memory.logs.slice(0, 50);
  const { results } = await env.DB.prepare('SELECT * FROM agent_logs ORDER BY created_at DESC LIMIT 50').all();
  return results;
}

function authorized(req, env) {
  if (!env.API_KEY) return env.ALLOW_OPEN_DEMO === '1'; // fail closed: public deploy must set API_KEY
  const key = req.headers.get('x-api-key') || (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (key.length !== env.API_KEY.length) return false;
  let diff = 0; for (let i = 0; i < key.length; i++) diff |= key.charCodeAt(i) ^ env.API_KEY.charCodeAt(i);
  return diff === 0;
}
const CHANNELS = ['bluesky','threads','instagram','facebook','tiktok','xiaohongshu','manual'];
function validTime(v) { const d = new Date(v); return Number.isFinite(d.getTime()) ? d.toISOString() : null; }

const SENSITIVE = /(https?:\/\/|www\.|\$\s?\d|€\s?\d|\bprice\b|\bdiscount\b|\bbuy now\b|价格|优惠|折扣|购买)/i;
function initialStatus(env, body, source) {
  const mode = (env.APPROVAL_MODE || 'review').toLowerCase();
  if (SENSITIVE.test(body)) return 'pending_approval'; // links/price claims always reviewed
  if (mode === 'auto') return 'scheduled';
  if (mode === 'manual') return 'pending_approval';
  return (source === 'ui' || source === 'human') ? 'scheduled' : 'pending_approval'; // review
}
async function createPost(env, input, source = 'api') {
  const body = String(input.body || input.caption || '').trim();
  if (!body) throw Object.assign(new Error('body is required'), { status: 400 });
  const when = input.scheduled_at ? validTime(input.scheduled_at) : new Date(Date.now() + 3600e3).toISOString();
  if (!when) throw Object.assign(new Error('scheduled_at must be ISO 8601'), { status: 400 });
  const cap = Math.max(1, parseInt(env.DAILY_POST_CAP || '20', 10) || 20);
  const dayStart = now().slice(0, 10) + 'T00:00:00.000Z';
  const todayCount = env.DB
    ? (await env.DB.prepare('SELECT COUNT(*) AS n FROM posts WHERE created_at>=?').bind(dayStart).first()).n
    : memory.posts.filter(x => x.created_at >= dayStart).length;
  if (todayCount >= cap) throw Object.assign(new Error('daily post cap reached (' + cap + ')'), { status: 429 });
  const channels = (Array.isArray(input.channels) ? input.channels : ['bluesky']).filter(c => CHANNELS.includes(c));
  const p = {
    id: uid(),
    title: String(input.title || 'Untitled post').slice(0, 200),
    body: body.slice(0, 5000),
    channels: channels.length ? [...new Set(channels)] : ['bluesky'],
    scheduled_at: when,
    status: initialStatus(env, body, input.source || source), attempts: 0,
    source: input.source || source,
    external_id: null, error: null, reject_reason: null, approved_at: null, published_at: null,
    created_at: now(), updated_at: now()
  };
  await savePost(env, p);
  await log(env, 'created', { source: p.source, title: p.title, scheduled_at: p.scheduled_at, status: p.status, channels: p.channels }, p.id);
  return p;
}
async function reschedule(env, id, scheduled_at) {
  scheduled_at = validTime(scheduled_at);
  if (!scheduled_at) throw Object.assign(new Error('scheduled_at must be ISO 8601'), { status: 400 });
  const p = await getPost(env, id);
  if (!p) return null;
  p.scheduled_at = scheduled_at; p.updated_at = now();
  if (p.status === 'failed' || p.status === 'ready') { p.status = 'scheduled'; p.error = null; p.attempts = 0; }
  await savePost(env, p);
  await log(env, 'rescheduled', { title: p.title, scheduled_at }, p.id);
  return p;
}
async function approvePost(env, id) {
  const p = await getPost(env, id);
  if (!p) return null;
  if (p.status !== 'pending_approval') throw Object.assign(new Error('post is not pending approval (status=' + p.status + ')'), { status: 409 });
  p.status = 'scheduled'; p.approved_at = now(); p.reject_reason = null; p.updated_at = now();
  await savePost(env, p);
  await log(env, 'approved', { title: p.title, scheduled_at: p.scheduled_at }, p.id);
  return p;
}
async function rejectPost(env, id, reason) {
  const p = await getPost(env, id);
  if (!p) return null;
  if (p.status === 'published') throw Object.assign(new Error('published post cannot be rejected'), { status: 409 });
  p.status = 'rejected'; p.reject_reason = String(reason || 'rejected by human').slice(0, 500); p.updated_at = now();
  await savePost(env, p);
  await log(env, 'rejected', { title: p.title, reason: p.reject_reason }, p.id);
  return p;
}

async function publishBluesky(env, p) {
  const login = await fetch('https://bsky.social/xrpc/com.atproto.server.createSession', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ identifier: env.BLUESKY_HANDLE, password: env.BLUESKY_APP_PASSWORD })
  });
  if (!login.ok) throw new Error('Bluesky login failed: ' + login.status);
  const session = await login.json();
  const res = await fetch('https://bsky.social/xrpc/com.atproto.repo.createRecord', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + session.accessJwt },
    body: JSON.stringify({ repo: session.did, collection: 'app.bsky.feed.post', record: { $type: 'app.bsky.feed.post', text: Array.from(p.body).slice(0, 300).join(''), createdAt: now() } })
  });
  if (!res.ok) throw new Error('Bluesky publish failed: ' + res.status + ' ' + (await res.text()).slice(0, 200));
  return (await res.json()).uri;
}

async function publishDue(env) {
  const due = (await listPosts(env)).filter(p => p.status === 'scheduled' && p.scheduled_at <= now());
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
    try {
      if (p.channels.includes('bluesky') && env.BLUESKY_HANDLE && env.BLUESKY_APP_PASSWORD) {
        p.external_id = await publishBluesky(env, p);
        p.status = 'published'; p.published_at = now();
      } else {
        p.status = 'ready'; // no connected channel yet: human/agent publishes manually
      }
      p.error = null;
    } catch (e) {
      p.attempts = (p.attempts || 0) + 1;
      p.error = String(e.message || e);
      if (p.attempts < 3) { // retry at +5m, then +15m
        p.status = 'scheduled';
        p.scheduled_at = new Date(Date.now() + (p.attempts === 1 ? 5 : 15) * 60e3).toISOString();
      } else p.status = 'failed';
    }
    p.updated_at = now();
    await savePost(env, p);
    await log(env, p.status === 'published' ? 'published' : p.status === 'failed' ? 'failed' : p.status === 'ready' ? 'ready_manual' : 'publish_retry',
      { title: p.title, status: p.status, external_id: p.external_id, attempts: p.attempts, error: p.error ? { code: 'PUBLISH_ERROR', message: p.error } : null }, p.id);
    out.push(p);
  }
  return out;
}

const TOOLS = [
  { name: 'create_post', description: 'Create and schedule a post for the personal agent hub', inputSchema: { type: 'object', properties: { title: { type: 'string' }, body: { type: 'string' }, channels: { type: 'array', items: { type: 'string' } }, scheduled_at: { type: 'string', description: 'ISO 8601 UTC' } }, required: ['body'] } },
  { name: 'list_queue', description: 'List scheduled and recent posts', inputSchema: { type: 'object', properties: {} } },
  { name: 'reschedule_post', description: 'Move a post to a new time', inputSchema: { type: 'object', properties: { id: { type: 'string' }, scheduled_at: { type: 'string' } }, required: ['id', 'scheduled_at'] } },
  { name: 'publish_due', description: 'Publish all due posts now (connected channels only)', inputSchema: { type: 'object', properties: {} } },
  { name: 'get_logs', description: 'Read recent agent action logs', inputSchema: { type: 'object', properties: {} } },
  { name: 'get_post_status', description: 'Get one post status (pending_approval/scheduled/published/failed/rejected)', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
  { name: 'get_receipt', description: 'Get full lifecycle receipt (audit events) for one post', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } }
];

async function mcp(env, body) {
  const { id, method, params } = body || {};
  const reply = result => json({ jsonrpc: '2.0', id: id ?? null, result });
  if (typeof method === 'string' && method.startsWith('notifications/')) return new Response(null, { status: 202 });
  if (method === 'initialize') return reply({ protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'loopcast', version: '0.1.0' } });
  if (method === 'tools/list') return reply({ tools: TOOLS });
  if (method === 'tools/call') {
    const { name, arguments: args = {} } = params || {};
    let result;
    if (name === 'create_post') result = await createPost(env, args, 'mcp');
    else if (name === 'list_queue') result = await listPosts(env);
    else if (name === 'reschedule_post') result = await reschedule(env, args.id, args.scheduled_at);
    else if (name === 'publish_due') result = await publishDue(env);
    else if (name === 'get_logs') result = await listLogs(env);
    else if (name === 'get_post_status') { const p = await getPost(env, args.id); result = p ? { id: p.id, status: p.status, scheduled_at: p.scheduled_at, external_id: p.external_id, error: p.error, reject_reason: p.reject_reason } : { error: 'not found' }; }
    else if (name === 'get_receipt') result = (await postReceipt(env, args.id)) || { error: 'not found' };
    else return json({ jsonrpc: '2.0', id: id ?? null, error: { code: -32602, message: 'Unknown tool ' + name } });
    return reply({ content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] });
  }
  return json({ jsonrpc: '2.0', id: id ?? null, error: { code: -32601, message: 'Method not found' } });
}

const HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Loopcast — Personal AI Agent Publishing Hub</title>
<style>body{font-family:Inter,system-ui,sans-serif;margin:0;background:#f6f7f4;color:#17211b}header{padding:28px 24px 8px;max-width:1180px;margin:auto}
h1{font-size:42px;letter-spacing:-.04em;margin:6px 0}h1 span{color:#087f5b}.sub{color:#5b6a60;line-height:1.6;max-width:760px}
main{max-width:1180px;margin:auto;padding:16px 24px 48px}.bar{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}
button,input,textarea,select{font:inherit;border:1px solid #cfd8d1;border-radius:12px;padding:10px 12px;background:#fff}button{cursor:pointer;font-weight:700}
.primary{background:#087f5b;color:#fff;border-color:#087f5b}.grid{display:grid;grid-template-columns:repeat(7,1fr);gap:10px}
.day{background:#fff;border:1px solid #e2e7e1;border-radius:16px;min-height:180px;padding:10px}.day.over{outline:3px solid #69db7c}.day b{font-size:13px;color:#5b6a60}
.card{background:#e6fcf5;border:1px solid #96f2d7;border-radius:12px;padding:9px;margin-top:8px;cursor:grab}.card:active{cursor:grabbing}
.card small{display:block;color:#087f5b;font-weight:800}.card p{margin:5px 0;font-size:14px;line-height:1.45}.status{font-size:11px;font-weight:900;text-transform:uppercase}
.panel{background:#fff;border:1px solid #e2e7e1;border-radius:18px;padding:18px;margin-top:16px}code{background:#eef2ef;padding:2px 6px;border-radius:6px}
.log{font-size:13px;color:#46524b;line-height:1.8}textarea{width:100%;box-sizing:border-box;min-height:70px}
@media(max-width:900px){.grid{grid-template-columns:repeat(2,1fr)}h1{font-size:32px}}</style></head><body>
<header><div style="font-weight:900">LOOP<span style="color:#087f5b">CAST</span></div>
<h1>Your personal AI agent<br><span>publishing hub.</span></h1>
<p class="sub">Your agent sends content in via MCP or API. Loopcast schedules, publishes, retries and reports back. You supervise on the calendar — drag any card to a new day.</p></header>
<main>
<div class="bar"><button class="primary" onclick="addDemo()">＋ Agent: create demo post</button>
<button onclick="publishDue()">Publish due now</button><button onclick="load()">Refresh</button>
<span id="msg" style="align-self:center;color:#087f5b;font-weight:700"></span></div>
<div class="grid" id="week"></div>
<section class="panel"><h2>Connect your agent</h2>
<p>MCP endpoint: <code id="mcp"></code> · REST: <code>POST /api/posts</code> · Header: <code>x-api-key</code></p>
<p class="sub">Tools: create_post, list_queue, reschedule_post, publish_due, get_logs, get_post_status, get_receipt. Agent posts wait for your approval (APPROVAL_MODE=review) unless set to auto; links/price claims always need approval. Channels connect per platform after developer review; Bluesky works first with an app password.</p></section>
<section class="panel"><h2>Agent log</h2><div class="log" id="logs"></div></section>
</main>
<script>
document.getElementById('mcp').textContent=location.origin+'/mcp';
let posts=[];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function apiKey(){let k=sessionStorage.getItem('loopcast_key');if(!k){k=prompt('Enter your Loopcast API key (kept only for this browser session):')||'';if(k)sessionStorage.setItem('loopcast_key',k)}return k}
async function api(path,opts={}){opts.headers={...(opts.headers||{}),'x-api-key':apiKey()};const r=await fetch(path,opts);
 if(r.status===401){sessionStorage.removeItem('loopcast_key');document.getElementById('msg').textContent='API key rejected — refresh to try again.';throw new Error('unauthorized')}
 return r}
function dayKey(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
async function load(){try{posts=await(await api('/api/posts')).json();render();
 const logs=await(await api('/api/logs')).json();
 document.getElementById('logs').innerHTML=logs.map(l=>esc(new Date(l.created_at).toLocaleString())+' — <b>'+esc(l.action)+'</b> '+esc(l.detail)).join('<br>')||'No actions yet.'}catch(e){}}
function render(){const week=document.getElementById('week');week.innerHTML='';
 for(let i=0;i<7;i++){const d=new Date();d.setDate(d.getDate()+i);const key=dayKey(d);
  const el=document.createElement('div');el.className='day';el.dataset.day=key;
  el.innerHTML='<b>'+d.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})+'</b>';
  el.ondragover=e=>{e.preventDefault();el.classList.add('over')};
  el.ondragleave=()=>el.classList.remove('over');
  el.ondrop=async e=>{e.preventDefault();el.classList.remove('over');const id=e.dataTransfer.getData('text/plain');
   const p=posts.find(x=>x.id===id);const t=new Date(p.scheduled_at);const [y,mo,da]=key.split('-').map(Number);
   const nd=new Date(y,mo-1,da,t.getHours(),t.getMinutes(),0); // keep local wall-clock time
   await api('/api/posts/'+id,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({scheduled_at:nd.toISOString()})});
   document.getElementById('msg').textContent='Moved to '+nd.toLocaleString();load()};
  posts.filter(p=>dayKey(new Date(p.scheduled_at))===key).forEach(p=>{const c=document.createElement('div');
   c.className='card';c.draggable=true;c.ondragstart=e=>e.dataTransfer.setData('text/plain',p.id);
   c.innerHTML='<small>'+esc(new Date(p.scheduled_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}))+' · '+esc(p.channels.join(', '))+'</small><p>'+esc(p.title)+'</p><span class="status">'+esc(p.status)+' · '+esc(p.source)+'</span>'
    +(p.status==='pending_approval'?'<div style="margin-top:6px;display:flex;gap:6px"><button class="primary" style="padding:4px 10px" onclick="approvePost(\''+p.id+'\')">Approve</button><button style="padding:4px 10px" onclick="rejectPost(\''+p.id+'\')">Reject</button></div>':'')
    +(p.reject_reason?'<div style="font-size:12px;color:#c92a2a">'+esc(p.reject_reason)+'</div>':'');
   el.appendChild(c)});
  week.appendChild(el)}}
async function addDemo(){const d=new Date(Date.now()+86400e3);d.setHours(9,0,0,0);
 await api('/api/posts',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({title:'Agent demo post',body:'Hello from my personal AI agent, scheduled through Loopcast.',channels:['bluesky'],scheduled_at:d.toISOString(),source:'ui'})});load()}
async function publishDue(){await api('/api/publish-due',{method:'POST'});load()}
async function approvePost(id){await api('/api/posts/'+id+'/approve',{method:'POST'});document.getElementById('msg').textContent='Approved';load()}
async function rejectPost(id){const reason=prompt('Reject reason (sent back to your agent):')||'';await api('/api/posts/'+id+'/reject',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({reason})});load()}
load();
</script></body></html>`;

// ---- Legacy Loopcast creator pipeline (kept, now behind API_KEY auth) ----
const DIFFICULTY_COST = { low: 1.0, mid: 1.6, high: 2.4 };
function computeScore(expectedViews, difficulty, sourceType, expiresAt, nowSec) {
  const cost = DIFFICULTY_COST[difficulty] ?? 1.5;
  let base = (expectedViews / 1000) * 18 / cost;
  if (sourceType === 'loopback') base *= 1.15;
  if (sourceType === 'hot' && expiresAt && nowSec > expiresAt) base *= 0.55;
  return Math.max(1, Math.min(99, Math.round(base)));
}
async function legacyRoutes(request, env, url) {
  const path = url.pathname;
  const isLegacy = path === '/api/bootstrap' || path === '/api/ideas/rescore' || path === '/api/schedules'
    || path === '/api/insights/loopback' || /^\/api\/(assets|contents|schedules)\/[^/]+\/(to-idea|render|fallback-export)$/.test(path);
  if (!isLegacy) return null;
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
    if (url.pathname === '/') return new Response(HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    if (url.pathname === '/health') return json({ ok: true, storage: env.DB ? 'd1' : 'memory-demo', time: now() });
    if (!authorized(req, env)) return json({ error: 'unauthorized' }, 401);
    try {
    if (url.pathname === '/mcp' && req.method === 'POST') return mcp(env, await req.json().catch(() => ({})));
    if (url.pathname === '/api/posts' && req.method === 'GET') return json(await listPosts(env));
    if (url.pathname === '/api/posts' && req.method === 'POST') return json(await createPost(env, await req.json().catch(() => ({}))), 201);
    if (url.pathname === '/api/logs' && req.method === 'GET') return json(await listLogs(env));
    if (url.pathname === '/api/publish-due' && req.method === 'POST') return json(await publishDue(env));
    const act = url.pathname.match(/^\/api\/posts\/([^/]+)\/(approve|reject|receipt)$/);
    if (act && act[2] === 'receipt' && req.method === 'GET') {
      const r = await postReceipt(env, act[1]);
      return r ? json(r) : json({ error: 'not found' }, 404);
    }
    if (act && act[2] === 'approve' && req.method === 'POST') {
      const p = await approvePost(env, act[1]);
      return p ? json(p) : json({ error: 'not found' }, 404);
    }
    if (act && act[2] === 'reject' && req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const p = await rejectPost(env, act[1], body.reason);
      return p ? json(p) : json({ error: 'not found' }, 404);
    }
    if (url.pathname === '/api/cron/run' && req.method === 'POST') {
      const mode = url.searchParams.get('mode') || 'all';
      const nowSec = Math.floor(Date.now() / 1000);
      const out = {};
      out.hub = await publishDue(env);
      if (env.DB && (mode === 'all' || mode === 'schedule')) out.schedule = await runScheduleCron(env, nowSec);
      if (env.DB && (mode === 'all' || mode === 'loopback')) out.loopback = await runYoutubeLoopbackCron(env, nowSec);
      return json(out);
    }
    const legacy = await legacyRoutes(req, env, url);
    if (legacy) return legacy;
    const m = url.pathname.match(/^\/api\/posts\/([^/]+)$/);
    if (m && req.method === 'PATCH') {
      const body = await req.json().catch(() => ({}));
      const p = await reschedule(env, m[1], body.scheduled_at);
      return p ? json(p) : json({ error: 'not found' }, 404);
    }
    if (m && req.method === 'GET') { const p = await getPost(env, m[1]); return p ? json(p) : json({ error: 'not found' }, 404); }
    if (m && req.method === 'DELETE') { await deletePost(env, m[1]); await log(env, 'deleted', {}, m[1]); return json({ ok: true }); }
    return json({ error: 'not found' }, 404);
    } catch (e) { return json({ error: String(e.message || e) }, e.status || 500); }
  },
  async scheduled(event, env, ctx) {
    const nowSec = Math.floor(Date.now() / 1000);
    if (event.cron === '0 2 * * *') {
      if (env.DB) ctx.waitUntil(runYoutubeLoopbackCron(env, nowSec));
    } else {
      ctx.waitUntil((async () => {
        await publishDue(env);
        if (env.DB) await runScheduleCron(env, nowSec);
      })());
    }
  }
};
