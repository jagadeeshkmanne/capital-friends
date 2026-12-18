import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity, ArrowLeftRight, BellRing, Briefcase, CalendarCheck, CandlestickChart, CalendarRange, ChevronLeft, ChevronRight, CirclePlus, Coins, Copy,
  FileSpreadsheet, FileUp, Flag, FolderLock, Gauge, Github, GraduationCap, HandCoins, Hourglass, IndianRupee, Landmark,
  Layers, LineChart, ListChecks, Mail, Maximize2, PieChart, RefreshCw, Repeat, Scale, ShieldCheck, SquareCheck, Target,
  TreePalm, TrendingDown, TrendingUp, Users, Wallet, ShieldPlus, Hospital, PhoneCall,
} from 'lucide-react'
import { track } from '../../services/track'
import { FullSize, SCREENS } from './SeeTheApp'
import { Count, Faces, SceneDrive, SceneFamily, TxK } from './StoryHero'

// The new home page's hero, three columns on a laptop, all three starting and ending level with the phone:
//   Left: what Capital Friends is, one button (Sign in with Google) with the maker's card beside it, and the live home
//   page's drawings, one after the other: your Drive, your family.
//   Middle: a phone with the app's real screens (a made-up family, the Vermas), whole, sliding by.
//   Right: a card for the screen on show: what it shows, then its five main features, the same shape on every screen.
// Under all three, a strip: families, open source, private, then the main parts of the app.
// Below 1280px the card moves under the text; on a phone it is one column.

