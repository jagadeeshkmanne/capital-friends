// Mutual Funds: the type filter over a list of funds, and a fund against its index on its own page. What they show is
// worked out in useFundExtras.js (utils/fundKind.js, utils/fundVsIndex.js).
import { useFmt, pc, rate, tone, BENCH_TIP } from './ui'
import { InfoTip } from '../../../components/PageSummary'
import { profitOf } from './model'
import { aheadText, aheadTone, aheadMark, level, sameMoney } from './useFundExtras'

const share = (a, b) => (b > 0 ? `${(a / b) * 100 < 1 && a > 0 ? '<1' : Math.round((a / b) * 100)}%` : '—')
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const monOf = (t) => { const d = new Date(t * 1000); return `${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}` }

/**
 * Chips over the Funds list: each type held with its count, then (once a type is picked, or when there is only one) its
 * sub-types, the biggest first. Under them, the picked funds taken together: value, share of all, profit, XIRR, and what
 * the same money would have made in their indexes. items carry kind; cur: pickedKind's; group(items) → { xirr, index }.
 */
export function KindFilter({ items, cur, onPick, group }) {
  const { inr } = useFmt()
  const picked = items.filter(cur.keep)
  const g = cur.type || cur.sub ? group(picked) : null
  const tally = (list, k) => {
    const m = new Map()
    for (const x of list) { const name = x.kind?.[k] || ''; if (!name) continue; const c = m.get(name) || { name, n: 0, value: 0 }; c.n++; c.value += x.value; m.set(name, c) }
    return [...m.values()].sort((a, b) => b.value - a.value)
  }
  if (!items.some((x) => x.kind?.known)) return null   // their categories have not come yet
  const types = tally(items, 'type')
  const only = types.length === 1 ? types[0].name : null
  const inType = cur.type || only ? items.filter((x) => x.kind?.type === (cur.type || only)) : []
  const subs = tally(inType, 'sub')
  if (types.length < 2 && subs.length < 2) return null
  const chip = (label, n, on, go) => <button key={label} type="button" className={`mf-kc${on ? ' on' : ''}`} aria-pressed={on} onClick={go}>{label}<em>{n}</em></button>
  const value = picked.reduce((s, x) => s + x.value, 0), total = items.reduce((s, x) => s + x.value, 0)
  const tot = picked.reduce((s, x) => s + profitOf(x).tot, 0), put = picked.reduce((s, x) => s + x.moneyIn, 0)
  const xi = rate(g?.xirr), ix = rate(g?.index)
  return (
    <div className="mf-kf">
      {types.length > 1 && <div className="mf-kcs" role="group" aria-label="Type of fund">
        {chip('All', items.length, !cur.type, () => onPick(null, null))}
        {types.map((t) => chip(t.name, t.n, cur.type === t.name, () => onPick(cur.type === t.name ? null : t.name, null)))}
      </div>}
      {subs.length > 1 && <div className="mf-kcs sub" role="group" aria-label="Sub-type">
        {chip(only ? 'All' : `All ${(cur.type || '').toLowerCase()}`, inType.length, !cur.sub, () => onPick(cur.type, null))}
        {subs.map((t) => chip(t.name, t.n, cur.sub === t.name, () => onPick(cur.type, cur.sub === t.name ? null : t.name)))}
      </div>}
      {g && <div className="mf-card mf-ks n">
        <div><small>Value</small><b>{inr(value)}</b></div>
        <div><small>Share</small><b>{share(value, total)}</b></div>
        <div><small>Profit</small><b className={tone(tot)}>{inr(tot, 1)}</b><small className={tone(tot)}>{put > 0 ? `${tot >= 0 ? '▲' : '▼'}${Math.abs((tot / put) * 100).toFixed(1)}%` : '—'}</small></div>
        <div><small>XIRR</small><b className={xi == null ? 'dim' : tone(xi)}>{xi == null ? '—' : pc(xi)}</b></div>
        <div><small>Benchmark <InfoTip text={BENCH_TIP} /></small><b className={ix == null ? 'dim' : ''}>{ix == null ? '—' : pc(ix)}</b></div>
      </div>}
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
