// Loopcast console UI: login, stats, calendar, approval queue, create form,
// daily report, agent log, settings, connect-agent. Single page, no build step.
// @ts-nocheck
export const HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet">
<title>Loopcast — Personal AI Agent Publishing Hub</title>
<style>
/* Design system: UI UX Pro Max (nextlevelbuilder/ui-ux-pro-max-skill, MIT)
   Product: SaaS (General) -> Glassmorphism + Flat Design, secondary Minimalism & Swiss
   Palette: Trust blue + orange CTA contrast. Type: Plus Jakarta Sans / Inter. */
:root{
--color-primary:#2563EB;--color-primary-hover:#1D4ED8;--color-secondary:#3B82F6;
--color-accent:#EA580C;--color-accent-strong:#C2410C;--color-accent-soft:#FFF7ED;
--color-bg:#F8FAFC;--color-foreground:#1E293B;--color-card:#FFFFFF;--color-card-foreground:#1E293B;
--color-muted:#E9EFF8;--color-muted-foreground:#475569;--color-border:#E2E8F0;
--color-destructive:#DC2626;--color-ring:#2563EB;--color-navy:#0F172A;--color-success:#166534;
--font-heading:"Plus Jakarta Sans",Inter,-apple-system,"Segoe UI",system-ui,sans-serif;
--font-body:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;
--space-1:4px;--space-2:8px;--space-3:12px;--space-4:16px;--space-5:20px;--space-6:24px;--space-8:32px;
--radius-sm:8px;--radius-md:12px;--radius-lg:16px;--radius-full:999px;
--shadow-sm:0 1px 2px rgba(15,23,42,.06);--shadow-md:0 8px 24px rgba(15,23,42,.10);--shadow-lg:0 24px 60px rgba(15,23,42,.28);
--transition:200ms ease;
}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{font-family:var(--font-body);margin:0;background:var(--color-bg);color:var(--color-foreground);line-height:1.6;-webkit-font-smoothing:antialiased}
h1,h2,h3,.brand-name,.stat b{font-family:var(--font-heading)}
a{color:var(--color-primary);text-decoration:none;cursor:pointer}a:hover{text-decoration:underline}
.topbar{color:#fff;background:
 radial-gradient(720px 340px at 12% -10%,rgba(59,130,246,.55),transparent 60%),
 radial-gradient(640px 320px at 88% -20%,rgba(234,88,12,.38),transparent 60%),
 linear-gradient(135deg,#0B1226 0%,#0F172A 52%,#1E3A8A 100%)}
.topbar-inner{max-width:1180px;margin:auto;padding:28px 24px 52px}
.brand{display:flex;align-items:center;gap:10px}
.brand-mark{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:var(--radius-md);background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.35);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);color:#fff;font-size:20px;font-weight:800}
.brand-name{font-size:20px;font-weight:800;letter-spacing:-.02em}
.brand-dot{width:7px;height:7px;border-radius:50%;background:var(--color-accent);margin-left:-4px}
.brand-tag{font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#DBEAFE;border:1px solid rgba(219,234,254,.45);background:rgba(255,255,255,.08);backdrop-filter:blur(12px);padding:3px 10px;border-radius:var(--radius-full);margin-left:6px}
h1{font-size:40px;line-height:1.12;letter-spacing:-.03em;margin:24px 0 10px;color:#fff;max-width:720px;font-weight:800}
h1 span{color:#93C5FD}
.topbar .sub{color:#CBD5E1}
.sub{color:var(--color-muted-foreground);line-height:1.65;max-width:780px}
main{max-width:1180px;margin:-24px auto 0;padding:0 24px 56px;position:relative}
.bar{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0;align-items:center}
button,input,textarea,select{font:inherit;border:1px solid var(--color-border);border-radius:var(--radius-md);padding:10px 14px;background:var(--color-card);color:var(--color-foreground)}
button{cursor:pointer;font-weight:650;box-shadow:var(--shadow-sm);transition:border-color var(--transition),background var(--transition),color var(--transition),box-shadow var(--transition),transform var(--transition)}
button:hover{border-color:var(--color-primary);color:var(--color-primary-hover)}
button:active{transform:translateY(1px)}
button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible,a:focus-visible{outline:2px solid var(--color-ring);outline-offset:2px}
input:focus,textarea:focus,select:focus{border-color:var(--color-primary);box-shadow:0 0 0 3px rgba(37,99,235,.16);outline:none}
.primary{background:var(--color-primary);color:#fff;border-color:var(--color-primary);box-shadow:0 6px 18px rgba(37,99,235,.28)}
.primary:hover{background:var(--color-primary-hover);border-color:var(--color-primary-hover);color:#fff}
.danger{color:var(--color-destructive);border-color:#FECACA;background:#FFF7F7}
.danger:hover{background:#FEE2E2;border-color:#FCA5A5;color:#B91C1C}
.panel{background:var(--color-card);border:1px solid var(--color-border);border-radius:var(--radius-lg);padding:24px;margin-top:16px;box-shadow:var(--shadow-sm)}
.panel h2{margin:0 0 10px;font-size:21px;letter-spacing:-.02em;color:var(--color-navy);font-weight:800}
.panel h3{color:var(--color-navy);letter-spacing:-.01em}
#loginPanel{border-color:rgba(255,255,255,.6);background:rgba(255,255,255,.88);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:var(--shadow-md)}
#loginError{color:var(--color-destructive);font-weight:650;min-height:20px;margin-top:8px}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:16px}
.stat{background:var(--color-card);border:1px solid var(--color-border);border-radius:var(--radius-lg);padding:16px 18px;box-shadow:var(--shadow-sm)}
.stat b{font-size:30px;line-height:1.1;display:block;color:var(--color-navy);letter-spacing:-.03em;font-weight:800}
.stat span{color:var(--color-muted-foreground);font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase}
.tabs{display:flex;gap:4px;flex-wrap:wrap;margin-top:20px;background:var(--color-card);border:1px solid var(--color-border);border-radius:14px;padding:5px;width:fit-content;max-width:100%;box-shadow:var(--shadow-sm)}
.tabs button{border-color:transparent;background:transparent;box-shadow:none;color:var(--color-muted-foreground);padding:8px 14px;border-radius:10px;white-space:nowrap}
.tabs button:hover{color:var(--color-navy);background:var(--color-muted)}
.tabs button.active{background:var(--color-navy);color:#fff}
.tabs button.active:hover{background:var(--color-navy);color:#fff}
.grid{display:grid;grid-template-columns:repeat(7,1fr);gap:10px}
.day{background:#FBFCFE;border:1px solid var(--color-border);border-radius:14px;min-height:184px;padding:11px}
.day.over{outline:2px solid var(--color-primary);outline-offset:-2px;background:#EFF6FF}
.day b{font-size:12px;font-weight:750;letter-spacing:.05em;text-transform:uppercase;color:var(--color-navy)}
.empty{color:var(--color-muted-foreground);font-size:13px;margin-top:10px}
.card{background:var(--color-card);border:1px solid var(--color-border);border-left:3px solid var(--color-primary);border-radius:var(--radius-md);padding:10px;margin-top:9px;cursor:grab;box-shadow:var(--shadow-sm);transition:box-shadow var(--transition),transform var(--transition)}
.card:hover{box-shadow:var(--shadow-md);transform:translateY(-1px)}
.card:active{cursor:grabbing}
.card small{display:block;color:var(--color-primary-hover);font-weight:750;font-size:12px}
.card p{margin:5px 0 8px;font-size:14px;font-weight:600;line-height:1.45;color:var(--color-navy)}
.status{display:inline-block;font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;padding:3px 8px;border-radius:var(--radius-full);background:var(--color-muted);color:var(--color-muted-foreground)}
.status-pending_approval{background:#FEF3C7;color:#92400E}
.status-scheduled{background:#DBEAFE;color:#1E40AF}
.status-published{background:#DCFCE7;color:var(--color-success)}
.status-failed{background:#FEE2E2;color:#991B1B}
.status-rejected{background:#F1F5F9;color:#475569}
.status-publishing{background:#EDE9FE;color:#5B21B6}
.status-ready{background:#CCFBF1;color:#115E59}
.thumbs{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.thumbs img{width:64px;height:64px;object-fit:cover;border-radius:10px;border:1px solid var(--color-border)}
.preview-imgs{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0}
.preview-imgs img{max-width:320px;max-height:320px;border-radius:14px;border:1px solid var(--color-border);box-shadow:var(--shadow-md)}
.media-item{display:flex;gap:12px;align-items:center;border:1px solid var(--color-border);border-radius:14px;padding:12px;margin-top:10px;background:#FBFCFE}
.media-item img{width:72px;height:72px;object-fit:cover;border-radius:10px}
input[type=file]{width:100%}
input[type=checkbox]{accent-color:var(--color-primary);width:16px;height:16px;cursor:pointer}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.queue-item{border:1px solid #FDE68A;border-left:4px solid var(--color-accent);background:var(--color-accent-soft);border-radius:14px;padding:16px;margin-top:12px;box-shadow:var(--shadow-sm)}
#reportBody .queue-item,#tab-report .queue-item{border-color:var(--color-border);border-left:3px solid var(--color-primary);background:var(--color-card)}
.queue-item p{margin:6px 0;line-height:1.55}
label{font-weight:650;font-size:14px;display:block;margin:14px 0 6px;color:var(--color-navy)}
input[type=text],input[type=password],input[type=email],input[type=number],input[type=url],input[type=datetime-local],textarea,select{width:100%}
.auth-tabs{display:flex;gap:4px;flex-wrap:wrap;margin:12px 0}.auth-tabs button.active{background:var(--color-navy);color:#fff}
.key-once{border:1px solid #FDE68A;background:var(--color-accent-soft);border-radius:14px;padding:16px;margin-top:14px}
.key-row{display:flex;gap:10px;align-items:center;justify-content:space-between;border-bottom:1px solid #EDF1F6;padding:10px 0;flex-wrap:wrap}
pre.config{background:var(--color-navy);color:#DBEAFE;border-radius:14px;padding:16px;overflow:auto;font-size:13px;line-height:1.6}
textarea{min-height:96px;resize:vertical;line-height:1.55}
.checks{display:flex;gap:10px;flex-wrap:wrap}
.checks label{display:flex;gap:7px;align-items:center;margin:0;font-weight:600;color:var(--color-foreground);border:1px solid var(--color-border);border-radius:var(--radius-full);padding:7px 13px;background:#FBFCFE;cursor:pointer;transition:border-color var(--transition),background var(--transition)}
.checks label:hover{border-color:var(--color-primary);background:#EFF6FF}
code{background:var(--color-muted);color:var(--color-navy);padding:2px 7px;border-radius:6px;font-size:.92em;word-break:break-all}
.log{font-size:13px;color:#334155;line-height:1.85}
.platform{display:flex;justify-content:space-between;align-items:center;gap:10px;border-bottom:1px solid #EDF1F6;padding:12px 0}
.platform:last-child{border-bottom:none}
.badge{font-size:12px;font-weight:750;padding:4px 11px;border-radius:var(--radius-full);background:#EFF6FF;color:var(--color-primary-hover);white-space:nowrap}
.badge.off{background:#F1F5F9;color:var(--color-muted-foreground)}
#msg{color:var(--color-primary-hover);font-weight:650}
#settingsMsg,#reportMsg{color:var(--color-muted-foreground);font-weight:600}
.modal-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.55);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:flex-start;justify-content:center;padding:24px;z-index:50;overflow:auto}
.modal{background:var(--color-card);border-radius:var(--radius-lg);padding:24px;max-width:560px;width:100%;box-shadow:var(--shadow-lg)}
.modal h2{margin:0 0 6px;color:var(--color-navy);letter-spacing:-.02em}
.edit-media{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
.edit-media figure{margin:0;text-align:center}
.edit-media img{width:72px;height:72px;object-fit:cover;border-radius:10px;border:1px solid var(--color-border);display:block}
.edit-media button{padding:3px 10px;margin-top:5px}
#editError{color:var(--color-destructive);font-weight:650;min-height:20px;margin-top:8px}
@media(min-width:1440px){.topbar-inner,main{max-width:1280px}}
@media(max-width:1024px){.grid{grid-template-columns:repeat(4,1fr)}}
@media(max-width:768px){.grid{grid-template-columns:repeat(2,1fr)}.stats{grid-template-columns:repeat(2,1fr)}h1{font-size:30px}.topbar-inner{padding:24px 18px 44px}main{padding:0 16px 44px}}
@media(max-width:480px){.grid{grid-template-columns:1fr}.day{min-height:0}.tabs{flex-wrap:nowrap;overflow-x:auto;width:100%}.panel{padding:17px}.brand-tag{display:none}h1{font-size:26px}.preview-imgs img{max-width:100%}.stats{grid-template-columns:repeat(2,1fr)}}
@media(max-width:375px){.stats{grid-template-columns:1fr 1fr;gap:8px}.stat{padding:12px}.stat b{font-size:24px}button{padding:9px 11px}}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}html{scroll-behavior:auto}.card:hover{transform:none}}
</style></head><body>
<header class="topbar"><div class="topbar-inner">
<div class="brand"><span class="brand-mark">&#8635;</span><span class="brand-name">Loopcast</span><span class="brand-dot"></span><span class="brand-tag">Agent publishing hub</span><a href="/" style="margin-left:auto;color:#DBEAFE;font-weight:700;font-size:14px">Home</a></div>
<h1>Your personal AI agent <span>publishing hub.</span></h1>
<p class="sub">Your agent sends content in via MCP or API. Loopcast checks permissions, waits for your approval, schedules, publishes, retries and reports back with receipts. You supervise here.</p>
</div></header>
<main>

<section class="panel" id="loginPanel">
<h2 id="loginTitle">Connect to your hub</h2>
<p class="sub" id="loginHint">Create a free early-access account to get your own API key, log in, or connect with an existing API key. Credentials are kept only in this browser session (sessionStorage).</p>
<div class="auth-tabs" id="authTabs">
<button data-auth="login" class="active">Log in</button>
<button data-auth="register">Register</button>
<button data-auth="apikey">API key</button>
</div>
<div id="authForm">
<label for="emailInput">Email</label>
<input type="email" id="emailInput" placeholder="you@example.com" autocomplete="email">
<label for="passwordInput">Password</label>
<input type="password" id="passwordInput" placeholder="At least 8 characters" autocomplete="current-password">
<div class="bar"><button class="primary" id="authSubmitBtn">Log in</button></div>
</div>
<div id="keyForm" style="display:none">
<div class="row">
<input type="password" id="keyInput" placeholder="Loopcast API key (lc_live_… or legacy owner key)" autocomplete="off" style="flex:1;min-width:220px">
<button class="primary" id="connectBtn">Connect</button>
</div>
</div>
<div class="bar"><button id="disconnectBtn" style="display:none">Disconnect</button></div>
<div class="key-once" id="newKeyPanel" style="display:none">
<h3 style="margin:0 0 6px">Your API key — copy it now</h3>
<p class="sub">This is the only time the full key is shown. Store it in your agent config; you can create or revoke keys later in Connect agent.</p>
<div class="row"><code id="newKeyValue" style="flex:1"></code><button class="primary" id="copyNewKeyBtn">Copy key</button></div>
</div>
<div id="loginError"></div>
</section>

<div class="stats">
<div class="stat"><b id="statPending">–</b><span>Pending approval</span></div>
<div class="stat"><b id="statScheduled">–</b><span>Scheduled</span></div>
<div class="stat"><b id="statPublished">–</b><span>Published</span></div>
<div class="stat"><b id="statFailed">–</b><span>Failed</span></div>
</div>

<nav class="tabs" id="tabs">
<button data-tab="calendar" class="active">Calendar</button>
<button data-tab="approval">Approval queue</button>
<button data-tab="comments">Comments</button>
<button data-tab="create">Create post</button>
<button data-tab="report">Daily report</button>
<button data-tab="logs">Agent log</button>
<button data-tab="settings">Settings</button>
<button data-tab="connect">Connect agent</button>
</nav>
<div class="bar"><span id="msg"></span></div>

<section id="tab-calendar">
<div class="bar">
<button class="primary" id="demoBtn">＋ Agent: create demo post</button>
<button id="publishBtn">Publish due now</button>
<button id="refreshBtn">Refresh</button>
<span class="sub">Drag any card to a new day to reschedule.</span>
</div>
<div class="grid" id="week"></div>
</section>

<section id="tab-approval" style="display:none">
<div class="panel"><h2>Approval queue</h2>
<p class="sub">Posts from your agent wait here when approval mode is review or manual. Links and price claims always need approval. Reject reasons are sent back to your agent in the receipt log.</p>
<div id="approvalList"><p class="empty">Connect with your API key to load the queue.</p></div>
</div>
</section>

<section id="tab-comments" style="display:none">
<div class="panel"><h2>Comment inbox</h2>
<p class="sub">Comments on your own published posts. Your agent drafts replies (review mode: they wait here for your approval); approve to send, edit the draft first, or ignore. Bluesky syncs via the public API. Threads comments need the threads_read_replies + threads_manage_replies permissions — if sync reports a permission error, add both in the Meta app and reconnect Threads in Settings.</p>
<div class="bar"><button class="primary" id="syncCommentsBtn">Sync comments now</button><span id="commentsMsg"></span></div>
<div id="commentsList"><p class="empty">Connect to load comments.</p></div>
</div>
</section>

<section id="tab-create" style="display:none">
<div class="panel"><h2>Create post</h2>
<label for="postTitle">Title</label>
<input type="text" id="postTitle" placeholder="Post title">
<label for="postBody">Body</label>
<textarea id="postBody" placeholder="What should your agent publish?"></textarea>
<label>Channels</label>
<div class="checks">
<label><input type="checkbox" name="channel" value="bluesky" checked> Bluesky</label>
<label><input type="checkbox" name="channel" value="threads"> Threads (Beta, 500 chars)</label>
<label><input type="checkbox" name="channel" value="x"> X</label>
</div>
<label for="postImageUrl">Image URL (preferred — your agent/host keeps the file, Loopcast stores only the link)</label>
<div class="row">
<input type="url" id="postImageUrl" placeholder="https://example.com/image.png" style="flex:1;min-width:220px">
<button id="addImageUrlBtn" type="button">Add URL</button>
</div>
<div class="thumbs" id="urlPreview"></div>
<label for="postImages">…or upload images (KV fallback, up to 4 total — jpeg/png/webp/gif; Bluesky limit 1MB each)</label>
<input type="file" id="postImages" accept="image/jpeg,image/png,image/webp,image/gif" multiple>
<div class="thumbs" id="selectedPreview"></div>
<label for="postAlt">Alt text for images</label>
<input type="text" id="postAlt" placeholder="Describe the image for accessibility (defaults to title)">
<label for="postWhen">Scheduled at (your local time)</label>
<input type="datetime-local" id="postWhen">
<div class="bar"><button class="primary" id="createBtn">Create post</button></div>
<p class="sub">Created from this console (source: ui). In review mode it schedules directly; in manual mode it waits in the approval queue. URL images stay on your host (the link must remain alive until published); uploads go to KV storage. Either way you preview them in the approval queue before anything publishes.</p>
</div>
<div class="panel"><h2>Media library</h2>
<p class="sub">Images your agent (or you) registered by URL or uploaded to KV. Tick up to 4 total to attach existing images to the post above.</p>
<div id="mediaLibrary"><p class="empty">Connect with your API key to load media.</p></div>
</div>
</section>


<section id="tab-report" style="display:none">
<div class="panel"><h2>Daily report</h2>
<p class="sub" id="reportSummary">Connect with your API key to load today\'s report.</p>
<div class="bar"><button class="primary" id="collectBtn">Collect metrics now</button>
<button id="reportRefreshBtn">Refresh report</button><span id="reportMsg"></span></div>
<div id="reportBody"></div>
</div>
</section>

<section id="tab-logs" style="display:none">
<div class="panel"><h2>Agent log</h2><div class="log" id="logs">Connect with your API key to load logs.</div></div>
</section>

<section id="tab-settings" style="display:none">
<div class="panel"><h2>Settings</h2>
<label for="approvalMode">Approval mode</label>
<select id="approvalMode">
<option value="auto">Auto — agent posts publish without approval (links/price claims still reviewed)</option>
<option value="review">Review — agent posts wait for approval, your own posts schedule directly</option>
<option value="manual">Manual — every post waits for approval</option>
</select>
<label for="dailyCap">Daily post cap</label>
<input type="number" id="dailyCap" min="1" max="1000" step="1">
<div class="bar"><button class="primary" id="saveSettingsBtn">Save settings</button><span id="settingsMsg"></span></div>
<p class="sub">Saved in your hub database and applied immediately to new posts from your agent, the API and this console.</p>
</div>
<div class="panel"><h2>Platform connections</h2><div id="platformList"><p class="empty">Log in to see platform status.</p></div>
<h3>Connect Bluesky</h3>
<p class="sub">Use a Bluesky <b>app password</b> (Bluesky Settings → Privacy and security → App Passwords), never your main password. It is verified, then stored encrypted and used only to publish your posts.</p>
<label for="bskyHandle">Bluesky handle</label>
<input type="text" id="bskyHandle" placeholder="you.bsky.social" autocomplete="off">
<label for="bskyAppPassword">Bluesky app password</label>
<input type="password" id="bskyAppPassword" placeholder="xxxx-xxxx-xxxx-xxxx" autocomplete="off">
<div class="bar"><button class="primary" id="bskyConnectBtn">Connect Bluesky</button>
<button class="danger" id="bskyDisconnectBtn">Disconnect Bluesky</button><span id="bskyMsg"></span></div>
<h3>Connect Threads <span class="badge">Beta</span></h3>
<p class="sub" id="threadsStatus">Threads publishing is in Beta: it works once the Meta app is set up and you connect your account here (OAuth, no password shared). Until then this stays &ldquo;setup pending&rdquo; and Threads posts wait instead of publishing. Posts are limited to 500 characters; images are fetched by Threads from a public URL.</p>
<div class="bar"><button class="primary" id="threadsConnectBtn">Connect Threads</button>
<button class="danger" id="threadsDisconnectBtn">Disconnect Threads</button><span id="threadsMsg"></span></div>
</div>
</section>

<section id="tab-connect" style="display:none">
<div class="panel"><h2>Connect your agent</h2>
<p>MCP endpoint: <code id="mcpEndpoint"></code> <button data-copy="mcpEndpoint">Copy</button></p>
<p>REST create post: <code id="restEndpoint"></code> <button data-copy="restEndpoint">Copy</button></p>
<p>Auth header: <code>x-api-key: YOUR_API_KEY</code></p>
<h3>Your API keys</h3>
<p class="sub">Keys are shown in full only once, when created. Paste a key into your agent config below; revoke any key you no longer use. Managing keys requires a logged-in session (not an API key).</p>
<div id="keyList"><p class="empty">Log in to manage API keys.</p></div>
<div class="row" style="margin-top:10px">
<input type="text" id="newKeyName" placeholder="Key name (e.g. Claude Code)" style="flex:1;min-width:200px">
<button class="primary" id="createKeyBtn">Create API key</button>
</div>
<div id="keyMsg" class="sub"></div>
<h3>MCP config for your agent</h3>
<pre class="config" id="mcpConfig"></pre>
<div class="bar"><button data-copy="mcpConfig">Copy MCP config</button></div>
<p class="sub">Images: register an external URL first (preferred): <code>POST /api/media/url</code> with <code>{"url":"https://…","alt":"…"}</code> — Loopcast stores only the link. Or upload to KV fallback: <code>POST /api/media</code> (multipart file, same key). Then create the post with <code>media_ids</code>. MCP tools: create_post, list_queue, reschedule_post, update_post, delete_post, publish_due, get_logs, get_post_status, get_receipt, get_daily_report, collect_metrics, list_comments, reply_comment. Your agent submits content, you approve it here, Loopcast publishes at the scheduled time and your agent reads the receipt back.</p>
</div>
</section>

</main>

<div class="modal-backdrop" id="editModal" style="display:none">
<div class="modal">
<h2>Edit post</h2>
<p class="sub">Published posts cannot be edited or deleted. Saving content changes may send the post back to the approval queue, depending on your approval mode.</p>
<label for="editTitle">Title</label>
<input type="text" id="editTitle">
<label for="editBody">Body</label>
<textarea id="editBody"></textarea>
<label>Channels</label>
<div class="checks" id="editChannels">
<label><input type="checkbox" name="editChannel" value="bluesky"> Bluesky</label>
<label><input type="checkbox" name="editChannel" value="threads"> Threads (Beta, 500 chars)</label>
<label><input type="checkbox" name="editChannel" value="x"> X</label>
<label><input type="checkbox" name="editChannel" value="instagram"> Instagram</label>
<label><input type="checkbox" name="editChannel" value="facebook"> Facebook</label>
<label><input type="checkbox" name="editChannel" value="tiktok"> TikTok</label>
<label><input type="checkbox" name="editChannel" value="xiaohongshu"> Xiaohongshu</label>
<label><input type="checkbox" name="editChannel" value="manual"> Manual</label>
</div>
<label>Images</label>
<div class="edit-media" id="editMedia"></div>
<label for="editWhen">Scheduled at (your local time)</label>
<input type="datetime-local" id="editWhen">
<div id="editError"></div>
<div class="bar">
<button class="primary" id="editSaveBtn">Save changes</button>
<button id="editCancelBtn">Cancel</button>
</div>
</div>
</div>

<script>
var posts=[];
var addedUrlMedia=[];
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function $(id){return document.getElementById(id)}
function key(){return sessionStorage.getItem('loopcast_key')||''}
function sessionToken(){return sessionStorage.getItem('loopcast_session')||''}
var authMode='login';
function setAuthMode(mode){
 authMode=mode;
 document.querySelectorAll('#authTabs button').forEach(function(b){b.classList.toggle('active',b.dataset.auth===mode)});
 $('authForm').style.display=mode==='apikey'?'none':'';
 $('keyForm').style.display=mode==='apikey'?'':'none';
 $('authSubmitBtn').textContent=mode==='register'?'Create account & get API key':'Log in';
 $('passwordInput').autocomplete=mode==='register'?'new-password':'current-password';
}
function setMsg(t){$('msg').textContent=t||''}
async function api(path,opts){
 opts=opts||{};
 var authHeaders=sessionToken()?{'authorization':'Bearer '+sessionToken()}:{'x-api-key':key()};
 opts.headers=Object.assign({},opts.headers||{},authHeaders);
 var r=await fetch(path,opts);
 if(r.status===401){sessionStorage.removeItem('loopcast_key');sessionStorage.removeItem('loopcast_session');showLogin('Session or API key rejected (401). Log in or connect again.');throw new Error('unauthorized')}
 if(!r.ok){var b=await r.json().catch(function(){return{}});throw new Error(b.error||('request failed '+r.status))}
 return r;
}
function showLogin(err){
 $('loginTitle').textContent='Connect to your hub';
 $('loginHint').textContent='Create a free early-access account to get your own API key, log in, or connect with an existing API key.';
 $('authTabs').style.display='';setAuthMode(authMode);
 $('disconnectBtn').style.display='none';
 $('loginError').textContent=err||'';
}
function showConnected(label){
 $('loginTitle').textContent='Connected'+(label?' — '+label:'');
 $('loginHint').textContent='Your session is stored for this browser session only. Your agent uses its own API key.';
 $('authTabs').style.display='none';$('authForm').style.display='none';$('keyForm').style.display='none';
 $('disconnectBtn').style.display='';
 $('loginError').textContent='';
}
function showNewKey(apiKey){
 $('newKeyValue').textContent=apiKey;
 $('newKeyPanel').style.display='';
}
async function authSubmit(){
 var email=$('emailInput').value.trim(),password=$('passwordInput').value;
 if(!email||!password){$('loginError').textContent='Enter email and password.';return}
 try{
  var path=authMode==='register'?'/api/auth/register':'/api/auth/login';
  var r=await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:email,password:password})});
  var body=await r.json().catch(function(){return{}});
  if(!r.ok)throw new Error(body.error||('request failed '+r.status));
  sessionStorage.setItem('loopcast_session',body.token);
  sessionStorage.removeItem('loopcast_key');
  $('passwordInput').value='';
  if(body.api_key)showNewKey(body.api_key);
  await loadAll();showConnected(body.user&&body.user.email);
  setMsg(authMode==='register'?'Account created. Copy your API key above, then connect your agent.':'Logged in.');
 }catch(e){$('loginError').textContent=String(e.message||e)}
}
async function connect(){
 var k=$('keyInput').value.trim();
 if(!k){$('loginError').textContent='Enter your API key first.';return}
 sessionStorage.setItem('loopcast_key',k);sessionStorage.removeItem('loopcast_session');
 try{await loadAll();showConnected('API key');setMsg('Connected.')}
 catch(e){if(e.message!=='unauthorized')$('loginError').textContent=String(e.message||e)}
}
async function disconnect(){
 if(sessionToken()){try{await api('/api/auth/logout',{method:'POST'})}catch(e){}}
 sessionStorage.removeItem('loopcast_key');sessionStorage.removeItem('loopcast_session');posts=[];
 $('newKeyPanel').style.display='none';
 renderCalendar();renderApproval();renderStats();
 $('logs').textContent='Connect with your API key to load logs.';
 $('mediaLibrary').innerHTML='<p class="empty">Connect with your API key to load media.</p>';
 addedUrlMedia=[];$('urlPreview').innerHTML='';
 showLogin('');setMsg('Disconnected.');
}
async function loadAll(){
 posts=await (await api('/api/posts')).json();
 renderCalendar();renderApproval();renderStats();
 var logs=await (await api('/api/logs')).json();
 $('logs').innerHTML=logs.length?logs.map(function(l){return esc(new Date(l.created_at).toLocaleString())+' — <b>'+esc(l.action)+'</b> '+esc(l.detail)}).join('<br>'):'No actions yet.';
 await loadSettings();
 await loadMedia();
 await loadReport();
 await loadKeys();
 await loadChannels();
 await loadComments();
}
function renderStats(){
 var n=function(s){return posts.filter(function(p){return p.status===s}).length};
 $('statPending').textContent=n('pending_approval');
 $('statScheduled').textContent=n('scheduled');
 $('statPublished').textContent=n('published');
 $('statFailed').textContent=n('failed');
}
function dayKey(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function thumbsEl(p,big){
 var urls=p.media_urls||(p.media_ids||[]).map(function(id){return '/api/media/'+id});
 if(!urls.length)return null;
 var wrap=document.createElement('div');wrap.className=big?'preview-imgs':'thumbs';
 urls.forEach(function(u){
  var img=document.createElement('img');img.src=u;img.alt=p.title||'post image';img.loading='lazy';
  wrap.appendChild(img);
 });
 return wrap;
}
var editPostId=null;
var editMediaIds=[];
function editable(p){return p.status!=='published'&&p.status!=='publishing'}
function editDeleteRow(p,small){
 if(!editable(p))return null;
 var row=document.createElement('div');row.className='row';row.style.marginTop='6px';
 var ed=document.createElement('button');ed.textContent='Edit';ed.draggable=false;
 var del=document.createElement('button');del.className='danger';del.textContent='Delete';del.draggable=false;
 if(small){ed.style.padding='4px 10px';del.style.padding='4px 10px'}
 [ed,del].forEach(function(b){
  b.addEventListener('mousedown',function(e){e.stopPropagation()});
  b.addEventListener('dragstart',function(e){e.preventDefault();e.stopPropagation()});
 });
 ed.addEventListener('click',function(e){e.stopPropagation();openEdit(p)});
 del.addEventListener('click',function(e){e.stopPropagation();deletePostUi(p)});
 row.appendChild(ed);row.appendChild(del);
 return row;
}
function renderEditMedia(){
 var wrap=$('editMedia');wrap.innerHTML='';
 if(!editMediaIds.length){wrap.innerHTML='<span class="empty">No images attached.</span>';return}
 editMediaIds.forEach(function(mid){
  var fig=document.createElement('figure');
  var img=document.createElement('img');img.src='/api/media/'+mid;img.alt='attached image';
  var rm=document.createElement('button');rm.className='danger';rm.textContent='Remove';
  rm.addEventListener('click',function(){
   editMediaIds=editMediaIds.filter(function(x){return x!==mid});
   renderEditMedia();
  });
  fig.appendChild(img);fig.appendChild(rm);wrap.appendChild(fig);
 });
}
function openEdit(p){
 editPostId=p.id;
 editMediaIds=(p.media_ids||[]).slice();
 $('editTitle').value=p.title||'';
 $('editBody').value=p.body||'';
 document.querySelectorAll('input[name=editChannel]').forEach(function(c){
  c.checked=(p.channels||[]).indexOf(c.value)>=0;
 });
 var d=new Date(p.scheduled_at);
 d.setMinutes(d.getMinutes()-d.getTimezoneOffset());
 $('editWhen').value=d.toISOString().slice(0,16);
 $('editError').textContent='';
 renderEditMedia();
 $('editModal').style.display='flex';
}
function closeEdit(){
 editPostId=null;editMediaIds=[];
 $('editModal').style.display='none';
}
async function saveEdit(){
 if(!editPostId)return;
 var channels=Array.prototype.slice.call(document.querySelectorAll('input[name=editChannel]:checked')).map(function(c){return c.value});
 if(!channels.length){$('editError').textContent='Pick at least one channel.';return}
 if(!$('editWhen').value){$('editError').textContent='Pick a scheduled time.';return}
 try{
  var p=await (await api('/api/posts/'+editPostId,{method:'PATCH',headers:{'content-type':'application/json'},
   body:JSON.stringify({title:$('editTitle').value,body:$('editBody').value,channels:channels,
    media_ids:editMediaIds,scheduled_at:new Date($('editWhen').value).toISOString(),source:'ui'})})).json();
  closeEdit();
  setMsg('Post updated ('+p.status+').'+(p.status==='pending_approval'?' It is back in the approval queue.':''));
  await loadAll();
 }catch(e){$('editError').textContent=String(e.message||e)}
}
async function deletePostUi(p){
 if(!confirm('Delete "'+p.title+'"? This cannot be undone.'))return;
 try{
  await api('/api/posts/'+p.id,{method:'DELETE'});
  setMsg('Post deleted.');await loadAll();
 }catch(e){setMsg(String(e.message||e))}
}
function cardEl(p){
 var c=document.createElement('div');c.className='card';c.draggable=editable(p);
 c.addEventListener('dragstart',function(e){e.dataTransfer.setData('text/plain',p.id)});
 var head=document.createElement('small');
 head.textContent=new Date(p.scheduled_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})+' · '+(p.channels||[]).join(', ');
 var title=document.createElement('p');title.textContent=p.title;
 var st=document.createElement('span');st.className='status status-'+p.status;st.textContent=p.status+' · '+p.source;
 c.appendChild(head);c.appendChild(title);
 var th=thumbsEl(p,false);if(th)c.appendChild(th);
 c.appendChild(st);
 if(p.reject_reason){var rr=document.createElement('div');rr.style.cssText='font-size:12px;color:#dc2626';rr.textContent=p.reject_reason;c.appendChild(rr)}
 if(p.status==='pending_approval'){
  var row=document.createElement('div');row.className='row';row.style.marginTop='6px';
  var ok=document.createElement('button');ok.className='primary';ok.style.padding='4px 10px';ok.textContent='Approve';
  ok.addEventListener('click',function(){approvePost(p.id)});
  var no=document.createElement('button');no.className='danger';no.style.padding='4px 10px';no.textContent='Reject';
  no.addEventListener('click',function(){switchTab('approval')});
  row.appendChild(ok);row.appendChild(no);c.appendChild(row);
 }
 var edRow=editDeleteRow(p,true);if(edRow)c.appendChild(edRow);
 return c;
}
function renderCalendar(){
 var week=$('week');week.innerHTML='';
 for(var i=0;i<7;i++){
  (function(i){
   var d=new Date();d.setDate(d.getDate()+i);var k=dayKey(d);
   var el=document.createElement('div');el.className='day';el.dataset.day=k;
   var h=document.createElement('b');h.textContent=d.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
   el.appendChild(h);
   el.addEventListener('dragover',function(e){e.preventDefault();el.classList.add('over')});
   el.addEventListener('dragleave',function(){el.classList.remove('over')});
   el.addEventListener('drop',async function(e){
    e.preventDefault();el.classList.remove('over');
    var id=e.dataTransfer.getData('text/plain');
    var p=posts.find(function(x){return x.id===id});if(!p)return;
    var t=new Date(p.scheduled_at);var parts=k.split('-').map(Number);
    var nd=new Date(parts[0],parts[1]-1,parts[2],t.getHours(),t.getMinutes(),0);
    try{
     await api('/api/posts/'+id,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({scheduled_at:nd.toISOString()})});
     setMsg('Moved to '+nd.toLocaleString());await loadAll();
    }catch(err){setMsg(String(err.message||err))}
   });
   var dayPosts=posts.filter(function(p){return dayKey(new Date(p.scheduled_at))===k});
   if(!dayPosts.length){var em=document.createElement('div');em.className='empty';em.textContent='No posts this day';el.appendChild(em)}
   dayPosts.forEach(function(p){el.appendChild(cardEl(p))});
   week.appendChild(el);
  })(i);
 }
}
function renderApproval(){
 var list=$('approvalList');list.innerHTML='';
 var pending=posts.filter(function(p){return p.status==='pending_approval'});
 if(!pending.length){list.innerHTML='<p class="empty">Nothing waiting for approval.</p>';return}
 pending.forEach(function(p){
  var item=document.createElement('div');item.className='queue-item';
  var head=document.createElement('small');head.style.cssText='color:#2563eb;font-weight:800';
  head.textContent=new Date(p.scheduled_at).toLocaleString()+' · '+(p.channels||[]).join(', ')+' · from '+p.source;
  var title=document.createElement('p');title.innerHTML='<b>'+esc(p.title)+'</b>';
  var body=document.createElement('p');body.textContent=p.body;
  var row=document.createElement('div');row.className='row';
  var reason=document.createElement('input');reason.type='text';reason.placeholder='Reject reason (sent back to your agent)';reason.style.flex='1';reason.style.minWidth='200px';
  var ok=document.createElement('button');ok.className='primary';ok.textContent='Approve';
  ok.addEventListener('click',function(){approvePost(p.id)});
  var no=document.createElement('button');no.className='danger';no.textContent='Reject';
  no.addEventListener('click',function(){rejectPost(p.id,reason.value)});
  row.appendChild(reason);row.appendChild(ok);row.appendChild(no);
  item.appendChild(head);item.appendChild(title);item.appendChild(body);
  var pv=thumbsEl(p,true);if(pv)item.appendChild(pv);
  item.appendChild(row);
  var edRow=editDeleteRow(p,false);if(edRow)item.appendChild(edRow);
  list.appendChild(item);
 });
}
async function approvePost(id){
 try{await api('/api/posts/'+id+'/approve',{method:'POST'});setMsg('Approved.');await loadAll()}
 catch(e){setMsg(String(e.message||e))}
}
async function rejectPost(id,reason){
 try{await api('/api/posts/'+id+'/reject',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({reason:reason||''})});setMsg('Rejected.');await loadAll()}
 catch(e){setMsg(String(e.message||e))}
}

function reportList(title, items, renderItem){
 var h='<h3 style="margin:16px 0 6px">'+esc(title)+'</h3>';
 if(!items.length)return h+'<p class="empty">None.</p>';
 return h+items.map(renderItem).join('');
}
var comments=[];
async function loadComments(){
 try{
  comments=await (await api('/api/comments')).json();
  renderComments();
 }catch(e){
  $('commentsList').innerHTML='<p class="empty">'+esc(String(e.message||e))+'</p>';
 }
}
function renderComments(){
 var list=$('commentsList');list.innerHTML='';
 if(!comments.length){list.innerHTML='<p class="empty">No comments yet. Sync after publishing to pull in replies.</p>';return}
 comments.forEach(function(c){
  var item=document.createElement('div');item.className='queue-item';
  var head=document.createElement('small');head.style.cssText='color:#2563eb;font-weight:800';
  head.textContent=c.platform+' · @'+(c.author_handle||'unknown')+(c.author_name&&c.author_name!==c.author_handle?' ('+c.author_name+')':'')
   +' · '+new Date(c.created_at).toLocaleString()+' · '+c.status;
  var body=document.createElement('p');body.textContent=c.body;
  item.appendChild(head);item.appendChild(body);
  if(c.status==='replied'){
   var done=document.createElement('p');done.className='sub';
   done.textContent='Replied: '+(c.reply_body||'')+(c.reply_external_id?' ('+c.reply_external_id+')':'');
   item.appendChild(done);
  }else if(c.status==='ignored'){
   var ig=document.createElement('p');ig.className='sub';ig.textContent='Ignored.';
   item.appendChild(ig);
  }else{
   var draft=document.createElement('textarea');
   draft.placeholder=c.platform==='threads'?'Reply draft (Threads, 500 chars)':'Reply draft (Bluesky, 300 chars)';
   draft.value=c.reply_body||'';
   var row=document.createElement('div');row.className='row';row.style.marginTop='8px';
   var send=document.createElement('button');send.className='primary';
   send.textContent=c.status==='drafted'?'Approve & send':'Send reply';
   send.addEventListener('click',function(){sendCommentReply(c,draft.value)});
   var ignore=document.createElement('button');ignore.className='danger';ignore.textContent='Ignore';
   ignore.addEventListener('click',function(){ignoreCommentUi(c)});
   row.appendChild(send);row.appendChild(ignore);
   if(c.status==='drafted'){
    var note=document.createElement('span');note.className='sub';note.textContent='Agent draft waiting for your approval.';
    row.appendChild(note);
   }
   item.appendChild(draft);item.appendChild(row);
  }
  list.appendChild(item);
 });
}
async function sendCommentReply(c,text){
 if(!String(text||'').trim()){$('commentsMsg').textContent='Write a reply first.';return}
 try{
  var path=c.status==='drafted'?'/api/comments/'+c.id+'/approve':'/api/comments/'+c.id+'/reply';
  var out=await (await api(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({body:text})})).json();
  $('commentsMsg').textContent=out.status==='replied'?'Reply sent.':'Saved as draft for approval.';
  await loadComments();
 }catch(e){$('commentsMsg').textContent=String(e.message||e)}
}
async function ignoreCommentUi(c){
 try{
  await api('/api/comments/'+c.id+'/ignore',{method:'POST'});
  $('commentsMsg').textContent='Comment ignored.';
  await loadComments();
 }catch(e){$('commentsMsg').textContent=String(e.message||e)}
}
async function syncCommentsNow(){
 try{
  $('commentsMsg').textContent='Syncing…';
  var out=await (await api('/api/comments/sync',{method:'POST'})).json();
  var perm=(out.results||[]).filter(function(r){return r.permission_required});
  $('commentsMsg').textContent='Synced '+out.checked_posts+' post(s): '+out.found+' comment(s), '+out.created+' new.'
   +(perm.length?' Threads replies need threads_read_replies + threads_manage_replies — add both in the Meta app and reconnect Threads.':'');
  await loadComments();
 }catch(e){$('commentsMsg').textContent=String(e.message||e)}
}

async function loadReport(){
 var r=await (await api('/api/report/daily')).json();
 $('reportSummary').textContent=r.summary;
 var c=r.counts||{},t=r.totals||{};
 var html='<p><b>'+esc(r.date)+'</b> · Pending '+c.pending_approval+' · Scheduled '+c.scheduled
  +' · Published '+c.published+' · Failed '+c.failed+' · Rejected '+c.rejected+'</p>'
  +'<p>Last 24h engagement: <b>'+(t.likes||0)+' likes · '+(t.reposts||0)+' reposts · '+(t.replies||0)+' replies · '+(t.quotes||0)+' quotes</b></p>';
 if(r.top_post){
  html+='<p>Top post: <b>'+esc(r.top_post.title)+'</b> ('+r.top_post.metrics.engagement+' engagement)'
   +(r.top_post.external_url?' — <a href="'+esc(r.top_post.external_url)+'" target="_blank" rel="noopener">view post</a>':'')+'</p>';
 }
 html+=reportList('Published last 24h',r.published_last_24h||[],function(p){
  var m=p.metrics;
  return '<div class="queue-item"><p><b>'+esc(p.title)+'</b></p><p class="sub">'
   +(m?m.likes+' likes · '+m.reposts+' reposts · '+m.replies+' replies · '+m.quotes+' quotes':'no metrics yet — collect now')
   +(p.external_url?' · <a href="'+esc(p.external_url)+'" target="_blank" rel="noopener">view</a>':'')+'</p></div>';
 });
 html+=reportList('Upcoming next 24h',r.upcoming_next_24h||[],function(p){
  return '<div class="queue-item"><p><b>'+esc(p.title)+'</b></p><p class="sub">'+esc(new Date(p.scheduled_at).toLocaleString())+' · '+esc((p.channels||[]).join(', '))+'</p></div>';
 });
 html+=reportList('Failures needing attention',r.failures||[],function(p){
  return '<div class="queue-item"><p><b>'+esc(p.title)+'</b></p><p class="sub" style="color:#dc2626">'+esc(p.error||'failed')+' (attempts '+p.attempts+')</p></div>';
 });
 html+=reportList('Recommendations',r.recommendations||[],function(x){
  return '<div class="queue-item"><p>'+esc(x)+'</p></div>';
 });
 $('reportBody').innerHTML=html;
}
async function collectMetricsNow(){
 try{
  var out=await (await api('/api/metrics/collect',{method:'POST'})).json();
  $('reportMsg').textContent='Collected metrics for '+out.updated+'/'+out.checked+' published post(s).';
  await loadReport();
 }catch(e){$('reportMsg').textContent=String(e.message||e)}
}

async function loadMedia(){
 var lib=$('mediaLibrary');
 try{
  var items=await (await api('/api/media')).json();
  lib.innerHTML='';
  if(!items.length){lib.innerHTML='<p class="empty">No images uploaded yet.</p>';return}
  items.forEach(function(m){
   var row=document.createElement('div');row.className='media-item';
   var img=document.createElement('img');img.src=m.url;img.alt=m.alt||m.filename;img.loading='lazy';
   var info=document.createElement('span');info.style.flex='1';
   var sourceBadge=m.source==='url'?'URL':'KV';
   info.innerHTML='<b>'+esc(m.filename)+'</b> <span class="badge">'+sourceBadge+'</span><br><span class="sub">'+esc(m.content_type)+' · '+(m.size?Math.round(m.size/1024)+' KB':'size unknown')
    +(m.source==='url'&&m.external_url?' · '+esc(m.external_url):'')
    +(m.bluesky_ready?'':' · <span style="color:#dc2626">too large for Bluesky (1MB limit)</span>')+'</span>';
   var pick=document.createElement('label');pick.style.margin='0';
   var cb=document.createElement('input');cb.type='checkbox';cb.name='existingMedia';cb.value=m.id;
   pick.appendChild(cb);pick.appendChild(document.createTextNode(' attach'));
   var del=document.createElement('button');del.className='danger';del.textContent='Delete';
   del.addEventListener('click',async function(){
    try{await api('/api/media/'+m.id,{method:'DELETE'});setMsg('Media deleted.');await loadMedia()}
    catch(e){setMsg(String(e.message||e))}
   });
   row.appendChild(img);row.appendChild(info);row.appendChild(pick);row.appendChild(del);
   lib.appendChild(row);
  });
 }catch(e){
  lib.innerHTML='<p class="empty">'+esc(String(e.message||e))+'</p>';
 }
}
async function addImageUrl(){
 var url=$('postImageUrl').value.trim();
 if(!url){setMsg('Paste an https image URL first.');return}
 try{
  var m=await (await api('/api/media/url',{method:'POST',headers:{'content-type':'application/json'},
   body:JSON.stringify({url:url,alt:$('postAlt').value.trim()})})).json();
  addedUrlMedia.push(m);
  var img=document.createElement('img');img.src=m.url;img.alt=m.alt||m.filename;
  $('urlPreview').appendChild(img);
  $('postImageUrl').value='';
  setMsg('Image URL added ('+addedUrlMedia.length+' pending for this post). The link must stay alive until published.'
   +((m.warnings&&m.warnings.length)?' '+m.warnings.join(' '):''));
  await loadMedia();
 }catch(e){setMsg(String(e.message||e))}
}
async function uploadMediaFiles(files,alt){
 var ids=[];
 for(var i=0;i<files.length;i++){
  var fd=new FormData();fd.append('file',files[i]);if(alt)fd.append('alt',alt);
  var m=await (await api('/api/media',{method:'POST',body:fd})).json();
  if(m.warnings&&m.warnings.length)setMsg(m.warnings.join(' '));
  ids.push(m.id);
 }
 return ids;
}
async function loadKeys(){
 var list=$('keyList');
 try{
  var keys=await (await api('/api/keys')).json();
  list.innerHTML='';
  if(!keys.length){list.innerHTML='<p class="empty">No API keys yet. Create one below.</p>';return}
  keys.forEach(function(k){
   var row=document.createElement('div');row.className='key-row';
   var info=document.createElement('span');
   info.innerHTML='<b>'+esc(k.name||'API key')+'</b> <code>'+esc(k.prefix)+'…</code> <span class="sub">created '+esc(new Date(k.created_at).toLocaleDateString())
    +(k.last_used_at?' · last used '+esc(new Date(k.last_used_at).toLocaleString()):' · never used')
    +(k.revoked_at?' · <span style="color:#dc2626">revoked</span>':'')+'</span>';
   row.appendChild(info);
   if(!k.revoked_at){
    var revoke=document.createElement('button');revoke.className='danger';revoke.textContent='Revoke';
    revoke.addEventListener('click',async function(){
     if(!confirm('Revoke this API key? Agents using it will stop working.'))return;
     try{await api('/api/keys/'+k.id,{method:'DELETE'});$('keyMsg').textContent='Key revoked.';await loadKeys()}
     catch(e){$('keyMsg').textContent=String(e.message||e)}
    });
    row.appendChild(revoke);
   }
   list.appendChild(row);
  });
 }catch(e){
  list.innerHTML='<p class="empty">'+esc(String(e.message||e))+'</p>';
 }
}
async function createKey(){
 try{
  var out=await (await api('/api/keys',{method:'POST',headers:{'content-type':'application/json'},
   body:JSON.stringify({name:$('newKeyName').value.trim()||'Default'})})).json();
  showNewKey(out.api_key);
  $('keyMsg').textContent='New key created — copy it from the panel at the top; it will not be shown again.';
  $('newKeyName').value='';
  await loadKeys();
  window.scrollTo({top:0,behavior:'smooth'});
 }catch(e){$('keyMsg').textContent=String(e.message||e)}
}
async function loadChannels(){
 try{
  var channels=await (await api('/api/channels')).json();
  var bsky=channels.find(function(c){return c.platform==='bluesky'});
  if(bsky){$('bskyHandle').value=bsky.handle;$('bskyMsg').textContent='Connected as '+bsky.handle+(bsky.source==='env'?' (owner env connection)':'')+'.'}
  var th=channels.find(function(c){return c.platform==='threads'});
  if(th){
   $('threadsMsg').textContent=th.needs_reconnect
    ? 'Token expired for @'+th.handle+' — reconnect Threads.'
    : 'Connected as @'+th.handle+(th.expires_at?' (token expires '+new Date(th.expires_at).toLocaleDateString()+', auto-refreshed)':'')+'.';
  }
 }catch(e){}
}
async function connectThreads(){
 try{
  if(!sessionToken()){$('threadsMsg').textContent='Log in with email + password first (API keys cannot connect channels).';return}
  var out=await (await api('/auth/threads/start?format=json')).json();
  if(out.authorize_url){location.href=out.authorize_url;return}
  $('threadsMsg').textContent='Threads setup pending.';
 }catch(e){$('threadsMsg').textContent=String(e.message||e)}
}
async function disconnectThreads(){
 if(!confirm('Disconnect Threads? Scheduled Threads posts will wait until you reconnect.'))return;
 try{
  await api('/api/channels/threads',{method:'DELETE'});
  $('threadsMsg').textContent='Disconnected.';
  await loadSettings();
 }catch(e){$('threadsMsg').textContent=String(e.message||e)}
}
async function connectBluesky(){
 try{
  var out=await (await api('/api/channels/bluesky',{method:'POST',headers:{'content-type':'application/json'},
   body:JSON.stringify({handle:$('bskyHandle').value.trim(),app_password:$('bskyAppPassword').value})})).json();
  $('bskyAppPassword').value='';
  $('bskyMsg').textContent='Connected as '+out.handle+'.';
  await loadSettings();
 }catch(e){$('bskyMsg').textContent=String(e.message||e)}
}
async function disconnectBluesky(){
 if(!confirm('Disconnect Bluesky? Scheduled posts will wait until you reconnect.'))return;
 try{
  await api('/api/channels/bluesky',{method:'DELETE'});
  $('bskyMsg').textContent='Disconnected.';
  await loadSettings();
 }catch(e){$('bskyMsg').textContent=String(e.message||e)}
}
async function loadSettings(){
 var s=await (await api('/api/settings')).json();
 $('approvalMode').value=s.approval_mode;
 $('dailyCap').value=s.daily_post_cap;
 var list=$('platformList');list.innerHTML='';
 (s.platforms||[]).forEach(function(pl){
  var row=document.createElement('div');row.className='platform';
  var left=document.createElement('span');
  left.innerHTML='<b>'+esc(pl.name)+'</b> <span class="sub">'+esc(pl.note||'')+'</span>';
  var badge=document.createElement('span');badge.className='badge'+(pl.connected?'':' off');
  badge.textContent=pl.connected?'Connected':'Not connected';
  row.appendChild(left);row.appendChild(badge);list.appendChild(row);
 });
}
async function saveSettings(){
 try{
  var s=await (await api('/api/settings',{method:'PUT',headers:{'content-type':'application/json'},
   body:JSON.stringify({approval_mode:$('approvalMode').value,daily_post_cap:Number($('dailyCap').value)})})).json();
  $('approvalMode').value=s.approval_mode;$('dailyCap').value=s.daily_post_cap;
  $('settingsMsg').textContent='Saved.';
 }catch(e){$('settingsMsg').textContent=String(e.message||e)}
}
function switchTab(name){
 document.querySelectorAll('#tabs button').forEach(function(b){b.classList.toggle('active',b.dataset.tab===name)});
 ['calendar','approval','comments','create','report','logs','settings','connect'].forEach(function(t){
  $('tab-'+t).style.display=t===name?'':'none';
 });
}
document.querySelectorAll('#tabs button').forEach(function(b){
 b.addEventListener('click',function(){switchTab(b.dataset.tab)});
});
document.querySelectorAll('[data-copy]').forEach(function(b){
 b.addEventListener('click',function(){
  var t=$(b.dataset.copy).textContent;
  if(navigator.clipboard)navigator.clipboard.writeText(t);
  setMsg('Copied: '+t);
 });
});
document.querySelectorAll('#authTabs button').forEach(function(b){
 b.addEventListener('click',function(){setAuthMode(b.dataset.auth)});
});
$('authSubmitBtn').addEventListener('click',authSubmit);
$('passwordInput').addEventListener('keydown',function(e){if(e.key==='Enter')authSubmit()});
$('copyNewKeyBtn').addEventListener('click',function(){
 if(navigator.clipboard)navigator.clipboard.writeText($('newKeyValue').textContent);
 setMsg('API key copied.');
});
$('createKeyBtn').addEventListener('click',createKey);
$('bskyConnectBtn').addEventListener('click',connectBluesky);
$('bskyDisconnectBtn').addEventListener('click',disconnectBluesky);
$('threadsConnectBtn').addEventListener('click',connectThreads);
$('threadsDisconnectBtn').addEventListener('click',disconnectThreads);
$('connectBtn').addEventListener('click',connect);
$('keyInput').addEventListener('keydown',function(e){if(e.key==='Enter')connect()});
$('disconnectBtn').addEventListener('click',disconnect);
$('refreshBtn').addEventListener('click',function(){loadAll().then(function(){setMsg('Refreshed.')}).catch(function(e){setMsg(String(e.message||e))})});
$('publishBtn').addEventListener('click',async function(){
 try{var out=await (await api('/api/publish-due',{method:'POST'})).json();setMsg('Publish run done: '+out.length+' post(s) processed.');await loadAll()}
 catch(e){setMsg(String(e.message||e))}
});
$('demoBtn').addEventListener('click',async function(){
 var d=new Date(Date.now()+86400e3);d.setHours(9,0,0,0);
 try{
  await api('/api/posts',{method:'POST',headers:{'content-type':'application/json'},
   body:JSON.stringify({title:'Agent demo post',body:'Hello from my personal AI agent, scheduled through Loopcast.',channels:['bluesky'],scheduled_at:d.toISOString(),source:'agent'})});
  setMsg('Demo post created — check the approval queue.');await loadAll();
 }catch(e){setMsg(String(e.message||e))}
});
$('postImages').addEventListener('change',function(){
 var prev=$('selectedPreview');prev.innerHTML='';
 Array.prototype.slice.call($('postImages').files).forEach(function(f){
  var img=document.createElement('img');img.src=URL.createObjectURL(f);img.alt=f.name;prev.appendChild(img);
 });
});
$('addImageUrlBtn').addEventListener('click',addImageUrl);
$('postImageUrl').addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();addImageUrl()}});
$('createBtn').addEventListener('click',async function(){
 var channels=Array.prototype.slice.call(document.querySelectorAll('input[name=channel]:checked')).map(function(c){return c.value});
 var when=$('postWhen').value?new Date($('postWhen').value).toISOString():undefined;
 var files=Array.prototype.slice.call($('postImages').files);
 var existing=Array.prototype.slice.call(document.querySelectorAll('input[name=existingMedia]:checked')).map(function(c){return c.value});
 var urlIds=addedUrlMedia.map(function(m){return m.id});
 if(files.length+existing.length+urlIds.length>4){setMsg('At most 4 images per post.');return}
 try{
  var mediaIds=existing.concat(urlIds).concat(await uploadMediaFiles(files,$('postAlt').value.trim()));
  var p=await (await api('/api/posts',{method:'POST',headers:{'content-type':'application/json'},
   body:JSON.stringify({title:$('postTitle').value,body:$('postBody').value,channels:channels,scheduled_at:when,source:'ui',media_ids:mediaIds})})).json();
  setMsg('Post created ('+p.status+')'+(mediaIds.length?' with '+mediaIds.length+' image(s).':'.'));
  $('postTitle').value='';$('postBody').value='';$('postAlt').value='';$('postImages').value='';$('selectedPreview').innerHTML='';
  addedUrlMedia=[];$('urlPreview').innerHTML='';$('postImageUrl').value='';
  await loadAll();switchTab(p.status==='pending_approval'?'approval':'calendar');
 }catch(e){setMsg(String(e.message||e))}
});
$('saveSettingsBtn').addEventListener('click',saveSettings);
$('editSaveBtn').addEventListener('click',saveEdit);
$('editCancelBtn').addEventListener('click',closeEdit);
$('editModal').addEventListener('click',function(e){if(e.target===$('editModal'))closeEdit()});
$('collectBtn').addEventListener('click',collectMetricsNow);
$('syncCommentsBtn').addEventListener('click',syncCommentsNow);
$('reportRefreshBtn').addEventListener('click',function(){loadReport().catch(function(e){$('reportMsg').textContent=String(e.message||e)})});
(function init(){
 $('mcpEndpoint').textContent=location.origin+'/mcp';
 $('restEndpoint').textContent='POST '+location.origin+'/api/posts';
 $('mcpConfig').textContent=JSON.stringify({mcpServers:{loopcast:{url:location.origin+'/mcp',headers:{'x-api-key':'YOUR_API_KEY'}}}},null,2);
 setAuthMode('login');
 var qs=new URLSearchParams(location.search);
 if(qs.get('threads')==='connected'){switchTab('settings');setMsg('Threads connected'+(qs.get('handle')?' as @'+qs.get('handle'):'')+'.');}
 if(qs.get('threads')==='error'){switchTab('settings');$('threadsMsg').textContent='Threads connect failed: '+(qs.get('reason')||'unknown')+'.';}
 if(qs.get('threads'))history.replaceState(null,'','/app');
 var d=new Date(Date.now()+3600e3);
 d.setMinutes(d.getMinutes()-d.getTimezoneOffset());
 $('postWhen').value=d.toISOString().slice(0,16);
 renderCalendar();renderStats();
 if(sessionToken()||key()){loadAll().then(function(){showConnected(sessionToken()?'':'API key')}).catch(function(){})}
 else showLogin('');
})();
</script></body></html>`;
