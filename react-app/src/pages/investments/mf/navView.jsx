// Mutual fund NAV (Mutual Funds → Insights → NAV): the family's mutual funds followed like one fund, with a NAV that
// started at 10. New money buys units and withdrawals sell units, so only the market moves the NAV (utils/familyNav.js,
// worked out by hooks/useFundNav.js from the CAMS transactions and each fund's daily NAV).
//   Top: today's NAV and its change; the line for a period (1W … All), following the finger or the mouse.
//   Then the change over every period, what stands out (the high, the biggest fall, growth a year, best and worst years),
//   the NAV year by year, and how it works.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createChart, AreaSeries, LineType, LineStyle, CrosshairMode, ColorType, TickMarkType } from 'lightweight-charts'
import { Activity, TrendingUp, TrendingDown, Mountain, CalendarRange, Info, RefreshCw, ChevronRight } from 'lucide-react'
import { useIsPhone } from '../../../components/native'
import { useData } from '../../../context/DataContext'
import { useFundNav } from '../../../hooks/useFundNav'
import { PERIODS, monthTable } from '../../../utils/familyNav'
import { buildFundsModel } from '../../../utils/fundsDashboard'
import { openPortfolios } from '../../../utils/mfClosed'
import './nav.css'

const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dayText = (t) => { const d = new Date(t * 1000); return `${d.getUTCDate()} ${M[d.getUTCMonth()]} ${d.getUTCFullYear()}` }
const monthText = (t) => { const d = new Date(t * 1000); return `${M[d.getUTCMonth()]} ${d.getUTCFullYear()}` }
const navText = (n) => (n >= 1000 ? n.toLocaleString('en-IN', { maximumFractionDigits: 0 }) : n.toFixed(2))
const pctText = (p, d = 2) => (p == null ? '—' : `${p >= 0 ? '+' : '−'}${Math.abs(p * 100).toFixed(d)}%`)
const tone = (p) => (p == null ? '' : p >= 0 ? 'up' : 'dn')
// the range buttons over the line ('1D' is the header's own change)
const RANGES = PERIODS.filter(([k]) => k !== '1D')
const rs = (n) => `${n < 0 ? '−' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`
const unitsText = (u) => u.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 })

/** The family's mutual fund XIRR, worked out the way the Mutual Funds page does: a check on the NAV's growth a year. */
function useFundsXirr() {
  const { mfPortfolios, mfHoldings, mfTransactions } = useData()
  return useMemo(() => {
    if (!mfPortfolios || !mfHoldings || !mfTransactions) return null
    try {
      const open = openPortfolios(mfPortfolios.filter((p) => p.status === 'Active'), mfHoldings)
      const x = buildFundsModel({ portfolios: open, holdings: mfHoldings, transactions: mfTransactions, withBreakdown: false }).totals.xirr
      return Number.isFinite(x) ? x : null
    } catch { return null }
  }, [mfPortfolios, mfHoldings, mfTransactions])
}

