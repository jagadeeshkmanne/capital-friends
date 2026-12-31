// Mutual Funds: the filters over a list of funds (types and sub-types, several together), and a fund against its index on
// its own page. What they show is worked out in useFundExtras.js (utils/fundKind.js, utils/fundVsIndex.js).
import { useMemo, useState } from 'react'
import { Blend, Check, ChevronDown, Coins, Globe, Landmark, Layers, Minus, TrendingUp, X } from 'lucide-react'
import { Sheet, useIsPhone } from '../../../components/native'
import { useFmt, pc, rate, tone, BENCH_TIP } from './ui'
import { InfoTip } from '../../../components/PageSummary'
import { profitOf } from './model'
import { aheadText, aheadTone, aheadMark, level, sameMoney, tapKind } from './useFundExtras'

const share = (a, b) => (b > 0 ? `${(a / b) * 100 < 1 && a > 0 ? '<1' : Math.round((a / b) * 100)}%` : '—')
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const monOf = (t) => { const d = new Date(t * 1000); return `${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}` }

const tally = (list, k) => {
  const m = new Map()
  for (const x of list) { const name = x.kind?.[k] || ''; if (!name) continue; const c = m.get(name) || { name, n: 0, value: 0 }; c.n++; c.value += x.value; m.set(name, c) }
  return [...m.values()].sort((a, b) => b.value - a.value)
}
/** each main type's icon and colour, on the left of the Category panel */
const LOOK = { Equity: [TrendingUp, '#9b8cf8'], Debt: [Landmark, '#7cb4ff'], Hybrid: [Blend, '#5fe0bd'], 'Gold & silver': [Coins, '#f5c04f'], Overseas: [Globe, '#f79ac0'] }
const onFirst = (list, on) => [...list.filter(on), ...list.filter((x) => !on(x))]
/** the types held, the biggest first, each with its sub-types; null when there is nothing to choose between */
const kindsOf = (items) => {
  const types = tally(items, 'type').map((t) => ({ ...t, subs: tally(items.filter((x) => x.kind?.type === t.name), 'sub') }))
  return types.length > 1 || types.some((t) => t.subs.length > 1) ? types : null
}

/** what is picked of a type, for its pill: the sub-types by name when they are short, else how many of them (always on a phone) */
const saidOf = (subs, all, phone) => { const l = [...subs]; return l.length === 1 ? l[0] : phone || l.join(', ').length > 26 ? `${l.length} of ${all}` : l.join(', ') }
/**
 * The filters of a list of funds, one row of pills as on Groww: Category, and a pill for each main type held. A tap turns a
 * type on or off, as many together as you like. Category opens a small panel with two sides: the main types on the left, the
 * sub-types of the one tapped on the right, ticked when they are shown (a whole type ticks them all). The list of funds
 * changes at once.
 * items carry kind; cur: pickedKind's; onPick(pick).
 */
