#!/usr/bin/env python3
"""Rebuild the home page's plain-HTML copy (inside <div id="root"> in react-app/index.html) from the live React hero.

What search engines and AI crawlers that don't run JavaScript read, and what a first-time visitor sees for the moment
before the app loads. It reuses the hero's and the header's own styles and words (read from HeroOne.jsx and
LandingHeader.jsx), so it looks the same and never goes out of date by hand. Run from react-app/:
    python3 seo/gen_shell.py
"""
import html
import json
import os
import re
import subprocess
import sys

APP = os.getcwd()
INDEX = sys.argv[1] if len(sys.argv) > 1 else os.path.join(APP, 'index.html')
HERE = os.path.dirname(os.path.abspath(__file__))
ICONS = {}   # filled below with the lucide icons the copy uses, drawn by seo/shell_icons.cjs
E = lambda t: html.escape(t, quote=True)


def read(p):
    return open(os.path.join(APP, p), encoding='utf-8').read()


def js_tokens(s):
    """Identifiers and string literals of a one-line JS array, in order."""
    out, i = [], 0
    while i < len(s):
        c = s[i]
        if c in '\'"':
            j, buf = i + 1, ''
            while s[j] != c:
                if s[j] == '\\':
                    buf += s[j + 1]; j += 2; continue
                buf += s[j]; j += 1
            out.append(buf); i = j + 1
        elif c.isalpha() or c == '_':
            m = re.match(r'[A-Za-z_][A-Za-z0-9_]*', s[i:])
            out.append(m.group(0)); i += len(m.group(0))
        else:
            i += 1
    return out


def icon(name, cls=''):
    svg = ICONS[name]
    return svg if not cls else svg.replace('<svg ', f'<svg class="{cls}" ', 1)


hero = read('src/pages/landing/HeroOne.jsx')
M = json.loads(read('src/pages/landing/siteMenu.json'))   # the top menu, shared with the header and the guide pages
CHEV = '<svg class="lh-cv" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 3l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'
head_css = re.search(r'const CSS = `\n(.*?)\n`', read('src/pages/landing/LandingHeader.jsx'), re.S).group(1)
hero_css = re.search(r'const CSS = `\n(.*?)\n`', hero, re.S).group(1)
screens = re.findall(r"^\s*\['([\w-]+)', '", re.search(r'export const SCREENS = \[(.*?)\n\]', read('src/pages/landing/SeeTheApp.jsx'), re.S).group(1), re.M)

# the screens (one feature card each): short name, icon, title, line, five features
feats, cur = {}, None
block = re.search(r'const FEATS = \{\n(.*?)\n\}', hero, re.S).group(1)
for line in block.split('\n'):
    h = re.match(r"\s*'?([\w-]+)'?: \[(.*), \[$", line)
    if h:
        t = js_tokens(h.group(2)); cur = h.group(1)
        feats[cur] = {'short': t[0], 'icon': t[1], 'title': t[2], 'desc': t[3], 'rows': []}
        continue
    r = re.match(r'\s*\[([A-Z]\w*), (.*)\],?$', line)
    if r and cur:
        t = js_tokens(r.group(2)); feats[cur]['rows'].append((r.group(1), t[0], t[1]))
assert len(feats) == len(screens) and all(len(f['rows']) == 5 for f in feats.values()), feats.keys()
strip = [(r[0], *js_tokens(r[1])) for r in re.findall(r"^\s*\[([A-Z]\w*), ('[^\n]*')\],$", re.search(r'const STRIP = \[\n(.*?)\n\]', hero, re.S).group(1), re.M)]
story = re.findall(r"t: '([^']*)',\s*\n\s*d: '([^']*)'", re.search(r'const STORY = \[\n(.*?)\n\]', hero, re.S).group(1))
sub = re.search(r'<p className="ho-sub">(.*?)</p>', hero).group(1).replace('&apos;', "'")
demo = 'https://www.youtube.com/watch?v=' + re.search(r"DEMO_VIDEO_ID = '([^']+)'", read('src/pages/LandingPage.jsx')).group(1)

