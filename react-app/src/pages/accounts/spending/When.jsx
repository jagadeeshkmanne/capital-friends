// A range of dates: two days picked in a small calendar, or one of the usual ranges with one tap (utils/spending.js quickRanges). Used by the filter
// of Actual spending and the Spending part of Reports. Nothing picked (from and to empty) is all dates.
import { useState } from 'react'
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { addMonth, monthEnd, monthName, monthOf, monthStart, thisMonth } from '../../../utils/spending'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], say = (d) => (d ? `${Number(d.slice(8))} ${MON[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}` : '')
export default function When({ from, to, quick, last, onPick, now = new Date() }) {
  const end = [monthEnd(thisMonth(now)), last && monthEnd(monthOf(last))].filter(Boolean).sort().pop(), [pick, setPick] = useState(''), [m, setM] = useState(monthOf(to || last || end)), show = (w) => { setPick(pick === w ? '' : w); setM(monthOf((w === 'from' ? from : to) || to || last || end)) }   // pick: '' | 'from' | 'to'
  const first = monthStart(m), blank = new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1).getDay(), days = Array.from({ length: Number(monthEnd(m).slice(8)) }, (_, i) => `${m}-${String(i + 1).padStart(2, '0')}`)
  // the first day, then the last one; an earlier day tapped second becomes the first
  const tap = (d) => { if (pick === 'from') { onPick({ from: d, to: to && to >= d ? to : d }); setPick('to') } else { onPick(from && d < from ? { from: d, to: from } : { from: from || d, to: d }); setPick('') } }
  return (
    <div className="wn">
      <div className="wn-d">{[['from', 'From', from], ['to', 'To', to]].map(([k, l, v], i) => [i > 0 && <ArrowRight key="a" size={15} aria-hidden />, <button key={k} type="button" aria-expanded={pick === k} aria-label={`${l} ${say(v) || 'any day'}`} onClick={() => show(k)}><small>{l}</small><span className="n">{say(v) || 'Any day'}</span><CalendarDays size={15} /></button>])}</div>
      {pick && <div className="wn-c">
        <header><button type="button" onClick={() => setM(addMonth(m, -1))} aria-label="The month before"><ChevronLeft size={17} /></button><b>{monthName(m)}</b><button type="button" onClick={() => setM(addMonth(m, 1))} disabled={monthOf(end) <= m} aria-label="The next month"><ChevronRight size={17} /></button></header>
        <div className="wn-g n">{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <i key={i}>{d}</i>)}{days.map((d) => <button key={d} type="button" disabled={d > end} style={d === first ? { gridColumnStart: blank + 1 } : undefined} className={`${from && to && d >= from && d <= to ? 'in' : ''}${d === from ? ' a' : ''}${d === to ? ' z' : ''}`} aria-pressed={d === from || d === to} aria-label={say(d)} onClick={() => tap(d)}>{Number(d.slice(8))}</button>)}</div>
        <p>{pick === 'from' ? 'Tap the first day' : 'Now tap the last day'}</p>
      </div>}
      <div className="wn-q">{quick.map((r) => <button key={r.key} type="button" aria-pressed={r.from === (from || '') && r.to === (to || '')} onClick={() => { onPick({ from: r.from, to: r.to }); setPick('') }}>{r.name}</button>)}</div>
    </div>
  )
}
