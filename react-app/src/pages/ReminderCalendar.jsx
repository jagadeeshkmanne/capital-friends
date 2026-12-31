// The Reminders page's calendar: a month with every date on its day (one that comes back is on each of its days), what that day
// or month asks for beside it, and the 12 months ahead under it. Tap an empty day to add a date of your own on it.
import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { yearAhead } from '../utils/autoReminders'
import { dayText, toDay } from '../utils/moneyLent'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const AHEAD = 36   // months one can go forward

export default function ReminderCalendar({ items, colorOf, mt, money, open, onAdd }) {
  const today = toDay(new Date()), months = useMemo(() => {
    const l = yearAhead(items, new Date(), AHEAD), now = new Date(), at = new Date(now.getFullYear(), now.getMonth(), 1)
    // the late ones are on the day they were due: this month, or the one before it
    const late = items.filter((r) => r.days < 0), here = late.filter((r) => r.date >= at), before = late.filter((r) => r.date < at)
    l[0] = { ...l[0], items: [...here, ...l[0].items] }
    const p = new Date(now.getFullYear(), now.getMonth() - 1, 1); if (before.some((r) => r.date >= p)) l.unshift({ key: dayText(p).slice(0, 7), y: p.getFullYear(), m: p.getMonth(), items: before.filter((r) => r.date >= p), out: 0, in: 0 })
    return l
  }, [items])
  const now = months.findIndex((m) => m.y === today.getFullYear() && m.m === today.getMonth()), [at, setAt] = useState(now), [day, setDay] = useState(0)
  const m = months[Math.min(Math.max(at, 0), months.length - 1)], lead = new Date(m.y, m.m, 1).getDay(), n = new Date(m.y, m.m + 1, 0).getDate(), by = {}
  for (const r of m.items) (by[r.date.getDate()] ||= []).push(r)
  const go = (k) => { setAt((x) => Math.min(Math.max(x + k, 0), months.length - 1)); setDay(0) }, isToday = (d) => m.y === today.getFullYear() && m.m === today.getMonth() && d === today.getDate(), past = (d) => new Date(m.y, m.m, d) < today
  const list = day ? by[day] || [] : m.items, dayIso = day ? dayText(new Date(m.y, m.m, day)) : ''
  const Line = ({ r, k }) => <button key={`${r.id}${k}`} type="button" onClick={() => open(r)}><i style={{ background: colorOf(r) }} /><b className="n">{r.date.getDate()}</b><span>{mt(r.title)}</span><em className={`n${r.flow === 'in' ? ' up' : ''}`}>{r.days < 0 ? <span className="down">late</span> : r.amount > 0 ? money(r.amount) : ''}</em></button>
  const Sum = ({ x }) => <span className="n">{x.out > 0 && <>pay {money(x.out)}</>}{x.out > 0 && x.in > 0 && ' · '}{x.in > 0 && <em className="up">get {money(x.in)}</em>}</span>
  return (
    <>
      <div className="rc">
        <section className="mf-card rc-m">
          <header><button type="button" aria-label="The month before" disabled={at <= 0} onClick={() => go(-1)}><ChevronLeft /></button><b>{MONTH[m.m]} {m.y}</b><button type="button" aria-label="The next month" disabled={at >= months.length - 1} onClick={() => go(1)}><ChevronRight /></button>{at !== now && <button type="button" className="t" onClick={() => { setAt(now); setDay(0) }}>Today</button>}</header>
          <div className="rc-g" role="grid" aria-label={`${MONTH[m.m]} ${m.y}`}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <small key={d}>{d}</small>)}
            {Array.from({ length: lead }, (_, k) => <span key={`x${k}`} />)}
            {Array.from({ length: n }, (_, k) => {
              const d = k + 1, l = by[d] || []
              return <button key={d} type="button" className={`${isToday(d) ? 'now' : ''}${day === d ? ' on' : ''}${past(d) && !l.length ? ' old' : ''}`} aria-label={`${d} ${MONTH[m.m]}${l.length ? `, ${l.length} date${l.length === 1 ? '' : 's'}` : ''}`} onClick={() => setDay(day === d ? 0 : d)}>
                <b>{d}</b>{l.slice(0, 2).map((r, j) => <em key={j} className={r.days < 0 ? 'late' : ''} style={{ '--c': colorOf(r) }}>{mt(r.title)}</em>)}{l.length > 2 && <u>+{l.length - 2}</u>}
              </button>
            })}
          </div>
        </section>
        <section className="mf-card rc-l"><header><b>{day ? `${day} ${MONTH[m.m]}` : `In ${MONTH[m.m]}`}</b>{!day && <Sum x={m} />}</header>
          {list.map((r, k) => <Line key={`${r.id}${k}`} r={r} k={k} />)}
          {!list.length && <p>{day ? 'Nothing on this day.' : 'Nothing this month.'}</p>}
          {day > 0 && !past(day) && <button type="button" className="add" onClick={() => onAdd(dayIso)}><Plus />Add a date on {day} {MON[m.m]}</button>}
        </section>
      </div>
      <h3 className="rc-h">The 12 months ahead</h3>
      <div className="rm-y">{months.slice(now, now + 12).filter((x) => x.items.some((r) => r.days >= 0)).map((x) => (
        <section key={x.key} className="mf-card"><header><b>{MON[x.m]} {x.y}</b><Sum x={x} /></header>{x.items.filter((r) => r.days >= 0).map((r, k) => <Line key={`${r.id}${k}`} r={r} k={k} />)}</section>
      ))}</div>
    </>
  )
}
