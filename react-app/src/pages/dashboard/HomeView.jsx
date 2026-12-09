import { useLayoutEffect, useRef, useState } from 'react'
import { Wallet, Bell, ChartColumn, ChartNoAxesColumnIncreasing, Target, HandCoins, Banknote } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { readBudget } from '../../utils/budget'
import { useHasInvestments, useCanTakeOut } from '../../hooks/useBudget'
import { formatINR } from '../../data/familyData'
import { splitHouse, fundTitle, houseBadge } from '../../utils/fundLabel'
import { goalIcon, goalStatus } from '../../utils/goalStatus'
import ActionRow from '../../components/ActionRow'
import './home.css'

// Home, as in the live app but compact: Net Worth and Action Items across the top, then All-time high, Performance,
// Upcoming reminders and Goals (two to a row on a wide screen). Facts only: nothing here tells you to buy or sell.
// Each card sizes itself from its own width (container queries in home.css), so phone, tablet and laptop share one layout.

// a holding keeps the same colour for every family, by its kind
const KIND_HEX = [
  [/mutual/i, '#8b5cf6'], [/stock|share|equity|esop|rsu/i, '#818cf8'], [/real estate|property|land|plot|flat|house/i, '#f97316'],
  [/gold|sgb/i, '#fbbf24'], [/silver|commodit/i, '#2dd4bf'], [/epf|ppf|nps|provident|pension|gratuity/i, '#60a5fa'],
  [/\bfd\b|fixed|deposit|\brd\b|bond|nsc|ssy|debt|post office/i, '#34d399'], [/cash|saving|liquid/i, '#94a3b8'],
]
const SPARE = ['#f472b6', '#a3e635', '#e879f9', '#22d3ee', '#fb923c', '#c084fc']
const kindColor = (name, i) => (KIND_HEX.find(([re]) => re.test(name)) || [null, SPARE[i % SPARE.length]])[1]
const pageFor = (name) => (/^mutual funds$/i.test(name) ? '/investments/mutual-funds' : /^stocks$/i.test(name) ? '/investments/stocks' : '/investments/other')
const pctText = (p) => `${p > 0 && p < 1 ? p.toFixed(1) : Math.round(p)}%`
const money = (v) => `${v < 0 ? '−' : ''}${formatINR(Math.abs(v))}`
const signed = (v) => `${v >= 0 ? '+' : '−'}${formatINR(Math.abs(v))}`
const signedPct = (p) => `${p >= 0 ? '+' : '−'}${Math.abs(p).toFixed(1)}%`
// each family member keeps one colour (in the family's own order), for their initial on a portfolio
const PEOPLE = ['#60a5fa', '#a78bfa', '#34d399', '#fb923c', '#f472b6', '#2dd4bf', '#facc15', '#94a3b8']

