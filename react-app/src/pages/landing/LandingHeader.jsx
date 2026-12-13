import { useEffect, useState } from 'react'
import { LogoMark } from './Brand'
import { Bust } from './StoryHero'

// Landing header: logo, the free tools, YouTube and LinkedIn, and a "Sign in free" button. On a laptop the button appears
// once you scroll past the hero (the hero has its own); below 1000px wide there is no room for everything, so the bar
// keeps the logo, the button (always there: on a phone the hero's own button is below the first screen) and a menu.
export default function LandingHeader({ signIn, isMobile, youtube, linkedin, families }) {
  const [scrolled, setScrolled] = useState(false)
  const [past, setPast] = useState(false)   // the hero has its own button; the header one shows once you scroll past it
  const [menu, setMenu] = useState(false)   // the menu below 1000px: tools, guides, YouTube, LinkedIn
  useEffect(() => {
    // '/#signin' (the Sign in link on the static guide and calculator pages) shows the header button straight away
    const f = () => { setScrolled(window.scrollY > 8); setPast(window.scrollY > window.innerHeight * 0.6 || window.location.hash === '#signin') }
    f(); window.addEventListener('scroll', f, { passive: true })
    return () => window.removeEventListener('scroll', f)
  }, [])
  return (
    <header className={`lh ${scrolled ? 'sc' : ''} ${isMobile ? 'm' : ''} ${past ? 'past' : ''}`}>
      <style>{CSS}</style>
      <div className="lh-in">
        <a href="#" className="lh-logo" aria-label="Capital Friends home"><LogoMark size={isMobile ? 30 : 34} />{!isMobile && <span className="lh-wm">Capital <em>Friends</em></span>}</a>
        <ToolsMenu />
        <div className="lh-r">
          {/* on phones the count sits under the hero headline instead (the header has no room) */}
          {families && !isMobile ? (
            <span className="lh-fam" title="Families using Capital Friends">
              <svg width={isMobile ? 52 : 64} height={isMobile ? 26 : 30} viewBox="-16 -16 84 32" aria-hidden="true">
                {['mother', 'spouse', 'you'].map((k, n) => <g key={k} transform={`translate(${n * 24} 0)`}><circle r="15.5" fill="#25215e" /><Bust k={k} r={14} /></g>)}
              </svg>
              <span className="lh-famt"><b>{families.toLocaleString('en-IN')}</b>{!isMobile && <> families use it</>}<i className="lh-live" /></span>
            </span>
          ) : null}
          {youtube && <a className="lh-ic yt lh-wide" href={youtube} target="_blank" rel="noopener noreferrer" aria-label="YouTube"><svg width="18" height="18" viewBox="0 0 24 24"><path fill="currentColor" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4l6.2 3.6-6.2 3.6z" /></svg></a>}
          {linkedin && <a className="lh-ic li lh-wide" href={linkedin} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9h4v12H3zM9.5 9h3.8v1.7h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1V21h-4v-5.6c0-1.34-.02-3.06-1.86-3.06-1.87 0-2.15 1.46-2.15 2.96V21h-4z" /></svg></a>}
          <button className="lh-go" onClick={signIn}><span className="lh-gg"><svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg></span>Sign in free</button>
          <button type="button" className="lh-burger" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d={menu ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} /></svg></button>
        </div>
        {menu && <>
          <button type="button" className="lh-shade" aria-label="Close menu" onClick={() => setMenu(false)} />
          <nav className="lh-sheet" aria-label="Menu">
            <a href="/goal-planner/">Goal planner<small>Plan any goal, no sign-in</small></a>
            <a href="/tools/">Free calculators<small>SIP, SWP, XIRR, retirement and more</small></a>
            <a href="/guides/">Guides<small>Every feature, step by step</small></a>
            <span className="lh-soc">{youtube && <a href={youtube} target="_blank" rel="noopener noreferrer">YouTube</a>}{linkedin && <a href={linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a>}</span>
          </nav>
        </>}
        <i className="lh-line" aria-hidden="true" />
      </div>
    </header>
  )
}

// Free calculators and guides (static HTML under /public): two dropdowns on desktop, plain links on phones
const TOOLS = [['/sip-calculator/', 'SIP (+ step-up, + lumpsum)'], ['/lumpsum-calculator/', 'Lumpsum'], ['/swp-calculator/', 'SWP'], ['/xirr-calculator/', 'XIRR'], ['/cagr-calculator/', 'CAGR'],
  ['/retirement-corpus-calculator/', 'Retirement corpus'], ['/fire-calculator/', 'FIRE'], ['/emergency-fund-calculator/', 'Emergency fund'], ['/net-worth-calculator/', 'Net worth']]
const GUIDES = [['/family-net-worth-tracker/', 'Start here: what it does'], ['/cams-cas-import/', 'Import your CAMS statement'], ['/mutual-fund-portfolio-tracker/', 'Mutual fund tracker'],
  ['/mutual-fund-overlap/', 'Fund insights & overlap'], ['/goal-based-investing/', 'Goals & glide path'], ['/which-investment-to-sell-first/', 'Need money'],
  ['/family-income-expense-tracker/', 'Income & expenses'], ['/mutual-fund-nav/', 'Mutual fund NAV'], ['/insurance-tracker/', 'Insurance & emergency note'], ['/retirement-bucket-strategy/', 'Retirement buckets']]
function Drop({ href, label, items, all }) {
  const [open, setOpen] = useState(false)
  return (
    <div className={`lh-menu ${open ? 'open' : ''}`} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <a className="lh-tools" href={href} aria-haspopup="true" aria-expanded={open} onFocus={() => setOpen(true)}>{label} <svg width="10" height="10" viewBox="0 0 10 10"><path d="M1 3l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg></a>
      <div className="lh-dd" role="menu"><div className="lh-col">{items.map(([h, t]) => <a key={h} href={h} role="menuitem">{t}</a>)}<a href={href} className="all">{all} →</a></div></div>
    </div>)
}
function ToolsMenu() {
  return (<nav className="lh-nav" aria-label="Free tools">
    <a className="lh-tools lh-gp" href="/goal-planner/">Goal planner</a>
    <Drop href="/tools/" label="Free calculators" items={TOOLS} all="All calculators" />
    <Drop href="/guides/" label="Guides" items={GUIDES} all="All guides" />
  </nav>)
}

const CSS = `
.lh-gp{margin-left:10px;color:#a7f3d0}
.lh-tools{display:inline-flex;align-items:center;gap:6px;color:#e2e8f0;font-family:Inter,system-ui,sans-serif;font-size:13.5px;font-weight:600;text-decoration:none;padding:8px 10px;border-radius:8px;white-space:nowrap}
.lh-tools:hover{background:rgba(255,255,255,.08);color:#fff}
.lh-nav{display:inline-flex;align-items:center;gap:2px;margin-right:auto}.lh-menu{position:relative}
.lh-dd{position:absolute;left:0;top:100%;padding-top:8px;display:none;z-index:110}
.lh-menu.open .lh-dd{display:block}
.lh-dd .lh-col{display:flex;flex-direction:column;min-width:190px;padding:12px 8px;background:#fff;box-shadow:0 18px 40px -12px rgba(15,23,42,.35),0 0 0 1px #e2e8f0}
.lh-dd .lh-col{border-radius:12px}
.lh-dd b{font-family:Inter,system-ui,sans-serif;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#64748b;padding:4px 10px 6px}
.lh-dd a{font-family:Inter,system-ui,sans-serif;font-size:13.5px;color:#0f172a;text-decoration:none;padding:6px 10px;border-radius:7px}.lh-dd a:hover{background:#f1f5f9}.lh-dd a.all{color:#059669;font-weight:700;margin-top:6px}

.lh{position:sticky;top:0;z-index:100;overflow:visible;background:#1e1b4b;box-shadow:0 1px 0 rgba(255,255,255,.06) inset;transition:box-shadow .25s}
.lh.sc{box-shadow:0 12px 30px -18px rgba(30,27,75,.75)}
.lh-in{position:relative;max-width:1360px;margin:0 auto;height:60px;padding:0 40px;display:flex;align-items:center;justify-content:space-between;gap:16px;box-sizing:border-box}
.lh-logo{text-decoration:none;display:inline-flex;align-items:center;gap:10px;flex-shrink:0}
.lh-wm{font-family:Inter,system-ui,sans-serif;font-size:17px;font-weight:700;letter-spacing:-.02em;color:#fff;white-space:nowrap}.lh-wm em{font-style:normal;color:#34d399}
.lh-r{display:flex;align-items:center;gap:8px}
.lh-fam{display:inline-flex;align-items:center;gap:9px;margin-right:10px;padding:4px 16px 4px 5px;border-radius:999px;background:linear-gradient(90deg,rgba(52,211,153,.22),rgba(52,211,153,.08));box-shadow:inset 0 0 0 1px rgba(52,211,153,.5),0 0 18px -4px rgba(52,211,153,.45);animation:lhFam 3s ease-in-out infinite}
@keyframes lhFam{50%{box-shadow:inset 0 0 0 1px rgba(52,211,153,.75),0 0 26px -2px rgba(52,211,153,.55)}}
.lh-famt{display:inline-flex;align-items:center;gap:6px;font-family:Inter,system-ui,sans-serif;font-size:13px;font-weight:600;color:#d1fae5;white-space:nowrap}.lh-famt b{color:#fff;font-weight:800;font-size:15px}
.lh-live{width:7px;height:7px;border-radius:50%;background:#34d399;animation:lhLive 1.8s infinite}
@keyframes lhLive{0%{box-shadow:0 0 0 0 rgba(52,211,153,.6)}70%{box-shadow:0 0 0 6px rgba(52,211,153,0)}100%{box-shadow:0 0 0 0 rgba(52,211,153,0)}}
.lh-tag{display:inline-flex;align-items:center;gap:8px;margin-right:10px;padding:6px 12px;border-radius:999px;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);font-family:Inter,system-ui,sans-serif;font-size:12.5px;font-weight:500;color:#cbd5e1;white-space:nowrap}
.lh-tag i{width:7px;height:7px;border-radius:50%;background:#34d399;box-shadow:0 0 0 3px rgba(52,211,153,.18)}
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
.lh-sheet{position:absolute;right:12px;top:calc(100% + 6px);z-index:102;width:min(92vw,300px);display:flex;flex-direction:column;padding:8px;background:#fff;border-radius:14px;box-shadow:0 18px 40px -12px rgba(15,23,42,.45),0 0 0 1px #e2e8f0}
.lh-sheet>a{display:block;padding:9px 12px;border-radius:9px;font-family:Inter,system-ui,sans-serif;font-size:15px;font-weight:700;color:#0f172a;text-decoration:none}.lh-sheet>a:hover{background:#f1f5f9}
.lh-sheet>a small{display:block;font-size:12.5px;font-weight:500;color:#64748b;margin-top:1px}
.lh-soc{display:flex;gap:8px;padding:8px 4px 4px;margin-top:4px;border-top:1px solid #eef2f7}.lh-soc a{flex:1;text-align:center;padding:8px;border-radius:9px;background:#f1f5f9;font-family:Inter,system-ui,sans-serif;font-size:13px;font-weight:600;color:#334155;text-decoration:none}
/* below 1000px: logo, the sign-in button (always) and the menu */
@media (max-width:999px){.lh-nav{display:none}.lh-ic.lh-wide{display:none}.lh-burger{display:grid}.lh .lh-go{opacity:1;width:auto;padding:0 14px 0 5px;margin-left:4px;pointer-events:auto}}
@media (max-width:360px){.lh .lh-go{font-size:12.5px;padding:0 11px 0 4px}}
.lh-line{display:none;background:linear-gradient(90deg,#14b8a6,#7c3aed,#0ea5e9,#f59e0b,#10b981,#14b8a6);background-size:200% 100%;animation:lhLine 12s linear infinite;opacity:.9}
@keyframes lhLine{to{background-position:200% 0}}
.lh.m .lh-in{height:54px;padding:0 12px}.lh.m .lh-ic{width:34px;height:34px}.lh.m .lh-r{gap:6px}.lh.m .lh-fam{margin-right:2px}.lh.m .lh-wm{font-size:15.5px}
@media (prefers-reduced-motion:reduce){.lh-line{animation:none}}
`
