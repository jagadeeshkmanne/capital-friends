// Every payment of a kind (NPS, PPF …) in one list, the newest first, under its year: as Mutual Funds lists its transactions
import { useState } from 'react'
import './epf.css'
import { useFmt } from '../mf/ui'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const day = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MON[m - 1]} ${y}` }
const first = (s) => String(s || '').trim().split(/\s+/)[0]

export default function PaidRows({ rows, everyone, mv, edit }) {
  const { inr } = useFmt(), [n, setN] = useState(24)
  const list = rows.flatMap((r) => r.paid.map((x, k) => ({ ...x, key: `${r.id}:${k}`, r }))).sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0)), shown = list.slice(0, n)
  const yearSum = (y) => list.filter((x) => x.d.startsWith(y)).reduce((s, x) => s + x.a, 0)
  return (
    <div className="mf-card ep-m p2 n">
      {shown.map((x, k) => [
        (k === 0 || shown[k - 1].d.slice(0, 4) !== x.d.slice(0, 4)) && <h6 key={`y${x.key}`}>{x.d.slice(0, 4)}<em>{inr(yearSum(x.d.slice(0, 4)))}</em></h6>,
        <div key={x.key} role="button" tabIndex={0} onClick={() => edit(x.r.i)} onKeyDown={(e) => { if (e.key === 'Enter') edit(x.r.i) }}><span><b>{day(x.d)}</b><small>{[x.a < 0 ? 'Taken out' : 'Put in', x.t && `Tier ${x.t}`, everyone && x.r.whoName && mv(first(x.r.whoName), 'name'), rows.length > 1 && mv(x.r.name, 'name')].filter(Boolean).join(' · ')}</small></span><strong className={x.a < 0 ? 'down' : ''}>{x.a < 0 ? '−' : '+'}{inr(Math.abs(x.a))}</strong></div>,
      ])}
      {list.length > n && <button type="button" onClick={() => setN(n + 48)}>Older payments ({list.length - n})</button>}
    </div>
  )
}