// small pictures for a new family: a statement to import, a chart, a house and gold, a target
const THUMB = {
  mf: (
    <svg viewBox="0 0 72 72" aria-hidden="true"><rect width="72" height="72" rx="18" fill="#8b5cf6" fillOpacity=".16" /><path d="M22 12h19l11 11v33a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4V16a4 4 0 0 1 4-4Z" fill="#e2e8f0" /><path d="M41 12v8a3 3 0 0 0 3 3h8Z" fill="#94a3b8" /><rect x="23" y="20" width="12" height="3" rx="1.5" fill="#94a3b8" /><rect x="23" y="26" width="20" height="3" rx="1.5" fill="#cbd5e1" /><circle cx="34" cy="43" r="9" fill="#c4b5fd" /><path d="M34 43v-9a9 9 0 0 1 8.7 11.3Z" fill="#7c3aed" /><circle cx="52" cy="54" r="9.5" fill="#00b386" /><path d="M52 58.5V50m0 0-3.6 3.6M52 50l3.6 3.6" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
  ),
  st: (
    <svg viewBox="0 0 72 72" aria-hidden="true"><rect width="72" height="72" rx="18" fill="#818cf8" fillOpacity=".16" /><rect x="13" y="15" width="46" height="42" rx="7" fill="#e2e8f0" /><rect x="20" y="39" width="7" height="11" rx="2" fill="#a5b4fc" /><rect x="31" y="33" width="7" height="17" rx="2" fill="#818cf8" /><rect x="42" y="27" width="7" height="23" rx="2" fill="#6366f1" /><path d="M19 34l11-7 9 3 12-9" stroke="#00b386" strokeWidth="2.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /><circle cx="51" cy="21" r="3.2" fill="#00b386" /></svg>
  ),
  ot: (
    <svg viewBox="0 0 72 72" aria-hidden="true"><rect width="72" height="72" rx="18" fill="#fbbf24" fillOpacity=".15" /><path d="M15 33 28 22l13 11v21H15Z" fill="#fdba74" /><path d="M12 35 28 21l16 14" stroke="#f97316" strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round" /><rect x="24" y="42" width="8" height="12" rx="1.5" fill="#c2410c" /><path d="M40 50v4c0 2.2 4.5 4 10 4s10-1.8 10-4v-4" fill="#d97706" /><ellipse cx="50" cy="50" rx="10" ry="4" fill="#fbbf24" /><path d="M40 43v4c0 2.2 4.5 4 10 4s10-1.8 10-4v-4" fill="#d97706" /><ellipse cx="50" cy="43" rx="10" ry="4" fill="#fbbf24" /><path d="M40 36v4c0 2.2 4.5 4 10 4s10-1.8 10-4v-4" fill="#d97706" /><ellipse cx="50" cy="36" rx="10" ry="4" fill="#fde68a" /></svg>
  ),
  goal: (
    <svg viewBox="0 0 72 72" aria-hidden="true"><rect width="72" height="72" rx="18" fill="#f472b6" fillOpacity=".15" /><circle cx="33" cy="39" r="19" fill="#fbcfe8" /><circle cx="33" cy="39" r="13" fill="#f472b6" /><circle cx="33" cy="39" r="7" fill="#fbcfe8" /><circle cx="33" cy="39" r="2.8" fill="#be185d" /><path d="M34 38 53 19" stroke="#00b386" strokeWidth="3.2" strokeLinecap="round" /><path d="M48 15v6.5h6.5" stroke="#00b386" strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
  ),
}

// a kind of investment nobody is assumed to have: [picture, name, what to bring, action, page]
const ADD = [
  ['mf', 'Mutual funds', 'Your CAMS statement', 'Import', '/import'],
  ['st', 'Stocks', 'Trades from your broker', 'Import', '/investments/stocks/import-trades'],
  ['ot', 'Other investments', 'Gold, FD, property, EPF', 'Add', '/investments/other'],
]

// a card: title bar with an icon tile and a divider, then the body
function Card({ icon: Icon, title, sum, right, className = '', children }) {
  return (
    <section className={`hm-card${className ? ` ${className}` : ''}`}>
      <header className="hm-head">
        <h2 className="hm-title"><span className="hm-ic"><Icon /></span><span className="hm-tt">{title}{sum}</span></h2>
        {right}
      </header>
      {children}
    </section>
  )
}

