// EPF: one account (your share, the employer's, the interest, and its years from the passbook), and every month's money in one
// list, as Mutual Funds lists its transactions.
import { useState } from 'react'
import { FileUp, Briefcase } from 'lucide-react'
import { useFmt } from '../mf/ui'
import EpfYears from './EpfYears'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const month = (m) => { const [y, k] = String(m).split('-').map(Number); return y && k ? `${MON[k - 1]} ${y}` : '' }
const day = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return y && m && d ? `${d} ${MON[m - 1]} ${y}` : '' }
const first = (s) => String(s || '').trim().split(/\s+/)[0]
const PARTS = [['you', 'Your share', '#34d399'], ['employerShare', 'Employer’s share', '#60a5fa']]

/** one account: how the balance is split, and its years from the passbook */
export function EpfDetail({ r, mv, edit, onImport }) {
  const { inr } = useFmt(), a = r.epf
  if (!a) return <section className="mf-card np one"><button type="button" className="np-add" onClick={onImport}><FileUp size={16} /><span><b>Import the passbook to see every year</b><small>Your share, the employer’s share and the interest, year by year.</small></span></button></section>
  return (
    <section className="mf-card np one">
      <div className="np-split">
        <div className="oi-split" role="img" aria-label={PARTS.map(([k, n]) => `${n} ${Math.round((a[k] / a.value) * 100)}%`).join(', ')}>{PARTS.map(([k, n, c]) => <i key={k} title={n} style={{ flexGrow: Math.max(a[k] / a.value, 0.006), background: c }} />)}</div>
        <div className="oi-leg n">{PARTS.map(([k, n, c]) => <span key={k}><i style={{ background: c }} />{n} <b>{inr(a[k])}</b></span>)}{a.pension > 0 && <span title="The employer’s 8.33% for the monthly pension after 58. It is not in the balance."><i style={{ background: '#94a3b8' }} />Pension (EPS), not counted <b>{inr(a.pension)}</b></span>}</div>
      </div>
      <div className="ep-in"><EpfYears a={a} mv={mv} /></div>
      <p className="np-f">{a.foreign > 0 && <>{inr(a.foreign)} was moved in from an older PF{a.gain == null && r.noCost ? <>. <button type="button" className="ep-ask" onClick={() => edit(r.i)}>Add what was put in</button> to see its interest</> : ', with its interest'} · </>}From the EPF passbook of {day(a.asOf)}</p>
    </section>
  )
}

/** every month's money, the newest first, under its year */
export function EpfMonths({ rows, everyone, mv }) {
  const { inr } = useFmt(), [n, setN] = useState(24)
  const list = rows.flatMap((r) => (r.epf?.rows || []).map((x, k) => ({ ...x, key: `${r.id}:${k}`, who: r.whoName }))).filter((x) => x.you || x.employer).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)), shown = list.slice(0, n)
  const what = (x) => (x.out ? 'Taken out' : x.what === 'TRANSFER' ? 'Moved in from an older PF' : x.what === 'INTEREST' ? 'Interest' : 'You and your employer')
  return (
    <div className="mf-card ep-m n">
      {shown.map((x, k) => [
        (k === 0 || shown[k - 1].date.slice(0, 4) !== x.date.slice(0, 4)) && <h6 key={`y${x.key}`}>{x.date.slice(0, 4)}</h6>,
        <div key={x.key}><span><b>{x.out || x.what ? what(x) : `For ${month(x.month)}`}</b><small>{[day(x.date), everyone && rows.length > 1 && mv(first(x.who), 'name')].filter(Boolean).join(' · ')}</small></span><span className="p"><small>You</small>{inr(x.you)}</span><span className="p"><small>Employer</small>{inr(x.employer)}</span><strong className={x.out ? 'down' : ''}>{x.out ? '−' : '+'}{inr(x.you + x.employer)}</strong></div>,
      ])}
      {list.length > n && <button type="button" onClick={() => setN(n + 48)}>Older months ({list.length - n})</button>}
      {!list.length && <p className="ep-none"><Briefcase size={18} />No months yet: import the EPF passbook.</p>}
    </div>
  )
}
