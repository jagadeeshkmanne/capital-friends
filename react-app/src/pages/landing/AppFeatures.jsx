import { useState } from 'react'
import {
  PieChart, Activity, Target, Umbrella, Users, Lock, Wallet, FileUp, TrendingDown, TrendingUp, CalendarRange, ScanSearch,
  Scale, PiggyBank, Shield, Layers, Banknote, Landmark, Mail, LifeBuoy, HardDrive, KeyRound, Code2, Check, X, ArrowRight,
} from 'lucide-react'
import { MODULES, FEATURE_GUIDE } from './featureList'

// Under the hero: what Capital Friends does that most apps don't, module by module. Each card says what most apps show
// and what this one does instead. A laptop shows every module as a row (its name, then three cards); a phone shows one
// module at a time, picked with tabs. Under it, every other feature as small chips that open their guide.

const ROWS = [
  { k: 'mf', c: '#7c3aed', icon: PieChart, name: 'Mutual funds', short: 'Funds', tag: 'The right numbers, for every member', href: '/mutual-fund-portfolio-tracker/', items: [
    { icon: Wallet, t: 'Money you really put in', no: 'only the cost of what you hold today', yes: 'every rupee put in, minus what came out, so booked profit still counts' },
    { icon: FileUp, t: 'Every fund from one PDF', no: 'type each SIP, or link your bank or broker', yes: "upload each member's CAMS statement: every SIP, switch and sale comes in" },
    { icon: TrendingDown, t: 'Funds below their high', no: "today's NAV and your gain", yes: 'each fund against its own all-time high, with an email when it is 5% below' },
  ] },
  { k: 'perf', c: '#059669', icon: Activity, name: 'Performance', short: 'Performance', tag: 'How good your choices really are', href: '/mutual-fund-nav/', items: [
    { icon: TrendingUp, t: 'Your funds against the index', badge: 'New', no: 'your return, on its own', yes: 'your own NAV against Nifty 50, Nifty 500, Midcap 150 and Smallcap 250' },
    { icon: CalendarRange, t: 'Rolling returns', no: 'one return, from one start date', yes: 'every 1 to 10-year stretch, worst to best, against each index' },
    { icon: ScanSearch, t: 'Look inside every fund', no: "the fund's category name", yes: 'the real equity, debt and gold split, market caps and overlap, even in a fund of funds' },
  ] },
  { k: 'goals', c: '#d97706', icon: Target, name: 'Goals and rebalance', short: 'Goals', tag: 'What to do, not just where you are', href: '/goal-based-investing/', items: [
    { icon: Scale, t: 'Rebalance without maths', no: 'show your mix; the maths is yours', yes: 'the exact fund and units to switch, or the SIP to change' },
    { icon: PiggyBank, t: 'One pool for every goal', no: 'each goal on its own', yes: 'the money you set aside, shared across all goals and checked together' },
    { icon: Shield, t: 'Goals that move to safety', no: 'a target amount and a date', yes: 'equity comes down year by year, with an alert and the exact switch when it is time' },
  ] },
  { k: 'ret', c: '#0891b2', icon: Umbrella, name: 'Retirement and withdrawals', short: 'Retirement', tag: 'Money that lasts, taken out wisely', href: '/retirement-bucket-strategy/', items: [
    { icon: Layers, t: 'Three retirement buckets', no: 'one big retirement number', yes: '2 years of spending kept safe, refilled from growth when the market is up' },
    { icon: Banknote, t: 'Need money? Sell the right thing', no: 'the choice of what to sell is yours', yes: "what to take out first, in what order, and the tax it costs, based on today's market" },
    { icon: Landmark, t: 'EPF, PPF and NPS where they belong', no: 'all savings in one pot', yes: 'they count for retirement only, as safe money' },
  ] },
  { k: 'family', c: '#e11d48', icon: Users, name: 'Family', short: 'Family', tag: 'Nobody is left in the dark', href: '/family-financial-blueprint-email/', items: [
    { icon: Users, t: 'Your whole family in one place', no: "one person's money", yes: "every member's funds, stocks, FDs, EPF, gold and loans, and the family total" },
    { icon: Mail, t: 'An email for your family', no: 'nothing your family can read', yes: 'a regular summary of where every rupee, policy and nominee is' },
    { icon: LifeBuoy, t: 'In an emergency', no: 'nothing for this', yes: 'whom to call, where the papers are, and the steps to claim' },
  ] },
  { k: 'private', c: '#0d9488', icon: Lock, name: 'Private and free', short: 'Private', tag: 'Your data stays yours', href: '/your-data-in-your-google-drive/', items: [
    { icon: HardDrive, t: 'Your Drive, your sheet', no: 'your data on their servers', yes: 'one Google Sheet in your own Drive; no Capital Friends server' },
    { icon: KeyRound, t: 'No bank logins', no: 'ask for bank or broker access', yes: 'you upload statements; no password, ever' },
    { icon: Code2, t: 'Free and open source', no: 'closed code', yes: 'free for every family, and the code is open for anyone to check' },
  ] },
]