const N = SCREENS.length
const SRC = (k) => `/landing/app/${k}.webp`
const STEP = 6500                    // how long a screen stays
const REPO = 'https://github.com/jagadeeshkmanne/capital-friends'
// For each screen: its short name and icon (the index), the card's title, one line on what the screen shows, and five
// features: icon, name, one line.
const FEATS = {
  home: ['Net worth', Users, 'Your family, in one number', "Every member's money as one number, split by asset, with loans taken off.", [
    [Users, 'Every member', 'Each person, and the total'],
    [PieChart, 'Every kind of asset', 'Funds, stocks, gold, FDs, EPF'],
    [HandCoins, 'Loans taken off', 'See what you really own'],
    [RefreshCw, 'Prices update daily', 'NAVs, stocks, gold and silver'],
    [FileSpreadsheet, 'Your own Google Sheet', 'Your data stays in your Drive'],
  ]],
  safety: ['Safety plan', ShieldPlus, 'Ready for a hard day', 'Who to call, what pays and where every paper is, worked out from your own numbers.', [
    [Gauge, 'How protected you are', 'And what is still missing'],
    [Hospital, 'A hospital stay', 'Cashless steps, which policy'],
    [Wallet, 'If income stops', 'How many months are covered'],
    [PhoneCall, 'Who to call', 'Agent, insurer, family helpers'],
    [FolderLock, 'Every paper in your Drive', 'Shared with your family'],
  ]],
  'cas-import': ['CAMS import', FileUp, "Import it, don't type it", 'Upload a CAMS statement, pick a portfolio for each account, then import.', [
    [FileUp, 'CAMS statement', "Each member's funds at once"],
    [Layers, 'Every fund house', 'All in one statement'],
    [Repeat, 'SIPs, switches, sales', 'Each with its real date'],
    [CalendarCheck, 'Running SIPs found', 'Spotted from your history'],
    [ShieldCheck, 'Check before saving', 'Nothing saved until you import'],
  ]],
  insights: ['Fund insights', PieChart, 'See inside your funds', 'What your funds really hold: Indian and foreign equity, debt, gold and cash.', [
    [PieChart, 'Real asset split', 'Even inside fund of funds'],
    [Gauge, 'Market cap and sectors', 'Large, mid and small cap'],
    [Copy, 'Fund overlap', 'The same stocks in two funds'],
    [Briefcase, 'All or one portfolio', 'Or even a single fund'],
    [CalendarRange, 'Updated every month', "From each fund's monthly data"],
  ]],
  performance: ['vs the index', Activity, 'Are you beating the index?', 'Your funds as one NAV, and how it did against the index on the same dates.', [
    [Activity, "Your family's own NAV", "New SIPs can't inflate it"],
    [Target, 'Four indexes', 'Nifty 50, 500, Midcap, Smallcap'],
    [CalendarRange, 'Any period', 'A week to 5 years, or two dates'],
    [LineChart, 'Rolling returns', 'Worst, average and best'],
    [Coins, 'Profit, three ways', 'Total, unrealised and realised'],
  ]],
  rebalance: ['Rebalance, alerts', Scale, 'Alerts that say what to do', 'Funds that drifted from target, and three ways to fix them, with exact amounts.', [
    [Scale, 'Drift alerts', 'When a fund moves off target'],
    [TrendingDown, 'Below-high alerts', 'Funds 5%+ below their peak'],
    [Repeat, 'Fix with SIPs', 'Change SIPs: no tax'],
    [CirclePlus, 'Or add a lump sum', 'Fix it without selling'],
    [ArrowLeftRight, 'Or sell and buy', 'Exact units, fixed today'],
  ]],
  'goal-money': ['Money for goals', Wallet, 'One pool for every goal', 'Tick the investments meant for goals. EPF, PPF and NPS stay for retirement.', [
    [SquareCheck, 'Pick what counts', 'Funds, stocks, FDs and cash'],
    [Hourglass, 'Near goals first', 'They get the safe money'],
    [TrendingUp, 'Far goals grow', 'They get the equity'],
    [Landmark, 'EPF, PPF and NPS', 'Kept for retirement'],
    [Target, 'Every gap shown', 'Which goal is short, by how much'],
  ]],
  goals: ['Goals', Target, 'Every goal, on track', "All goals together: money set aside, what's short, and this month's to-do.", [
    [Target, 'Status at a glance', 'On track, short or done'],
    [IndianRupee, 'One amount for all', 'Once, or a SIP a month'],
    [TrendingUp, 'Inflation built in', 'Targets grow every year'],
    [ListChecks, "This month's actions", 'One list for the family'],
    [Flag, 'Finished goals kept', 'With the date and money used'],
  ]],
  'year-by-year': ['Year-by-year plan', CalendarRange, 'Safer as each goal nears', "A goal's equity and debt for every year, moving safer as the date comes near.", [
    [CalendarRange, 'A plan for every year', 'Equity and debt, year by year'],
    [BellRing, 'Derisk alerts', 'When to move to safer funds'],
    [GraduationCap, 'Paid over years', 'Like college fees over 4 years'],
    [Wallet, 'Withdrawals planned', 'What to take out, and when'],
    [IndianRupee, 'In rupees', 'Exact amounts, not just %'],
  ]],
  buckets: ['Retirement buckets', Layers, 'Retirement that lasts', "Three buckets keep the next years' spending safe when the market falls.", [
    [Layers, 'Three buckets', 'Income, stability and growth'],
    [RefreshCw, 'Refills worked out', 'Which fund, how many units'],
    [ShieldCheck, 'Safe in a fall', "Growth isn't sold in a fall"],
    [Landmark, 'EPF, PPF and NPS', 'Counted as safe money'],
    [CalendarCheck, 'Monthly to-dos', 'Keep every bucket filled'],
  ]],
}
const STORY = [
  { S: SceneDrive, p: { ds: 1.55, xs: [60, 387, 714], bs: 18, still: true }, k: 1, vb: '40 6 980 404', I: FolderLock, h: 'in your own Google\u00a0Sheet', t: 'Your data stays in your own Google Drive',
    d: 'A private sheet in your Drive. Only you, and who you share it with, can see it.' },
  { S: SceneFamily, p: { still: true }, k: 1.3, vb: '78 14 992 404', I: Mail, h: 'so your family knows it\u00a0all', t: 'Your family is never in the dark',
    d: 'A family email and a safety plan tell them where every rupee, policy and paper is.' },
]
const STORY_MS = 7500
// the main parts of the app, in the strip under the hero
const STRIP = [
  [PieChart, 'Mutual funds', 'CAMS import'],
  [CandlestickChart, 'Stocks', 'real profit'],
  [Target, 'Goals', 'year-by-year plan'],
  [TreePalm, 'Retirement', 'three buckets'],
  [ShieldPlus, 'Safety plan', 'insurance and papers'],
]

