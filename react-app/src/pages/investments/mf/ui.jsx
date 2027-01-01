// Building blocks of the Mutual Funds screens: the summary, the three profits, the action strip, tabs, search + sort,
// and the portfolio / fund cards. Styles are in mf.css (class names start with mf-).
import { Fragment, createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useSearchParams, useLocation } from 'react-router-dom'
import { benchLayout } from './benchLayout'
import { keepScroll } from '../../../utils/scrollKeep'
import { afterClose } from '../../../utils/backClose'
import { createPortal } from 'react-dom'
import '../../../phone/ionic-setup'
import { IonSegment, IonSegmentButton, IonLabel, IonModal, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonFooter } from '@ionic/react'
import { Eye, EyeOff, Repeat, Search, X, ArrowUpDown, ChevronRight, Check, ArrowLeft, Target as TargetIcon } from 'lucide-react'
import { useMask } from '../../../context/MaskContext'
import { useFundNav } from '../../../hooks/useFundNav'
import { BENCH, useBenchHistories, against } from '../../../utils/benchmarks'
import { Sheet, useIsPhone } from '../../../components/native'
import { houseBadge } from '../../../utils/fundLabel'
import { profitOf } from './model'
import { vsText, vsName, aheadTone } from './useFundExtras'
import { InfoTip } from '../../../components/PageSummary'

/** Money as the app writes it (₹1.03 Cr, ₹22.56 L, ₹5.0K), hidden as ₹ •••• while amounts are hidden. */
export function useFmt() {
  const { masked } = useMask()
  const inr = (v, sign) => {
    if (masked) return '₹ ••••'
    const n = Number(v) || 0, a = Math.abs(n), s = n < 0 ? '−' : sign && n > 0 ? '+' : ''
    const t = a >= 1e7 ? `${(a / 1e7).toFixed(2)} Cr` : a >= 1e5 ? `${(a / 1e5).toFixed(2)} L` : a >= 1e3 ? `${(a / 1e3).toFixed(a >= 1e4 ? 0 : 1)}K` : Math.round(a).toLocaleString('en-IN')
    return `${s}₹${t}`
  }
  const rs = (v) => (masked ? '₹ ••••' : `₹${Math.round(Number(v) || 0).toLocaleString('en-IN')}`)
  return { inr, rs, masked }
}
export const pc = (v, d = 1, sign) => (v == null || !Number.isFinite(v) ? '—' : `${v < 0 ? '−' : sign && v > 0 ? '+' : ''}${Math.abs(v).toFixed(d)}%`)
/** XIRR / CAGR come as fractions (0.126); shown as 12.6% */
export const rate = (x) => (x == null || !Number.isFinite(x) ? null : x * 100)
export const tone = (v) => (v >= 0 ? 'up' : 'down')