old = read('index.html') if INDEX == os.path.join(APP, 'index.html') else open(INDEX, encoding='utf-8').read()
about = re.search(r'(<section id="about".*?</section>)', old, re.S).group(1)
# the About text: from the original page, or from a copy this script already wrote (inside <details>), so it can run again
about_inner = (re.search(r'<div style="max-width:960px;margin:0 auto">(.*)</div>\s*</section>', about, re.S)
               or re.search(r'<details>\s*<summary>.*?</summary>\s*<div>(.*)</div>\s*</details>', about, re.S)).group(1)
guides_nav = re.search(r'(<nav aria-label="Guides and calculators".*?</nav>)', old, re.S).group(1)

G = ('<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 '
     '24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 '
     '20-20c0-1.3-.1-2.6-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 '
     '29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 '
     '0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 '
     '5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.5z"/></svg>')
YT = ('<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 '
      '3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 '
      '0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg>')
LI = ('<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 '
      '1 0-5zM3 9h4v12H3zM9 9h3.8v1.7h.1c.5-1 1.8-2 3.8-2 4 0 4.8 2.6 4.8 6.1V21h-4v-5.5c0-1.3 0-3-1.8-3s-2.1 1.4-2.1 2.9V21H9z"/></svg>')
BURGER = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>'
PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 5.5v13a1 1 0 0 0 1.5.86l11-6.5a1 1 0 0 0 0-1.72l-11-6.5A1 1 0 0 0 8 5.5z"/></svg>'

names = sorted({f['icon'] for f in feats.values()} | {r[0] for f in feats.values() for r in f['rows']} | {i for i, _, _ in strip}
               | {'Users', 'Github', 'FolderLock', 'ChevronLeft', 'ChevronRight'} | {M[k]['icon'] for k in ('planner', 'tools', 'guides')})
env = dict(os.environ, NODE_PATH=os.path.join(APP, 'node_modules'))
ICONS.update(json.loads(subprocess.run(['node', os.path.join(HERE, 'shell_icons.cjs'), *names], capture_output=True, text=True, env=env, check=True).stdout))
floor = re.search(r'FAMILIES_FLOOR = (\d+)', read('src/pages/LandingPage.jsx')).group(1)
f0 = feats[screens[0]]
rows0 = ''.join(f'<li><i aria-hidden="true">{icon(r[0])}</i><span><b>{E(r[1])}</b><small>{E(r[2])}</small></span></li>' for r in f0['rows'])
strip_items = (f'<li><i class="ho-pi">{icon("Users")}</i><span><b>Free</b><small>for every family</small></span></li>'
               f'<li><a href="https://github.com/jagadeeshkmanne/capital-friends" target="_blank" rel="noopener noreferrer"><i class="ho-pi">{icon("Github")}</i><span><b>Open source</b><small>on GitHub</small></span></a></li>'
               f'<li><i class="ho-pi">{icon("FolderLock")}</i><span><b>Private</b><small>in your Drive</small></span></li>'
               + ''.join(f'<li class="f"><i class="ho-pi">{icon(i)}</i><span><b>{E(t)}</b><small>{E(d)}</small></span></li>' for i, t, d in strip))
inside = ''.join(
    f'<article class="cfs-card"><h3><i aria-hidden="true">{icon(f["icon"])}</i>{E(f["short"])}: {E(f["title"])}</h3><p>{E(f["desc"])}</p>'
    f'<ul>{"".join(f"<li><b>{E(r[1])}</b>: {E(r[2])}</li>" for r in f["rows"])}</ul></article>'
    for f in (feats[k] for k in screens))

