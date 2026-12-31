import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Navigate, Link } from 'react-router-dom'
import { RefreshCw, Target, FlaskConical, BookOpen } from 'lucide-react'
import Modal from '../components/Modal'
import PageLoading from '../components/PageLoading'
import ResearchViewers from '../components/ResearchViewers'
import { useAuth } from '../context/AuthContext'
import { getPaperBook, getPaperLive } from '../services/api'
import { getNavHistory } from '../utils/navHistory'
import { outcomes, lastAndAllSales } from '../utils/tradeOutcome'
import SalesCheck, { pc as salePct, saleTone, saleWord } from '../components/SalesCheck'
import { RULE, READ, WORDS_STOCKS, replay, nextDue, checks, fundShare, limitsAt, split, ap, day } from '../utils/fundRule'
import { ruleNav } from '../utils/momentumTrade'

// Hidden admin page (/admin/paper): the STOCK rule, book H. 15 momentum stocks from the 1000 most-traded NSE stocks, with the
// stock / gold / liquid split from the fund rule (G) on the Midcap150 Momentum 50 index fund, stocks never above 70% and (from
// 11 Nov 2026) never below 20%; from 1 Jan 2027 at most 65% in stocks and 50% in gold (paper.py book_next, sent with the snapshot);
// from 4 Jan 2027 the limit on stocks moves with the month's cheap / dear reading of the market: 100% / 65% / 50% (paper.py
// book_val, value.py; the snapshot's `val` and, for the day ahead, `ahead.val`).
// Same three tabs as the Fund rule page: Live (what to hold now), Paper (₹10 lakh book H, run each morning by paper.py and
// pushed here as a snapshot), Rule (why today's split, how the stocks are picked, the back-test). Information, not advice.
const CAP = 0.70                       // stocks never above 70% of the money (paper.py book_smax), until the snapshot's new limits start
const FLOOR = 0.20, FLOOR_FROM = '2026-11-11'   // and never below 20% from the 11 Nov 2026 close (paper.py book_smin)
const LS = 'cf-stock-rule'
const K = ['fund', 'gold', 'liq']      // 'fund' = the stock part (the shared rule calls it the fund share)
const NAMES = { fund: 'Stocks', gold: 'Gold', liq: 'Liquid fund' }
const COLORS = { fund: 'bg-lime-400', gold: 'bg-amber-400', liq: 'bg-slate-400' }
const REPORT_URL = 'https://claude.ai/artifact/3x1q76KFSqD3bdA58UkiPr'
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
// back-test of 30 Dec 2026, 1 Jul 2015 - 18 Dec 2026: the live program itself run day by day with the rule from 4 Jan 2027 (picks
// every Wednesday, sold below rank 110; stocks up to 100% / 65% / 50% by the month's cheap / dear reading, gold up to 50%; a part
// corrected when more than 10% off its share), decided on the close, traded at the next close, 0.2% per trade, a trade skipped
// when the stock is locked at its circuit limit. The years are before tax, against the Nifty 500 with dividends.
const BT_YEARS = [['2016', 17.9, 5.1], ['2017', 52.2, 37.7], ['2018', 3.0, -2.1], ['2019', 21.2, 9.0], ['2020', 94.3, 17.9], ['2021', 27.8, 31.6],
  ['2022', 19.1, 4.2], ['2023', 38.9, 26.9], ['2024', 28.5, 16.2], ['2025', 28.4, 7.8], ['2026 to 18 Dec', 31.2, 1.9]]
// the month's cheap / dear limit as the rule code wants it (fundRule.js limitsAt): the day each reading first counted in the paper
// book, the reading made this morning for the day ahead (`next`: the book records it the next morning) and, failing that, the one
// today's look-ahead ran on
const valOf = (data) => {
  const v = data?.books?.H?.val, a = data?.ahead
  if (!v?.day) return null
  const days = Array.isArray(v.days) ? [...v.days] : []
  if (a?.val && a.for && !a.error) days.push([a.for, a.val.r])
  if (v.next?.from) days.push([v.next.from, v.next.r])
  return { day: v.day, cheap: v.cheap, dear: v.dear, days: days.filter((e) => Array.isArray(e) && typeof e[0] === 'string' && READ[e[1]]).sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)) }
}
// the signal fund: the one chosen on the Fund rule page (same browser), else the Tata Nifty Midcap 150 Momentum 50 index fund
const signalCode = () => { try { return JSON.parse(localStorage.getItem('cf-fund-rule') || '{}').signal || 150738 } catch { return 150738 } }

const inr = (v) => (v == null ? '—' : '₹' + Math.round(v).toLocaleString('en-IN'))
const pct = (v) => (v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Number(v)).toFixed(1) + '%')
const pct2 = (v) => (v == null ? '—' : Math.abs(v) < 1 ? (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Number(v)).toFixed(2) + '%' : pct(v))   // small moves: 2 decimals so +₹112 is not shown as +0.0%
const tone = (v) => (v == null ? 'text-[var(--text-primary)]' : v >= 0 ? 'text-emerald-400' : 'text-[var(--accent-rose)]')
const toneZ = (v) => (v == null || Math.abs(v) < 0.005 ? 'text-[var(--text-muted)]' : tone(v))   // zero is neither green nor red
const num = (v) => (v == null ? '—' : Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 }))
const sgn = (v) => (v == null ? '' : v >= 0 ? '+' : '−')
const lakhs = (v) => (v == null ? '—' : '₹' + (Math.abs(v) / 1e5).toFixed(2) + ' L')
const short = (d) => day(d).replace(/ \d{4}$/, '')
const stocksSplit = (w) => split(w, 'stocks')
const p0 = (v) => Math.round(v * 100) + '%'
// NSE cash market hours (Mon-Fri 9:15-15:30 IST): live prices refresh every minute only then
const marketOpen = () => {
  const t = new Date(Date.now() + 5.5 * 3600e3), d = t.getUTCDay(), m = t.getUTCHours() * 60 + t.getUTCMinutes()
  return d >= 1 && d <= 5 && m >= 555 && m <= 930
}
const isStock = (s) => s !== 'GOLDBEES' && s !== 'LIQUIDCASE'

const TH = 'py-2 px-2 sm:px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider whitespace-nowrap'
const TD = 'py-2 px-2 sm:px-3 text-sm whitespace-nowrap tabular-nums'                 // no colour here, so a cell's own colour always wins
const TDS = `${TD} text-[var(--text-secondary)]`
const PH = 'max-sm:hidden'                                                      // columns left out on a phone
const CARD = 'bg-[var(--bg-card)] rounded-xl border border-[var(--border)]'
const HEAD = 'px-4 py-2.5 border-b border-[var(--border-light)] flex items-center justify-between gap-3 flex-wrap'

// ── price charts (1 year of daily closes from the snapshot, live price appended) ──
const RANGES = [['1M', 21], ['3M', 63], ['6M', 126], ['1Y', 252]]
function series(data, sym, livePrice, n) {
  const c = data?.charts?.[sym]; if (!c) return null
  const d = data.chart_dates || []
  const pts = c.map((v, i) => [d[i], v]).filter((p) => p[1] != null).slice(-n)
  if (livePrice && pts.length && Math.abs(livePrice / pts[pts.length - 1][1] - 1) > 1e-6) pts.push(['live', livePrice])
  return pts.length > 1 ? pts : null
}
const lastClose = (data, sym) => { const c = data?.charts?.[sym]; if (!c) return null; for (let i = c.length - 1; i >= 0; i--) if (c[i] != null) return c[i]; return null }

