// Mutual Funds: the Filter beside Sort (types and sub-types, several together), and a fund against its index on its own
// page. What they show is worked out in useFundExtras.js (utils/fundKind.js, utils/fundVsIndex.js).
import { useMemo, useState } from 'react'
import { Check, ListFilter, X } from 'lucide-react'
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
/** the types held, the biggest first, each with its sub-types; null when there is nothing to choose between */
const kindsOf = (items) => {
  const types = tally(items, 'type').map((t) => ({ ...t, subs: tally(items.filter((x) => x.kind?.type === t.name), 'sub') }))
  return types.length > 1 || types.some((t) => t.subs.length > 1) ? types : null
}

/**
 * The Filter button beside Sort: how many kinds are picked, and the panel to pick them in (under the button on a laptop,
 * sliding up on a phone). Every type held is a line: tap the type for all of it, or its sub-types for only those. As many
 * as you like together; the list changes as you tap. items carry kind; cur: pickedKind's; onPick(pick).
 */
export function KindButton({ items, cur, onPick, noun = ['fund', 'funds'] }) {
  const [open, setOpen] = useState(false)
  const phone = useIsPhone()
  const types = useMemo(() => kindsOf(items), [items])
  if (!types) return null   // one kind only, or their categories have not come yet
  const only = types.length === 1, shown = items.filter(cur.keep).length
  const pill = (label, n, on, go, cls = '') => <button key={label} type="button" className={`mf-kc${cls}${on ? ' on' : ''}`} aria-pressed={on} onClick={go}>{on && <Check size={14} />}{label}<em>{n}</em></button>
  const tap = (type, sub) => onPick(tapKind(cur.pick, type, sub))
  const body = (
    <div className="mf-fk">
      {types.map((t) => {
        const subs = cur.pick.get(t.name)
        return (
          <div key={t.name} className="mf-fkr" role="group" aria-label={t.name}>
            {!only && pill(t.name, t.n, !!subs && !subs.size, () => tap(t.name), ` ty${subs?.size ? ' part' : ''}`)}
            {t.subs.length > 1 && <div className="mf-fks">{t.subs.map((x) => pill(x.name, x.n, !!subs?.has(x.name), () => tap(t.name, x.name)))}</div>}
          </div>
        )
      })}
      <div className="mf-fkf">
        <button type="button" className="mf-btn" disabled={!cur.n} onClick={() => onPick(new Map())}>Clear</button>
        <button type="button" className="mf-btn pri" onClick={() => setOpen(false)}>Show {shown} {shown === 1 ? noun[0] : noun[1]}</button>
      </div>
    </div>
  )
  return (
    <>
      <button type="button" className={`mf-btn mf-sortb mf-filb${cur.n ? ' on' : ''}`} onClick={() => setOpen(!open)} aria-haspopup="dialog" aria-expanded={open} aria-label={cur.n ? `Filter, ${cur.n} picked` : 'Filter'}>
        <ListFilter size={16} /><span>Filter</span>{cur.n > 0 && <em>{cur.n}</em>}
      </button>
      {open && !phone && (
        <>
          <div className="mf-scrim" onClick={() => setOpen(false)} />
          <div className="mf-sortm mf-film" role="dialog" aria-label="Filter"><h6>Show only · pick one or more</h6>{body}</div>
        </>
      )}
      {phone && (
        <Sheet open={open} onClose={() => setOpen(false)} title="Show only · pick one or more">
          <div className="mf-page mf-sheet" style={{ paddingBottom: 0 }}>{body}</div>
        </Sheet>
      )}
    </>
  )
}

/** Under the search box, once something is picked: each pick with an ×, and those funds taken together: value, share of all,
 *  profit, XIRR, and what the same money would have made in their benchmarks. group(items) → { xirr, index }. */
export function KindPicked({ items, cur, onPick, group }) {
  const { inr } = useFmt()
  if (!cur.n) return null
  const picked = items.filter(cur.keep), g = group(picked)
  const value = picked.reduce((s, x) => s + x.value, 0), total = items.reduce((s, x) => s + x.value, 0)
  const tot = picked.reduce((s, x) => s + profitOf(x).tot, 0), put = picked.reduce((s, x) => s + x.moneyIn, 0)
  const xi = rate(g?.xirr), ix = rate(g?.index)
  const chips = [...cur.pick].flatMap(([t, subs]) => (subs.size ? [...subs].map((x) => [x, t, x]) : [[t, t, null]]))
  return (
    <div className="mf-kf">
      <div className="mf-fkp">
        {chips.map(([label, t, x]) => <button key={`${t}/${x || ''}`} type="button" className="mf-kc on" onClick={() => onPick(tapKind(cur.pick, t, x))} aria-label={`Stop showing only ${label}`}>{label}<X size={14} /></button>)}
        {chips.length > 1 && <button type="button" className="mf-lnk" onClick={() => onPick(new Map())}>Clear all</button>}
      </div>
      <div className="mf-card mf-ks n">
        <div><small>Value</small><b>{inr(value)}</b></div>
        <div><small>Share</small><b>{share(value, total)}</b></div>
        <div><small>Profit</small><b className={tone(tot)}>{inr(tot, 1)}</b><small className={tone(tot)}>{put > 0 ? `${tot >= 0 ? '▲' : '▼'}${Math.abs((tot / put) * 100).toFixed(1)}%` : '—'}</small></div>
        <div><small>XIRR</small><b className={xi == null ? 'dim' : tone(xi)}>{xi == null ? '—' : pc(xi)}</b></div>
        <div><small>Benchmark <InfoTip text={BENCH_TIP} /></small><b className={ix == null ? 'dim' : ''}>{ix == null ? '—' : pc(ix)}</b></div>
      </div>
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
