// Building blocks of the phone Mutual Funds screens (summary card, strips, portfolio and fund cards).
// Dark theme only; numbers first, labels under them, the same card on every screen.
import { Repeat, PieChart, TrendingUp, TrendingDown, CheckCircle2, Eye, EyeOff, LineChart, Layers, Scale, Target, ChevronRight, FileUp, X, Lock } from 'lucide-react'
import { formatINR, splitFundName } from '../../data/familyData'
import { useMask } from '../../context/MaskContext'
import { fundKind } from '../../phone/LeadIcon'
import { useIsPhone } from '../../components/native'

export const C = { card: '#182039', border: '#242d4a', hero: '#1f2847', line: '#222a44', label: '#a3adbf', up: '#5fcf9e', down: '#f08a9b', amber: '#fbbf24', accent: '#00b386' }
const up = (v) => ((v || 0) >= 0 ? C.up : C.down)
const arrow = (v) => ((v || 0) >= 0 ? '▲' : '▼')
export const pct1 = (v) => `${Math.abs(v || 0).toFixed(1)}%`
export const rateTxt = (x) => (x == null ? '—' : `${(x * 100).toFixed(1)}%`)

export function Tile({ I, c, size = 34 }) {
  return <span className="flex shrink-0 items-center justify-center rounded-[10px]" style={{ width: size, height: size, background: `${c}22`, color: c }}><I size={Math.round(size / 2)} /></span>
}
export function Card({ children, className = '', style, onClick }) {
  return <div onClick={onClick} className={`overflow-hidden rounded-2xl border ${onClick ? 'cursor-pointer active:opacity-90' : ''} ${className}`} style={{ background: C.card, borderColor: C.border, ...style }}>{children}</div>
}
/** Four numbers in a row, value on top and a small label under it. */
export function Cells({ items, small }) {
  return (
    <div className="flex">
      {items.map(([v, l, color], i) => (
        <div key={l} className="min-w-0 flex-1 py-[7px] text-center" style={i ? { borderLeft: `1px solid ${C.line}` } : undefined}>
          <div className={`whitespace-nowrap tabular-nums ${small ? 'text-[12px]' : 'text-[12.5px]'}`} style={{ color: color || '#e2e7ef' }}>{v}</div>
          <div className="mt-0.5 whitespace-nowrap text-[9.5px]" style={{ color: C.label }}>{l}</div>
        </div>
      ))}
    </div>
  )
}

/** The summary card (dashboard and portfolio): value + returns, invested / cost / XIRR / CAGR, unrealised / realised, then the strip. */
export function SummaryCard(props) {
  const phone = useIsPhone()
  return phone ? <SummaryCardPhone {...props} /> : <SummaryCardWide {...props} />
}

