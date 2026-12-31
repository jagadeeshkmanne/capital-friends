// Mutual Funds: the filters over a list of funds (types and sub-types, several together), and a fund against its index on
// its own page. What they show is worked out in useFundExtras.js (utils/fundKind.js, utils/fundVsIndex.js).
import { useMemo, useState } from 'react'
import { ArrowLeft, Check, ChevronDown, ChevronRight, X } from 'lucide-react'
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
const onFirst = (list, on) => [...list.filter(on), ...list.filter((x) => !on(x))]
/** the types held, the biggest first, each with its sub-types; null when there is nothing to choose between */
const kindsOf = (items) => {
  const types = tally(items, 'type').map((t) => ({ ...t, subs: tally(items.filter((x) => x.kind?.type === t.name), 'sub') }))
  return types.length > 1 || types.some((t) => t.subs.length > 1) ? types : null
}

/**
 * The filters of a list of funds, one row of pills as on Groww: Category (a small list: a type, then its sub-types) and a
 * pill for each type held. A tap turns a pill on or off, as many together as you like; the sub-types picked in the list
 * get a pill of their own. The list of funds changes at once. items carry kind; cur: pickedKind's; onPick(pick).
 */
export function KindFilter({ items, cur, onPick, noun = ['fund', 'funds'] }) {
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(null)   // the type whose sub-types are open in the list
  const phone = useIsPhone()
  const types = useMemo(() => kindsOf(items), [items])
  if (!types) return null   // one kind only, or their categories have not come yet
  const only = types.length === 1 ? types[0] : null, shown = items.filter(cur.keep).length
  const tap = (type, sub) => onPick(tapKind(cur.pick, type, sub))
  const whole = (t) => !!cur.pick.get(t) && !cur.pick.get(t).size, has = (t, x) => !!cur.pick.get(t)?.has(x)
  const pill = (label, n, on, go) => <button key={label} type="button" className={`mf-kc${on ? ' on' : ''}`} aria-pressed={on} onClick={go}>{label}{on ? <X size={13} /> : <em>{n}</em>}</button>
  const show = () => { setAt(null); setOpen(!open) }, shut = () => setOpen(false)
  const type = types.find((t) => t.name === at)
  const line = (label, n, on, go) => <button key={label} type="button" className={`mf-cl${on ? ' on' : ''}`} aria-pressed={on} onClick={go}><span>{label}</span><em>{n}</em><i>{on && <Check size={16} />}</i></button>
  const list = (
    <div className="mf-cat">
      {type ? (<>
        <button type="button" className="mf-clb" onClick={() => setAt(null)}><ArrowLeft size={17} />{type.name}</button>
        <div className="mf-cls">
          {line(`All ${type.name.toLowerCase()}`, type.n, whole(type.name), () => tap(type.name))}
          {type.subs.map((x) => line(x.name, x.n, has(type.name, x.name), () => tap(type.name, x.name)))}
        </div>
      </>) : (
        <div className="mf-cls">
          {types.map((t) => {
            const subs = cur.pick.get(t.name), said = whole(t.name) ? 'All' : [...(subs || [])].join(', ')
            return t.subs.length > 1
              ? <button key={t.name} type="button" className={`mf-cl${said ? ' on' : ''}`} onClick={() => setAt(t.name)}><span>{t.name}{said && <small>{said}</small>}</span><em>{t.n}</em><i><ChevronRight size={16} /></i></button>
              : line(t.name, t.n, whole(t.name), () => tap(t.name))
          })}
        </div>
      )}
      <div className="mf-clf">
        <button type="button" className="mf-lnk" disabled={!cur.n} onClick={() => onPick(new Map())}>Clear all</button>
        <button type="button" className="mf-btn pri" onClick={shut}>Show {shown} {shown === 1 ? noun[0] : noun[1]}</button>
      </div>
    </div>
  )
  const subs = [...cur.pick].flatMap(([t, v]) => [...v].map((x) => [t, x]))
  return (
    <div className="mf-filt" role="group" aria-label="Show only">
      {!only && (
        <div className="mf-catw">
          <button type="button" className={`mf-kc${subs.length ? ' on' : ''}${open ? ' open' : ''}`} onClick={show} aria-haspopup="dialog" aria-expanded={open}>Category{subs.length > 0 && <b>{subs.length}</b>}<ChevronDown size={14} /></button>
          {open && !phone && <><div className="mf-scrim" onClick={shut} /><div className="mf-catm" role="dialog" aria-label="Category">{list}</div></>}
        </div>
      )}
      {!only && <i className="dv" />}
      <div className="mf-qp">
        {/* what is picked comes first, so it is in sight on a phone; a type with some of its sub-types picked is said by them */}
        {!only && subs.map(([t, x]) => <button key={`${t}/${x}`} type="button" className="mf-kc on" aria-pressed="true" onClick={() => tap(t, x)}>{x}<X size={13} /></button>)}
        {only ? onFirst(only.subs, (x) => has(only.name, x.name)).map((x) => pill(x.name, x.n, has(only.name, x.name), () => tap(only.name, x.name)))
          : onFirst(types.filter((t) => !cur.pick.get(t.name)?.size), (t) => whole(t.name)).map((t) => pill(t.name, t.n, whole(t.name), () => tap(t.name)))}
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
