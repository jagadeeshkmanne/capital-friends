// One PPF: where it stands between the day it was opened and the day it matures (then its 5-year extensions), this year's ₹1.5
// lakh, what can be taken out now, and every year with its interest; and its deposits, withdrawals and interest in one list.
import { useState } from 'react'
import { CalendarPlus, CirclePlus, CircleSlash, Banknote, AlertTriangle, Wallet, CalendarDays, Repeat } from 'lucide-react'
import './epf.css'
import { useFmt } from '../mf/ui'
import { fyText, yearEnd } from '../../../utils/ppf'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const day = (d) => { const [y, m, k] = d.split('-').map(Number); return `${k} ${MON[m - 1]} ${y}` }
const EVERY = { 1: 'every month', 3: 'every 3 months', 12: 'every year' }
const left = (n) => (n < 61 ? `${n} ${n === 1 ? 'day' : 'days'} left` : n < 730 ? `${Math.round(n / 30.44)} months left` : `${(n / 365.25).toFixed(1).replace(/\.0$/, '')} years left`)
const first = (s) => String(s || '').trim().split(/\s+/)[0], nth = (n) => ['', 'first', 'second', 'third', 'fourth', 'fifth'][n] || `${n}th`
const spans = (list) => { const out = []; for (const y of list) { const l = out[out.length - 1]; if (l && l[1] === y - 1) l[1] = y; else out.push([y, y]) } return out.map(([a, b]) => (a === b ? fyText(a) : `${fyText(a)} to ${fyText(b)}`)).join(', ') }

export function PpfDetail({ r, edit, onPaidOut }) {
  const { inr } = useFmt(), p = r.ppf
  if (!p.ok) return <section className="mf-card np one"><button type="button" className="np-add" onClick={() => edit(r.i)}><CalendarPlus size={16} /><span><b>Add the day it was opened{p.missing.includes('money') ? ' and its deposits' : ''}</b><small>Then its interest is added by itself, and you see when it matures and how much can be taken out.</small></span></button></section>
  const pick = (extended) => edit({ ...r.i, dynamicFields: { ...p.dyn, extended } }), t = p.take, y0 = Date.parse(p.opened), span = Date.parse(p.matures) - y0
  const at = p.part, mark = ((Date.parse(p.partFrom) - y0) / span) * 100, here = Math.min(94, Math.max(6, at * 100))
  const rows = [...p.years].reverse(), top = Math.max(...rows.map((y) => y.close), 1), outs = rows.some((y) => y.out), short = p.years.filter((y) => y.short).map((y) => y.fy), over = p.years.filter((y) => y.over).map((y) => y.fy)
  const takeSay = { early: `Part of it from ${day(t.from || p.partFrom)}, after 5 full years.`, half: t.amount != null ? 'Once a year, until it matures: half of the lower of two past balances.' : `Half of the balance on ${day(yearEnd(t.needs))}, or of last March if that was lower. Start from an earlier balance to see it.`, taken: `Taken out this year already. Again from ${day(t.from || p.next)}.`,
    all: 'All of it: it has matured.', any: 'Any amount, once a year.', sixty: t.amount != null ? 'Once a year: 60% in all of the balance these 5 years began with.' : `60% of the balance on ${day(yearEnd(t.needs || p.thisYear.fy))}. Start from an earlier balance to see it.` }[t.say]
  return (
    <section className="mf-card np one">
      <div className="dp">
        <div className="dp-e n"><span><small>{p.matured ? `${nth(p.block.n)[0].toUpperCase()}${nth(p.block.n).slice(1)} 5 years from` : 'Opened'}</small><b>{day(p.matured ? p.block.from : p.opened)}</b></span><span><small>{p.matured ? 'They end on' : 'Matures'}</small><b>{day(p.next)}</b></span></div>
        <div className="dp-b" role="img" aria-label={`${Math.round(at * 100)}% of its time has passed`}><i style={{ width: `${at * 100}%` }} />{!p.matured && <u style={{ left: `${mark}%` }} title={`Part of it can be taken out from ${day(p.partFrom)}`} />}<em style={{ left: `${here}%` }}>Today</em></div>
        <p className="n">{left(p.daysLeft)}{p.ahead.atEnd > 0 && <> · about <b>{inr(p.ahead.atEnd)}</b> by then, at {p.ahead.each > 0 ? `${inr(p.ahead.each)} a year and ` : ''}{p.ahead.rate}%</>}{p.matured && p.t.extended ? ` · ${p.t.extended === 'with' ? 'with deposits' : 'without deposits'}` : ''}</p>
        {p.t.going && <p className="dp-n n"><Repeat size={15} />{inr(p.t.going.a)} {EVERY[p.t.going.every]} goes in by itself · next on {day(p.t.going.next)}</p>}
        {!p.matured && <p className="pp-k"><i />Part of it can be taken out {p.thisYear.fy >= Number(p.partFrom.slice(0, 4)) ? 'since' : 'from'} {day(p.partFrom)}</p>}
        {p.matured && !p.t.extended && <div className="dp-m"><span><b>Matured on {day(p.matures)}.</b> Did you extend it for 5 years?{p.formBy ? ` The form to go on with deposits is taken until ${day(p.formBy)}.` : ''}</span><button type="button" onClick={() => pick('with')}><CirclePlus size={14} />With deposits</button><button type="button" onClick={() => pick('without')}><CircleSlash size={14} />Without</button><button type="button" onClick={() => onPaidOut(r.i)}><Banknote size={14} />Paid out</button></div>}
        <div className="pp-2 n">
          {!p.thisYear.closed && <div><small><CalendarDays size={14} />This year, {fyText(p.thisYear.fy)}</small><b>{inr(p.thisYear.put)}<em> of ₹1.5 L</em></b><div className="pp-m"><i style={{ width: `${Math.min(100, (p.thisYear.put / 150000) * 100)}%` }} /></div><p>{p.thisYear.min ? (p.thisYear.left > 0 ? `${inr(p.thisYear.left)} more can go in by 31 March` : 'The most allowed in a year') : <span className="amb">Put in at least ₹500 by 31 March {p.thisYear.fy + 1}</span>}</p></div>}
          <div><small><Wallet size={14} />Can be taken out now</small><b>{t.amount == null ? 'Part of it' : t.amount > 0 ? inr(t.amount) : 'Nothing yet'}</b><p>{takeSay}{p.loan > 0 ? ` A loan of up to ${inr(p.loan)} against it is possible, at 1% interest.` : ''}</p></div>
        </div>
      </div>
      <div className="ep-in"><div className={`ep-y n${outs ? '' : ' dy'}`} role="table" aria-label="Year by year">
        <div className="h" role="row"><span>Year</span><span>Put in</span><span>Interest</span>{outs && <span>Taken out</span>}<span>Balance on 31 March</span></div>
        {rows.map((y) => <div key={y.fy} role="row"><b>{fyText(y.fy)}{y.now && !outs && <small>this year</small>}</b><span>{y.put ? inr(y.put) : <i>—</i>}</span><span className="up" title={y.bank ? 'The bank’s figure, typed by you' : y.now ? 'So far. It is added on 31 March' : ''}>{y.interest >= 1 ? inr(y.interest) : <i>—</i>}</span>{outs && <span className={y.out ? 'down' : ''}>{y.out ? inr(y.out) : <i>—</i>}</span>}<strong>{y.now ? <span className="mut">{inr(y.close)} now</span> : inr(y.close)}<em style={{ width: `${Math.max(2, (y.close / top) * 100)}%` }} /></strong></div>)}
        {p.t.base && <p>Starts from {inr(p.t.base.v)} on {day(yearEnd(p.t.base.fy))}{p.put == null ? '. Add how much of it you put in, to see all the interest' : ''}.</p>}
      </div></div>
      {short.length > 0 && <p className="ep-bad pp-w"><AlertTriangle size={14} /><span><b>Less than ₹500 in {spans(short)}.</b> Did you put money in? Add it. If not, the account stops until ₹500 and a ₹50 fee are paid for each such year.</span></p>}
      {over.length > 0 && <p className="ep-bad pp-w"><AlertTriangle size={14} /><span><b>More than ₹1.5 lakh in {spans(over)}.</b> The part above it earns no interest. Check these deposits.</span></p>}
      <p className="np-f">Interest is worked out every month on the lowest balance after the 5th, at the government’s rate{p.t.rates.length > 0 && `, and at the one you typed (${p.t.rates.map(([m, r]) => `${r}% from ${day(`${m}-01`).slice(2)}`).join(', ')})`}, and added on 31 March. Money put in by the 5th earns that month too.</p>
    </section>
  )
}

