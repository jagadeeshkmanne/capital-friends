#!/usr/bin/env python3
"""Generates the public SEO pages (calculators + feature pages) into react-app/public/<slug>/index.html,
plus public/sitemap.xml and public/seo/{site.css,calc.js}. Run: python3 seo/gen.py  (from react-app/).
Content lives in PAGES below; edit and re-run. The pages are plain HTML so Google indexes them fully."""
import os, sys, json, re, datetime, html
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from illus import art as _art, CSS as ART_CSS
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')
SITE = 'https://capitalfriends.in'
TODAY = datetime.date.today().isoformat()
APP_CTA = '/'

# ─────────────────────────── shared chrome ───────────────────────────
CSS = r"""
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth}
body{font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:16px;background:#f8fafc;color:#0f172a;line-height:1.7;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;text-rendering:optimizeLegibility}
a{color:#0891b2;text-decoration:none}a:hover{text-decoration:underline}
header.top{position:sticky;top:0;z-index:100;background:#1e1b4b;box-shadow:0 1px 0 rgba(255,255,255,.06) inset}
header.top .in{position:relative;max-width:1360px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:0 40px;height:60px}
.brand{display:inline-flex;align-items:center;gap:10px;font-size:17px;font-weight:700;letter-spacing:-.02em;color:#fff;white-space:nowrap}.brand:hover{text-decoration:none}
.brand img{height:34px;width:auto;display:block}.brand em{color:#34d399;font-style:normal}
.nav{display:inline-flex;align-items:center;gap:2px;margin-right:auto}
.nav>a,.menu>a{display:inline-flex;align-items:center;gap:6px;color:#e2e8f0;font-size:13.5px;font-weight:600;padding:8px 10px;border-radius:8px;white-space:nowrap}
.nav>a:hover,.menu>a:hover,.menu:hover>a,.menu:focus-within>a{background:rgba(255,255,255,.08);color:#fff;text-decoration:none}
.nav a.gp{margin-left:10px;color:#a7f3d0}.nav a.on,.menu>a.on{color:#fff;box-shadow:inset 0 -2px 0 #34d399;border-radius:8px 8px 0 0}
.menu{position:relative}.menu svg{width:10px;height:10px}
.dd{position:absolute;left:0;top:100%;padding-top:8px;display:none;z-index:110}.menu:hover .dd,.menu:focus-within .dd{display:block}
.dd .col{display:flex;flex-direction:column;min-width:210px;padding:12px 8px;background:#fff;border-radius:12px;box-shadow:0 18px 40px -12px rgba(15,23,42,.35),0 0 0 1px #e2e8f0}
.dd a{font-size:13.5px;color:#0f172a;padding:6px 10px;border-radius:7px;white-space:nowrap}.dd a:hover{background:#f1f5f9;text-decoration:none}.dd a.cur{background:#ecfdf5;color:#047857;font-weight:700}
.dd a.all{color:#059669;font-weight:700;margin-top:6px}
.hr{display:flex;align-items:center;gap:8px}
.fam{display:none;align-items:center;gap:9px;margin-right:10px;padding:4px 16px 4px 5px;border-radius:999px;background:linear-gradient(90deg,rgba(52,211,153,.22),rgba(52,211,153,.08));box-shadow:inset 0 0 0 1px rgba(52,211,153,.5),0 0 18px -4px rgba(52,211,153,.45);animation:famGlow 3s ease-in-out infinite}
.fam.on{display:inline-flex}.fam svg{display:block}
@keyframes famGlow{50%{box-shadow:inset 0 0 0 1px rgba(52,211,153,.75),0 0 26px -2px rgba(52,211,153,.55)}}
.famt{display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:600;color:#d1fae5;white-space:nowrap}.famt b{color:#fff;font-weight:800;font-size:15px}
.live{width:7px;height:7px;border-radius:50%;background:#34d399;animation:livePulse 1.8s infinite}
@keyframes livePulse{0%{box-shadow:0 0 0 0 rgba(52,211,153,.6)}70%{box-shadow:0 0 0 6px rgba(52,211,153,0)}100%{box-shadow:0 0 0 0 rgba(52,211,153,0)}}
.ic{width:36px;height:36px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;color:#fff;box-shadow:0 0 0 2px rgba(255,255,255,.18);transition:transform .15s,box-shadow .15s}
.ic.yt{background:#ff0000}.ic.ig{background:radial-gradient(circle at 30% 107%,#fdf497 0%,#fdf497 5%,#fd5949 45%,#d6249f 60%,#285aeb 90%)}
.ic:hover{transform:translateY(-1px);box-shadow:0 0 0 3px rgba(255,255,255,.35);text-decoration:none}
a.go{display:inline-flex;align-items:center;height:36px;padding:0 16px;margin-left:6px;border-radius:999px;color:#0b1120;font-weight:700;font-size:13.5px;background:#fff;white-space:nowrap}a.go:hover{background:#d1fae5;text-decoration:none}
@media(prefers-reduced-motion:reduce){.fam,.live{animation:none}}
.burger{display:none}
@media(max-width:760px){
 header.top .in{height:54px;padding:0 12px}.brand img{height:30px}.brand span{display:none}.ic{width:34px;height:34px}.hr{gap:6px}.fam{margin-right:2px}.famt span{display:none}a.go{display:none}
 .nav{display:none}
 .burger{display:block;position:relative}.burger summary{list-style:none;cursor:pointer;width:40px;height:40px;display:grid;place-items:center;border-radius:8px;color:#e2e8f0}.burger summary::-webkit-details-marker{display:none}
 .burger[open] summary{background:rgba(255,255,255,.1)}
 .burger .sheet{position:absolute;right:0;top:48px;width:min(92vw,340px);max-height:calc(100vh - 70px);overflow:auto;background:#fff;border-radius:14px;box-shadow:0 18px 40px -12px rgba(15,23,42,.45),0 0 0 1px #e2e8f0;padding:10px}
 .burger .sheet b{display:block;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#64748b;padding:10px 10px 4px}
 .burger .sheet a{display:block;font-size:14px;color:#0f172a;padding:8px 10px;border-radius:8px}.burger .sheet a:hover{background:#f1f5f9;text-decoration:none}.burger .sheet a.cur{background:#ecfdf5;color:#047857;font-weight:700}
 .burger .sheet a.go{background:#10b981;color:#06281b;font-weight:700;text-align:center;margin:8px 0 2px}
}
main{max-width:1100px;margin:0 auto;padding:28px 16px 56px}
.crumbs{font-size:12.5px;font-weight:500;color:#64748b;margin-bottom:16px}.crumbs a{color:#64748b}
h1{font-family:'Poppins',sans-serif;font-weight:700;font-size:clamp(26px,3.4vw,34px);line-height:1.2;letter-spacing:-.02em;margin-bottom:12px;max-width:860px}
.lead{font-size:17px;line-height:1.65;color:#475569;max-width:720px;margin-bottom:26px}
h2{font-family:'Poppins',sans-serif;font-weight:700;font-size:21px;line-height:1.3;margin:38px 0 12px;letter-spacing:-.01em}
h3{font-size:16.5px;font-weight:700;margin:22px 0 6px;letter-spacing:-.005em}
p{margin-bottom:14px;color:#334155}li{color:#334155;margin:5px 0 5px 18px}article p,article li{max-width:72ch}
.grid{display:grid;grid-template-columns:minmax(0,420px) minmax(0,1fr);gap:22px;align-items:start}
@media(max-width:820px){.grid{grid-template-columns:1fr}}
.calc{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:18px;box-shadow:0 1px 2px rgba(15,23,42,.04)}
.calc .f{margin-top:14px}.calc .f:first-child,.calc .row:first-child .f{margin-top:0}.calc .row+.f,.calc .f+.row,.calc .row+.row{margin-top:14px}
.calc label{display:block;font-size:12.5px;font-weight:600;color:#475569;margin:0 0 5px;line-height:1.3}
.calc input,.calc select{width:100%;font:inherit;font-size:15px;padding:10px 12px;border:1px solid #cbd5e1;border-radius:9px;background:#f8fafc;color:#0f172a}
.calc input:focus{outline:2px solid #34d399;border-color:#10b981;background:#fff}
.calc .row{display:grid;grid-template-columns:1fr 1fr;gap:10px}.calc .row .f{margin-top:0;display:flex;flex-direction:column;justify-content:flex-end}.calc .row .f .hint{margin-top:auto;padding-top:4px}.calc .hint{font-size:11.5px;color:#64748b;margin-top:4px;line-height:1.4}
@media(max-width:420px){.calc .row{grid-template-columns:1fr}.calc .row .f+.f{margin-top:14px}}
.flow{display:grid;grid-template-columns:1fr 1fr auto;gap:8px;margin-top:8px;align-items:center}.flow button{font:inherit;border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:9px 10px;cursor:pointer;color:#64748b}
#add-flow{margin-top:10px;font:inherit;font-size:13px;font-weight:600;border:1px dashed #94a3b8;background:#fff;border-radius:8px;padding:9px 12px;cursor:pointer;width:100%;color:#0f172a}
.result{background:linear-gradient(135deg,#0b1220,#13233b);color:#fff;border-radius:14px;padding:20px}
.result .big{font-family:'Poppins',sans-serif;font-size:clamp(28px,5vw,40px);font-weight:800;line-height:1.1;color:#34d399}
.result .lbl{font-size:11.5px;letter-spacing:1.2px;text-transform:uppercase;color:#94a3b8;margin-bottom:4px}
.result .kv{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:16px 0}.result .kv div{background:rgba(255,255,255,.06);border-radius:10px;padding:10px 12px}
.result .kv b{display:block;font-size:19px;font-weight:700}.result .note{font-size:14px;color:#cbd5e1;line-height:1.55}
.bar{display:flex;height:12px;border-radius:6px;overflow:hidden;margin-top:14px;background:rgba(255,255,255,.08)}.bar-a{background:#38bdf8}.bar-b{background:#34d399}
.bar-l{display:flex;justify-content:space-between;font-size:12px;color:#cbd5e1;margin-top:6px}.dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px}.dot-a{background:#38bdf8}.dot-b{background:#34d399}
.tbl{margin-top:16px;overflow:auto;border:1px solid #e2e8f0;border-radius:12px;background:#fff}
table{width:100%;border-collapse:collapse;font-size:13.5px}th{background:#f1f5f9;text-align:left;padding:9px 12px;font-weight:600;color:#475569}td{padding:8px 12px;border-top:1px solid #f1f5f9;white-space:nowrap}
.cta{margin:34px 0;background:#0b1220;color:#fff;border-radius:16px;padding:26px;display:grid;grid-template-columns:1fr auto;gap:18px;align-items:center}
@media(max-width:640px){.cta{grid-template-columns:1fr}}
.cta h2{margin:0 0 6px;color:#fff;font-size:21px}.cta p{color:#cbd5e1;margin:0}.cta a{display:inline-block;background:#10b981;color:#06281b;font-weight:700;padding:12px 20px;border-radius:10px;white-space:nowrap}.cta a:hover{background:#34d399;text-decoration:none}
.faq details{border:1px solid #e2e8f0;border-radius:10px;background:#fff;padding:12px 16px;margin:8px 0}.faq summary{cursor:pointer;font-weight:600;list-style:none}.faq summary::-webkit-details-marker{display:none}.faq p{margin:8px 0 0}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}.card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px}.card a{font-weight:700;color:#0f172a}.card p{font-size:13px;margin:4px 0 0;color:#64748b}
.feat{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin:14px 0}.feat div{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:16px}.feat b{display:block;margin-bottom:4px}.feat p{font-size:13.5px;margin:0}
.steps{counter-reset:s}.steps li{list-style:none;margin:10px 0;padding-left:40px;position:relative}.steps li::before{counter-increment:s;content:counter(s);position:absolute;left:0;top:0;width:28px;height:28px;border-radius:50%;background:#0b1220;color:#34d399;font-weight:700;display:flex;align-items:center;justify-content:center;font-size:13px}
.disc{font-size:12.5px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:14px;margin-top:30px}
.pv{margin-top:34px}.pv h2{margin-top:0}.pv .sub{color:#475569;font-size:14px;margin:-6px 0 14px}
.pv .wrap{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;background:#0b1220;border-radius:16px;padding:14px}
.pv .pc{background:#111c33;border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:14px;color:#e2e8f0;font-size:13px}
.pv .pc .hd{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.pv .pc .hd b{color:#fff;font-size:13.5px}.pv .tag{font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px}
.pv .ok{background:rgba(52,211,153,.15);color:#6ee7b7}.pv .due{background:rgba(245,158,11,.15);color:#fcd34d}.pv .smp{font-size:10.5px;color:#64748b;border:1px solid rgba(255,255,255,.12);border-radius:999px;padding:1px 7px}
.pv .tiles{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:10px}.pv .tiles div{background:#0b1220;border-radius:8px;padding:7px 10px}.pv .tiles small{display:block;font-size:10px;letter-spacing:.8px;text-transform:uppercase;color:#64748b}.pv .tiles b{color:#fff;font-size:14px}
.pv ul{list-style:none;margin:10px 0 0;padding:0}.pv li{display:flex;justify-content:space-between;gap:8px;margin:5px 0;color:#cbd5e1}.pv li i{display:inline-block;width:20px;height:20px;border-radius:5px;margin-right:8px;vertical-align:middle}.pv li b{color:#fff}
.pv .chip{font-size:10.5px;padding:1px 7px;border-radius:999px;background:rgba(148,163,184,.15);color:#cbd5e1;white-space:nowrap}.pv .eq{background:rgba(167,139,250,.2)}.pv .sf{background:rgba(52,211,153,.2)}
.pv .bar{display:flex;height:6px;border-radius:3px;overflow:hidden;margin-top:8px;background:rgba(255,255,255,.08)}.pv .bar span{display:block}
.pv .note{font-size:11px;color:#64748b;margin:10px 0 0}.pv .step{background:#0b1220;border-radius:8px;padding:9px 10px;margin-top:10px}.pv .step b{color:#fff}.pv .amber{color:#fcd34d;font-weight:600;font-size:14px;margin-top:6px}
.pv .btn{display:inline-block;background:#7c3aed;color:#fff;font-weight:600;font-size:12px;padding:6px 12px;border-radius:8px;margin-top:10px}.pv .jar{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:10px}.pv .jar div{background:#0b1220;border-radius:8px;padding:8px}.pv .jar small{display:block;font-size:10px;text-transform:uppercase;letter-spacing:.8px;color:#64748b}.pv .jar b{display:block;color:#fff;font-size:14px;margin-top:2px}.pv .jar em{display:block;font-style:normal;font-size:10.5px;color:#94a3b8;margin-top:2px}
.pv .mail li{justify-content:flex-start}.pv .dot{width:8px;height:8px;border-radius:50%;flex-shrink:0;margin-top:6px}
footer.bot{background:#080d1a;color:#64748b;font-size:12.5px}footer.bot .in{max-width:1100px;margin:0 auto;padding:26px 16px;display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:18px}
footer.bot b{color:#94a3b8;display:block;margin-bottom:8px;font-size:12px;letter-spacing:1px;text-transform:uppercase}footer.bot a{color:#94a3b8;display:block;margin:4px 0}footer.bot .legal{grid-column:1/-1;border-top:1px solid rgba(255,255,255,.06);padding-top:14px;color:#475569}
"""