// The live home page's drawings, side by side on a strip that slides left to the next one. A copy of the first drawing
// sits at the end, so the strip always slides the same way: once it is shown, the strip jumps back to the real first one
// (they look the same, so the jump is not seen). The dots switch; a mouse over it waits. onSlide: told which picture is on.
function Story({ onSlide }) {
  const N = STORY.length
  const [pos, setPos] = useState(0)          // which drawing the strip shows: 0 .. N (N = the copy of the first)
  const [glide, setGlide] = useState(true)   // off for the jump from the copy back to the first
  const [hold, setHold] = useState(false)
  useEffect(() => {
    if (hold || pos >= N) return undefined
    const t = setTimeout(() => { setGlide(true); setPos((p) => p + 1) }, STORY_MS)
    return () => clearTimeout(t)
  }, [pos, hold, N])
  useEffect(() => {   // the copy is showing: once the slide is over, jump back to the first drawing
    if (pos < N) return undefined
    const t = setTimeout(() => { setGlide(false); setPos(0) }, 800)
    return () => clearTimeout(t)
  }, [pos, N])
  useEffect(() => {   // after the jump, the next change slides again
    if (glide) return undefined
    let r = requestAnimationFrame(() => { r = requestAnimationFrame(() => setGlide(true)) })
    return () => cancelAnimationFrame(r)
  }, [glide])
  const i = pos % N, st = STORY[i], I = st.I
  useEffect(() => { onSlide?.(i) }, [i, onSlide])
  return (
    <div className="ho-story" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}>
      <div className="ho-sw">
        <div className={`ho-st${glide ? '' : ' jump'}`} style={{ transform: `translateX(${-pos * 100}%)` }}>
          {[...STORY, STORY[0]].map((x, n) => {
            const Sc = x.S
            return <div key={n} className="ho-sv" aria-hidden={n !== pos}><TxK.Provider value={x.k}><Sc vb={x.vb} {...x.p} uid={n} /></TxK.Provider></div>
          })}
        </div>
      </div>
      <div className="ho-scap">
        <i key={`i${i}`} className="ho-pi"><I aria-hidden="true" /></i>
        <span key={`t${i}`}><b>{st.t}</b><small>{st.d}</small></span>
        <span className="ho-sd">
          {STORY.map((x, n) => <button key={x.t} type="button" aria-label={x.t} aria-pressed={n === i} className={n === i ? 'on' : undefined} onClick={() => { setGlide(true); setPos(n) }} />)}
        </span>
      </div>
    </div>
  )
}

const PLAY = <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 5.5v13a1 1 0 0 0 1.5.86l11-6.5a1 1 0 0 0 0-1.72l-11-6.5A1 1 0 0 0 8 5.5z" /></svg>

// one column below 900px wide
function useNarrow() {
  const q = '(max-width: 899px)'
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches)
  useEffect(() => {
    const m = window.matchMedia?.(q)
    if (!m) return undefined
    const f = () => setNarrow(m.matches)
    m.addEventListener?.('change', f)
    return () => m.removeEventListener?.('change', f)
  }, [])
  return narrow
}

