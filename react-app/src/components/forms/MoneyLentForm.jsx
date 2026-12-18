// Money lent to family or friends (an Other Investment of the type "Money lent"): who, given by whom, when and how much,
// the interest and how it comes back. What is owed today is worked out as the fields are filled (utils/moneyLent.js),
// and on its edit form: the money received back so far, and the proof (a promissory note, the transfer receipt).
import { useMemo, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useMask } from '../../context/MaskContext'
import { FormField, FormInput, FormSelect, FormTextarea, FormActions, DeleteButton, FormDateInput } from '../Modal'
import { LENT, LENT_CATEGORY, MODES, lentDyn, lentNow, rateText, dueText, dateText, toDay, dayText, addMonths, rupees } from '../../utils/moneyLent'
import DocUploads from '../DocUploads'
import './money-lent.css'

const RELATIONS = ['Brother', 'Sister', 'Cousin', 'Uncle', 'Aunt', 'Parent', 'In-law', 'Friend', 'Colleague', 'Neighbour']

/** a row of choices, one picked */
export function Choice({ label, value, options, onChange }) {
  return (
    <div className="ml-seg" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  )
}

export default function MoneyLentForm({ initial, onSave, onDelete, onCancel, typeField }) {
  const { activeMembers } = useData()
  const { mv } = useMask()
  const isEdit = !!initial?.investmentId
  const d0 = useMemo(() => lentDyn(initial), [initial])
  const [f, setF] = useState({
    name: initial?.investmentName || '', relation: d0.relation || '', phone: d0.phone || '',
    memberId: initial?.familyMemberId || (activeMembers || []).find((m) => m.relationship === 'Self')?.memberId || '',
    givenOn: d0.givenOn || '', amount: initial?.investedAmount ? String(initial.investedAmount) : '', mode: d0.mode || '',
    rateKind: d0.rateKind, rate: d0.rate ? String(d0.rate) : '',
    backKind: d0.backKind, dueDate: d0.dueDate || '', monthly: d0.monthly ? String(d0.monthly) : '', firstDue: d0.firstDue || '',
    status: initial?.status && initial.status !== 'Inactive' ? initial.status : 'Active', notes: initial?.notes || '',
  })
  const [received, setReceived] = useState(d0.received)
  const [add, setAdd] = useState(null)   // money received, being added: { date, amount }
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })) }

  const dyn = {
    ...(initial ? d0 : {}), relation: f.relation.trim(), phone: f.phone.trim(), givenOn: f.givenOn, mode: f.mode,
    rateKind: f.rateKind, rate: f.rateKind === 'none' ? 0 : Number(f.rate) || 0,
    backKind: f.backKind, dueDate: f.backKind === 'once' ? f.dueDate : '', monthly: f.backKind === 'monthly' ? Number(f.monthly) || 0 : 0,
    firstDue: f.backKind === 'monthly' ? f.firstDue : '', received,
  }
  const now = lentNow({ investedAmount: Number(f.amount) || 0, status: f.status, dynamicFields: dyn })
  const due = dueText(now)

  function validate() {
    const e = {}
    if (!f.name.trim()) e.name = 'Who was it lent to?'
    if (!(Number(f.amount) > 0)) e.amount = 'How much was given?'
    if (!f.givenOn) e.givenOn = 'When was it given?'
    else if (toDay(f.givenOn) > toDay(new Date())) e.givenOn = 'A date up to today'
    if (f.rateKind === 'month' && !(Number(f.rate) > 0 && Number(f.rate) <= 10)) e.rate = 'e.g., 2 for ₹2 per ₹100 a month'
    if (f.rateKind === 'year' && !(Number(f.rate) > 0 && Number(f.rate) <= 120)) e.rate = 'e.g., 12'
    if (f.backKind === 'once' && !f.dueDate) e.dueDate = 'When should it come back?'
    if (f.backKind === 'once' && f.dueDate && f.givenOn && toDay(f.dueDate) < toDay(f.givenOn)) e.dueDate = 'After the date given'
    if (f.backKind === 'monthly' && !(Number(f.monthly) > 0)) e.monthly = 'How much a month?'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function submit() {
    if (!validate()) return
    const data = {
      ...(initial || {}),
      investmentType: LENT, investmentCategory: LENT_CATEGORY, investmentName: f.name.trim(),
      familyMember: f.memberId, familyMemberId: f.memberId,
      investedAmount: Math.round(Number(f.amount)), currentValue: now.owed,
      status: f.status, notes: f.notes, dynamicFields: dyn, linkedLiabilityId: initial?.linkedLiabilityId || '',
    }
    setSaving(true)
    try { await onSave(data) } finally { setSaving(false) }
  }

  const memberOptions = (activeMembers || []).map((m) => ({ value: m.memberId, label: `${mv(m.memberName, 'name')} (${m.relationship})` }))
  const addReceived = () => {
    const amount = Math.round(Number(add?.amount) || 0)
    if (!(amount > 0) || !add?.date) return
    setReceived((r) => [...r, { date: add.date, amount }].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)))
    setAdd(null)
    if (f.status === 'Active' && lentNow({ investedAmount: Number(f.amount) || 0, dynamicFields: { ...dyn, received: [...received, { date: add.date, amount }] } }).owed <= 0) set('status', 'Repaid')
  }
  const firstDueHint = f.givenOn ? dateText(addMonths(toDay(f.givenOn), 1)) : 'pick the date given first'

  return (
    <div className="ml-form space-y-4">
      {typeField}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Lent to" required error={errors.name}>
          <FormInput sensitive value={f.name} onChange={(v) => set('name', v)} placeholder="e.g., Suresh" />
        </FormField>
        <FormField label="Relation">
          <FormInput value={f.relation} onChange={(v) => set('relation', v)} placeholder="e.g., Cousin, Friend" list="ml-relations" />
          <datalist id="ml-relations">{RELATIONS.map((r) => <option key={r} value={r} />)}</datalist>
        </FormField>
        <FormField label="Given by">
          <FormSelect value={f.memberId} onChange={(v) => set('memberId', v)} options={memberOptions} placeholder="Who gave it?" />
        </FormField>
        <FormField label="Phone (optional)">
          <FormInput sensitive type="tel" inputMode="tel" value={f.phone} onChange={(v) => set('phone', v)} placeholder="So your family can reach them" />
        </FormField>
        <FormField label="Date given" required error={errors.givenOn}>
          <FormDateInput value={f.givenOn} onChange={(v) => set('givenOn', v)} />
        </FormField>
        <FormField label="Amount given" required error={errors.amount}>
          <FormInput type="number" inputMode="numeric" value={f.amount} onChange={(v) => set('amount', v)} placeholder="e.g., 200000" />
        </FormField>
      </div>

      <FormField label="How it was given">
        <Choice label="How it was given" value={f.mode} onChange={(v) => set('mode', f.mode === v ? '' : v)} options={MODES.map((m) => [m, m])} />
      </FormField>

      <FormField label="Interest" error={errors.rate}>
        <Choice label="Interest" value={f.rateKind} onChange={(v) => set('rateKind', v)} options={[['none', 'No interest'], ['year', '% a year'], ['month', '₹ per ₹100 a month']]} />
        {f.rateKind !== 'none' && (
          <div className="ml-rate">
            <FormInput type="number" inputMode="decimal" value={f.rate} onChange={(v) => set('rate', v)} placeholder={f.rateKind === 'month' ? 'e.g., 2' : 'e.g., 12'} />
            <span>{f.rateKind === 'month' ? (Number(f.rate) > 0 ? `₹${f.rate} on every ₹100, every month = ${rateText('month', f.rate, false)}` : 'Rupees on every ₹100, every month') : '% a year'}</span>
          </div>
        )}
      </FormField>

      <FormField label="How it comes back">
        <Choice label="How it comes back" value={f.backKind} onChange={(v) => set('backKind', v)} options={[['once', 'All at once'], ['monthly', 'Every month'], ['open', 'No fixed date']]} />
        {f.backKind === 'once' && (
          <div className="ml-sub">
            <FormField label="Due date" required error={errors.dueDate}><FormDateInput value={f.dueDate} onChange={(v) => set('dueDate', v)} maxDate={null} /></FormField>
          </div>
        )}
        {f.backKind === 'monthly' && (
          <div className="ml-sub grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Amount a month" required error={errors.monthly}>
              <FormInput type="number" inputMode="numeric" value={f.monthly} onChange={(v) => set('monthly', v)} placeholder="e.g., 10000" />
            </FormField>
            <FormField label="First payment">
              <FormDateInput value={f.firstDue} onChange={(v) => set('firstDue', v)} maxDate={null} />
              {!f.firstDue && <p className="ml-hint">Blank: a month after it was given ({firstDueHint})</p>}
            </FormField>
          </div>
        )}
      </FormField>

      {Number(f.amount) > 0 && (
        <div className={`ml-today${due.tone === 'late' ? ' late' : ''}`}>
          <div className="ml-tk">Owed today</div>
          <b className="ml-tv">{rupees(now.owed)}</b>
          <div className="ml-tl">
            {rupees(now.given)} given{now.interest > 0 && <> + {rupees(now.interest)} interest so far</>}{now.received > 0 && <> − {rupees(now.received)} received</>}
          </div>
          {!now.closed && now.owed > 0 && <div className={`ml-tag ${due.tone}`}>{due.text}</div>}
        </div>
      )}

      {isEdit && (
        <FormField label="Money received back">
          <div className="ml-recv">
            {received.length === 0 && !add && <p className="ml-hint">Nothing yet.</p>}
            {received.map((p, k) => (
              <div key={`${p.date}-${k}`} className="ml-rr">
                <span>{dateText(toDay(p.date))}</span><b className="tabular-nums">{rupees(p.amount)}</b>
                <button type="button" aria-label="Remove" onClick={() => setReceived((r) => r.filter((_, j) => j !== k))}><X /></button>
              </div>
            ))}
            {add ? (
              <div className="ml-add">
                <FormDateInput value={add.date} onChange={(v) => setAdd((a) => ({ ...a, date: v }))} />
                <FormInput type="number" inputMode="numeric" value={add.amount} onChange={(v) => setAdd((a) => ({ ...a, amount: v }))} placeholder="Amount" />
                <button type="button" className="ml-btn" onClick={addReceived} disabled={!(Number(add.amount) > 0) || !add.date}>Add</button>
                <button type="button" className="ml-lk" onClick={() => setAdd(null)}>Cancel</button>
              </div>
            ) : (
              <button type="button" className="ml-lk" onClick={() => setAdd({ date: dayText(toDay(new Date())), amount: '' })}><Plus />Add money received</button>
            )}
          </div>
        </FormField>
      )}

      {isEdit && (
        <FormField label="Status">
          <Choice label="Status" value={f.status} onChange={(v) => set('status', v)} options={[['Active', 'Still owed'], ['Repaid', 'Fully repaid'], ['Written off', "Won't come back"]]} />
          {f.status !== 'Active' && <p className="ml-hint">{f.status === 'Repaid' ? 'Kept as a record. It no longer counts in your net worth.' : 'It no longer counts in your net worth. Kept as a record.'}</p>}
        </FormField>
      )}

      <FormField label="Notes">
        <FormTextarea value={f.notes} onChange={(v) => set('notes', v)} placeholder="e.g., for his shop; he said he will pay after the harvest" />
      </FormField>

      {isEdit && <DocUploads property={initial} />}
      <div className="flex items-center justify-between">
        {isEdit && onDelete ? <DeleteButton onClick={onDelete} /> : <div />}
        <FormActions onCancel={onCancel} onSubmit={submit} submitLabel={isEdit ? 'Update' : 'Add'} loading={saving} />
      </div>
    </div>
  )
}

