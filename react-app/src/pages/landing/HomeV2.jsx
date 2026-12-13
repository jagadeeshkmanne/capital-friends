import { useEffect, useRef, useState } from 'react'
import {
  PieChart, Activity, Target, Umbrella, Users, Lock, Wallet, FileUp, TrendingDown, TrendingUp, CalendarRange, ScanSearch,
  Scale, PiggyBank, Shield, Layers, Banknote, Landmark, Mail, LifeBuoy, HardDrive, KeyRound, Code2, Check, X, ArrowRight,
  Sparkles, Linkedin, ShieldCheck, EyeOff, Repeat, CandlestickChart, Gem, RefreshCw, Bell, ListChecks, Award,
  GraduationCap, Calculator, Receipt, Coins, ChevronDown, Rocket, Star, ClipboardCheck, CalendarClock, Route, BellRing, SquareCheck, ShieldHalf,
  HandCoins, Globe, CalendarCheck, IndianRupee,
} from 'lucide-react'
import { StepSignIn, StepImport, StepSee, ART_CSS } from './LandingArt'
import { SceneDrive, SceneAll, SceneCas, SceneAlerts, SceneGoals, SceneFamily } from './StoryHero'

// The new home page, under the hero (at /new-home until it replaces the current one). The hero shows the app's screens;
// this part explains every module with the hero's drawn, moving scenes and the app's real screens:
//   1. A tour, module by module (family and privacy first): a scene and/or real screens, and four things only this app does
//   2. Capital Friends against most apps, module by module
//   3. Start in three steps
//   4. Who makes it
// The screens show a made-up family (the Vermas).

const SCREEN = (k) => `/landing/app/${k}.webp`

