import { Fragment, useEffect, useRef, useState } from 'react'
import { Route, Calculator, BookOpen, Repeat, Coins, ArrowDownToLine, CalendarClock, TrendingUp, TreePalm, Flame, LifeBuoy, Scale,
  LayoutDashboard, FileUp, PieChart, ScanSearch, Activity, HandCoins, ShieldCheck, Target, Banknote, Layers, Sparkles } from 'lucide-react'
import { LogoMark } from './Brand'
import MENU from './siteMenu.json'

// siteMenu.json is shared with the static guide and calculator pages (seo/gen.py), so it names its icons; these are they
const IC = { Route, Calculator, BookOpen, Repeat, Coins, ArrowDownToLine, CalendarClock, TrendingUp, TreePalm, Flame, LifeBuoy, Scale,
  LayoutDashboard, FileUp, PieChart, ScanSearch, Activity, HandCoins, ShieldCheck, Target, Banknote, Layers, Sparkles }
function Icon({ n, ...p }) { const C = IC[n]; return C ? <C aria-hidden="true" {...p} /> : null }
const YT = <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4l6.2 3.6-6.2 3.6z" /></svg>
const LI = <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9h4v12H3zM9.5 9h3.8v1.7h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1V21h-4v-5.6c0-1.34-.02-3.06-1.86-3.06-1.87 0-2.15 1.46-2.15 2.96V21h-4z" /></svg>
const CHEV = <svg className="lh-cv" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 3l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>