function BigChart({ data, sym, livePrice, onClose }) {
  const [rk, setRk] = useState('6M')
  const [hover, setHover] = useState(null)
  const pts = series(data, sym, livePrice, RANGES.find((r) => r[0] === rk)[1])
  const W = 720, H = 280, L = 8, R = 64, T = 12, B = 26
  let body = <p className="text-sm text-[var(--text-dim)] py-10 text-center">No price history for {sym}.</p>
  if (pts) {
    const v = pts.map((p) => p[1]), lo = Math.min(...v), hi = Math.max(...v), pad = (hi - lo) * 0.06 || hi * 0.01
    const y0 = lo - pad, y1 = hi + pad
    const X = (i) => L + ((W - L - R) * i) / (pts.length - 1), Y = (y) => T + (H - T - B) * (1 - (y - y0) / (y1 - y0))
    const up = v[v.length - 1] >= v[0], chg = (v[v.length - 1] / v[0] - 1) * 100
    const line = pts.map((p, i) => `${X(i).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' ')
    const h = hover != null ? pts[hover] : pts[pts.length - 1]
    const lab = (d) => (d === 'live' ? 'Now' : day(d))
    const onMove = (e) => {
      const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W
      setHover(Math.max(0, Math.min(pts.length - 1, Math.round(((x - L) / (W - L - R)) * (pts.length - 1)))))
    }
    body = (
      <div>
        <div className="flex items-end justify-between gap-3 mb-2">
          <div>
            <p className="text-2xl font-bold tabular-nums text-[var(--text-primary)]">₹{num(h[1])}</p>
            <p className="text-xs text-[var(--text-dim)]">{lab(h[0])}</p>
          </div>
          <p className={`text-sm font-semibold tabular-nums ${up ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>{pct(chg)} <span className="text-[var(--text-dim)] font-normal">in {rk}</span></p>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto touch-none" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
          {[hi, (hi + lo) / 2, lo].map((y) => (
            <g key={y}><line x1={L} x2={W - R} y1={Y(y)} y2={Y(y)} stroke="var(--border)" strokeDasharray="3 4" />
              <text x={W - R + 6} y={Y(y) + 4} fontSize="11" fill="var(--text-dim)">{num(Math.round(y * 100) / 100)}</text></g>
          ))}
          <polygon points={`${X(0)},${Y(y0)} ${line} ${X(pts.length - 1)},${Y(y0)}`} className={up ? 'fill-emerald-400/10' : 'fill-rose-400/10'} />
          <polyline points={line} fill="none" strokeWidth="2" strokeLinejoin="round" className={up ? 'stroke-emerald-400' : 'stroke-rose-400'} />
          {hover != null && <g><line x1={X(hover)} x2={X(hover)} y1={T} y2={H - B} stroke="var(--text-dim)" strokeWidth="1" />
            <circle cx={X(hover)} cy={Y(pts[hover][1])} r="4" className={up ? 'fill-emerald-400' : 'fill-rose-400'} /></g>}
          <text x={L} y={H - 8} fontSize="11" fill="var(--text-dim)">{lab(pts[0][0])}</text>
          <text x={W - R} y={H - 8} fontSize="11" fill="var(--text-dim)" textAnchor="end">{lab(pts[pts.length - 1][0])}</text>
        </svg>
      </div>
    )
  }
  return createPortal(
    <Modal open onClose={onClose} title={sym} wide>
      <div className="p-4 space-y-3">
        {body}
        <div className="flex gap-1 bg-[var(--bg-inset)] rounded-lg p-0.5 w-fit">
          {RANGES.map(([k]) => (
            <button key={k} onClick={() => { setRk(k); setHover(null) }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md ${rk === k ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-muted)]'}`}>{k}</button>
          ))}
        </div>
        <p className="text-[11px] text-[var(--text-dim)]">Daily closes, adjusted for splits and bonuses{livePrice ? '; last point is the live price' : ''}.</p>
      </div>
    </Modal>, document.body)
}

// clickable column header: first click sorts best-first, second click reverses
function SortTh({ k, sort, setSort, cls, title, children }) {
  const on = sort.k === k
  return (
    <th className={`${TH} ${cls} cursor-pointer select-none hover:text-[var(--text-primary)] ${on ? 'text-[var(--text-primary)]' : ''}`} title={title}
      onClick={() => setSort(on ? { k, d: -sort.d } : { k, d: 1 })}>
      {children}<span className={`ml-1 ${on ? 'opacity-80' : 'opacity-25 max-sm:hidden'}`}>{on ? (sort.d > 0 ? '▲' : '▼') : '↕'}</span>
    </th>
  )
}

function Mini({ label, value, sub, tone: t, title, note }) {
  return (
    <div className={`${CARD} px-4 py-3 min-w-0`} title={title}>
      <p className="text-xs text-[var(--text-dim)] uppercase tracking-wider mb-1 truncate">{label}</p>
      <p className={`text-sm font-semibold tabular-nums truncate ${t || 'text-[var(--text-primary)]'}`}>{value}</p>
      {sub && <p className={`text-xs font-semibold tabular-nums mt-0.5 truncate ${t || 'text-[var(--text-dim)]'}`}>{sub}</p>}
      {note && <div className="mt-1.5 pt-1.5 border-t border-[var(--border)] text-[11px] tabular-nums text-[var(--text-dim)] space-y-0.5">{note}</div>}
    </div>
  )
}

/** The stock / gold / liquid split as one bar with three labelled parts and the rupees for `amount`. */
function SplitBar({ w, amount }) {
  return (
    <>
      <div className="flex h-2.5 w-full rounded-full overflow-hidden bg-[var(--bg-inset)]">{K.map((k) => <div key={k} className={COLORS[k]} style={{ width: `${w[k] * 100}%` }} />)}</div>
      <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-1.5">
        {K.map((k) => (
          <div key={k} className="flex items-center gap-2 text-sm min-w-0">
            <span className={`w-2 h-2 rounded-full shrink-0 ${COLORS[k]}`} />
            <span className="text-[var(--text-secondary)] truncate">{NAMES[k]}</span>
            <span className="font-bold tabular-nums text-[var(--text-primary)]">{Math.round(w[k] * 100)}%</span>
            {amount > 0 && <span className="ml-auto text-xs text-[var(--text-dim)] tabular-nums">{inr(amount * w[k])}</span>}
          </div>))}
      </div>
    </>
  )
}

/** Trades table: how the price moved after the trade, to now or to the next opposite trade (utils/tradeOutcome). */
function Since({ o, sell }) {
  if (!o || o.pct == null) return <span className="text-[var(--text-dim)]">—</span>
  return (<>
    <span className={sell ? saleTone(o.pct) : toneZ(o.pct * 100)}>{salePct(o.pct)}</span>
    {sell && saleWord(o.pct) && <span className={`ml-1 text-[10px] font-semibold ${saleTone(o.pct)}`}>{saleWord(o.pct)}</span>}
    {o.endDate && <span className="ml-1 text-[10px] text-[var(--text-dim)]">to {short(o.endDate)}</span>}
  </>)
}
const sinceTitle = (o, sell) => (!o || o.pct == null ? '' : o.endDate ? `${sell ? 'Bought back' : 'Sold'} on ${short(o.endDate)} at ₹${num(o.end)}` : `Price now ₹${num(o.end)}`)

export default function PaperBookPage() {
  const { isAdmin, isResearch } = useAuth()
  const [data, setData] = useState(undefined)
  const [err, setErr] = useState('')
  const [hist, setHist] = useState(undefined)
  const [tab, setTabState] = useState(() => { try { const t = localStorage.getItem(LS + '-tab'); return t === 'paper' || t === 'rule' ? t : 'live' } catch { return 'live' } })
  const setTab = (t) => { setTabState(t); try { localStorage.setItem(LS + '-tab', t) } catch { /* ignore */ } }
  const [amount, setAmountState] = useState(() => { try { return Number(localStorage.getItem(LS + '-amount')) || 1000000 } catch { return 1000000 } })
  const setAmount = (v) => { setAmountState(v); try { localStorage.setItem(LS + '-amount', String(v)) } catch { /* ignore */ } }
  const [live, setLive] = useState(null)
  const [liveBusy, setLiveBusy] = useState(false)
  const [liveErr, setLiveErr] = useState('')
  const [chartSym, setChartSym] = useState(null)
  const [flash, setFlash] = useState({})
  const [sort, setSort] = useState({ k: 'rank', d: 1 })   // holdings sort: rank (default), pnl, pnlPct, today, value, stock
  const [open, setOpen] = useState(marketOpen())
  const [allTrades, setAllTrades] = useState(false)
  const [allSw, setAllSw] = useState(false)
  const [extra, setExtra] = useState({})   // prices of stocks sold earlier that the live list no longer has (fetched once a visit)
  const lastPx = useRef({})
  const livePx = (s) => live?.prices?.[s]?.price
  // stocks sold and not bought back since, outside the live list (holdings + this month's picks): their price once a visit,
  // for the trades' Since column (only the live list refreshes every minute)
  const loadSold = (d) => {
    const bk = d?.books?.H, tr = bk?.trades || []
    const listed = new Set([...(bk?.holdings || []).map((h) => h[0]), ...(bk?.target || []).map((t) => t[0])])
    const openSells = tr.filter((t, i) => t[1] === 'SELL' && isStock(t[2]) && !listed.has(t[2]) && !tr.slice(i + 1).some((u) => u[2] === t[2] && u[1] === 'BUY')).map((t) => t[2])
    const syms = [...new Set(openSells)].slice(-40)
    if (syms.length) getPaperLive(syms).then((r) => setExtra(r?.prices || {})).catch(() => { /* the column falls back to the last close */ })
  }

  const loadLive = (d) => {
    const b = d?.books?.H
    const syms = [...new Set([...(b?.holdings || []).map((h) => h[0]), ...(b?.target || []).map((t) => t[0])].filter((x) => x && x !== 'LIQUIDCASE'))].concat(['NIFTY500'])
    setLiveBusy(true)
    setLiveErr('')
    getPaperLive(syms).then((r) => {
      // flash a price green / red when it moved since the last refresh
      const fl = {}
      Object.entries(r?.prices || {}).forEach(([s, v]) => {
        const old = lastPx.current[s]
        if (old && v.price !== old) fl[s] = v.price > old ? 'up' : 'down'
        lastPx.current[s] = v.price
      })
      setFlash(fl); if (Object.keys(fl).length) setTimeout(() => setFlash({}), 1600)
      setLive(r); if (r && !Object.keys(r.prices || {}).length) setLiveErr('no prices returned') })
      .catch((e) => { setLive(null); setLiveErr(e.message || 'failed') }).finally(() => setLiveBusy(false))
  }

  useEffect(() => {
    if (!isResearch) return
    getPaperBook().then((d) => { setData(d || null); if (d) { loadLive(d); loadSold(d) } }).catch((e) => setErr(e.message || 'Could not load'))
    getNavHistory(signalCode(), { fresh: true }).then((h) => setHist(h && h.times?.length > RULE.look + 60 ? h : null)).catch(() => setHist(null))
  }, [isResearch])  // eslint-disable-line react-hooks/exhaustive-deps

  // auto-refresh live prices every 60 s while the market is open and the tab is visible
  useEffect(() => {
    if (!data) return
    const id = setInterval(() => {
      const o = marketOpen(); setOpen(o)
      if (o && document.visibilityState === 'visible') loadLive(data)
    }, 60000)
    return () => clearInterval(id)
  }, [data])  // eslint-disable-line react-hooks/exhaustive-deps

  // the rule (G's, with H's own limits) from the index fund's NAVs, plus any follow-through days the paper book records (none while
  // paper.py's book_ftd is off, as since 12 Nov 2026); a switch due at the next close is known a day early
  const ruleState = data?.books?.H?.rule_state || null
  const liftsKey = JSON.stringify(ruleState?.ftd_lifts || [])
  const limKey = JSON.stringify(data?.books?.H?.limits || null), valKey = JSON.stringify(valOf(data))
  const ruleOpt = useMemo(() => ({ floor: FLOOR, floorFrom: FLOOR_FROM, lifts: JSON.parse(liftsKey), limits: JSON.parse(limKey), val: JSON.parse(valKey) }), [liftsKey, limKey, valKey])
  const R = useMemo(() => (hist ? replay(hist, CAP, WORDS_STOCKS, ruleOpt) : null), [hist, ruleOpt])
  const N = useMemo(() => (hist && R ? nextDue(hist, R, CAP, WORDS_STOCKS, ruleOpt) : null), [hist, R, ruleOpt])
  const aFor = data?.ahead?.for && !data.ahead.error ? data.ahead.for : ''       // the day today's look-ahead is for: its limits hold from this morning
  const lim = ruleOpt.limits, at = N?.date || [R?.asOf || data?.updated || '', aFor].sort().pop(), LM = limitsAt(at, CAP, lim, ruleOpt.val)      // the limits that hold now (or at the switch due)
  const limSoon = lim && lim.day > at ? lim : null         // new limits still to come
  const mval = ruleOpt.val, valOn = !!mval && LM.read !== undefined          // the cheap / dear limit: sent with the snapshot, and started
  const bv = data?.books?.H?.val   // the reading in force on that day, in full: the one waiting for its first day, the look-ahead's, or the book's own
  const valNow = [bv?.next?.from && at >= bv.next.from ? bv.next : null, data?.ahead?.val && aFor && aFor <= at ? data.ahead.val : null, bv?.now].find((v) => v?.m && v.m === at.slice(0, 7)) || null
  const C = R ? checks(R, N, LM.cap, FLOOR, LM.gold) : null   // the Rule tab's four checks (the newer ones when a switch is due)
  const atFloor = !!C && C.x < 1 && fundShare(C.e, C.x, C.up, LM.cap) < FLOOR   // the guard's half is below the 20% minimum
  const fastLifted = !!C?.lift && !C.fast && C.fgap < -RULE.fastBand
  const b = data?.books?.H || null

  const view = useMemo(() => {
    if (!b) return null
    const lp = live?.prices || {}
    const todayIN = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10)
    // a quote counts for "today" only if it traded today: before 9:15 am (and on holidays / weekends) the feed still shows the
    // last session's price against the close before it, which is yesterday's move, already in the book's value
    const fresh = (L) => !!(L && L.time && new Date(L.time * 1000 + 5.5 * 3600e3).toISOString().slice(0, 10) === todayIN)
    const hold = (b.holdings || []).map((h) => {
      const [s, q, , px, val] = h
      const L = s === 'LIQUIDCASE' ? null : lp[s]
      const price = L ? L.price : px
      // bought today (opening or rebalance day): today's change counts from the buy price, not yesterday's close
      const boughtToday = h[8] && h[8] === new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10)
      const tdy = fresh(L)
      const prev = boughtToday && h[2] ? h[2] : tdy && L.prev ? L.prev : price
      const value = s === 'LIQUIDCASE' ? val : q * price
      const pnlAmt = h[2] && s !== 'LIQUIDCASE' ? q * (price - h[2]) : null
      return { row: h, price, value, pnlAmt, pnlPct: h[2] && s !== 'LIQUIDCASE' ? (price / h[2] - 1) * 100 : null,
        today: s === 'LIQUIDCASE' ? 0 : q * (price - prev), todayPct: tdy && prev ? (price / prev - 1) * 100 : null, fresh: tdy }
    })
    // stocks sorted by the chosen column (default momentum rank, strongest first); gold and liquid always at the bottom
    const grp = (h) => (h.row[0] === 'GOLDBEES' ? 1 : h.row[0] === 'LIQUIDCASE' ? 2 : 0)
    const key = { rank: (h) => h.row[7] ?? 999, pnl: (h) => -(h.pnlAmt ?? -1e9), pnlPct: (h) => -(h.pnlPct ?? -1e9), today: (h) => -(h.todayPct ?? -1e9),
      value: (h) => -h.value, stock: (h) => h.row[0] }[sort.k]
    hold.sort((x, y) => grp(x) - grp(y) || (sort.k === 'stock' ? key(x).localeCompare(key(y)) : key(x) - key(y)) * sort.d)
    const liveNav = hold.reduce((a, h) => a + h.value, 0)
    const today = hold.reduce((a, h) => a + h.today, 0)
    const gold = hold.filter((h) => h.row[0] === 'GOLDBEES').reduce((a, h) => a + h.value, 0)
    const stocks = hold.filter((h) => isStock(h.row[0])).reduce((a, h) => a + h.value, 0)
    const liquid = Math.max(0, liveNav - gold - stocks)
    const nStocks = hold.filter((h) => isStock(h.row[0])).length
    return { hold, gold, stocks, liquid, nStocks, liveNav, today, anyFresh: hold.some((h) => h.fresh), todayPct: liveNav - today > 0 ? (today / (liveNav - today)) * 100 : 0,
      held: new Set(hold.map((h) => h.row[0])), maxW: Math.max(1, ...hold.filter((h) => isStock(h.row[0])).map((h) => h.row[6])) }
  }, [b, live, sort])

  if (!isResearch) return <Navigate to="/dashboard" replace />
  if (err) return <p className="text-sm text-[var(--accent-rose)] p-4">{err}</p>
  if (data === undefined) return <PageLoading title="Loading the stock rule" />
  if (!data || !b || !view) return <p className="text-sm text-[var(--text-dim)] p-4">No snapshot of book H yet. It appears after the next morning run.</p>

  // the split: the rule's today (from the NAVs) or, if they did not load, the paper book's own split from the snapshot
  const snap = b.split ? { fund: b.split.FUND, gold: b.split.GOLD, liq: b.split.LIQ } : { fund: 0, gold: 0, liq: 1 }
  const now = R ? R.target : snap
  const tgt = N ? N.target : now                       // what to hold from the next close (a switch already known) or today
  const last = R?.log?.[0]
  const tot = Math.max(1, view.liveNav)
  const KEEP = Number(data.keep) || 45            // a held stock stays while its rank is within this (paper.py book_buf, sent with the snapshot)
  const weekly = data.pick === 'weekly', per = weekly ? 'week' : 'month', pickDay = DAYS[data.pick_day] || 'week'      // weekly picks from 4 Jan 2027
  // the picks: the paper book's target list (kept even while the rule has 0% in stocks), else what it holds
  const rankNow = Object.fromEntries((data.ranks || []).map((r) => [r[0], r[1]]))
  const ranksN = (data.ranks || []).length || 40   // how far the snapshot's rank list goes (top 50 from 12 Nov 2026)
  const twoRanks = (b.holdings || []).some((h) => h[9] != null)        // the rank on the day each stock was bought, sent since 25 Dec 2026
  // the morning the paper book starts again (paper.py book_restart): today's close buys a fresh list, which today's look-ahead already has
  const restartPicks = data.ahead?.restart && !data.ahead.error && data.ahead.for > (data.updated || '') ? (data.ahead.hold || []).filter((h) => isStock(h[0])) : []
  const picks = (restartPicks.length ? restartPicks.map((h) => ({ s: h[0], rank: h[4] })) : b.target?.length ? b.target.map((t) => ({ s: t[0], rank: t[2] })) : view.hold.filter((h) => isStock(h.row[0])).map((h) => ({ s: h.row[0], rank: h.row[7] })))
    .sort((x, y) => (rankNow[x.s] ?? 999) - (rankNow[y.s] ?? 999) || (x.rank ?? 999) - (y.rank ?? 999))   // strongest today first
  const each = picks.length ? (amount * tgt.fund) / picks.length : 0
  const moves = N ? K.map((k) => ({ k, d: (N.target[k] - now[k]) * amount })).filter((m) => Math.abs(m.d) > Math.max(500, LM.band * Math.max(N.target[m.k], now[m.k]) * amount)) : []
  const moveText = (m) => {
    if (m.k === 'fund') {
      if (N.target.fund < 1e-9) return [`SELL`, `all ${picks.length} stocks`, `about ${inr(Math.abs(m.d))}`]
      if (now.fund < 1e-9) return ['BUY', `the ${picks.length} stocks`, `${inr(Math.abs(m.d))} · ${inr(Math.abs(m.d) / Math.max(1, picks.length))} each`]
      return [m.d > 0 ? 'BUY' : 'SELL', `${inr(Math.abs(m.d))} across the ${picks.length} stocks`, `${inr(Math.abs(m.d) / Math.max(1, picks.length))} each`]
    }
    return [m.d > 0 ? 'BUY' : 'SELL', m.k === 'gold' ? 'Gold (GOLDBEES or a gold fund)' : 'Liquid fund', inr(Math.abs(m.d))]
  }

  // Nifty 500 at live prices: the same Rs 10 lakh in the index, moved by the index since the snapshot (n500_px = index level then)
  const nLive = live?.prices?.NIFTY500?.price, nBase = data.n500_px?.[1]
  const benchNow = b.bench && nLive && nBase ? b.bench * (nLive / nBase) : b.bench
  const vsN = b.bench ? (view.liveNav / benchNow - 1) * 100 : null
  const vsWord = (d) => (d == null ? '—' : Math.abs(d) < 0.05 ? 'Same as Nifty 500' : d > 0 ? `Ahead by ${Math.abs(d).toFixed(1)}%` : `Behind by ${Math.abs(d).toFixed(1)}%`)
  // the book as a fund: ₹10 on its first day (money added never moves it), moved by the live prices since the snapshot
  const fund = ruleNav(data), fundNow = fund.on ? fund : fund.trial
  const navNow = fundNow && b.nav > 0 ? fundNow.nav * (view.liveNav / b.nav) : null
  const gain = view.liveNav - b.invested, g0 = Math.abs(gain) < 1 ? 0 : gain   // under ₹1 is rounding, shown as 0
  // unrealised = what the stocks and gold still held are up or down on their cost; realised = the rest of the gain
  // (sales already made, plus the liquid fund's interest)
  const unreal = view.hold.reduce((a, h) => a + (h.pnlAmt || 0), 0), real = g0 - unreal
  const rz = (v) => (Math.abs(v) < 1 ? '₹0' : `${sgn(v)}${inr(Math.abs(v))}`)
  const days = b.start ? Math.max(0, Math.round((Date.now() - new Date(b.start + 'T00:00:00+05:30').getTime()) / 86400e3)) : 0
  const liveAt = live?.at ? new Date(live.at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : null
  const trades = [...(b.trades || [])].reverse()
  // how each trade turned out, to judge the rule: the price now (live where the page has it), or the next opposite trade's price
  const pxNow = (s) => (s === 'LIQUIDCASE' ? null : livePx(s) ?? extra[s]?.price ?? lastClose(data, s) ?? (b.holdings || []).find((h) => h[0] === s)?.[3] ?? null)
  const outsOld = outcomes((b.trades || []).map((t) => ({ key: t[2], side: t[1] === 'BUY' ? 'buy' : 'sell', date: t[0], price: t[4], qty: t[3] })), pxNow)
  const outs = [...outsOld].reverse()   // newest first, like trades
  const sales = lastAndAllSales(outsOld.filter((o) => isStock(o.key)))
  const nS = (n) => `${n} stock${n === 1 ? '' : 's'}`

  return (
    <div className="space-y-4">
      {/* header, like the Fund rule page */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h2 className="text-base font-bold text-[var(--text-primary)]">Stock rule <span className="text-xs font-medium text-[var(--text-dim)]">· 15 momentum stocks + gold · book H</span></h2>
        <div className="flex items-center gap-2 text-xs flex-wrap">
          {N ? <span className="px-2.5 py-1 rounded-lg font-semibold bg-amber-500/10 text-amber-400">{N.past ? 'Switched' : 'Switch'} at the {short(N.date)} close to {stocksSplit(N.target)}</span>
            : <span className="px-2.5 py-1 rounded-lg font-semibold bg-lime-500/10 text-lime-400">Hold {stocksSplit(now)}</span>}
          <span className="text-[var(--text-dim)]">{R ? `Signal to ${day(R.asOf)}` : hist === undefined ? 'Loading the signal…' : `Book split at ${day(data.updated)}`}</span>
          <Link to="/admin/fund-rule" className="px-2 py-1 rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)]">Fund rule (G)</Link>
        </div>
      </div>
      {hist === null && <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm font-semibold text-amber-400">Could not load the index fund's prices (api.mfapi.in), so this shows the paper book's split from its last update.</div>}
      {restartPicks.length > 0 && <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-xs text-[var(--text-secondary)]"><span className="font-semibold text-sky-300">The paper book starts again at the {day(data.ahead.for)} close with ₹10 lakh.</span> The Live tab already shows its {restartPicks.length} stocks and split; the Paper tab shows the old book until the next morning update.</div>}
      {!isAdmin && <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-inset)] px-4 py-2.5 text-xs text-[var(--text-muted)]">Shared with you as a learning record: a mechanical rule and its paper book, run by Jagadeesh. Information, not a recommendation; nothing here is personal advice.</div>}

      {/* three tabs, as on the Fund rule page */}
      <div>
        <div role="tablist" className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg-inset)] p-1">
          {[['live', Target, 'Live', 'what to hold now'], ['paper', FlaskConical, 'Paper', '₹10 lakh on paper'], ['rule', BookOpen, 'Rule', 'picks, signals & back-test']].map(([k, Icon, t, sub]) => { const on = tab === k; return (
            <button key={k} role="tab" aria-selected={on} onClick={() => setTab(k)} className={`flex items-center justify-center gap-2 rounded-lg py-2.5 px-2 text-sm font-semibold transition-all ${on ? 'bg-sky-500 text-white shadow-md' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'}`}>
              <Icon size={15} />{t}<span className={`max-md:hidden text-xs font-normal ${on ? 'text-white/80' : 'text-[var(--text-dim)]'}`}>· {sub}</span>
            </button>) })}
        </div>
        <p className="mt-2 text-xs text-[var(--text-dim)]">{tab === 'live' ? 'What the rule holds now, what to do at the next close, and the 15 stocks with amounts.' : tab === 'paper' ? `₹10 lakh following the rule since ${day(b.start)} (day ${days + 1}; judge it after about 3 months), updated every weekday morning.` : 'Why the rule says what it says today, how the stocks are picked, and the 2015–2026 back-test.'}</p>
      </div>

      {/* LIVE */}
      {tab === 'live' && (<>
        <div className={`${CARD} px-4 py-3`}>
          <div className="flex items-center justify-between gap-3 flex-wrap mb-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-dim)]">{N ? `Target from the ${day(N.date)} close` : 'Target today'}</p>
            <label className="flex items-center gap-1.5 text-xs text-[var(--text-dim)]">for
              <span className="flex items-center rounded-lg border border-[var(--border)] bg-[var(--bg-input)] px-2"><span className="text-sm text-[var(--text-dim)]">₹</span>
                <input type="number" min="0" step="10000" value={amount} onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))} aria-label="Amount"
                  className="w-28 bg-transparent py-1 pl-1 text-sm text-[var(--text-primary)] tabular-nums outline-none" /></span>
            </label>
          </div>
          <SplitBar w={tgt} amount={amount} />
        </div>

        <div className={`rounded-xl border overflow-hidden ${N ? 'border-amber-500/40 bg-amber-500/5' : 'border-[var(--border)] bg-[var(--bg-card)]'}`}>
          <div className={HEAD}>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">{N ? (N.past ? `Switched at the ${day(N.date)} close` : `Action: switch at the ${day(N.date)} close`) : 'No action'}</h3>
            <span className="text-xs text-[var(--text-dim)]">checks: Friday's close (switch on Monday) · new picks {day(data.next_rebalance)}</span>
          </div>
          <div className="px-4 py-3 space-y-2">
            {N ? <p className="text-xs text-[var(--text-muted)]"><span className="font-semibold text-amber-400">From the {day(N.date)} close: {stocksSplit(N.target)}.</span> {N.why}. Decided on the {day(R.asOf)} close{N.past ? `, done at the ${day(N.date)} close; this page catches up once that day's prices are in. Trades not placed yet can still go in now.` : ", so the trades can go in near that day's close (about 3:20 pm)."}</p>
              : last && <p className="text-xs text-[var(--text-muted)]"><span className="font-semibold text-[var(--text-secondary)]">Since {day(last.date)}: {stocksSplit(last.target)}.</span> {last.why}.</p>}
            {N ? moves.map((m) => { const [side, what, amt] = moveText(m); return (
              <div key={m.k} className="flex items-baseline gap-3 flex-wrap text-sm">
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${side === 'BUY' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-[var(--accent-rose)]'}`}>{side}</span>
                <span className="font-semibold text-[var(--text-primary)]">{what}</span>
                <span className="text-xs text-[var(--text-dim)] tabular-nums">{amt}</span>
              </div>) })
              : <p className="text-sm font-semibold text-emerald-400">Hold {stocksSplit(now)}. Nothing to do until the rule changes or the next picks.</p>}
            <p className="text-[11px] text-[var(--text-dim)]">Amounts are for {inr(amount)}. Stocks trade near the close; a stock stuck at its circuit limit waits for the next day. Rule output, not advice.</p>
          </div>
        </div>

        <div className={`${CARD} overflow-hidden`}>
          <div className={HEAD}>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">This {per}'s {picks.length} stocks</h3>
            <span className="text-xs text-[var(--text-dim)]">{tgt.fund > 1e-9 ? `${inr(each)} each · equal weight` : 'not held while the rule has 0% in stocks'} · new picks {day(data.next_rebalance)}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {picks.map((p) => { const price = livePx(p.s) ?? lastClose(data, p.s); const rn = rankNow[p.s]; return (
              <button key={p.s} onClick={() => setChartSym(p.s)} className="flex items-center gap-3 px-4 py-2 text-left border-b border-[var(--border-row)] hover:bg-[var(--bg-hover)] min-w-0">
                <span className={`w-8 shrink-0 whitespace-nowrap text-right text-xs font-semibold tabular-nums ${rn == null || rn > KEEP ? 'text-amber-400' : 'text-[var(--text-dim)]'}`} title={`Momentum rank today (kept while in the top ${KEEP})`}>{rn ?? (data.ser?.[p.s] ? 'out' : `>${ranksN}`)}</span>
                <span className="text-sm font-semibold text-[var(--text-primary)] truncate">{p.s}</span>
                <span className="ml-auto shrink-0 text-xs text-[var(--text-dim)] tabular-nums">{price ? `₹${num(price)}` : ''}{tgt.fund > 1e-9 && price ? ` · ≈ ${Math.floor(each / price)} sh` : ''}</span>
              </button>) })}
          </div>
          <p className="px-4 py-2.5 text-[11px] text-[var(--text-dim)]">Left: momentum rank today; a stock that drops below {KEEP} is replaced on {day(data.next_rebalance)}. Tap a stock for its chart.{tgt.fund > 1e-9 ? ` Share counts are rounded down at the ${Object.keys(live?.prices || {}).length ? 'live' : 'last'} price.` : ''}</p>
        </div>
      </>)}

      {/* PAPER */}
      {tab === 'paper' && (<>
        {(() => {   // a switch the rule has made (today's close or earlier) that this book has not recorded yet: it records each close the next morning
          const sw = N ? { date: N.date, target: N.target } : last ? { date: last.date, target: last.target } : null
          const todayIN = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10)
          if (!sw || !(sw.date > (data.updated || '')) || sw.date > todayIN) return null
          return <p className="rounded-xl border border-amber-500/40 bg-amber-500/5 px-4 py-2.5 text-xs text-[var(--text-muted)]"><span className="font-semibold text-amber-400">{sw.date === todayIN ? "Switch at today's close" : `Switched at the ${day(sw.date)} close`} to {stocksSplit(sw.target)}.</span> This book records it in the morning update after that close (about 8 am); until then it shows the holdings from before the switch.</p>
        })()}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Mini label={navNow ? `Value · NAV ₹${navNow.toFixed(2)}` : 'Value'} value={inr(view.liveNav)} sub={`${sgn(g0)}${inr(Math.abs(g0))} · ${pct2(b.invested ? (g0 / b.invested) * 100 : 0)}`} tone={toneZ(g0)}
            title="NAV: the whole book as one price, ₹10 on its first day. Gain since the book started. Realised: sales already made plus the liquid fund's interest. Unrealised: stocks and gold still held, against their cost."
            note={<><p>Since {day(b.start).replace(/ \d{4}$/, '')}:</p><p className="flex justify-between gap-2"><span>Realised</span><span className={toneZ(real)}>{rz(real)}</span></p><p className="flex justify-between gap-2"><span>Unrealised</span><span className={toneZ(unreal)}>{rz(unreal)}</span></p></>} />
          <Mini label="Today" value={live && view.anyFresh ? `${sgn(view.today)}${inr(Math.abs(view.today))}` : '—'} sub={live ? (view.anyFresh ? pct2(view.todayPct) : 'no trades yet today') : liveBusy ? 'loading…' : `no live prices${liveErr ? ': ' + liveErr : ''}`} tone={live && view.anyFresh ? toneZ(view.today) : ''} />
          <Mini label={`vs Nifty 500${nLive && nBase ? ' · live' : ''}`} value={vsWord(vsN)} sub={b.bench ? `Nifty: ${lakhs(benchNow)}` : ''} tone={vsN == null || Math.abs(vsN) < 0.05 ? 'text-[var(--text-muted)]' : tone(vsN)}
            title="Book value now against the same ₹10 lakh put in the Nifty 500 on the start day" />
          <Mini label="Split now" value={`${Math.round((view.stocks / tot) * 100)} / ${Math.round((view.gold / tot) * 100)} / ${Math.round((view.liquid / tot) * 100)}%`} sub="stocks / gold / liquid" />
        </div>

        <div className={`${CARD} overflow-hidden`}>
          <div className={HEAD}>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Holdings <span className="text-xs font-medium text-[var(--text-dim)]">· {view.nStocks} stocks + gold + liquid{twoRanks && <span className="max-sm:hidden"> · rank: when bought → now</span>}</span></h3>
            <div className="flex items-center gap-2 text-xs">
              {open && live && <span className="flex items-center gap-1.5 text-emerald-400 font-semibold"><span className="relative flex w-2 h-2"><span className="absolute inline-flex w-full h-full rounded-full bg-emerald-400 opacity-60 animate-ping" /><span className="relative inline-flex w-2 h-2 rounded-full bg-emerald-400" /></span>Live</span>}
              <span className="text-[var(--text-dim)]">{liveAt ? `${open ? 'Updated' : 'Last price'} ${liveAt}${open ? ' · every minute' : ''}` : `Closing prices ${day(data.updated)}`}</span>
              <button onClick={() => loadLive(data)} disabled={liveBusy} title="Refresh live prices"
                className="p-1.5 rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-50">
                <RefreshCw size={13} className={liveBusy ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-[var(--border-light)] bg-[var(--bg-inset)]">
                  <SortTh k="rank" sort={sort} setSort={setSort} cls="text-right sm:w-12" title={`${twoRanks ? 'Momentum rank on the day it was bought → now' : 'Momentum rank today'} (replaced at the next picks if below ${KEEP})`}><span className="max-sm:hidden">Rank</span><span className="sm:hidden">#</span></SortTh>
                  <SortTh k="stock" sort={sort} setSort={setSort} cls="text-left">Stock</SortTh><th className={`${TH} ${PH} text-right`}>Qty</th><th className={`${TH} ${PH} text-right`}>Avg</th>
                  <th className={`${TH} text-right`}>Price</th><SortTh k="today" sort={sort} setSort={setSort} cls="text-right">Today</SortTh>
                  <SortTh k="value" sort={sort} setSort={setSort} cls={`${PH} text-right`}>Value</SortTh><SortTh k="pnl" sort={sort} setSort={setSort} cls={`${PH} text-right`} title="Sorts by rupee gain or loss (▲ biggest gain first, ▼ biggest loss first); click % to sort by percent">P&amp;L</SortTh><SortTh k="pnlPct" sort={sort} setSort={setSort} cls="text-right" title="Sorts by % gain or loss">%</SortTh>
                  <th className={`${TH} ${PH} text-left`}>Weight</th>
                </tr>
              </thead>
              <tbody>
                {view.hold.map(({ row: [s, q, avg, , , , , rank, , rank0], price, value, todayPct }) => {
                  const g = s === 'GOLDBEES', lq = s === 'LIQUIDCASE'
                  const pnl = avg ? (price / avg - 1) * 100 : null
                  const pnlAmt = avg && !lq ? q * (price - avg) : null
                  const w = Math.round((value / tot) * 1000) / 10
                  return (
                    <tr key={s} onClick={() => !lq && setChartSym(s)} className={`border-b border-[var(--border-row)] last:border-0 hover:bg-[var(--bg-hover)] ${lq ? '' : 'cursor-pointer'} ${g ? 'bg-amber-500/5' : lq ? 'bg-sky-500/5' : ''}`}>
                      <td className={`${TD} text-right font-semibold ${g || lq ? 'text-[var(--text-dim)]' : rank == null || rank > KEEP ? 'text-[var(--accent-rose)]' : rank > KEEP - 10 ? 'text-amber-400' : 'text-[var(--text-primary)]'} whitespace-nowrap`} title={!g && !lq && rank == null ? (data.ser?.[s] ? `Not ranked: NSE moved it to its ${data.ser[s]} group, and the rule ranks only the normal EQ group` : 'Not ranked: no longer in the rule’s 1,000 stocks') : undefined}>{!g && !lq && twoRanks && rank0 != null && <span className="font-normal text-[var(--text-dim)] max-sm:hidden">{rank0} → </span>}{g || lq ? '—' : rank == null ? 'out' : rank}</td>
                      <td className={`${TD} text-left font-semibold ${g ? 'text-amber-400' : lq ? 'text-sky-400' : 'text-[var(--text-primary)]'}`}>{s}{lq && <span className="ml-1.5 text-[10px] font-medium text-[var(--text-dim)] max-sm:hidden">liquid</span>}{!g && !lq && twoRanks && rank0 != null && <span className="block text-[11px] font-normal text-[var(--text-dim)] sm:hidden">was rank {rank0}</span>}</td>
                      <td className={`${TDS} ${PH} text-right`}>{num(q)}</td>
                      <td className={`${TDS} ${PH} text-right`}>{num(avg)}</td>
                      <td className={`${TD} text-right transition-colors duration-700 ${flash[s] === 'up' ? 'bg-emerald-500/20 text-emerald-300' : flash[s] === 'down' ? 'bg-rose-500/20 text-rose-300' : 'text-[var(--text-secondary)]'}`}>{num(price)}</td>
                      <td className={`${TD} text-right ${todayPct == null ? 'text-[var(--text-dim)]' : toneZ(todayPct)}`}>{todayPct == null ? '—' : pct(todayPct)}</td>
                      <td className={`${TD} ${PH} text-right text-[var(--text-primary)]`}>{inr(value)}</td>
                      <td className={`${TD} ${PH} text-right font-semibold ${pnlAmt == null ? 'text-[var(--text-dim)]' : toneZ(pnl)}`}>{pnlAmt == null ? '—' : <>{sgn(pnlAmt)}{inr(Math.abs(pnlAmt))}</>}</td><td className={`${TD} text-right ${pnl == null ? 'text-[var(--text-dim)]' : toneZ(pnl)}`}>{pnl == null ? '—' : pct(pnl)}</td>
                      <td className={`${TDS} ${PH} text-left`}>
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 rounded-full bg-[var(--bg-inset)] overflow-hidden">
                            <div className={`h-full rounded-full ${g ? 'bg-amber-400' : lq ? 'bg-slate-400' : 'bg-lime-400'}`} style={{ width: `${g || lq ? 100 : Math.min(100, (w / view.maxW) * 100)}%` }} />
                          </div>
                          <span className="text-xs">{w}%</span>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>

        {trades.length > 0 && <div className={`${CARD} overflow-hidden`}>
          <div className={HEAD}>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Trades <span className="text-xs font-medium text-[var(--text-dim)]">· newest first</span></h3>
            <span className="text-xs text-[var(--text-dim)]">{trades.length} so far · at the close · {b.costs > 0 ? `costs ${inr(b.costs)} so far` : 'trading costs not counted'}</span>
          </div>
          {sales.all && <SalesCheck items={sales.all.from === sales.all.to ? [{ label: `Since the ${short(sales.all.to)} sale (${nS(sales.all.n)})`, s: sales.all }]
            : [{ label: `Since the last sale, ${short(sales.last.to)} (${nS(sales.last.n)})`, s: sales.last }, { label: `All sales since ${short(sales.all.from)} (${nS(sales.all.n)})`, s: sales.all }]}
            note="Each sale against the price now, or its buy-back price once bought back: red, the price rose after we sold (a gain missed); green, it fell (a loss saved)." />}
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr className="border-b border-[var(--border-light)] bg-[var(--bg-inset)]">
                <th className={`${TH} text-left`}>Date</th><th className={`${TH} text-left`}>Trade</th><th className={`${TH} text-left`}>Stock</th>
                <th className={`${TH} ${PH} text-right`}>Qty</th><th className={`${TH} ${PH} text-right`}>Price</th><th className={`${TH} text-right`}>Amount</th><th className={`${TH} ${PH} text-right`} title="The price now against this trade's price; once a sale is bought back (or a buy sold), up to that trade's price">Since</th><th className={`${TH} ${PH} text-left`}>Why</th>
              </tr></thead>
              <tbody>
                {trades.slice(0, allTrades ? trades.length : 10).map((t, i) => (
                  <tr key={`${t[0]}-${t[2]}-${i}`} className="border-b border-[var(--border-row)] last:border-0">
                    <td className={`${TDS} text-left`}>{short(t[0])}</td>
                    <td className={`${TD} text-left`}><span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${t[1] === 'BUY' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-[var(--accent-rose)]'}`}>{t[1]}</span></td>
                    <td className={`${TD} text-left font-semibold text-[var(--text-primary)]`}>{t[2]}</td>
                    <td className={`${TDS} ${PH} text-right`}>{num(t[3])}</td>
                    <td className={`${TDS} ${PH} text-right`}>{num(t[4])}</td>
                    <td className={`${TD} text-right text-[var(--text-primary)]`}>{inr(t[5])}<div className="sm:hidden text-[11px]" title={sinceTitle(outs[i], t[1] === 'SELL')}><Since o={outs[i]} sell={t[1] === 'SELL'} /></div></td>
                    <td className={`${TD} ${PH} text-right`} title={sinceTitle(outs[i], t[1] === 'SELL')}><Since o={outs[i]} sell={t[1] === 'SELL'} /></td>
                    <td className={`${TD} ${PH} text-left text-xs text-[var(--text-dim)]`}>{t[6]}</td>
                  </tr>))}
              </tbody>
            </table>
          </div>
          {trades.length > 10 && <button onClick={() => setAllTrades(!allTrades)} className="px-4 py-2.5 text-xs font-semibold text-sky-300 hover:text-sky-200">{allTrades ? 'Show fewer' : `Show all ${trades.length}`}</button>}
        </div>}
        <p className="text-xs text-[var(--text-dim)]">Tap a stock for its chart · paper trading only · information, not advice. Books A to F were retired on 24 Oct 2026; their final values are on the Momentum Paper Books page.</p>
      </>)}

      {/* RULE */}
      {tab === 'rule' && (<>
        {R ? <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              ['12 months', C.r12 >= RULE.hi ? 'strong' : C.r12 < RULE.lo ? 'weak' : 'normal', `The index fund ${C.r12 < 0 ? 'fell' : 'rose'} ${ap(C.r12)} in a year`, C.e === RULE.eLo ? 'Base share 20% in stocks' : C.e === RULE.eHi ? (LM.cap < RULE.eHi ? `Base share 80%, held at most ${p0(LM.cap)}` : 'Base share 80% in stocks') : 'Base share 50% in stocks', C.e === RULE.eMid ? 'ok' : C.e === RULE.eLo ? 'warn' : 'good'],
              ['Recent weeks', C.x < 1 ? 'guard on' : C.lift ? 'lifted' : C.up ? 'notch up' : 'quiet', `${ap(C.gap)} ${C.gap < 0 ? 'below' : 'above'} the 50-day average`, C.x < 1 ? (atFloor ? 'Stocks held at the 20% minimum' : 'Half the stock money parked in gold') : C.lift ? `Follow-through day on ${day(C.lift[0])}: guard lifted early` : C.up ? (C.e >= LM.cap ? `Already at the ${p0(LM.cap)} maximum` : 'One step more in stocks') : 'Base share stays', C.x < 1 ? 'warn' : C.lift || C.up ? 'good' : 'ok'],
              ['Sharp fall', C.fast ? 'yes' : fastLifted ? 'lifted' : 'no', `${ap(C.fgap)} ${C.fgap < 0 ? 'below' : 'above'} the 20-day average`, C.fast ? 'Stock money above the 20% minimum waits in liquid' : fastLifted ? `Follow-through day on ${day(C.lift[0])}: back in stocks` : 'Nothing moved to liquid for this', C.fast ? 'bad' : fastLifted ? 'good' : 'ok'],
              ['Gold limit', C.goldOver > 0.001 ? 'hit' : 'not hit', `Gold is never more than ${p0(LM.gold)}`, C.goldOver > 0.001 ? `${Math.round(C.goldOver * 100)}% waits in liquid instead` : 'All the rest is in gold', C.goldOver > 0.001 ? 'warn' : 'ok'],
            ].map(([t, state, l1, l2, tn]) => (
              <div key={t} className={`${CARD} px-4 py-3 min-w-0`}>
                <div className="flex items-center justify-between gap-2"><p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-dim)]">{t}</p>
                  <span className={`shrink-0 whitespace-nowrap px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${tn === 'good' ? 'bg-emerald-500/15 text-emerald-400' : tn === 'warn' ? 'bg-amber-500/15 text-amber-400' : tn === 'bad' ? 'bg-rose-500/15 text-[var(--accent-rose)]' : 'bg-[var(--bg-inset)] text-[var(--text-muted)]'}`}>{state}</span></div>
                <p className="mt-1.5 text-sm text-[var(--text-primary)]">{l1}</p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">{l2}</p>
              </div>
            ))}
          </div>
          {mval && (() => {   // the month's cheap / dear limit on stocks (paper.py val_cap): its own strip, the fifth check
            const r = valOn ? LM.read : null, normal = valOn ? LM.base : (limSoon?.smax ?? LM.cap)
            const hi = { C: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400', N: 'border-sky-500/40 bg-sky-500/10 text-sky-300', D: 'border-amber-500/40 bg-amber-500/10 text-amber-400' }
            const said = !valOn ? `From ${day(mval.day)} the most in stocks follows the market’s price.`
              : `${r === 'C' ? 'The Nifty 500 is cheap against its own last 10 years' : r === 'D' ? 'The Nifty 500 is dear against its own last 10 years, and company profits are not speeding up' : r === 'N' ? (valNow?.base === 'D' ? 'The Nifty 500 is dear, but company profits are speeding up, so the month counts as normal' : 'The Nifty 500 is neither cheap nor dear against its own last 10 years') : 'No cheap / dear reading yet, so the month counts as normal'}: stocks up to ${p0(LM.cap)}${LM.est ? ' until this month’s reading is in (with the morning update)' : ' this month'}.`
            return (
              <div className={`${CARD} px-4 py-3`}>
                <div className="flex items-center justify-between gap-x-4 gap-y-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-dim)]">Market price</p>
                    <span className={`shrink-0 whitespace-nowrap px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${r === 'C' ? 'bg-emerald-500/15 text-emerald-400' : r === 'D' ? 'bg-amber-500/15 text-amber-400' : 'bg-[var(--bg-inset)] text-[var(--text-muted)]'}`}>{!valOn ? `from ${short(mval.day)}` : r ? READ[r] : 'no reading'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold max-sm:w-full">
                    <span className="max-sm:hidden font-normal text-[var(--text-dim)]">Most in stocks</span>
                    {[['C', 'Cheap', mval.cheap], ['N', 'Normal', normal], ['D', 'Dear', mval.dear]].map(([k, t, v]) => (
                      <span key={k} className={`whitespace-nowrap text-center px-2 py-1 rounded-lg border max-sm:flex-1 ${r === k ? hi[k] : 'border-[var(--border)] text-[var(--text-dim)]'}`}>{t} {p0(v)}</span>))}
                  </div>
                </div>
                <p className="mt-1.5 text-sm text-[var(--text-primary)]">{said}</p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">Read on the month’s first trading day: the Nifty 500’s P/E, P/B and dividend yield against their own last 10 years. Cheap when two of the three are in the cheaper half; dear when two are in the dearest fifth and company profits are not speeding up.{valOn && valNow?.pl?.length === 3 ? ` This month: P/E at ${Math.round(valNow.pl[0] * 100)}, P/B at ${Math.round(valNow.pl[1] * 100)}, yield at ${Math.round(valNow.pl[2] * 100)}, where 0 is the cheapest of those 10 years and 100 the dearest.` : ''}</p>
              </div>)
          })()}
          <p className="text-xs text-[var(--text-dim)] -mt-1">{N ? `Checks from the ${day(R.asOf)} close; the switch is at the ${day(N.date)} close. ` : ''}The same checks as the Fund rule page, on the Midcap150 Momentum 50 index fund's price: the week's last close and the month's last close{N ? '' : '; the switch is at the next close'}. Here stocks are at most {p0(LM.cap)} of the money{valOn ? ' this month' : ''} (80% on that page) and never below 20% (taken from liquid first, then gold), and gold at most {p0(LM.gold)}.{limSoon ? ` From ${day(limSoon.day)}: at most ${p0(limSoon.smax)} in stocks and ${p0(limSoon.gmax)} in gold.` : ''}</p>
        </> : <p className="text-sm text-[var(--text-dim)]">{hist === undefined ? 'Loading the index fund\'s prices…' : 'The index fund\'s prices did not load, so the four checks are not shown.'}</p>}

        <div className={`${CARD} overflow-hidden`}>
          <div className={HEAD}><h3 className="text-sm font-bold text-[var(--text-primary)]">When it trades</h3><span className="text-xs text-[var(--text-dim)]">{weekly ? 'about 40 days a year' : ''}</span></div>
          <div className="divide-y divide-[var(--border-row)]">
            {[['Monday', 'Market check, from Friday’s close. Money moves between stocks, gold and the liquid fund only when a check above changes, about 6 times a year.'],
              [weekly ? pickDay : 'Once a month', `Stock picks, from ${weekly && data.pick_day > 0 ? DAYS[data.pick_day - 1] + '’s' : 'the previous'} close. A stock that ranks below ${KEEP} is sold and the best new one takes its place${weekly ? ': about one a week' : ''}.`],
              ['Month’s first day', mval ? 'The 12-month check, and the cheap / dear reading that sets the most in stocks for the month.' : 'The 12-month check.'],
              ['Small drifts', `Left alone. Stocks and gold are put right on those days only when more than ${p0(LM.band)} away from their share.`]].map(([w, t]) => (
              <div key={w} className="px-4 py-2.5 sm:flex sm:gap-4">
                <p className="sm:w-36 shrink-0 text-sm font-semibold text-[var(--text-primary)]">{w}</p><p className="min-w-0 text-sm text-[var(--text-secondary)]">{t}</p>
              </div>))}
          </div>
        </div>

        <div className={`${CARD} overflow-hidden`}>
          <div className={HEAD}><h3 className="text-sm font-bold text-[var(--text-primary)]">How the 15 stocks are picked</h3><span className="text-xs text-[var(--text-dim)]">{weekly ? `every ${pickDay}, from the close before` : "once a month, at the month's last close"}</span></div>
          <ol className="px-4 py-3 space-y-1.5 text-sm text-[var(--text-secondary)] list-decimal list-inside">
            <li><span className="font-semibold text-[var(--text-primary)]">List:</span> the 1000 most-traded NSE stocks (6-month median), only those trading at least ₹2 crore a day.</li>
            <li><span className="font-semibold text-[var(--text-primary)]">Score:</span> the 6-month return divided by its volatility, so steady risers rank above jumpy ones.</li>
            <li><span className="font-semibold text-[var(--text-primary)]">Keep:</span> a stock held stays while it ranks in the top {KEEP}.</li>
            <li><span className="font-semibold text-[var(--text-primary)]">New buys:</span> the best-ranked fresh names (not in the top 100 three months ago), skipping one that moves too closely with two already picked.</li>
            <li><span className="font-semibold text-[var(--text-primary)]">Weights:</span> equal, 1/15 of the stock money each.</li>
          </ol>
        </div>

        <div className={`${CARD} overflow-hidden`}>
          <div className={HEAD}><h3 className="text-sm font-bold text-[var(--text-primary)]">Back-test</h3><span className="text-xs text-[var(--text-dim)]">Jul 2015 – Dec 2026 · the rule from 4 Jan 2027 · 0.2% per trade</span></div>
          <div className="px-4 py-3 grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[['Before tax', '31.1%', 'a year · Nifty 500 12.7%'], ['After tax', '26.1%', 'a year · tax paid each April'], ['Worst fall', '−15.4%', 'Nifty 500 −38.1%'], ['Worst 12 months', '−8.9%', 'after tax · 5% of 12-month spans lost']].map(([l, v, s]) => (
              <div key={l} className="rounded-xl border border-[var(--border)] bg-[var(--bg-inset)] px-3 py-2.5 min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-dim)]">{l}</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-[var(--text-primary)]">{v}</p>
                <p className="text-[11px] text-[var(--text-dim)]">{s}</p>
              </div>))}
          </div>
          <div className="px-4 pb-3 overflow-x-auto">
            <table className="w-full max-w-md">
              <thead><tr className="border-b border-[var(--border-light)]"><th className={`${TH} text-left !px-0`}>Year</th><th className={`${TH} text-right`}>H, before tax</th><th className={`${TH} text-right`}>Nifty 500</th></tr></thead>
              <tbody>
                {BT_YEARS.map(([y, h, n]) => (
                  <tr key={y} className="border-b border-[var(--border-row)] last:border-0">
                    <td className={`${TDS} text-left !px-0`}>{y}</td>
                    <td className={`${TD} text-right font-semibold ${tone(h)}`}>{pct(h)}</td>
                    <td className={`${TD} text-right ${tone(n)}`}>{pct(n)}</td>
                  </tr>))}
              </tbody>
            </table>
          </div>
          <p className="px-4 pb-3 text-[11px] text-[var(--text-dim)]">Expect less than this. Three stocks made nearly 6 points a year of it (Adani Green in 2020, HEG in 2018, Cupid in 2024); without them the rule made 20.3% a year after tax, with a worst fall of −15.7%. On 16 random lists with a third of the stocks left out it made 23.3% a year after tax on average, with worst falls of −16.8% on average and −17.5% at the deepest. The cheap / dear limit on stocks (from 4 Jan 2027) added about 1 point a year: it helped most in 2015, 2022 and 2026 and cost some in 2016, 2017 and 2021. Without it the rule made 24.9% a year after tax with a worst fall of −15.6%, and −22.7% at the deepest on the 16 lists. After tax, the worst 3 years made 11.9% a year (median 26.5%) and the worst 5 years 18.7% (median 28.2%). Tested and left out, because each made less or fell more: stop-loss, taking profit, trailing stops, selling when India VIX is high, filters on P/E and profit growth, picking by company size, shorting index futures. Without dividends and without the broker’s charge of about ₹15 for each stock sold. A back-test, not a forecast{isAdmin ? <>; <a href={REPORT_URL} target="_blank" rel="noreferrer" className="font-semibold text-sky-300 hover:text-sky-200">older report</a></> : ''}.</p>
        </div>

        {R && R.log.length > 0 && <div className={`${CARD} overflow-hidden`}>
          <div className={HEAD}><h3 className="text-sm font-bold text-[var(--text-primary)]">Switches</h3><span className="text-xs text-[var(--text-dim)]">{R.log.length} since {day(R.full[0][0])} · newest first</span></div>
          <div className="divide-y divide-[var(--border-row)]">
            {R.log.slice(0, allSw ? R.log.length : 6).map((l) => (
              <div key={l.date} className="px-4 py-2.5">
                <div className="flex items-center gap-2 flex-wrap text-sm"><span className="font-semibold text-[var(--text-primary)] tabular-nums">{day(l.date)}</span><span className="text-[var(--text-secondary)]">{stocksSplit(l.target)}</span></div>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">{l.why}</p>
              </div>))}
          </div>
          {R.log.length > 6 && <button onClick={() => setAllSw(!allSw)} className="px-4 py-2.5 text-xs font-semibold text-sky-300 hover:text-sky-200">{allSw ? 'Show fewer' : `Show all ${R.log.length} switches`}</button>}
        </div>}
      </>)}

      {isAdmin && <ResearchViewers />}
      {chartSym && <BigChart data={data} sym={chartSym} livePrice={livePx(chartSym)} onClose={() => setChartSym(null)} />}
    </div>
  )
}
