// Insights, the same at every level (every mutual fund, a portfolio, a fund):
//   Journey      value against the money put in, with what was bought and sold (the app's journey chart)
//   Asset class, Market cap, Sectors, Stocks, Fund houses, Overlap: from each fund house's own monthly portfolio (the
//   open data the app already reads for splits), looked through to the funds inside a fund of funds.
// Information only: it shows what the money holds, never what to buy or sell.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronDown, Check } from 'lucide-react'
import { useData } from '../../../context/DataContext'
import { loadFundStocks } from '../../../utils/fundStocks'
import { inferCategory } from '../../../utils/fundCategory'
import { useIsPhone } from '../../../components/native'
import { useFmt, pc, Tap, useUrlTab } from './ui'
import { MONTHS } from './model'

const JourneyChart = lazy(() => import('../../../components/JourneyChart'))
const FundNav = lazy(() => import('./navView'))   // the family's mutual funds followed like one fund (was Family NAV)
const SUBS = [['journey', 'Journey'], ['nav', 'NAV'], ['asset', 'Asset class'], ['cap', 'Market cap'], ['sectors', 'Sectors'], ['stocks', 'Stocks'], ['amc', 'Fund houses'], ['overlap', 'Overlap']]
const AST_C = { 'Equity India': '#8b5cf6', 'Equity abroad': '#c4a8ff', Debt: '#38bdf8', 'Gold & silver': '#eab308', 'Real estate': '#f97316', Cash: '#2dd4bf', Other: '#64748b' }
const CAP_L = { Large: 'Large cap', Mid: 'Mid cap', Small: 'Small cap', Foreign: 'Foreign stocks', Others: 'Not classified' }
const CAP_C = { Large: '#3b82f6', Mid: '#f59e0b', Small: '#ef4444', Foreign: '#06b6d4', Others: '#94a3b8' }
const PAL = ['#6d5cf0', '#16a34a', '#dc2626', '#ea580c', '#1d4ed8', '#0f766e', '#0891b2', '#a855f7', '#d97706', '#64748b']
const HOUSE_SHORT = { 'Motilal Oswal': 'MO', 'ICICI Prudential': 'ICICI', 'Nippon India': 'Nippon', 'Canara Robeco': 'Canara', 'Aditya Birla Sun Life': 'ABSL',
  'Mirae Asset': 'Mirae', 'Kotak Mahindra': 'Kotak', 'Parag Parikh': 'PPFAS', 'Franklin Templeton': 'Franklin', 'Franklin India': 'Franklin' }
/** Short titles for the overlap map's headings, with the fund house in front where two would read the same ("MO Multi Asset", "ICICI Multi-Asset") */
function labelsOf(funds) {
  const key = (f) => f.short.toLowerCase().replace(/\b(passive|fof|funds?|of|index|plan)\b/g, '').replace(/[^a-z0-9]/g, '')
  const n = {}
  funds.forEach((f) => { n[key(f)] = (n[key(f)] || 0) + 1 })
  const hs = (f) => { const h = String(f.house || '').replace(/\s+(Mutual Fund|MF)$/i, '').trim(); return HOUSE_SHORT[h] || h.split(' ')[0] }
  return new Map(funds.map((f) => [f.code, n[key(f)] > 1 && f.house ? `${hs(f)} ${f.short}` : f.short]))
}
const monthName = (m) => (m ? `${MONTHS[(+m.slice(5, 7) || 1) - 1]} ${m.slice(0, 4)}` : '')
const num = (v) => Number(v) || 0

// ── the stocks of every fund held, loaded once a visit ──
const loaded = new Map()
function useStocks(codes) {
  const sig = [...new Set(codes)].sort().join(',')
  const [, redraw] = useState(0)
  useEffect(() => {
    if (!sig || loaded.has(sig)) return undefined
    let alive = true
    loadFundStocks(sig.split(','))
      .catch(() => ({ funds: {}, info: new Map(), missing: sig.split(','), failed: true }))
      .then((r) => { loaded.set(sig, r); if (alive) redraw((n) => n + 1) })
    return () => { alive = false }
  }, [sig])
  return loaded.get(sig) || null
}

