import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { GetHelpNewCard } from '../../components/GetHelp'
import { SecondAddressCard, SecondAddressLine } from '../../components/SecondAddress'
import { Wallet, HandCoins, ChevronDown, ChevronUp } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { readBudget } from '../../utils/budget'
import { useHasInvestments } from '../../hooks/useBudget'
import { formatINR } from '../../data/familyData'
import { usePlanChecks } from '../../hooks/usePlanChecks'
import { progressOf } from '../../utils/planChecks'
import HomeTiles from './HomeTiles'
import NeedsYou from './NeedsYou'
import './home.css'

// Home: the Net Worth card (the donut and every holding, as before), then what needs you, to do or to decide
// (NeedsYou.jsx), then a tile for each place in the app with its key number and what waits there (HomeTiles.jsx).

// a holding keeps the same colour for every family, by its kind
const KIND_HEX = [
  [/mutual/i, '#8b5cf6'], [/stock|share|equity|esop|rsu/i, '#818cf8'], [/real estate|property|land|plot|flat|house/i, '#f97316'],
  [/gold|sgb/i, '#fbbf24'], [/silver|commodit/i, '#2dd4bf'], [/epf|ppf|nps|provident|pension|gratuity/i, '#60a5fa'],
  [/\bfd\b|fixed|deposit|\brd\b|bond|nsc|ssy|debt|post office/i, '#34d399'], [/cash|saving|liquid/i, '#94a3b8'], [/money lent/i, '#a3e635'],
]
const SPARE = ['#f472b6', '#a3e635', '#e879f9', '#22d3ee', '#fb923c', '#c084fc']
const kindColor = (name, i) => (KIND_HEX.find(([re]) => re.test(name)) || [null, SPARE[i % SPARE.length]])[1]
const pageFor = (name) => (/^mutual funds$/i.test(name) ? '/investments/mutual-funds' : /^stocks$/i.test(name) ? '/investments/stocks' : '/investments/other')
const pctText = (p) => `${p > 0 && p < 1 ? p.toFixed(1) : Math.round(p)}%`
const money = (v) => `${v < 0 ? '−' : ''}${formatINR(Math.abs(v))}`
const signed = (v) => `${v >= 0 ? '+' : '−'}${formatINR(Math.abs(v))}`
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

function NetWorthCard({ data, mfXirr, navigate, onLess }) {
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
        right={(!empty && cls.length > 0) || onLess ? (<>
          {!empty && cls.length > 0 && (
            <div className="hm-seg" role="group" aria-label="Show the split by">
              <button type="button" aria-pressed={!byClass} onClick={() => setView('hold')}>Holdings</button>
              <button type="button" aria-pressed={byClass} onClick={() => setView('cls')}>Asset class</button>
            </div>
          )}
          {onLess && <button type="button" className="hm-less" onClick={onLess}>Less <ChevronUp aria-hidden="true" /></button>}
        </>) : null}>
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
            {!empty && !adding && <div className="hm-links">{!byClass && <button type="button" className="hm-addmore" onClick={() => setAdding(true)}>+ Add an investment</button>}<button type="button" className="hm-addmore" onClick={() => navigate('/reports?show=net')}>Statement of each person ›</button></div>}
          </div>
        </div>
      </Card>
    </div>
  )
}