/** Search words picked out in a name */
export function Hl({ text, terms }) {
  const s = String(text ?? '')
  if (!terms || !terms.length) return s
  const re = new RegExp(`(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi')
  return s.split(re).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))
}

/** Total profit, unrealised, realised: three equal boxes with their % */
export function Trio({ o, sm }) {
  const { inr } = useFmt()
  const r = profitOf(o)
  const cell = (label, v, p, tip) => (
    <div className="mf-pc3" title={tip}>
      <span>{label}</span>
      <b className={v ? tone(v) : ''}>{inr(v, 1)}</b>
      <small className={p == null ? 'dim' : tone(p)}>{p == null ? '—' : `${p >= 0 ? '▲' : '▼'}${Math.abs(p).toFixed(1)}%`}</small>
    </div>
  )
  return (
    <div className={`mf-trio n${sm ? ' mini' : ''}`}>
      {cell('Total profit', r.tot, r.totPct, 'Unrealised + realised. % of the money invested')}
      {cell('Unrealised', r.unr, r.unrPct, 'On the units you hold now. % of what they cost')}
      {cell('Realised', r.real, r.realPct, 'From units already sold. % of the money invested')}
    </div>
  )
}

/** The summary at the top of every page: current value (with SIP), the three profits, then invested · cost · XIRR · CAGR
 *  (and the NAV, on the page of all portfolios and inside a portfolio: nav = <NavStat />) */
export function Summary({ o, sip, chips, asOf, asOfOld, nav, bench }) {
  const { inr, masked } = useFmt()
  const { toggleMask } = useMask()
  const xi = rate(o.xirr), cg = rate(o.cagr)
  const k = (l, v) => <div><span>{l}</span><b>{v}</b></div>
  return (
    <div className="mf-card mf-sum">
      <div className="mf-vb">
        <span className="mf-lab">Current value{asOf && <em className={asOfOld ? 'amb' : ''} title={asOfOld ? 'Not updated for a few days: Settings → Refresh Market Data' : 'The NAV this value is worked out from'}>· {asOf}</em>}<button type="button" onClick={toggleMask} aria-label={masked ? 'Show amounts' : 'Hide amounts'}>{masked ? <EyeOff size={13} /> : <Eye size={13} />}</button></span>
        <div className="mf-big n">{inr(o.value)}</div>
        {(sip?.on || chips) && (
          <div className="mf-chips">
            {sip?.on && <span className="mf-chip c-blue" title="SIPs still going in, from your CAMS transactions"><Repeat size={12} />SIP {inr(sip.total)} a month</span>}
            {chips}
          </div>
        )}
      </div>
      <Trio o={o} />
      <div className={`mf-kv n${nav ? ' k5' : ''}`}>
        {k('Invested', inr(o.moneyIn))}
        {k('Current cost', inr(o.cost))}
        {k('XIRR', xi == null ? <span className="dim">{o.why === 'too-new' ? 'Too new' : '—'}</span> : pc(xi))}
        {k('CAGR', cg == null ? <span className="dim">—</span> : pc(cg))}
        {nav}
      </div>
      {bench}
    </div>
  )
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const monOf = (t) => { const d = new Date(t * 1000); return `${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}` }
const fr = (p) => (p == null || !Number.isFinite(p) ? '—' : `${p < 0 ? '−' : ''}${Math.abs(p * 100).toFixed(1)}%`)
/** Where the funds stand among the indexes, drawn on one line from the lowest to the highest return: a dot for each index
 *  (green: you did better than it, rose: it did better than you) and You marked on the line, with "Beat 2 of 4" beside
 *  it. All of it over the same dates: % a year since the first purchase (the total % when that is under 2 years).
 *  Tap for Performance. Names whose dots are close share one label, side by side or one under the other (benchLayout). */
const CH = 6.4   // about one character of the 11px labels, when the browser cannot measure text
let textCv = null
/** How wide a piece of text is in the given font, measured by the browser (or guessed from its length) */
const textW = (str, font) => {
  try {
    textCv = textCv || document.createElement('canvas')
    const c = textCv.getContext('2d'); c.font = font
    return c.measureText(str).width
  } catch { return str.length * CH }
}
export function BenchRow({ pid = null, onOpen }) {
  const { data } = useFundNav(pid)
  const [hs] = useBenchHistories()
  const [el, setEl] = useState(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    if (!el || typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [el])
  const series = data?.series
  if (!series || series.length < 2) return null
  const from = series[0].t, to = series[series.length - 1].t
  const byYear = (to - from) / (365.25 * 86400) >= 1.9
  const pts = hs ? BENCH.map((b) => {
    const c = against(hs.get(b.code), series, from, to)
    const v = c ? (byYear ? c.idxYr : c.idx) : null, y = c ? (byYear ? c.youYr : c.you) : null
    return v == null || y == null ? null : { key: b.code, name: b.name, v, y }
  }).filter(Boolean) : []
  // You over the same dates as the indexes, so the order on the line, the colours and the numbers always agree
  const you = pts.length ? pts[0].y : (byYear ? data.highlights?.perYear : data.highlights?.total)
  if (you == null || (hs && !pts.length)) return null
  const who = pid ? 'This portfolio' : 'You'
  const vals = [you, ...pts.map((p) => p.v)]
  let lo = Math.min(...vals), hi = Math.max(...vals)
  const span = Math.max(hi - lo, 0.04), mid = (lo + hi) / 2
  lo = mid - span * 0.56; hi = mid + span * 0.56
  const x = (v) => ((v - lo) / (hi - lo)) * 100
  const beat = pts.filter((p) => p.y > p.v).length
  // Laptop: You and the indexes on one line, each one's % above its dot and its name under it (You in the accent
  // colour), measured in the line's own font. Dots so close that their labels would touch share one label (benchLayout):
  // side by side, each % right above its own name, or one under the other. Phone: You, then a card per index.
  const items = [...pts.map((p) => ({ key: p.key, name: p.name, v: p.v, y: p.y })), { key: 'you', name: who, v: you, me: true }].sort((a, b) => a.v - b.v)
  const ff = el ? getComputedStyle(el).fontFamily : 'sans-serif'
  const slot = items.map((it) => Math.ceil(Math.max(textW(it.name, `${it.me ? 700 : 400} 11px ${ff}`), textW(fr(it.v), `${it.me ? 700 : 600} 11px ${ff}`))) + 2)
  const SEP = el ? Math.ceil(textW('·', `400 11px ${ff}`)) + 12 : 15
  const groups = w ? benchLayout(items.map((it, i) => ({ px: (x(it.v) / 100) * w, lw: slot[i] })), w, { gap: 12, sep: SEP })
    : items.map((_, i) => ({ m: [i], stack: false, left: null }))
  const lines = Math.max(1, ...groups.map((g) => (g.stack ? g.m.length : 1)))
  const ly = 13 * lines + 8   // the middle of the line: the % labels above it, the names under it
  const when = byYear ? `a year since ${monOf(from)}` : `since ${monOf(from)}`
  const gapOf = (p) => `you ${p.y >= p.v ? '+' : '−'}${Math.abs((p.y - p.v) * 100).toFixed(1)}%`
  const say = `${who} ${fr(you)} ${when}` + pts.map((p) => `, ${p.name} ${fr(p.v)}`).join('') + (pts.length ? `. Beat ${beat} of ${pts.length}.` : '')
  const label = (g, row) => {
    const n = g.stack ? g.m.length : 1
    // above the line a stacked label grows upwards, so each % stays next to the line in the same order as the names
    const order = row === 'pc' && g.stack ? g.m.slice().reverse() : g.m
    const pos = g.left == null ? { left: `${x(items[g.m[0]].v)}%`, transform: 'translateX(-50%)' } : { left: g.left, width: g.width, textAlign: g.align }
    return (
      <span key={row + g.m.map((i) => items[i].key).join('-')} className={`lb ${row}${g.stack ? ' st' : ''}`} style={{ top: row === 'pc' ? ly - 8 - 13 * n : ly + 7, ...pos }}>
        {order.map((i, k) => {
          const it = items[i]
          return (
            <Fragment key={it.key}>
              {k > 0 && !g.stack && <span className="sp" style={{ width: SEP }} aria-hidden="true">·</span>}
              <span className={`it${it.me ? ' you' : ''}`} style={g.stack || g.left == null ? undefined : { width: slot[i] }}
                title={it.me ? undefined : `${it.name}: ${fr(it.v)}${byYear ? ' a year' : ''} · ${gapOf(it)}`}>{row === 'pc' ? fr(it.v) : it.name}</span>
            </Fragment>
          )
        })}
      </span>
    )
  }
  return (
    <button type="button" className="mf-bench v" onClick={onOpen} aria-label={`Against the index: ${say} Open Performance`}>
      <span className="mf-bh"><b>vs index</b><small>{when}</small></span>
      <span className="mf-bt" ref={setEl} style={{ '--ly': `${ly}px`, height: ly + 8 + 13 * lines }}>
        <i className="ln" />
        <i className="ln up" style={{ width: `${x(you)}%` }} />
        <i className="ln down" style={{ left: `${x(you)}%` }} />
        {pts.map((p) => <i key={p.key} className={`dot ${p.y > p.v ? 'up' : 'down'}`} style={{ left: `${x(p.v)}%` }} />)}
        <i className="me" style={{ left: `${x(you)}%` }} />
        {groups.map((g) => label(g, 'pc'))}
        {groups.map((g) => label(g, 'nm'))}
      </span>
      <span className="mf-bcs" aria-hidden="true">
        <span className="mf-bme"><b>{fr(you)}</b><small>{pid ? 'this portfolio' : 'you'}{byYear ? ', a year' : ''}</small></span>
        {pts.map((p) => (
          <span key={p.key} className="mf-bc"><small>{p.name}</small><b>{fr(p.v)}</b><em className={p.y > p.v ? 'up' : 'down'}>{gapOf(p)}</em></span>
        ))}
      </span>
      <span className="mf-bv">{hs ? <>Beat <b>{beat} of {pts.length}</b></> : <span className="dim">…</span>}<ChevronRight size={14} /></span>
    </button>
  )
}

/** The NAV in the summary card: the funds (all, or one portfolio's) followed like one fund, started at ₹10, with the
 *  change of the last day the funds were priced (and that day, where there is room). Opens the Performance tab. */
export function NavStat({ pid = null, onOpen }) {
  const { data, loading, at } = useFundNav(pid)
  const last = data?.last, day = data?.day
  const d1 = last && day ? day.pct : null
  const on = day ? new Date(day.t * 1000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : ''
  const who = pid ? 'Portfolio NAV' : 'Your NAV'
  return (
    <button type="button" className="mf-kvb mf-nav" onClick={onOpen}
      title={`${who}: your funds followed like one fund that started at ₹10 on your first purchase.${d1 != null ? ` ${d1 >= 0 ? 'Up' : 'Down'} ${Math.abs(d1 * 100).toFixed(2)}% on ${on}, the last day your funds were priced.` : ''} Tap for Performance`}>
      <span><em>{who}<ChevronRight size={12} /></em></span>
      <b>{last ? <><small className="fr" aria-label="started at ₹10, now">₹10 →</small>₹{last.nav >= 1000 ? Math.round(last.nav).toLocaleString('en-IN') : last.nav.toFixed(2)}{d1 != null && <small className={tone(d1)}>{d1 >= 0 ? '▲' : '▼'}{Math.abs(d1 * 100).toFixed(2)}%</small>}{d1 != null && <small className="on">{on}</small>}</>
        : <span className="dim">{loading || !at ? '…' : '—'}</span>}</b>
    </button>
  )
}

/** The page's own actions as icon tiles, each with its count: [{ icon, label, n, tone: 'amb', dot: 'blue' | 'amb', onClick }] */
export function Strip({ items }) {
  return (
    <div className="mf-card mf-strip">
      {items.filter(Boolean).map((it) => {
        const I = it.icon, has = it.n !== '' && it.n != null && it.n !== 0
        return (
          <button key={it.label} type="button" onClick={it.onClick} title={it.title}>
            <span className={`mf-si ${it.tone || ''}${has ? ' has' : ''}${it.dot === 'amb' ? ' dotamb' : ''}`}>
              <I size={21} />{has && <b className="n">{it.n}</b>}{it.dot && <i className={`dot${it.dot === 'amb' ? ' a' : ''}`} />}
            </span>
            <span className="mf-sl">{it.label}</span>
          </button>
        )
      })}
    </div>
  )
}

/**
 * The page's tabs, pinned under the app bar while the page scrolls (the same row as Stocks and the other phone pages).
 * sub: a second row pinned with them (the Insights views). Switching keeps the page where it is; when the tabs are
 * pinned, the new view starts right under them instead of the page jumping.
 * actions: the page's actions (the Strip's items). Where the row has room beside the tabs (a laptop) they sit there,
 * small; when it is tight the ones marked short show as just their icon (their name on hover). onInline(true) tells
 * the page to drop its Strip; on a phone, or with no room even then, the Strip stays.
 */
export function Tabs({ items, cur, onPick, sub, subKey, actions, onInline }) {
  const sent = useRef(null), pinned = useRef(false)
  const phone = useIsPhone()
  const row = useRef(null), meas = useRef(null)
  const [mode, setMode] = useState('strip')   // 'full' | 'compact' (short ones as icons) | 'strip'
  const acts1 = (actions || []).filter(Boolean)
  // room for the actions: the row's width less the tabs' own, measured again whenever either changes size. A hidden
  // copy of the actions, always at full size, gives their width.
  useLayoutEffect(() => {
    const r = row.current, m = meas.current
    if (phone || !acts1.length || !r || !m || typeof ResizeObserver === 'undefined') { setMode('strip'); return undefined }
    const check = () => {
      const seg = r.querySelector('ion-segment')
      if (!seg) return
      const tabsW = [...seg.querySelectorAll('ion-segment-button')].reduce((w, b) => w + b.getBoundingClientRect().width, 0)
      const room = r.clientWidth - tabsW - 28, full = m.scrollWidth
      const shortW = [...m.querySelectorAll('.mf-tact[data-short] > span')].reduce((w, el) => w + el.getBoundingClientRect().width + 6, 0)
      setMode(room >= full ? 'full' : room >= full - shortW ? 'compact' : 'strip')
    }
    check()
    const ro = new ResizeObserver(check)
    ro.observe(r); ro.observe(m)
    r.querySelectorAll('ion-segment, ion-segment-button').forEach((el) => ro.observe(el))
    return () => ro.disconnect()
  }, [phone, acts1.length, items.length])
  const inline = mode !== 'strip'
  useEffect(() => { onInline?.(inline) }, [inline, onInline])
  // the marker above the tabs: out of sight above the top means the tabs are pinned
  useEffect(() => {
    const el = sent.current
    if (!el || typeof IntersectionObserver === 'undefined') return undefined
    const io = new IntersectionObserver(([e]) => { pinned.current = !e.isIntersecting && e.boundingClientRect.top < (e.rootBounds ? e.rootBounds.top + e.rootBounds.height / 2 : 300) })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  useLayoutEffect(() => { if (pinned.current) sent.current?.scrollIntoView({ block: 'start' }) }, [cur, subKey])
  const btn = (it, hidden) => {
    const I = it.icon, has = it.n !== '' && it.n != null && it.n !== 0
    return (
      <button key={it.label} type="button" className={`mf-tact${(has || it.inline) && it.tone ? ` ${it.tone}` : ''}${it.dot === 'amb' ? ' amb' : ''}`} data-short={it.short ? '' : undefined}
        onClick={hidden ? undefined : it.onClick} title={it.title || it.label} tabIndex={hidden ? -1 : 0}>
        <I size={15} /><span>{it.inline || it.label}</span>{has && !it.inline && <b className="n">{it.n}</b>}{it.dot && <i className={`dot${it.dot === 'amb' ? ' a' : ''}`} />}
      </button>
    )
  }
  return (
    <>
      <div ref={sent} className="mf-tsent" />
      <div className="cf-top-tabs-wrap mf-toptabs mb-1">
        <div ref={row} className="mf-tabrow">
          <IonSegment value={cur} onIonChange={(e) => { const k = String(e.detail.value); if (k !== cur) onPick(k) }} className="cf-top-tabs" scrollable>
            {items.map(([k, label, n, I]) => (
              <IonSegmentButton key={k} value={k}>
                <IonLabel className="mf-tl">{I && <I size={16} className="mf-ti" aria-hidden="true" />}<span>{label}</span>{n != null && <em className="mf-tcount">{n}</em>}</IonLabel>
              </IonSegmentButton>
            ))}
          </IonSegment>
          {!phone && acts1.length > 0 && <div ref={meas} className="mf-tacts measure" aria-hidden="true">{acts1.map((it) => btn(it, true))}</div>}
          {!phone && inline && <div className={`mf-tacts${mode === 'compact' ? ' compact' : ''}`}>{acts1.map((it) => btn(it))}</div>}
        </div>
        {sub && <div className="mf-subrow">{sub}</div>}
      </div>
    </>
  )
}

/** A tab kept in the URL (?tab=, ?i=): switching it replaces the URL and keeps the scroll (utils/scrollKeep). */
export function useUrlTab() {
  const [sp, setSp] = useSearchParams()
  const location = useLocation()
  return [sp, (patch) => {
    const n = new URLSearchParams(sp)
    Object.entries(patch).forEach(([k, val]) => { if (val == null || val === '') n.delete(k); else n.set(k, val) })
    const q = n.toString()
    keepScroll(location.pathname + (q ? `?${q}` : ''))
    setSp(n, { replace: true, state: location.state })
  }]
}

// ── search + sort ──
export const SORTS = {
  value: ['Current value', 'Value', (o) => o.value],
  profit: ['Total profit', 'Profit', (o) => profitOf(o).tot],
  profitPct: ['Total profit %', 'Profit %', (o) => profitOf(o).totPct],
  xirr: ['XIRR', 'XIRR', (o) => o.xirr],
  invested: ['Invested', 'Invested', (o) => o.moneyIn],
  gap: ['Furthest off target', 'Off target', (o) => o.gap],
  below: ['Furthest below its high', 'Below high', (o) => o.below],
  yr: ['Furthest below its 52-week high', '52-week high', (o) => o.yr],
  ahead: ['Ahead of its benchmark', 'vs benchmark', (o) => o.vs?.ahead ?? null],
  name: ['Name', 'Name', (o) => o.sortName],
  cost: ['Current cost', 'Cost', (o) => o.cost],
  unr: ['Unrealised profit', 'Unrealised', (o) => profitOf(o).unr],
  real: ['Realised profit', 'Realised', (o) => profitOf(o).real],
  cagr: ['CAGR', 'CAGR', (o) => o.cagr],
  // EPF, bonds, gold … (../others): their own facts
  gain: ['Profit', 'Profit', (o) => o.gain], rate: ['Interest rate', 'Rate', (o) => o.rate || null], income: ['Interest rate', 'Rate', (o) => o.rate || null], monthly: ['Every month', 'A month', (o) => o.monthly || null],
  matures: ['Maturity date', 'Maturity', (o) => o.matureAt ?? null], back: ['What you get back', 'Get back', (o) => o.back || null], price: ['Price today', 'Price', (o) => (o.live && o.grams > 0 ? o.value / o.grams : null)], atEnd: ['At maturity', 'At maturity', (o) => (o.dep?.ok ? o.dep.atEnd : null)], yearly: ['Yearly return', 'Yearly return', (o) => (o.dep?.ok ? o.dep.yearly : null)], grams: ['Weight', 'Weight', (o) => o.grams || null], loan: ['Loan left', 'Loan', (o) => o.loan || null], yours: ['Yours after the loan', 'Yours', (o) => o.yours ?? null], upd: ['Last updated', 'Updated', (o) => o.age ?? null],
  units: ['Units', 'Units', (o) => o.units || null], nav: ['Price today', 'Price', (o) => o.nav || null], share: ['Share', 'Share', (o) => o.value],
}
// the columns a laptop shows for a portfolio or a fund, each sorting the list when its heading is clicked:
// the money columns, then what each list adds (SIP a month for portfolios, now / target and below high for funds)
// (the value has the money put in under it, as total profit is the difference; the cost has the average price a unit)
export const TCOLS = [['value', 'Value / invested'], ['cost', 'Current cost'], ['profit', 'Total profit'], ['unr', 'Unrealised'], ['real', 'Realised'], ['xirr', 'XIRR / CAGR']]
export const COL = { bench: ['ahead', 'vs benchmark'], gap: ['gap', 'Now / target'], below: ['below', 'Below high'] }
const dirText = (by, d) => (by === 'name' ? (d > 0 ? 'A to Z' : 'Z to A') : d < 0 ? 'High to low ↓' : 'Low to high ↑')
const dirMark = (by, d) => (by === 'name' ? (d > 0 ? 'A–Z' : 'Z–A') : d < 0 ? '↓' : '↑')
const SORT_KEY = 'cf.mf.sort'
function readSort(group) { try { return JSON.parse(localStorage.getItem(SORT_KEY) || '{}')[group] || null } catch { return null } }
/** Remember a list's sort in this browser (a convenience; the default is current value, high to low). */
export function saveSort(group, s) {
  try { const all = JSON.parse(localStorage.getItem(SORT_KEY) || '{}'); all[group] = s; localStorage.setItem(SORT_KEY, JSON.stringify(all)) } catch { /* not kept */ }
  window.dispatchEvent(new CustomEvent('cf-mf-sort', { detail: group }))
}
function useSort(group, sorts, cols = TCOLS) {
  const def = { by: 'value', dir: -1 }
  const [s, setS] = useState(() => readSort(group) || def)
  useEffect(() => {
    const on = (e) => { if (e.detail === group) setS(readSort(group) || def) }
    window.addEventListener('cf-mf-sort', on)
    return () => window.removeEventListener('cf-mf-sort', on)
  }, [group])   // eslint-disable-line react-hooks/exhaustive-deps
  const cur = sorts.includes(s.by) || (s.by in SORTS && cols.some(([k]) => k === s.by)) ? s : def
  return [cur, (n) => { setS(n); saveSort(group, n) }]
}

/**
 * A list with search (when there are more than five) and sort.
 * items: [{ ...numbers, sortName }]; text(item) is what the search looks through; render(item, terms) draws a card.
 * filter: useListFilter's (../filter/ListFilter.jsx), and node: what is picked, taken together. Only the items it keeps are listed.
 */
export function ListTools({ group, items, sorts, ph, noun, text, render, empty, table, filter }) {
  const [q, setQ] = useState('')
  const tcols = table?.cols || TCOLS
  const [s, setS] = useSort(group, sorts, tcols)
  const [open, setOpen] = useState(false)
  const phone = useIsPhone()
  // a laptop shows one aligned row per item with every column (a table); tablets, phones and narrow windows show cards
  const box = useRef(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // a row needs about 74px a column besides the name: narrower than that, cards
  const cols = width >= 290 + tcols.length * 74 ? tcols : null
  const n = items.length, canSearch = n > 5
  const kept = filter ? items.filter(filter.keep) : items
  const terms = (canSearch ? q : '').toLowerCase().split(/\s+/).filter(Boolean)
  const get = SORTS[s.by][2]
  const list = kept.filter((x) => terms.every((t) => text(x).toLowerCase().includes(t))).sort((a, b) => {
    const va = get(a), vb = get(b)
    if (va == null || vb == null || Number.isNaN(va) || Number.isNaN(vb)) return va == null || Number.isNaN(va) ? (vb == null || Number.isNaN(vb) ? 0 : 1) : -1
    return (typeof va === 'string' ? va.localeCompare(vb) : va - vb) * s.dir
  })
  const pick = (k) => { setS(s.by === k ? { by: k, dir: -s.dir } : { by: k, dir: k === 'name' ? 1 : -1 }); setOpen(false) }
  const opts = (
    <>
      {sorts.map((k) => (
        <button key={k} type="button" className={`mf-opt${s.by === k ? ' on' : ''}`} onClick={() => pick(k)}>
          <span>{SORTS[k][0]}</span>{s.by === k && <small>{dirText(k, s.dir)}</small>}
        </button>
      ))}
    </>
  )
  if (!n) return empty || null
  return (
    <>
      <div className="mf-tools">
        {filter?.button}
        {canSearch ? (
          <label className="mf-srch">
            <Search size={17} />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" autoComplete="off" spellCheck={false} placeholder={ph} aria-label={ph}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
            {q && <button type="button" className="clr" onClick={() => setQ('')} aria-label="Clear search"><X size={15} /></button>}
          </label>
        ) : <span className="mf-count">{filter?.n ? `${kept.length} of ` : ''}{n} {n === 1 ? noun[0] : noun[1]}</span>}
        {n > 1 && (
          <button type="button" className="mf-btn mf-sortb" onClick={() => setOpen(!open)} aria-haspopup="dialog" aria-label="Sort">
            <ArrowUpDown size={16} /><span>{SORTS[s.by][1]}</span><em>{dirMark(s.by, s.dir)}</em>
          </button>
        )}
        {open && !phone && (
          <>
            <div className="mf-scrim" onClick={() => setOpen(false)} />
            <div className="mf-sortm" role="dialog" aria-label="Sort"><h6>Sort {noun[1]} by</h6>{opts}<p>Tap the ticked one again to flip the order.</p></div>
          </>
        )}
      </div>
      {phone && (
        <Sheet open={open} onClose={() => setOpen(false)} title={`Sort ${noun[1]} by`}>
          <div className="mf-page mf-sheet" style={{ paddingBottom: 0 }}>{opts}<p className="mf-hint">Tap the ticked one again to flip the order.</p></div>
        </Sheet>
      )}
      {filter?.tags && (canSearch ? <div className="lf-w">{filter.tags}<span className="mf-count">{kept.length} of {n} {noun[1]}</span></div> : filter.tags)}
      {filter?.node}
      {filter?.panel}
      {terms.length > 0 && <div className="mf-meta n"><span>{list.length} of {kept.length} {noun[1]}</span><button type="button" className="mf-lnk" onClick={() => setQ('')}>Clear</button></div>}
      <div ref={box}>
        {!list.length ? (!kept.length && filter?.n ? <div className="mf-card mf-empty"><span>No {noun[1]} fit what you picked.</span><button type="button" className="mf-btn" onClick={filter.clear}>Clear filter</button></div>
          : <div className="mf-card mf-empty"><span>No {noun[1]} match “{q}”.</span><button type="button" className="mf-btn" onClick={() => setQ('')}>Clear search</button></div>)
          : table && cols && !phone ? <Table list={list} terms={terms} s={s} pick={pick} table={table} noun={noun} cols={cols} top={terms.length ? 0 : 12} />
            : <div className="mf-grid" style={{ marginTop: terms.length ? 0 : 12 }}>{list.map((x) => render(x, terms))}</div>}
      </div>
    </>
  )
}

/** what "Benchmark" means, behind its ⓘ */
export const BENCH_TIP = 'What the same money, on the same dates, would have made in the fund\'s benchmark: the index AMFI sets for its category. Nifty 500 for a flexi cap fund, Midcap 150 for a mid cap fund, a mix of Nifty 50 and bonds for a hybrid fund. Where that index is not free (debt funds), government bonds or the overnight rate stand in. Green: your fund did better. Red: the benchmark did.'
// a fund's or a stock's average price a unit (a portfolio has none)
const avgOf = (o) => (o.units > 0 && o.cost > 0 ? o.cost / o.units : 0)
/** Portfolios or funds as a table: one row each, every number in its column. table: { name(x, terms), open(x), key(x) }, and for a page
 *  with its own columns cell(k, x) (undefined: the usual one) and widths { k: css } */
function Table({ list, terms, s, pick, table, noun, cols, top }) {
  const { inr, masked } = useFmt()
  const pct = (p) => (p == null ? <small className="dim">—</small> : <small className={tone(p)}>{p >= 0 ? '▲' : '▼'}{Math.abs(p).toFixed(1)}%</small>)
  const money = (v, p) => <><b className={v ? tone(v) : ''}>{inr(v, 1)}</b>{pct(p)}</>
  const cell = (k, o) => {
    const r = profitOf(o)
    if (k === 'value') return <><b>{inr(o.value)}</b><small className="mut" title="Invested: the money you put in">{inr(o.moneyIn)}</small></>
    if (k === 'cost') { const a = avgOf(o); return <>{inr(o.cost)}{a > 0 && <small className="mut" title="Your average price">avg {masked ? '₹ ••••' : `₹${a.toLocaleString('en-IN', { maximumFractionDigits: a < 1000 ? 2 : 0 })}`}</small>}</> }
    if (k === 'profit') return money(r.tot, r.totPct)
    if (k === 'unr') return money(r.unr, r.unrPct)
    if (k === 'real') return money(r.real, r.realPct)
    if (k === 'below') return o.yr === undefined ? <Below v={o.below} /> : <><Below v={o.below} amb={20} />{o.yr != null && <small className="dim" title="Below its 52-week high">1 yr {o.yr < 0.5 ? 'at high' : `▼${o.yr.toFixed(1)}%`}</small>}</>
    if (k === 'gap') return <NowTarget x={o} />
    if (k === 'ahead') {
      if (!o.vs) return <span className="dim" title={o.kind?.why || ''}>—</span>
      return <span className="mf-vc" title={vsText(o.vs)}><small>You</small><b className={aheadTone(o.vs)}>{pc(rate(o.xirr))}</b><small>{vsName(o.vs, true)}</small><span>{pc(rate(o.vs.xirr))}</span></span>
    }
    const x = rate(o.xirr), g = rate(o.cagr)
    if (x == null) return <span className="dim">{o.why === 'too-new' ? 'Too new' : '—'}</span>
    return <><b className={tone(x)} title="XIRR: a year, counting when each rupee went in and came out">{pc(x)}</b><small className={g == null ? 'dim' : 'mut'} title="CAGR: a year, on what the units you hold cost">{g == null ? '—' : pc(g)}</small></>
  }
  return (
    <div className="mf-card mf-tbl" style={{ marginTop: top, '--cols': cols.map(([k]) => (table.widths?.[k] || { ahead: 'minmax(126px, 1.6fr)', gap: 'minmax(78px, 1fr)' }[k] || 'minmax(64px, 1fr)')).join(' ') }} role="table" aria-label={noun[1]}>
      <div className="mf-tr h" role="row">
        <button type="button" role="columnheader" className={s.by === 'name' ? 'on' : ''} onClick={() => pick('name')}>{noun[1][0].toUpperCase() + noun[1].slice(1)}{s.by === 'name' && <em>{dirMark('name', s.dir)}</em>}</button>
        {cols.map(([k, l]) => {
          const head = <button key={k} type="button" role="columnheader" className={`c${s.by === k ? ' on' : ''}`} onClick={() => pick(k)} title={`Sort by ${SORTS[k][0].toLowerCase()}`}>{l}{s.by === k && <em>{dirMark(k, s.dir)}</em>}</button>
          return k === 'ahead' ? <span key={k} className="c hi">{head}<InfoTip text={table.benchTip || BENCH_TIP} /></span> : head
        })}
        <span />
      </div>
      {list.map((x) => (
        <Tap key={table.key(x)} className="mf-tr" onClick={() => table.open(x)}>
          <div className="nm" role="cell">{table.name(x, terms)}</div>
          {cols.map(([k]) => <div key={k} className="c n" role="cell">{table.cell?.(k, x) ?? cell(k, x.o || x)}</div>)}
          <ChevronRight size={16} className="chev" />
        </Tap>
      ))}
    </div>
  )
}

/** A small window: a bottom sheet on a phone, a centred box on a laptop (Esc or a click outside closes it). */
export function Pop({ open, onClose, title, children, width = 380 }) {
  const phone = useIsPhone()
  useEffect(() => {
    if (!open || phone) return undefined
    const on = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [open, phone, onClose])
  if (phone) return <Sheet open={open} onClose={onClose} title={title}><div className="mf-page mf-sheet" style={{ paddingBottom: 0 }}>{children}</div></Sheet>
  if (!open) return null
  // on the body, so the page's slide-in animation (a transform) can't move it
  return createPortal(
    <>
      <div className="mf-scrim dim" onClick={onClose} />
      <div className="mf-page mf-pop" style={{ width }} role="dialog" aria-modal="true" aria-label={title}>
        <div className="mf-poph"><h6>{title}</h6><button type="button" onClick={onClose} aria-label="Close"><X size={16} /></button></div>
        {children}
      </div>
    </>,
    document.body,
  )
}

/**
 * A page opened from another one (Drifted, Rebalance, Targets, Fund house stops, Below high): the whole screen on a
 * phone; on a laptop a window over the page it came from, like the app's other dialogs (Esc, ✕ or a click outside
 * closes it). footer: buttons kept in view at the bottom (Targets' Save).
 */
export const SubState = createContext({ closing: false, gone: null })
export function SubScreen({ title, subtitle, onBack, footer, width = 880, children }) {
  const phone = useIsPhone()
  const { closing, gone } = useContext(SubState)
  useEffect(() => {
    if (phone) return undefined
    const on = (e) => { if (e.key === 'Escape') onBack() }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [phone, onBack])
  // a phone: a page that slides up over the one it came from, with a back arrow, the way Add family opens.
  // Back (the arrow or the phone's gesture) changes the URL; the router keeps this on the page while it slides away.
  if (phone) return (
    <IonModal isOpen={!closing} onDidDismiss={() => (closing ? gone?.() : onBack())} className="cf-page-modal mf-subm">
      <IonHeader className="ion-no-border">
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onBack} className="cf-icon-btn" aria-label="Back"><ArrowLeft size={24} /></IonButton></IonButtons>
          <IonTitle className="cf-title mf-subt"><span>{title}</span>{subtitle && <small>{subtitle}</small>}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="mf-subc">{children}<div style={{ height: 'calc(env(safe-area-inset-bottom) + 16px)' }} /></IonContent>
      {footer && <IonFooter className="mf-subf"><div className="mf-page">{footer}</div></IonFooter>}
    </IonModal>
  )
  return createPortal(
    <div className="mf-dlgw">
      <div className="mf-scrim dim" onClick={onBack} />
      <div className="mf-page mf-dlg" style={{ maxWidth: width }} role="dialog" aria-modal="true" aria-label={title}>
        <div className="mf-dlgh"><span><b>{title}</b>{subtitle && <small>{subtitle}</small>}</span><button type="button" onClick={onBack} aria-label="Close" title="Close (Esc)"><X size={18} /></button></div>
        <div className="mf-dlgb">{children}</div>
        {footer && <div className="mf-dlgf">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

/** A short list to pick from, as a bottom sheet on a phone and a small window on a laptop. */
export function PickList({ open, onClose, title, items }) {
  return (
    <Pop open={open} onClose={onClose} title={title} width={340}>
      {items.map((it) => {
        const I = it.icon
        return (
          <button key={it.key || it.label} type="button" className={`mf-opt${it.danger ? ' down' : ''}`} onClick={() => { onClose(); afterClose(it.onClick) }}>
            {I && <I size={18} />}<span style={{ flex: 1 }}>{it.label}</span>{it.right}
          </button>
        )
      })}
    </Pop>
  )
}

/** Fund house initials in the house's colour */
export function Badge({ house, name }) {
  const b = houseBadge(house, name)
  return <span className="mf-badge" style={{ background: b.color }}>{b.ab}</span>
}
const OWN = ['#c084fc', '#60a5fa', '#34d399', '#fbbf24', '#f472b6', '#2dd4bf']
const hashOf = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
/** A card or row you can tap: a div with button behaviour (cards hold blocks, which a <button> may not) */
export function Tap({ onClick, className, children, title }) {
  return <div role="button" tabIndex={0} title={title} className={className} onClick={onClick} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick() } }}>{children}</div>
}
export function Avatar({ name }) {
  const c = OWN[hashOf(name) % OWN.length]
  return <span className="mf-av" style={{ background: `${c}22`, color: c }}>{String(name || '?').trim()[0] || '?'}</span>
}

/** SIP chip text from a detected SIP: "SIP ₹5K weekly" */
export function sipText(s, inr) {
  if (!s?.running) return null
  return `SIP ${inr(s.amount)} ${s.frequency === 'monthly' ? 'monthly' : s.label}`
}

/** How far a fund's NAV is under its all-time high: ▼18.6% (amber from 5%; a stock's from 20%), "At high" within 0.5% */
export function Below({ v, amb = 5 }) {
  if (v == null || !Number.isFinite(v)) return <span className="dim">—</span>
  if (v < 0.5) return <span className="dim">At high</span>
  return <span className={`mf-bl${v >= amb ? ' amb' : ''}`}>▼{pc(v)}</span>
}
/** A fund's share of its portfolio against the target: 33% / 35% (amber when the portfolio counts it off target) */
export function NowTarget({ x }) {
  if (!x.tsum) return <span className="dim">{pc(x.now, 0)} / —</span>
  return <span className={x.isOff ? 'amb' : ''}>{pc(x.now, 0)} / {pc(x.target || 0, 0)}</span>
}
const rateOf = (o, k) => {
  const x = rate(k === 'xirr' ? o.xirr : o.cagr)
  return x == null ? <span className="dim">{k === 'xirr' && o.why === 'too-new' ? 'Too new' : '—'}</span> : pc(x)
}

/** While searching: the funds of a portfolio the words matched ("Has Parag Parikh Flexi Cap") */
function useVia({ q, terms, name, owner, fundText }) {
  const own = `${name} ${owner} ${q.platform}`.toLowerCase()
  const via = terms.length && !terms.every((t) => own.includes(t)) ? q.pos.filter((x) => terms.some((t) => fundText(x).toLowerCase().includes(t))) : []
  return via.map((x) => <span key={x.code} className="mf-chip c-blue">Has <Hl text={x.base || x.name} terms={terms} /></span>)
}

/** A portfolio as a card: its name (the avatar is its owner), value, money in, the three profits, then cost · XIRR · CAGR · SIP */
export function PortCard({ q, terms, name, owner, onOpen, fundText }) {
  const { inr } = useFmt()
  const via = useVia({ q, terms, name, owner, fundText })
  return (
    <Tap className="mf-card mf-pc" onClick={onOpen}>
      <div className="mf-pch" title={[owner, q.platform].filter(Boolean).join(' · ')}><Avatar name={owner || name} /><span className="t"><b><Hl text={name} terms={terms} /></b></span><ChevronRight size={16} /></div>
      {via.length > 0 && <div className="mf-chips">{via}</div>}
      <div className="mf-pcv n"><b>{inr(q.value)}</b>{q.value > 0 && <span>invested {inr(q.moneyIn)}</span>}</div>
      {q.value > 0 && (
        <>
          <Trio o={q} sm />
          <div className="mf-kp k4 n">
            <div><small>Current cost</small><b>{inr(q.cost)}</b></div>
            <div><small>XIRR</small><b>{rateOf(q, 'xirr')}</b></div>
            <div><small>CAGR</small><b>{rateOf(q, 'cagr')}</b></div>
            <div><small>SIP / month</small><b>{q.sip?.on ? inr(q.sip.total) : <span className="dim">—</span>}</b></div>
          </div>
          {q.vs && <VsLine vs={q.vs} own={q.xirr} />}
        </>
      )}
    </Tap>
  )
}
/** The name cell of a portfolio's row in the laptop table */
export function PortName({ q, terms, name, owner, fundText }) {
  const { inr } = useFmt()
  const via = useVia({ q, terms, name, owner, fundText })
  return (
    <div className="mf-tn2" title={[owner, q.platform].filter(Boolean).join(' · ')}><Avatar name={owner || name} />
      <span className="t"><b><Hl text={name} terms={terms} /></b>{q.sip?.on && <small className="mf-ptag n">SIP {inr(q.sip.total)} a month</small>}{via.length > 0 && <span className="mf-chips">{via}</span>}</span>
    </div>
  )
}

/**
 * A fund as a card, either across every portfolio (f) or in one portfolio (x = that position): its own name, its value,
 * the three profits, then cost · XIRR · CAGR · below high. The fund house is the badge.
 */
export function FundCard({ f, x, terms = [], onOpen }) {
  const { inr } = useFmt()
  const o = x || f
  return (
    <Tap className="mf-card mf-pc" onClick={onOpen} title={f.name}>
      <div className="mf-pch"><Badge house={f.house} name={f.full} /><span className="t"><FName x={f} terms={terms} kind={o.kind} /></span><ChevronRight size={16} /></div>
      <div className="mf-pcv n"><b>{inr(o.value)}</b><span>invested {inr(o.moneyIn)}</span></div>
      <Trio o={o} sm />
      <div className="mf-kp k4 n">
        <div><small>Current cost</small><b>{inr(o.cost)}</b></div>
        <div><small>XIRR</small><b>{rateOf(o, 'xirr')}</b></div>
        <div><small>CAGR</small><b>{rateOf(o, 'cagr')}</b></div>
        <div><small>Below high</small><b><Below v={f.below} /></b></div>
      </div>
      {o.vs && <VsLine vs={o.vs} own={o.xirr} />}
    </Tap>
  )
}
/**
 * A fund's name up to its plan ("Parag Parikh Flexi Cap Fund", as the sheet writes it) with its plan small under it
 * ("Direct · Growth"). dense: rows that already carry a line of numbers show the plan only when another of your funds
 * has the same name (its Direct and Regular plans), so the two can be told apart.
 * kind: its sub-type goes first in that line ("Flexi Cap · Direct · Growth").
 */
export function FName({ x, terms = [], dense, inline, kind }) {
  const tag = [kind?.sub, x?.tag && (!dense || x.dup) ? x.tag : ''].filter(Boolean).join(' · ')
  return <><b><Hl text={x?.base || x?.name || ''} terms={terms} /></b>{tag ? <small className={`mf-ptag${inline ? ' in' : ''}`}>{tag}</small> : null}</>
}
/** The name cell of a fund's row in the laptop table: the badge (its fund house) and its name */
export function FundName({ f, terms = [], kind = f.kind }) {
  return (
    <div className="mf-tn2" title={f.name}><Badge house={f.house} name={f.full} />
      <span className="t"><FName x={f} terms={terms} kind={kind} /></span>
    </div>
  )
}

/** one line on a card: what your money made a year, and what the same money made in its benchmark */
export function VsLine({ vs, own }) {
  return <div className="mf-vs n" title={vsText(vs)}><span>You <b className={aheadTone(vs)}>{pc(rate(own))}</b></span><span>{vsName(vs)} <b>{pc(rate(vs.xirr))}</b></span></div>
}
/** Two switch rows for a fund: has the fund house stopped new SIPs / lump sums? */
export function StopSwitches({ sipStop, lsStop, onSip, onLump }) {
  const row = (on, title, sub, fn) => (
    <button type="button" className={`mf-tgl${on ? ' on' : ''}`} onClick={fn} aria-pressed={on}>
      <span><b>{title}</b><small>{sub}</small></span>
      <span className={`relative inline-block w-[44px] h-[26px] shrink-0 rounded-full transition-colors ${on ? 'bg-amber-500' : 'bg-[var(--text-dim)]/35'}`}><span className={`absolute top-[3px] h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-[21px]' : 'left-[3px]'}`} /></span>
    </button>
  )
  return (
    <>
      {row(sipStop, 'New SIPs', "Plans won't put SIP money in this fund", onSip)}
      {row(lsStop, 'Lump sums', "Plans won't put a lump sum or switch in", onLump)}
    </>
  )
}

export { Check, TargetIcon }
export function useOnce(fn) { const done = useRef(false); useEffect(() => { if (!done.current) { done.current = true; fn() } }) }
