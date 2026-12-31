// Loopcast marketing homepage: Postiz-style SaaS landing structure, original
// copy/assets, Loopcast design system (docs/design-system.md). No external
// images; product visual is a CSS mock. Console lives at /app.
// @ts-nocheck
export const LANDING_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="Loopcast is the publishing control layer for personal AI agents. Your agent drafts and schedules, you approve, Loopcast publishes and reports back with receipts.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet">
<title>Loopcast — Your AI Agent posts. You approve.</title>
<style>
:root{
--color-primary:#2563EB;--color-primary-hover:#1D4ED8;--color-secondary:#3B82F6;
--color-accent:#EA580C;--color-accent-strong:#C2410C;--color-accent-soft:#FFF7ED;
--color-bg:#F8FAFC;--color-foreground:#1E293B;--color-card:#FFFFFF;
--color-muted:#E9EFF8;--color-muted-foreground:#475569;--color-border:#E2E8F0;
--color-navy:#0F172A;--color-success:#166534;--color-ring:#2563EB;
--font-heading:"Plus Jakarta Sans",Inter,-apple-system,"Segoe UI",system-ui,sans-serif;
--font-body:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;
--radius-md:12px;--radius-lg:16px;--radius-full:999px;
--shadow-sm:0 1px 2px rgba(15,23,42,.06);--shadow-md:0 8px 24px rgba(15,23,42,.10);--shadow-lg:0 24px 60px rgba(15,23,42,.28);
--transition:200ms ease;
}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{font-family:var(--font-body);margin:0;background:var(--color-bg);color:var(--color-foreground);line-height:1.6;-webkit-font-smoothing:antialiased}
h1,h2,h3,.brand-name,.price b,.step-num{font-family:var(--font-heading)}
a{color:var(--color-primary);text-decoration:none;cursor:pointer}
a:hover{text-decoration:underline}
a:focus-visible,button:focus-visible,summary:focus-visible{outline:2px solid var(--color-ring);outline-offset:2px}
.wrap{max-width:1180px;margin:auto;padding:0 24px}
/* sticky glass nav */
.nav{position:sticky;top:0;z-index:40;background:rgba(248,250,252,.86);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-bottom:1px solid var(--color-border)}
.nav-inner{display:flex;align-items:center;gap:28px;max-width:1180px;margin:auto;padding:14px 24px}
.brand{display:flex;align-items:center;gap:10px;color:var(--color-navy)}
.brand:hover{text-decoration:none}
.brand-mark{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:var(--radius-md);background:linear-gradient(135deg,var(--color-primary),var(--color-secondary));color:#fff;box-shadow:0 6px 16px rgba(37,99,235,.30)}
.brand-name{font-size:20px;font-weight:800;letter-spacing:-.02em}
.brand-dot{width:7px;height:7px;border-radius:50%;background:var(--color-accent);margin-left:-4px}
.nav-links{display:flex;gap:24px;margin-left:auto;font-weight:600;font-size:15px}
.nav-links a{color:var(--color-muted-foreground)}
.nav-links a:hover{color:var(--color-navy);text-decoration:none}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;font-weight:700;border-radius:var(--radius-md);padding:11px 20px;border:1px solid var(--color-border);background:var(--color-card);color:var(--color-navy);box-shadow:var(--shadow-sm);cursor:pointer;transition:background var(--transition),border-color var(--transition),color var(--transition),transform var(--transition),box-shadow var(--transition)}
.btn:hover{text-decoration:none;border-color:var(--color-primary);color:var(--color-primary-hover)}
.btn:active{transform:translateY(1px)}
.btn-primary{background:var(--color-primary);border-color:var(--color-primary);color:#fff;box-shadow:0 8px 20px rgba(37,99,235,.28)}
.btn-primary:hover{background:var(--color-primary-hover);color:#fff}
.btn-accent{background:var(--color-accent-strong);border-color:var(--color-accent-strong);color:#fff;box-shadow:0 8px 20px rgba(234,88,12,.28)}
.btn-accent:hover{background:#9A3412;border-color:#9A3412;color:#fff}
.btn-ghost-dark{background:rgba(255,255,255,.10);border-color:rgba(255,255,255,.40);color:#fff;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}
.btn-ghost-dark:hover{background:rgba(255,255,255,.18);color:#fff;border-color:rgba(255,255,255,.6)}
/* hero */
.hero{color:#fff;background:
 radial-gradient(760px 380px at 10% -10%,rgba(59,130,246,.55),transparent 60%),
 radial-gradient(680px 340px at 90% -20%,rgba(234,88,12,.38),transparent 60%),
 linear-gradient(135deg,#0B1226 0%,#0F172A 52%,#1E3A8A 100%)}
.hero-inner{max-width:1180px;margin:auto;padding:76px 24px 84px;display:grid;grid-template-columns:1.05fr .95fr;gap:52px;align-items:center}
.eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#DBEAFE;border:1px solid rgba(219,234,254,.45);background:rgba(255,255,255,.08);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);padding:5px 12px;border-radius:var(--radius-full)}
.eyebrow i{width:7px;height:7px;border-radius:50%;background:#4ADE80;display:inline-block}
h1{font-size:54px;line-height:1.08;letter-spacing:-.03em;margin:22px 0 18px;font-weight:800}
h1 span{color:#93C5FD}
h1 em{font-style:normal;color:#FDBA74}
.lede{font-size:19px;line-height:1.65;color:#CBD5E1;max-width:560px;margin:0}
.hero-ctas{display:flex;gap:12px;flex-wrap:wrap;margin-top:30px}
.hero-note{margin-top:16px;font-size:14px;color:#94A3B8}
/* CSS product mock */
.mock{background:rgba(255,255,255,.92);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:1px solid rgba(255,255,255,.6);border-radius:20px;box-shadow:var(--shadow-lg);color:var(--color-foreground);overflow:hidden}
.mock-bar{display:flex;align-items:center;gap:7px;padding:13px 16px;border-bottom:1px solid var(--color-border);background:#fff}
.mock-bar i{width:11px;height:11px;border-radius:50%;display:inline-block}
.mock-bar .r{background:#F87171}.mock-bar .y{background:#FBBF24}.mock-bar .g{background:#34D399}
.mock-bar span{margin-left:8px;font-size:13px;font-weight:700;color:var(--color-muted-foreground)}
.mock-body{padding:18px}
.mock-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.mock-stat{border:1px solid var(--color-border);border-radius:14px;padding:12px 14px;background:#fff}
.mock-stat b{font-family:var(--font-heading);font-size:24px;color:var(--color-navy);display:block;line-height:1.1}
.mock-stat span{font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--color-muted-foreground)}
.mock-cal{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:12px}
.mock-day{background:#FBFCFE;border:1px solid var(--color-border);border-radius:14px;padding:10px;min-height:112px}
.mock-day>b{font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:var(--color-navy)}
.mock-card{background:#fff;border:1px solid var(--color-border);border-left:3px solid var(--color-primary);border-radius:10px;padding:8px;margin-top:8px;box-shadow:var(--shadow-sm)}
.mock-card p{margin:0 0 6px;font-size:12.5px;font-weight:650;line-height:1.4;color:var(--color-navy)}
.chip{display:inline-block;font-size:10.5px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;padding:2px 8px;border-radius:var(--radius-full);background:var(--color-muted);color:var(--color-muted-foreground)}
.chip-pending{background:#FEF3C7;color:#92400E}
.chip-scheduled{background:#DBEAFE;color:#1E40AF}
.chip-published{background:#DCFCE7;color:var(--color-success)}
.mock-approve{margin-top:12px;border:1px solid #FDE68A;border-left:4px solid var(--color-accent);background:var(--color-accent-soft);border-radius:14px;padding:14px}
.mock-approve p{margin:4px 0 10px;font-size:14px;font-weight:600;color:var(--color-navy)}
.mock-approve .row{display:flex;gap:8px}
.mock-approve .btn{padding:7px 16px;font-size:14px}
/* platforms strip */
.platforms{padding:34px 0 6px;text-align:center}
.platforms p{font-size:12px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--color-muted-foreground);margin:0 0 16px}
.platform-row{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
.platform{display:inline-flex;align-items:center;gap:8px;background:var(--color-card);border:1px solid var(--color-border);border-radius:var(--radius-full);padding:8px 16px;font-weight:700;color:var(--color-navy);box-shadow:var(--shadow-sm)}
.badge{font-size:11px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;padding:2px 9px;border-radius:var(--radius-full);background:#DCFCE7;color:var(--color-success)}
.badge.soon{background:#F1F5F9;color:var(--color-muted-foreground)}
/* sections */
section.block{padding:76px 0 8px}
.kicker{font-size:12px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--color-accent-strong);margin:0 0 10px}
h2{font-size:38px;line-height:1.15;letter-spacing:-.025em;color:var(--color-navy);margin:0 0 14px;font-weight:800;max-width:720px}
.section-sub{font-size:17px;color:var(--color-muted-foreground);max-width:700px;margin:0}
.features{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:38px}
.feature{background:var(--color-card);border:1px solid var(--color-border);border-radius:var(--radius-lg);padding:26px;box-shadow:var(--shadow-sm);transition:box-shadow var(--transition),transform var(--transition)}
.feature:hover{box-shadow:var(--shadow-md);transform:translateY(-2px)}
.feature .icon{width:46px;height:46px;border-radius:13px;display:inline-flex;align-items:center;justify-content:center;background:#EFF6FF;color:var(--color-primary);margin-bottom:16px}
.feature.hot .icon{background:var(--color-accent-soft);color:var(--color-accent-strong)}
.feature h3{margin:0 0 8px;font-size:18px;color:var(--color-navy);letter-spacing:-.01em}
.feature p{margin:0;color:var(--color-muted-foreground);font-size:15px}
/* how it works */
.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:38px}
.step{background:var(--color-card);border:1px solid var(--color-border);border-radius:var(--radius-lg);padding:28px;box-shadow:var(--shadow-sm);position:relative}
.step-num{width:40px;height:40px;border-radius:50%;background:var(--color-navy);color:#fff;display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:17px;margin-bottom:16px}
.step h3{margin:0 0 8px;font-size:18px;color:var(--color-navy)}
.step p{margin:0;color:var(--color-muted-foreground);font-size:15px}
code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;background:var(--color-muted);color:var(--color-navy);padding:2px 7px;border-radius:6px;font-size:.92em}
/* agent integration */
.agent-panel{margin-top:38px;background:linear-gradient(135deg,#0B1226,#0F172A 55%,#1E3A8A);border-radius:20px;padding:40px;display:grid;grid-template-columns:1fr 1fr;gap:36px;align-items:center;color:#fff;box-shadow:var(--shadow-md)}
.agent-panel h3{font-size:27px;margin:0 0 12px;letter-spacing:-.02em}
.agent-panel p{color:#CBD5E1;margin:0 0 14px}
.agent-panel ul{margin:0;padding-left:20px;color:#E2E8F0}
.agent-panel li{margin:6px 0}
pre{background:rgba(2,6,23,.72);border:1px solid rgba(148,163,184,.35);border-radius:14px;padding:20px;overflow-x:auto;margin:0;font-size:13.5px;line-height:1.7;color:#E2E8F0}
pre code{background:none;color:inherit;padding:0}
/* pricing */
.pricing{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:38px;align-items:stretch}
.plan{background:var(--color-card);border:1px solid var(--color-border);border-radius:var(--radius-lg);padding:30px;box-shadow:var(--shadow-sm);display:flex;flex-direction:column}
.plan.featured{border:2px solid var(--color-primary);box-shadow:var(--shadow-md);position:relative}
.plan .tag{position:absolute;top:-13px;left:24px;background:var(--color-accent-strong);color:#fff;font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;padding:3px 11px;border-radius:var(--radius-full)}
.plan h3{margin:0;font-size:18px;color:var(--color-navy)}
.price{margin:16px 0 4px}
.price b{font-size:42px;color:var(--color-navy);letter-spacing:-.03em}
.price span{color:var(--color-muted-foreground);font-weight:600}
.plan .desc{color:var(--color-muted-foreground);font-size:15px;margin:0 0 18px}
.plan ul{list-style:none;margin:0 0 26px;padding:0;color:var(--color-foreground);font-size:15px}
.plan li{padding:6px 0 6px 26px;position:relative}
.plan li::before{content:"";position:absolute;left:2px;top:13px;width:12px;height:7px;border-left:2.5px solid var(--color-success);border-bottom:2.5px solid var(--color-success);transform:rotate(-45deg)}
.plan .btn{margin-top:auto}
.pricing-note{margin-top:16px;color:var(--color-muted-foreground);font-size:14px}
/* faq */
.faq{max-width:820px;margin-top:34px}
details{background:var(--color-card);border:1px solid var(--color-border);border-radius:14px;padding:18px 22px;margin-top:12px;box-shadow:var(--shadow-sm)}
summary{font-family:var(--font-heading);font-weight:700;color:var(--color-navy);cursor:pointer;font-size:16.5px}
details p{color:var(--color-muted-foreground);margin:10px 0 2px}
/* final cta + footer */
.final{margin:84px 0 0;color:#fff;text-align:center;background:
 radial-gradient(640px 300px at 15% 0%,rgba(59,130,246,.5),transparent 60%),
 radial-gradient(560px 280px at 85% 0%,rgba(234,88,12,.35),transparent 60%),
 linear-gradient(135deg,#0B1226,#0F172A 55%,#1E3A8A)}
.final-inner{max-width:820px;margin:auto;padding:76px 24px}
.final h2{color:#fff;margin-left:auto;margin-right:auto}
.final p{color:#CBD5E1;font-size:17px;margin:0 auto 30px;max-width:620px}
footer{background:var(--color-navy);color:#94A3B8;padding:38px 0 44px;font-size:14px}
.footer-inner{max-width:1180px;margin:auto;padding:0 24px;display:flex;gap:24px;flex-wrap:wrap;align-items:center}
footer .brand-name{color:#fff}
.footer-links{display:flex;gap:22px;margin-left:auto;flex-wrap:wrap}
.footer-links a{color:#CBD5E1}
.footer-links a:hover{color:#fff}
.footer-note{width:100%;margin:6px 0 0;color:#64748B}
@media(min-width:1440px){.wrap,.nav-inner,.hero-inner,.footer-inner{max-width:1280px}}
@media(max-width:1024px){.hero-inner{grid-template-columns:1fr;gap:44px}.features,.steps,.pricing{grid-template-columns:repeat(2,1fr)}.agent-panel{grid-template-columns:1fr}h1{font-size:46px}}
@media(max-width:768px){.nav-links{display:none}.nav-inner{gap:16px}.nav .btn{margin-left:auto}h1{font-size:38px}h2{font-size:30px}.hero-inner{padding:54px 20px 64px}section.block{padding:56px 0 4px}.mock-cal{grid-template-columns:repeat(2,1fr)}.agent-panel{padding:28px}}
@media(max-width:560px){.features,.steps,.pricing{grid-template-columns:1fr}.mock-stats{grid-template-columns:repeat(3,1fr)}.hero-ctas .btn{width:100%}}
@media(max-width:375px){h1{font-size:32px}.wrap{padding:0 16px}.nav-inner{padding:12px 16px}.mock-day{min-height:0}.mock-stats{grid-template-columns:1fr 1fr 1fr;gap:7px}.mock-stat{padding:9px}.mock-stat b{font-size:19px}}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}html{scroll-behavior:auto}.feature:hover{transform:none}.btn:active{transform:none}}
</style></head><body>

<header class="nav"><div class="nav-inner">
<a class="brand" href="/" aria-label="Loopcast home"><span class="brand-mark"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg></span><span class="brand-name">Loopcast</span><span class="brand-dot"></span></a>
<nav class="nav-links" aria-label="Main">
<a href="#features">Features</a><a href="#how">How it works</a><a href="#platforms">Platforms</a><a href="#pricing">Pricing</a><a href="#faq">FAQ</a>
</nav>
<a class="btn btn-primary" href="/app">Open console</a>
</div></header>

<section class="hero"><div class="hero-inner">
<div>
<span class="eyebrow"><i></i> Early access &middot; Bluesky live</span>
<h1>Your AI Agent posts. <span>You</span> <em>approve.</em></h1>
<p class="lede">Loopcast is the publishing control layer for personal AI agents. Your agent drafts, generates media and schedules &mdash; you review and approve &mdash; Loopcast publishes on time, retries when platforms hiccup, and reports back with receipts and daily data.</p>
<div class="hero-ctas">
<a class="btn btn-accent" href="/app">Open console</a>
<a class="btn btn-ghost-dark" href="#connect">Connect your agent</a>
</div>
<p class="hero-note">Works with any MCP-capable agent &mdash; Claude Code, Cursor, OpenClaw and more. No credit card for early access.</p>
</div>
<div class="mock" role="img" aria-label="Loopcast console preview: calendar with scheduled posts and an approval card">
<div class="mock-bar"><i class="r"></i><i class="y"></i><i class="g"></i><span>Loopcast console</span></div>
<div class="mock-body">
<div class="mock-stats">
<div class="mock-stat"><b>3</b><span>Pending</span></div>
<div class="mock-stat"><b>12</b><span>Scheduled</span></div>
<div class="mock-stat"><b>48</b><span>Published</span></div>
</div>
<div class="mock-cal">
<div class="mock-day"><b>Mon</b><div class="mock-card"><p>Launch notes, part 1</p><span class="chip chip-published">Published</span></div></div>
<div class="mock-day"><b>Tue</b><div class="mock-card"><p>Behind the build</p><span class="chip chip-scheduled">Scheduled</span></div></div>
<div class="mock-day"><b>Wed</b><div class="mock-card"><p>Weekly roundup</p><span class="chip chip-scheduled">Scheduled</span></div></div>
<div class="mock-day"><b>Thu</b><div class="mock-card"><p>New feature teaser</p><span class="chip chip-pending">Pending</span></div></div>
</div>
<div class="mock-approve">
<span class="chip chip-pending">Waiting for your approval</span>
<p>&ldquo;Shipping the daily report today &mdash; your agent reads yesterday&rsquo;s numbers before writing tomorrow&rsquo;s posts.&rdquo;</p>
<div class="row"><span class="btn btn-primary">Approve</span><span class="btn">Edit</span><span class="btn">Reject</span></div>
</div>
</div></div>
</div></section>

<div class="wrap platforms" id="platforms">
<p>Publish to your channels</p>
<div class="platform-row">
<span class="platform">Bluesky <span class="badge">Live</span></span>
<span class="platform">Threads <span class="badge soon">Coming soon</span></span>
<span class="platform">X <span class="badge soon">Coming soon</span></span>
<span class="platform">Instagram <span class="badge soon">Coming soon</span></span>
<span class="platform">Facebook <span class="badge soon">Coming soon</span></span>
<span class="platform">TikTok <span class="badge soon">Coming soon</span></span>
<span class="platform">YouTube <span class="badge soon">Coming soon</span></span>
</div>
</div>

<main class="wrap">
<section class="block" id="features">
<p class="kicker">Features</p>
<h2>Built for agents, supervised by humans</h2>
<p class="section-sub">Scheduling is the easy part. Loopcast is the control layer around it: permissions, approval, receipts, reliability and feedback &mdash; so an autonomous agent can post for you without going rogue.</p>
<div class="features">
<article class="feature hot">
<span class="icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-3.6 8-10V5l-8-3-8 3v7c0 6.4 8 10 8 10z"/><path d="m9 11.5 2 2 4-4.5"/></svg></span>
<h3>Permissions &amp; approval</h3>
<p>Choose auto, review or manual mode. Posts with links or prices always wait for you, daily caps stop runaway agents, and editing approved copy sends it back to the queue.</p>
</article>
<article class="feature">
<span class="icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/></svg></span>
<h3>Drag-and-drop calendar</h3>
<p>See everything your agent has queued, drag cards to a new day, edit or delete anything unpublished. You stay in control of the schedule at a glance.</p>
</article>
<article class="feature">
<span class="icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg></span>
<h3>Publish receipts &amp; audit log</h3>
<p>Every post carries a full lifecycle record &mdash; created, approved, published, failed &mdash; with the live platform link. Your agent can verify its own work.</p>
</article>
<article class="feature">
<span class="icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg></span>
<h3>Reliability engine</h3>
<p>Claim-before-publish prevents double posts, failures retry with structured reasons, and nothing fails silently &mdash; problems surface in your daily report.</p>
</article>
<article class="feature">
<span class="icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-4.5-4.5L6 21"/></svg></span>
<h3>Media, your way</h3>
<p>Your agent generates the image or video and hosts it anywhere &mdash; Loopcast stores only the link. No host handy? Upload directly. You preview everything before approval.</p>
</article>
<article class="feature">
<span class="icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><path d="M7 15l4-5 3 3 5-7"/></svg></span>
<h3>Daily report feedback loop</h3>
<p>Likes, reposts and replies flow back every day. Your agent reads the report each morning and adjusts topics and timing &mdash; the loop actually loops.</p>
</article>
</div>
</section>

<section class="block" id="how">
<p class="kicker">How it works</p>
<h2>From one sentence to a published post</h2>
<p class="section-sub">Tell your agent what you want. It does the work, Loopcast keeps it honest, you make the final call.</p>
<div class="steps">
<article class="step"><span class="step-num">1</span>
<h3>Connect your agent</h3>
<p>Open the console, copy your MCP endpoint and API key, and paste one config block into your agent. A ready-made skill pack teaches it the workflow.</p></article>
<article class="step"><span class="step-num">2</span>
<h3>Your agent creates &amp; schedules</h3>
<p>&ldquo;Make a post about the harms of smoking with an image, tomorrow 9am.&rdquo; Your agent writes it, generates the media, and queues it in Loopcast.</p></article>
<article class="step"><span class="step-num">3</span>
<h3>You approve, Loopcast publishes</h3>
<p>Preview the exact post and image, approve with one tap, and it goes out on schedule. Receipts and next-day numbers come back to you and your agent.</p></article>
</div>

<div class="agent-panel" id="connect">
<div>
<h3>One config block and your agent is in</h3>
<p>Loopcast speaks MCP first, REST second. Eleven tools cover the whole loop &mdash; create, reschedule, update, delete, publish, receipts, metrics and the daily report.</p>
<ul>
<li>Per-agent API key, revocable any time</li>
<li>Approval rules enforced server-side, not by prompt</li>
<li>Structured errors your agent can act on</li>
</ul>
</div>
<pre><code>{
  "mcpServers": {
    "loopcast": {
      "url": "https://YOUR-HUB.example/mcp",
      "headers": {
        "x-api-key": "YOUR_API_KEY"
      }
    }
  }
}</code></pre>
</div>
</section>

<section class="block" id="pricing">
<p class="kicker">Pricing</p>
<h2>Early-access pricing</h2>
<p class="section-sub">Loopcast is in early access. Plans below are the founding prices we are testing &mdash; no checkout yet, and nothing to pay today.</p>
<div class="pricing">
<article class="plan">
<h3>Free</h3>
<p class="price"><b>$0</b> <span>/ month</span></p>
<p class="desc">For trying the loop with one agent.</p>
<ul>
<li>1 connected channel</li>
<li>Approval queue &amp; drag calendar</li>
<li>Publish receipts</li>
<li>External-URL media</li>
</ul>
<a class="btn" href="/app">Open console</a>
</article>
<article class="plan featured">
<span class="tag">Founding &middot; coming soon</span>
<h3>Pro</h3>
<p class="price"><b>$9</b> <span>/ month</span></p>
<p class="desc">For creators whose agent posts every day.</p>
<ul>
<li>All channels as they launch</li>
<li>Daily report &amp; metrics history</li>
<li>Media uploads included</li>
<li>Higher daily caps</li>
</ul>
<a class="btn btn-primary" href="/app">Join early access</a>
</article>
<article class="plan">
<span class="tag" style="background:var(--color-navy)">Coming soon</span>
<h3>Team</h3>
<p class="price"><b>$19</b> <span>/ month</span></p>
<p class="desc">For small teams running several agents.</p>
<ul>
<li>Multiple agents &amp; API keys</li>
<li>Per-agent permissions</li>
<li>Shared approval queue</li>
<li>Priority support</li>
</ul>
<a class="btn" href="/app">Join early access</a>
</article>
</div>
<p class="pricing-note">Founding prices are indicative during early access and may change before paid plans launch. You will never be charged without choosing a plan first.</p>
</section>

<section class="block" id="faq">
<p class="kicker">FAQ</p>
<h2>Questions, answered honestly</h2>
<div class="faq">
<details><summary>Which platforms can I post to today?</summary>
<p>Bluesky is live, including image posts. Threads, X, Instagram, Facebook, TikTok and YouTube are in the queue and marked &ldquo;coming soon&rdquo; until each one truly publishes &mdash; we would rather label honestly than fake a logo wall.</p></details>
<details><summary>Which AI agents work with Loopcast?</summary>
<p>Any agent that can call an MCP server or a REST API &mdash; for example Claude Code, Cursor or OpenClaw. The skill pack in the console teaches your agent the create &rarr; approve &rarr; publish &rarr; report workflow.</p></details>
<details><summary>Can my agent post without asking me?</summary>
<p>Only if you let it. In review mode every agent post waits for your approval; in auto mode plain posts can flow while links and prices still stop for review; in manual mode everything waits. Daily caps apply in every mode.</p></details>
<details><summary>Where do my images and videos live?</summary>
<p>Wherever you want. By default your agent hosts generated media and Loopcast stores only the link, validating it again at publish time. Direct upload is available as a fallback, and you always preview media before approving.</p></details>
<details><summary>What does my agent learn from?</summary>
<p>Each morning Loopcast collects engagement on published posts and builds a daily report &mdash; totals, top post, upcoming queue, failures and suggestions. Your agent reads it through MCP and adjusts the next batch.</p></details>
<details><summary>Is Loopcast free right now?</summary>
<p>Yes &mdash; early access is free and there is no checkout. The Pro and Team prices above are founding prices we are testing for when paid plans launch.</p></details>
</div>
</section>
</main>

<section class="final"><div class="final-inner">
<h2>Give your agent a publishing desk &mdash; with you as editor-in-chief</h2>
<p>Connect your agent in minutes, approve from anywhere, and let the daily report make tomorrow&rsquo;s posts better than today&rsquo;s.</p>
<a class="btn btn-accent" href="/app">Open console</a>
</div></section>

<footer><div class="footer-inner">
<a class="brand" href="/"><span class="brand-mark"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg></span><span class="brand-name">Loopcast</span><span class="brand-dot"></span></a>
<nav class="footer-links" aria-label="Footer">
<a href="#features">Features</a><a href="#how">How it works</a><a href="#platforms">Platforms</a><a href="#pricing">Pricing</a><a href="#faq">FAQ</a><a href="/app">Console</a>
</nav>
<p class="footer-note">Loopcast &mdash; the publishing control layer for personal AI agents. Early access: Bluesky live, more channels coming soon.</p>
</div></footer>
</body></html>`;