export default function FundNav() {
  const { data, loading, error, at, reload } = useFundNav()
  const phone = useIsPhone()
  const navigate = useNavigate()
  const ok = (k) => k === 'All' || data?.changes?.find((c) => c.key === k)?.pct != null
  const [range, setRange] = useState(null)
  const sel = range && ok(range) ? range : ['1Y', '6M', '3M', '1M', 'All'].find(ok) || 'All'
  const [hover, setHover] = useState(null)
  const [openYear, setOpenYear] = useState(null)   // a year opened month by month
  const xirr = useFundsXirr()
  const { mfTransactions } = useData()
  // the funds whose daily prices did not download, by name
  const missingNames = useMemo(() => {
    const ids = new Set((data?.missing || []).map(String))
    const names = new Map()
    ;(mfTransactions || []).forEach((t) => { const c = String(t.fundCode || '').trim(); if (ids.has(c) && !names.has(c)) names.set(c, String(t.fundName || c).replace(/\s*-\s*(direct|regular).*$/i, '').trim()) })
    return [...names.values()]
  }, [data, mfTransactions])

  if (!data) {
    if (loading || (!at && !error)) return <div className="mf-card mf-empty"><span>Working out your NAV from every transaction…</span></div>
    return (
      <div className="fn-page">
        <div className="fn-empty">
          <span className="fn-ic"><Activity /></span>
          <b>{error ? 'Could not work out your NAV' : 'Nothing to follow yet'}</b>
          <p>{error ? `${error}. Try again in a moment.` : 'The NAV follows your mutual funds like one fund. Import your CAMS statement to start: it is worked out from your first transaction.'}</p>
          {error ? <button type="button" className="fn-btn" onClick={reload}><RefreshCw />Try again</button>
            : <button type="button" className="fn-btn" onClick={() => navigate('/import')}>Import statement</button>}
        </div>
      </div>
    )
  }

  const { last, prev, changes, highlights: h, years, series } = data
  const ch = changes.find((c) => c.key === sel)
  const d1 = prev ? last.nav / prev.nav - 1 : null
  const shown = hover || last
  const head = hover ? { pct: ch?.from ? hover.nav / ch.from.nav - 1 : null, text: dayText(hover.t) } : null

  return (
    <div className="fn-page">
      <section className="fn-top">
        <div className="fn-head">
          <span className="fn-k">Mutual fund NAV <small>· whole family</small></span>
          <b className="fn-nav n">{navText(shown.nav)}</b>
          <small className="fn-units n">{unitsText(shown.units)} units × {navText(shown.nav)} = <b>{rs(shown.value)}</b>{hover ? ` on ${dayText(hover.t)}` : ''}</small>
          {!hover && h && <small className="fn-mean">₹10 on {dayText(series[0].t)} → ₹{navText(last.nav)} today: <b className={tone(h.total)}>{pctText(h.total, 1)}</b>{h.perYear != null ? <>, <b className={tone(h.perYear)}>{pctText(h.perYear, 1)} a year</b></> : ''}</small>}
          {head ? <span className={`fn-ch ${tone(head.pct)}`}>{pctText(head.pct)} <small>since {dayText(ch.from.t)} · {head.text}</small></span>
            : <span className="fn-chs">
                <span className={`fn-ch ${tone(d1)}`}>{d1 == null ? '' : <>{d1 >= 0 ? <TrendingUp /> : <TrendingDown />}{pctText(d1)}</>} <small>{prev ? `on ${dayText(last.t)}` : ''}</small></span>
                {sel !== '1D' && ch?.pct != null && <span className={`fn-ch ${tone(ch.pct)}`}>{pctText(ch.pct)} <small>{sel === 'All' ? `since ${monthText(series[0].t)}` : `in ${sel}`}{ch.perYear != null ? ` · ${pctText(ch.perYear, 1)} a year` : ''}</small></span>}
              </span>}
        </div>
        <NavChart series={series} from={ch?.from?.t || series[0].t} up={(ch?.pct ?? 0) >= 0} height={phone ? 210 : 290} onHover={setHover} />
        <div className="fn-ranges" role="tablist" aria-label="Period">
          {RANGES.map(([k]) => <button key={k} type="button" role="tab" aria-selected={sel === k} disabled={!ok(k)} onClick={() => setRange(k)}>{k}</button>)}
        </div>
      </section>

      <section className="fn-card">
        <h2>Change</h2>
        <div className="fn-periods">
          {changes.map((c) => (
            <div key={c.key}><small>{c.key === 'All' ? 'All' : c.key}</small><b className={`n ${tone(c.pct)}`}>{pctText(c.pct, c.pct != null && Math.abs(c.pct) >= 1 ? 0 : 1)}</b>
              {c.perYear != null && <i className="n">{pctText(c.perYear, 1)} a yr</i>}</div>
          ))}
        </div>
      </section>

      {h && (
        <section className="fn-hl">
          <Highlight icon={Mountain} title="All-time high" big={navText(h.high.nav)} line={`on ${dayText(h.high.t)}`}
            note={h.below > -0.0005 ? 'The NAV is at its high now' : `Now ${pctText(h.below, 1).replace('−', '')} below it`} toneNote={h.below > -0.0005 ? 'up' : 'dn'} />
          <Highlight icon={TrendingUp} title="Since it started" big={h.perYear != null ? `${pctText(h.perYear, 1)} a year` : pctText(h.total, 1)}
            line={`${navText(h.first.nav)} on ${dayText(h.first.t)} → ${navText(h.last.nav)}: ${pctText(h.total, 1)} in ${h.years.toFixed(1)} years`}
            note={xirr != null ? `Your funds' XIRR is ${pctText(xirr, 1)} a year: XIRR also counts when each SIP went in` : h.perYear == null ? 'Less than a year so far' : ''} />
          {h.fall && <Highlight icon={TrendingDown} title="Biggest fall" big={pctText(h.fall.pct, 1)} line={`${dayText(h.fall.peak.t)} → ${dayText(h.fall.bottom.t)}`}
            note={h.fall.recovered ? `Back at the high by ${dayText(h.fall.recovered.t)}` : 'Not back at that high yet'} toneBig="dn" toneNote={h.fall.recovered ? 'up' : ''} />}
          {h.best && <Highlight icon={CalendarRange} title="Best and worst year" big={`${h.best.year}: ${pctText(h.best.change, 1)}`} toneBig="up"
            line={`${h.worst.year}: ${pctText(h.worst.change, 1)}`} toneLine={tone(h.worst.change)} note="Full calendar years" />}
        </section>
      )}

      <section className="fn-card">
        <h2>Year by year <small>tap a year for its months</small></h2>
        <div className="fn-tw">
          <table className="fn-yt">
            <thead><tr><th>Year</th><th className="n w">Open</th><th className="n w">High</th><th className="n w">Low</th><th className="n">Close</th><th className="n">Change</th><th className="n w">Money in</th><th className="n w">Units</th></tr></thead>
            <tbody>
              {years.map((y) => {
                const open = openYear === y.year
                return [
                  <tr key={y.year} className={`fn-yr${open ? ' open' : ''}`} onClick={() => setOpenYear(open ? null : y.year)}>
                    <td><button type="button" aria-expanded={open} aria-label={`${y.year}, month by month`} onClick={(e) => { e.stopPropagation(); setOpenYear(open ? null : y.year) }}><ChevronRight />{y.year}</button>
                      {y.partial && <small>{y.from > Date.UTC(y.year, 0, 8) / 1000 ? `from ${M[new Date(y.from * 1000).getUTCMonth()]}` : 'so far'}</small>}</td>
                    <td className="n w">{navText(y.open)}</td><td className="n w">{navText(y.high)}</td><td className="n w">{navText(y.low)}</td>
                    <td className="n">{navText(y.close)}</td><td className={`n ${tone(y.change)}`}>{pctText(y.change, 1)}</td>
                    <td className="n w">{rs(y.moneyIn)}</td><td className="n w">{unitsText(y.units)}</td>
                  </tr>,
                  ...(open ? monthTable(series, y.year).map((m) => (
                    <tr key={`${y.year}-${m.month}`} className="fn-mo">
                      <td>{m.label}</td><td className="n w">{navText(m.open)}</td><td className="n w">{navText(m.high)}</td><td className="n w">{navText(m.low)}</td>
                      <td className="n">{navText(m.close)}</td><td className={`n ${tone(m.change)}`}>{pctText(m.change, 1)}</td>
                      <td className="n w">{rs(m.moneyIn)}</td><td className="n w">{unitsText(m.units)}</td>
                    </tr>
                  )) : []),
                ]
              })}
            </tbody>
          </table>
        </div>
        <p className="fn-tn">Money in: SIPs and buys less withdrawals. It buys units at that day's NAV, so it adds units, not growth.</p>
      </section>

      <section className="fn-card fn-how">
        <h2><Info />How the NAV works</h2>
        <ul>
          <li>It follows all your family's mutual funds as if they were one fund. It started at <b>10</b> on {dayText(series[0].t)}, the day of your first purchase.</li>
          <li>Money you put in, like a SIP, buys units at that day's NAV. Money you take out sells units. So a SIP or a withdrawal changes your units, never the NAV: only the market moves it. Your value is always units × NAV, shown under the NAV at the top.</li>
          <li>It is worked out again from your CAMS transactions and AMFI's daily NAVs every time, so a statement imported late fixes the whole line.</li>
          <li>Compare its growth a year with an index fund over the same years: that tells you how your fund choices did. XIRR is the other number to watch: it also counts when each SIP went in.</li>
          <li>The NAV is set once a day, from that day's closing prices. The newest day can change a little the next morning, when the last fund NAVs come in.</li>
        </ul>
        {data.missing.length > 0 && (
          <p className="fn-miss">The app could not download the daily prices of {missingNames.length === 1 ? 'one fund' : `${missingNames.length} funds`} you held: {missingNames.join(', ')}.
            {' '}Until they load, the line uses their buy and sell prices for the months you held them, so that part of the line can be a little off. It tries again by itself.{' '}
            <button type="button" className="fn-link" onClick={reload} disabled={loading}>{loading ? 'Loading…' : 'Try now'}</button></p>
        )}
        <p className="fn-asof">As of {dayText(last.t)}{loading ? ' · updating…' : ''}</p>
      </section>
    </div>
  )
}

