// EPF year by year: what you and the employer put in, the interest, what was moved in or taken out, and the balance at the end
import { useState } from 'react'
import './epf.css'

const fy = (y) => `${y}-${String((y + 1) % 100).padStart(2, '0')}`
const short = (v) => { const a = Math.abs(v), s = v < 0 ? '−' : ''; return a >= 1e7 ? `${s}₹${(a / 1e7).toFixed(2)} Cr` : a >= 1e5 ? `${s}₹${(a / 1e5).toFixed(2)} L` : a >= 1000 ? `${s}₹${(a / 1000).toFixed(a >= 1e4 ? 0 : 1)}K` : `${s}₹${Math.round(a)}` }

export default function EpfYears({ a, mv, few = 0 }) {
  const [all, setAll] = useState(false)
  const years = [...a.years].reverse().filter((y) => !y.eps), eps = a.years.filter((y) => y.eps), list = few && !all ? years.slice(0, few) : years, top = Math.max(...a.years.map((y) => y.close), 1)
  const other = a.years.some((y) => y.moved || y.out), m = (v) => (v ? mv(short(v), 'amount') : <i>—</i>)
  return (
    <div className={`ep-y n${other ? ' o' : ''}`} role="table" aria-label="Year by year">
      <div className="h" role="row"><span>Year</span><span>You</span><span>Employer</span><span>Interest</span>{other && <span>Moved / taken</span>}<span>Balance</span></div>
      {list.map((y) => (
        <div key={y.fy} role="row"><b>{fy(y.fy)}</b><span>{m(y.you)}</span><span>{m(y.employer)}</span><span className={y.interest ? 'up' : ''}>{m(y.interest)}</span>{other && <span className={y.out ? 'down' : ''}>{y.moved ? <>+{m(y.moved)}</> : y.out ? <>−{m(y.out)}</> : <i>—</i>}</span>}<strong>{mv(short(y.close), 'amount')}<em style={{ width: `${Math.max(2, (y.close / top) * 100)}%` }} /></strong></div>
      ))}
      {eps.length > 0 && <p><b>{fy(eps[0].fy)}{eps.length > 1 ? ` to ${fy(eps[eps.length - 1].fy)}` : ''}</b>EPFO has only the pension part of {eps.length > 1 ? 'these years' : 'this year'}. The PF was most likely with the company’s own trust.</p>}
      {few > 0 && years.length > few && <button type="button" onClick={() => setAll(!all)}>{all ? 'Fewer years' : `All ${years.length} years`}</button>}
    </div>
  )
}