/** The numbers of the summary card, shared by phone and laptop: [value, label, colour, small % after the value] */
function summaryNums({ s, r, cells, sip, noSplit, money }) {
  const four = cells || [
    [money(s.invested || 0), 'Invested'],
    [money(s.holdingsCost || 0), 'Current cost'],
    [rateTxt(r.xirr), 'XIRR', r.xirr == null ? C.label : up(r.xirr)],
    [rateTxt(r.cagr), 'CAGR', r.cagr == null ? C.label : up(r.cagr)],
  ]
  const more = [
    ...(noSplit ? [] : [[money(Math.abs(s.unrealizedPL || 0)), 'Unrealised', up(s.unrealizedPL), s.unrealizedPLPct], [money(Math.abs(s.realizedPL || 0)), 'Realised', up(s.realizedPL), s.realizedPLPct]]),
    ...(sip ? [[sip.on ? sip.text.split(' · ')[0].replace(' / month', '/mo') : 'None', sip.on && sip.text.includes(' · ') ? `SIP · ${sip.text.split(' · ').slice(1).join(' · ')}` : 'SIP']] : []),
  ]
  return { four, more }
}
/** One number: the value in regular weight, its label small and grey under it. */
function Num({ v, l, c, p, first }) {
  return (
    <div className={`min-w-0 px-3.5 py-2.5 ${p != null ? 'flex-[1.5]' : 'flex-1'}`} style={first ? undefined : { borderLeft: `1px solid ${C.line}` }}>
      <div className="truncate whitespace-nowrap text-[11px]" style={{ color: C.label }}>{l}</div>
      <div className="mt-0.5 truncate whitespace-nowrap text-[14px] tabular-nums" style={{ color: c || '#e2e7ef' }}>{v}{p != null && <span className="ml-1 text-[10px] opacity-70">{arrow(p)}{pct1(p)}</span>}</div>
    </div>
  )
}
/** The main number: current value large, total returns as one quiet line under it. */
function Hero({ s, money, valueLabel, masked, toggleMask, big }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-[11.5px]" style={{ color: C.label }}>{valueLabel}
        <button type="button" onClick={toggleMask} aria-label="Hide numbers" className="flex text-slate-500 hover:text-slate-300">{masked ? <EyeOff size={13} /> : <Eye size={13} />}</button></div>
      <div className={`mt-0.5 whitespace-nowrap font-semibold leading-tight tabular-nums text-slate-50 ${big ? 'text-[26px]' : 'text-[24px]'}`}>{money(s.current || 0)}</div>
      <div className="mt-1 whitespace-nowrap text-[12.5px] tabular-nums">
        <span style={{ color: up(s.totalPL) }}>{(s.totalPL || 0) >= 0 ? '+' : '−'}{money(Math.abs(s.totalPL || 0))} ({arrow(s.totalPL)} {Math.abs(s.totalPLPct || 0).toFixed(2)}%)</span>
        <span style={{ color: C.label }}> total returns</span>
      </div>
    </div>
  )
}
function Goals({ goals }) {
  if (!goals?.length) return null
  return (
    <div className="flex items-center gap-2 border-t px-3 py-2.5" style={{ borderColor: C.line }}>
      <Target size={15} className="shrink-0 text-sky-400" />
      <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
        {goals.map((g, i) => <button key={g.id} type="button" onClick={g.onClick} className="whitespace-nowrap rounded-full px-2.5 py-[3px] text-[11.5px]" style={{ background: i % 2 ? '#f472b61a' : '#38bdf81a', color: i % 2 ? '#f9a8d4' : '#7dd3fc' }}>{g.name} <span className="opacity-80">{g.pct}%</span></button>)}
      </div>
    </div>
  )
}

/** Laptop: value and returns on the left, every other number in one row beside them, then the strip and the buttons. */
function SummaryCardWide({ stats, returns, goals, strip, actions, sip, cells, money = formatINR, valueLabel = 'Current value', noSplit, children }) {
  const { masked, toggleMask } = useMask()
  const s = stats || {}
  const r = returns || {}
  const { four, more } = summaryNums({ s, r, cells, sip, noSplit, money })
  const split = more.filter((x) => x[1] === 'Unrealised' || x[1] === 'Realised')
  const all = [four[0], four[1], ...split, ...four.slice(2), ...more.filter((x) => !split.includes(x))]
  const row = [...(strip || []), ...(actions || []).map((x) => ({ ...x, action: true }))]
  return (
    <Card className="mt-3">
      <div className="m-2 mb-0 flex items-center rounded-[14px] px-5 py-3.5" style={{ background: C.hero }}>
        <div className="shrink-0 pr-6"><Hero s={s} money={money} valueLabel={valueLabel} masked={masked} toggleMask={toggleMask} big /></div>
        <div className="flex min-w-0 flex-1 border-l" style={{ borderColor: 'rgba(255,255,255,.08)' }}>
          {all.map(([v, l, c, p], i) => <Num key={l} v={v} l={l} c={c} p={p} first={!i} />)}
        </div>
      </div>
      {children}
      <Goals goals={goals} />
      {row.length > 0 && (
        <div className="mt-2 flex border-t" style={{ borderColor: C.border }}>
          {row.map(({ I, n, label, onClick, color, action }, i) => (
            <button key={label} type="button" onClick={onClick} className="flex min-w-0 flex-1 flex-col items-center justify-center gap-[3px] py-2.5 hover:bg-white/[0.03]"
              style={i ? { borderLeft: `1px solid ${C.border}` } : undefined}>
              <span className="flex items-center gap-1 text-[12.5px] tabular-nums" style={{ color: color || '#cbd5e1' }}><I size={15} />{n != null && n}</span>
              <span className="whitespace-nowrap text-[11px]" style={{ color: action ? '#cbd5e1' : C.label }}>{label}</span>
            </button>
          ))}
        </div>
      )}
    </Card>
  )
}

/** Phone: the current value on top with total returns under it, then the other numbers as quiet rows (label left,
 *  value right, two to a row), no icons; then SIP, goals and the strip. */