SHELL_CSS = """
#cf-shell{background:#eaf0f7;color:#0b1120;font-family:Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.lh.m .lh-wm{display:none}.lh.m .lh-logo img{height:30px!important}
.cfs-sec{padding-block:48px;padding-left:max(24px,env(safe-area-inset-left,0px));padding-right:max(24px,env(safe-area-inset-right,0px))}
.cfs-in{max-width:1180px;margin:0 auto}
.cfs-sec h2{margin:0 0 8px;font-size:clamp(22px,2.4vw,30px);font-weight:700;letter-spacing:-.02em;text-align:center}
.cfs-lead{margin:0 auto 26px;max-width:46em;text-align:center;color:#526077;font-size:15px;line-height:1.6}
.cfs-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr));gap:14px}
.cfs-card{padding:18px 18px 16px;border-radius:16px;background:#fff;box-shadow:0 0 0 1px #e2e8f0}
.cfs-card h3{display:flex;align-items:center;gap:10px;margin:0;font-size:15.5px;line-height:1.3}
.cfs-card h3 i{flex:none;display:grid;place-items:center;width:32px;height:32px;border-radius:10px;background:#f0fdfa;color:#0f766e;box-shadow:inset 0 0 0 1px #ccfbf1}
.cfs-card h3 svg{width:16px;height:16px}
.cfs-card p{margin:8px 0 10px;color:#526077;font-size:13.5px;line-height:1.5}
.cfs-card ul{display:grid;gap:6px;margin:0;padding:0;list-style:none}
.cfs-card li{position:relative;padding-left:16px;font-size:13.5px;line-height:1.45;color:#1e293b}
.cfs-card li::before{content:"";position:absolute;left:2px;top:.55em;width:6px;height:6px;border-radius:50%;background:#14b8a6}
.cfs-card li b{font-weight:650}
.cfs-steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:14px;margin:0;padding:0;list-style:none}
.cfs-steps li{padding:18px 20px;border-radius:18px;background:#fff;box-shadow:0 0 0 1px #e1e9e6}
.cfs-steps b{display:block;font-size:16px}.cfs-steps p{margin:6px 0 0;color:#526077;font-size:14px;line-height:1.55}
.cfs-steps span{display:inline-grid;place-items:center;width:26px;height:26px;margin-bottom:10px;border-radius:50%;background:#0b1120;color:#fff;font-size:13px;font-weight:700}
.cfs-me{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:18px 26px;text-align:left}
.cfs-me img{width:96px;height:96px;border-radius:50%;object-fit:cover;box-shadow:0 0 0 4px #fff,0 0 0 5px #e2e8f0}
.cfs-me h2{text-align:left;margin:0}.cfs-me p{margin:4px 0 0;color:#526077;font-size:14.5px;line-height:1.55;max-width:38em}
.cfs-me a{color:#0f766e;font-weight:650}
.cfs-about summary{display:flex;align-items:center;gap:8px;width:fit-content;max-width:100%;margin:0 auto;padding:8px 16px;border-radius:999px;background:#f1f5f9;border:1px solid #e2e8f0;font-size:13px;font-weight:600;color:#334155;cursor:pointer;list-style:none}
.cfs-about summary::-webkit-details-marker{display:none}
.cfs-about details>div{max-width:960px;margin:0 auto;padding-top:14px}
.cfs-foot{background:#080d1a;color:#94a3b8;font-size:13px;padding:22px 24px;text-align:center}
.cfs-foot a{color:#cbd5e1;margin:0 8px;text-decoration:none}
"""