/** "Got money back": the date and amount; what will still be owed after it */
export function LentReceivedForm({ inv, onSave, onCancel }) {
  const { mv } = useMask()
  const s = lentNow(inv)
  const [date, setDate] = useState(dayText(toDay(new Date())))
  const [amount, setAmount] = useState(String(s.plan === 'monthly' && s.monthly > 0 ? Math.min(s.monthly, s.owed) : s.owed))
  const [saving, setSaving] = useState(false)
  const amt = Math.round(Number(amount) || 0)
  const d = lentDyn(inv)
  const after = amt > 0 ? lentNow({ ...inv, dynamicFields: { ...d, received: [...d.received, { date, amount: amt }] } }) : null
  const submit = async () => {
    if (!(amt > 0) || !date) return
    setSaving(true)
    try { await onSave({ date, amount: amt }) } finally { setSaving(false) }
  }
  return (
    <div className="ml-form space-y-4">
      <div className="ml-today">
        <div className="ml-tk">{mv(inv.investmentName, 'name')} owes today</div>
        <b className="ml-tv">{rupees(s.owed)}</b>
        <div className="ml-tl">{rupees(s.given)} given{s.interest > 0 && <> + {rupees(s.interest)} interest</>}{s.received > 0 && <> − {rupees(s.received)} received</>}</div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <FormField label="Date"><FormDateInput value={date} onChange={setDate} /></FormField>
        <FormField label="Amount received"><FormInput type="number" inputMode="numeric" value={amount} onChange={setAmount} /></FormField>
      </div>
      {after && (
        <p className={`ml-after${after.owed <= 0 ? ' done' : ''}`}>
          {after.owed <= 0
            ? <>This clears it{amt > s.owed ? ` (${rupees(amt - s.owed)} more than owed)` : ''}. It moves to Fully repaid.</>
            : <>After this, {rupees(after.owed)} is still owed.</>}
        </p>
      )}
      <FormActions onCancel={onCancel} onSubmit={submit} submitLabel="Save" loading={saving} disabled={!(amt > 0) || !date} />
    </div>
  )
}