const SOFT_UP = '#5fcf9e', SOFT_DOWN = '#f08a9b'
const soft = (v) => ((v || 0) >= 0 ? SOFT_UP : SOFT_DOWN)
function SummaryCardPhone({ stats, returns, goals, strip, sip, cells, money = formatINR, valueLabel = 'Current value', noSplit, children }) {
  const { masked, toggleMask } = useMask()
  const s = stats || {}
  const r = returns || {}
  const sign = (v) => `${(v || 0) >= 0 ? '+' : '−'}${money(Math.abs(v || 0))}`
  const rate = (x) => (x == null ? ['—', C.label] : [`${(x * 100).toFixed(1)}%`, soft(x)])
  const rows = cells
    ? cells.map(([v, l, c]) => [l, v, c])
    : [
      ['Invested', money(s.invested || 0)], ['Current cost', money(s.holdingsCost || 0)],
      ...(noSplit ? [] : [['Unrealised', sign(s.unrealizedPL), soft(s.unrealizedPL), s.unrealizedPLPct], ['Realised', sign(s.realizedPL), soft(s.realizedPL), s.realizedPLPct]]),
      ['XIRR', ...rate(r.xirr)], ['CAGR', ...rate(r.cagr)],
    ]
  return (
    <Card className="mt-3">
      <div className="px-4 pt-3.5 pb-3" style={{ background: C.hero }}>
        <div className="flex items-center gap-1.5 text-[11.5px]" style={{ color: C.label }}>{valueLabel}
          <button type="button" onClick={toggleMask} aria-label="Hide numbers" className="flex text-slate-500">{masked ? <EyeOff size={13} /> : <Eye size={13} />}</button></div>
        <div className="mt-0.5 flex items-baseline justify-between gap-3">
          <div className="whitespace-nowrap text-[24px] font-semibold leading-tight tabular-nums text-slate-50">{money(s.current || 0)}</div>
          <div className="whitespace-nowrap text-right text-[13px] tabular-nums" style={{ color: soft(s.totalPL) }}>{sign(s.totalPL)} <span className="text-[11.5px] opacity-80">{arrow(s.totalPL)} {Math.abs(s.totalPLPct || 0).toFixed(1)}%</span></div>
        </div>
        {sip && <div className="mt-1.5 flex items-center gap-1.5 text-[11.5px]" style={{ color: C.label }}><Repeat size={12} style={{ color: sip.on ? '#7dd3fc' : C.label }} />SIP <span className="tabular-nums" style={{ color: sip.on ? '#cbd5e1' : C.label }}>{sip.text}</span></div>}
      </div>
      {(() => {
        // three to a row, value on top and a small grey label under it: money first, then the returns and rates
        const by = (l) => rows.find((x) => x[0] === l)
        const order = cells ? rows : [by('Invested'), by('Current cost'), by('Unrealised'), by('Realised'), by('XIRR'), by('CAGR')].filter(Boolean)
        const cols = 2
        return (
          <div className="grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {order.map(([l, v, c, p], i) => (
              <div key={l} className="min-w-0 px-4 py-2.5" style={{ borderTop: `1px solid ${C.line}`, borderLeft: i % cols ? `1px solid ${C.line}` : undefined }}>
                <div className="truncate text-[11px]" style={{ color: C.label }}>{l}</div>
                <div className="mt-0.5 truncate text-[14px] tabular-nums" style={{ color: c || '#e2e7ef' }}>{v}{p != null && <span className="ml-1 text-[10px] opacity-70">{arrow(p)}{pct1(p)}</span>}</div>
              </div>
            ))}
          </div>
        )
      })()}
      {children}
      <Goals goals={goals} />
      {strip && <div className="flex border-t" style={{ borderColor: C.border }}>{strip.map((c, i) => <StripCell key={c.label} {...c} first={!i} />)}</div>}
    </Card>
  )
}