export const TOUR = [
  { k: 'family', c: '#e11d48', icon: Users, name: 'Family', title: 'Nobody in your family is left in the dark', href: '/family-financial-blueprint-email/',
    scene: SceneFamily, screens: ['home'], items: [
      { icon: Users, t: 'Every member in one place', d: "Each member's funds, stocks, FDs, EPF, gold and loans, and the family total.", no: "one person's money" },
      { icon: Mail, t: 'An email for your family', d: 'A regular summary of where every rupee, policy and nominee is.', no: 'nothing your family can read' },
      { icon: LifeBuoy, t: 'In an emergency', d: 'Whom to call, where the papers are, and the steps to claim.', no: 'nothing for this' },
      { icon: ShieldCheck, t: 'Insurance that is enough', d: 'Every policy with its nominee, and a check that the cover is enough.', no: 'a list of policies' },
      { icon: ClipboardCheck, t: 'A financial health check', d: 'Seven questions: insurance, emergency fund, nominees and a Will.', no: 'nothing like it' },
      { icon: CalendarClock, t: 'Reminders that reach you', d: 'SIP dates, insurance renewals and goal updates, by email.', no: 'you remember it all' },
    ] },
  { k: 'private', c: '#0d9488', icon: Lock, name: 'Private', title: 'Your money stays in your own Google Drive', href: '/your-data-in-your-google-drive/',
    scene: SceneDrive, screens: [], items: [
      { icon: HardDrive, t: 'Your Drive, your sheet', d: 'Everything lives in one Google Sheet you own. There is no Capital Friends server.', no: 'your data on their servers' },
      { icon: KeyRound, t: 'No bank logins', d: 'You upload statements. The app never asks for a password.', no: 'bank or broker access' },
      { icon: EyeOff, t: 'Hide amounts in one tap', d: 'Amounts and personal numbers hidden when someone can see your screen.', no: 'always on show' },
      { icon: Code2, t: 'Free and open source', d: 'Free for every family, no ads, and the code is open for anyone to check.', no: 'closed code, paid plans' },
    ] },
  { k: 'mf', c: '#7c3aed', icon: PieChart, name: 'Mutual funds', title: 'Every fund, every member, the right numbers', href: '/mutual-fund-portfolio-tracker/',
    scene: SceneCas, screens: ['mf-summary'], items: [
      { icon: FileUp, t: 'Every fund from one PDF', d: "Each member's CAMS statement brings every SIP, switch and sale with its date.", no: 'type each SIP' },
      { icon: Wallet, t: 'Money you really put in', d: 'Every rupee in, minus what came out, so profit you booked still counts.', no: "only today's holdings" },
      { icon: HandCoins, t: 'Profit, three ways', d: 'Total, unrealised on units you hold, and realised when sold, with XIRR.', no: 'one profit number' },
      { icon: Repeat, t: 'Your SIPs, found for you', d: 'Every running SIP and its amount, read from your statement.', no: 'SIPs typed by hand' },
      { icon: ScanSearch, t: 'Look inside every fund', d: 'The real equity, debt and gold split, market caps, sectors and overlap.', no: 'the category name' },
      { icon: CalendarCheck, t: 'Fund data, every month', d: "Each fund's holdings from its latest monthly disclosure, refreshed for you.", no: 'an old factsheet' },
    ] },
  { k: 'assets', c: '#2563eb', icon: Coins, name: 'Everything you own', title: 'Everything your family owns, in one number', href: '/track-fd-ppf-epf-gold-property/',
    scene: SceneAll, screens: ['home'], items: [
      { icon: CandlestickChart, t: 'Stocks, with real profit', d: 'Trades from Zerodha, Groww or ICICI Direct: unrealised, realised and total profit.', no: "today's value only" },
      { icon: Globe, t: 'Indian and foreign stocks', d: 'From a broker file or CDSL statement; US stocks shown in rupees.', no: 'one broker at a time' },
      { icon: Gem, t: 'Gold and silver by weight', d: "Grams at today's rate, so the value keeps itself current.", no: 'a value you type' },
      { icon: Landmark, t: 'FDs, EPF, PPF, NPS, property', d: 'With maturity dates, all counted in the family total.', no: 'spread across apps' },
      { icon: Banknote, t: 'Loans taken off', d: 'Every loan with its EMI and months left, so the total is what you really own.', no: 'loans left out' },
      { icon: RefreshCw, t: 'Prices that update themselves', d: 'Fund NAVs every day, stock prices from Google Finance, gold and silver at today\'s rate.', no: 'manual updates' },
    ] },
  { k: 'alerts', c: '#db2777', icon: Bell, name: 'Alerts', title: 'Told what to do, the day it matters', href: '/portfolio-rebalancing/',
    scene: SceneAlerts, screens: ['rebalance'], items: [
      { icon: TrendingDown, t: 'Funds below their high', d: 'Each fund against its own all-time high, with an email at 5% and 10% below.', no: "today's NAV only" },
      { icon: Scale, t: 'Rebalance, three ways', d: 'Change your SIPs, add a lump sum, or sell and buy: the exact funds and units for each.', no: 'the maths is yours' },
      { icon: Bell, t: 'Drift alerts', d: 'When a portfolio moves away from your target split, you hear about it.', no: 'you check yourself' },
      { icon: ListChecks, t: "This month's to-do", d: 'One list: switches, SIP changes, renewals and goal moves.', no: 'nothing' },
      { icon: IndianRupee, t: 'Need money? What to take out', d: 'Which fund or FD to take out first, how many units, and the tax it costs.', no: 'you guess' },
    ] },
  { k: 'perf', c: '#059669', icon: Activity, name: 'Performance', isNew: true, title: 'How good are your funds, really?', href: '/mutual-fund-nav/',
    screens: ['performance', 'mf-summary'], items: [
      { icon: TrendingUp, t: 'Against the index', d: 'Your own NAV against Nifty 50, Nifty 500, Midcap 150 and Smallcap 250.', no: 'your return, alone' },
      { icon: CalendarRange, t: 'Rolling returns', d: 'Every 1 to 10-year stretch, worst to best, and how often you were ahead.', no: 'one start date' },
      { icon: Award, t: 'Best and worst years', d: 'Year by year, the highest NAV, the biggest fall and how fast it came back.', no: 'a single number' },
      { icon: Activity, t: "A NAV a SIP can't fake", d: 'New money buys units, so only the market moves your NAV.', no: 'SIPs look like returns' },
    ] },
  { k: 'goals', c: '#d97706', icon: Target, name: 'Goals', title: 'Goals that look after themselves', href: '/goal-based-investing/',
    scene: SceneGoals, screens: ['year-by-year'], items: [
      { icon: Route, t: 'A year-by-year plan', d: "Each goal's equity and debt for every year until its date, worked out for you.", no: 'a target and a date' },
      { icon: BellRing, t: 'De-risk alerts', d: 'When a goal nears, an alert with the exact fund and units to move to safety.', no: 'you remember to act' },
      { icon: Calculator, t: 'Behind? One amount for all', d: 'One lump sum, or one SIP a month, that puts every goal back on track.', no: 'guesswork' },
      { icon: GraduationCap, t: 'Goals paid over years', d: 'College fees over 4 years: later years stay invested longer, taken out year by year.', no: 'all needed at once' },
      { icon: PiggyBank, t: 'One pool for every goal', d: 'The money you set aside, shared across all goals and checked together.', no: 'each goal alone' },
      { icon: SquareCheck, t: 'Pick the money for goals', d: 'Tick which funds, FDs and stocks count. EPF, PPF and NPS stay for retirement.', no: 'everything counted twice' },
    ] },
  { k: 'ret', c: '#0891b2', icon: Umbrella, name: 'Retirement', title: 'Retirement money that lasts, with zero maths', href: '/retirement-bucket-strategy/',
    screens: ['buckets', 'need-money'], items: [
      { icon: Layers, t: 'Three buckets', d: 'Two years of spending kept safe, the next five steady, the rest growing.', no: 'one big number' },
      { icon: RefreshCw, t: 'Refills, worked out for you', d: 'When the market is up: which fund and how many units to move into the safe buckets.', no: 'you work it out' },
      { icon: Banknote, t: 'Withdrawals, worked out for you', d: 'What to take out, how much and how many units, and the tax it costs.', no: 'your guess' },
      { icon: ShieldHalf, t: 'A fall? Growth is not sold', d: 'In a fall, spending comes from the safe buckets, so growth funds are never sold low.', no: 'sell in a panic' },
      { icon: Landmark, t: 'EPF, PPF and NPS where they belong', d: 'They count for retirement only, as the safe part.', no: 'all in one pot' },
      { icon: Receipt, t: 'Your real spending', d: 'Monthly income and expenses, with EMIs, premiums and SIPs filled in.', no: 'an estimate' },
    ] },
]

