// Mutual Funds and Stocks: what is picked in the filter, taken together, and a fund or a stock against its index on its own page.
// The filter itself: ../filter/ListFilter.jsx. What they show is worked out in useFundExtras.js (utils/fundKind.js, utils/fundVsIndex.js).
import { useFmt, pc, rate, tone, BENCH_TIP } from './ui'
import { InfoTip } from '../../../components/PageSummary'
import { profitOf } from './model'
import { aheadText, aheadTone, aheadMark, level, sameMoney } from './useFundExtras'

const share = (a, b) => (b > 0 ? `${(a / b) * 100 < 1 && a > 0 ? '<1' : Math.round((a / b) * 100)}%` : '—')
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const monOf = (t) => { const d = new Date(t * 1000); return `${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}` }

/** Once something is picked: those funds (or stocks) taken together: value, share of all, profit, XIRR, and what the same money would
 *  have made in their benchmarks. cur: the filter; group(items) → { xirr, index }; tip: what the benchmark is. */
export function KindTotal({ items, cur, group, tip = BENCH_TIP }) {
  const { inr } = useFmt()
  if (!cur.n) return null
  const picked = items.filter(cur.keep), g = group(picked)
  if (!picked.length) return null
  const value = picked.reduce((s, x) => s + x.value, 0), total = items.reduce((s, x) => s + x.value, 0)
  const tot = picked.reduce((s, x) => s + profitOf(x).tot, 0), put = picked.reduce((s, x) => s + x.moneyIn, 0)
  const xi = rate(g?.xirr), ix = rate(g?.index)
  return (
    <div className="mf-card mf-ks n">
      <div><small>Value</small><b>{inr(value)}</b></div>
      <div><small>Share</small><b>{share(value, total)}</b></div>
      <div><small>Profit</small><b className={tone(tot)}>{inr(tot, 1)}</b><small className={tone(tot)}>{put > 0 ? `${tot >= 0 ? '▲' : '▼'}${Math.abs((tot / put) * 100).toFixed(1)}%` : '—'}</small></div>
      <div><small>XIRR</small><b className={xi == null ? 'dim' : tone(xi)}>{xi == null ? '—' : pc(xi)}</b></div>
      <div><small>Benchmark <InfoTip text={tip} /></small><b className={ix == null ? 'dim' : ''}>{ix == null ? '—' : pc(ix)}</b></div>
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