function Card({ it }) {
  const Icon = it.icon
  return (
    <li className="af-c">
      <h4><span className="af-ci" aria-hidden="true"><Icon /></span><span>{it.t}{it.badge && <em className="af-new">{it.badge}</em>}</span></h4>
      <p className="af-no"><X aria-hidden="true" /><span><i>Most apps</i>{it.no}</span></p>
      <p className="af-yes"><Check aria-hidden="true" /><span><i>Capital Friends</i>{it.yes}</span></p>
    </li>
  )
}

function Head({ r }) {
  const Icon = r.icon
  return (
    <div className="af-rh">
      <span className="af-ri" aria-hidden="true"><Icon /></span>
      <h3>{r.name}</h3>
      <p>{r.tag}</p>
      <a href={r.href}>How it works <ArrowRight aria-hidden="true" /></a>
    </div>
  )
}

export default function AppFeatures({ isMobile, signIn, GoogleIcon }) {
  const [tab, setTab] = useState(ROWS[0].k)
  const [more, setMore] = useState(false)   // a phone shows the first chips, then "+15 more"
  const rows = isMobile ? ROWS.filter((r) => r.k === tab) : ROWS
  const all = MODULES.flatMap((m) => m.items.map(([icon, title, text, badge]) => ({ icon, title, text, badge, c: m.c })))
  return (
    <section id="features" className={`af ${isMobile ? 'm' : ''}`} aria-labelledby="af-h">
      <style>{CSS}</style>
      <div className="af-in">
        <header className="af-h">
          <p className="af-k">Only in Capital Friends</p>
          <h2 id="af-h">What other apps don't do for you</h2>
          <p className="af-s">Every number is worked out for you: no spreadsheet, no maths.</p>
        </header>

        {isMobile && (
          <div className="af-tabs" role="tablist" aria-label="Modules">
            {ROWS.map((r) => {
              const Icon = r.icon
              return (
                <button key={r.k} type="button" role="tab" aria-selected={tab === r.k} className={tab === r.k ? 'on' : undefined} style={{ '--c': r.c }} onClick={() => setTab(r.k)}>
                  <Icon aria-hidden="true" />{r.short}
                </button>
              )
            })}
          </div>
        )}

        <div className="af-rows">
          {rows.map((r) => (
            <section key={r.k} className="af-r" style={{ '--c': r.c }} aria-label={r.name} role={isMobile ? 'tabpanel' : undefined}>
              <Head r={r} />
              <ul className="af-cs">{r.items.map((it) => <Card key={it.t} it={it} />)}</ul>
            </section>
          ))}
        </div>

        <h3 className="af-all">And everything else</h3>
        <ul className="af-chips">
          {(isMobile && !more ? all.slice(0, 8) : all).map((f) => {
            const FIcon = f.icon, href = FEATURE_GUIDE[f.title] || '/guides/'
            return (
              <li key={f.title} style={{ '--c': f.c }}>
                <a href={href} title={f.text} {...(href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                  <FIcon aria-hidden="true" />{f.title}{f.badge && <em className="af-new">{f.badge}</em>}
                </a>
              </li>
            )
          })}
          {isMobile && !more && all.length > 8 && <li><button type="button" className="af-mb" onClick={() => setMore(true)}>+{all.length - 8} more</button></li>}
        </ul>
        <p className="af-more"><a href="/guides/">Every feature, step by step: the guides →</a></p>
        {signIn && (
          <div className="af-cta">
            <button type="button" className="af-btn" onClick={signIn}>
              <span className="af-gi" aria-hidden="true">{GoogleIcon}</span>Start with Google<em>FREE</em>
            </button>
          </div>
        )}
      </div>
    </section>
  )
}

const CSS = `
.af{scroll-margin-top:60px;background:#f8fafc;border-top:1px solid #e2e8f0;padding:56px 24px 60px;font-family:Inter,system-ui,sans-serif;color:#0b1120}
.af-in{max-width:1200px;margin:0 auto}
.af-h{max-width:720px;margin:0 auto 30px;text-align:center}
.af-k{margin:0;font-size:13px;font-weight:600;letter-spacing:.02em;color:#047857}
.af-h h2{margin:6px 0 8px;font-size:clamp(24px,2.3vw,34px);font-weight:800;line-height:1.15;letter-spacing:-.025em;color:#0b1120;text-wrap:balance}
.af-s{margin:0;font-size:16px;line-height:1.5;color:#475569}

/* a module per row: its name on the left, three cards beside it, every card the same height */
.af-rows{display:grid;gap:14px}
.af-r{display:grid;grid-template-columns:230px repeat(3,minmax(0,1fr));gap:14px;align-items:stretch}
.af-rh{display:flex;flex-direction:column;align-items:flex-start;padding:16px 16px 14px;border-radius:18px;background:color-mix(in srgb,var(--c) 9%,#fff);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--c) 22%,#fff)}
.af-ri{display:grid;place-items:center;width:38px;height:38px;border-radius:12px;background:var(--c);color:#fff;box-shadow:0 10px 18px -10px var(--c)}
.af-ri svg{width:19px;height:19px}
.af-rh h3{margin:12px 0 3px;font-size:16.5px;font-weight:750;letter-spacing:-.01em;line-height:1.25;color:#0b1120}
.af-rh p{margin:0;font-size:13px;line-height:1.45;color:#475569}
.af-rh a{display:inline-flex;align-items:center;gap:4px;margin-top:auto;padding-top:12px;font-size:13px;font-weight:650;color:var(--c);text-decoration:none}
.af-rh a svg{width:13px;height:13px;transition:transform .2s}.af-rh a:hover svg{transform:translateX(3px)}
.af-cs{display:contents;margin:0;padding:0;list-style:none}
.af-c{display:flex;flex-direction:column;gap:9px;min-width:0;padding:15px 16px 14px;border-radius:18px;background:#fff;box-shadow:0 0 0 1px #e6ebf2,0 16px 30px -26px rgba(15,23,42,.5);transition:box-shadow .2s,transform .2s}
.af-c:hover{transform:translateY(-2px);box-shadow:0 0 0 1px color-mix(in srgb,var(--c) 45%,#e6ebf2),0 22px 34px -26px rgba(15,23,42,.55)}
.af-c h4{display:flex;align-items:center;gap:10px;margin:0;font-size:15px;font-weight:700;line-height:1.3;color:#0b1120}
.af-c h4>span:last-child{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
.af-ci{flex:none;display:grid;place-items:center;width:32px;height:32px;border-radius:10px;background:color-mix(in srgb,var(--c) 12%,#fff);color:var(--c)}
.af-ci svg{width:16px;height:16px}
.af-no,.af-yes{display:grid;grid-template-columns:16px minmax(0,1fr);gap:8px;margin:0;font-size:13px;line-height:1.45}
.af-no svg,.af-yes svg{width:15px;height:15px;margin-top:2px}
.af-no{color:#94a3b8}.af-no svg{color:#cbd5e1}
.af-yes{color:#1e293b}.af-yes svg{color:var(--c)}
.af-no i,.af-yes i{display:block;font-style:normal;font-size:10.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;margin-bottom:1px}
.af-no i{color:#94a3b8}.af-yes i{color:var(--c)}
.af-yes{margin-top:auto;padding-top:9px;border-top:1px dashed #e6ebf2}
.af-new{padding:2px 7px;border-radius:999px;background:#e11d48;color:#fff;font-size:10px;font-style:normal;font-weight:700;letter-spacing:.06em;text-transform:uppercase}

/* everything else: one cloud of chips */
.af-all{margin:40px 0 14px;text-align:center;font-size:18px;font-weight:750;letter-spacing:-.01em;color:#0b1120}
.af-chips{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;max-width:980px;margin:0 auto;padding:0;list-style:none}
.af-chips a{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:999px;background:#fff;box-shadow:0 0 0 1px #e2e8f0;color:#1e293b;font-size:13px;font-weight:550;text-decoration:none;transition:box-shadow .15s,color .15s}
.af-chips a:hover{box-shadow:0 0 0 1.5px var(--c);color:var(--c)}.af-chips a:focus-visible{outline:2px solid var(--c);outline-offset:2px}
.af-chips svg{width:14px;height:14px;color:var(--c)}
.af-chips .af-new{margin-left:2px;font-size:9px;padding:1px 5px}
.af-mb{padding:7px 12px;border:1px dashed #94a3b8;border-radius:999px;background:none;color:#334155;font-family:inherit;font-size:13px;font-weight:650;cursor:pointer}
.af-more{text-align:center;margin:18px 0 0}.af-more a{color:#047857;font-weight:600;text-decoration:none}.af-more a:hover{text-decoration:underline}
.af-cta{display:flex;justify-content:center;margin-top:24px}
.af-btn{display:inline-flex;align-items:center;gap:10px;height:48px;padding:0 8px 0 6px;border:0;border-radius:999px;background:#0b1120;color:#fff;font-family:inherit;font-size:15px;font-weight:600;cursor:pointer;box-shadow:0 10px 24px -12px rgba(11,17,32,.6);transition:transform .15s,background .15s}
.af-btn:hover{transform:translateY(-1px);background:#1e293b}
.af-btn:focus-visible{outline:2px solid #10b981;outline-offset:3px}
.af-btn .af-gi{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:50%;background:#fff}
.af-btn em{margin-left:2px;padding:4px 9px;border-radius:999px;background:#10b981;color:#fff;font-size:11px;font-style:normal;font-weight:800;letter-spacing:.08em}

/* a tablet: the module's name above its three cards */
@media (max-width:1100px){.af-r{grid-template-columns:repeat(3,minmax(0,1fr))}.af-rh{grid-column:1/-1;display:grid;grid-template-columns:auto minmax(0,1fr) auto;column-gap:12px;align-items:center;padding:12px 14px}
  .af-rh .af-ri{grid-row:span 2}.af-rh h3{margin:0}.af-rh p{grid-column:2}.af-rh a{grid-row:1/span 2;grid-column:3;margin:0;padding:0}}

/* a phone: one module at a time, picked with tabs; its cards one under the other */
.af.m{padding:34px 16px 40px}
.af.m .af-h{margin-bottom:16px}.af.m .af-s{font-size:14.5px}
.af-tabs{display:flex;gap:6px;overflow-x:auto;margin:0 -16px 12px;padding:2px 16px 4px;scrollbar-width:none}
.af-tabs::-webkit-scrollbar{display:none}
.af-tabs button{flex:none;display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 12px;border:1px solid #e2e8f0;border-radius:999px;background:#fff;color:#475569;font-family:inherit;font-size:13.5px;font-weight:600;cursor:pointer;white-space:nowrap}
.af-tabs button svg{width:15px;height:15px;color:var(--c)}
.af-tabs button.on{border-color:var(--c);background:var(--c);color:#fff}
.af-tabs button.on svg{color:#fff}
.af-tabs button:focus-visible{outline:2px solid var(--c);outline-offset:2px}
.af.m .af-r{grid-template-columns:minmax(0,1fr);gap:10px}
.af.m .af-rh{grid-template-columns:auto minmax(0,1fr) auto}
.af.m .af-rh a{font-size:12.5px}
.af.m .af-all{margin-top:28px}
.af.m .af-chips{justify-content:flex-start}
`