/** A fund's money by asset class, in % (adds up to 100). From its split, or guessed from its category. */
function assetOf(name, a) {
  const x = a && a.assetAllocation
  let out, est = false
  if (x && Object.keys(x).length) {
    const eq = num(x.Equity), g = Math.min(100, num(a.geoAllocation && a.geoAllocation.Global))
    out = { 'Equity India': eq * (1 - g / 100), 'Equity abroad': (eq * g) / 100, Debt: num(x.Debt), 'Gold & silver': num(x.Commodities) + num(x.Gold) + num(x.Silver),
      'Real estate': num(x['Real Estate']), Cash: num(x.Cash), Other: num(x.Other) }
  } else {
    est = true
    const c = inferCategory(name)
    out = c === 'Equity' || c === 'ELSS' || c === 'Index' ? { 'Equity India': 100 } : c === 'Debt' || c === 'Gilt' ? { Debt: 100 } : c === 'Liquid' ? { Cash: 100 }
      : c === 'Commodity' ? { 'Gold & silver': 100 } : c === 'Multi-Asset' ? { 'Equity India': 50, Debt: 30, 'Gold & silver': 20 }
        : c === 'Hybrid' || c === 'FoF' ? { 'Equity India': 65, Debt: 35 } : { Other: 100 }
  }
  const t = Object.values(out).reduce((s, v) => s + v, 0) || 1
  Object.keys(out).forEach((k) => { out[k] = (out[k] / t) * 100 })
  return { pct: out, est }
}

/** Everything the views need for one level: money by asset class, cap, sector, stock, fund house; overlaps */
function useModel({ v, level, pid, code }) {
  const { assetAllocations } = useData()
  const st = useStocks(v.funds.map((f) => f.code))
  return useMemo(() => {
    const alloc = new Map((assetAllocations || []).map((a) => [String(a.fundCode), a]))
    const pos = v.ports.flatMap((q) => q.pos).filter((x) => (level === 'p' ? x.pid === pid : level === 'f' ? x.code === code && (!pid || x.pid === pid) : true))
    const by = new Map()
    pos.forEach((x) => by.set(x.code, (by.get(x.code) || 0) + x.value))
    const funds = [...by.entries()].map(([c, value]) => ({ code: c, value, f: v.fundBy(c) })).filter((x) => x.f).sort((a, b) => b.value - a.value)
    const tot = funds.reduce((s, x) => s + x.value, 0)
    // asset class
    const ast = {}; let estV = 0
    funds.forEach((x) => { const s = assetOf(x.f.full || x.f.name, alloc.get(x.code)); if (s.est) estV += x.value; Object.entries(s.pct).forEach(([k, p]) => { ast[k] = (ast[k] || 0) + (x.value * p) / 100 }) })
    // stocks: what each fund holds, as money
    const S = st && st.funds, info = st ? st.info : new Map()
    const stocks = new Map(), caps = {}, secs = {}
    funds.forEach((x) => {
      const d = S && S[x.code]
      if (!d) return
      d.w.forEach((w, key) => {
        const amt = (x.value * w) / 100
        const o = stocks.get(key) || { key, amt: 0, by: [] }
        o.amt += amt; o.by.push([x.code, w, amt]); stocks.set(key, o)
        const i = info.get(key)
        caps[i.cap] = (caps[i.cap] || 0) + amt
        secs[i.sector] = (secs[i.sector] || 0) + amt
      })
    })
    // the same stock in every fund you hold (a fund's page lists your other funds that hold it)
    const everywhere = (key) => v.funds.filter((f) => S && S[f.code] && S[f.code].w.has(key)).map((f) => { const w = S[f.code].w.get(key); return [f.code, w, (f.value * w) / 100] })
    const eqTot = [...stocks.values()].reduce((s, o) => s + o.amt, 0)
    const list = [...stocks.values()].sort((a, b) => b.amt - a.amt)
    // overlap of two funds: how much of their stock money is in the same stocks
    const share = (c) => { const d = S && S[c]; if (!d || !(d.eq > 0)) return null; const m = new Map(); d.w.forEach((w, k) => m.set(k, (w / d.eq) * 100)); return m }
    const shares = new Map()
    const shareOf = (c) => { if (!shares.has(c)) shares.set(c, share(c)); return shares.get(c) }
    // overlap of two funds = for every stock both hold, the smaller of its two shares (of each fund's stock money),
    // added up. HDFC Bank at 1% in one and 10% in the other adds 1%: a stock counts only as far as both hold it.
    const pair = (a, b) => {
      const A = shareOf(a), B = shareOf(b)
      if (!A || !B) return null
      let o = 0, onlyA = 0, onlyB = 0
      const common = [], ua = [], ub = []
      A.forEach((wa, key) => { const wb = B.get(key); if (wb != null) { const m = Math.min(wa, wb); o += m; common.push([key, m, wa, wb]) } else { onlyA += wa; ua.push([key, wa]) } })
      B.forEach((wb, key) => { if (!A.has(key)) { onlyB += wb; ub.push([key, wb]) } })
      const top = (xs) => xs.sort((x, y) => y[1] - x[1]).slice(0, 10)
      return { a, b, o, common: top(common), onlyA, onlyB, ua: top(ua), ub: top(ub) }
    }
    const houses = {}
    funds.forEach((x) => { const h = x.f.house || 'Other'; houses[h] = (houses[h] || 0) + x.value })
    const months = [...new Set(funds.map((x) => S && S[x.code] && S[x.code].month).filter(Boolean))].sort()
    return { funds, tot, ast, estV, st, info, list, eqTot, caps, secs, houses, pair, months, everywhere, all: v.funds, label: labelsOf(v.funds) }
  }, [v, level, pid, code, assetAllocations, st])
}

