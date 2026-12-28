// Performance (Mutual Funds → Performance, on the page of all portfolios and inside each portfolio): the funds followed
// like one fund, with a NAV that started at ₹10 on the first purchase (utils/familyNav.js, worked out by
// hooks/useFundNav.js). Money put in buys units and money taken out sells units, so only the market moves the NAV: it
// shows how the funds did, whenever the money came in, the way a fund or an index is measured.
//   Top: the NAV, its last change and its line for a period (the % of every period on its button), or for any two dates.
//   Then the same dates against four indexes (followed through index funds' daily NAVs), rolling returns (every 1, 2, 3, 5,
//   7 or 10-year stretch: worst, average, best, and how often the funds beat each index), what stands out, which number
//   to use for what, the NAV year by year, and how it is worked out (folded). Nothing here holds up the page: the NAV
//   is worked out after the page shows, from daily NAVs this browser keeps for the day.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createChart, AreaSeries, LineSeries, LineType, LineStyle, CrosshairMode, ColorType, TickMarkType } from 'lightweight-charts'
import { Activity, TrendingUp, TrendingDown, Info, RefreshCw, ChevronRight, ChevronDown } from 'lucide-react'
import { useIsPhone } from '../../../components/native'
import { useData } from '../../../context/DataContext'
import { useFundNav } from '../../../hooks/useFundNav'
import { PERIODS, monthTable, daySec } from '../../../utils/familyNav'
import { BENCH, DAY, useBenchHistories, lastOnOrBefore, atT, hAt, yearly, against } from '../../../utils/benchmarks'
import { useFmt, rate } from './ui'
import { profitOf } from './model'
import './nav.css'

const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dayText = (t) => { const d = new Date(t * 1000); return `${d.getUTCDate()} ${M[d.getUTCMonth()]} ${d.getUTCFullYear()}` }
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const dayShort = (t) => { const d = new Date(t * 1000); return `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${M[d.getUTCMonth()]}` }
const monthText = (t) => { const d = new Date(t * 1000); return `${M[d.getUTCMonth()]} ${d.getUTCFullYear()}` }
const navText = (n) => (n >= 1000 ? n.toLocaleString('en-IN', { maximumFractionDigits: 0 }) : n.toFixed(2))
const pct = (p, d = 1) => (p == null || !Number.isFinite(p) ? '—' : `${p >= 0 ? '+' : '−'}${Math.abs(p * 100).toFixed(d)}%`)
const tone = (p) => (p == null ? '' : p >= 0 ? 'up' : 'dn')
// the periods on the buttons under the line ('1D' is the change beside the NAV; 2 years sits between 1 and 3)
const RANGES = PERIODS.filter(([k]) => k !== '1D' && k !== '2Y')
const RANGE_WORDS = { '1W': '1 week', '1M': '1 month', '3M': '3 months', '6M': '6 months', '1Y': '1 year', '3Y': '3 years', '5Y': '5 years' }

const ROLLS = [1, 2, 3, 5, 7, 10]
const pctAvg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
/** Rolling returns: every stretch of the given years that fits in the line, one starting on each day. For the funds and
 *  each index (on the same days): worst, average and best a year, and how often the funds beat the index. */
function rollingOf(series, years, bench) {
  const W = years * 365.25 * DAY, n = series.length
  if (n < 2 || series[n - 1].t - series[0].t < W) return null
  const you = [], ix = BENCH.map(() => ({ r: [], beat: 0, from: 0 }))
  let j = 0
  for (let i = 0; i < n; i++) {
    const endT = series[i].t + W
    if (endT > series[n - 1].t + 3 * DAY) break
    while (j < n - 1 && series[j + 1].t <= endT) j++
    const yrs = (series[j].t - series[i].t) / (365.25 * DAY)
    if (yrs < years * 0.97) continue
    const y = Math.pow(series[j].nav / series[i].nav, 1 / yrs) - 1
    you.push(y)
    BENCH.forEach((b, k) => {
      const h = bench?.get(b.code)
      if (!h?.times?.length || h.times[0] > series[i].t + 7 * DAY) return
      const a = hAt(h, series[i].t), z = hAt(h, series[j].t)
      if (a < 0 || z < 0) return
      const r = Math.pow(h.navs[z] / h.navs[a], 1 / yrs) - 1
      if (!ix[k].r.length) ix[k].from = series[i].t
      ix[k].r.push(r)
      if (y > r) ix[k].beat++
    })
  }
  if (!you.length) return null
  const sum = (a) => ({ worst: Math.min(...a), avg: pctAvg(a), best: Math.max(...a) })
  return { n: you.length, from: series[0].t, you: sum(you), ix: ix.map((x) => (x.r.length ? { ...sum(x.r), beat: x.beat / x.r.length, late: x.from > series[0].t + 7 * DAY, from: x.from } : null)) }
}

