// One entry: what it was for, a better name, one-off or not, a note. From a statement its day and amount stay as the bank wrote them; a cash
// spend is typed in. A category picked for a shop goes to all its entries, and the next ones from it, unless the tick is taken off.
import { useState } from 'react'
import { FormActions, FormDateInput, FormField, FormInput, FormSelect } from '../../../components/Modal'
import { nameKey, ruleKey } from '../../../utils/statement/tidy'
import CatPicker from './CatIcon'

const today = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}` }, MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], say = (d) => `${Number(d.slice(8))} ${MON[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`
const Tick = ({ on, set, children, hint }) => <button type="button" role="checkbox" aria-checked={on} className="ef-t" onClick={() => set(!on)}><i className={on ? 'on' : ''} /><span>{children}{hint && <small>{hint}</small>}</span></button>

export default function EntryForm({ e, list, people, who: first, accounts, onSave, onAdd, onDelete, onCancel, busy, rs, mv }) {
  const hand = !e || e.by === 'hand', into = e ? e.amount > 0 : false, [f, setF] = useState(() => (e ? { cat: e.cat, name: e.name, one: e.one, note: e.note, amount: String(Math.abs(e.amount)), date: e.date, who: e.who, acc: e.acc } : { cat: '', name: '', one: false, note: '', amount: '', date: today(), who: first || (people.length === 1 ? people[0].id : ''), acc: 'Cash' })), [all, setAll] = useState(true), [err, setErr] = useState('')
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErr('') }, key = e && nameKey(e.name), same = e && e.by !== 'hand' && key ? list.filter((x) => x.id !== e.id && x.by !== 'hand' && nameKey(x.name) === key && (x.amount > 0) === into) : [], changed = e && (f.cat !== e.cat || f.name.trim() !== e.name)
  function save() {
    const amount = Number(String(f.amount).replace(/[,₹\s]/g, '')); if (hand && !(amount > 0)) return setErr('Enter the amount'); if (!f.cat) return setErr('Pick what it was for'); if (hand && !/^\d{4}-\d{2}-\d{2}$/.test(f.date)) return setErr('Pick the day'); if (hand && f.date > today()) return setErr('The day is still to come')
    const name = f.name.trim() || (hand ? 'Cash spend' : e.name)
    if (!e) return onAdd({ date: f.date, name, text: '', amount: -amount, cat: f.cat, one: f.one, acc: f.acc, who: f.who, bal: null, by: 'hand', note: f.note.trim() })
    const own = { cat: f.cat, name, one: f.one, note: f.note.trim(), ...(hand ? { amount: into ? amount : -amount, date: f.date, who: f.who, acc: f.acc } : {}) }, more = all && changed && e.by !== 'hand'
    onSave([...(more && same.length ? [{ ids: same.map((x) => x.id), set: { cat: f.cat, ...(name !== e.name ? { name } : {}) } }] : []), { ids: [e.id], set: own }], more && key ? { [ruleKey(e.name, into)]: name !== e.name ? `${f.cat}|${name}` : f.cat, ...(name !== e.name && nameKey(name) ? { [ruleKey(name, into)]: f.cat } : {}) } : {})
  }
  return (
    <div className="ef">
      {!hand && <div className="ef-top"><b className={`n${into ? ' up' : ''}`}>{into ? '+' : ''}{rs(Math.abs(e.amount))}</b><span>{say(e.date)} · {e.acc}</span>{e.text && <p>{mv(e.text, 'name')}</p>}</div>}
      {hand && <div className="ef-two"><FormField label="Amount"><FormInput type="number" inputMode="decimal" value={f.amount} onChange={(v) => set('amount', v)} placeholder="e.g., 650" autoFocus={!e} /></FormField><FormField label="Day"><FormDateInput value={f.date} onChange={(v) => set('date', v)} /></FormField></div>}
      <CatPicker value={f.cat} onPick={(k) => set('cat', k)} into={into} />
      <div className="ef-two"><FormField label="Name"><FormInput value={f.name} onChange={(v) => set('name', v)} placeholder={hand ? 'e.g., Vegetables' : ''} /></FormField>{hand && people.length > 1 ? <FormField label="Who spent it"><FormSelect value={f.who} onChange={(v) => set('who', v)} options={[{ value: '', label: 'The family' }, ...people.map((p) => ({ value: p.id, label: mv(p.first, 'name') }))]} /></FormField> : <FormField label="Note"><FormInput value={f.note} onChange={(v) => set('note', v)} placeholder="Only for you" /></FormField>}</div>
      {hand && <div className="ef-two"><FormField label="Paid from"><FormSelect value={f.acc} onChange={(v) => set('acc', v)} options={[...new Set(['Cash', f.acc, ...accounts])].map((a) => ({ value: a, label: a }))} /></FormField>{people.length > 1 && <FormField label="Note"><FormInput value={f.note} onChange={(v) => set('note', v)} placeholder="Only for you" /></FormField>}</div>}
      {!into && <Tick on={f.one} set={(v) => set('one', v)} hint="A trip, a big buy: kept out of your usual month">One-off</Tick>}
      {changed && e.by !== 'hand' && key && <Tick on={all} set={setAll} hint="And for the next ones from your statements">{same.length ? `Change all ${same.length + 1} from ${mv(e.name, 'name')}` : `Remember this for ${mv(e.name, 'name')}`}</Tick>}
      {err && <p className="ef-err" role="alert">{err}</p>}
      <FormActions bar onCancel={onCancel} onSubmit={save} submitLabel={e ? 'Save' : 'Add'} loading={busy} onDelete={e ? onDelete : undefined} deleteLabel="Delete" />
    </div>
  )
}