function Highlight({ icon: I, title, big, line, note, toneBig, toneLine, toneNote }) {
  return (
    <div className="fn-h">
      <span className="fn-hk"><I />{title}</span>
      <b className={`n ${toneBig || ''}`}>{big}</b>
      {line && <span className={`fn-hl1 n ${toneLine || ''}`}>{line}</span>}
      {note && <small className={toneNote || ''}>{note}</small>}
    </div>
  )
}

function cssVar(name, fallback) {
  try { const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return v || fallback } catch { return fallback }
}

/** The NAV line for the chosen period, following the finger or the mouse (TradingView Lightweight Charts). */
function NavChart({ series, from, up, height, onHover }) {
  const box = useRef(null)
  const hoverRef = useRef(onHover)
  useEffect(() => { hoverRef.current = onHover })
  const pts = useMemo(() => series.filter((p) => p.t >= from), [series, from])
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
    chart.timeScale().fitContent()
    chart.subscribeCrosshairMove((param) => { hoverRef.current?.(param?.time && byTime.get(param.time) ? byTime.get(param.time) : null) })
    const ro = new ResizeObserver(() => chart.applyOptions({ width: el.clientWidth }))
    ro.observe(el)
    return () => { ro.disconnect(); chart.remove(); hoverRef.current?.(null) }
  }, [pts, up, height])
  return <div ref={box} className="fn-chart" style={{ height }} onPointerLeave={() => onHover?.(null)} />
}