/** One cell of a strip: icon (+ number), label under it. */
export function StripCell({ I, n, label, onClick, first, color }) {
  return (
    <button type="button" onClick={onClick} className="flex min-w-0 flex-1 flex-col items-center justify-center gap-[3px] py-[9px] pb-2.5 text-slate-200 active:bg-white/5" style={first ? undefined : { borderLeft: `1px solid ${C.border}` }}>
      <span className="flex items-center gap-1 text-[12.5px] tabular-nums" style={{ color: color || '#cbd5e1' }}><I size={15} />{n != null && n}</span>
      <span className="whitespace-nowrap text-[10.5px]" style={{ color: C.label }}>{label}</span>
    </button>
  )
}
/** A row of actions (Import · New portfolio · Transactions), grey icons. */
export function ActionStrip({ items }) {
  const phone = useIsPhone()
  if (!phone) return (   // laptop: a row of buttons
    <div className="mt-2.5 flex flex-wrap gap-2">
      {items.map(({ I, label, onClick }) => (
        <button key={label} type="button" onClick={onClick} className="flex h-9 items-center gap-2 rounded-lg border px-3.5 text-[13px] font-medium text-slate-200 hover:bg-white/5" style={{ background: C.card, borderColor: C.border }}>
          <I size={15} className="text-slate-400" />{label}
        </button>
      ))}
    </div>
  )
  return (
    <Card className="mt-2.5 flex">
      {items.map(({ I, label, onClick }, i) => (
        <button key={label} type="button" onClick={onClick} className="flex min-w-0 flex-1 flex-col items-center gap-[5px] py-2.5 text-slate-300 active:bg-white/5" style={i ? { borderLeft: `1px solid ${C.border}` } : undefined}>
          <I size={18} /><span className="whitespace-nowrap text-[11.5px] font-medium">{label}</span>
        </button>
      ))}
    </Card>
  )
}
export function ImportBanner({ text, onImport, onLater }) {
  return (
    <div className="mt-2.5 flex items-center gap-2.5 rounded-xl border px-3 py-2" style={{ background: '#fbbf2414', borderColor: '#fbbf2440' }}>
      <FileUp size={18} className="shrink-0" style={{ color: C.amber }} />
      <div className="min-w-0 flex-1 text-[12.5px] leading-tight"><b className="font-semibold font-medium text-slate-100">{text}</b> <span style={{ color: C.label }}>not in the app</span></div>
      <button type="button" onClick={onImport} className="h-7 rounded-lg px-3 text-[12px] font-semibold text-slate-900" style={{ background: '#f59e0b' }}>Import</button>
      <button type="button" onClick={onLater} aria-label="Later" className="-mr-1 p-1 text-slate-400"><X size={16} /></button>
    </div>
  )
}
export function SectionTitle({ children, right, muted }) {
  return <div className="mx-1 mt-4 mb-0.5 flex items-center justify-between"><div className={`text-[14.5px] font-semibold ${muted ? 'text-slate-400' : 'text-slate-100'}`}>{children}</div>{right}</div>
}

/** A portfolio on the dashboard: name, funds count (+ below high / drifted), value and %, then the four numbers. */
export function PortfolioCard({ name, funds, value, pct, ind, cells, onClick, color = '#a78bfa', I = Layers }) {
  return (
    <Card className="mt-2" onClick={onClick}>
      <div className="flex items-center gap-2.5 px-3 pt-3 pb-2.5">
        <Tile I={I} c={color} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13.5px] font-medium text-slate-100">{name}</div>
          <div className="mt-0.5 flex items-center gap-2 text-[11px]" style={{ color: C.label }}>
            {funds} fund{funds === 1 ? '' : 's'}
            {ind?.buyOpp > 0 && <span className="flex items-center gap-0.5 font-medium" style={{ color: C.up }}><TrendingDown size={12} />{ind.buyOpp}</span>}
            {ind?.rebalance > 0 && <span className="flex items-center gap-0.5 font-medium" style={{ color: C.amber }}><Scale size={12} />{ind.rebalance}</span>}
          </div>
        </div>
        <div className="text-right">
          <div className="whitespace-nowrap text-[14px] font-semibold tabular-nums text-slate-100">{formatINR(value)}</div>
          <div className="mt-0.5 whitespace-nowrap text-[11px] font-medium tabular-nums" style={{ color: up(pct) }}>{arrow(pct)} {pct1(pct)}</div>
        </div>
      </div>
      <div className="border-t" style={{ borderColor: C.line }}><Cells small items={cells} /></div>
    </Card>
  )
}

