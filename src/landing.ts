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
/* hero: centered first screen with mode toggle + animated demo */
.hero{padding:54px 24px 70px;text-align:center;background:
 radial-gradient(720px 360px at 15% -10%,rgba(59,130,246,.16),transparent 60%),
 radial-gradient(640px 320px at 88% -14%,rgba(234,88,12,.14),transparent 60%),
 var(--color-bg)}
.mode-toggle{display:flex;align-items:center;justify-content:center;gap:14px;flex-wrap:wrap;font-weight:650;color:var(--color-muted-foreground);font-size:16px}
.mode-toggle .mode-label{cursor:pointer;transition:color var(--transition);background:none;border:0;font:inherit;padding:4px 2px}
.mode-toggle .mode-label.active{color:var(--color-navy);font-weight:800}
.switch{position:relative;width:58px;height:32px;border-radius:var(--radius-full);border:0;cursor:pointer;flex:none;
 background:linear-gradient(90deg,var(--color-primary),#7C3AED);box-shadow:0 6px 16px rgba(37,99,235,.35);transition:background var(--transition)}
.switch::after{content:"";position:absolute;top:4px;left:4px;width:24px;height:24px;border-radius:50%;background:#fff;
 box-shadow:0 2px 6px rgba(15,23,42,.35);transition:transform 260ms ease}
.switch[aria-checked="true"]::after{transform:translateX(26px)}
.hero h1{font-size:58px;line-height:1.07;letter-spacing:-.03em;margin:30px auto 16px;font-weight:800;color:var(--color-navy);max-width:860px}
.hero h1 span{color:var(--color-primary)}
.hero h1 em{font-style:normal;color:var(--color-accent-strong)}
.hero .lede{font-size:19px;line-height:1.65;color:var(--color-muted-foreground);max-width:700px;margin:0 auto}
.hero-ctas{display:flex;gap:12px;flex-wrap:wrap;justify-content:center;margin-top:28px}
.hero-note{margin-top:14px;font-size:14px;color:var(--color-muted-foreground)}
.eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--color-primary-hover);border:1px solid #BFDBFE;background:#EFF6FF;padding:5px 12px;border-radius:var(--radius-full);margin-top:26px}
.eyebrow i{width:7px;height:7px;border-radius:50%;background:#22C55E;display:inline-block}
/* big gradient demo panel */
.demo-panel{max-width:1080px;margin:44px auto 0;border-radius:30px;padding:44px 40px 48px;color:#fff;position:relative;overflow:hidden;
 background:
 radial-gradient(560px 340px at 85% 110%,rgba(234,88,12,.85),transparent 62%),
 radial-gradient(620px 380px at 8% -10%,rgba(59,130,246,.9),transparent 60%),
 linear-gradient(125deg,#1D4ED8 0%,#2563EB 30%,#7C3AED 68%,#C2410C 115%);
 box-shadow:0 34px 80px rgba(37,99,235,.35)}
.demo-panel::before{content:"";position:absolute;inset:0;background:radial-gradient(420px 240px at 50% 0%,rgba(255,255,255,.22),transparent 65%);pointer-events:none}
.demo-caption{position:relative;font-family:var(--font-heading);font-size:23px;font-weight:700;letter-spacing:-.01em;margin:0 0 26px;text-shadow:0 2px 14px rgba(15,23,42,.35)}
/* chat demo window */
.demo{position:relative;max-width:760px;margin:auto;text-align:left;background:rgba(11,18,38,.94);border:1px solid rgba(255,255,255,.28);
 border-radius:18px;box-shadow:0 26px 60px rgba(2,6,23,.5);overflow:hidden}
.demo-bar{display:flex;align-items:center;gap:7px;padding:12px 16px;border-bottom:1px solid rgba(148,163,184,.25);color:#E2E8F0;font-weight:700;font-size:14px}
.demo-bar i{width:11px;height:11px;border-radius:50%;display:inline-block}
.demo-bar .r{background:#F87171}.demo-bar .y{background:#FBBF24}.demo-bar .g{background:#34D399}
.demo-bar span{margin-left:8px}
.demo-body{padding:20px 20px 22px;min-height:430px}
.bubble{max-width:82%;border-radius:16px;padding:12px 16px;font-size:15px;line-height:1.5;opacity:0;transform:translateY(10px);transition:opacity 350ms ease,transform 350ms ease}
.bubble.show{opacity:1;transform:none}
.bubble-user{margin-left:auto;background:var(--color-primary);color:#fff;border-bottom-right-radius:5px;min-height:48px}
.bubble-user .caret{display:inline-block;width:2px;height:1em;background:#fff;vertical-align:-2px;margin-left:2px;animation:blink 800ms steps(1) infinite}
@keyframes blink{50%{opacity:0}}
.bubble-agent{margin-top:14px;background:rgba(255,255,255,.09);border:1px solid rgba(148,163,184,.3);color:#E2E8F0;border-bottom-left-radius:5px}
.thinking{display:none;gap:5px;padding:4px 0}
.thinking i{width:7px;height:7px;border-radius:50%;background:#93C5FD;animation:dot 900ms ease-in-out infinite}
.thinking i:nth-child(2){animation-delay:150ms}.thinking i:nth-child(3){animation-delay:300ms}
@keyframes dot{0%,100%{transform:translateY(0);opacity:.5}50%{transform:translateY(-4px);opacity:1}}
.demo-cards{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:18px}
.demo-card{background:#fff;border-radius:13px;overflow:hidden;color:var(--color-navy);opacity:0;transform:translateY(18px) scale(.96);
 transition:opacity 420ms ease,transform 620ms cubic-bezier(.22,1,.36,1);box-shadow:0 10px 24px rgba(2,6,23,.35)}
.demo-card.show{opacity:1;transform:none}
.demo-card.to-cal{transform:translateY(64px) scale(.82);opacity:.92}
.demo-thumb{height:74px;position:relative}
.thumb-1{background:linear-gradient(135deg,#2563EB,#06B6D4)}
.thumb-2{background:linear-gradient(135deg,#EA580C,#F59E0B)}
.thumb-3{background:linear-gradient(135deg,#7C3AED,#EC4899)}
.thumb-4{background:linear-gradient(135deg,#059669,#84CC16)}
.demo-thumb .plat{position:absolute;top:8px;left:8px;background:rgba(2,6,23,.55);color:#fff;font-size:10px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;padding:2px 8px;border-radius:var(--radius-full)}
.demo-card .txt{padding:10px 12px 12px}
.demo-card p{margin:0 0 8px;font-size:12.5px;font-weight:650;line-height:1.4;min-height:35px}
.demo-meta{display:flex;align-items:center;justify-content:space-between;gap:6px}
.chip{display:inline-block;font-size:10.5px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;padding:2px 8px;border-radius:var(--radius-full);background:var(--color-muted);color:var(--color-muted-foreground)}
.chip-pending{background:#FEF3C7;color:#92400E}
.chip-scheduled{background:#DBEAFE;color:#1E40AF}
.chip-published{background:#DCFCE7;color:var(--color-success)}
.engagement{font-size:12px;font-weight:800;color:var(--color-accent-strong);opacity:0;transition:opacity 300ms ease;white-space:nowrap}
.engagement.show{opacity:1}
.approve-bar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:18px;background:rgba(255,247,237,.97);
 border:1px solid #FDE68A;border-left:4px solid var(--color-accent);border-radius:13px;padding:12px 16px;color:var(--color-navy);
 opacity:0;transform:translateY(12px);transition:opacity 350ms ease,transform 350ms ease}
.approve-bar.show{opacity:1;transform:none}
.approve-bar p{margin:0;font-weight:700;font-size:14.5px;flex:1;min-width:180px}
.approve-btn{display:inline-flex;align-items:center;gap:7px;background:var(--color-primary);color:#fff;font-weight:800;font-size:14px;
 border:0;border-radius:10px;padding:8px 18px;cursor:pointer;transition:background 300ms ease,transform 200ms ease}
.approve-btn .check{width:17px;height:17px}
.approve-btn .check path{stroke-dasharray:24;stroke-dashoffset:24;transition:stroke-dashoffset 450ms ease 80ms}
.approve-btn.done{background:#16A34A}
.approve-btn.done .check path{stroke-dashoffset:0}
.mini-cal{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:16px}
.mini-day{border:1.5px dashed rgba(255,255,255,.45);border-radius:12px;padding:9px 11px;color:#E0E7FF;font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;min-height:58px;transition:background 350ms ease,border-color 350ms ease}
.mini-day.filled{background:rgba(255,255,255,.16);border-style:solid;border-color:rgba(255,255,255,.75)}
.mini-day .slot{display:block;margin-top:7px;height:16px;border-radius:5px;background:rgba(255,255,255,.25);transform:scaleX(0);transform-origin:left;transition:transform 450ms ease}
.mini-day.filled .slot{transform:scaleX(1)}
/* classic calendar demo */
.classic-demo{display:none;position:relative;max-width:760px;margin:auto;text-align:left;background:rgba(255,255,255,.96);
 border-radius:18px;box-shadow:0 26px 60px rgba(2,6,23,.5);padding:20px;color:var(--color-navy)}
.hero.classic .classic-demo{display:block}
.hero.classic .demo{display:none}
.classic-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;position:relative}
.classic-day{background:#FBFCFE;border:1px solid var(--color-border);border-radius:13px;padding:11px;min-height:150px}
.classic-day>b{font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase}
.classic-card{background:#fff;border:1px solid var(--color-border);border-left:3px solid var(--color-primary);border-radius:10px;padding:9px;margin-top:9px;box-shadow:var(--shadow-sm);font-size:12.5px;font-weight:650;line-height:1.4}
.classic-card.hot{border-left-color:var(--color-accent)}
.drag-card{position:absolute;top:44px;left:12px;width:calc(25% - 21px);z-index:3;cursor:grab;box-shadow:0 16px 34px rgba(15,23,42,.3);
 animation:dragmove 6s ease-in-out infinite}
@keyframes dragmove{
 0%,12%{transform:translate(0,0) rotate(0deg)}
 22%{transform:translate(10px,-8px) rotate(-2deg) scale(1.04)}
 45%,58%{transform:translate(calc(200% + 24px),34px) rotate(1.5deg) scale(1.04)}
 68%{transform:translate(calc(200% + 24px),34px) rotate(0deg) scale(1)}
 88%,100%{transform:translate(0,0) rotate(0deg)}}
.drop-hint{position:absolute;top:78px;left:calc(50% + 6px);width:calc(25% - 21px);height:74px;border:2px dashed var(--color-accent);
 border-radius:10px;background:rgba(234,88,12,.08);animation:hintpulse 6s ease-in-out infinite}
@keyframes hintpulse{0%,18%{opacity:0}30%,62%{opacity:1}78%,100%{opacity:0}}
.classic-note{margin:16px 2px 0;color:var(--color-muted-foreground);font-size:14.5px;font-weight:600}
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
@media(min-width:1440px){.wrap,.nav-inner,.footer-inner{max-width:1280px}.demo-panel{max-width:1160px}}
@media(max-width:1024px){.features,.steps,.pricing{grid-template-columns:repeat(2,1fr)}.agent-panel{grid-template-columns:1fr}.hero h1{font-size:46px}}
@media(max-width:768px){.nav-links{display:none}.nav-inner{gap:16px}.nav .btn{margin-left:auto}.hero h1{font-size:38px}h2{font-size:30px}.hero{padding:40px 16px 54px}section.block{padding:56px 0 4px}.agent-panel{padding:28px}.demo-panel{padding:32px 18px 36px;border-radius:22px}.demo-cards,.mini-cal{grid-template-columns:repeat(2,1fr)}.demo-body{min-height:0;padding:16px}.classic-grid{grid-template-columns:repeat(2,1fr)}.drag-card,.drop-hint{display:none}.bubble{max-width:94%}}
@media(max-width:560px){.features,.steps,.pricing{grid-template-columns:1fr}.hero-ctas .btn{width:100%}.mode-toggle{font-size:14.5px;gap:10px}.demo-caption{font-size:19px}}
@media(max-width:375px){.hero h1{font-size:31px}.wrap{padding:0 16px}.nav-inner{padding:12px 16px}.demo-thumb{height:56px}.demo-card p{min-height:0}}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}.bubble,.demo-card,.approve-bar,.engagement{opacity:1!important;transform:none!important}.mini-day .slot{transform:scaleX(1)!important}.approve-btn .check path{stroke-dashoffset:0!important}html{scroll-behavior:auto}.feature:hover{transform:none}.btn:active{transform:none}}
</style></head><body>

<header class="nav"><div class="nav-inner">
<a class="brand" href="/" aria-label="Loopcast home"><span class="brand-mark"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg></span><span class="brand-name">Loopcast</span><span class="brand-dot"></span></a>
<nav class="nav-links" aria-label="Main">
<a href="#features">Features</a><a href="#how">How it works</a><a href="#platforms">Platforms</a><a href="#pricing">Pricing</a><a href="#faq">FAQ</a>
</nav>
<a class="btn btn-primary" href="/app">Open console</a>
</div></header>

<section class="hero" id="hero">
<div class="mode-toggle" role="group" aria-label="Scheduling mode">
<button type="button" class="mode-label active" id="modeAgenticLabel">I need agentic scheduling</button>
<button type="button" class="switch" id="modeToggle" role="switch" aria-checked="false" aria-label="Toggle between agentic and classic scheduling"></button>
<button type="button" class="mode-label" id="modeClassicLabel">I need classic scheduling</button>
</div>
<span class="eyebrow"><i></i> Early access &middot; Bluesky live</span>
<h1 id="heroHeadline">Tell Your <span>AI Agent</span> What to <em>Create</em></h1>
<p class="lede" id="heroLede">Your AI Agent posts. You approve. Loopcast is the publishing control layer for personal AI agents &mdash; your agent drafts, generates media and schedules, you review, and Loopcast publishes on time with receipts and daily data.</p>
<div class="hero-ctas">
<a class="btn btn-accent" href="/app">Open console</a>
<a class="btn" href="#connect">Connect your agent</a>
</div>
<p class="hero-note">Works with any MCP-capable agent &mdash; Claude Code, Cursor, OpenClaw and more. No credit card for early access.</p>

<div class="demo-panel" id="demoPanel">
<p class="demo-caption" id="demoCaption">via your AI Agent</p>

<div class="demo" id="agentDemo" role="img" aria-label="Animated demo: you ask your AI agent to create four fitness posts, it generates them, you approve, they publish and engagement comes back">
<div class="demo-bar"><i class="r"></i><i class="y"></i><i class="g"></i><span>Your AI Agent</span></div>
<div class="demo-body">
<div class="bubble bubble-user" id="demoUserBubble"><span id="demoTyped"></span><span class="caret" aria-hidden="true"></span></div>
<div class="bubble bubble-agent" id="demoAgentBubble">
<span class="thinking" id="demoThinking" aria-hidden="true"><i></i><i></i><i></i></span>
<span id="demoAgentText">On it &mdash; generating 4 posts from this week&rsquo;s fitness topics and scheduling them in Loopcast.</span>
</div>
<div class="demo-cards" id="demoCards">
<article class="demo-card"><div class="demo-thumb thumb-1"><span class="plat">Bluesky</span></div><div class="txt"><p>Burn calories at home: 20-min full-body HIIT, no equipment.</p><div class="demo-meta"><span class="chip chip-pending demo-status">Pending</span><span class="engagement">&#10084; <b class="eng-num" data-target="128">0</b></span></div></div></article>
<article class="demo-card"><div class="demo-thumb thumb-2"><span class="plat">Bluesky</span></div><div class="txt"><p>5-minute morning stretch to fix desk posture.</p><div class="demo-meta"><span class="chip chip-pending demo-status">Pending</span><span class="engagement">&#10084; <b class="eng-num" data-target="86">0</b></span></div></div></article>
<article class="demo-card"><div class="demo-thumb thumb-3"><span class="plat">Bluesky</span></div><div class="txt"><p>Top 3 stretches to relieve back pain after sitting all day.</p><div class="demo-meta"><span class="chip chip-pending demo-status">Pending</span><span class="engagement">&#10084; <b class="eng-num" data-target="214">0</b></span></div></div></article>
<article class="demo-card"><div class="demo-thumb thumb-4"><span class="plat">Bluesky</span></div><div class="txt"><p>Track your progress: small daily wins beat big results.</p><div class="demo-meta"><span class="chip chip-pending demo-status">Pending</span><span class="engagement">&#10084; <b class="eng-num" data-target="97">0</b></span></div></div></article>
</div>
<div class="approve-bar" id="demoApprove">
<p>4 posts waiting for your approval</p>
<button type="button" class="approve-btn" id="demoApproveBtn" tabindex="-1" aria-hidden="true"><svg class="check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5 9.5 18 20 6.5"/></svg><span id="demoApproveLabel">Approve all</span></button>
</div>
<div class="mini-cal" aria-hidden="true">
<div class="mini-day">Mon<span class="slot"></span></div>
<div class="mini-day">Tue<span class="slot"></span></div>
<div class="mini-day">Wed<span class="slot"></span></div>
<div class="mini-day">Thu<span class="slot"></span></div>
</div>
</div></div>

<div class="classic-demo" id="classicDemo" role="img" aria-label="Animated demo: dragging a scheduled post card from Monday to Wednesday on the Loopcast calendar">
<div class="classic-grid">
<div class="classic-day"><b>Mon</b><div class="classic-card">Launch notes, part 1<br><span class="chip chip-published">Published</span></div></div>
<div class="classic-day"><b>Tue</b><div class="classic-card">Behind the build<br><span class="chip chip-scheduled">Scheduled</span></div></div>
<div class="classic-day"><b>Wed</b><div class="classic-card">Weekly roundup<br><span class="chip chip-scheduled">Scheduled</span></div></div>
<div class="classic-day"><b>Thu</b><div class="classic-card">New feature teaser<br><span class="chip chip-pending">Pending</span></div></div>
<div class="drop-hint" aria-hidden="true"></div>
<div class="classic-card hot drag-card" aria-hidden="true">Product update post<br><span class="chip chip-scheduled">Drag me</span></div>
</div>
<p class="classic-note">Prefer hands-on? Drag any card to a new day, edit copy inline, approve from the queue &mdash; classic scheduling, same control layer.</p>
</div>

</div>
</section>

<div class="wrap platforms" id="platforms">
<p>Publish to your channels</p>
<div class="platform-row">
<span class="platform">Bluesky <span class="badge">Live</span></span>
<span class="platform">Threads <span class="badge soon">Beta</span></span>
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
<p>Register in the console to get your own API key (shown once), connect Bluesky with an app password, then paste one MCP config block into your agent. A ready-made skill pack teaches it the workflow.</p></article>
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
<p class="section-sub">Registration is open for early access &mdash; create a free account and get your API key today. Plans below are the founding prices we are testing; no checkout yet, and nothing to pay today.</p>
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
<p>Bluesky is live, including image posts. Threads is in Beta: the integration is built (OAuth connect, 500-character posts, image posts, receipts and insights) and opens once our Meta app setup and review complete &mdash; until then it is labelled Beta, not Live. X, Instagram, Facebook, TikTok and YouTube are in the queue and marked &ldquo;coming soon&rdquo; until each one truly publishes &mdash; we would rather label honestly than fake a logo wall.</p></details>
<details><summary>Which AI agents work with Loopcast?</summary>
<p>Any agent that can call an MCP server or a REST API &mdash; for example Claude Code, Cursor or OpenClaw. The skill pack in the console teaches your agent the create &rarr; approve &rarr; publish &rarr; report workflow.</p></details>
<details><summary>I only have a rough idea &mdash; who writes the post?</summary>
<p>Your agent does. The Loopcast skill teaches it to turn one sentence into publishable copy: hook first line, story or value, a soft call to action, platform-length fit, an image concept with alt text, and a suggested time. It drafts variants, submits the best one, and it still waits for your approval &mdash; and it never invents prices, claims or links you did not provide.</p></details>
<details><summary>Can my agent post without asking me?</summary>
<p>Only if you let it. In review mode every agent post waits for your approval; in auto mode plain posts can flow while links and prices still stop for review; in manual mode everything waits. Daily caps apply in every mode.</p></details>
<details><summary>Where do my images and videos live?</summary>
<p>Wherever you want. By default your agent hosts generated media and Loopcast stores only the link, validating it again at publish time. Direct upload is available as a fallback, and you always preview media before approving.</p></details>
<details><summary>What does my agent learn from?</summary>
<p>Each morning Loopcast collects engagement on published posts and builds a daily report &mdash; totals, top post, upcoming queue, failures and suggestions. Your agent reads it through MCP and adjusts the next batch.</p></details>
<details><summary>How do I get an API key?</summary>
<p>Open the console and register with email and password. Your first API key is shown once &mdash; copy it into your agent config. You can create more keys, or revoke any key, from Connect agent in the console.</p></details>
<details><summary>Is Loopcast free right now?</summary>
<p>Yes &mdash; registration for early access is free and there is no checkout. The Pro and Team prices above are founding prices we are testing for when paid plans launch.</p></details>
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
<script>
(function(){
var hero=document.getElementById('hero'),toggle=document.getElementById('modeToggle');
var labelA=document.getElementById('modeAgenticLabel'),labelC=document.getElementById('modeClassicLabel');
var headline=document.getElementById('heroHeadline'),caption=document.getElementById('demoCaption');
var classic=false;
function setMode(toClassic){
  classic=toClassic;
  hero.classList.toggle('classic',classic);
  toggle.setAttribute('aria-checked',classic?'true':'false');
  labelA.classList.toggle('active',!classic);
  labelC.classList.toggle('active',classic);
  headline.innerHTML=classic
    ? 'Drag, Drop, <span>Done</span> &mdash; <em>Classic</em> Scheduling'
    : 'Tell Your <span>AI Agent</span> What to <em>Create</em>';
  caption.textContent=classic?'via drag-and-drop calendar':'via your AI Agent';
}
toggle.addEventListener('click',function(){setMode(!classic);});
labelA.addEventListener('click',function(){setMode(false);});
labelC.addEventListener('click',function(){setMode(true);});

/* animated agent demo, 12s loop, pause on hover, static if reduced motion */
var MSG='Create 4 social media posts about fitness and schedule them in Loopcast for this week.';
var typed=document.getElementById('demoTyped'),userBubble=document.getElementById('demoUserBubble');
var agentBubble=document.getElementById('demoAgentBubble'),thinking=document.getElementById('demoThinking');
var agentText=document.getElementById('demoAgentText');
var cards=Array.prototype.slice.call(document.querySelectorAll('.demo-card'));
var statuses=Array.prototype.slice.call(document.querySelectorAll('.demo-status'));
var engagements=Array.prototype.slice.call(document.querySelectorAll('.engagement'));
var engNums=Array.prototype.slice.call(document.querySelectorAll('.eng-num'));
var approveBar=document.getElementById('demoApprove'),approveBtn=document.getElementById('demoApproveBtn');
var approveLabel=document.getElementById('demoApproveLabel');
var miniDays=Array.prototype.slice.call(document.querySelectorAll('.mini-day'));
var panel=document.getElementById('demoPanel');
var reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function finalState(){
  typed.textContent=MSG;userBubble.classList.add('show');agentBubble.classList.add('show');
  thinking.style.display='none';agentText.style.display='';
  cards.forEach(function(c){c.classList.add('show');});
  statuses.forEach(function(st){st.textContent='Published';st.className='chip chip-published demo-status';});
  engagements.forEach(function(e){e.classList.add('show');});
  engNums.forEach(function(n){n.textContent=n.getAttribute('data-target');});
  approveBar.classList.add('show');approveBtn.classList.add('done');approveLabel.textContent='Approved';
  miniDays.forEach(function(d){d.classList.add('filled');});
}
if(reduced){finalState();return;}

var LOOP=12000,elapsed=0,last=null,paused=false,fired={};
panel.addEventListener('mouseenter',function(){paused=true;});
panel.addEventListener('mouseleave',function(){paused=false;});
function once(key,at,t,fn){if(t>=at&&!fired[key]){fired[key]=1;fn();}}
function reset(){
  fired={};typed.textContent='';
  userBubble.classList.remove('show');agentBubble.classList.remove('show');
  thinking.style.display='none';agentText.style.display='none';
  cards.forEach(function(c){c.classList.remove('show','to-cal');});
  statuses.forEach(function(st){st.textContent='Pending';st.className='chip chip-pending demo-status';});
  engagements.forEach(function(e){e.classList.remove('show');});
  engNums.forEach(function(n){n.textContent='0';});
  approveBar.classList.remove('show');approveBtn.classList.remove('done');approveLabel.textContent='Approve all';
  miniDays.forEach(function(d){d.classList.remove('filled');});
}
reset();
function frame(now){
  if(last===null)last=now;
  var dt=now-last;last=now;
  if(!paused&&!classic){
    elapsed+=dt;
    if(elapsed>=LOOP){elapsed=elapsed%LOOP;reset();}
    var t=elapsed;
    once('user',150,t,function(){userBubble.classList.add('show');});
    var chars=Math.floor(Math.max(0,Math.min(1,(t-350)/1700))*MSG.length);
    typed.textContent=MSG.slice(0,chars);
    once('think',2250,t,function(){agentBubble.classList.add('show');thinking.style.display='inline-flex';});
    once('reply',3050,t,function(){thinking.style.display='none';agentText.style.display='';});
    cards.forEach(function(c,i){once('card'+i,3500+i*420,t,function(){c.classList.add('show');});});
    once('approve',5450,t,function(){approveBar.classList.add('show');});
    once('approved',6350,t,function(){approveBtn.classList.add('done');approveLabel.textContent='Approved';
      statuses.forEach(function(st){st.textContent='Scheduled';st.className='chip chip-scheduled demo-status';});});
    once('tocal',7150,t,function(){cards.forEach(function(c){c.classList.add('to-cal');});
      miniDays.forEach(function(d,i){setTimeout(function(){d.classList.add('filled');},i*160);});});
    once('published',8450,t,function(){cards.forEach(function(c){c.classList.remove('to-cal');});
      statuses.forEach(function(st){st.textContent='Published';st.className='chip chip-published demo-status';});
      engagements.forEach(function(e){e.classList.add('show');});});
    if(t>8600){
      var k=Math.min(1,(t-8600)/1500);k=1-Math.pow(1-k,3);
      engNums.forEach(function(n){n.textContent=Math.round(k*parseInt(n.getAttribute('data-target'),10));});
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
})();
</script>
</body></html>`;