/** A section title the way good themes do it: a small pill above, a big title with one phrase marked, a line under it. */
export function SectionHead({ icon, kicker, title, hl, sub, c = '#047857' }) {
  const Icon = icon || Sparkles
  const [a, b] = hl ? title.split(hl) : [title, '']
  return (
    <header className="hv-h" style={{ '--hc': c }}>
      <p className="hv-pill"><span aria-hidden="true"><Icon /></span>{kicker}</p>
      <h2>{a}{hl && <span className="hv-hl">{hl}<svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true"><path d="M3 9 C 50 2, 120 2, 197 7" /></svg></span>}{b}</h2>
      {sub && <p className="hv-s">{sub}</p>}
    </header>
  )
}

// whether an element has come on screen (once), so a scene plays when it is seen, not while the page loads
function useSeen(ref) {
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    const el = ref.current
    if (!el || seen) return undefined
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect() } }, { threshold: 0.25 })
    io.observe(el)
    return () => io.disconnect()
  }, [ref, seen])
  return seen
}

/* ── 1. the tour ── */
const STEP_MS = 9000
export function AppTour({ isMobile }) {
  const [i, setI] = useState(0)
  const [auto, setAuto] = useState(true)     // moves on by itself until someone picks a tab
  const [hold, setHold] = useState(false)    // the mouse is over it
  const ref = useRef(null)
  const seen = useSeen(ref)
  useEffect(() => {
    if (!auto || hold || !seen) return undefined
    const t = setTimeout(() => setI((x) => (x + 1) % TOUR.length), STEP_MS)
    return () => clearTimeout(t)
  }, [i, auto, hold, seen])
  const [more, setMore] = useState(false)   // a phone shows three things first, then "Show 3 more"
  const m = TOUR[i], Scene = m.scene, Icon = m.icon
  const pick = (k) => { setAuto(false); setMore(false); setI(k) }
  const items = isMobile && !more ? m.items.slice(0, 3) : m.items
  return (
    <section id="features" ref={ref} className={`hv-tour ${isMobile ? 'm' : ''}`} aria-labelledby="hv-tour-h">
      <div className="hv-in">
        <SectionHead kicker="Only in Capital Friends" title="What other apps don't do for your family" hl="your family" sub="Zero maths: the app tells you what to do, which fund, how much and how many units. Pick a part, or let it play." />
        <div className="hv-tabs" role="tablist" aria-label="Parts of the app">
          {TOUR.map((t, k) => {
            const TI = t.icon
            return (
              <button key={t.k} type="button" role="tab" aria-selected={k === i} className={k === i ? 'on' : undefined} style={{ '--c': t.c }} onClick={() => pick(k)}>
                <TI aria-hidden="true" />{t.name}{t.isNew && <em>New</em>}
                {k === i && auto && seen && <i className="hv-prog" style={{ animationDuration: `${STEP_MS}ms`, animationPlayState: hold ? 'paused' : 'running' }} aria-hidden="true" />}
              </button>
            )
          })}
        </div>
        <div key={m.k} className="hv-panel" role="tabpanel" aria-label={m.name} style={{ '--c': m.c }} onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}>
          <div className="hv-ph">
            <p className="hv-mk"><span aria-hidden="true"><Icon /></span>{m.name}</p>
            <h3>{m.title}</h3>
            <a className="hv-how" href={m.href}>How it works <ArrowRight aria-hidden="true" /></a>
          </div>
          <div className={`hv-stage${Scene ? ' sc' : ''}${m.screens.length ? ' ph' : ''}`} aria-hidden="true">
            <i className="hv-glow" />
            {Scene && <div className="hv-scene">{seen && <Scene />}</div>}
            {m.screens.length > 0 && (
              <div className={`hv-phones n${m.screens.length}`}>
                {m.screens.map((k, n) => <div key={k} className={`hv-phone p${n}`}><img src={SCREEN(k)} alt="" loading="lazy" width="540" height="1169" /></div>)}
              </div>
            )}
          </div>
          <ul className={`hv-feats n${m.items.length}`}>
            {items.map((it) => {
              const II = it.icon
              return (
                <li key={it.t}>
                  <span className="hv-ii" aria-hidden="true"><II /></span>
                  <span className="hv-ft"><b>{it.t}</b><span className="hv-d">{it.d}</span></span>
                  <span className="hv-ok" aria-label="Capital Friends does this"><Check aria-hidden="true" /></span>
                  <span className="hv-vs"><span className="hv-x"><X aria-hidden="true" />Most apps</span><span>{it.no}</span></span>
                </li>
              )
            })}
          </ul>
          {items.length < m.items.length && <button type="button" className="hv-more" onClick={() => { setAuto(false); setMore(true) }}>Show {m.items.length - items.length} more <ChevronDown aria-hidden="true" /></button>}
        </div>
      </div>
    </section>
  )
}