// the donut: a thin gap between slices, and the net worth in the hole, shrunk to fit any amount
function Ring({ rows, label }) {
  const mid = useRef(null)
  useLayoutEffect(() => {
    const box = mid.current
    const b = box?.firstChild
    if (!b) return undefined
    const fit = () => {
      b.style.fontSize = ''
      const room = box.clientWidth - 10
      if (b.scrollWidth > room) b.style.fontSize = `${Math.max(11, (parseFloat(getComputedStyle(b).fontSize) * room) / b.scrollWidth).toFixed(1)}px`
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(box)
    return () => ro.disconnect()
  }, [label])
  const total = rows.reduce((s, r) => s + r.value, 0)
  let at = 0
  const stops = rows.map((r) => {
    const from = at
    at += (r.value / total) * 100
    const gap = at - from > 1.2 ? 0.45 : 0
    return `${r.color} ${from}% ${at - gap}%, var(--bg-card) ${at - gap}% ${at}%`
  })
  return (
    <div className="hm-dn">
      <div className="hm-pie" style={{ background: rows.length && total > 0 ? `conic-gradient(${stops.join(', ')})` : 'var(--hm-ring-empty)' }} />
      <div className="hm-mid" ref={mid}><b className="n">{label}</b></div>
    </div>
  )
}

function NetWorthCard({ data, mfXirr, navigate }) {
  const [view, setView] = useState('hold')
  const [adding, setAdding] = useState(false)
  const assets = data.totalAssets || 0
  const loans = data.totalLiabilities || 0
  const empty = !(data.allocByType || []).length
  const gainOf = (pl, invested, xirr) => {
    if (!(invested > 0)) return null
    const pct = (pl / invested) * 100
    const x = xirr != null && Number.isFinite(xirr) ? ` · XIRR ${(xirr * 100).toFixed(1)}%` : ''
    return { up: pl >= 0, long: `${signed(pl)} (${pct >= 0 ? '+' : '−'}${Math.abs(pct).toFixed(1)}%)${x}`, short: `${signed(pl)}${x}` }
  }
  const hold = (data.allocByType || []).map((r, i) => ({
    name: r.name, value: r.value, pct: r.pct, color: kindColor(r.name, i), page: pageFor(r.name),
    gain: /^mutual funds$/i.test(r.name) ? gainOf(data.mfPL, data.mfInvested, mfXirr) : /^stocks$/i.test(r.name) ? gainOf(data.stkPL, data.stkInvested, null) : null,
  }))
  const cls = (data.assetClassList || []).map((r) => ({ name: r.name, value: r.value, pct: r.pct, color: r.fill }))
  const byClass = view === 'cls' && cls.length > 0
  const rows = byClass ? cls : hold

  return (
    <div className="hm-nwbox">
      <Card icon={Wallet} title="Net Worth" className={empty ? 'is-empty' : ''}
        right={!empty && cls.length > 0 && (
          <div className="hm-seg" role="group" aria-label="Show the split by">
            <button type="button" aria-pressed={!byClass} onClick={() => setView('hold')}>Holdings</button>
            <button type="button" aria-pressed={byClass} onClick={() => setView('cls')}>Asset class</button>
          </div>
        )}>
        <div className="hm-split">
          <Ring rows={rows} label={money(data.netWorth || 0)} />
          <div className="hm-rows">
            {empty && <p className="hm-addhint">Add what you have. Skip what you don&apos;t.</p>}
            {rows.map((r) => {
              const inner = (
                <>
                  <i />
                  <span>{r.name}{r.gain && (
                    <><small className={`n long${r.gain.up ? '' : ' down'}`}>{r.gain.long}</small><small className={`n short${r.gain.up ? '' : ' down'}`}>{r.gain.short}</small></>
                  )}</span>
                  <b className="n">{formatINR(r.value)}</b>
                  <em className="n">{pctText(r.pct)}</em>
                </>
              )
              return byClass
                ? <div key={r.name} className="hm-r" style={{ '--c': r.color }}>{inner}</div>
                : <button type="button" key={r.name} className={`hm-r${r.gain ? ' sub' : ''}`} style={{ '--c': r.color }} onClick={() => navigate(r.page)}>{inner}</button>
            })}
            {loans > 0 && (
              <button type="button" className="hm-r loan" style={{ '--c': 'var(--hm-rose)' }} onClick={() => navigate('/accounts/loans')}>
                <i /><span>Loans ({(data.activeLiabilities || []).length})</span><b className="n">−{formatINR(loans)}</b>
                <em className="n">{pctText(assets > 0 ? (loans / assets) * 100 : 0)}</em>
              </button>
            )}
            {!byClass && (empty || adding) && ADD.map(([pic, name, what, verb, page]) => (
              <button type="button" key={name} className="hm-r add" onClick={() => navigate(page)}>
                <i className="hm-thumb">{THUMB[pic]}</i><span>{name}<small>{what}</small></span><u>{verb} ›</u>
              </button>
            ))}
            {!byClass && !empty && !adding && <button type="button" className="hm-addmore" onClick={() => setAdding(true)}>+ Add an investment</button>}
          </div>
        </div>
      </Card>
    </div>
  )
}

// Action Items: a lightly tinted card with the first three (most important first) and "View all".
// Each row opens where it is done. Hidden when nothing needs you (and for a new family, which has nothing yet).
function ActionCard({ items, navigate, onOpen }) {
  if (!items.length) return null
  const title = items.some((it) => it.kind !== 'alert') ? 'Action Items' : 'Alerts'
  return (
    <div className="hm-actbox">
      <section className="hm-acts" aria-label={title}>
        <div className="hm-ahead">
          <span className="hm-abell"><Bell /></span>
          <b className="hm-atitle">{title}<i className="hm-acnt n">{items.length}</i></b>
          <button type="button" className="hm-aall" onClick={() => navigate('/action-items')}>{items.length > 3 ? `View all ${items.length}` : 'View all'} ›</button>
        </div>
        <div className="ai-rows">
          {items.slice(0, 3).map((it) => <ActionRow key={it.key} item={it} onOpen={onOpen} />)}
        </div>
      </section>
    </div>
  )
}

// a row on the cards below: a round badge (a fund house's letters, or a person's initial), a name and one line,
// a value and a chip
function Row({ badge, square, title, sub, value, chip, tone, onClick }) {
  return (
    <button type="button" className={`hm-hr${value ? '' : ' nov'}`} onClick={onClick}>
      <span className={`hm-lg${square ? ' sq' : ''}`} style={{ '--c': badge.color }} aria-hidden="true">{badge.icon || badge.ab}</span>
      <span className="hm-ht"><b>{title}</b>{sub && <small className="n">{sub}</small>}</span>
      {value && <span className="hm-hv n">{value}</span>}
      <em className={`hm-ch n ${tone}`}>{chip}</em>
    </button>
  )
}
const fundBadge = (fundName) => houseBadge(splitHouse(fundName).house, fundTitle(fundName))

// All-time high: Below (funds 5% or more below their high) or Near (within 1.5% of it, debt funds left out), like
// Performance's switch: the first three, and "View all" when there are more
function AthCard({ below, near, onBelow, navigate }) {
  const [pick, setPick] = useState(null)
  const tab = pick || (below.length ? 'below' : 'near')
  const list = tab === 'below' ? below : near
  const sub = (f) => [splitHouse(f.fundName).house, f.portfolios > 1 ? `in ${f.portfolios} portfolios` : ''].filter(Boolean).join(' · ')
  const all = tab === 'below' ? onBelow : () => navigate('/investments/funds')
  return (
    <Card icon={ChartColumn} title="All-time high"
      right={(
        <div className="hm-seg" role="group" aria-label="Show funds">
          <button type="button" aria-pressed={tab === 'below'} onClick={() => setPick('below')}>Below<em className="n">{below.length}</em></button>
          <button type="button" aria-pressed={tab === 'near'} onClick={() => setPick('near')}>Near<em className="n">{near.length}</em></button>
        </div>
      )}>
      <div className="hm-hcb">
        {list.slice(0, 3).map((f) => (
          <Row key={f.fundName} badge={fundBadge(f.fundName)} title={fundTitle(f.fundName)} sub={sub(f)}
            chip={tab === 'near' && f.isAtATH ? 'At high' : `−${f.belowATHPct.toFixed(1)}%`} tone={tab === 'below' ? 'dn' : 'up'} onClick={all} />
        ))}
        {list.length === 0 && <p className="hm-none">{tab === 'below' ? 'No fund is 5% or more below its high.' : 'No fund is within 1.5% of its high.'}</p>}
        {list.length > 3 && <button type="button" className="hm-more" onClick={all}>View all {list.length} ›</button>}
      </div>
    </Card>
  )
}

// Performance: funds (5% or more up or down) or portfolios (in profit or in loss): the best three, and any in loss
function PerfCard({ funds, ports, navigate }) {
  const hasFunds = funds.up.length + funds.down.length > 0
  const [pick, setPick] = useState(null)
  const tab = pick || (hasFunds ? 'funds' : 'ports')
  const open = () => navigate('/investments/mutual-funds')
  const fundRow = (f, tone) => (
    <Row key={f.fundName} badge={fundBadge(f.fundName)} title={fundTitle(f.fundName)}
      sub={splitHouse(f.fundName).house || (f.portfolios || []).join(', ')}
      value={formatINR(f.currentValue)} chip={signedPct(f.plPct)} tone={tone} onClick={open} />
  )
  const portRow = (p, tone) => (
    <Row key={p.portfolioId} badge={{ ab: String(p.ownerName || p.portfolioName || '?').trim().charAt(0).toUpperCase(), color: PEOPLE[(p.ownerAt ?? 0) % PEOPLE.length] }}
      title={p.portfolioName} sub={[String(p.ownerName || '').trim().split(/\s+/)[0], p.platform].filter(Boolean).join(' · ')}
      value={formatINR(p.current)} chip={signedPct(p.plPct)} tone={tone} onClick={open} />
  )
  const list = tab === 'funds' ? funds : ports
  const row = tab === 'funds' ? fundRow : portRow
  return (
    <Card icon={ChartNoAxesColumnIncreasing} title="Performance"
      right={(
        <div className="hm-seg" role="group" aria-label="Show">
          <button type="button" aria-pressed={tab === 'funds'} onClick={() => setPick('funds')}>Funds</button>
          <button type="button" aria-pressed={tab === 'ports'} onClick={() => setPick('ports')}>Portfolios</button>
        </div>
      )}>
      <div className="hm-hcb">
        {list.up.length > 0 && <p className="hm-lab">Best returns</p>}
        {list.up.map((x) => row(x, 'up'))}
        {list.down.length > 0 && <p className="hm-lab">In loss</p>}
        {list.down.map((x) => row(x, 'dn'))}
        {list.down.length === 0 && <p className="hm-none">{tab === 'funds' ? 'No fund is down 5% or more.' : 'No portfolio is in loss.'}</p>}
      </div>
    </Card>
  )
}

// Upcoming reminders: the next 30 days (overdue ones are in Action Items)
function RemindersCard({ list, navigate }) {
  const day = (r) => new Date(r.dueDate).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
  return (
    <Card icon={Bell} title="Upcoming reminders" right={<button type="button" className="hm-link" onClick={() => navigate('/reminders')}>View all ›</button>}>
      <div className="hm-hcb">
        {list.map((r) => (
          <Row key={r.reminderId || `${r.title}-${r.dueDate}`} square badge={{ color: '#fbbf24', icon: <Bell /> }} title={r.title}
            sub={[day(r), r.description || r.familyMemberName].filter(Boolean).join(' · ')}
            chip={r.days <= 0 ? 'Today' : r.days === 1 ? 'Tomorrow' : `in ${r.days} days`} tone={r.days <= 7 ? 'soon' : 'later'}
            onClick={() => navigate('/reminders')} />
        ))}
      </div>
    </Card>
  )
}

// Goals: kept of target, the date, and a % chip (no bars). A goal that needs a step says which in a few words
// (the step itself is in Action Items); those come first. No goals yet: one line and "Add a goal".
function GoalsCard({ goals, steps, navigate }) {
  const stepOf = {}
  for (const s of steps || []) if (s.goal && (s.t === 'ready' || s.t === 'protect') && !stepOf[s.goal.goalId]) stepOf[s.goal.goalId] = s.t
  const rows = goals.map((p) => {
    const st = goalStatus(p)
    const tag = stepOf[p.goal.goalId] === 'ready' || st.due ? 'Date reached'
      : stepOf[p.goal.goalId] === 'protect' ? 'Make it safer'
        : st.tone === 'warn' && st.short > 0 ? `${formatINR(Math.round(st.short))} short` : ''
    const d = new Date(p.goal.targetDate)
    const ok = !Number.isNaN(d.getTime())
    return {
      p, tag, warn: st.tone === 'warn',
      pct: p.target > 0 ? Math.min(100, Math.round((p.has / p.target) * 100)) : 0,
      year: ok ? String(d.getFullYear()) : '',
      when: ok ? d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : '',
      left: st.retired ? 'retired' : p.years < 1 ? `${Math.max(1, Math.round(p.years * 12))} months left` : `${Math.round(p.years * 2) / 2} yrs left`,
    }
  })
  const need = rows.filter((r) => r.tag).length
  const shown = [...rows.filter((r) => r.tag), ...rows.filter((r) => !r.tag)].slice(0, 4)
  const kept = goals.reduce((s, p) => s + (p.has || 0), 0)
  return (
    <Card icon={Target} title="Goals" className={goals.length ? '' : 'is-empty'}
      sum={goals.length > 0 && <small className="hm-sum n">{formatINR(Math.round(kept))} kept · {need ? <b className="warn">{need} {need === 1 ? 'needs' : 'need'} a step</b> : <b>all on track</b>}</small>}
      right={goals.length > 0 && <button type="button" className="hm-link" onClick={() => navigate('/goals')}>{goals.length > 4 ? `View all ${goals.length}` : 'View'} ›</button>}>
      {goals.length > 0 ? (
        <div className="hm-glist">
          {shown.map(({ p, tag, warn, pct, year, when, left }) => {
            const t = tag && <em className="hm-gtag">{tag}</em>
            return (
              <button type="button" key={p.goal.goalId} className="hm-goal" onClick={() => navigate('/goals')}>
                <span className="hm-ge" aria-hidden="true">{goalIcon(p.goal)}</span>
                <span className="hm-gn">{p.goal.goalName}</span>
                <span className="hm-gs n">{t || `${formatINR(Math.round(p.has))} of ${formatINR(Math.round(p.target))}`}{year && ` · ${year}`}</span>
                <span className="hm-gd n">{when}{when && ' · '}{t || left}</span>
                <span className="hm-ga n">{formatINR(Math.round(p.has))}<small>of {formatINR(Math.round(p.target))}</small></span>
                <span className={`hm-chip n ${warn ? 'warn' : 'up'}`}>{pct}%</span>
              </button>
            )
          })}
        </div>
      ) : (
        <div className="hm-gempty">
          <span className="hm-thumb">{THUMB.goal}</span>
          <p><b>No goals yet</b>Set a goal for education, retirement or a home, and see if you are on track.</p>
          <button type="button" className="hm-gbtn" onClick={() => navigate('/goals')}>+ Add a goal</button>
        </div>
      )}
    </Card>
  )
}

// last on Home: the date of the fund prices, and Refresh on a laptop (a phone pulls the page down instead)
function AsOf({ asOf, onRefresh, refreshing }) {
  if (!asOf) return null
  return (
    <p className="hm-asof n">
      {`Fund prices as of ${asOf.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`}
      {onRefresh && <>{' · '}<button type="button" onClick={onRefresh} disabled={refreshing}>{refreshing ? 'Refreshing…' : 'Refresh'}</button></>}
    </p>
  )
}

/** Not added yet: a card asking for the family's monthly income and expenses, and why (Family & accounts › Income & expenses).
    Once there are investments to plan with, it stays until they are added. */
function BudgetCard({ navigate }) {
  return (
    <section className="hm-budget" aria-label="Add income and expenses">
      <span className="hm-bi"><HandCoins /></span>
      <span className="hm-bt"><b>Add your monthly income & expenses</b>
        <small>See your emergency fund, what you will spend after retiring and what is left each month, from your real numbers. EMIs, premiums and SIPs are already filled in.</small></span>
      <span className="hm-ba">
        <button type="button" className="cf-hl" onClick={() => navigate('/accounts/budget')}>Add now</button>
      </span>
    </section>
  )
}

/** Need money: a slim row once there are investments (the page lists what to take out first and what it costs) */
function NeedMoneyCard({ navigate }) {
  return (
    <section className="hm-budget hm-need" aria-label="Need money">
      <span className="hm-bi"><Banknote /></span>
      <span className="hm-bt"><b>Need money urgently?</b><small>See what to take out first, what it costs and when it reaches your bank. Or borrow against your funds instead.</small></span>
      <span className="hm-ba"><button type="button" className="cf-hl" onClick={() => navigate('/need-money')}>Need money now</button></span>
    </section>
  )
}

export default function HomeView({ data, mfXirr, actions, goals, steps, reminders, navigate, onDialog, asOf, onRefresh, refreshing }) {
  const { settings } = useData()
  const hasMoney = useHasInvestments()
  const canTake = useCanTakeOut()   // Need money: only when something can be taken out quickly
  const budget = readBudget(settings)
  const askBudget = !!settings && hasMoney && !budget.income.length && !budget.expenses.length
  const open = (it) => (it.dialog ? onDialog?.(it.dialog) : it.to && navigate(it.to))
  const below = data.buyOpportunities || []
  const near = data.nearATHFunds || []
  const funds = { up: data.topGainers || [], down: data.topLosers || [] }
  const board = data.portfolioLeaderboard || []
  const ports = { up: board.filter((p) => p.plPct > 0).slice(0, 3), down: board.filter((p) => p.plPct < 0).sort((a, b) => a.plPct - b.plPct).slice(0, 3) }
  // the cards under Net Worth and Action Items: only those with something to show (Goals always: it has its own start)
  const cards = [
    below.length + near.length > 0 && { key: 'ath', el: <AthCard below={below} near={near} onBelow={() => onDialog?.('below')} navigate={navigate} /> },
    funds.up.length + funds.down.length + ports.up.length + ports.down.length > 0 && { key: 'perf', el: <PerfCard funds={funds} ports={ports} navigate={navigate} /> },
    (reminders || []).length > 0 && { key: 'rem', el: <RemindersCard list={reminders} navigate={navigate} /> },
    { key: 'goals', el: <GoalsCard goals={goals || []} steps={steps} navigate={navigate} /> },
  ].filter(Boolean)
  return (
    <div className="hm-wrap">
      <div className="hm-home">
        <NetWorthCard data={data} mfXirr={mfXirr} navigate={navigate} />
        {canTake && <NeedMoneyCard navigate={navigate} />}
        {askBudget && <BudgetCard navigate={navigate} />}
        <ActionCard items={actions || []} navigate={navigate} onOpen={open} />
        {cards.map((c, i) => (
          // two to a row on a wide screen; an odd one out takes the whole row
          <div key={c.key} className={`hm-half${c.key === 'goals' ? ' hm-goalbox' : ''}${cards.length % 2 && i === cards.length - 1 ? ' hm-span2' : ''}`}>{c.el}</div>
        ))}
        <AsOf asOf={asOf} onRefresh={onRefresh} refreshing={refreshing} />
      </div>
    </div>
  )
}