/** One portfolio (pid) or all of them; o: the same totals the summary card shows (XIRR, total profit). */
export default function FundNav({ pid = null, o = null }) {
  const { data, loading, error, at, reload } = useFundNav(pid)
  const phone = useIsPhone()
  const navigate = useNavigate()
  const { inr, masked } = useFmt()
  const [bench, benchAgain] = useBenchHistories()
  const ok = (k) => k === 'All' || k === 'Custom' || data?.changes?.find((c) => c.key === k)?.pct != null
  const [range, setRange] = useState(null)
  const sel = range && ok(range) ? range : ['1Y', '6M', '3M', '1M', 'All'].find(ok) || 'All'
  const [cust, setCust] = useState(null)   // { from, to } as yyyy-mm-dd, for Custom
  const [roll, setRoll] = useState(3)
  const [hover, setHover] = useState(null)
  const [drawn, setDrawn] = useState(null)   // the index drawn on the chart (its code)
  const [openYear, setOpenYear] = useState(null)
  const { mfTransactions } = useData()
  const scope = pid ? 'this portfolio' : 'all your funds'
  const missingNames = useMemo(() => {
    const ids = new Set((data?.missing || []).map(String))
    const names = new Map()
    ;(mfTransactions || []).forEach((t) => { const c = String(t.fundCode || '').trim(); if (ids.has(c) && !names.has(c)) names.set(c, String(t.fundName || c).replace(/\s*-\s*(direct|regular).*$/i, '').trim()) })
    return [...names.values()]
  }, [data, mfTransactions])

  if (!data) {
    if (loading || (!at && !error)) return <div className="mf-card mf-empty"><span>Working out the NAV from every transaction…</span></div>
    return (
      <div className="fn-page">
        <div className="fn-empty">
          <span className="fn-ic"><Activity /></span>
          <b>{error ? 'Could not work out the NAV' : 'Nothing to follow yet'}</b>
          <p>{error ? `${error}. Try again in a moment.` : `Performance follows ${scope} like one fund. It is worked out from the first transaction: import your CAMS statement to start.`}</p>
          {error ? <button type="button" className="fn-btn" onClick={reload}><RefreshCw />Try again</button>
            : <button type="button" className="fn-btn" onClick={() => navigate('/import')}>Import statement</button>}
        </div>
      </div>
    )
  }

  const { last, day, changes, highlights: h, years, series } = data
  const isoOf = (t) => new Date(t * 1000).toISOString().slice(0, 10)
  const first = series[0].t
  // the window on screen: a period up to the newest NAV, or two dates (Custom)
  let win
  if (sel === 'Custom') {
    const c = cust || { from: isoOf(Math.max(first, last.t - 365 * DAY)), to: isoOf(last.t) }
    const f = Math.min(Math.max(daySec(c.from) || first, first), last.t), t = Math.min(Math.max(daySec(c.to) || last.t, f), last.t)
    const i0 = Math.max(0, atT(series, f)), i1 = Math.max(i0, atT(series, t))
    const p = series[i0].nav > 0 ? series[i1].nav / series[i0].nav - 1 : null
    win = { from: series[i0].t, to: series[i1].t, fromP: series[i0], pct: p, perYear: yearly(p, (series[i1].t - series[i0].t) / (365.25 * DAY)), iso: c }
  } else {
    const c = changes.find((x) => x.key === sel)
    win = { from: c?.from?.t || first, to: last.t, fromP: c?.from || series[0], pct: sel === 'All' ? h?.total ?? c?.pct : c?.pct, perYear: sel === 'All' ? h?.perYear ?? c?.perYear : c?.perYear }
  }
  const ch = { from: win.fromP, pct: win.pct, perYear: win.perYear }
  const from = win.from
  // the last day most of the money was priced (a Sunday with only a liquid fund's NAV is not it): utils/familyNav dayChange
  const d1 = day ? day.pct : null
  const gain1 = day ? day.gain : null   // what the market added or took that day, in ₹
  const shown = hover || last
  const r = o ? profitOf(o) : null
  const xirr = o ? rate(o.xirr) : null
  const tail = <><b className={tone(ch.pct)}>{pct(ch.pct)}</b>{ch.perYear != null && <> · <b className={tone(ch.perYear)}>{pct(ch.perYear)} a year</b></>}</>
  const rangeLine = sel === 'All' ? <>Started at ₹10 on {dayText(series[0].t)} · {tail}</>
    : sel === 'Custom' ? <>{dayText(win.from)} → {dayText(win.to)}: {tail}</>
      : <>In {RANGE_WORDS[sel] || sel}: {tail}</>
  const winWords = sel === 'All' ? `since ${dayText(series[0].t)}` : sel === 'Custom' ? `${dayText(win.from)} → ${dayText(win.to)}` : RANGE_WORDS[sel]
  const rolls = ROLLS.filter((y) => series[series.length - 1].t - series[0].t >= y * 365.25 * DAY)
  const rollY = rolls.includes(roll) ? roll : rolls[rolls.length - 1] || null

  return (
    <div className="fn-page">
      <section className="fn-top">
        <div className="fn-head">
          <span className="fn-k">NAV · {pid ? 'this portfolio' : 'all your mutual funds'} as one fund</span>
          <div className="fn-row">
            <b className="fn-nav n">₹{navText(shown.nav)}</b>
            {hover ? <span className="fn-sub">on {dayText(hover.t)}{ch?.from ? <> · <b className={tone(hover.nav / ch.from.nav - 1)}>{pct(hover.nav / ch.from.nav - 1)}</b> since {dayText(ch.from.t)}</> : null}</span>
              : d1 != null && (
                <span className={`fn-chip ${tone(d1)}`}>{d1 >= 0 ? <TrendingUp /> : <TrendingDown />}{pct(d1, 2)}{gain1 != null && !masked ? <i>{inr(gain1, true)}</i> : null}<small>on {dayShort(day.t)}<span className="fn-nn">, the newest NAV</span></small></span>
              )}
          </div>
          {!hover && <span className="fn-sub">{rangeLine}</span>}
        </div>
        <NavChart series={series} from={from} to={win.to} up={(ch?.pct ?? 0) >= 0} height={phone ? 200 : 270} onHover={setHover}
          bench={drawn && bench?.get(drawn) ? { h: bench.get(drawn), name: BENCH.find((b) => b.code === drawn)?.name } : null} />
        <div className="fn-ranges" role="tablist" aria-label="Period">
          {RANGES.map(([k]) => {
            const c = changes.find((x) => x.key === k)
            return (
              <button key={k} type="button" role="tab" aria-selected={sel === k} disabled={!ok(k)} onClick={() => setRange(k)}>
                <span>{k}</span><small className={`n ${tone(c?.pct)}`}>{c?.pct == null ? '—' : pct(c.pct, Math.abs(c.pct) >= 1 ? 0 : 1)}</small>
              </button>
            )
          })}
          <button type="button" role="tab" aria-selected={sel === 'Custom'} onClick={() => setRange('Custom')}><span>Dates</span><small>pick</small></button>
        </div>
        {sel === 'Custom' && (
          <div className="fn-dates">
            <label>From<input type="date" value={win.iso.from} min={isoOf(first)} max={isoOf(last.t)} onChange={(e) => setCust({ ...win.iso, from: e.target.value })} /></label>
            <label>To<input type="date" value={win.iso.to} min={win.iso.from} max={isoOf(last.t)} onChange={(e) => setCust({ ...win.iso, to: e.target.value })} /></label>
          </div>
        )}
        <div className="fn-vh"><b>Against the index</b><small>same dates · {winWords}</small></div>
        <div className="fn-tiles t5">
          <div className="fn-t you"><small>{pid ? 'This portfolio' : 'Your funds'}</small><b className={`n ${tone(ch.pct)}`}>{pct(ch.pct)}</b>
            <span className="n">{ch.perYear != null ? `${pct(ch.perYear)} a year` : 'the NAV above'}</span></div>
          {BENCH.map((b) => {
            const h0 = bench?.get(b.code)
            const c = h0 ? against(h0, series, from, win.to) : null
            const yr = c && c.youYr != null && c.idxYr != null
            const diff = c ? (yr ? c.youYr - c.idxYr : c.you - c.idx) : null
            return (
              <button key={b.code} type="button" className={`fn-t${drawn === b.code ? ' on' : ''}`} aria-pressed={drawn === b.code} disabled={!c}
                onClick={() => setDrawn(drawn === b.code ? null : b.code)} title={c ? (drawn === b.code ? 'Hide its line' : `Draw ${b.name} on the chart`) : ''}>
                <small><i className="fn-dot" />{b.name}</small>
                <b className={`n ${tone(c?.idx)}`}>{!bench ? '…' : c ? pct(c.idx) : '—'}</b>
                {diff != null ? <em className={`n ${tone(diff)}`}>you {diff >= 0 ? '+' : '−'}{Math.abs(diff * 100).toFixed(1)}%{yr ? ' a yr' : ''}{c.late ? ` · from ${monthText(c.start)}` : ''}</em>
                  : <span>{!bench ? 'loading' : h0 ? 'not long enough' : 'not loaded'}</span>}
              </button>
            )
          })}
        </div>
        {bench && BENCH.some((b) => !bench.get(b.code)) && <p className="fn-vm">Some index prices did not load. <button type="button" className="fn-link" onClick={benchAgain}>Try again</button></p>}
      </section>

      {rollY && <Rolling series={series} bench={bench} years={rollY} choices={rolls} onPick={setRoll} pid={pid} />}

      <div className="fn-two">
        {h && (
          <section className="fn-card">
            <h2>What stands out</h2>
            <div className="fn-tiles t2">
              <div className="fn-t"><small>Highest NAV</small><b className="n">₹{navText(h.high.nav)}</b>
                <span className={h.below > -0.0005 ? 'up' : 'dn'}>{h.below > -0.0005 ? 'at its high now' : `now ${Math.abs(h.below * 100).toFixed(1)}% below`} · {monthText(h.high.t)}</span></div>
              {h.fall && <div className="fn-t"><small>Biggest fall</small><b className="n dn">{pct(h.fall.pct)}</b>
                <span>{monthText(h.fall.peak.t)} → {monthText(h.fall.bottom.t)}{h.fall.recovered ? ` · back by ${monthText(h.fall.recovered.t)}` : ' · not back yet'}</span></div>}
              {h.best && <div className="fn-t"><small>Best year</small><b className={`n ${tone(h.best.change)}`}>{pct(h.best.change)}</b><span>{h.best.year}</span></div>}
              {h.worst && <div className="fn-t"><small>Worst year</small><b className={`n ${tone(h.worst.change)}`}>{pct(h.worst.change)}</b><span>{h.worst.year}</span></div>}
            </div>
          </section>
        )}
        <section className="fn-card">
          <h2>Which number to look at</h2>
          <div className="fn-tiles t3">
            <div className="fn-t"><small>NAV</small><b className={`n ${tone(h?.perYear ?? h?.total)}`}>{h?.perYear != null ? `${pct(h.perYear)} a yr` : pct(h?.total)}</b><span>How the funds did. Compare this one with a fund, an advisor or an index.</span></div>
            <div className="fn-t"><small>XIRR</small><b className="n">{xirr == null ? '—' : `${xirr.toFixed(1)}% a yr`}</b><span>What your money earned, counting when each SIP went in.</span></div>
            <div className="fn-t"><small>Total profit</small><b className={`n ${r?.totPct == null ? '' : r.totPct >= 0 ? 'up' : 'dn'}`}>{r?.totPct == null ? '—' : `${r.totPct >= 0 ? '+' : '−'}${Math.abs(r.totPct).toFixed(1)}%`}</b><span>On all money put in; recent SIPs pull it down. Not for comparing.</span></div>
          </div>
        </section>
      </div>

      <section className="fn-card">
        <h2>Year by year <small>tap a year for its months</small></h2>
        <div className="fn-tw">
          <table className="fn-yt">
            <thead><tr><th>Year</th><th className="n" title="The NAV on the year's last day"><span className="fn-lg">NAV at the end</span><span className="fn-sm">NAV</span></th><th className="n">Change</th><th className="n">Money in</th></tr></thead>
            <tbody>
              {years.map((y) => {
                const open = openYear === y.year
                return [
                  <tr key={y.year} className={`fn-yr${open ? ' open' : ''}`} onClick={() => setOpenYear(open ? null : y.year)}>
                    <td><button type="button" aria-expanded={open} aria-label={`${y.year}, month by month`} onClick={(e) => { e.stopPropagation(); setOpenYear(open ? null : y.year) }}><ChevronRight />{y.year}</button>
                      {y.partial && <small>{y.from > Date.UTC(y.year, 0, 8) / 1000 ? `from ${M[new Date(y.from * 1000).getUTCMonth()]}` : 'so far'}</small>}</td>
                    <td className="n">₹{navText(y.close)}</td><td className={`n ${tone(y.change)}`}>{pct(y.change)}</td><td className="n">{inr(y.moneyIn)}</td>
                  </tr>,
                  ...(open ? monthTable(series, y.year).map((m) => (
                    <tr key={`${y.year}-${m.month}`} className="fn-mo">
                      <td>{m.label}</td><td className="n">₹{navText(m.close)}</td><td className={`n ${tone(m.change)}`}>{pct(m.change)}</td><td className="n">{inr(m.moneyIn)}</td>
                    </tr>
                  )) : []),
                ]
              })}
            </tbody>
          </table>
        </div>
        <p className="fn-tn">Money in: SIPs and buys less withdrawals. It buys units at that day's NAV, so it adds units, not growth.</p>
      </section>

      <details className="fn-card fn-how">
        <summary><Info />How the NAV is worked out<ChevronDown className="fn-chev" /></summary>
        <ul>
          <li>It follows {pid ? 'the funds in this portfolio' : "all your family's mutual funds"} as if they were one fund. It started at <b>₹10</b> on {dayText(series[0].t)}, the day of the first purchase.</li>
          <li>Money put in, like a SIP, buys units at that day's NAV; money taken out sells units. So SIPs and withdrawals change the units, never the NAV: only the market moves it.</li>
          {!masked && <li>Value is units × NAV: {last.units.toLocaleString('en-IN', { maximumFractionDigits: 2 })} units × ₹{navText(last.nav)} = <b>{inr(last.value)}</b>.</li>}
          <li>It is worked out again from your CAMS transactions and each fund's daily NAV (from AMFI), so a statement imported late fixes the whole line. The newest day can change a little the next morning, when the last fund NAVs come in.</li>
        </ul>
      </details>

      {data.missing.length > 0 && (
        <p className="fn-miss">The daily prices of {missingNames.length === 1 ? 'one fund' : `${missingNames.length} funds`} did not load: {missingNames.join(', ')}.
          {' '}Until they do, the line uses their buy and sell prices, so that part can be a little off. It tries again by itself.{' '}
          <button type="button" className="fn-link" onClick={reload} disabled={loading}>{loading ? 'Loading…' : 'Try now'}</button></p>
      )}
      <p className="fn-asof">As of {dayText(last.t)}{loading ? ' · updating…' : ''}</p>
    </div>
  )
}