/** The fund card used everywhere (portfolio, all funds, below high). */
export function FundCard({ h, meta, pos, onClick, money = formatINR, extra, sip }) {
  const n = splitFundName(h.fundName)
  const k = fundKind(h)
  const below = Math.round((h.belowATHPct || 0) * 10) / 10
  const t = h.targetAllocationPct || 0
  const now = h.currentAllocationPct || 0
  const drift = t > 0 && Math.abs(now - t) > (h.thresholdPct || 5)
  const plPct = h.plPct ?? (h.investment > 0 ? (h.pl / h.investment) * 100 : 0)
  const chip = (key, bg, c, body) => <span key={key} className="inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 text-[11px] font-medium leading-[20px]" style={{ background: bg, color: c }}>{body}</span>
  const chips = [
    below >= 5 && chip('b', '#34d3991c', C.up, <><TrendingDown size={12} />{below.toFixed(below < 10 ? 1 : 0)}% below high</>),
    t > 0 && (drift ? chip('t', '#fbbf241f', C.amber, <><Scale size={12} />{now.toFixed(0)}% · target {t.toFixed(0)}%</>) : chip('t', '#94a3b81a', '#94a3b8', <><Scale size={12} />{now.toFixed(0)}% · on target</>)),
    (sip?.running || (!sip && h.ongoingSIP > 0)) && !h.sipRestricted && chip('s', '#38bdf81f', '#7dd3fc', sip?.running ? `SIP ${money(sip.perMonth)}/mo` : 'SIP'),
    ...(extra || []).map((x, i) => chip('x' + i, x.bg, x.c, x.body)),
    (h.lumpsumRestricted || h.sipRestricted) && chip('l', '#fbbf241f', C.amber, <><Lock size={11} />{h.lumpsumRestricted && h.sipRestricted ? 'Stopped' : h.sipRestricted ? 'SIP stopped' : 'Lump sum stopped'}</>),
  ].filter(Boolean)
  return (
    <Card className="mt-2" onClick={onClick}>
      <div className="flex items-start gap-2.5 px-3 pt-3 pb-2">
        <Tile I={k.I} c={k.c} />
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-medium leading-snug text-slate-100">{n.main}</div>
          <div className="mt-0.5 truncate text-[11px]" style={{ color: C.label }}>{meta}</div>
          {chips.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{chips}</div>}
        </div>
        <div className="text-right">
          <div className="whitespace-nowrap text-[14px] font-semibold tabular-nums text-slate-100">{money(h.currentValue)}</div>
          <div className="mt-0.5 whitespace-nowrap text-[11px] font-medium tabular-nums" style={{ color: up(h.pl) }}>{arrow(h.pl)} {pct1(plPct)}</div>
        </div>
      </div>
      <div className="border-t" style={{ borderColor: C.line }}>
        <Cells small items={[
          [money(pos?.invested ?? h.investment ?? 0), 'Invested'],
          [money(h.investment || 0), 'Current cost'],
          [rateTxt(pos?.xirr), 'XIRR', pos?.xirr == null ? C.label : up(pos.xirr)],
          [rateTxt(pos?.cagr), 'CAGR', pos?.cagr == null ? C.label : up(pos.cagr)],
        ]} />
      </div>
    </Card>
  )
}
export { ChevronRight, LineChart }

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const TYPE_C = { Bought: C.up, Sold: C.down, SIP: C.up, 'Lump sum': C.up, Invested: C.up, 'Switch in': '#38bdf8', 'Switch out': '#38bdf8', Redeemed: C.down, SWP: C.down }
/** One transaction: the date in a narrow column, fund name and amount, then the type tag, units @ NAV and the change since.
 *  `name` empty (a fund's own page): the type takes the first line. */