// Landing header: the logo on the left; on the right Goal planner, the calculators and guides menus, About me (with the
// photo), YouTube, LinkedIn and a "Sign in free" button. On a laptop the button appears once you scroll past the hero (the hero has its own); below
// 1000px wide the menus go into a sheet behind the menu button, and on phones Sign in is in the bar at the bottom.
export default function LandingHeader({ signIn, isMobile, youtube, linkedin }) {
  const [scrolled, setScrolled] = useState(false)
  const [past, setPast] = useState(false)   // the hero has its own button; the header one shows once you scroll past it
  const [menu, setMenu] = useState(false)   // the sheet below 1000px
  useEffect(() => {
    // '/#signin' (the Sign in link on the static guide and calculator pages) shows the header button straight away
    const f = () => { setScrolled(window.scrollY > 8); setPast(window.scrollY > window.innerHeight * 0.6 || window.location.hash === '#signin') }
    f(); window.addEventListener('scroll', f, { passive: true })
    return () => window.removeEventListener('scroll', f)
  }, [])
  const A = MENU.about
  return (
    <header className={`lh ${scrolled ? 'sc' : ''} ${isMobile ? 'm' : ''} ${past ? 'past' : ''}`}>
      <style>{CSS}</style>
      <div className="lh-in">
        <a href="#" className="lh-logo" aria-label="Capital Friends home"><LogoMark size={isMobile ? 30 : 34} />{!isMobile && <span className="lh-wm">Capital <em>Friends</em></span>}</a>
        <nav className="lh-nav" aria-label="Free tools">
          <a className="lh-tools lh-gp" href={MENU.planner.href}><Icon n={MENU.planner.icon} className="lh-ni" />{MENU.planner.label}</a>
          <Drop m={MENU.tools} mid />
          <Drop m={MENU.guides} />
        </nav>
        <div className="lh-r">
          <a className="lh-me" href={A.href} aria-label={A.label}><img src={A.photo} alt="" width="28" height="28" /><span>{A.label}</span></a>
          {youtube && <a className="lh-ic yt lh-wide" href={youtube} target="_blank" rel="noopener noreferrer" aria-label="YouTube">{YT}</a>}
          {linkedin && <a className="lh-ic li lh-wide" href={linkedin} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn">{LI}</a>}
          <button className="lh-go" onClick={signIn}><span className="lh-gg"><svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg></span>Sign in free</button>
          <button type="button" className="lh-burger" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d={menu ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} /></svg></button>
        </div>
        {menu && <>
          <button type="button" className="lh-shade" aria-label="Close menu" onClick={() => setMenu(false)} />
          <nav className="lh-sheet" aria-label="Menu">
            {[[MENU.planner, 'am'], [MENU.tools, 'em'], [MENU.guides, 'in']].map(([m, tone]) => (
              <a key={m.href} className={`mm-i tn-${tone}`} href={m.href}><span className="mm-t"><Icon n={m.icon} /></span><span className="mm-x"><b>{m.label}</b><small>{m.line}</small></span></a>))}
            <i className="lh-sep" aria-hidden="true" />
            <a className="mm-i lh-sme" href={A.href}><img src={A.photo} alt="" width="34" height="34" /><span className="mm-x"><b>{A.label}</b><small>{A.line}</small></span></a>
            <span className="lh-soc">{youtube && <a className="yt" href={youtube} target="_blank" rel="noopener noreferrer">{YT}YouTube</a>}{linkedin && <a className="li" href={linkedin} target="_blank" rel="noopener noreferrer">{LI}LinkedIn</a>}</span>
          </nav>
        </>}
      </div>
    </header>
  )
}

// A menu on the bar (Free calculators, Guides): opens on hover or keyboard focus into a panel of grouped links, each
// with an icon and one line, columns split by a line, and an "All ..." link at the foot
function Drop({ m, mid = false }) {
  const [open, setOpen] = useState(false)
  const skip = useRef(false)   // Esc puts focus back on the menu's own link without opening it again
  return (
    <div className={`lh-menu${mid ? ' mid' : ''}${open ? ' open' : ''}`} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}
      onFocus={() => { if (!skip.current) setOpen(true); skip.current = false }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
      onKeyDown={(e) => { if (e.key !== 'Escape' || !open) return; const a = e.currentTarget.firstChild; setOpen(false); if (document.activeElement !== a) { skip.current = true; a.focus() } }}>
      <a className="lh-tools" href={m.href} aria-haspopup="true" aria-expanded={open}><Icon n={m.icon} className="lh-ni" />{m.label}{CHEV}</a>
      <div className="lh-dd"><div className="mm">
        <div className="mm-cols">{m.cols.map((col, i) => (
          <div className="mm-col" key={i}>{col.map((g) => <Fragment key={g.title}>
            <p className="mm-g">{g.title}</p>
            {g.items.map(([h, t, l, ic]) => <a key={h} className={`mm-i tn-${g.tone}`} href={h}><span className="mm-t"><Icon n={ic} /></span><span className="mm-x"><b>{t}</b><small>{l}</small></span></a>)}
          </Fragment>)}</div>))}
        </div>
        <div className="mm-f"><span><Icon n="Sparkles" />{m.foot}</span><a href={m.href}>{m.all} →</a></div>
      </div></div>
    </div>)
}

const CSS = `
.lh{position:sticky;top:0;z-index:100;overflow:visible;background:#1e1b4b;box-shadow:0 1px 0 rgba(255,255,255,.06) inset;transition:box-shadow .25s}
.lh.sc{box-shadow:0 12px 30px -18px rgba(30,27,75,.75)}
.lh-in{position:relative;max-width:1360px;margin:0 auto;height:60px;padding:0 40px;display:flex;align-items:center;justify-content:space-between;gap:16px;box-sizing:border-box}
.lh-logo{text-decoration:none;display:inline-flex;align-items:center;gap:10px;flex-shrink:0}
.lh-wm{font-family:Inter,system-ui,sans-serif;font-size:17px;font-weight:700;letter-spacing:-.02em;color:#fff;white-space:nowrap}.lh-wm em{font-style:normal;color:#34d399}
.lh-nav{display:inline-flex;align-items:center;gap:2px;margin-left:auto}
.lh-tools{position:relative;display:inline-flex;align-items:center;gap:7px;color:#e2e8f0;font-family:Inter,system-ui,sans-serif;font-size:13.5px;font-weight:600;text-decoration:none;padding:8px 11px;border-radius:9px;white-space:nowrap;transition:background .15s,color .15s}
.lh-tools:hover,.lh-menu.open>.lh-tools{background:rgba(255,255,255,.08);color:#fff}
.lh-ni{width:16px;height:16px;flex:none;color:#6ee7b7}
.lh-gp{color:#a7f3d0}
.lh-cv{flex:none;opacity:.65;transition:transform .2s}.lh-menu.open .lh-cv{transform:rotate(180deg)}
.lh-menu{position:relative}
.lh-dd{position:absolute;right:0;top:100%;padding-top:12px;display:none;z-index:110}.lh-menu.mid .lh-dd{right:auto;left:50%;transform:translateX(-50%)}
.lh-menu.open .lh-dd{display:block;animation:lhDd .16s ease-out}
@keyframes lhDd{from{opacity:0;margin-top:6px}}
.lh-menu.open>.lh-tools::after{content:"";position:absolute;left:50%;bottom:-18px;width:12px;height:12px;margin-left:-6px;background:#fff;transform:rotate(45deg);border-radius:2px 0 0 0;box-shadow:-1px -1px 0 #e2e8f0;z-index:111;animation:lhDd .16s ease-out}
.mm{background:#fff;border-radius:16px;box-shadow:0 24px 50px -18px rgba(15,23,42,.45),0 0 0 1px #e2e8f0;overflow:hidden;font-family:Inter,system-ui,sans-serif;text-align:left}
.mm-cols{display:grid;grid-template-columns:repeat(2,284px)}
.mm-col{padding:10px 8px 12px}
.mm-col+.mm-col{border-left:1px solid #eef2f7}
.mm-g{margin:0;padding:8px 12px 6px;font-size:11px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:#94a3b8}
.mm-g~.mm-g{margin-top:8px;padding-top:14px;border-top:1px solid #eef2f7}
.mm-i{display:flex;align-items:center;gap:12px;padding:7px 12px;border-radius:10px;color:#0f172a;text-decoration:none;transition:background .12s}
.mm-i:hover{background:#f5f7fa;text-decoration:none}
.mm-t{width:34px;height:34px;flex:none;border-radius:10px;display:grid;place-items:center;background:#ecfdf5;color:#059669;box-shadow:inset 0 0 0 1px rgba(16,185,129,.18);transition:transform .15s}
.mm-t svg{width:17px;height:17px;display:block}
.mm-i.tn-in .mm-t{background:#eef2ff;color:#4f46e5;box-shadow:inset 0 0 0 1px rgba(99,102,241,.18)}
.mm-i.tn-am .mm-t{background:#fffbeb;color:#d97706;box-shadow:inset 0 0 0 1px rgba(245,158,11,.24)}
.mm-i:hover .mm-t{transform:scale(1.06)}
.mm-x{display:flex;flex-direction:column;gap:1px;min-width:0}
.mm-x b{font-size:13.5px;font-weight:600;line-height:1.3;color:#0f172a}
.mm-x small{font-size:12px;line-height:1.35;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mm-i:hover .mm-x b{color:#047857}
.mm-i.cur{background:#ecfdf5}.mm-i.cur .mm-x b{color:#047857}
.mm-f{display:flex;align-items:center;justify-content:space-between;gap:18px;padding:12px 20px;background:#f8fafc;border-top:1px solid #eef2f7;font-size:12.5px;color:#64748b}
.mm-f span{display:inline-flex;align-items:center;gap:7px}.mm-f span svg{width:15px;height:15px;color:#10b981}
.mm-f a{font-weight:700;color:#059669;text-decoration:none;white-space:nowrap}.mm-f a:hover{color:#047857;text-decoration:underline}
.lh-r{display:flex;align-items:center;gap:8px}
.lh-me{display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 14px 0 4px;margin-right:4px;box-sizing:border-box;border-radius:999px;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);color:#e2e8f0;font-family:Inter,system-ui,sans-serif;font-size:13px;font-weight:600;text-decoration:none;white-space:nowrap;transition:background .15s,color .15s}
.lh-me:hover{background:rgba(255,255,255,.13);color:#fff}
.lh-me img{width:28px;height:28px;flex:none;border-radius:50%;object-fit:cover;display:block;box-shadow:0 0 0 2px #34d399}
.lh-ic{width:36px;height:36px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;color:#fff;box-shadow:0 0 0 2px rgba(255,255,255,.18);transition:transform .15s,box-shadow .15s}
/* filled brand circles with white marks, so they stand out on the dark bar */
.lh-ic.yt{background:#ff0000}
.lh-ic.li{background:#0a66c2}
.lh-ic:hover{transform:translateY(-1px);box-shadow:0 0 0 3px rgba(255,255,255,.35)}
.lh-go{display:inline-flex;align-items:center;gap:8px;height:38px;border-radius:999px;border:0;cursor:pointer;color:#04231a;font-family:Inter,system-ui,sans-serif;font-weight:800;font-size:13.5px;letter-spacing:-.01em;white-space:nowrap;flex:none;background:linear-gradient(135deg,#6ee7b7,#10b981);box-shadow:inset 0 0 0 1px rgba(255,255,255,.35),0 6px 20px -6px rgba(16,185,129,.8);opacity:0;width:0;padding:0;margin:0;overflow:hidden;pointer-events:none;transition:opacity .25s,padding .25s,margin .25s}
.lh-go:hover{background:linear-gradient(135deg,#a7f3d0,#34d399)}
.lh-gg{width:28px;height:28px;flex:none;border-radius:50%;background:#fff;display:grid;place-items:center;box-shadow:0 1px 3px rgba(4,35,26,.25)}.lh-gg svg{display:block}
.lh.past .lh-go{opacity:1;width:auto;padding:0 16px 0 5px;margin-left:6px;pointer-events:auto}
.lh-burger{display:none;flex:none;width:40px;height:40px;border:0;border-radius:8px;background:none;color:#e2e8f0;cursor:pointer;place-items:center}.lh-burger[aria-expanded="true"]{background:rgba(255,255,255,.1)}
.lh-shade{position:fixed;inset:0;border:0;padding:0;background:transparent;z-index:101;cursor:default}
.lh-sheet{position:absolute;right:12px;top:calc(100% + 6px);z-index:102;width:min(92vw,330px);display:flex;flex-direction:column;gap:2px;padding:8px;box-sizing:border-box;background:#fff;border-radius:16px;box-shadow:0 18px 40px -12px rgba(15,23,42,.45),0 0 0 1px #e2e8f0;font-family:Inter,system-ui,sans-serif}
.lh-sheet .mm-i{padding:9px 10px}
.lh-sheet .mm-x b{font-size:14.5px}
.lh-sheet .mm-x small{font-size:12.5px;white-space:normal}
.lh-sep{display:block;height:1px;margin:6px 10px;background:#eef2f7}
.lh-sme img{width:34px;height:34px;flex:none;border-radius:50%;object-fit:cover;display:block;box-shadow:0 0 0 2px #a7f3d0}
.lh-soc{display:flex;gap:8px;padding:8px 2px 2px;margin-top:4px;border-top:1px solid #eef2f7}
.lh-soc a{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:9px;border-radius:10px;background:#f1f5f9;font-size:13px;font-weight:600;color:#334155;text-decoration:none}
.lh-soc a:hover{background:#e2e8f0}.lh-soc a.yt svg{color:#ff0000}.lh-soc a.li svg{color:#0a66c2}
/* a narrower laptop: About me shows only the photo */
@media (max-width:1199px){.lh-me{padding:0 4px;margin-right:0}.lh-me span{display:none}}
/* below 1000px: logo, About me, the sign-in button and the menu button */
@media (max-width:999px){.lh-nav{display:none}.lh-ic.lh-wide{display:none}.lh-burger{display:grid}.lh .lh-go{opacity:1;width:auto;padding:0 14px 0 5px;margin-left:4px;pointer-events:auto}}
@media (max-width:360px){.lh .lh-go{font-size:12.5px;padding:0 11px 0 4px}}
@media (max-width:767px){.lh .lh-go{display:none}}   /* phones: Sign in is in the bar at the bottom (MobileSignInBar) */
.lh.m .lh-in{height:54px;padding:0 12px}.lh.m .lh-ic{width:34px;height:34px}.lh.m .lh-r{gap:6px}.lh.m .lh-wm{font-size:15.5px}.lh.m .lh-me{height:34px;padding:0 3px}
@media (prefers-reduced-motion:reduce){.lh-menu.open .lh-dd{animation:none}.mm-t,.lh-cv{transition:none}}
`