/** deposits, withdrawals and each year's interest of these accounts, the newest first */
export function PpfMoney({ rows, everyone, mv, edit }) {
  const { inr } = useFmt(), [n, setN] = useState(30)
  const list = rows.filter((r) => r.ppf?.ok).flatMap((r) => [
    ...r.paid.map((x, k) => ({ d: x.d, a: x.a, what: x.a < 0 ? 'Taken out' : 'Put in', key: `${r.id}:${k}`, r })),
    ...r.ppf.years.filter((y) => !y.now && y.interest > 0).map((y) => ({ d: yearEnd(y.fy), a: y.interest, what: `Interest of ${fyText(y.fy)}`, up: true, key: `${r.id}:i${y.fy}`, r })),
    ...(r.ppf.t.base ? [{ d: yearEnd(r.ppf.t.base.fy), a: r.ppf.t.base.v, what: 'Balance to start with', key: `${r.id}:b`, r }] : []),
  ]).sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0)), shown = list.slice(0, n)
  return (
    <div className="mf-card ep-m p2 n">
      {shown.map((x, k) => [
        (k === 0 || shown[k - 1].d.slice(0, 4) !== x.d.slice(0, 4)) && <h6 key={`y${x.key}`}>{x.d.slice(0, 4)}</h6>,
        <div key={x.key} role="button" tabIndex={0} onClick={() => edit(x.r.i)} onKeyDown={(e) => { if (e.key === 'Enter') edit(x.r.i) }}><span><b>{x.what}</b><small>{[day(x.d), everyone && x.r.whoName && mv(first(x.r.whoName), 'name'), rows.length > 1 && mv(x.r.name, 'name')].filter(Boolean).join(' · ')}</small></span><strong className={x.a < 0 ? 'down' : x.up ? 'up' : ''}>{x.a < 0 ? '−' : '+'}{inr(Math.abs(x.a))}</strong></div>,
      ])}
      {list.length > n && <button type="button" onClick={() => setN(n + 60)}>Older ones ({list.length - n})</button>}
    </div>
  )
}
