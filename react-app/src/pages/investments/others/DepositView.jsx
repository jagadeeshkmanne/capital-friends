// One deposit: where it stands between its two dates, what comes next, and its interest of every financial year; a recurring
// deposit also has its instalments. All worked out from its terms (utils/deposits.js).
import { useState } from 'react'
import { CalendarClock, RefreshCw, Banknote, SlidersHorizontal } from 'lucide-react'
import './epf.css'
import { useFmt } from '../mf/ui'
import { everyWord, plusMonths, ymd } from '../../../utils/deposits'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const day = (d) => { const [y, m, k] = d.split('-').map(Number); return `${k} ${MON[m - 1]} ${y}` }
const fy = (y) => `${y}-${String((y + 1) % 100).padStart(2, '0')}`
const left = (n) => (n <= 0 ? '' : n < 61 ? `${n} ${n === 1 ? 'day' : 'days'} left` : n < 730 ? `${Math.round(n / 30.44)} months left` : `${(n / 365.25).toFixed(1).replace(/\.0$/, '')} years left`)
const NEEDS = { amount: 'the amount', rate: 'the rate', start: 'the start date', end: 'the maturity date', interest: 'where its interest goes' }

export function DepositDetail({ r, edit, onPaidOut }) {
  const { inr } = useFmt(), d = r.dep, t = d.t
  if (!d.ok) return <section className="mf-card np one"><button type="button" className="np-add" onClick={() => edit(r.i)}><SlidersHorizontal size={16} /><span><b>Add {d.missing.map((k) => NEEDS[k]).join(', ').replace(/, ([^,]*)$/, ' and $1')}</b><small>Then its value, its yearly return and its interest are worked out, and move by themselves every day.</small></span></button></section>
  const top = Math.max(...d.years.map((y) => y.value), 1), at = Math.min(94, Math.max(6, d.part * 100))
  // renewed by the bank: the same entry goes on from its maturity amount
  const renew = () => { const dyn = typeof r.i.dynamicFields === 'string' ? JSON.parse(r.i.dynamicFields || '{}') : r.i.dynamicFields || {}; edit({ ...r.i, status: 'Active', investedAmount: Math.round(d.atEnd), currentValue: Math.round(d.atEnd), dynamicFields: { ...dyn, startDate: t.end, maturityDate: '', maturityAmount: undefined, interestEach: undefined, valueByHand: undefined } }) }
  return (
    <section className="mf-card np one">
      <div className="dp">
        <div className="dp-e n"><span><small>{day(t.start)}</small><b>{inr(t.rd ? t.amount : d.all)}{t.rd && <em> a month</em>}</b></span><span><small>{day(t.end)}</small><b>{inr(d.atEnd)}</b></span></div>
        <div className="dp-b" role="img" aria-label={`${Math.round(d.part * 100)}% of its time has passed`}><i style={{ width: `${d.part * 100}%` }} />{!d.matured && d.started && <em style={{ left: `${at}%` }}>Today</em>}</div>
        <p className="n">{t.rate}% a year, {everyWord(t)}{d.daysLeft > 0 ? ` · ${left(d.daysLeft)}` : ''}{t.paidOut && d.received > 0 ? ` · ${inr(d.received)} paid to your bank so far` : ''}{t.byHand ? ' · its value is typed by you' : ''}</p>
        {d.next && <p className="dp-n n"><CalendarClock size={15} />{t.rd ? 'Next instalment' : 'Next interest'} {inr(d.next.amount)} on {day(d.next.on)}</p>}
        {d.matured && r.i.status === 'Active' && <div className="dp-m"><span><b>Matured on {day(t.end)}.</b> Did the bank renew it, or pay it out?</span><button type="button" onClick={renew}><RefreshCw size={14} />Renewed</button><button type="button" onClick={() => onPaidOut(r.i)}><Banknote size={14} />Paid out</button></div>}
      </div>
      <div className="ep-in"><div className={`ep-y dy n${t.rd ? '' : ' f'}`} role="table" aria-label="Interest by financial year">
        <div className="h" role="row"><span>Year</span>{t.rd && <span>Put in</span>}<span>Interest</span><span>Value on 31 March</span></div>
        {d.years.map((y) => <div key={y.fy} role="row" className={y.done || y.now ? '' : 'later'}><b>{fy(y.fy)}{y.now && <small>this year</small>}</b>{t.rd && <span>{y.put ? inr(y.put) : <i>—</i>}</span>}<span className="up">{inr(y.interest)}</span><strong>{inr(y.value)}<em style={{ width: `${Math.max(2, (y.value / top) * 100)}%` }} /></strong></div>)}
      </div></div>
      <p className="np-f">Years run from April to March. The bank reports each year’s interest for tax, even when it stays in the deposit.</p>
    </section>
  )
}

/** a recurring deposit's months: each is taken as paid on its day */
export function Instalments({ r }) {
  const { inr } = useFmt(), d = r.dep, [all, setAll] = useState(false), today = ymd(new Date())
  const list = Array.from({ length: d.n }, (_, k) => ({ k, on: plusMonths(d.t.start, k) })), shown = all ? list : list.filter((x) => x.on <= today).slice(-24).reverse()
  return (
    <div className="mf-card ep-m p2 n">
      {shown.map((x) => <div key={x.k} className={x.on > today ? 'later' : ''}><span><b>{day(x.on)}</b><small>Instalment {x.k + 1} of {d.n}{x.on > today ? ' · to come' : ''}</small></span><strong>{x.on > today ? '' : '+'}{inr(d.t.amount)}</strong></div>)}
      {!all && list.length > shown.length && <button type="button" onClick={() => setAll(true)}>All {d.n} instalments</button>}
      {!shown.length && !all && <p className="ep-none">The first instalment is on {day(d.t.start)}.</p>}
    </div>
  )
}