GA = """<script src="/ga.js" defer></script>"""

def head(p, url):
    ld = json.dumps(p['ld'], ensure_ascii=False)
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>{html.escape(p['title'])}</title>
<meta name="description" content="{html.escape(p['desc'])}" />
<link rel="canonical" href="{url}" />
<meta name="robots" content="index, follow, max-image-preview:large" />
<meta name="theme-color" content="#0a0f1f" />
<link rel="icon" type="image/png" href="/favicon.png" />
<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Poppins:wght@600;700;800&display=swap" rel="stylesheet" />
<meta property="og:type" content="website" /><meta property="og:site_name" content="Capital Friends" />
<meta property="og:url" content="{url}" /><meta property="og:title" content="{html.escape(p['title'])}" />
<meta property="og:description" content="{html.escape(p['desc'])}" /><meta property="og:image" content="{SITE}/og-image.png" />
<meta name="twitter:card" content="summary_large_image" /><meta name="twitter:title" content="{html.escape(p['title'])}" /><meta name="twitter:description" content="{html.escape(p['desc'])}" /><meta name="twitter:image" content="{SITE}/og-image.png" />
<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Poppins:wght@600;700;800&display=swap" rel="stylesheet" />
<link rel="stylesheet" href="/seo/site.css" />
<script type="application/ld+json">{ld}</script>
{GA}
</head>"""

CSS += r"""
.toc{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px 18px;margin:0 0 8px;display:flex;flex-wrap:wrap;gap:6px 18px;align-items:center}
.toc b{font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#64748b;margin-right:6px}.toc a{font-size:13.5px;font-weight:600;color:#0f172a}.toc a:hover{color:#059669}
.tip{background:#ecfdf5;border-left:4px solid #10b981;border-radius:0 10px 10px 0;padding:12px 16px;margin:14px 0;color:#065f46;font-size:14.5px}
.note-box{background:#fffbeb;border-left:4px solid #f59e0b;border-radius:0 10px 10px 0;padding:12px 16px;margin:14px 0;color:#78350f;font-size:14px}
.defs dt{font-weight:700;margin-top:10px}.defs dd{margin:2px 0 0 0;color:#334155}
.upd{font-size:12.5px;color:#64748b;margin-top:26px}
.gwrap{display:grid;grid-template-columns:250px minmax(0,1fr);gap:36px;align-items:start}.gwrap article{min-width:0;order:2}.gside{order:1}
.gside{position:sticky;top:72px;max-height:calc(100vh - 84px);overflow:auto;display:flex;flex-direction:column;gap:14px;scrollbar-width:thin}
.gside .box{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:14px 12px}.gside b{display:block;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#64748b;padding:0 8px 8px}
.gside .box a{display:flex;align-items:center;gap:9px;font-size:13.5px;color:#0f172a;padding:6px 8px;border-radius:8px;line-height:1.3}.gside .box a:hover{background:#f1f5f9;text-decoration:none}
.gside .box a i{flex:none;width:22px;height:22px;border-radius:50%;background:#f1f5f9;color:#64748b;font-size:11px;font-weight:700;font-style:normal;display:grid;place-items:center}
.gside .box a.cur{background:#ecfdf5;color:#047857;font-weight:700}.gside .box a.cur i{background:#10b981;color:#06281b}
.gside .dark{background:#0b1220;border-color:#0b1220}.gside .dark b{color:#94a3b8}.gside .dark p{color:#cbd5e1;font-size:13px;padding:0 8px;margin-bottom:10px}
.gside .dark a.go{display:block;background:#10b981;color:#06281b;font-weight:700;text-align:center;padding:10px;border-radius:10px}.gside .dark a.go:hover{background:#34d399}
.pn{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:22px}.pn a{display:block;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:12px 16px;font-weight:700;color:#0f172a}
.pn a:hover{border-color:#10b981;text-decoration:none}.pn a small{display:block;font-size:11.5px;font-weight:600;color:#64748b;margin-bottom:2px}.pn a.next{text-align:right}
@media(max-width:1000px){.gwrap{grid-template-columns:1fr}.gside{position:static;order:3;max-height:none}.gside .box{columns:2;column-gap:8px}.gside .box b,.gside .dark{column-span:all}.gside .box a{break-inside:avoid}}
@media(max-width:560px){.gside .box{columns:1}.pn{grid-template-columns:1fr}.pn a.next{text-align:left}}
.art-h{margin-top:34px}.art-h+.art{margin-top:12px}
/* phones: the answer stays in view while you type; money boxes show the amount in words; two boxes a row */
.rsticky{display:none}.calc label .amt{margin-left:6px;font-weight:700;color:#059669;white-space:nowrap}
@media(max-width:820px){
 .rsticky:not(:empty){display:flex;justify-content:space-between;align-items:baseline;gap:10px;position:sticky;top:60px;z-index:5;margin:-18px -18px 14px;padding:10px 16px;background:#0b1220;color:#cbd5e1;border-radius:14px 14px 0 0;font-size:12px;letter-spacing:.6px;text-transform:uppercase}
 .rsticky b{font-family:'Poppins',sans-serif;font-size:20px;letter-spacing:0;text-transform:none;color:#34d399}
 .calc .row{display:contents}.calc .f,.calc .row .f,.calc .row .f+.f{margin-top:12px!important;display:grid;grid-template-columns:minmax(0,1fr) 44%;align-items:center;justify-content:normal;column-gap:12px}
 .calc>.rsticky+.f,.calc>.rsticky+.row>.f:first-child{margin-top:0!important}
 .calc .f label{margin:0}.calc .f input,.calc .f select{padding:9px 10px}.calc .f .hint{grid-column:1/-1;margin-top:3px;padding-top:0}
 .calc .hint{font-size:11px}.lead{font-size:15.5px;margin-bottom:18px}
}
@media(max-width:760px){.rsticky:not(:empty){top:54px}}

h2[id]{scroll-margin-top:72px}
""" + ART_CSS

# The menus come from the app's own landing header (src/pages/landing/LandingHeader.jsx), so the static pages and the app never drift apart.
def _menu_lists():
    src = open(os.path.join(os.path.dirname(__file__), '..', 'src', 'pages', 'landing', 'LandingHeader.jsx')).read()
    def arr(name):
        m = re.search(name + r' = \[(.*?)\]\s*\n', src, re.S)
        return re.findall(r"\['(/[^']+/)', '([^']+)'\]", m.group(1))
    return arr('const TOOLS'), arr('const GUIDES')
MENU_TOOLS, MENU_GUIDES = _menu_lists()

# Same social links and live count as the app's landing header (src/pages/LandingPage.jsx)
YOUTUBE = 'https://www.youtube.com/@capitalfriendsin'
INSTAGRAM = 'https://www.instagram.com/jags.manne/'
MASTER = '1pSvGDFTgcCkW6Fk9P2mZ5FSpROVClz7Vu0sW9JnPz9s'
def _bust(k, r=14):
    folk = {'you': ('#d9a27a', '#2b2131', '#7c3aed', 'short'), 'spouse': ('#f1c7a1', '#2b2131', '#f43f5e', 'long'), 'mother': ('#d9a27a', '#94a3b8', '#f59e0b', 'bun')}
    skin, hair, shirt, look = folk[k]; cid = f'hb-{k}'
    hairp = 'M-13 -6 Q-13 -20 0 -20 Q13 -20 13 -6 Q6 -14 -4 -12 Q-10 -10 -13 -6 Z' if look == 'long' else 'M-12.5 -7 Q-13 -20 0 -19.5 Q13 -20 12.5 -7 Q9 -13 0 -13 Q-8 -13 -12.5 -7 Z'
    return (f'<g><circle r="{r}" fill="color-mix(in srgb, {shirt} 16%, #fff)"/><clipPath id="{cid}"><circle r="{r}"/></clipPath><g clip-path="url(#{cid})" transform="scale({r/28:.3f})">'
            + ('<path d="M-15 -14 Q-17 14 -10 20 H10 Q17 14 15 -14 Z" fill="%s"/>' % hair if look == 'long' else '')
            + f'<path d="M-24 34 Q-24 12 0 12 Q24 12 24 34 Z" fill="{shirt}"/><rect x="-4.5" y="4" width="9" height="10" rx="4" fill="{skin}"/><circle cy="-6" r="12" fill="{skin}"/>'
            + ('<circle cy="-21" r="5.5" fill="%s"/>' % hair if look == 'bun' else '')
            + f'<path d="{hairp}" fill="{hair}"/><circle cx="-4" cy="-5" r="1.3" fill="#0f172a"/><circle cx="4" cy="-5" r="1.3" fill="#0f172a"/><path d="M-3.5 0 Q0 2.6 3.5 0" fill="none" stroke="#0f172a" stroke-width="1.3" stroke-linecap="round"/></g></g>')
BUSTS = '<svg width="64" height="30" viewBox="-16 -16 84 32" aria-hidden="true">' + ''.join(f'<g transform="translate({n * 24} 0)"><circle r="15.5" fill="#25215e"/>{_bust(k)}</g>' for n, k in enumerate(['mother', 'spouse', 'you'])) + '</svg>'
CHEV = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1 3l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'
def header(cur=''):
    here = f'/{cur}/' if cur else ''
    def items(lst, allh, allt):
        return ''.join(f'<a href="{h}"{" class=cur" if h == here else ""}>{t}</a>' for h, t in lst) + f'<a href="{allh}" class="all">{allt} →</a>'
    def drop(href, label, lst, allt):
        on = ' on' if here == href or any(h == here for h, _ in lst) else ''
        return f'<div class="menu"><a href="{href}" class="{on.strip()}" aria-haspopup="true">{label} {CHEV}</a><div class="dd"><div class="col">{items(lst, href, allt)}</div></div></div>'
    sheet = ('<b>Plan</b><a href="/goal-planner/">Goal planner (free)</a><b>Free calculators</b>' + ''.join(f'<a href="{h}"{" class=cur" if h == here else ""}>{t}</a>' for h, t in MENU_TOOLS) + '<a href="/tools/">All calculators →</a>'
             '<b>Guides</b>' + ''.join(f'<a href="{h}"{" class=cur" if h == here else ""}>{t}</a>' for h, t in MENU_GUIDES) + '<a href="/guides/">All guides →</a><a class="go" href="/#signin">Sign in · open the free app</a>')
    return f"""<header class="top"><div class="in">
<a class="brand" href="/" aria-label="Capital Friends home"><img src="/logo-mark.png" alt="" /><span>Capital <em>Friends</em></span></a>
<nav class="nav" aria-label="Site"><a href="/goal-planner/" class="gp{' on' if here == '/goal-planner/' else ''}">Goal planner</a>{drop('/tools/', 'Free calculators', MENU_TOOLS, 'All calculators')}{drop('/guides/', 'Guides', MENU_GUIDES, 'All guides')}</nav>
<div class="hr">
<span class="fam" id="fam" title="Families using Capital Friends">{BUSTS}<span class="famt"><b id="famn"></b><span> families use it</span><i class="live"></i></span></span>
<a class="ic yt" href="{YOUTUBE}" target="_blank" rel="noopener noreferrer" aria-label="YouTube"><svg width="18" height="18" viewBox="0 0 24 24"><path fill="currentColor" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4l6.2 3.6-6.2 3.6z"/></svg></a>
<a class="ic ig" href="{INSTAGRAM}" target="_blank" rel="noopener noreferrer" aria-label="Instagram"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg></a>
<a class="go" href="/#signin">Sign in</a>
<details class="burger"><summary aria-label="Menu"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></summary><div class="sheet">{sheet}</div></details>
</div>
<script>fetch('https://docs.google.com/spreadsheets/d/'+{MASTER!r}+'/gviz/tq?tqx=out:json&sheet=App_Stats&headers=1&tq='+encodeURIComponent('select A, B limit 1')).then(r=>r.text()).then(t=>{{var j=JSON.parse(t.slice(t.indexOf('{{'),t.lastIndexOf('}}')+1));if(String((j.table.cols[0]||{{}}).label||'').toLowerCase()!=='families')return;var n=Number(((j.table.rows[0]||{{}}).c||[])[0].v);if(n>0){{document.getElementById('famn').textContent=n.toLocaleString('en-IN');document.getElementById('fam').classList.add('on')}}}}).catch(function(){{}})</script>
</div></header>"""

def footer(tools, feats):
    t = ''.join(f'<a href="/{s}/">{PAGES[s]["nav"]}</a>' for s in tools)
    f = ''.join(f'<a href="/{s}/">{PAGES[s]["nav"]}</a>' for s in feats)
    return f"""<footer class="bot"><div class="in">
<div><b>Free calculators</b>{t}</div>
<div><b>Guides</b>{f}</div>
<div><b>Capital Friends</b><a href="/goal-planner/">Goal planner (free)</a><a href="/">Open the app</a><a href="/donate" rel="nofollow">Support the project</a></div>
<div><b>Trust</b><a href="/privacy/">Privacy policy</a><a href="/terms/">Terms</a><a href="https://github.com/jagadeeshkmanne/capital-friends" rel="noopener">Open source on GitHub</a><a href="https://www.youtube.com/@capitalfriendsin" rel="noopener">YouTube channel</a></div>
<div class="legal">Capital Friends is a free, open-source family portfolio tracker. Your data stays in your own Google Drive. Calculators and content are for information only and are not investment advice. Mutual fund investments are subject to market risks; read all scheme related documents carefully. © {datetime.date.today().year} Jagadeesh Manne.</div>
</div></footer>"""

def faq_html(faq):
    return '<section class="faq"><h2>Frequently asked questions</h2>' + ''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q, a in faq) + '</section>'

def faq_ld(faq):
    return {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": re.sub('<[^>]+>', '', a)}} for q, a in faq]}

def crumbs_ld(name, url):
    return {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Capital Friends", "item": SITE + "/"},
        {"@type": "ListItem", "position": 2, "name": name, "item": url}]}

EXTRA = {'goal-planner': ('Goal planner', 'Plan retirement, education or any goal with the app\'s own planner, no sign-in.')}
def related(slugs, title='More free tools'):
    def c(s):
        n, b = (PAGES[s]['nav'], PAGES[s]['blurb']) if s in PAGES else EXTRA[s]
        return f'<div class="card"><a href="/{s}/">{n}</a><p>{b}</p></div>'
    return f'<h2>{title}</h2><div class="cards">' + ''.join(c(s) for s in slugs) + '</div>'

CTA = {
 'default': ("Track the real thing, not just the estimate", "Capital Friends is a free, open-source portfolio tracker for Indian families. Import your CAMS statement, see XIRR and CAGR for every fund, plan goals and retirement, and let your family get one summary email. Your data stays in your own Google Drive.", "Open the free app"),
 'retire': ("Plan retirement with your real portfolio", "Capital Friends turns this calculation into a plan: it counts your existing funds, EPF and FDs, shows the SIP still needed, and runs the three-bucket withdrawal strategy on your own money. Free, data in your Google Drive.", "Plan my retirement, free"),
 'goal': ("Put real money against this goal", "In Capital Friends every goal gets a road: which of your funds are counted for it, how much is still short, and when to move money from equity to safe as the date comes near. Free, no bank login.", "Plan my goals, free"),
 'xirr': ("Get XIRR for every fund, automatically", "Stop typing cashflows. Import your CAMS statement into Capital Friends and get XIRR, CAGR, real money-in and profit for every fund, every portfolio and the whole family. Free and open source.", "Import my CAS statement"),
}

PV = {
 'funds': """<div class="pc"><div class="hd"><b>Mutual funds · the whole family</b><span class="smp">Sample numbers</span></div>
<div class="tiles"><div><small>Your money in</small><b>₹1.58 Cr</b></div><div><small>Current value</small><b>₹2.04 Cr</b></div><div><small>XIRR</small><b>11.5%</b></div><div><small>CAGR</small><b>16.4%</b></div></div>
<ul><li><span><i style="background:rgba(167,139,250,.25)"></i>Flexi cap fund <span class="chip">7% below high</span></span><b>₹28.4 L</b></li><li><span><i style="background:rgba(167,139,250,.25)"></i>Multi asset fund</span><b>₹13.3 L</b></li><li><span><i style="background:rgba(56,189,248,.25)"></i>Global index fund <span class="chip">SIP only</span></span><b>₹11.4 L</b></li><li><span><i style="background:rgba(52,211,153,.25)"></i>Bank FD · safe</span><b>₹12 L</b></li></ul>
<p class="note">Every fund, SIP, switch and sale from one CAMS statement. Money-in is real cash, not switched profit. Each fund is compared with its own high every day.</p></div>""",
 'buckets': """<div class="pc"><div class="hd"><b>Retirement · 3 buckets</b><span class="tag ok">On track</span></div>
<div class="jar"><div><small>Income</small><b>₹0</b><em>2 yrs of expenses · fills from 2031</em></div><div><small>Stability</small><b>₹30 L</b><em>next 5 yrs · EPF, hybrid, debt</em></div><div><small>Growth</small><b>₹68.5 L</b><em>the rest · equity</em></div></div>
<div class="step"><small style="font-size:10px;letter-spacing:.8px;text-transform:uppercase;color:#64748b">2034 · a quarterly step</small><div class="amber">Move ₹2.1 L from Growth to Income</div><div style="color:#94a3b8;font-size:11.5px;margin-top:3px">Only while the market is near its high. In a bad year Stability pays instead, so nothing is sold at a low.</div><span class="btn">Record the move</span></div>
<p class="note">Your actual funds, EPF and FDs fill the jars. Every year of the plan becomes a step like this.</p></div>""",
 'goal': """<div class="pc"><div class="hd"><b>Child education · 2033</b><span class="tag ok">On track</span></div>
<div class="tiles"><div><small>Have today</small><b>₹22.2 L</b></div><div><small>Should have</small><b>₹22.1 L</b></div></div>
<div class="bar"><span style="width:42%;background:#a78bfa"></span><span style="width:58%;background:#34d399"></span></div><div style="display:flex;justify-content:space-between;font-size:10.5px;color:#64748b;margin-top:3px"><span>42% growth</span><span>58% safe</span></div>
<ul><li><span><i style="background:rgba(52,211,153,.25)"></i>Bank FD <span class="chip sf">65% of it</span></span><b>₹7.8 L</b></li><li><span><i style="background:rgba(167,139,250,.25)"></i>Multi asset fund <span class="chip eq">31% of it</span></span><b>₹6 L</b></li><li><span><i style="background:rgba(167,139,250,.25)"></i>Multi factor fund</span><b>₹5.9 L</b></li></ul>
<div class="step"><div class="amber">2029 · move ₹4.2 L to safe funds</div><div style="color:#94a3b8;font-size:11.5px;margin-top:3px">The glide path: equity 65% → 50% as the date comes near, only in good markets.</div></div>
<p class="note">You tick which investments are for goals; the app shares them: near goals get the safe money, far goals the equity.</p></div>""",
 'networth': """<div class="pc"><div class="hd"><b>Family net worth</b><span class="smp">Sample numbers</span></div>
<div class="tiles"><div><small>Net worth</small><b>₹3.51 Cr</b></div><div><small>Total assets</small><b>₹4.41 Cr</b></div><div><small>Loans</small><b>₹90 L</b></div><div><small>Money in</small><b>₹2.35 Cr</b></div></div>
<div class="bar"><span style="width:46%;background:#a78bfa"></span><span style="width:36%;background:#38bdf8"></span><span style="width:8%;background:#fbbf24"></span><span style="width:10%;background:#34d399"></span></div>
<ul><li><span><i style="background:rgba(167,139,250,.25)"></i>Mutual funds · 4 members</span><b>₹2.04 Cr</b></li><li><span><i style="background:rgba(56,189,248,.25)"></i>House · loan linked</span><b>₹1.6 Cr</b></li><li><span><i style="background:rgba(251,191,36,.25)"></i>Gold · 250 g, today's rate</span><b>₹35 L</b></li><li><span><i style="background:rgba(52,211,153,.25)"></i>EPF, FD</span><b>₹42 L</b></li></ul>
<p class="note">Every member, every account, revalued daily. Gold by weight, the house with its loan, insurance with nominees.</p></div>""",
 'mail': """<div class="pc mail"><div class="hd"><b>Family Financial Blueprint</b><span class="smp">Daily email</span></div>
<ul><li><span class="dot" style="background:#fbbf24"></span><span><b>Retirement</b> is 4% off its path · 1 step due</span></li><li><span class="dot" style="background:#38bdf8"></span><span><b>Flexi cap fund</b> is 7% below its high · information, not advice</span></li><li><span class="dot" style="background:#34d399"></span><span><b>SIP</b> ₹40,000 due on the 5th · term policy renews in 12 days</span></li><li><span class="dot" style="background:#a78bfa"></span><span><b>Net worth</b>, every account, every fund, nominees, loans: where everything is</span></li></ul>
<p class="note">Sent every morning from your own Gmail to the family members you choose. If something happens to you, they know where everything is.</p></div>""",
}
def preview(kinds, title, sub):
    return f'<section class="pv"><h2>{title}</h2><p class="sub">{sub}</p><div class="wrap">' + ''.join(PV[k] for k in kinds) + '</div></section>'

# Sane ranges per field (also enforced in calc.js, since a typed value ignores min/max): ages 1-100, rates 0-50 %, years 1-80, money 0-1000 Cr
LIMITS = {'f-age': (1, 100), 'f-retire': (1, 100), 'f-life': (1, 110), 'f-years': (1, 60), 'f-months': (1, 60),
          'f-rate': (0, 30), 'f-prerate': (0, 30), 'f-inflation': (0, 20), 'f-stepup': (0, 30), 'f-swr': (0.5, 20)}
MONEY_MAX = 10_000_000_000  # 1,000 Cr
def field(id, label, val, step=None, hint=None, typ='number', attrs=''):
    st = f' step="{step}"' if step else ''
    h = f'<div class="hint">{hint}</div>' if hint else ''
    lim = LIMITS.get(id, (0, MONEY_MAX) if '(₹)' in label else None)
    mm = f' min="{lim[0]}" max="{lim[1]}"' if lim and typ == 'number' else ''
    return f'<div class="f"><label for="{id}">{label}</label><input id="{id}" type="{typ}" value="{val}" inputmode="decimal"{st}{mm} {attrs}/>{h}</div>'

def calc_html(p):
    c = p['calc']
    form = ''.join(c['fields'])
    res = f"""<div class="result"><div class="lbl">{c['out'][0]}</div><div class="big" id="r-value">—</div>
<div class="kv"><div><div class="lbl">{c['out'][1]}</div><b id="r-invested">—</b></div><div><div class="lbl">{c['out'][2]}</div><b id="r-gain">—</b></div></div>
<div id="r-bar"></div><p class="note" id="r-note" style="margin-top:14px"></p></div>"""
    tbl = '<div class="tbl" id="r-table"></div>' if c.get('table', True) else ''
    return f'<div class="grid"><form class="calc" data-calc="{c["id"]}" onsubmit="return false"><div class="rsticky" id="r-sticky" aria-hidden="true"></div>{form}</form><div>{res}{tbl}</div></div>'

def page(slug, p, tools, feats):
    url = f'{SITE}/{slug}/'
    ld = [crumbs_ld(p['h1'], url)]
    if p.get('calc'):
        ld.append({"@context": "https://schema.org", "@type": "SoftwareApplication", "name": p['h1'], "applicationCategory": "FinanceApplication", "operatingSystem": "Web", "url": url, "offers": {"@type": "Offer", "price": "0", "priceCurrency": "INR"}, "description": p['desc'], "publisher": {"@type": "Organization", "name": "Capital Friends", "url": SITE}})
    elif p.get('guide'):
        ld.append({"@context": "https://schema.org", "@type": "Article", "headline": p['h1'], "description": p['desc'], "url": url, "datePublished": "2026-10-15", "dateModified": TODAY,
                   "author": {"@type": "Person", "name": "Jagadeesh Manne"}, "publisher": {"@type": "Organization", "name": "Capital Friends", "url": SITE, "logo": {"@type": "ImageObject", "url": SITE + "/logo-new.png"}},
                   "image": SITE + "/og-image.png", "mainEntityOfPage": url, "isPartOf": {"@type": "WebSite", "name": "Capital Friends", "url": SITE}})
    else:
        ld.append({"@context": "https://schema.org", "@type": "WebPage", "name": p['h1'], "url": url, "description": p['desc'], "isPartOf": {"@type": "WebSite", "name": "Capital Friends", "url": SITE}})
    ld.append(faq_ld(p['faq']))
    p = dict(p, ld=ld)
    t, d, b = CTA[p.get('cta', 'default')]
    pvk = p.get('preview')
    body = p['body'] + (preview(*pvk) if pvk else '')
    side = ''
    if p.get('guide'):
        heads = re.findall(r'<h2 id="([^"]+)">(.*?)</h2>', body)
        toc = '<nav class="toc" aria-label="In this guide"><b>In this guide</b>' + ''.join(f'<a href="#{i}">{re.sub("<[^>]+>", "", t)}</a>' for i, t in heads) + '</nav>'
        k = feats.index(slug) if slug in feats else -1
        prev_ = feats[k - 1] if k > 0 else None; next_ = feats[k + 1] if 0 <= k < len(feats) - 1 else None
        pn = '<nav class="pn" aria-label="Guides">' + (f'<a class="prev" href="/{prev_}/"><small>← Previous guide</small>{PAGES[prev_]["nav"]}</a>' if prev_ else '<span></span>') + \
             (f'<a class="next" href="/{next_}/"><small>Next guide →</small>{PAGES[next_]["nav"]}</a>' if next_ else '<span></span>') + '</nav>'
        body = _art(slug) + toc + body
        body += f'<p class="upd">Last updated {datetime.date.today().strftime("%d %b %Y")} · by Jagadeesh Manne, who built Capital Friends for his own family.</p>' + pn
        side = '<aside class="gside"><div class="box"><b>All guides</b>' + ''.join(f'<a href="/{g}/"{" class=cur" if g == slug else ""}><i>{n + 1}</i>{PAGES[g]["nav"]}</a>' for n, g in enumerate(feats)) + '</div>' + \
               '<div class="box dark"><b>Free app</b><p>Everything in these guides is in Capital Friends. Your data stays in your Google Drive.</p><a class="go" href="/">Open the free app →</a></div></aside>'
    html = head(p, url) + '<body>' + header(slug) + '<main>' + \
        f'<div class="crumbs"><a href="/">Capital Friends</a> › {"<a href=/tools/>Calculators</a> › " if p.get("calc") else ("<a href=/guides/>Guides</a> › " if slug in FEATS else "")}{p["h1"]}</div>' + \
        f'<h1>{p["h1"]}</h1><p class="lead">{p["lead"]}</p>' + ('<div class="gwrap"><article>' if side else '') + \
        (calc_html(p) + '<h2 class="art-h">How it works, in one picture</h2>' + _art(slug) if p.get('calc') else ('' if p.get('guide') else _art(slug))) + body + \
        f'<div class="cta"><div><h2>{t}</h2><p>{d}</p></div><a href="{APP_CTA}">{b} →</a></div>' + \
        faq_html(p['faq']) + related(p['related'], 'Read next' if p.get('guide') else 'More free tools') + \
        '<p class="disc">Calculators use the inputs you enter and standard formulas; results are estimates, not guarantees. Returns from mutual funds, stocks and other investments are not fixed and can be lower than assumed. Capital Friends is a tracking tool and is not a SEBI-registered investment adviser; nothing here is a recommendation to buy or sell any security.</p>' + \
        ('</article>' + side + '</div>' if side else '') + '</main>' + footer(tools, feats) + ('<script src="/seo/calc.js" defer></script>' if p.get('calc') else '') + '</body></html>'
    return html

# ─────────────────────────── pages ───────────────────────────
PAGES = {}
def add(slug, **kw): PAGES[slug] = kw

# ---- calculators ----
add('sip-calculator', nav='SIP calculator', blurb='Monthly SIP → value after N years, with optional yearly step-up.',
 title='SIP Calculator – SIP, Step-up SIP and SIP + Lumpsum Returns (Free)',
 desc='Free SIP calculator for Indian mutual funds: monthly SIP value after 5–30 years, with optional yearly step-up and a starting lumpsum (SIP + lumpsum), and a year-by-year table. No sign-up.',
 h1='SIP Calculator', lead='Find out what your monthly SIP can grow to. Enter the amount, the expected return and the number of years. Add a yearly step-up to see how raising your SIP with your salary changes the result, or a starting lumpsum to combine both.',
 calc=dict(id='sip', out=['Estimated value', 'Total invested', 'Estimated returns'], fields=[
   field('f-amount', 'Monthly SIP (₹)', 10000, 500), field('f-rate', 'Expected return (% per year)', 12, 0.5, 'Equity funds have given 10–14% over long periods; use 7–8% for debt funds.'),
   field('f-years', 'Investment period (years)', 15, 1), '<div class="row">' + field('f-stepup', 'Yearly step-up (%)', 0, 1, 'Optional: raise the SIP every year, e.g. 10% with your salary.') + field('f-lump', 'Starting lumpsum (₹)', 0, 10000, 'Optional: money you invest today along with the SIP.') + '</div>']),
 body="""<h2>How the SIP calculator works</h2>
<p>A SIP (Systematic Investment Plan) invests a fixed amount every month. Each instalment then compounds for the months left in your period, so early instalments grow the most. The calculator uses the standard SIP formula with monthly compounding:</p>
<p><strong>Value = P × [((1 + r)<sup>n</sup> − 1) ÷ r] × (1 + r)</strong>, where P is the monthly SIP, r is the monthly rate that compounds to your yearly return (12% a year is 0.949% a month) and n is the number of months. Many calculators use 12 ÷ 12 = 1% a month, which is really 12.68% a year, so they show a little more: about ₹50.5 lakh instead of ₹47.6 lakh for ₹10,000 a month over 15 years. With a step-up, the SIP amount is raised once a year and the same formula runs month by month.</p>
<h2>What the numbers mean</h2>
<ul><li><strong>Total invested</strong> is only the money that left your bank account. It never includes profit that moved between funds.</li>
<li><strong>Estimated returns</strong> is the growth on top of that, before tax and exit load.</li>
<li>The year-by-year table shows when compounding starts doing the heavy lifting: in a 20-year SIP, more than half of the final value usually comes from returns, not instalments.</li></ul>
<h2>Why a step-up SIP matters</h2>
<p>Most people start a SIP they can afford today and never raise it. A 10% yearly step-up on a ₹10,000 SIP at 12% for 20 years roughly doubles the final value: about ₹92 lakh becomes about ₹1.86 crore. Try it above: switch the step-up between 0 and 10 and watch the difference.</p>
<h2>SIP calculator vs your real portfolio</h2>
<p>A calculator assumes one steady return. Real funds rise and fall, SIPs get paused, and money is switched between funds. That is why the invested amount in most apps drifts away from what you actually put in. Capital Friends reads your CAMS statement and shows your real SIPs, real money-in and the XIRR you are actually earning, for every family member.</p>""",
 preview=(['funds','mail'], 'What this looks like with your real funds', 'A calculator assumes one steady return. In Capital Friends the same numbers come from your actual SIPs, with the real money-in, XIRR and CAGR for every fund and every family member.'),
 faq=[('Is a SIP calculator accurate?', 'It is accurate for the assumptions you enter. Real mutual fund returns vary year to year, so treat the result as a planning estimate, and review it against your actual XIRR once a year.'),
      ('What return should I assume for a SIP?', 'For diversified equity funds, 10–12% a year is a common long-term planning assumption. For hybrid funds 9–10%, and for debt funds 6–8%. Lower assumptions keep you safe.'),
      ('Is SIP better than lump sum?', 'A SIP spreads purchases over time, so you buy more units when prices are low. A lump sum works better when markets rise steadily. Most salaried investors use a SIP because income arrives monthly. Compare both with the <a href="/lumpsum-calculator/">lumpsum calculator</a>.'),
      ('How is SIP return calculated for an existing portfolio?', 'For money already invested, use XIRR, which accounts for the date of every instalment. The <a href="/xirr-calculator/">XIRR calculator</a> does this, and Capital Friends does it automatically from your CAMS statement.'),
      ('Does the calculator include tax?', 'No. Equity fund gains above ₹1.25 lakh a year are taxed at 12.5% (long term), so your take-home value will be a little lower.'),
      ('Why is this a little lower than some other SIP calculators?', 'Because 12% a year here means exactly 12% a year: each instalment grows at 0.949% a month, which compounds to 12% in a year, the same rule the Capital Friends app and the lumpsum calculator use. Calculators that use 12 ÷ 12 = 1% a month are really assuming 12.68% a year.')],
 related=['lumpsum-calculator', 'xirr-calculator', 'retirement-corpus-calculator', 'cagr-calculator'])

add('lumpsum-calculator', nav='Lumpsum calculator', blurb='One-time investment → future value at a given return.',
 title='Lumpsum Calculator – Mutual Fund One-time Investment Returns (Free)',
 desc='Free lumpsum investment calculator for mutual funds. Enter an amount, expected return and years to see the future value, the multiple and a year-by-year table.',
 h1='Lumpsum Investment Calculator', lead='See what a one-time investment grows to with compounding. Useful for a bonus, a maturing FD, or money sitting in savings that you want to invest for a goal.',
 calc=dict(id='lumpsum', out=['Estimated value', 'Invested', 'Estimated returns'], fields=[
   field('f-amount', 'Investment amount (₹)', 500000, 10000), field('f-rate', 'Expected return (% per year)', 12, 0.5), field('f-years', 'Investment period (years)', 10, 1)]),
 body="""<h2>The lumpsum formula</h2>
<p><strong>Value = P × (1 + r)<sup>n</sup></strong>, where P is the amount invested, r the yearly return and n the number of years. Doubling time is roughly 72 ÷ return: at 12% money doubles every 6 years, so ₹5 lakh becomes about ₹10 lakh in 6 years and ₹20 lakh in 12.</p>
<h2>Lumpsum or SIP?</h2>
<p>A lump sum puts all the money to work on day one, which wins when the market goes up steadily. A SIP spreads the risk of a bad entry point. A common middle path is a lumpsum into a liquid or arbitrage fund with an STP (systematic transfer) into equity over 6–12 months. Compare the two with the <a href="/sip-calculator/">SIP calculator</a>.</p>
<h2>Is it a good time to invest a lump sum?</h2>
<p>Headlines talk about Nifty. Your funds are not Nifty. A large-cap fund may be 15% below its high while your small-cap fund is only 3% below. Capital Friends shows each of your funds against its own all-time high, so you look at your own money, not the news, before adding a lump sum. That is information, not advice.</p>""",
 preview=(['funds','mail'], 'Before you add a lump sum, see your own funds', 'Which of your funds is below its own high, which no longer accepts fresh money, and what the family holds in total.'),
 faq=[('Which is better, lumpsum or SIP?', 'Historically a lump sum in a rising market beats a SIP, but a SIP protects you from a bad entry. If the amount is large relative to your portfolio, spreading it over 6–12 months is a reasonable compromise.'),
      ('What return should I use?', 'Use 10–12% for equity funds, 7–8% for debt, 9–10% for hybrid, and a lower number if you want a conservative plan.'),
      ('Does the calculator include exit load or tax?', 'No. Equity funds held over a year attract 12.5% long-term capital gains tax on gains above ₹1.25 lakh a year; exit loads usually apply only in the first year.'),
      ('Can some funds refuse a lumpsum?', 'Yes. Several international funds and some funds with very large AUM stop fresh lumpsum investments from time to time. Capital Friends lets you mark such funds so rebalancing suggestions skip them.')],
 related=['sip-calculator', 'cagr-calculator', 'swp-calculator', 'xirr-calculator', 'fire-calculator'])

add('swp-calculator', nav='SWP calculator', blurb='How long a corpus lasts with monthly withdrawals.',
 title='SWP Calculator – Systematic Withdrawal Plan, Monthly Income from a Corpus',
 desc='Free SWP calculator: enter your corpus, monthly withdrawal, expected return and inflation to see how long the money lasts and what is left. For retirees and FIRE planners in India.',
 h1='SWP Calculator (Systematic Withdrawal Plan)', lead='A Systematic Withdrawal Plan pays you a fixed amount every month from a mutual fund while the rest stays invested. This calculator shows whether your corpus survives the period, and what remains.',
 calc=dict(id='swp', out=['Corpus left at the end', 'Total withdrawn', 'Money lasts for'], fields=[
   field('f-corpus', 'Starting corpus (₹)', 15000000, 100000), field('f-withdraw', 'Monthly withdrawal (₹)', 50000, 1000),
   field('f-rate', 'Expected return on the corpus (% per year)', 8, 0.5, 'Use 6–8% for debt/hybrid, 10% if a part stays in equity.'), field('f-inflation', 'Raise the withdrawal every year by (%)', 6, 0.5, 'Set 0 for a fixed withdrawal.'),
   field('f-years', 'Withdrawal period (years)', 30, 1)]),
 body="""<h2>How the SWP calculator works</h2>
<p>Every month the corpus earns one month of return and then pays out the withdrawal. If you set an inflation rate, the withdrawal is raised once a year so your income keeps its purchasing power. The table shows the withdrawal in force each year, the total paid out and the corpus left. If the corpus reaches zero before the end, the result tells you how many years it lasted.</p>
<h2>The rule of thumb</h2>
<p>If the yearly withdrawal is under 4% of the corpus and the corpus earns more than inflation, the money typically lasts 30+ years. ₹1 crore paying ₹33,000 a month is 4%. At ₹50,000 a month (6%) with 6% inflation and an 8% return, the corpus is gone in about 21 years. Try both above.</p>
<h2>SWP vs dividend option vs FD interest</h2>
<ul><li>An SWP lets you decide the amount; a dividend (IDCW) payout is decided by the fund and is fully taxable.</li>
<li>Only the gain inside each withdrawal is taxed, which usually makes an SWP more tax-efficient than FD interest.</li>
<li>Withdrawing from equity in a crash locks in losses. A bucket approach, where 2–3 years of expenses sit in safe funds, avoids that. See the <a href="/retirement-bucket-strategy/">three-bucket retirement strategy</a>.</li></ul>""", cta='retire',
 preview=(['buckets','mail'], 'Withdrawals that never sell equity in a crash', 'The app runs the three-bucket plan on your real retirement money and tells you each quarter what to move.'),
 faq=[('What is a safe SWP rate?', 'Around 3.5–4% of the corpus a year, rising with inflation, has historically lasted 30 years in most cases. Higher rates work only if returns stay high, which you cannot count on.'),
      ('Is SWP taxable?', 'Each withdrawal is part capital and part gain; only the gain portion is taxed, at the capital-gains rate for that fund type. That is why SWPs are usually better than taking dividends or FD interest in a high tax bracket.'),
      ('Which fund is good for SWP?', 'A low-volatility fund such as a conservative hybrid, balanced advantage or short-duration debt fund for the income part, with equity kept separate for growth. Capital Friends models this as three buckets.'),
      ('What happens to an SWP in a market fall?', 'More units are sold to pay the same amount, which hurts long-term value. Keeping two years of withdrawals in a safe bucket and pausing equity withdrawals during a fall solves this.')],
 related=['retirement-corpus-calculator', 'fire-calculator', 'lumpsum-calculator', 'cagr-calculator', 'emergency-fund-calculator', 'sip-calculator'])

add('cagr-calculator', nav='CAGR calculator', blurb='Annualised growth from a start value, end value and years.',
 title='CAGR Calculator – Annualised Return of an Investment (Free)',
 desc='Free CAGR calculator: enter the start value, end value and years to get the compound annual growth rate, absolute return and a year-wise projection. Works for mutual funds, stocks, FDs and property.',
 h1='CAGR Calculator', lead='CAGR (Compound Annual Growth Rate) turns a total return over several years into one yearly rate, so you can compare a fund, a stock, an FD and a flat you bought in different years.',
 calc=dict(id='cagr', out=['CAGR (per year)', 'Total gain', 'Absolute return'], fields=[
   field('f-start', 'Starting value (₹)', 100000, 1000), field('f-end', 'Ending value (₹)', 250000, 1000), field('f-years', 'Number of years', 7, 0.5, 'Months count too: 2.5 is 2 years 6 months.')]),
 body="""<h2>The CAGR formula</h2>
<p><strong>CAGR = (End value ÷ Start value)<sup>1 ÷ years</sup> − 1</strong>. ₹1 lakh becoming ₹2.5 lakh in 7 years is an absolute return of 150% but a CAGR of about 14% a year. CAGR is the rate at which a single lump sum would have had to grow every year to reach the same result.</p>
<h2>CAGR vs XIRR: which one do I need?</h2>
<p>CAGR assumes one investment at the start and one value at the end. It is the right number for a one-time investment, an FD, gold or a house. If you invested in instalments (SIPs, top-ups, redemptions), the money went in on different dates and CAGR becomes misleading; use <a href="/xirr-calculator/">XIRR</a> instead. Capital Friends shows both, side by side, for every fund and portfolio, so you can see the difference on your own money.</p>
<h2>Typical CAGRs in India (for context, not a forecast)</h2>
<ul><li>Nifty 50 total return, long run: roughly 11–13% a year.</li><li>Bank FDs: 6–7.5%. PPF: 7.1%. EPF: 8.25%.</li><li>Gold over 20 years: about 11%. Inflation: 5–6%.</li></ul>""",
 preview=(['funds','mail'], 'CAGR and XIRR side by side, for your own funds', 'The difference between a fund\'s return and your return, for every fund, every portfolio and the family.'),
 faq=[('What is a good CAGR for mutual funds?', 'For equity funds, 12% or more over 10+ years is good; 15%+ is excellent. Compare a fund with its benchmark index over the same period, not with a fixed number.'),
      ('Why is my CAGR different from the fund\'s CAGR?', 'The fund\'s CAGR is for a lump sum held for the whole period. Your money went in on different dates, so your personal return is an XIRR, which can be higher or lower.'),
      ('How do I calculate CAGR for a house or gold?', 'Use the purchase price as the start value, today\'s market value as the end value, and the years since purchase. Remember to subtract stamp duty, brokerage and maintenance for a true figure.'),
      ('Can CAGR be negative?', 'Yes. If the end value is below the start value, CAGR is negative, meaning the investment lost value every year on average.')],
 related=['xirr-calculator', 'lumpsum-calculator', 'sip-calculator', 'swp-calculator', 'fire-calculator', 'net-worth-calculator'])

xirr_fields = ['<label>Purchases (date and amount)</label><div id="flows">' + ''.join(
  f'<div class="flow"><input class="fd" type="date" value="{d}" /><input class="fa" type="number" inputmode="decimal" placeholder="Amount ₹" value="{a}" /><button type="button" class="rm-flow" aria-label="Remove">×</button></div>'
  for d, a in [('2022-01-05', 50000), ('2023-01-05', 50000), ('2024-01-05', 50000), ('2025-01-05', 50000)]) + '</div><button type="button" id="add-flow">+ Add another purchase or SIP</button>',
  field('f-vdate', 'Valuation date', TODAY, typ='date'), field('f-value', 'Current value of all these purchases (₹)', 280000, 1000)]
add('xirr-calculator', nav='XIRR calculator', blurb='Your real annual return from dated purchases and today\'s value.',
 title='XIRR Calculator – Mutual Fund & SIP Returns with Dates (Free)',
 desc='Free XIRR calculator for mutual funds, SIPs and stocks. Enter each purchase with its date and today\'s value to get your real annualised return. No login, no spreadsheet needed.',
 h1='XIRR Calculator', lead='XIRR is the one honest return number for money invested on different dates: SIPs, top-ups, bonuses. Enter your purchases and today\'s value; the calculator finds the annual rate that makes them match.',
 calc=dict(id='xirr', out=['XIRR (per year)', 'Total invested', 'Gain'], fields=xirr_fields, table=False), cta='xirr',
 body="""<h2>What XIRR is</h2>
<p>XIRR (extended internal rate of return) finds the single yearly rate at which every purchase, compounded from its own date, adds up to today's value. It is what Excel's <code>=XIRR()</code> computes. ₹50,000 invested every January from 2022 to 2025, worth ₹2.8 lakh in December 2026, is an XIRR of about 10% a year, even though the absolute gain looks like 40%.</p>
<h2>XIRR vs CAGR vs absolute return</h2>
<ul><li><strong>Absolute return</strong> ignores time. 40% over 4 years and 40% over 10 years look the same.</li>
<li><strong><a href="/cagr-calculator/">CAGR</a></strong> fixes time but assumes one lump sum at the start.</li>
<li><strong>XIRR</strong> fixes both: every rupee is credited only for the time it was actually invested. Use it for anything with SIPs, top-ups or partial redemptions.</li></ul>
<h2>How to get XIRR for your whole mutual fund portfolio</h2>
<ol class="steps"><li>Download your detailed CAMS + KFintech consolidated statement (CAS) PDF. It lists every transaction since you started.</li>
<li>Import it into Capital Friends. The app reads every purchase, SIP, switch and redemption with its date.</li>
<li>You get XIRR and CAGR for every fund, every portfolio and the family as a whole, and the money-in figure is the real cash that left your bank, not the cost of switched units.</li></ol>""",
 preview=(['funds','mail'], 'XIRR for every fund, without typing a single cashflow', 'One CAMS statement gives every purchase, SIP, switch and redemption with its date.'),
 faq=[('Why is my XIRR lower than the fund\'s 5-year return?', 'The fund\'s return is for a lump sum invested 5 years ago. Your SIP instalments were invested later, many of them at higher NAVs, so your XIRR is usually lower in a rising market and higher in a falling one.'),
      ('Does a switch count as a new investment in XIRR?', 'For your overall return, no: money switched between your own funds is not new cash. Many apps count it anyway and inflate the invested amount. Capital Friends tracks the real money-in separately.'),
      ('How much data do I need?', 'At least one purchase with a date, and the current value with its date. More purchases make it more accurate. Redemptions can be entered as negative amounts if you edit the code; the app handles them automatically.'),
      ('Is XIRR the same as IRR?', 'IRR assumes equal gaps between cashflows; XIRR uses actual dates. For SIPs with occasional top-ups or missed months, XIRR is the correct one.')],
 related=['cagr-calculator', 'sip-calculator', 'lumpsum-calculator', 'mutual-fund-portfolio-tracker', 'cams-cas-import', 'net-worth-calculator'])

add('retirement-corpus-calculator', nav='Retirement corpus calculator', blurb='Corpus you need at retirement and the SIP to reach it.',
 title='Retirement Corpus Calculator India – How Much to Retire & SIP Needed',
 desc='Free retirement calculator for India: enter today\'s expenses, your age, retirement age and inflation to get the corpus you need, what your current savings cover, and the monthly SIP to close the gap.',
 h1='Retirement Corpus Calculator', lead='How much money do you need to retire, and what should you invest every month to get there? This calculator inflates today\'s expenses to your retirement year, sizes a corpus that lasts till your planned age, and works out the SIP for the gap.',
 calc=dict(id='retirement', out=['Corpus needed at retirement', 'Monthly expenses at retirement', 'SIP needed per month'], fields=[
   '<div class="row">' + field('f-age', 'Your age today', 35, 1) + field('f-retire', 'Retirement age', 55, 1) + '</div>',
   field('f-life', 'Plan the money to last till age', 85, 1), field('f-expense', 'Monthly expenses today (₹)', 60000, 1000, 'Only what you will still spend after retiring: no EMIs that end, no school fees.'),
   '<div class="row">' + field('f-inflation', 'Inflation (%)', 6, 0.5) + field('f-rate', 'Return after retiring (%)', 8, 0.5) + '</div>',
   '<div class="row">' + field('f-prerate', 'Return till retirement (%)', 12, 0.5) + field('f-have', 'Already saved for retirement (₹)', 2000000, 50000) + '</div>']), cta='retire',
 body="""<h2>How the corpus is calculated</h2>
<ol class="steps"><li>Today's monthly expenses are inflated to the retirement year: ₹60,000 at 6% for 20 years becomes about ₹1.9 lakh a month.</li>
<li>The corpus is the bigger of two numbers: the app's safe-withdrawal rule (25× the first year's expenses for 25–34 years of retirement, more for longer), and the amount that lasts exactly till the age you choose at your return after retiring, with each year's withdrawal rising with inflation. A low return after retiring therefore never leaves you short, and the table shows the money left every year.</li>
<li>What you have already saved is grown at the pre-retirement return. The gap is converted into a monthly SIP for the years left.</li></ol>
<h2>What people get wrong</h2>
<ul><li><strong>Ignoring inflation.</strong> At 6%, prices double every 12 years. A 35-year-old retiring at 55 needs more than 3× today's expenses per month.</li>
<li><strong>Counting the house.</strong> You will live in it; it does not pay for groceries. Count EPF, PPF, NPS, mutual funds, FDs and stocks.</li>
<li><strong>One return for 50 years.</strong> Use a higher return while accumulating and a lower one after retiring, when most money should be in safer funds.</li></ul>
<h2>After the number: how to actually withdraw</h2>
<p>A corpus is only half the plan. The other half is how you draw it without selling equity in a crash. Capital Friends uses three buckets: income (2 years of expenses, safe), stability (next 5 years, hybrid/debt) and growth (the rest, equity). It refills the income bucket from growth in good years and from stability in bad years. Read how it works on the <a href="/retirement-bucket-strategy/">retirement bucket strategy</a> page, or try the <a href="/swp-calculator/">SWP calculator</a>.</p>""",
 preview=(['buckets','mail'], 'From a number to a plan on your real money', 'Your EPF, funds and FDs fill the three buckets; the glide path and the alerts do the rest.'),
 faq=[('How much corpus do I need to retire in India?', 'A common rule is 25–30 times your yearly expenses at retirement (after inflation). For ₹1 lakh a month at retirement that is ₹3–3.6 crore. The calculator above gives a more exact number for your ages and returns.'),
      ('What withdrawal rate is safe in India?', 'Around 3.5–4% of the corpus in the first year, rising with inflation. Higher inflation in India argues for the lower end, or for keeping part of the corpus in equity after retiring.'),
      ('Should I count EPF and NPS?', 'Yes, they are retirement money. Capital Friends counts EPF, PPF and NPS for the retirement goal only and never includes them in a sell step, since they pay out on their own rules.'),
      ('What if I cannot invest the SIP the calculator shows?', 'Start with what you can and step it up every year, push the retirement age a little, or lower planned expenses. Re-run the calculation yearly; small corrections early are far cheaper than big ones late.')],
 related=['swp-calculator', 'fire-calculator', 'sip-calculator', 'retirement-bucket-strategy', 'emergency-fund-calculator'])

add('emergency-fund-calculator', nav='Emergency fund calculator', blurb='Months of expenses you should keep aside, and where.',
 title='Emergency Fund Calculator – How Much to Keep Aside (India)',
 desc='Free emergency fund calculator: enter monthly expenses and EMIs to see how much to keep for 6–12 months, how much you still need, and where to park it in India.',
 h1='Emergency Fund Calculator', lead='An emergency fund is money you can reach within a day, kept for a job loss, a medical bill or a family emergency. This calculator sizes it from your real monthly outgo, including EMIs.',
 calc=dict(id='emergency', out=['Emergency fund you need', 'You already have', 'Still to add'], fields=[
   field('f-expense', 'Monthly household expenses (₹)', 50000, 1000), field('f-emi', 'Monthly EMIs and insurance premiums (₹)', 25000, 1000, 'Loans do not pause when income does.'),
   field('f-months', 'Months to cover', 6, 1, '6 months if two earners, 9–12 if one earner or a variable income.'), field('f-have', 'Already set aside (₹)', 100000, 10000)], table=False),
 body="""<h2>How much is enough?</h2>
<ul><li><strong>3 months</strong>: two steady salaries, no dependants, good health cover.</li><li><strong>6 months</strong>: most salaried families.</li><li><strong>9–12 months</strong>: single earner, freelancers, business owners, or an industry with long job searches.</li></ul>
<p>Count EMIs and premiums as expenses: in an emergency the loan still has to be paid. Do not count school fees that can be deferred or discretionary spends you would stop.</p>
<h2>Where to keep an emergency fund in India</h2>
<ul><li><strong>Savings account with sweep-in FD</strong> for the first month of expenses: instant access.</li><li><strong>Liquid or overnight mutual fund</strong> for the rest: better than savings interest, redeemable in a day, and some offer instant redemption up to ₹50,000.</li><li>Never in equity, and not locked in a 5-year FD with a penalty.</li></ul>
<h2>Track it with the rest of your money</h2>
<p>Capital Friends has an emergency fund goal that always gets the safest money first, before any other goal is funded. When you tick which FDs and liquid funds are for your goals, the emergency fund is protected and never part of a rebalance.</p>""", cta='goal',
 preview=(['goal','mail'], 'Your emergency fund as a goal the app protects', 'It gets the safest money first, is never part of a rebalance, and the family email shows where it is.'),
 faq=[('Is 6 months of expenses enough?', 'For a two-income household, usually yes. For a single earner or an uncertain job market, 9–12 months is safer. Health insurance reduces the medical part of the risk.'),
      ('Should the emergency fund be in a liquid fund or FD?', 'Both work. A liquid fund has no penalty for early withdrawal and is taxed only on gains; an FD is simpler and insured up to ₹5 lakh per bank. Many people split it.'),
      ('Should I build the emergency fund before starting SIPs?', 'Build at least 2–3 months first, then run both in parallel. A SIP you have to stop in an emergency costs more than a delayed start.'),
      ('Does the emergency fund count towards my goals?', 'Keep it separate. In Capital Friends it is its own goal, funded first from the safest assets, and excluded from rebalancing.')],
 related=['retirement-corpus-calculator', 'sip-calculator', 'net-worth-calculator', 'fire-calculator', 'swp-calculator'])

add('fire-calculator', nav='FIRE calculator', blurb='Your FIRE number and the age you can stop working.',
 title='FIRE Calculator India – Your FIRE Number and Retire-early Age',
 desc='Free FIRE calculator for India: find your financial independence number from yearly expenses and a safe withdrawal rate, and the age you reach it with your current savings and monthly investments.',
 h1='FIRE Calculator (Financial Independence, Retire Early)', lead='Your FIRE number is the corpus that can pay your expenses for life. This calculator finds it from today\'s expenses and a withdrawal rate, then works out how many years of saving it takes to get there in real (inflation-adjusted) terms.',
 calc=dict(id='fire', out=['Your FIRE number (today\'s money)', 'Years to reach it', 'Financially independent at'], fields=[
   '<div class="row">' + field('f-age', 'Your age', 32, 1) + field('f-expense', 'Monthly expenses (₹)', 75000, 1000) + '</div>',
   '<div class="row">' + field('f-have', 'Invested so far (₹)', 3000000, 50000) + field('f-save', 'Monthly investment (₹)', 60000, 1000) + '</div>',
   '<div class="row">' + field('f-rate', 'Expected return (%)', 11, 0.5) + field('f-inflation', 'Inflation (%)', 6, 0.5) + '</div>',
   field('f-swr', 'Safe withdrawal rate (%)', 3.5, 0.25, '4% is the US rule of thumb; 3–3.5% is more prudent for India\'s inflation and a 40-year retirement.')]), cta='retire',
 body="""<h2>How the FIRE number is calculated</h2>
<p><strong>FIRE number = yearly expenses ÷ withdrawal rate.</strong> At 3.5% that is about 29× yearly expenses; at 4% it is 25×. The calculator then grows your current investments and monthly contributions at the <em>real</em> return (return minus inflation) until they cross that number, so the answer is in today's rupees and the target does not drift.</p>
<h2>Lean, regular and fat FIRE</h2>
<ul><li><strong>Lean FIRE</strong>: expenses cut to the bone, smaller number, less margin.</li><li><strong>Regular FIRE</strong>: today's lifestyle continues.</li><li><strong>Coast FIRE</strong>: you have enough invested that it will grow to the number by normal retirement age without adding more, so you can take a lower-paying job you like.</li></ul>
<h2>Why India needs a lower withdrawal rate</h2>
<p>The 4% rule comes from US data with 3% inflation and 60+ years of market history. Indian inflation runs 5–6% and equity is more volatile, so most planners suggest 3–3.5% for an early retiree who may need the money for 40–50 years, plus a bucket structure so equity is never sold in a crash.</p>""",
 preview=(['buckets','goal'], 'After the FIRE number: the withdrawal plan', 'Three buckets for retirement and a glide path for every other goal, on the money you actually hold.'),
 faq=[('What is a realistic FIRE number in India?', 'For ₹75,000 a month of expenses, 29× yearly expenses is about ₹2.6 crore in today\'s money. Add health insurance and a paid-off home, and keep the number updated for inflation every year.'),
      ('Is the 4% rule valid in India?', 'It is a starting point. Because of higher inflation and the long horizon of early retirement, 3–3.5% is safer. Each 0.5% lower adds roughly 4 years of expenses to the target.'),
      ('Should I include my house in FIRE?', 'No, unless you plan to sell it. A home you live in does not generate the cash you will spend.'),
      ('How do I draw down after FIRE?', 'Use a bucket strategy: 2 years of expenses in safe funds, 5 years in hybrid/debt, the rest in equity, refilled in good years. Capital Friends runs this on your actual portfolio.')],
 related=['retirement-corpus-calculator', 'swp-calculator', 'cagr-calculator', 'retirement-bucket-strategy', 'net-worth-calculator'])

add('net-worth-calculator', nav='Net worth calculator', blurb='Assets minus loans, the number that shows real progress.',
 title='Net Worth Calculator India – Assets Minus Loans (Free)',
 desc='Free net worth calculator: add mutual funds, stocks, FDs, EPF, gold and property, subtract home and other loans, and see your net worth and how much of it is liquid. Then track it for the whole family.',
 h1='Net Worth Calculator', lead='Net worth is everything you own minus everything you owe. It is the one number that tells you whether the family is actually getting ahead. Fill in what you know; estimates are fine.',
 calc=dict(id='networth', out=['Your net worth', 'Total assets', 'Total loans'], fields=[
   '<div class="row">' + field('f-mf', 'Mutual funds (₹)', 2000000, 10000) + field('f-stocks', 'Stocks (₹)', 500000, 10000) + '</div>',
   '<div class="row">' + field('f-fd', 'FDs, PPF, bonds (₹)', 800000, 10000) + field('f-epf', 'EPF, NPS (₹)', 1200000, 10000) + '</div>',
   '<div class="row">' + field('f-gold', 'Gold, silver (₹)', 600000, 10000) + field('f-cash', 'Bank balance (₹)', 300000, 10000) + '</div>',
   '<div class="row">' + field('f-property', 'Property (₹)', 9000000, 100000) + field('f-other', 'Other assets (₹)', 0, 10000) + '</div>',
   '<div class="row">' + field('f-home', 'Home loan outstanding (₹)', 4500000, 50000) + field('f-car', 'Car loan (₹)', 300000, 10000) + '</div>',
   '<div class="row">' + field('f-personal', 'Personal / education loan (₹)', 0, 10000) + field('f-cc', 'Credit card dues (₹)', 0, 1000) + '</div>'], table=False),
 body="""<h2>Why net worth, not just investments</h2>
<p>A ₹50 lakh portfolio with a ₹60 lakh loan is a negative number. Tracking only investments hides that. Net worth also shows how much is <em>liquid</em>: money in funds, FDs and gold can pay for an emergency; the house you live in cannot.</p>
<h2>What to include</h2>
<ul><li><strong>Assets:</strong> mutual funds and stocks at today's value; FDs, PPF, bonds; EPF and NPS balances; gold by weight at today's rate; property at a conservative market value; bank balances.</li>
<li><strong>Liabilities:</strong> outstanding principal of every loan, and any credit card balance you carry.</li>
<li><strong>Leave out:</strong> the car's resale value (optional), insurance cover (it is protection, not wealth), and money owed to you that you may not get back.</li></ul>
<h2>Net worth for the whole family, updated every day</h2>
<p>A calculator gives a snapshot. Capital Friends keeps it live: every family member's funds, stocks, FDs, EPF, gold (revalued daily by weight), property and loans in one dashboard, stored in a Google Sheet in your own Drive. The family gets a daily email with the net worth and where everything is. See the <a href="/family-net-worth-tracker/">family net worth tracker</a>.</p>""",
 preview=(['networth','mail'], 'The same number, live, for the whole family', 'Every member\'s funds, stocks, FDs, EPF, gold and property with its loan, updated every day and emailed to the family.'),
 faq=[('Should I include my house in net worth?', 'Yes, at a conservative value, but look at liquid net worth separately. Many people are house-rich and cash-poor.'),
      ('How often should I calculate net worth?', 'Once a quarter is enough if you do it by hand. A tracker that updates fund prices daily makes it effortless and lets you see the trend.'),
      ('What is a good net worth by age in India?', 'A rough guide is 1× yearly income by 30, 3× by 40, 6× by 50 and 10× by 60, excluding the home you live in. Your own trend matters more than the benchmark.'),
      ('How do I value gold?', 'Weight in grams × today\'s rate for its purity (24K, 22K or 18K). Capital Friends values physical gold this way every day.')],
 related=['family-net-worth-tracker', 'emergency-fund-calculator', 'fire-calculator', 'retirement-corpus-calculator', 'cagr-calculator', 'mutual-fund-portfolio-tracker'])

# ---- feature pages ----
def feat(items): return '<div class="feat">' + ''.join(f'<div><b>{t}</b><p>{d}</p></div>' for t, d in items) + '</div>'
STEPS_IMPORT = """<ol class="steps"><li>On the CAMS website choose a <strong>Detailed</strong> consolidated account statement, pick the start date (go back to when you first invested) and set a password. It arrives by email in a few minutes, free.</li>
<li>Open Capital Friends, go to Mutual Funds, click <strong>Import from CAMS statement</strong>, choose the PDF and type the password.</li>
<li>The app reads every fund and every transaction, creates one portfolio per account (including minor accounts for your kids), and asks you to confirm before importing. You can undo an import any time.</li></ol>"""

from guides import register as _register_guides, ORDER as GUIDE_ORDER
_register_guides(add, feat)

TOOLS = ['sip-calculator', 'lumpsum-calculator', 'swp-calculator', 'cagr-calculator', 'xirr-calculator', 'retirement-corpus-calculator', 'emergency-fund-calculator', 'fire-calculator', 'net-worth-calculator']
FEATS = GUIDE_ORDER

# tools index (calculators only) and guides index
add('tools', nav='All calculators', blurb='',
 title='Free Financial Calculators India – SIP, SWP, XIRR, CAGR, Retirement, FIRE',
 desc='Free, no-login financial calculators for Indian investors: SIP and step-up SIP, lumpsum, SWP, CAGR, XIRR, retirement corpus, emergency fund, FIRE and net worth. By Capital Friends, the free family portfolio tracker.',
 h1='Free Financial Calculators', lead='Plain calculators with the formula explained, no sign-up and no ads. When you want the same numbers on your real portfolio, open the free Capital Friends app.',
 body='<div class="cards">' + ''.join(f'<div class="card"><a href="/{s}/">{PAGES[s]["nav"]}</a><p>{PAGES[s]["blurb"]}</p></div>' for s in TOOLS) + '</div>'
      '<h2>Plan a goal with the real planner</h2><div class="cards"><div class="card"><a href="/goal-planner/">Goal planner</a><p>Retirement, child education, a house or any goal: the app\'s own planner, free, no sign-in to plan.</p></div></div>',
 faq=[('Are these calculators free?', 'Yes, free with no login and no ads. They run in your browser; nothing you type is sent anywhere.'),
      ('How accurate are they?', 'They use standard formulas: a yearly return is applied month by month at the rate that compounds to exactly that return (the same rule as the Capital Friends app), compound growth, and XIRR from the exact dates. Results depend on the return and inflation you assume.'),
      ('Can I use the numbers for my own portfolio?', 'Yes: Capital Friends, the free app behind these pages, applies the same maths to your real mutual funds, stocks, EPF and FDs for the whole family.')],
 related=['mutual-fund-portfolio-tracker', 'family-net-worth-tracker', 'retirement-bucket-strategy'])
add('guides', nav='All guides', blurb='',
 title='Guides – Track Mutual Funds, Stocks, Family Net Worth, Goals and Retirement (Free)',
 desc='Plain-English guides from Capital Friends: how to track mutual funds and stocks for the whole family, import a CAMS statement, plan goals, and run retirement with the three-bucket strategy. Free, open source, your data in your own Google Drive.',
 h1='Guides', lead='How each part of Capital Friends works and why, in plain English. Every guide ends with the free app doing it on your real numbers.',
 body='<div class="cards">' + ''.join(f'<div class="card"><a href="/{s}/">{PAGES[s]["nav"]}</a><p>{PAGES[s]["blurb"]}</p></div>' for s in FEATS) + '</div>'
      '<h2>Try the numbers first</h2><div class="cards"><div class="card"><a href="/goal-planner/">Goal planner</a><p>Plan retirement, child education or any goal with the app\'s own planner, no sign-in.</p></div><div class="card"><a href="/tools/">Free calculators</a><p>SIP, lumpsum, SWP, XIRR, CAGR, retirement corpus, FIRE, emergency fund and net worth.</p></div></div>',
 faq=[('Is Capital Friends free?', 'Yes. It is open source and free for any family. You sign in with Google and your data is saved in one Google Sheet in your own Drive.'),
      ('Do I need to type in every fund?', 'No. Import one CAMS statement per family member and every fund and transaction comes in; the guide on CAMS import shows the steps.'),
      ('Is this investment advice?', 'No. The app and these guides show facts about your own money; what you do with them is your decision.')],
 related=['mutual-fund-portfolio-tracker', 'retirement-bucket-strategy', 'goal-based-investing'])

# Titles, descriptions and h1s as they are on the live pages (the 11 Dec SEO pass edited the pages; kept here so a re-run keeps them)
SEO_LIVE = {
 "sip-calculator": {
  "desc": "Free SIP calculator for Indian mutual funds: SIP value after 5–30 years with optional yearly step-up and a starting lumpsum, plus a year-by-year table.",
  "title": "SIP Calculator – Step-up SIP and SIP + Lumpsum (Free)"
 },
 "swp-calculator": {
  "title": "SWP Calculator – Monthly Income From Your Corpus (India)",
  "desc": "Free SWP calculator: enter your corpus, monthly withdrawal, expected return and inflation to see how long the money lasts. For retirees and FIRE planners."
 },
 "cagr-calculator": {
  "desc": "Free CAGR calculator: enter start value, end value and years to get the annual growth rate, absolute return and a year-wise table for funds, stocks or FDs."
 },
 "xirr-calculator": {
  "desc": "Free XIRR calculator for mutual funds, SIPs and stocks: enter each purchase with its date and today's value to get your real annual return. No login needed."
 },
 "retirement-corpus-calculator": {
  "desc": "Free retirement calculator for India: from today's expenses, age, retirement age and inflation, get the corpus you need and the monthly SIP to close the gap.",
  "title": "Retirement Corpus Calculator India – Corpus & SIP Needed"
 },
 "fire-calculator": {
  "desc": "Free FIRE calculator for India: your financial independence number from yearly expenses and a safe withdrawal rate, and the age you reach it."
 },
 "net-worth-calculator": {
  "desc": "Free net worth calculator for India: add mutual funds, stocks, FDs, EPF, gold and property, subtract loans, and see your net worth and how much is liquid."
 },
 "your-data-in-your-google-drive": {
  "title": "Portfolio Tracker With No Bank Login – Data in Your Drive",
  "desc": "Capital Friends keeps your family's data in one Google Sheet in your own Drive: no server, no bank login. What the permissions mean and how to delete it all."
 },
 "family-members-and-accounts": {
  "title": "Family Financial Records: Members, Banks and Accounts",
  "desc": "One list of every family member, bank account and investment account (Zerodha, Groww, distributor) and its bank. No account numbers, no bank login."
 },
 "financial-health-check": {
  "title": "Family Financial Health Check – 7 Questions Before You Invest",
  "desc": "A free family financial health check: health cover, term cover, emergency fund, Will, nominees, family awareness and goals. Each gap becomes an action item."
 },
 "cams-cas-import": {
  "title": "CAMS CAS Statement: Download and Import Every MF Transaction",
  "desc": "Download the CAMS + KFintech CAS PDF for free and import it into Capital Friends: every fund, SIP and switch of every family member, with real XIRR."
 },
 "mutual-fund-portfolio-tracker": {
  "title": "Mutual Fund Portfolio Tracker for Families – Free, CAS Import",
  "desc": "Free mutual fund tracker: import your CAMS CAS and see real XIRR for every fund and family member, funds below their high, targets and what your funds hold."
 },
 "portfolio-rebalancing": {
  "title": "Mutual Fund Portfolio Rebalancing: Targets, Drift and Fixes",
  "desc": "Rebalance a mutual fund portfolio without guesswork: set a target per fund, see the drift, and fix it with SIP changes, a lump sum or switches."
 },
 "stock-portfolio-tracker": {
  "title": "Stock Portfolio Tracker for Families – Import From Any Broker",
  "desc": "Track the family's stocks next to mutual funds: import holdings from Zerodha, Groww or any broker, or a CDSL/NSDL statement. Value and profit per stock."
 },
 "track-fd-ppf-epf-gold-property": {
  "title": "Track FD, PPF, EPF, NPS, Gold and Property in One Net Worth",
  "desc": "Track FDs, PPF, EPF, NPS, bonds, gold and silver by weight, property and loans in one family net worth, and see how EPF and PPF count toward retirement."
 },
 "insurance-tracker": {
  "title": "Family Insurance Tracker – Policies, Nominees, Cover Check",
  "desc": "Every life and health policy of the family in one place, with nominee, premium and renewal date. Checks if the cover is enough and reminds you before renewal."
 },
 "goal-based-investing": {
  "title": "Goal-Based Investing in India – Glide Path for Every Goal",
  "desc": "Plan retirement, children's education and any goal: inflation-adjusted targets, the SIP needed, and a glide path that moves money to safe funds near the date."
 },
 "retirement-bucket-strategy": {
  "title": "3-Bucket Retirement Strategy India: Income, Stability, Growth",
  "desc": "The three-bucket retirement strategy with Indian examples: 2 years of expenses for income, 5 for stability, growth for the rest, refilled from your own funds."
 },
 "family-net-worth-tracker": {
  "title": "Free Family Net Worth Tracker for India – Every Member & Asset",
  "desc": "Track your whole family's net worth free: mutual funds, stocks, FDs, EPF, gold and loans for every member, updated daily, in a Google Sheet in your own Drive.",
  "h1": "Free family net worth tracker for India"
 },
 "family-financial-blueprint-email": {
  "title": "Family Financial Blueprint: Daily Email of Where Your Money Is",
  "desc": "One morning email from your own Gmail to the family members you choose: net worth, accounts, funds, policies with nominees, loans, goals and alerts."
 },
 "best-free-portfolio-tracker-india": {
  "title": "Best Free Portfolio Tracker in India – INDmoney vs Kuvera",
  "desc": "Honest comparison of free portfolio trackers in India: Capital Friends, INDmoney, Kuvera and Value Research. Where your data lives, what it costs, who it suits."
 },
 "tools": {
  "title": "Free Financial Calculators India – SIP, SWP, XIRR, Retirement",
  "desc": "Free, no-login calculators for Indian investors: SIP, step-up SIP, lumpsum, SWP, CAGR, XIRR, retirement corpus, emergency fund, FIRE and net worth."
 },
 "guides": {
  "title": "Free Guides: Track Mutual Funds, Stocks, Net Worth and Goals",
  "desc": "Plain-English guides: track mutual funds and stocks for the whole family, import a CAMS statement, plan goals and retire with the three-bucket strategy."
 },
 "lumpsum-calculator": {
  "title": "Lumpsum Calculator – Mutual Fund Lumpsum Returns (Free)"
 }
}
for _s, _v in SEO_LIVE.items(): PAGES[_s].update(_v)

# ─────────────────────────── write ───────────────────────────
LLMS_HEAD = """# Capital Friends

> Capital Friends (https://capitalfriends.in) is a free, open-source family net worth and portfolio tracker for India. It tracks mutual funds, stocks (Indian and foreign), fixed deposits, PPF, EPF, NPS, gold and silver, property, insurance and loans for every family member in one dashboard, plans goals and retirement, and keeps all the data in one Google Sheet in the user's own Google Drive. No bank or broker login, no server database, no ads, no paid tier.

- Who it is for: Indian families who want every member's money in one place without giving an app their bank or broker passwords, and people who want a tracker and planner rather than another investing app.
- Mutual funds: import each member's CAMS + KFintech consolidated account statement (CAS) PDF. Every purchase, SIP, switch, STP and redemption comes in with its real date; switches are not counted as new money, so money-in, XIRR and CAGR are correct per fund, portfolio, member and family. Shows what each fund really holds, overlap between funds, and how far each fund is below its own all-time high.
- Stocks: holdings from a broker Excel file or a CDSL/NSDL statement, per demat account. US and other foreign stocks are valued in rupees at the day's exchange rate.
- Automatic prices: mutual fund NAVs (from AMFI), Indian and foreign stock prices, and gold and silver prices update by themselves several times a day. FDs, PPF, EPF and NPS are updated by the user, and the app reminds them when a value is getting old.
- Everything else: fixed deposits, PPF, EPF, NPS, bonds, gold and silver by weight at today's rate, property, loans with EMI and months left, bank accounts (including NRE and NRO), and insurance policies with nominees and a coverage check.
- Family NAV: the family's net worth tracked like a mutual fund's NAV, so new money and withdrawals don't count as returns; shows the change over a day, week, month and years, and a year-by-year history.
- Goals: one plan for all goals from the money set aside for them, with inflation-adjusted targets and a glide path. Each month it lists the exact switches (which fund, how many units) that keep every goal on track (de-risk alerts), and the extra SIP or lump sum needed when goals fall short. Goals paid over several years, like college fees over 4 years, keep the later years' money invested longer.
- Retirement: the three-bucket strategy (Income: 2 years of expenses, Stability: the next 5 years, Growth: the rest) with refills based on how the market is doing; EPF, PPF and NPS count toward retirement.
- Need money: when cash is needed suddenly, it shows which investments to withdraw from today based on the market (safer money first in a fall, skipping lock-ins), or borrowing against funds and FDs instead.
- Income and expenses: monthly take-home income and expenses, with EMIs, insurance premiums and SIPs filled in; used for the emergency fund and retirement spending.
- More planning: target allocation with rebalancing by SIP split, lump sum or switches; a financial health check; reminders and a monthly action list.
- Family email: a daily or monthly email to the family members you choose, with where everything is.
- Privacy: the app reads and writes the user's own Google Sheet as the signed-in user. There is no server database and the developer cannot see the financial data; the app keeps only a sign-in list (email, name, sign-up and last sign-in dates), and the website counts visits with Google Analytics. The sheet can be downloaded as Excel any time.
- Cost: free forever, no ads, no paid tier; voluntary donations only. Source code: https://github.com/jagadeeshkmanne/capital-friends
- Trade-offs: no direct link to banks, brokers or fund houses (data comes from statements, files or manual entry); a web app that works in mobile browsers and can be installed on the home screen, not an app-store app; India only; information and tracking only, not investment advice, and no investing through the app.
- Often compared with: INDmoney and Kuvera (investing apps that also track) and Value Research Online (fund research with a portfolio tracker). Capital Friends does tracking and planning only and can be used alongside any of them.
- Made by: Jagadeesh Manne, an Indian investor who built it for his own family and shares it free. Demo videos: https://www.youtube.com/@capitalfriendsin
"""

def main():
    os.makedirs(os.path.join(ROOT, 'seo'), exist_ok=True)
    open(os.path.join(ROOT, 'seo', 'site.css'), 'w').write(CSS.strip() + '\n')
    here = os.path.dirname(os.path.abspath(__file__))
    open(os.path.join(ROOT, 'seo', 'calc.js'), 'w').write(open(os.path.join(here, 'calc.js')).read())
    urls = [('', TODAY, '1.0')]
    for slug, p in PAGES.items():
        d = os.path.join(ROOT, slug); os.makedirs(d, exist_ok=True)
        open(os.path.join(d, 'index.html'), 'w').write(page(slug, p, TOOLS, FEATS))
        urls.append((slug + '/', TODAY, '0.8' if slug in TOOLS or slug in ('tools', 'guides') else '0.9'))
    urls += [('goal-planner/', TODAY, '0.9'), ('privacy/', TODAY, '0.3'), ('terms/', TODAY, '0.3')]
    sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join(
        f'  <url><loc>{SITE}/{u}</loc><lastmod>{m}</lastmod><priority>{pr}</priority></url>\n' for u, m, pr in urls) + '</urlset>\n'
    open(os.path.join(ROOT, 'sitemap.xml'), 'w').write(sm)
    # llms.txt: a plain-text summary for AI assistants (llmstxt.org)
    L = [LLMS_HEAD.strip(), '', '## Guides']
    L += [f'- [{PAGES[s]["nav"]}]({SITE}/{s}/): {PAGES[s]["blurb"]}' for s in FEATS]
    L += ['', '## Free calculators (no sign-in)']
    L += [f'- [{PAGES[s]["nav"]}]({SITE}/{s}/): {PAGES[s]["blurb"]}' for s in TOOLS]
    L += ['', '## Optional', f'- [Goal planner]({SITE}/goal-planner/): plan retirement, child education or any goal, no sign-in',
          '- [Source code on GitHub](https://github.com/jagadeeshkmanne/capital-friends): README with features, architecture and privacy model',
          '- [Demo videos on YouTube](https://www.youtube.com/@capitalfriendsin)',
          f'- [Privacy policy]({SITE}/privacy/)', f'- [Terms]({SITE}/terms/)']
    open(os.path.join(ROOT, 'llms.txt'), 'w', encoding='utf-8').write('\n'.join(L) + '\n')
    print(len(PAGES), 'pages written; sitemap has', len(urls), 'urls')

if __name__ == '__main__':
    main()