/** Rolling returns: start on any day, hold for the chosen years: the worst, average and best a year, for the funds and
 *  each index on the same days, and how often the funds did better. Shows how steady the returns were. */
function Rolling({ series, bench, years, choices, onPick, pid }) {
  const r = useMemo(() => rollingOf(series, years, bench), [series, years, bench])
  if (!r) return null
  return (
    <section className="fn-card">
      <div className="fn-rh">
        <h2>Rolling returns <small>start any day, hold {years} year{years > 1 ? 's' : ''}: a year, on average</small></h2>
        <div className="fn-rolls" role="tablist" aria-label="Years held">
          {ROLLS.map((y) => <button key={y} type="button" role="tab" aria-selected={y === years} disabled={!choices.includes(y)} onClick={() => onPick(y)}>{y}Y</button>)}
        </div>
      </div>
      <div className="fn-tiles t5">
        <div className="fn-t you"><small>{pid ? 'This portfolio' : 'Your funds'}</small><b className={`n ${tone(r.you.avg)}`}>{pct(r.you.avg)}</b>
          <span className="n">{pct(r.you.worst)} to {pct(r.you.best)}</span></div>
        {BENCH.map((b, k) => {
          const x = r.ix[k], h0 = bench?.get(b.code)
          return (
            <div key={b.code} className="fn-t"><small>{b.name}</small><b className={`n ${tone(x?.avg)}`}>{!bench ? '…' : x ? pct(x.avg) : '—'}</b>
              {x ? <><em className={`n ${tone(r.you.avg - x.avg)}`}>you {r.you.avg - x.avg >= 0 ? '+' : '−'}{Math.abs((r.you.avg - x.avg) * 100).toFixed(1)}% a yr</em>
                <span>better {Math.round(x.beat * 100)}% of the time{x.late ? ` · from ${monthText(x.from)}` : ''}</span></>
                : <span>{!bench ? 'loading' : h0 ? 'not long enough' : 'not loaded'}</span>}
            </div>
          )
        })}
      </div>
      <p className="fn-tn">"Better 96% of the time": of all the {years}-year stretches, the share where your funds made more than the index. Your range (worst to best) shows how steady they were.</p>
    </section>
  )
}