export function TxnRow({ d, dateText, name, type, units, price, amount, sell, since, first, onClick, tail, tailUp = true, note }) {
  const c = TYPE_C[type] || '#94a3b8'
  const tag = <span className="whitespace-nowrap rounded px-[5px] text-[9.5px] font-semibold leading-[15px]" style={{ background: `${c}1f`, color: c }}>{type}</span>
  const sinceEl = tail ? <span className="whitespace-nowrap text-[10px] font-medium tabular-nums" style={{ color: tailUp ? C.up : C.down }}>{tail}</span> : since == null ? null : (
    <span className="whitespace-nowrap text-[10px] font-medium tabular-nums" style={{ color: since >= 0 ? C.up : C.down }}>{sell ? 'NAV now ' : ''}{since >= 0 ? '▲' : '▼'} {Math.abs(since).toFixed(1)}%{sell ? '' : ' since'}</span>
  )
  const up = `${Number(units || 0).toLocaleString('en-IN', { maximumFractionDigits: 1 })} @ ₹${Number(price || 0).toFixed(2)}${note ? ` · ${note}` : ''}`
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-2 px-3 py-1.5 text-left active:bg-white/5" style={first ? undefined : { borderTop: `1px solid ${C.line}` }}>
      <div className="w-6 shrink-0 text-center">
        <div className="text-[13px] font-semibold leading-none tabular-nums text-slate-100">{d ? String(d.getDate()).padStart(2, '0') : '—'}</div>
        <div className="mt-px text-[8.5px] uppercase" style={{ color: C.label }}>{d ? MON[d.getMonth()] : dateText}</div>
      </div>
      <div className="min-w-0 flex-1 border-l pl-2" style={{ borderColor: C.line }}>
        <div className="flex justify-between gap-2.5">
          {name ? <span className="truncate text-[12.5px] font-medium text-slate-100">{name}</span> : <span className="flex items-center gap-1.5">{tag}<span className="text-[10.5px] tabular-nums" style={{ color: C.label }}>{up}</span></span>}
          <b className="font-semibold whitespace-nowrap text-[12.5px] tabular-nums text-slate-100">{sell ? '−' : ''}{formatINR(amount || 0)}</b>
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-2">
          {name ? <span className="flex min-w-0 items-center gap-1.5">{tag}<span className="truncate text-[10.5px] tabular-nums" style={{ color: C.label }}>{up}</span></span> : <span />}
          {sinceEl}
        </div>
      </div>
    </button>
  )
}

/** Laptop: a list that is cards on a phone, as a table. cols: [{ label, right, w }]; rows: [{ key, cells: [node], onClick }] */
export function LaptopTable({ cols, rows, empty }) {
  return (
    <div className="mt-2 overflow-x-auto rounded-2xl border" style={{ background: C.card, borderColor: C.border }}>
      <table className="w-full text-[13px]">
        <thead>
          <tr style={{ background: '#141b31' }}>
            {cols.map((c, i) => <th key={i} className={`whitespace-nowrap px-3 py-2.5 text-[11.5px] font-medium ${c.right ? 'text-right' : 'text-left'}`} style={{ color: C.label, width: c.w }}>{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => [
            <tr key={r.key} onClick={r.onClick} className={`${r.onClick ? 'cursor-pointer hover:bg-white/[0.03]' : ''}`} style={{ borderTop: `1px solid ${C.line}` }}>
              {r.cells.map((cell, i) => <td key={i} className={`px-3 py-2.5 align-middle tabular-nums ${i ? 'whitespace-nowrap' : ''} ${cols[i]?.right ? 'text-right' : 'text-left'}`}>{cell}</td>)}
            </tr>,
            r.detail ? <tr key={r.key + ':d'} style={{ background: '#141b31' }}><td colSpan={cols.length} className="px-4 py-3">{r.detail}</td></tr> : null,
          ])}
          {!rows.length && <tr><td colSpan={cols.length} className="px-3 py-6 text-center text-slate-400">{empty || 'Nothing here yet'}</td></tr>}
        </tbody>
      </table>
    </div>
  )
}
/** A coloured return: "+12.3%" (green / red) or "—". */
export const RateTd = ({ v }) => <span style={{ color: v == null ? C.label : up(v) }}>{rateTxt(v)}</span>
export const MoneyPl = ({ v, pct }) => (
  <div className="tabular-nums" style={{ color: up(v) }}>
    <div>{formatINR(Math.abs(Math.round(v || 0)))}</div>
    {pct != null && <div className="mt-0.5 text-[11px] font-medium">{arrow(pct)} {pct1(pct)}</div>}
  </div>
)
/** Value with its return % under it, the way the phone cards show it. */
export const ValuePct = ({ value, pct }) => (
  <div className="tabular-nums"><div className="font-medium text-slate-100">{formatINR(value || 0)}</div>{pct != null && <div className="mt-0.5 text-[11px] font-medium" style={{ color: up(pct) }}>{arrow(pct)} {pct1(pct)}</div>}</div>
)
/** The fund's icon tile (growth, safe, mixed, gold, abroad), as on the phone cards. */
export const FundTile = ({ h, size = 30 }) => { const k = fundKind(h); return <Tile I={k.I} c={k.c} size={size} /> }