// ── pieces ──
function Donut({ items, money = true }) {
  const { inr } = useFmt()
  const list = items.filter((x) => x[1] > 0.5)
  const total = list.reduce((s, x) => s + x[1], 0)
  if (!total) return <div className="mf-card mf-empty"><span>Nothing to show here yet.</span></div>
  const R = 70, C = 2 * Math.PI * R
  const segs = []
  for (let i = 0, at = 0; i < list.length; i++) { const len = (list[i][1] / total) * C; segs.push({ k: list[i][0], col: list[i][2], len, at }); at += len }
  const big = list.reduce((a, b) => (b[1] > a[1] ? b : a))
  return (
    <div className="mf-card mf-dn">
      <svg viewBox="0 0 200 200" role="img" aria-label={list.map(([k, val]) => `${k} ${pc((val / total) * 100)}`).join(', ')}>
        {segs.map((g) => <circle key={g.k} r={R} cx="100" cy="100" fill="none" stroke={g.col} strokeWidth="26" strokeDasharray={`${Math.max(0, g.len - (segs.length > 1 ? 1.5 : 0))} ${C}`} strokeDashoffset={-g.at} transform="rotate(-90 100 100)" />)}
        <text x="100" y="98" textAnchor="middle" className="b">{pc((big[1] / total) * 100, 0)}</text>
        <text x="100" y="120" textAnchor="middle" className="s">{big[0].length > 16 ? `${big[0].slice(0, 15)}…` : big[0]}</text>
      </svg>
      <div className="leg">
        {list.map(([k, val, col]) => <div key={k} className="lr n"><i style={{ background: col }} /><span>{k}</span>{money && <b>{inr(val)}</b>}<em>{pc((val / total) * 100)}</em></div>)}
      </div>
    </div>
  )
}
function Bars({ items, total, col = '#8b5cf6' }) {
  const { inr } = useFmt()
  const max = Math.max(...items.map((x) => x[1]), 1)
  return (
    <div className="mf-card mf-bars">
      {items.map(([k, val]) => (
        <div key={k} className="br">
          <div className="t n"><span>{k}</span><span><b>{inr(val)}</b> · <span className="mut">{pc((val / total) * 100)}</span></span></div>
          <div className="b"><i style={{ width: `${(val / max) * 100}%`, background: col }} /></div>
        </div>
      ))}
    </div>
  )
}
const Stat3 = ({ items }) => <div className="mf-stat3 n">{items.map(([b, s]) => <div key={s}><b>{b}</b><small>{s}</small></div>)}</div>