/* ── 2. against most apps, module by module ── */
export function Compare({ isMobile }) {
  const [open, setOpen] = useState(TOUR[0].k)
  return (
    <section className={`hv-cmp ${isMobile ? 'm' : ''}`} aria-labelledby="hv-cmp-h">
      <div className="hv-in">
        <SectionHead icon={Star} kicker="Side by side" title="Capital Friends and most apps" hl="Capital Friends" sub="Module by module: what you get here, and what most apps leave to you." />
        <div className="hv-cg">
          {TOUR.map((m) => {
            const MI = m.icon, shut = isMobile && open !== m.k
            return (
              <div key={m.k} className={`hv-cc${shut ? ' shut' : ''}`} style={{ '--c': m.c }}>
                <button type="button" className="hv-ch" onClick={() => isMobile && setOpen(shut ? m.k : '')} aria-expanded={!shut} tabIndex={isMobile ? 0 : -1}>
                  <span className="hv-cmi" aria-hidden="true"><MI /></span><b>{m.name}</b>
                  <span className="hv-cl"><i>Most apps</i><i className="cf">Capital Friends</i></span>
                  {isMobile && <ChevronDown className="hv-chev" aria-hidden="true" />}
                </button>
                {!shut && (
                  <ul>
                    {m.items.map((it) => (
                      <li key={it.t}><span>{it.t}</span><span className="no" aria-label="Most apps: no"><X /></span><span className="cf" aria-label="Capital Friends: yes"><Check /></span></li>
                    ))}
                  </ul>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

/* ── 3. start in three steps ── */
export function Steps({ signIn, GoogleIcon, isMobile }) {
  const steps = [
    { Art: StepSignIn, t: 'Sign in with Google', d: 'The app makes one Google Sheet in your own Drive. That is where everything lives.' },
    { Art: StepImport, t: 'Import your CAMS statement', d: 'One PDF per member brings every fund, SIP, switch and sale. Add FDs, EPF and gold in a minute.' },
    { Art: StepSee, t: "See your family's money", d: 'Net worth, goals, retirement and what to do this month, for every member.' },
  ]
  return (
    <section className={`hv-steps ${isMobile ? 'm' : ''}`} aria-labelledby="hv-steps-h">
      <div className="hv-in">
        <SectionHead icon={Rocket} kicker="Start in a few minutes" title="Three steps to your family's money in one place" hl="Three steps" />
        <ol className="hv-sg">
          {steps.map((st, n) => {
            const Art = st.Art
            return <li key={st.t}><div className="hv-sa"><Art /></div><span className="hv-sn">{n + 1}</span><b>{st.t}</b><p>{st.d}</p></li>
          })}
        </ol>
        {signIn && <div className="hv-cta"><button type="button" className="hv-btn" onClick={signIn}><span className="hv-g" aria-hidden="true">{GoogleIcon}</span>Sign in with Google<em>FREE</em></button></div>}
      </div>
    </section>
  )
}

/* ── 4. who makes it ── */
export function MadeBy({ isMobile, linkedin }) {
  const facts = [
    { icon: Code2, b: '17+ years', s: 'building software' },
    { icon: Users, b: 'Lead engineer', s: 'full-stack team' },
    { icon: TrendingUp, b: 'Investor too', s: 'for family goals' },
    { icon: Sparkles, b: 'Builds with AI', s: 'Claude Code, Copilot' },
  ]
  return (
    <section className={`hv-me ${isMobile ? 'm' : ''}`} aria-labelledby="hv-me-h">
      <div className="hv-in">
        <div className="hv-mecard">
          <img src="/about-me/jagadeesh-manne.jpg" alt="Jagadeesh Manne" width="132" height="132" loading="lazy" />
          <div className="hv-met">
            <p className="hv-pill"><span aria-hidden="true"><Users /></span>Made by a real person</p>
            <h2 id="hv-me-h">Jagadeesh Manne</h2>
            <p className="hv-role">Lead Software Engineer · Maker of Capital Friends</p>
            <p className="hv-story">From a B.Sc in science to lead engineer: self-taught, and still learning something new every week.</p>
            <blockquote>I built Capital Friends for my own family's money, and I share it free with every family.</blockquote>
            <ul className="hv-facts">
              {facts.map((f) => {
                const FI = f.icon
                return <li key={f.b}><span aria-hidden="true"><FI /></span><span><b>{f.b}</b><small>{f.s}</small></span></li>
              })}
            </ul>
            <div className="hv-meacts">
              <a className="hv-mea" href="/about-me/">About me <ArrowRight aria-hidden="true" /></a>
              {linkedin && <a className="hv-mel" href={linkedin} target="_blank" rel="noopener noreferrer"><Linkedin aria-hidden="true" />LinkedIn</a>}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

export const HV_CSS = ART_CSS + `
.hv-in{max-width:1180px;margin:0 auto}
/* section titles: a pill, a big title with one phrase marked, a line under it */
.hv-h{max-width:780px;margin:0 auto 26px;text-align:center}
.hv-pill{display:inline-flex;align-items:center;gap:8px;margin:0;padding:4px 13px 4px 4px;border-radius:999px;background:#ecfdf5;box-shadow:inset 0 0 0 1px #a7f3d0;font-size:13px;font-weight:700;color:#047857}
.hv-pill>span{display:grid;place-items:center;width:24px;height:24px;border-radius:50%;background:#10b981;color:#fff}.hv-pill svg{width:13px;height:13px}
.hv-h h2,.hv-met h2{margin:12px 0 10px;font-size:clamp(26px,2.6vw,40px);font-weight:800;line-height:1.12;letter-spacing:-.03em;color:#0b1120;text-wrap:balance}
.hv-hl{position:relative;white-space:nowrap;background:linear-gradient(90deg,#059669,#0d9488);-webkit-background-clip:text;background-clip:text;color:transparent}
.hv-hl svg{position:absolute;left:0;right:0;bottom:-8px;width:100%;height:12px;overflow:visible}
.hv-hl path{fill:none;stroke:#34d399;stroke-width:4;stroke-linecap:round;stroke-dasharray:240;stroke-dashoffset:240;animation:hvSwash 1.1s .3s ease-out forwards}
@keyframes hvSwash{to{stroke-dashoffset:0}}
.hv-s{margin:0;font-size:16.5px;line-height:1.5;color:#475569}

/* 1. the tour */
.hv-tour{scroll-margin-top:60px;padding:64px 24px 60px;background:radial-gradient(70% 50% at 50% 0%,#f0fdf4 0,#fff 70%);border-top:1px solid #e2e8f0;font-family:Inter,system-ui,sans-serif;color:#0b1120}
.hv-tabs{display:flex;justify-content:center;flex-wrap:wrap;gap:8px;margin:0 0 22px}
.hv-tabs button{position:relative;overflow:hidden;display:inline-flex;align-items:center;gap:8px;height:42px;padding:0 15px;border:1px solid #e2e8f0;border-radius:999px;background:#fff;color:#334155;font-family:inherit;font-size:14px;font-weight:650;cursor:pointer;transition:background .2s,color .2s,border-color .2s,box-shadow .2s}
.hv-tabs button svg{width:17px;height:17px;color:var(--c)}
.hv-tabs button:hover{border-color:var(--c)}
.hv-tabs button.on{background:var(--c);border-color:var(--c);color:#fff;box-shadow:0 12px 24px -14px var(--c)}
.hv-tabs button.on svg{color:#fff}
.hv-tabs button em{padding:1px 6px;border-radius:999px;background:#e11d48;color:#fff;font-size:9.5px;font-style:normal;font-weight:800;letter-spacing:.05em;text-transform:uppercase}
.hv-tabs button.on em{background:#fff;color:#e11d48}
.hv-tabs button:focus-visible{outline:2px solid var(--c);outline-offset:2px}
.hv-prog{position:absolute;left:0;bottom:0;height:3px;width:100%;background:rgba(255,255,255,.75);transform-origin:left;animation:hvProg linear both}
@keyframes hvProg{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.hv-panel{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;padding:22px 24px 24px;border-radius:28px;background:linear-gradient(160deg,color-mix(in srgb,var(--c) 8%,#fff) 0,#fff 55%);
  box-shadow:0 0 0 1px color-mix(in srgb,var(--c) 18%,#e2e8f0),0 30px 60px -44px rgba(15,23,42,.5);animation:hvIn .45s ease-out both}
@keyframes hvIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.hv-ph{display:flex;align-items:center;flex-wrap:wrap;gap:6px 16px}
.hv-mk{display:inline-flex;align-items:center;gap:8px;margin:0;font-size:13.5px;font-weight:700;color:var(--c)}
.hv-mk span{display:grid;place-items:center;width:28px;height:28px;border-radius:9px;background:var(--c);color:#fff}.hv-mk svg{width:15px;height:15px}
.hv-ph h3{flex:1;min-width:260px;margin:0;font-size:clamp(20px,1.9vw,26px);font-weight:800;letter-spacing:-.02em;line-height:1.2;color:#0b1120}
.hv-how{display:inline-flex;align-items:center;gap:6px;height:38px;padding:0 16px;border-radius:999px;background:var(--c);color:#fff;font-size:13.5px;font-weight:700;text-decoration:none;box-shadow:0 12px 24px -14px var(--c)}
.hv-how svg{width:14px;height:14px}
/* the picture: a moving scene, real screens, or both */
.hv-stage{position:relative;display:grid;align-items:center;justify-items:center;min-height:330px;border-radius:22px;background:#fff;box-shadow:inset 0 0 0 1px #eef2f7;overflow:hidden}
.hv-stage.sc.ph{grid-template-columns:minmax(0,1fr) 210px}
.hv-glow{position:absolute;inset:-30%;background:radial-gradient(40% 40% at 70% 50%,color-mix(in srgb,var(--c) 16%,transparent),transparent 70%);pointer-events:none}
.hv-scene{position:relative;width:100%;max-width:1000px;padding:6px 4px}
.hv-scene .st-svg{width:100%;height:auto;display:block}
.hv-phones{position:relative;display:flex;align-items:center;justify-content:center;gap:18px;padding:18px 0}
.hv-phone{width:176px;padding:7px;border-radius:30px;background:#0b1120;box-shadow:0 0 0 1px rgba(255,255,255,.08) inset,0 30px 50px -26px rgba(15,23,42,.6)}
.hv-phone img{display:block;width:100%;height:auto;border-radius:24px}
.hv-stage.sc.ph .hv-phone{width:170px;transform:rotate(3deg)}
.hv-phones.n2 .hv-phone.p0{transform:rotate(-3deg) translateY(6px)}.hv-phones.n2 .hv-phone.p1{transform:rotate(3deg) translateY(-6px)}
/* the four things */
.hv-feats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:0;padding:0;list-style:none}
.hv-feats.n6{grid-template-columns:repeat(3,minmax(0,1fr))}
.hv-feats li{display:flex;flex-direction:column;gap:5px;min-width:0;padding:14px 15px;border-radius:16px;background:#fff;box-shadow:0 0 0 1px #e6ebf2,0 14px 26px -24px rgba(15,23,42,.5)}
.hv-ii{display:grid;place-items:center;width:36px;height:36px;margin-bottom:4px;border-radius:11px;background:color-mix(in srgb,var(--c) 13%,#fff);color:var(--c)}.hv-ii svg{width:18px;height:18px}
.hv-feats b{font-size:15px;font-weight:750;color:#0b1120;line-height:1.3}
.hv-d{font-size:13.5px;line-height:1.5;color:#475569}
.hv-no{display:inline-flex;align-items:center;gap:5px;margin-top:auto;padding-top:7px;border-top:1px dashed #eef2f7;font-size:12px;color:#94a3b8}.hv-no svg{width:12px;height:12px;flex:none}
/* laptop: a whole part fits on one screen (tabs, the picture and every feature), and the tabs stay in view */
.hv-tour:not(.m) .hv-tabs{position:sticky;top:60px;z-index:20;margin:0 -24px 14px;padding:10px 24px;background:rgba(255,255,255,.9);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
.hv-tour:not(.m) .hv-panel{gap:14px;padding:18px 20px 20px}
.hv-tour:not(.m) .hv-ph h3{font-size:clamp(19px,1.75vw,24px)}
.hv-tour:not(.m) .hv-how{height:36px}
.hv-tour:not(.m) .hv-stage{height:clamp(196px,26vh,250px);min-height:0;grid-template-rows:minmax(0,1fr)}
.hv-tour:not(.m) .hv-scene{height:100%;max-width:none;padding:0;display:flex;align-items:center;justify-content:center}
.hv-tour:not(.m) .hv-scene .st-svg{height:100%;width:auto;max-width:100%}
.hv-tour:not(.m) .hv-phones{align-self:stretch;align-items:flex-start;height:100%;padding:16px 0 0;box-sizing:border-box;overflow:hidden;-webkit-mask-image:linear-gradient(#000 70%,transparent);mask-image:linear-gradient(#000 70%,transparent)}
.hv-tour:not(.m) .hv-phone{width:186px}
.hv-tour:not(.m) .hv-stage.sc.ph .hv-phone{width:166px}
.hv-tour:not(.m) .hv-feats{gap:10px}
.hv-feats.n5{grid-template-columns:repeat(6,minmax(0,1fr))}.hv-feats.n5 li{grid-column:span 2}.hv-feats.n5 li:nth-child(4){grid-column:2 / span 2}
.hv-feats li{position:relative;display:grid!important;grid-template-columns:38px minmax(0,1fr);grid-template-rows:auto 1fr auto;column-gap:12px;row-gap:10px;align-content:start;padding:14px 14px 12px!important;border-radius:16px;background:#fff;box-shadow:0 0 0 1px #e6ebf2,0 14px 26px -24px rgba(15,23,42,.45);transition:transform .2s,box-shadow .2s}
.hv-feats li:hover{transform:translateY(-2px);box-shadow:0 0 0 1px color-mix(in srgb,var(--c) 35%,#e6ebf2),0 18px 30px -22px color-mix(in srgb,var(--c) 60%,transparent)}
.hv-feats .hv-ii{grid-row:1 / span 2!important;width:38px!important;height:38px!important;margin:0!important;border-radius:12px;background:linear-gradient(135deg,var(--c),color-mix(in srgb,var(--c) 70%,#0b1120));color:#fff;box-shadow:0 8px 16px -10px var(--c)}
.hv-feats .hv-ii svg{width:19px;height:19px}
.hv-ft{grid-row:1 / span 2;min-width:0;padding-right:22px}
.hv-ft b{display:block;font-size:14.5px;font-weight:750;line-height:1.3;color:#0b1120}
.hv-ft .hv-d{display:block;margin-top:3px;font-size:13px;line-height:1.45;color:#475569}
.hv-ok{position:absolute;top:12px;right:12px;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:#10b981;color:#fff;box-shadow:0 0 0 3px #d1fae5}
.hv-ok svg{width:12px;height:12px;stroke-width:3}
.hv-vs{grid-column:1 / -1;display:flex;align-items:center;gap:8px;min-width:0;padding:6px 9px;border-radius:10px;background:#fff1f2;font-size:12.5px;line-height:1.3;color:#475569}
.hv-x{flex:none;display:inline-flex;align-items:center;gap:4px;padding:2px 7px 2px 5px;border-radius:999px;background:#ffe4e6;color:#be123c;font-size:10.5px;font-weight:800;letter-spacing:.05em;text-transform:uppercase}
.hv-x svg{width:11px;height:11px;stroke-width:3}

/* 2. against most apps */
.hv-cmp{padding:60px 24px;background:#f8fafc;font-family:Inter,system-ui,sans-serif}
.hv-cg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.hv-cc{border-radius:18px;background:#fff;box-shadow:0 0 0 1px #e2e8f0,0 18px 36px -32px rgba(15,23,42,.5);overflow:hidden}
.hv-ch{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:10px;width:100%;padding:12px 14px;border:0;border-bottom:1px solid #eef2f7;background:color-mix(in srgb,var(--c) 7%,#fff);font-family:inherit;text-align:left;cursor:default}
.hv-cmi{display:grid;place-items:center;width:30px;height:30px;border-radius:9px;background:var(--c);color:#fff}.hv-cmi svg{width:16px;height:16px}
.hv-ch b{font-size:15px;font-weight:750;color:#0b1120}
.hv-cl{display:grid;grid-template-columns:72px 104px;text-align:center}.hv-cl i{font-style:normal;font-size:11.5px;font-weight:700;color:#94a3b8}.hv-cl i.cf{color:#047857}
.hv-cc ul{margin:0;padding:0;list-style:none}
.hv-cc li{display:grid;grid-template-columns:minmax(0,1fr) 72px 104px;align-items:center;border-top:1px solid #f1f5f9}
.hv-cc li:first-child{border-top:0}
.hv-cc li>span:first-child{padding:10px 14px;font-size:14px;font-weight:600;color:#1e293b}
.hv-cc li .no,.hv-cc li .cf{display:grid;place-items:center;align-self:stretch}
.hv-cc li .cf{background:#f0fdf4}
.hv-cc li .no svg{width:16px;height:16px;color:#cbd5e1}
.hv-cc li .cf svg{width:20px;height:20px;padding:3px;border-radius:50%;background:#10b981;color:#fff}

/* 3. three steps */
.hv-steps{padding:60px 24px;background:#f0f7f5;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;font-family:Inter,system-ui,sans-serif}
.hv-sg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;margin:0;padding:0;list-style:none}
.hv-sg li{position:relative;padding:18px 20px 22px;border-radius:22px;background:#fff;box-shadow:0 0 0 1px #e1e9e6,0 18px 36px -30px rgba(15,23,42,.35)}
.hv-sa{max-width:260px;margin:0 auto 6px}
.hv-sn{display:grid;place-items:center;width:30px;height:30px;margin-bottom:8px;border-radius:50%;background:#0b1120;color:#fff;font-size:14px;font-weight:800}
.hv-sg b{display:block;font-size:17px;font-weight:750;color:#0b1120}.hv-sg p{margin:4px 0 0;font-size:14.5px;line-height:1.5;color:#475569}
.hv-cta{display:flex;justify-content:center;margin-top:26px}
.hv-btn{display:inline-flex;align-items:center;gap:10px;height:52px;padding:0 8px 0 7px;border:0;border-radius:999px;background:#0b1120;color:#fff;font-family:inherit;font-size:15.5px;font-weight:700;cursor:pointer;box-shadow:0 14px 28px -14px rgba(11,17,32,.65);transition:transform .15s}
.hv-btn:hover{transform:translateY(-1px)}.hv-btn:focus-visible{outline:2px solid #10b981;outline-offset:3px}
.hv-btn .hv-g{display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:#fff}
.hv-btn em{margin-left:2px;padding:4px 10px;border-radius:999px;background:#10b981;color:#fff;font-size:11px;font-style:normal;font-weight:800;letter-spacing:.08em}

/* 4. who makes it */
.hv-me{padding:56px 24px 64px;background:#f3f3fa;font-family:Inter,system-ui,sans-serif}
.hv-mecard{display:grid;grid-template-columns:auto minmax(0,1fr);gap:32px;align-items:center;max-width:920px;margin:0 auto;padding:30px 34px;border-radius:28px;
  background:radial-gradient(120% 140% at 0% 0%,#ecfdf5 0,#fff 55%);box-shadow:0 0 0 1px #d1fae5,0 30px 60px -44px rgba(15,23,42,.5)}
.hv-mecard>img{width:150px;height:150px;border-radius:50%;object-fit:cover;box-shadow:0 0 0 5px #fff,0 0 0 8px #a7f3d0,0 20px 40px -20px rgba(15,23,42,.6)}
.hv-met h2{margin:10px 0 2px}
.hv-role{margin:0;font-size:15px;font-weight:650;color:#047857}
.hv-story{margin:8px 0 0;font-size:15.5px;line-height:1.55;color:#0b1120;font-weight:500}
.hv-me.m .hv-story{font-size:14.5px}
.hv-met blockquote{margin:12px 0 16px;padding:0 0 0 14px;border-left:3px solid #10b981;font-size:16px;line-height:1.5;color:#334155;font-style:italic}
.hv-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:0;padding:0;list-style:none}
.hv-facts li{display:flex;align-items:center;gap:9px;min-height:54px;box-sizing:border-box;padding:10px 11px;border-radius:14px;background:#fff;box-shadow:0 0 0 1px #e2e8f0}
.hv-facts li>span:last-child{min-width:0}
.hv-facts li>span:first-child{flex:none;display:grid;place-items:center;width:30px;height:30px;border-radius:9px;background:#ecfdf5;color:#047857}.hv-facts svg{width:15px;height:15px}
.hv-facts b{display:block;font-size:13.5px;font-weight:750;color:#0b1120;line-height:1.25;white-space:nowrap}.hv-facts small{display:block;margin-top:2px;font-size:11.5px;line-height:1.3;color:#64748b;white-space:nowrap}
.hv-meacts{display:flex;flex-wrap:wrap;gap:10px;margin-top:16px}
.hv-mea,.hv-mel{display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 16px;border-radius:999px;font-size:14px;font-weight:700;text-decoration:none}
.hv-mea{background:#0b1120;color:#fff}.hv-mel{background:#fff;color:#0a66c2;box-shadow:0 0 0 1px #e2e8f0}
.hv-mea svg,.hv-mel svg{width:15px;height:15px}

/* a tablet */
@media (max-width:1100px){.hv-feats,.hv-feats.n6{grid-template-columns:repeat(2,minmax(0,1fr))}.hv-facts{grid-template-columns:repeat(2,minmax(0,1fr))}.hv-stage.sc.ph{grid-template-columns:minmax(0,1fr) 170px}.hv-stage.sc.ph .hv-phone{width:140px}}
@media (max-width:900px){.hv-cg{grid-template-columns:minmax(0,1fr)}}
@media (prefers-reduced-motion:reduce){.hv-hl path{animation:none;stroke-dashoffset:0}.hv-prog{display:none}.hv-panel{animation:none}}

/* a phone */
.hv-tour.m{padding:40px 16px 36px}.hv-cmp.m,.hv-steps.m,.hv-me.m{padding:40px 16px}
.m .hv-h{margin-bottom:18px}.m .hv-s{font-size:14.5px}
.hv-tour.m .hv-tabs{position:sticky;top:54px;z-index:20;flex-wrap:nowrap;justify-content:flex-start;overflow-x:auto;margin:0 -16px 12px;padding:8px 16px 8px;scrollbar-width:none;background:rgba(255,255,255,.92);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
.hv-tour.m .hv-tabs::-webkit-scrollbar{display:none}
.hv-tour.m .hv-tabs button{flex:none;height:38px;padding:0 13px;font-size:13.5px}
.hv-tour.m .hv-panel{padding:16px 14px 16px;border-radius:22px;gap:12px}
.hv-tour.m .hv-ph h3{min-width:0;font-size:20px;flex-basis:100%}
.hv-tour.m .hv-how{order:3;height:34px;font-size:13px}
.hv-tour.m .hv-stage{min-height:0}
.hv-tour.m .hv-stage.sc.ph{grid-template-columns:minmax(0,1fr)}
.hv-tour.m .hv-stage.sc .hv-phones{display:none}
.hv-tour.m .hv-scene{height:210px;overflow:hidden;padding:0}
.hv-tour.m .hv-scene .st-svg{height:100%;width:auto;max-width:none;animation:hvPan 9s ease-in-out infinite alternate}
@keyframes hvPan{0%,10%{transform:translateX(0)}90%,100%{transform:translateX(calc(-100% + 100vw - 60px))}}
.hv-tour.m .hv-phones{gap:10px;padding:14px 0}.hv-tour.m .hv-phone{width:128px;border-radius:22px;padding:5px}.hv-tour.m .hv-phone img{border-radius:18px}
.hv-tour.m .hv-feats,.hv-tour.m .hv-feats.n6{grid-template-columns:minmax(0,1fr);gap:8px}
.hv-tour.m .hv-feats li{grid-template-columns:34px minmax(0,1fr);row-gap:8px;padding:12px 12px 10px!important}
.hv-tour.m .hv-feats .hv-ii{width:34px!important;height:34px!important}.hv-tour.m .hv-ft b{font-size:14px}.hv-tour.m .hv-vs{font-size:12px}


.hv-more{justify-self:center;display:inline-flex;align-items:center;gap:6px;height:38px;padding:0 16px;border:1px dashed color-mix(in srgb,var(--c) 55%,#cbd5e1);border-radius:999px;background:#fff;color:var(--c);font-family:inherit;font-size:13.5px;font-weight:700;cursor:pointer}.hv-more svg{width:15px;height:15px}
.hv-cmp.m .hv-ch{cursor:pointer;grid-template-columns:auto minmax(0,1fr) auto auto}
.hv-cmp.m .hv-cc.shut .hv-cl{display:none}
.hv-cmp.m .hv-cl,.hv-cmp.m .hv-cc li{grid-template-columns:52px 74px}
.hv-cmp.m .hv-cc li{grid-template-columns:minmax(0,1fr) 52px 74px}
.hv-cmp.m .hv-cl i{font-size:10.5px}
.hv-cmp.m .hv-chev{width:18px;height:18px;color:#64748b;transition:transform .2s}.hv-cmp.m .hv-cc:not(.shut) .hv-chev{transform:rotate(180deg)}
.hv-cmp.m .hv-cc li>span:first-child{font-size:13.5px;padding:9px 12px}
.hv-cmp.m .hv-cg{gap:10px}
.hv-steps.m .hv-sg{grid-template-columns:minmax(0,1fr);gap:12px}
.hv-steps.m .hv-sg li{display:grid;grid-template-columns:110px minmax(0,1fr);column-gap:12px;align-items:center;padding:12px 14px}
.hv-steps.m .hv-sa{grid-row:span 3;margin:0;max-width:none}
.hv-steps.m .hv-sn{width:24px;height:24px;font-size:12px;margin:0 0 4px}
.hv-steps.m .hv-sg b{font-size:15.5px}.hv-steps.m .hv-sg p{font-size:13.5px}
.hv-me.m .hv-mecard{grid-template-columns:minmax(0,1fr);justify-items:center;text-align:center;gap:14px;padding:24px 18px}
.hv-me.m .hv-mecard>img{width:116px;height:116px}
.hv-me.m blockquote{border-left:0;padding:0;font-size:15px}
.hv-me.m .hv-facts{grid-template-columns:repeat(2,minmax(0,1fr));text-align:left}
@media (max-width:420px){.hv-me .hv-facts,.hv-me.m .hv-facts{grid-template-columns:minmax(0,1fr)}}
.hv-me.m .hv-meacts{justify-content:center}
`