export function KindFilter({ items, cur, onPick, noun = ['fund', 'funds'] }) {
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(null)   // the main type whose sub-types are on the right
  const phone = useIsPhone()
  const types = useMemo(() => kindsOf(items), [items])
  if (!types) return null   // one kind only, or their categories have not come yet
  const only = types.length === 1 ? types[0] : null, shown = items.filter(cur.keep).length
  const tap = (t, x) => onPick(tapKind(cur.pick, t.name, x, t.subs.map((s) => s.name)))
  const whole = (t) => !!cur.pick.get(t.name) && !cur.pick.get(t.name).size, some = (t) => !!cur.pick.get(t.name)?.size
  const has = (t, x) => whole(t) || !!cur.pick.get(t.name)?.has(x)
  const shut = () => setOpen(false), show = (t) => { setAt(t || null); setOpen(true) }
  const now = types.find((t) => t.name === at) || types.find((t) => whole(t) || some(t)) || types[0]   // it opens at what is picked
  const pill = (label, n, on, go) => <button key={label} type="button" className={`mf-kc${on ? ' on' : ''}`} aria-pressed={on} onClick={go}>{label}{on ? <X size={13} /> : <em>{n}</em>}</button>
  const line = (label, n, on, go, part) => <button key={label} type="button" role="checkbox" aria-checked={part ? 'mixed' : on} className={`mf-cl${on ? ' on' : ''}${part ? ' part' : ''}`} onClick={go}><i>{on ? <Check size={13} strokeWidth={3} /> : part ? <Minus size={13} strokeWidth={3} /> : null}</i><span>{label}</span><em>{n}</em></button>
  const list = (
    <div className="mf-cat">
      <div className="mf-cat2">
        <div className="mf-cll" role="tablist" aria-label="Main category">
          {types.map((t) => {
            const [I, c] = LOOK[t.name] || [Layers, '#94a3b8'], n = whole(t) ? t.subs.length || 1 : cur.pick.get(t.name)?.size || 0
            return <button key={t.name} type="button" role="tab" aria-selected={t === now} className={`mf-cm${t === now ? ' at' : ''}${n ? ' on' : ''}`} onClick={() => setAt(t.name)}>
              <i style={{ background: `${c}24`, color: c }}><I size={15} /></i><span>{t.name}</span>{n > 0 && <em aria-label={`${n} picked`}>{n}</em>}</button>
          })}
        </div>
        <div className="mf-clr" role="tabpanel" aria-label={now.name}>
          {line(`All ${now.name.toLowerCase()}`, now.n, whole(now), () => tap(now), some(now))}
          {now.subs.length > 1 && now.subs.map((x) => line(x.name, x.n, has(now, x.name), () => tap(now, x.name)))}
        </div>
      </div>
      <div className="mf-clf">
        <button type="button" className="mf-lnk" disabled={!cur.n} onClick={() => onPick(new Map())}>Clear all</button>
        <button type="button" className="mf-btn pri" onClick={shut}>Show {shown} {shown === 1 ? noun[0] : noun[1]}</button>
      </div>
    </div>
  )
  return (
    <div className="mf-filt" role="group" aria-label="Show only">
      {!only && (
        <div className="mf-catw">
          <button type="button" className={`mf-kc${open ? ' open' : ''}`} onClick={() => (open ? shut() : show())} aria-haspopup="dialog" aria-expanded={open}>Category<ChevronDown size={14} /></button>
          {open && !phone && <><div className="mf-scrim" onClick={shut} /><div className="mf-catm" role="dialog" aria-label="Category">{list}</div></>}
        </div>
      )}
      {!only && <i className="dv" />}
      <div className="mf-qp">
        {/* what is picked comes first, so it is in sight on a phone; a type with some of its sub-types says which: its name opens the list, × takes it off */}
        {only ? onFirst(only.subs, (x) => some(only) && has(only, x.name)).map((x) => pill(x.name, x.n, some(only) && has(only, x.name), () => tap(some(only) ? only : { ...only, subs: [] }, x.name)))
          : onFirst(types, (t) => whole(t) || some(t)).map((t) => some(t)
            ? <span key={t.name} className="mf-kc on two"><button type="button" onClick={() => show(t.name)}><b>{t.name}</b>{saidOf(cur.pick.get(t.name), t.subs.length, phone)}</button><button type="button" aria-label={`Take ${t.name} off`} onClick={() => { const next = new Map(cur.pick); next.delete(t.name); onPick(next) }}><X size={13} /></button></span>
            : pill(t.name, t.n, whole(t), () => tap(t)))}
      </div>
      {cur.n > 0 && <button type="button" className="mf-lnk clr" onClick={() => onPick(new Map())}>Clear all</button>}
      {phone && <Sheet open={open} onClose={shut} title="Category"><div className="mf-page mf-sheet" style={{ paddingBottom: 0 }}>{list}</div></Sheet>}
    </div>
  )
}

/** Once something is picked: those funds taken together: value, share of all, profit, XIRR, and what the same money would
 *  have made in their benchmarks. group(items) → { xirr, index }. */
export function KindTotal({ items, cur, group }) {
  const { inr } = useFmt()
  if (!cur.n) return null
  const picked = items.filter(cur.keep), g = group(picked)
  const value = picked.reduce((s, x) => s + x.value, 0), total = items.reduce((s, x) => s + x.value, 0)
  const tot = picked.reduce((s, x) => s + profitOf(x).tot, 0), put = picked.reduce((s, x) => s + x.moneyIn, 0)
  const xi = rate(g?.xirr), ix = rate(g?.index)
  return (
    <div className="mf-card mf-ks n">
      <div><small>Value</small><b>{inr(value)}</b></div>
      <div><small>Share</small><b>{share(value, total)}</b></div>
      <div><small>Profit</small><b className={tone(tot)}>{inr(tot, 1)}</b><small className={tone(tot)}>{put > 0 ? `${tot >= 0 ? '▲' : '▼'}${Math.abs((tot / put) * 100).toFixed(1)}%` : '—'}</small></div>
      <div><small>XIRR</small><b className={xi == null ? 'dim' : tone(xi)}>{xi == null ? '—' : pc(xi)}</b></div>
      <div><small>Benchmark <InfoTip text={BENCH_TIP} /></small><b className={ix == null ? 'dim' : ''}>{ix == null ? '—' : pc(ix)}</b></div>
    </div>
  )
}

/** a fund's own page: the fund and its index as two bars, % a year */
export function VsBars({ vs, own, name = 'This fund' }) {
  const a = rate(own), b = rate(vs.xirr), top = Math.max(Math.abs(a), Math.abs(b), 0.1)
  const bar = (name, v, mine) => <div className="r"><span>{name}</span><i className={mine ? (v < 0 ? 'neg' : 'me') : v < 0 ? 'neg ix' : 'ix'} style={{ width: `${Math.max(2, (Math.abs(v) / top) * 100)}%` }} /><b>{pc(v)}</b></div>
  return (
    <div className="mf-vsb n">
      <div className="h"><b>Against its benchmark</b><em className={aheadTone(vs)}>{level(vs) ? 'Level with it' : `${aheadMark(vs)}${aheadText(vs)}, a year`}</em></div>
      {bar(name, a, true)}
      {bar(vs.name, b, false)}
      <p>{sameMoney(vs, monOf(vs.from))}</p>
    </div>
  )
}