export default function HeroOne({ signIn, GoogleIcon, families, familiesPlus, videoUrl, videoId }) {
  const narrow = useNarrow()
  const [pos, setPos] = useState({ cur: 0, prev: -1, dir: 1 })   // the screen on show, the one sliding out, which way
  const [hold, setHold] = useState(false)    // the mouse is over the phone, the card or the index, or a finger on the phone
  const [open, setOpen] = useState(-1)       // the screen open full size, -1: none
  const [si, setSi] = useState(0)            // the picture under the headline; the headline's end changes with it
  const [rot, setRot] = useState(false)      // the end has changed once (the first one shows without moving)
  const onSlide = useCallback((n) => { setSi(n); if (n) setRot(true) }, [])
  const sw = useRef(null), swiped = useRef(0)
  const { cur, prev, dir } = pos
  const next = useCallback(() => setPos((p) => ({ cur: (p.cur + 1) % N, prev: p.cur, dir: 1 })), [])
  const back = () => setPos((p) => ({ cur: (p.cur - 1 + N) % N, prev: p.cur, dir: -1 }))
  const show = (i, from) => { setOpen(i); track('app_screens', { from }) }
  const move = useCallback((d) => setOpen((x) => (x + d + N) % N), [])
  const close = useCallback(() => setOpen(-1), [])
  // the next screen is fetched while this one shows, so it slides in at once
  useEffect(() => { const im = new Image(); im.src = SRC(SCREENS[(cur + 1) % N][0]) }, [cur])

  // a swipe moves one screen; a tap or click opens it full size
  const down = (e) => { sw.current = [e.clientX, e.clientY]; if (e.pointerType !== 'mouse') setHold(true) }
  const up = (e) => {
    const s = sw.current
    sw.current = null
    if (e.pointerType !== 'mouse') setHold(false)
    if (!s) return
    const dx = e.clientX - s[0]
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - s[1])) { swiped.current = Date.now(); if (dx < 0) next(); else back() }
  }
  const tap = () => { if (Date.now() - swiped.current > 400) show(cur, 'hero_phone') }
  const keys = (e) => { if (e.key === 'ArrowRight') next(); else if (e.key === 'ArrowLeft') back() }
  const holdOn = () => setHold(true), holdOff = () => setHold(false)

  const demo = videoId ? `https://www.youtube.com/watch?v=${videoId}` : videoUrl
  const k = SCREENS[cur][0]
  const [short, Icon, title] = FEATS[k] || [SCREENS[cur][1], Layers, SCREENS[cur][2]]
  const paused = hold || open >= 0

  const head = (
    <div className="ho-top">
      <div className="ho-kr">
        <p className="ho-k">Free for Indian families</p>
        {families ? <p className="ho-live"><Faces w={46} h={20} /><b className="ho-num"><Count n={Number(families)} />{familiesPlus ? '+' : ''}</b><span>families use it today</span></p> : null}
      </div>
      <h1 id="ho-h" className="ho-h"><span>Family net worth tracker,</span> <em key={si} className={rot ? 'ho-hx' : undefined}>{STORY[si].h}</em></h1>
      <p className="ho-sub">Every member's mutual funds, stocks, gold, FDs, EPF and loans in one place, with goal plans and alerts that tell you exactly what to do.</p>
    </div>
  )
  const cta = (
    <div className="ho-cta">
      <button type="button" className="ho-btn" onClick={signIn}><span className="ho-g" aria-hidden="true">{GoogleIcon}</span>Sign in with Google, it's free</button>
      <a className="ho-me" href="/about-me/" onClick={() => track('about_me', { from: 'hero' })}>
        <img src="/about-me/jagadeesh-manne.jpg" alt="" width="34" height="34" />
        <span><b>Built by Jagadeesh Manne</b><small>Lead Software Engineer ›</small></span>
      </a>
    </div>
  )
  // under the hero, one row: three proof points, then the main parts of the app
  const strip = (
    <div className="ho-strip">
      <ul>
        <li><i className="ho-pi"><Users aria-hidden="true" /></i><span><b>Free</b><small>for every family</small></span></li>
        <li><a href={REPO} target="_blank" rel="noopener noreferrer" onClick={() => track('github', { from: 'hero' })}>
          <i className="ho-pi"><Github aria-hidden="true" /></i><span><b>Open source</b><small>on GitHub</small></span></a></li>
        <li><i className="ho-pi"><FolderLock aria-hidden="true" /></i><span><b>Private</b><small>in your Drive</small></span></li>
        {STRIP.map((f) => {
          const I = f[0]
          return <li key={f[1]} className="f"><i className="ho-pi"><I aria-hidden="true" /></i><span><b>{f[1]}</b><small>{f[2]}</small></span></li>
        })}
      </ul>
    </div>
  )
  // the card for the screen on show: its five main features
  const card = (
    <div className={`ho-card${paused ? ' paused' : ''}`} onMouseEnter={holdOn} onMouseLeave={holdOff}>
      <div className="ho-ch">
        <p className="ho-fn"><i aria-hidden="true"><Icon /></i>{short}</p>
        <div className="ho-nav">
          <button type="button" className="ho-ar" onClick={back} aria-label="Previous screen"><ChevronLeft aria-hidden="true" /></button>
          <span className="ho-ct" aria-live="polite">{cur + 1} / {N}</span>
          <button type="button" className="ho-ar" onClick={next} aria-label="Next screen"><ChevronRight aria-hidden="true" /></button>
        </div>
      </div>
      {SCREENS.map(([key], i) => {
        const f = FEATS[key]
        return f ? <div key={key} className="ho-tt" hidden={i !== cur}><p className="ho-ft">{f[2]}</p><p className="ho-fd">{f[3]}</p></div> : null
      })}
      <div className="ho-pr" aria-hidden="true"><i key={cur} className="ho-bar" style={{ '--t': `${STEP}ms` }} onAnimationEnd={next} /></div>
      {SCREENS.map(([key], i) => {
        const f = FEATS[key]
        return f ? (
          <ul key={key} className="ho-rows" hidden={i !== cur}>
            {f[4].map((r) => {
              const I = r[0]
              return <li key={r[1]}><i aria-hidden="true"><I /></i><span><b>{r[1]}</b><small>{r[2]}</small></span></li>
            })}
          </ul>
        ) : null
      })}
      {demo && (
        <a className="ho-demo" href={demo} target="_blank" rel="noopener noreferrer" onClick={() => track('demo_video_play', { from: 'hero_button' })}>
          <i aria-hidden="true">{PLAY}</i>Watch the 30-min demo
        </a>
      )}
    </div>
  )

  const phone = (
    <div className={`ho-art${paused ? ' paused' : ''}`} onKeyDown={keys} role="region" aria-roledescription="carousel" aria-label="Screens from the app, with a made-up sample family">
      <div className="ho-pw" onMouseEnter={holdOn} onMouseLeave={holdOff}>
        <button type="button" className="ho-ph" onPointerDown={down} onPointerUp={up} onPointerCancel={() => { sw.current = null; setHold(false) }} onClick={tap}
          aria-label={`${SCREENS[cur][1]}: open this screen full size`}>
          <span className="ho-scr">
            {prev >= 0 && <img key={`o${prev}-${cur}`} className={`ho-im out ${dir > 0 ? 'l' : 'r'}`} src={SRC(SCREENS[prev][0])} alt="" width="540" height="1169" draggable="false" />}
            <img key={`i${cur}`} className={`ho-im in${prev >= 0 ? (dir > 0 ? ' r' : ' l') : ''}`} src={SRC(k)} alt={`${SCREENS[cur][1]}: ${title}`} width="540" height="1169" draggable="false"
              fetchPriority={cur === 0 ? 'high' : undefined} />
          </span>
          <span className="ho-z"><Maximize2 aria-hidden="true" />See it full size</span>
        </button>
      </div>
    </div>
  )

  return (
    <section className={`ho${narrow ? ' m' : ''}`} aria-labelledby="ho-h">
      <style>{CSS}</style>
      {narrow ? (
        <div className="ho-in">
          {head}
          {phone}
          {card}
          {cta}
          <Story onSlide={onSlide} />
        </div>
      ) : (
        <div className="ho-in">
          <div className="ho-l">{head}{cta}<Story onSlide={onSlide} /></div>
          {phone}
          {card}
        </div>
      )}
      {strip}
      {open >= 0 && <FullSize i={open} onMove={move} onClose={close} />}
    </section>
  )
}