/** The funds this level covers, and whether the fund houses' data covers each one */
function DataLine({ m, props, start }) {
  const { assetAllocations } = useData()
  const [open, setOpen] = useState(!!start)   // opened straight away from the Fund splits tile
  const S = m.st && m.st.funds
  if (!m.st) return <p className="mf-note">Reading what your funds hold from the fund houses' portfolios…</p>
  const covered = m.funds.filter((x) => S[x.code]).length, n = m.funds.length
  return (
    <>
      <div className="mf-dline n">
        <span><i className={covered === n ? 'ok' : 'no'} />{m.st.failed ? "Couldn't reach the fund data just now. Check your connection." : `Stocks, sectors and market caps: the fund houses' ${m.months.map(monthName).join(', ') || ''} portfolios · ${covered === n ? (n === 1 ? 'covered' : `all ${n} funds covered`) : `${covered} of ${n} funds covered`}`}</span>
        {n > 0 && <button type="button" className="mf-lnk" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'See by fund'}</button>}
      </div>
      {open && (
        <div className="mf-card mf-list" style={{ marginTop: 8 }}>
          {m.funds.map((x) => {
            const d = S[x.code]
            return (
              <div key={x.code} className="mf-row">
                <span className="nm"><b><i className={`mf-dot ${d ? 'ok' : 'no'}`} />{x.f.base || x.f.name}</b><small>{d ? `${x.f.house} · ${d.w.size} stocks${d.look ? ', looked through' : ''}` : (assetAllocations || []).some((a) => String(a.fundCode) === x.code && a.source !== 'api') ? 'Not in the data yet: using the split you typed in' : 'Not in the data yet: its asset class split is guessed from its category until you add it'}</small></span>
                <span className="vl n">{d ? <b style={{ fontSize: 13 }}>{monthName(d.month)}</b> : (() => {
                  // not in the data: the split you typed in (Update) or none yet (Add)
                  const own = (assetAllocations || []).find((a) => String(a.fundCode) === x.code && a.source !== 'api')
                  return <button type="button" className="mf-btn" style={{ height: 32 }} onClick={() => props.setModal({ classifyFund: { fund: { fundCode: x.code, fundName: x.f.full || x.f.name }, existing: own || null } })}>{own ? 'Update split' : 'Add split'}</button>
                })()}</span>
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}

// ── the views ──
function Stocks({ m, level, code, pname }) {
  const { inr } = useFmt()
  const [n, setN] = useState(25)
  const [openKey, setOpenKey] = useState(null)
  if (!m.st) return null
  const fund = level === 'f' ? m.st.funds[code] : null
  if (level === 'f' && !fund) return <div className="mf-card mf-empty"><span>This fund's portfolio is not in the data yet.</span></div>
  if (!m.list.length) return <div className="mf-card mf-empty"><span>No stocks here: the money is in debt, gold or cash.</span></div>
  const own = level === 'f' ? [...fund.w.entries()].sort((a, b) => b[1] - a[1]) : null
  const rows = own ? own.map(([key, w]) => ({ key, w })) : m.list
  const top10 = own ? own.slice(0, 10).reduce((s, x) => s + x[1], 0) / fund.eq * 100 : (m.list.slice(0, 10).reduce((s, x) => s + x.amt, 0) / m.eqTot) * 100
  const first = m.info.get(rows[0].key)
  const value = level === 'f' ? m.tot : 0
  return (
    <>
      <Stat3 items={[[rows.length.toLocaleString('en-IN'), `stocks${fund && fund.look ? ', looked through' : ''}`], [pc(top10), 'in the top 10'], [own ? pc(own[0][1], 2) : inr(rows[0].amt), `in ${first.name}`]]} />
      <div className="mf-card mf-list">
        {rows.slice(0, n).map((r, i) => {
          const s = m.info.get(r.key), isOpen = openKey === r.key
          const via = level === 'f' ? (isOpen ? m.everywhere(r.key).filter(([c]) => c !== code) : []) : r.by
          return (
            <Tap key={r.key} className={`mf-row mf-stk${isOpen ? ' on' : ''}`} onClick={() => setOpenKey(isOpen ? null : r.key)}>
              <span className="ix n">{i + 1}</span>
              <span className="nm"><b>{s.name}</b><small>{s.sector} · {CAP_L[s.cap]}{level !== 'f' && r.by.length > 1 ? ` · in ${r.by.length} of your funds` : ''}</small></span>
              <span className="vl n">{own ? <><b>{pc(r.w, 2)}</b><small className="mut">{inr((value * r.w) / 100)} yours</small></> : <><b>{inr(r.amt)}</b><small className="mut">{pc((r.amt / m.eqTot) * 100, 2)}</small></>}</span>
              {isOpen && (
                <div className="mf-sdx" onClick={(e) => e.stopPropagation()}>
                  <div className="mut">{level === 'f' ? 'Also in your other funds:' : 'Held through:'}</div>
                  {via.length ? [...via].sort((a, b) => b[2] - a[2]).map(([c, w, amt]) => <div key={c} className="r n"><span>{(() => { const f = m.all.find((y) => y.code === c); return f ? f.base || f.name : c })()}</span><span className="mut">{pc(w, 2)} of fund</span><b>{inr(amt)}</b></div>)
                    : <div className="mut">No other fund of yours holds it.</div>}
                </div>
              )}
            </Tap>
          )
        })}
        {rows.length > n && <button type="button" className="mf-more" onClick={() => setN(n + 50)}>Show {Math.min(50, rows.length - n)} more · {rows.length - n} left</button>}
      </div>
      <p className="mf-note">Tap a stock to see which of your funds hold it. {own ? `From ${m.funds[0].f.house || 'the fund house'}'s ${monthName(fund.month)} portfolio.` : `Percentages are of your stock money${level === 'p' ? ` in ${pname}` : ''}.`}</p>
    </>
  )
}

const HIGH = 50   // % of stock money in the same stocks from which two funds are shown as "much the same"
function Overlap({ m, level, code }) {
  const { inr } = useFmt()
  const phone = useIsPhone()
  const [openKey, setOpenKey] = useState(null)
  if (!m.st) return null
  const S = m.st.funds
  const name = (c) => { const f = m.all.find((y) => y.code === c); return f ? f.base || f.name : c }   // the fund's own name, up to its plan
  const tag = (c) => m.label.get(c) || c   // a short title, for the overlap map's headings only
  const valueOf = (c) => m.funds.find((x) => x.code === c)?.value ?? m.all.find((f) => f.code === c)?.value ?? 0
  const names = (xs, n = 3) => xs.slice(0, n).map(([key]) => m.info.get(key)?.name).filter(Boolean).join(', ')
  // the stocks both hold, each with its share in both funds and what it adds
  const shared = (p) => (
    <div className="mf-sdx mf-ovx" onClick={(e) => e.stopPropagation()}>
      <div className="r h n"><span>Biggest stocks both hold</span><span title={name(p.a)}>{short(tag(p.a))}</span><span title={name(p.b)}>{short(tag(p.b))}</span><span>adds</span></div>
      {p.common.map(([key, o, wa, wb]) => <div key={key} className="r n"><span>{m.info.get(key)?.name}</span><span>{pc(wa)}</span><span>{pc(wb)}</span><b>{pc(o)}</b></div>)}
    </div>
  )
  const row = (p, label, sub, k) => (
    <Tap key={k} className={`mf-row mf-ovr${openKey === k ? ' on' : ''}`} onClick={() => setOpenKey(openKey === k ? null : k)}>
      <span className={`pct n${p.o >= HIGH ? ' amb' : ''}`}>{Math.round(p.o)}%</span>
      <span className="nm"><b>{label}</b><small>{sub}</small></span>
      <ChevronDown size={15} className="chev" />
      {openKey === k && shared(p)}
    </Tap>
  )
  // a pair that is much the same: what they share, and what only one of them has
  const card = (p) => {
    const k = [p.a, p.b].sort().join('|')
    return (
      <div key={k} className="mf-card mf-ovc">
        <div className="top"><b className="n amb">{Math.round(p.o)}%</b><span>of their stock money is in the same stocks</span></div>
        <div className="two n">
          <div><b>{name(p.a)}</b><small>{inr(valueOf(p.a))} yours</small><p>Only here: <b>{pc(p.onlyA, 0)}</b> of its stock money{p.ua.length ? ` · ${names(p.ua)}` : ''}</p></div>
          <div><b>{name(p.b)}</b><small>{inr(valueOf(p.b))} yours</small><p>Only here: <b>{pc(p.onlyB, 0)}</b> of its stock money{p.ub.length ? ` · ${names(p.ub)}` : ''}</p></div>
        </div>
        <button type="button" className="mf-lnk" onClick={() => setOpenKey(openKey === k ? null : k)}>{openKey === k ? 'Hide the stocks' : `Both hold ${names(p.common)} and more`}</button>
        {openKey === k && shared(p)}
      </div>
    )
  }
  const how = 'Overlap adds up, for every stock both funds hold, the smaller of its two shares. HDFC Bank at 1% in one fund and 10% in the other adds 1%, so a stock counts only as far as both funds hold it.'
  if (level === 'f') {
    if (!S[code]) return <div className="mf-card mf-empty"><span>This fund's portfolio is not in the data yet.</span></div>
    const others = m.all.filter((f) => f.code !== code && S[f.code]).map((f) => m.pair(code, f.code)).filter((p) => p && p.o > 0.5).sort((a, b) => b.o - a.o)
    const mine = S[code], elsewhere = new Set(m.all.filter((f) => f.code !== code && S[f.code]).flatMap((f) => [...S[f.code].w.keys()]))
    let alone = 0
    mine.w.forEach((w, key) => { if (!elsewhere.has(key)) alone += w })
    const alonePct = mine.eq > 0 ? (alone / mine.eq) * 100 : 0
    return (
      <>
        <Stat3 items={[[others.length ? `${Math.round(others[0].o)}%` : '—', others.length ? `most, with ${name(others[0].b)}` : 'no overlap'], [pc(alonePct, 0), 'of its stock money is in no other fund of yours'], [mine.w.size.toLocaleString('en-IN'), 'stocks']]} />
        {others.filter((p) => p.o >= HIGH).map((p) => card(p))}
        <div className="mf-card mf-list" style={{ marginTop: others.some((p) => p.o >= HIGH) ? 12 : 0 }}>
          {others.length ? others.filter((p) => p.o < HIGH).map((p) => row(p, name(p.b), `Both hold ${names(p.common)}`, p.b)) : null}
          {!others.some((p) => p.o < HIGH) && <div className="mf-row"><span className="nm"><small>{others.length ? 'No other fund to list.' : 'No other fund of yours holds the same stocks.'}</small></span></div>}
        </div>
        <p className="mf-note">{how} Information only, not a buy or sell call.</p>
      </>
    )
  }
  const codes = m.funds.map((x) => x.code).filter((c) => S[c])
  const pairs = []
  codes.forEach((a, i) => codes.slice(i + 1).forEach((b) => { const p = m.pair(a, b); if (p && p.o > 0.5) pairs.push(p) }))
  pairs.sort((x, y) => y.o - x.o)
  const high = pairs.filter((p) => p.o >= HIGH), rest = pairs.filter((p) => p.o < HIGH)
  const at = (a, b) => pairs.find((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a))
  const tone = (o) => (o >= HIGH ? 'h4' : o >= 30 ? 'h3' : o >= 15 ? 'h2' : 'h1')
  return (
    <>
      <div className="mf-sech" style={{ marginTop: 2 }}><h3>Much the same stocks</h3><span>{HIGH}% or more of their stock money</span></div>
      {high.length ? high.map((p) => card(p))
        : <div className="mf-card mf-msg ok" style={{ marginTop: 0 }}><Check size={20} /><span><b>No two of your funds share half their stock money.</b> Each does a different job.</span></div>}
      {high.length > 0 && <p className="mf-note">Two funds this alike do much the same job; what only one of them holds is what keeping both adds. Information only, not a buy or sell call.</p>}
      {!phone && codes.length > 2 && codes.length <= 14 && (
        <div className="mf-card mf-hm" style={{ marginTop: 14 }}>
          <table>
            <thead><tr><th />{codes.map((c) => <th key={c} title={name(c)}>{short(tag(c)).split(' ').slice(0, 2).join(' ')}</th>)}</tr></thead>
            <tbody>{codes.map((a) => (
              <tr key={a}><th className="rl" title={name(a)}>{short(tag(a))}</th>{codes.map((b) => {
                if (a === b) return <td key={b} className="self" />
                const p = at(a, b), o = p ? p.o : 0
                return <td key={b} className={`n ${tone(o)}`} title={`${name(a)} · ${name(b)}: ${pc(o)}`} onClick={() => setOpenKey([a, b].sort().join('|'))}>{Math.round(o)}</td>
              })}</tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {rest.length > 0 && (
        <div className="mf-sec">
          <div className="mf-sech"><h3>The other pairs</h3><span>less than {HIGH}%</span></div>
          <div className="mf-card mf-list">
            {rest.slice(0, level === 'p' ? 10 : 15).map((p) => row(p, name(p.a), <>and {name(p.b)} · both hold {names(p.common, 2)}</>, [p.a, p.b].sort().join('|')))}
          </div>
        </div>
      )}
      {!pairs.length && <div className="mf-card mf-empty"><span>{codes.length < 2 ? 'Only one fund here with stocks, so nothing to compare.' : 'These funds hold no stocks in common.'}</span></div>}
      <p className="mf-note">{how}</p>
    </>
  )
}
const short = (s) => String(s).replace(/ Passive| FoF| Fund of Funds| Index| Fund$/g, '').trim()

/** Which Insights view is open (?i=), and a way to switch it that keeps the page where it is */
export function useInsightSub(level) {
  const [sp, setTab] = useUrlTab()
  const subs = SUBS.filter(([k]) => !(level === 'f' && k === 'amc') && !(level !== 'mf' && k === 'nav'))   // the NAV is for all the funds
  const sub = subs.some(([k]) => k === sp.get('i')) ? sp.get('i') : 'journey'
  return [sub, (k) => setTab({ i: k === 'journey' ? null : k, split: null }), subs]
}
/** The Insights views as a row under the page's tabs, pinned with them */
export function InsightPills({ level }) {
  const [sub, setSub, subs] = useInsightSub(level)
  const rowRef = useRef(null)
  // the open view is always in sight in the row (it scrolls sideways on a phone)
  useEffect(() => {
    const row = rowRef.current, b = row && row.querySelector('button.on')
    if (b && (b.offsetLeft < row.scrollLeft || b.offsetLeft + b.offsetWidth > row.scrollLeft + row.clientWidth)) row.scrollLeft = b.offsetLeft - (row.clientWidth - b.offsetWidth) / 2
  }, [sub])
  return (
    <div ref={rowRef} className="mf-isub" role="tablist" aria-label="Insights">
      {subs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={sub === k} className={sub === k ? 'on' : ''} onClick={() => { if (k !== sub) setSub(k) }}>{l}</button>)}
    </div>
  )
}

/** The Insights tab. level: 'mf' | 'p' | 'f'; pid: the portfolio (p, or a fund in one); code: the fund (f) */
export function MFInsights({ v, props, level, pid = null, code = null, txns, value }) {
  const { inr } = useFmt()
  const phone = useIsPhone()
  const [sp] = useSearchParams()
  const [sub] = useInsightSub(level)
  const m = useModel({ v, level, pid, code })
  const j = useMemo(() => (sub === 'journey' && props.journeyOf ? props.journeyOf(txns || [], value) : null), [sub, txns, value])   // eslint-disable-line react-hooks/exhaustive-deps
  const pname = pid ? props.dn(v.portBy(pid)?.name || '') : ''
  let body = null
  if (sub === 'journey') {
    body = j && j.data && j.data.length >= 2 ? (
      <div className="mf-card mf-jc">
        <Suspense fallback={<p className="mf-note" style={{ padding: 40, textAlign: 'center' }}>Loading the chart…</p>}>
          <JourneyChart data={j.data} txns={j.vt} height={phone ? 230 : 300} formatMoney={(x) => inr(x)} />
        </Suspense>
      </div>
    ) : <div className="mf-card mf-empty"><span>Not enough history for a chart yet.</span></div>
    body = <>{body}<p className="mf-note">{phone ? 'Drag a finger across the chart to see any day; pinch to zoom.' : 'Move across the chart to see any day and what was bought or sold; scroll to zoom.'}</p></>
  } else if (sub === 'nav') {
    body = <Suspense fallback={<div className="mf-card mf-empty"><span>Working out your NAV…</span></div>}><FundNav /></Suspense>
  } else if (sub === 'asset') {
    const items = Object.entries(m.ast).sort((a, b) => b[1] - a[1]).map(([k, val]) => [k, val, AST_C[k] || '#64748b'])
    body = <><Donut items={items} /><p className="mf-note">What the {level === 'f' ? 'fund holds' : 'funds hold'}, looked through to the funds inside a fund of funds.{m.estV > 0 ? ` ${inr(m.estV)} is in funds with no published split yet, so theirs is guessed from the category.` : ''}</p></>
  } else if (sub === 'cap') {
    const items = ['Large', 'Mid', 'Small', 'Foreign', 'Others'].filter((k) => m.caps[k] > 0).map((k) => [CAP_L[k], m.caps[k], CAP_C[k]])
    body = m.st ? <><Donut items={items} /><p className="mf-note">Your stock money by AMFI's large, mid and small cap list. Foreign stocks are outside that list.</p></> : null
  } else if (sub === 'sectors') {
    const secs = Object.entries(m.secs).sort((a, b) => b[1] - a[1])
    body = !m.st ? null : secs.length ? (
      <>
        <Stat3 items={[[secs.length, 'sectors'], [pc((secs[0][1] / m.eqTot) * 100), `in ${secs[0][0]}`], [pc((secs.slice(0, 3).reduce((s, x) => s + x[1], 0) / m.eqTot) * 100), 'in the top 3']]} />
        <Bars items={secs.slice(0, 10)} total={m.eqTot} />
        <p className="mf-note">The top 10 sectors of your stocks. Percentages are of the stock money.</p>
      </>
    ) : <div className="mf-card mf-empty"><span>No stocks here: the money is in debt, gold or cash.</span></div>
  } else if (sub === 'stocks') {
    body = <Stocks m={m} level={level} code={code} pname={pname} />
  } else if (sub === 'amc') {
    const items = Object.entries(m.houses).sort((a, b) => b[1] - a[1]).map(([k, val], i) => [k, val, PAL[i % PAL.length]])
    body = <><Donut items={items} /><p className="mf-note">Your money by fund house.</p></>
  } else if (sub === 'overlap') {
    body = <Overlap m={m} level={level} code={code} />
  }
  return (
    <div className="mf-ins">
      {sub !== 'journey' && sub !== 'amc' && sub !== 'nav' && <DataLine m={m} props={props} start={sp.get('split') === '1'} />}
      <div style={{ marginTop: 12 }}>{body}</div>
    </div>
  )
}
