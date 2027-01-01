// What was imported: each account with its statements. A whole statement, an account or everything can be deleted again (it asks first), and an
// account that was given to the wrong person gets the right one.
import { CreditCard, FileText, Landmark, Trash2, Wallet } from 'lucide-react'
import { FormSelect } from '../../../components/Modal'
import { importsOf } from '../../../utils/spendStore'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], day = (d) => `${Number(d.slice(8))} ${MON[Number(d.slice(5, 7)) - 1]}`, span = (a, b) => `${day(a)}${a.slice(0, 4) === b.slice(0, 4) ? '' : ` ${a.slice(0, 4)}`} to ${day(b)} ${b.slice(0, 4)}`, many = (n) => `${n} ${n === 1 ? 'entry' : 'entries'}`
export default function Imported({ S, people, busy, mv, onDelete, onWho }) {
  const list = importsOf(S.list), one = list.length === 1, card = (a) => S.accounts[a]?.kind === 'card' || /\bcard\b|amex|slice|scapia/i.test(a)
  return (
    <div className="im">
      {list.map((a) => { const I = a.acc === 'Cash' ? Wallet : card(a.acc) ? CreditCard : Landmark; return (
        <section key={a.acc}>
          <header className={a.imps.length === 1 && a.imps[0].n === a.n ? '' : 'two'}><i className="is-i"><I size={16} /></i><span className="t"><b>{a.acc}</b><small>{a.acc === 'Cash' ? `${many(a.n)} added by hand` : many(a.n)}</small></span>{(people.length > 1 || (people.length === 1 && !a.who)) && a.acc !== 'Cash' && <FormSelect value={a.who} onChange={(v) => onWho(a, v)} placeholder="Whose?" options={people.map((p) => ({ value: p.id, label: mv(p.first, 'name') }))} />}{!(a.imps.length === 1 && a.imps[0].n === a.n) && <button type="button" disabled={busy} onClick={() => onDelete({ acc: a.acc }, `Delete all ${many(a.n)} of ${a.acc}?${one ? '' : ' The other accounts stay.'}`, one)}>Delete all</button>}</header>
          {a.imps.map((x) => <div key={x.imp}><FileText size={16} /><span className="t"><b>{span(x.from, x.to)}</b><small>{many(x.n)} · added on {day(x.at)} {x.at.slice(0, 4)}</small></span><button type="button" disabled={busy} onClick={() => onDelete({ imps: [x.imp] }, `Delete this statement: ${a.acc}, ${span(x.from, x.to)}, ${many(x.n)}? The others stay.`, one && a.imps.length === 1 && x.n === a.n)} aria-label={`Delete the statement ${a.acc}, ${span(x.from, x.to)}`} title="Delete this statement"><Trash2 size={17} /></button></div>)}
        </section>) })}
      {!S.whole && <button type="button" className="sp-all" onClick={S.all}>Show older ones</button>}
      {!one && <button type="button" className="im-all" disabled={busy} onClick={() => onDelete({ all: true }, 'Delete all your actual spending: every statement and every cash spend? Your monthly plan stays. This cannot be undone.', true)}><Trash2 size={16} />Delete everything</button>}
    </div>
  )
}