const CSS = `
.ho{--tl:#0f766e;--tl2:#14b8a6;--tint:#f0fdfa;--line:#e6ebf1;--ink:#0b1120;--mut:#64748b;position:relative;overflow:hidden;background:linear-gradient(180deg,#f3f6fb 0%,#eaf0f7 100%);border-bottom:1px solid #e2e8f0;font-family:Inter,system-ui,sans-serif;color:var(--ink);-webkit-font-smoothing:antialiased}
body:has(.ho) .lh-in{max-width:1520px}
.ho-in{position:relative;box-sizing:border-box;max-width:1520px;margin:0 auto;padding-block:clamp(20px,3.4vh,36px) clamp(20px,3vh,34px);padding-left:max(40px,env(safe-area-inset-left,0px));padding-right:max(40px,env(safe-area-inset-right,0px));display:grid;grid-template-columns:minmax(0,700px) var(--pw) var(--cw);grid-template-areas:"l art card";justify-content:space-between;column-gap:clamp(24px,2.6vw,52px);align-items:stretch;--pw:clamp(245px,calc((100vh - 186px)/2.2),320px);--cw:clamp(300px,22vw,340px)}
.ho-l{grid-area:l;min-width:0;display:flex;flex-direction:column;container-type:inline-size}
.ho-l .ho-h{font-size:clamp(32px,8.2cqi,62px)}
.ho-l .ho-sub{max-width:none}
.ho-art{grid-area:art;align-self:center}
.ho-card{grid-area:card}
.ho-kr{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px}
.ho-k{margin:0;font-size:12.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--tl)}
.ho-live{display:inline-flex;align-items:center;gap:8px;margin:0;padding:3px 12px 3px 4px;border-radius:999px;background:#fff;box-shadow:0 0 0 1px #ccfbf1,0 8px 18px -12px rgba(15,118,110,.55);font-size:13px;font-weight:600;color:#134e48;white-space:nowrap}
.ho-live svg{flex:none}
.ho-num{display:inline-grid;place-items:center;min-width:48px;height:36px;margin:-5px 0;box-sizing:border-box;padding:0 12px;border-radius:999px;background:#0f766e;color:#fff;font-size:22px;font-weight:800;letter-spacing:-.01em;font-variant-numeric:tabular-nums;animation:hoPulse 1.6s ease-out infinite,hoGrow 1.6s ease-in-out infinite}
.ho-h{margin:12px 0 0;font-size:clamp(32px,3vw,46px);line-height:1.08;letter-spacing:-.032em;font-weight:700;color:var(--ink);text-wrap:balance}
.ho-h>span{display:block}
.ho-h em{font-style:normal;color:var(--tl)}
.ho-h em.ho-hx{display:inline-block;animation:hoWord .5s cubic-bezier(.2,.8,.2,1) both}
@keyframes hoWord{from{opacity:0;transform:translateY(.32em)}to{opacity:1;transform:none}}
.ho-sub{margin:18px 0 0;max-width:35em;font-size:clamp(15px,1.1vw,16px);line-height:1.65;color:#526077;text-wrap:pretty}
.ho-cta{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 20px;margin-top:clamp(18px,3.2vh,28px)}
.ho-btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;height:44px;padding:0 22px 0 5px;min-width:0;border:0;border-radius:999px;background:#1e1b4b;color:#fff;font:600 14px/1 Inter,system-ui,sans-serif;cursor:pointer;box-shadow:0 14px 26px -16px rgba(30,27,75,.75);transition:transform .18s,box-shadow .18s,background .18s}
.ho-btn:hover{transform:translateY(-1px);background:#2a2666;box-shadow:0 16px 28px -16px rgba(30,27,75,.8)}
.ho-btn:focus-visible{outline:2px solid var(--tl);outline-offset:3px}
.ho-g{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:#fff}
.ho-g svg{width:18px;height:18px}
.ho-me{display:inline-flex;align-items:center;justify-content:center;gap:10px;height:44px;box-sizing:border-box;padding:0 16px 0 5px;min-width:0;border:1px solid #e2e8f0;border-radius:999px;background:#fff;color:inherit;text-decoration:none;transition:border-color .15s}
.ho-me img{width:34px;height:34px;border-radius:50%;object-fit:cover}
.ho-me b{display:block;font-size:13.5px;font-weight:650;line-height:1.25;color:var(--ink)}
.ho-me small{display:block;font-size:12px;color:var(--mut);line-height:1.3}
.ho-me:hover{border-color:#99f6e4}.ho-me:hover b{color:var(--tl)}.ho-me:focus-visible{outline:2px solid var(--tl);outline-offset:3px}
.ho-strip{position:relative;border-top:1px solid var(--line);background:#fff}
.ho-strip ul{box-sizing:border-box;max-width:1520px;margin:0 auto;padding-block:14px;padding-left:max(40px,env(safe-area-inset-left,0px));padding-right:max(40px,env(safe-area-inset-right,0px));display:grid;grid-template-columns:repeat(8,auto);justify-content:space-between;list-style:none}
.ho-strip li{display:flex;align-items:center;gap:10px;min-width:0;padding:0 clamp(8px,1vw,16px);border-left:1px solid var(--line)}
.ho-strip li:first-child{padding-left:0;border-left:0}
.ho-strip li:last-child{padding-right:0}
.ho-strip li>svg{flex:none}
.ho-strip li>a{display:flex;align-items:center;gap:10px;min-width:0;color:inherit;text-decoration:none;border-radius:10px}
.ho-strip li>a:hover b{color:var(--tl)}.ho-strip li>a:focus-visible{outline:2px solid var(--tl);outline-offset:4px}
.ho-strip .ho-pi{width:34px;height:34px;border-radius:10px}
.ho-strip .ho-pi svg{width:17px;height:17px}
.ho-strip li.f .ho-pi{background:#f8fafc;color:#334155;box-shadow:inset 0 0 0 1px var(--line)}
.ho-strip span{min-width:0}
.ho-strip b{display:block;font-size:14px;font-weight:650;line-height:1.2;color:var(--ink);white-space:nowrap}
.ho-strip small{display:block;margin-top:2px;font-size:12px;line-height:1.25;color:var(--mut);white-space:nowrap}
.ho-pi{flex:none;display:grid;place-items:center;width:36px;height:36px;border-radius:11px;background:var(--tint);color:var(--tl);box-shadow:inset 0 0 0 1px #ccfbf1}
.ho-pi svg{width:18px;height:18px}
.ho-story{flex:1 1 auto;display:flex;flex-direction:column;margin-top:clamp(16px,2.6vh,24px);border:1px solid var(--line);border-radius:18px;overflow:hidden;background:radial-gradient(120% 90% at 0% 0%,#f3f0ff 0%,transparent 55%),radial-gradient(120% 90% at 100% 100%,#e6fbf5 0%,transparent 55%),#fff}
.ho-sw{flex:1 1 auto;height:clamp(150px,calc(100vh - 576px),300px);min-height:0;overflow:hidden}
.ho-st{display:flex;height:100%;transition:transform .7s cubic-bezier(.65,0,.35,1)}
.ho-st.jump{transition:none}
.ho-sv{flex:0 0 100%;min-width:0;height:100%;box-sizing:border-box;padding:6px 4px 0}
.ho-sv .st-svg{display:block;width:100%;height:100%}
.ho-scap{display:flex;align-items:center;gap:12px;padding:11px 16px 12px;border-top:1px solid var(--line);background:rgba(255,255,255,.82)}
.ho-scap>span:not(.ho-sd){min-width:0;animation:hoSlide .55s ease both}.ho-scap>.ho-pi{animation:hoFade .5s ease both}
@keyframes hoSlide{from{opacity:0;transform:translateX(22px)}to{opacity:1;transform:none}}
.ho-scap b{display:block;font-size:14px;font-weight:650;line-height:1.25;color:var(--ink)}
.ho-scap small{display:block;margin-top:2px;font-size:12.5px;line-height:1.4;color:var(--mut)}
.ho-sd{margin-left:auto;display:flex;align-items:center;gap:6px;flex:none}
.ho-sd button{width:8px;height:8px;padding:0;border:0;border-radius:4px;background:#cbd5e1;cursor:pointer;transition:width .25s,background .25s}
.ho-sd button.on{width:20px;background:var(--tl)}
.ho-sd button:focus-visible{outline:2px solid var(--tl);outline-offset:2px}
@media (max-height:800px) and (min-width:900px){.ho-scap small{display:none}.ho-sw{height:clamp(140px,calc(100vh - 560px),240px)}}
.ho-pw{position:relative;width:var(--pw)}
.ho-pw::before{content:"";position:absolute;left:-35%;right:-35%;top:8%;bottom:0;border-radius:50%;background:radial-gradient(closest-side,rgba(45,212,191,.16),transparent);pointer-events:none}
.ho-ph{position:relative;display:block;width:100%;padding:7px;border:0;border-radius:calc(var(--pw)*.155);background:#0b1120;cursor:zoom-in;touch-action:pan-y;-webkit-tap-highlight-color:transparent;box-shadow:inset 0 0 0 1.5px #334155,0 40px 70px -36px rgba(15,23,42,.55)}
.ho-ph:focus-visible{outline:3px solid var(--tl);outline-offset:4px}
.ho-scr{position:relative;display:block;width:100%;aspect-ratio:540/1169;overflow:hidden;border-radius:calc(var(--pw)*.13);background:#0f172a}
.ho-im{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;user-select:none;-webkit-user-drag:none}
.ho-im.in{z-index:1}.ho-im.out{z-index:0}
.ho-im.in.r{animation:hoInR .6s cubic-bezier(.2,.8,.2,1) both}.ho-im.in.l{animation:hoInL .6s cubic-bezier(.2,.8,.2,1) both}
.ho-im.out.l{animation:hoOutL .6s cubic-bezier(.2,.8,.2,1) both}.ho-im.out.r{animation:hoOutR .6s cubic-bezier(.2,.8,.2,1) both}
.ho-z{position:absolute;z-index:2;left:50%;bottom:26px;display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:999px;background:rgba(255,255,255,.96);color:var(--ink);font-size:13px;font-weight:650;white-space:nowrap;opacity:0;transform:translate(-50%,6px);transition:opacity .2s,transform .2s;box-shadow:0 10px 24px -12px rgba(0,0,0,.55)}
.ho-z svg{width:14px;height:14px}
.ho-ph:hover .ho-z,.ho-ph:focus-visible .ho-z{opacity:1;transform:translate(-50%,0)}
.ho-card [hidden]{display:none!important}
.ho-card{display:flex;flex-direction:column;min-width:0;box-sizing:border-box;padding:18px 20px 0;border:1px solid var(--line);border-radius:20px;background:#fff;box-shadow:0 30px 60px -44px rgba(15,23,42,.45)}
.ho-ch{display:flex;align-items:center;justify-content:space-between;gap:10px}
.ho-fn{display:flex;align-items:center;gap:9px;min-width:0;margin:0;font-size:11.5px;font-weight:700;letter-spacing:.11em;text-transform:uppercase;color:var(--tl);white-space:nowrap}
.ho-fn i{display:grid;place-items:center;width:28px;height:28px;border-radius:9px;background:var(--tint);box-shadow:inset 0 0 0 1px #ccfbf1}
.ho-fn svg{width:15px;height:15px}
.ho-nav{display:flex;align-items:center;gap:4px;flex:none}
.ho-ct{min-width:40px;text-align:center;font-size:12.5px;font-weight:600;color:var(--mut);font-variant-numeric:tabular-nums}
.ho-ar{display:grid;place-items:center;width:30px;height:30px;padding:0;border:0;border-radius:50%;background:#fff;color:#334155;cursor:pointer;box-shadow:inset 0 0 0 1px var(--line);transition:color .15s,box-shadow .15s}
.ho-ar:hover{color:var(--tl);box-shadow:inset 0 0 0 1.5px var(--tl)}.ho-ar svg{width:16px;height:16px}
.ho-ar:focus-visible{outline:2px solid var(--tl);outline-offset:2px}
.ho-tt{margin-top:14px;animation:hoTxt .45s ease both}
.ho-ft{margin:0;font-size:20px;font-weight:700;line-height:1.25;letter-spacing:-.02em;color:var(--ink)}
.ho-fd{margin:6px 0 0;min-height:3em;font-size:13.5px;line-height:1.5;color:#475569;text-wrap:pretty}
.ho-pr{position:relative;height:3px;margin:14px 0 4px;border-radius:3px;background:#eef2f6;overflow:hidden}
.ho-bar{position:absolute;inset:0;border-radius:3px;transform-origin:0 50%;background:linear-gradient(90deg,var(--tl2),var(--tl));animation:hoBar var(--t) linear both}
.paused .ho-bar{animation-play-state:paused}
.ho-rows{flex:1;display:flex;flex-direction:column;margin:0;padding:0;list-style:none;animation:hoTxt .45s ease both}
.ho-rows li{flex:1;display:flex;align-items:center;gap:13px;min-height:54px;border-bottom:1px solid #eef2f6}
.ho-rows li:last-child{border-bottom:0}
.ho-rows i{flex:none;display:grid;place-items:center;width:36px;height:36px;border-radius:11px;background:var(--tint);color:var(--tl);box-shadow:inset 0 0 0 1px #ccfbf1}
.ho-rows i svg{width:18px;height:18px}
.ho-rows span{min-width:0}
.ho-rows b{display:block;font-size:14.5px;font-weight:650;line-height:1.25;color:var(--ink)}
.ho-rows small{display:block;margin-top:2px;font-size:13px;line-height:1.3;color:var(--mut)}
.ho-demo{display:flex;align-items:center;gap:10px;margin:0 -20px;padding:12px 20px 14px;border-top:1px solid #eef2f6;color:var(--tl);font-size:14px;font-weight:650;text-decoration:none;border-radius:0 0 20px 20px}
.ho-demo i{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:var(--tint);box-shadow:inset 0 0 0 1.5px #99f6e4}
.ho-demo svg{width:12px;height:12px;margin-left:2px}
.ho-demo:hover{background:#f8fafc}
.ho-demo:focus-visible{outline:2px solid var(--tl);outline-offset:-2px}
@keyframes hoInR{from{transform:translateX(100%)}to{transform:none}}
@keyframes hoInL{from{transform:translateX(-100%)}to{transform:none}}
@keyframes hoOutL{from{transform:none;opacity:1}to{transform:translateX(-32%);opacity:.3}}
@keyframes hoOutR{from{transform:none;opacity:1}to{transform:translateX(32%);opacity:.3}}
@keyframes hoTxt{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}
@keyframes hoBar{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes hoFade{from{opacity:0}to{opacity:1}}
@keyframes hoPulse{0%{box-shadow:0 0 0 0 rgba(20,184,166,.7)}70%{box-shadow:0 0 0 14px rgba(20,184,166,0)}100%{box-shadow:0 0 0 0 rgba(20,184,166,0)}}
@keyframes hoGrow{0%,100%{transform:scale(1)}18%{transform:scale(1.16)}36%{transform:scale(1)}}
@media (max-width:1279px){.ho-strip ul{grid-template-columns:repeat(4,minmax(0,1fr));row-gap:14px;justify-content:stretch}.ho-strip li:nth-child(4n+1){padding-left:0;border-left:0}.ho-in{grid-template-columns:minmax(0,1fr) var(--pw);grid-template-areas:"l art" "card art";row-gap:26px;justify-content:stretch}.ho-card{align-self:start;max-width:440px}}
.ho.m .ho-in{display:block;padding:18px max(16px,env(safe-area-inset-right,0px)) 28px max(16px,env(safe-area-inset-left,0px))}
.ho.m .ho-top{text-align:center}
.ho.m .ho-kr{justify-content:center}
.ho.m .ho-k{font-size:11.5px}
.ho.m .ho-h{margin-top:10px;font-size:clamp(23px,6.85vw,36px);line-height:1.15}
.ho.m .ho-sub{margin:12px auto 0;max-width:30em;font-size:14.5px;line-height:1.55}
.ho.m .ho-art{display:flex;justify-content:center;margin-top:22px;--pw:min(60vw,280px)}
.ho.m .ho-ph{cursor:pointer}
.ho.m .ho-z{opacity:1;transform:translate(-50%,0);bottom:18px;padding:6px 11px;font-size:12px}
.ho.m .ho-card{max-width:440px;margin:22px auto 0;padding:15px 16px 0}
.ho.m .ho-demo{margin:0 -16px;padding:12px 16px 13px}
.ho.m .ho-ft{font-size:18.5px}
.ho.m .ho-rows li{min-height:52px}
.ho.m .ho-cta{display:flex;flex-direction:column;align-items:stretch;gap:14px;max-width:440px;margin:24px auto 0}
.ho.m .ho-btn{justify-content:center}
.ho.m .ho-me{align-self:center}
.ho.m .ho-story{max-width:440px;margin:22px auto 0}
.ho.m .ho-strip ul{grid-template-columns:repeat(2,minmax(0,1fr));row-gap:14px;padding:16px max(16px,env(safe-area-inset-right,0px)) 16px max(16px,env(safe-area-inset-left,0px))}
.ho.m .ho-strip li{padding:0 0 0 14px}
.ho.m .ho-strip li:nth-child(odd){padding-left:0;border-left:0}
.ho.m .ho-strip li>svg{margin:0 -6px}
.ho.m .ho-sw,.ho.m .ho-st{height:auto}.ho.m .ho-sv{height:auto;aspect-ratio:980/395;padding:8px 10px 2px}
.ho.m .ho-scap{padding:10px 12px 11px}
@media (prefers-reduced-motion:reduce){.ho *,.ho *::before,.ho *::after{animation:none!important;transition:none!important}.ho-bar{transform:scaleX(0)}}
`