function cssVar(name, fallback) {
  try { const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return v || fallback } catch { return fallback }
}

/** The NAV line for the chosen period, following the finger or the mouse; with an index drawn beside it (bench), started
 *  where the NAV stood on the period's first day, so the two lines part only by how differently they moved. */
function NavChart({ series, from, to, up, height, onHover, bench }) {
  const box = useRef(null)
  const hoverRef = useRef(onHover)
  useEffect(() => { hoverRef.current = onHover })
  const pts = useMemo(() => series.filter((p) => p.t >= from && (!to || p.t <= to)), [series, from, to])
  const benchPts = useMemo(() => {
    const h = bench?.h
    if (!h?.times?.length || pts.length < 2) return null
    const startT = Math.max(pts[0].t, h.times[0])
    const s0 = lastOnOrBefore(pts.length, (i) => pts[i].t, startT)
    const i0 = lastOnOrBefore(h.times.length, (i) => h.times[i], startT)
    if (s0 < 0 || i0 < 0) return null
    const base = pts[s0].nav / h.navs[i0]
    const out = []
    pts.forEach((p) => { if (p.t < startT) return; const i = lastOnOrBefore(h.times.length, (k) => h.times[k], p.t); if (i >= 0) out.push({ time: p.t, value: h.navs[i] * base }) })
    return out.length > 1 ? out : null
  }, [bench, pts])
  useEffect(() => {
    const el = box.current
    if (!el || pts.length < 2) return undefined
    const line = up ? '#00b386' : '#f08a9b'
    const chart = createChart(el, {
      height,
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: cssVar('--text-dim', '#94a3b8'), fontSize: 11, attributionLogo: false },
      grid: { vertLines: { visible: false }, horzLines: { visible: false } },
      rightPriceScale: { visible: false }, leftPriceScale: { visible: false },
      timeScale: {
        borderVisible: false, fixLeftEdge: true, fixRightEdge: true, rightOffset: 0, minBarSpacing: 0.01, lockVisibleTimeRangeOnResize: true,
        tickMarkFormatter: (time, type) => {
          const d = new Date(time * 1000)
          if (type === TickMarkType.Year) return String(d.getUTCFullYear())
          if (type === TickMarkType.Month) return M[d.getUTCMonth()]
          return `${d.getUTCDate()} ${M[d.getUTCMonth()]}`
        },
      },
      crosshair: { mode: CrosshairMode.Magnet, vertLine: { color: 'rgba(148,163,184,0.55)', width: 1, style: LineStyle.Dashed, labelVisible: false }, horzLine: { visible: false, labelVisible: false } },
      localization: { priceFormatter: (v) => v.toFixed(2), locale: 'en-IN' },
      handleScroll: false, handleScale: false,
    })
    const area = chart.addSeries(AreaSeries, {
      lineType: LineType.Simple, lineColor: line, lineWidth: 2,
      topColor: up ? 'rgba(0,179,134,0.22)' : 'rgba(240,138,155,0.2)', bottomColor: 'rgba(0,0,0,0)',
      priceLineVisible: false, lastValueVisible: false, crosshairMarkerRadius: 5, crosshairMarkerBorderColor: '#ffffff', crosshairMarkerBackgroundColor: line,
    })
    const byTime = new Map(pts.map((p) => [p.t, p]))
    area.setData(pts.map((p) => ({ time: p.t, value: p.nav })))
    if (benchPts) {
      const idx = chart.addSeries(LineSeries, { color: '#7c93c8', lineWidth: 2, lineStyle: LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false })
      idx.setData(benchPts)
    }
    chart.timeScale().fitContent()
    chart.subscribeCrosshairMove((param) => { hoverRef.current?.(param?.time && byTime.get(param.time) ? byTime.get(param.time) : null) })
    const ro = new ResizeObserver(() => chart.applyOptions({ width: el.clientWidth }))
    ro.observe(el)
    return () => { ro.disconnect(); chart.remove(); hoverRef.current?.(null) }
  }, [pts, up, height, benchPts])
  return (
    <div className="fn-chartw">
      <div ref={box} className="fn-chart" style={{ height }} onPointerLeave={() => onHover?.(null)} />
      {benchPts && <span className="fn-legend"><i className="me" />NAV <i className="ix" />{bench.name}</span>}
    </div>
  )
}