S = f"""
      <!-- The home page as plain HTML: what search engines and AI crawlers read, and what shows for the moment before the
           app loads. Made by react-app/seo/gen_shell.py from the hero (HeroOne.jsx) and the header (LandingHeader.jsx):
           run it again after changing either. -->
      <div id="cf-shell">
        <style>{head_css}
{hero_css}
{SHELL_CSS}</style>
        <header class="lh" id="cfs-lh">
          <div class="lh-in">
            <a href="/" class="lh-logo" aria-label="Capital Friends home"><img src="/logo-mark.png" alt="Capital Friends" style="height:34px;width:auto;display:block" /><span class="lh-wm">Capital <em>Friends</em></span></a>
            <nav class="lh-nav" aria-label="Free tools"><a class="lh-tools lh-gp" href="{M['planner']['href']}">{icon(M['planner']['icon'], 'lh-ni')}{E(M['planner']['label'])}</a><a class="lh-tools" href="{M['tools']['href']}">{icon(M['tools']['icon'], 'lh-ni')}{E(M['tools']['label'])}{CHEV}</a><a class="lh-tools" href="{M['guides']['href']}">{icon(M['guides']['icon'], 'lh-ni')}{E(M['guides']['label'])}{CHEV}</a></nav>
            <div class="lh-r"><a class="lh-me" href="{M['about']['href']}" aria-label="{E(M['about']['label'])}"><img src="{M['about']['photo']}" alt="" width="28" height="28" /><span>{E(M['about']['label'])}</span></a><a class="lh-ic yt lh-wide" href="https://www.youtube.com/@capitalfriendsin" target="_blank" rel="noopener noreferrer" aria-label="YouTube">{YT}</a><a class="lh-ic li lh-wide" href="https://www.linkedin.com/in/jagadeesh-manne/" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn">{LI}</a><span class="lh-burger" aria-hidden="true">{BURGER}</span></div>
          </div>
        </header>
        <section class="ho" id="cfs-ho" aria-labelledby="ho-h">
          <div class="ho-in">
            <div class="ho-l">
              <div class="ho-top">
                <div class="ho-kr"><p class="ho-k">Free for Indian families</p><p class="ho-live"><span style="display:inline-block;width:46px;height:20px" aria-hidden="true"></span><b class="ho-num">{floor}+</b><span>families use it today</span></p></div>
                <h1 id="ho-h" class="ho-h"><span>Family net worth tracker,</span> <em>in your own Google&nbsp;Sheet</em></h1>
                <p class="ho-sub">{E(sub)}</p>
              </div>
              <div class="ho-cta">
                <button type="button" class="ho-btn"><span class="ho-g" aria-hidden="true">{G}</span>Sign in with Google, it's free</button>
                <a class="ho-me" href="/about-me/"><img src="/about-me/jagadeesh-manne.jpg" alt="" width="34" height="34" /><span><b>Built by Jagadeesh Manne</b><small>Lead Software Engineer ›</small></span></a>
              </div>
              <div class="ho-story"><div class="ho-sw"></div><div class="ho-scap"><i class="ho-pi">{icon('FolderLock')}</i><span><b>{E(story[0][0])}</b><small>{E(story[0][1])}</small></span><span class="ho-sd"><button type="button" class="on" aria-label="{E(story[0][0])}"></button><button type="button" aria-label="{E(story[1][0])}"></button></span></div></div>
            </div>
            <div class="ho-art"><div class="ho-pw"><button type="button" class="ho-ph" aria-label="The app's home screen"><span class="ho-scr"><img class="ho-im in" src="/landing/app/{screens[0]}.webp" alt="{E(feats[screens[0]]['short'])}: {E(f0['title'])}" width="540" height="1169" fetchpriority="high" /></span></button></div></div>
            <div class="ho-card">
              <div class="ho-ch"><p class="ho-fn"><i aria-hidden="true">{icon(f0['icon'])}</i>{E(f0['short'])}</p><div class="ho-nav"><button type="button" class="ho-ar" aria-label="Previous screen">{icon('ChevronLeft')}</button><span class="ho-ct">1 / {len(screens)}</span><button type="button" class="ho-ar" aria-label="Next screen">{icon('ChevronRight')}</button></div></div>
              <div class="ho-tt"><p class="ho-ft">{E(f0['title'])}</p><p class="ho-fd">{E(f0['desc'])}</p></div>
              <div class="ho-pr" aria-hidden="true"></div>
              <ul class="ho-rows">{rows0}</ul>
              <a class="ho-demo" href="{demo}" target="_blank" rel="noopener noreferrer"><i aria-hidden="true">{PLAY}</i>Watch the 30-min demo</a>
            </div>
          </div>
          <div class="ho-strip"><ul>{strip_items}</ul></div>
        </section>
        <script>(function(){{var m=window.matchMedia&&matchMedia('(max-width: 899px)').matches;if(m)document.getElementById('cfs-ho').classList.add('m');if(window.innerWidth<768)document.getElementById('cfs-lh').classList.add('m')}})()</script>
        <style>@media (max-width:899px){{#cfs-ho .ho-in{{display:flex;flex-direction:column;row-gap:0}}#cfs-ho .ho-cta,#cfs-ho .ho-card,#cfs-ho .ho-story{{width:100%;box-sizing:border-box}}#cfs-ho .ho-l{{display:contents}}#cfs-ho .ho-top{{order:1}}#cfs-ho .ho-art{{order:2}}#cfs-ho .ho-card{{order:3}}#cfs-ho .ho-cta{{order:4}}#cfs-ho .ho-story{{order:5}}}}</style>

        <section class="cfs-sec" style="background:#fff" aria-labelledby="cfs-inside">
          <div class="cfs-in">
            <h2 id="cfs-inside">Everything inside Capital Friends</h2>
            <p class="cfs-lead">Every family member's money in one place, and a plan that tells you exactly what to do: which fund, how much and how many units. Free and open source, with your data in your own Google Sheet.</p>
            <div class="cfs-grid">{inside}</div>
          </div>
        </section>

        <section class="cfs-sec" style="background:#f0f7f5" aria-labelledby="cfs-steps">
          <div class="cfs-in">
            <h2 id="cfs-steps">Three steps to your family's money in one place</h2>
            <p class="cfs-lead">Start in a few minutes. No bank or broker passwords.</p>
            <ol class="cfs-steps">
              <li><span>1</span><b>Sign in with Google</b><p>The app makes one Google Sheet in your own Drive. That is where everything lives.</p></li>
              <li><span>2</span><b>Import your CAMS statement</b><p>One PDF per member brings every fund, SIP, switch and sale. Add FDs, EPF and gold in a minute.</p></li>
              <li><span>3</span><b>See your family's money</b><p>Net worth, goals, retirement and what to do this month, for every member.</p></li>
            </ol>
          </div>
        </section>

        <section class="cfs-sec" style="background:#f3f3fa" aria-labelledby="cfs-me">
          <div class="cfs-in cfs-me">
            <img src="/about-me/jagadeesh-manne.jpg" alt="Jagadeesh Manne" width="96" height="96" loading="lazy" />
            <div>
              <h2 id="cfs-me">Made by Jagadeesh Manne</h2>
              <p>Lead Software Engineer and an investor himself. He built Capital Friends for his own family's money and shares it free with every family, as a personal hobby project. <a href="/about-me/">About me</a></p>
            </div>
          </div>
        </section>

        <section id="about" class="cfs-sec cfs-about" style="background:#f8fafc;padding-block:18px 26px">
          <details>
            <summary>What Capital Friends is, and how it uses your Google account ▾</summary>
            <div>{about_inner}</div>
          </details>
        </section>
        {guides_nav}
        <footer class="cfs-foot"><a href="/about-me/">About me</a><a href="/guides/">Guides</a><a href="/tools/">Free calculators</a><a href="https://capitalfriends.in/privacy">Privacy policy</a><a href="https://capitalfriends.in/terms">Terms</a><a href="/llms.txt">For AI assistants</a></footer>
      </div>
    """

start = old.index('<div id="root">') + len('<div id="root">')
end = old.index('    <script type="module" src="/src/main.jsx"></script>')
close = old.rindex('</div>', start, end)
new = old[:start] + S + old[close:]
new = new.replace('content="Capital Friends – Free Family Net Worth &amp; Portfolio Tracker for India"',
                  'content="Capital Friends – Family Net Worth Tracker in Your Own Google Sheet"')
open(INDEX, 'w', encoding='utf-8').write(new)
print('shell written:', len(S), 'chars;', 'screens', len(screens), '| strip', len(strip), '| story', len(story), '| sub', sub[:40])
