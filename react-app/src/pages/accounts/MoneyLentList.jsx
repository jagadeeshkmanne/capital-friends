// Money lent, on Other Investments: who has it, what was given and when, the interest, what is owed today and when it
// comes back (utils/moneyLent.js works it out every day). Laptop: its own table under the investments; phone: its own
// group in the list. "Got money back" adds money received; a row opens its form.
import { HandCoins, Pencil, Plus } from 'lucide-react'
import { lentNow, dueText, rateText, dateText, rupees } from '../../utils/moneyLent'
import '../../components/forms/money-lent.css'

const TONE = { late: '#fb7185', soon: '#fbbf24', done: '#5fe0bd', due: '#94a3b8', open: '#94a3b8' }
const first = (s) => String(s || '').trim().split(/\s+/)[0]

/** each one with what it stands at today, the latest due first, then the most owed */
export function lentRows(list, now = new Date()) {
  return (list || []).map((i) => ({ i, s: lentNow(i, now) }))
    .sort((a, b) => (b.s.late - a.s.late) || ((a.s.due ? a.s.due.getTime() : Infinity) - (b.s.due ? b.s.due.getTime() : Infinity)) || (b.s.owed - a.s.owed))
}

/** what the family is owed today, and what was given, together */
export const lentTotals = (rows) => rows.reduce((t, { s }) => ({ owed: t.owed + s.owed, given: t.given + s.given, late: t.late + (s.late > 0 ? 1 : 0) }), { owed: 0, given: 0, late: 0 })

/** the laptop table */
export default function MoneyLentList({ active, closed, member, mv, onEdit, onGot, onAdd }) {
  const rows = lentRows(active), done = lentRows(closed), t = lentTotals(rows)
  if (!rows.length && !done.length) return null
  return (
    <section className="ml-card" aria-label="Money lent">
      <div className="ml-head">
        <span className="ml-hic"><HandCoins /></span>
        <span className="ml-ht"><b>Money lent</b>
          <small>{rows.length ? `${rows.length} ${rows.length === 1 ? 'person' : 'people'} · ${rupees(t.given)} given${t.late ? ` · ${t.late} late` : ''}` : 'Nothing owed now'}</small></span>
        {rows.length > 0 && <span className="ml-hv"><b>{rupees(t.owed)}</b><small>owed to you today</small></span>}
        <button type="button" className="ml-add-btn" onClick={onAdd}><Plus />Add</button>
      </div>
      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="ml-table">
            <thead><tr><th>Lent to</th><th className="r">Given</th><th>Interest</th><th className="r">Owed today</th><th>Comes back</th><th /></tr></thead>
            <tbody>
              {rows.map(({ i, s }) => {
                const due = dueText(s)
                return (
                  <tr key={i.investmentId}>
                    <td><b>{mv(i.investmentName, 'name')}</b><small>{[s.dyn.relation, !member && i.familyMemberName && `by ${mv(first(i.familyMemberName), 'name')}`].filter(Boolean).join(' · ') || '—'}</small></td>
                    <td className="r"><b>{rupees(s.given)}</b><small>{s.givenOn ? dateText(s.givenOn) : '—'}</small></td>
                    <td><b>{s.rate > 0 ? `${s.rate}% a year` : 'No interest'}</b>{s.rateKind === 'month' && <small>{rateText('month', s.dyn.rate).split(' (')[0]}</small>}</td>
                    <td className="r"><b>{rupees(s.owed)}</b>{s.interestDue > 0 ? <small className="up">incl. {rupees(s.interestDue)} interest</small> : s.received > 0 ? <small>{rupees(s.received)} back</small> : null}</td>
                    <td><span className={`ml-tag ${due.tone}`}>{due.text}</span></td>
                    <td><span className="ml-acts">
                      <button type="button" className="ml-got" onClick={() => onGot(i)}>Got money back</button>
                      <button type="button" className="ml-ed" aria-label="Edit" onClick={() => onEdit(i)}><Pencil /></button>
                    </span></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {done.length > 0 && (
        <details className="ml-closed">
          <summary><b>Repaid or written off · {done.length}</b><span>not counted in net worth</span></summary>
          <table className="ml-table">
            <tbody>
              {done.map(({ i, s }) => (
                <tr key={i.investmentId}>
                  <td><b>{mv(i.investmentName, 'name')}</b><small>{[s.dyn.relation, s.givenOn && `given ${dateText(s.givenOn)}`].filter(Boolean).join(' · ')}</small></td>
                  <td className="r"><b>{rupees(s.given)}</b><small>{rupees(s.received)} back</small></td>
                  <td><span className={`ml-tag ${dueText(s).tone}`}>{dueText(s).text}</span></td>
                  <td><span className="ml-acts"><button type="button" className="ml-ed" aria-label="Edit" onClick={() => onEdit(i)}><Pencil /></button></span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  )
}

/** the phone list's groups: still owed, then repaid or written off */
export function lentPhoneGroups({ active, closed, member, mv, onEdit, onGot }) {
  const rows = lentRows(active), done = lentRows(closed)
  const groups = []
  if (rows.length) groups.push({ title: 'Money lent', items: rows.map(({ i, s }) => {
    const due = dueText(s)
    return { key: i.investmentId, title: mv(i.investmentName, 'name'),
      sub: [s.dyn.relation, !member && i.familyMemberName && `by ${mv(first(i.familyMemberName), 'name')}`, s.givenOn && dateText(s.givenOn)].filter(Boolean).join(' · '),
      sub2: `Given ${rupees(s.given)} · ${s.rate > 0 ? `${s.rate}% a year` : 'no interest'}`,
      chips: [{ text: due.text, color: TONE[due.tone] }],
      value: rupees(s.owed), note: s.interestDue > 0 ? `incl. ${rupees(s.interestDue)} interest` : null, noteTone: 'text-emerald-400',
      lead: { icon: HandCoins, color: '#a3e635' },
      menu: [{ text: 'Got money back', handler: () => onGot(i) }, { text: 'Edit', handler: () => onEdit(i) }] }
  }) })
  if (done.length) groups.push({ title: 'Money lent · repaid or written off', items: done.map(({ i, s }) => ({ key: i.investmentId, title: mv(i.investmentName, 'name'),
    sub: `Given ${rupees(s.given)} · ${rupees(s.received)} back`, chips: [{ text: dueText(s).text, color: '#94a3b8' }], lead: { icon: HandCoins, color: '#94a3b8' },
    onClick: () => onEdit(i) })) })
  return groups
}