// Home's net worth, compact so what needs you and the tiles show under it: a small donut, the amount (assets and loans
// under it) and, on a laptop, each holding as a chip beside them with its value and share, each opening its page (a phone
// and a tablet leave the chips to Full view: under the amount they would push Needs you down). The chips sit in equal
// columns, so names, amounts and shares line up. "Full view" opens the Net Worth card with the big donut, every row
// and Asset class, in place; Less at its top right brings this back.
const SHORT = [[/physical gold|gold jewel/i, 'Gold'], [/fixed deposit/i, 'FD'], [/recurring deposit/i, 'RD'], [/real estate/i, 'Property']]
const shortKind = (name) => (SHORT.find(([re]) => re.test(name)) || [null, name])[1]
// how many columns the chips take when at most `most` fit in a row: balanced, so a last row isn't left with one chip
const balanced = (n, most) => Math.max(1, Math.ceil(n / Math.ceil(Math.max(1, n) / most)))
function NetCompact({ data, navigate, onMore }) {
  const rows = (data.allocByType || []).map((r, i) => ({ name: r.name, value: r.value, pct: r.pct, color: kindColor(r.name, i), page: pageFor(r.name) }))
  const loans = data.totalLiabilities || 0, assets = data.totalAssets || 0
  const n = rows.length + (loans > 0 ? 1 : 0)
  const cols = { '--c2': balanced(n, 2), '--c3': balanced(n, 3), '--c4': balanced(n, 4) }
  return (
    <section className="hm-nc" aria-label="Net worth">
      <Ring rows={rows} label="" />
      <div className="hm-nct">
        <span className="hm-nck"><Wallet aria-hidden="true" />Net worth</span>
        <b className="hm-ncv n">{money(data.netWorth || 0)}</b>
        <small className="hm-ncs n">Assets {formatINR(assets)}{loans > 0 && <> · Loans <em>−{formatINR(loans)}</em></>}</small>
        <button type="button" className="hm-ncm" onClick={onMore}>Full view <ChevronDown aria-hidden="true" /></button>
      </div>
      <div className="hm-ncw"><div className="hm-ncl" style={cols}>
        {rows.map((r) => (
          <button type="button" key={r.name} className="hm-ncc" style={{ '--c': r.color }} onClick={() => navigate(r.page)}>
            <i /><span className="nc-lg">{r.name}</span><span className="nc-sm">{shortKind(r.name)}</span><b className="n">{formatINR(r.value)}</b><em className="n">{pctText(r.pct)}</em>
          </button>
        ))}
        {loans > 0 && (
          <button type="button" className="hm-ncc loan" style={{ '--c': 'var(--hm-rose)' }} onClick={() => navigate('/accounts/loans')}>
            <i /><span className="nc-lg">Loans</span><span className="nc-sm">Loans</span><b className="n">−{formatINR(loans)}</b><em className="n">{pctText(assets > 0 ? (loans / assets) * 100 : 0)}</em>
          </button>
        )}
      </div></div>
    </section>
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
      <span className="hm-bt"><b>Add income & expenses</b>
        <small>For your emergency fund, retirement and what is left each month. EMIs, premiums and SIPs are already in.</small></span>
      <span className="hm-ba">
        <button type="button" className="cf-hl" onClick={() => navigate('/accounts/budget')}>Add now</button>
      </span>
    </section>
  )
}

const NW_VIEW_KEY = 'cf_networth_view'
/** how the Net Worth card opens: as it was left in this browser, else full on a laptop or tablet and small on a phone */
function startFull() {
  try {
    const v = localStorage.getItem(NW_VIEW_KEY)
    if (v === 'full') return true
    if (v === 'less') return false
  } catch { /* no storage: by the screen */ }
  return typeof window !== 'undefined' && !!window.matchMedia?.('(min-width: 768px)').matches
}

export default function HomeView({ data, mfXirr, actions, goals, todo, reminders, navigate, asOf, onRefresh, refreshing }) {
  const { settings } = useData()
  const hasMoney = useHasInvestments()
  const budget = readBudget(settings)
  const askBudget = !!settings && hasMoney && !budget.income.length && !budget.expenses.length
  // the big Net Worth card is what a laptop or tablet opens with; a phone opens with the small one, so Needs you and
  // the tiles stay in view. Less / Full view is remembered in this browser.
  const [full, setFullNow] = useState(startFull)
  const setFull = (v) => { setFullNow(v); try { localStorage.setItem(NW_VIEW_KEY, v ? 'full' : 'less') } catch { /* not kept: it still works for this visit */ } }
  const empty = !(data.allocByType || []).length   // a new family: the big card shows what to import or add
  // the safety plan's details only you can add: counted on the tiles and listed in Needs you
  const pc = usePlanChecks()
  const plan = useMemo(() => ({ items: pc.items, done: pc.done, counts: pc.counts, ready: pc.ready, pct: progressOf(pc.items, pc.done).pct }), [pc])
  return (
    <div className="hm-wrap">
      {/* one card at a time; a new family first sees what to add */}
      {empty ? <GetHelpNewCard /> : <SecondAddressCard><GetHelpNewCard /></SecondAddressCard>}
      <div className="hm-home">
        {empty || full
          ? <NetWorthCard data={data} mfXirr={mfXirr} navigate={navigate} onLess={full && !empty ? () => setFull(false) : null} />
          : <NetCompact data={data} navigate={navigate} onMore={() => setFull(true)} />}
        {askBudget && <BudgetCard navigate={navigate} />}
        <NeedsYou actions={actions} plan={plan} below={data.buyOpportunities} hasMF={data.mfCurrentValue > 0} hasMoney={hasMoney} navigate={navigate} />
        <HomeTiles data={data} xirr={mfXirr} actions={actions} goals={goals} todo={todo} upcoming={reminders} plan={plan} navigate={navigate} />
        <AsOf asOf={asOf} onRefresh={onRefresh} refreshing={refreshing} />
        <SecondAddressLine className="end" />
      </div>
    </div>
  )
}
