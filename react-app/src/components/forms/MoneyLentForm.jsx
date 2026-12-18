// Money lent to family or friends (an Other Investment of the type "Money lent"), or borrowed from them (a loan of the
// type "From family or friend", kind="borrowed"): who, by whom, when and how much, the interest and how it is paid back.
// What is owed today is worked out as the fields are filled (utils/moneyLent.js), and on its edit form: the money paid
// back so far, and the proof (a promissory note, the transfer receipt).
import { useMemo, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useMask } from '../../context/MaskContext'
import { FormField, FormInput, FormSelect, FormTextarea, FormActions, DeleteButton, FormDateInput } from '../Modal'
import { LENT, LENT_CATEGORY, FAMILY_LOAN, MODES, lentDyn, lentNow, rateText, dueText, dateText, toDay, dayText, addMonths, rupees, yearRate } from '../../utils/moneyLent'
import DocUploads from '../DocUploads'
import './money-lent.css'

const RELATIONS = ['Brother', 'Sister', 'Cousin', 'Uncle', 'Aunt', 'Parent', 'In-law', 'Friend', 'Colleague', 'Neighbour']
// the words for each way round
const WORDS = {
  lent: { who: 'Lent to', whoAsk: 'Who was it lent to?', by: 'Given by', byAsk: 'Who gave it?', on: 'Date given', onAsk: 'When was it given?', amt: 'Amount given',
    amtAsk: 'How much was given?', how: 'How it was given', back: 'How it comes back', backAsk: 'When should it come back?', owed: 'Owed today', given: 'given',
    paid: 'received', paidList: 'Money received back', addPaid: 'Add money received', example: 'e.g., for his shop; he said he will pay after the harvest',
    status: [['Active', 'Still owed'], ['Repaid', 'Fully repaid'], ['Written off', "Won't come back"]], who0: 'e.g., Suresh' },
  borrowed: { who: 'Borrowed from', whoAsk: 'Who was it borrowed from?', by: 'Taken by', byAsk: 'Who took it?', on: 'Date taken', onAsk: 'When was it taken?', amt: 'Amount borrowed',
    amtAsk: 'How much was borrowed?', how: 'How you got it', back: "How you'll pay it back", backAsk: 'When is it to be paid back?', owed: 'You owe today', given: 'borrowed',
    paid: 'paid', paidList: 'Payments made', addPaid: 'Add a payment', example: 'e.g., for the house down payment; no hurry, he said',
    status: [['Active', 'Still owed'], ['Repaid', 'Fully paid back']], who0: 'e.g., Uncle Mohan' },
}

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

export default function MoneyLentForm({ initial, onSave, onDelete, onCancel, typeField, kind = 'lent' }) {
  const W = WORDS[kind], loan = kind === 'borrowed'
  const { activeMembers } = useData()
  const { mv } = useMask()
  const isEdit = !!(loan ? initial?.liabilityId : initial?.investmentId)
  const d0 = useMemo(() => lentDyn(initial), [initial])
  const [f, setF] = useState({
    name: (loan ? initial?.lenderName : initial?.investmentName) || '', relation: d0.relation || '', phone: d0.phone || '',
    memberId: initial?.familyMemberId || (activeMembers || []).find((m) => m.relationship === 'Self')?.memberId || '',
    givenOn: d0.givenOn || '', amount: (loan ? d0.amount : initial?.investedAmount) ? String(loan ? d0.amount : initial.investedAmount) : '', mode: d0.mode || '',
    rateKind: d0.rateKind, rate: d0.rate ? String(d0.rate) : '',
    backKind: d0.backKind, dueDate: d0.dueDate || '', monthly: d0.monthly ? String(d0.monthly) : '', firstDue: d0.firstDue || '',
    status: loan ? (initial?.status === 'Closed' ? 'Repaid' : 'Active') : initial?.status && initial.status !== 'Inactive' ? initial.status : 'Active', notes: initial?.notes || '',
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
    if (!f.name.trim()) e.name = W.whoAsk
    if (!(Number(f.amount) > 0)) e.amount = W.amtAsk
    if (!f.givenOn) e.givenOn = W.onAsk
    else if (toDay(f.givenOn) > toDay(new Date())) e.givenOn = 'A date up to today'
    if (f.rateKind === 'month' && !(Number(f.rate) > 0 && Number(f.rate) <= 10)) e.rate = 'e.g., 2 for ₹2 per ₹100 a month'
    if (f.rateKind === 'year' && !(Number(f.rate) > 0 && Number(f.rate) <= 120)) e.rate = 'e.g., 12'
    if (f.backKind === 'once' && !f.dueDate) e.dueDate = W.backAsk
    if (f.backKind === 'once' && f.dueDate && f.givenOn && toDay(f.dueDate) < toDay(f.givenOn)) e.dueDate = 'After the date given'
    if (f.backKind === 'monthly' && !(Number(f.monthly) > 0)) e.monthly = 'How much a month?'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function submit() {
    if (!validate()) return
    const data = loan ? {
      // a loan: what is owed today is its Outstanding; a monthly payment is its EMI (Income & expenses counts it)
      ...(initial || {}),
      liabilityType: FAMILY_LOAN, lenderName: f.name.trim(), familyMember: f.memberId, familyMemberId: f.memberId,
      outstandingBalance: now.owed, emiAmount: f.backKind === 'monthly' ? Number(f.monthly) || 0 : 0, interestRate: yearRate(dyn.rateKind, dyn.rate),
      status: f.status === 'Repaid' ? 'Closed' : 'Active', notes: f.notes, dynamicFields: { ...dyn, amount: Math.round(Number(f.amount)) }, linkedInvestmentId: initial?.linkedInvestmentId || '',
    } : {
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
  const firstDueHint = f.givenOn ? dateText(addMonths(toDay(f.givenOn), 1)) : `pick the ${W.on.toLowerCase()} first`

  return (
    <div className="ml-form space-y-4">
      {typeField}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label={W.who} required error={errors.name}>
          <FormInput sensitive value={f.name} onChange={(v) => set('name', v)} placeholder={W.who0} />
        </FormField>
        <FormField label="Relation">
          <FormInput value={f.relation} onChange={(v) => set('relation', v)} placeholder="e.g., Cousin, Friend" list="ml-relations" />
          <datalist id="ml-relations">{RELATIONS.map((r) => <option key={r} value={r} />)}</datalist>
        </FormField>
        <FormField label={W.by}>
          <FormSelect value={f.memberId} onChange={(v) => set('memberId', v)} options={memberOptions} placeholder={W.byAsk} />
        </FormField>
        <FormField label="Phone (optional)">
          <FormInput sensitive type="tel" inputMode="tel" value={f.phone} onChange={(v) => set('phone', v)} placeholder="So your family can reach them" />
        </FormField>
        <FormField label={W.on} required error={errors.givenOn}>
          <FormDateInput value={f.givenOn} onChange={(v) => set('givenOn', v)} />
        </FormField>
        <FormField label={W.amt} required error={errors.amount}>
          <FormInput type="number" inputMode="numeric" value={f.amount} onChange={(v) => set('amount', v)} placeholder="e.g., 200000" />
        </FormField>
      </div>

      <FormField label={W.how}>
        <Choice label={W.how} value={f.mode} onChange={(v) => set('mode', f.mode === v ? '' : v)} options={MODES.map((m) => [m, m])} />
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

      <FormField label={W.back}>
        <Choice label={W.back} value={f.backKind} onChange={(v) => set('backKind', v)} options={[['once', 'All at once'], ['monthly', 'Every month'], ['open', 'No fixed date']]} />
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
              {!f.firstDue && <p className="ml-hint">Blank: a month later ({firstDueHint})</p>}
            </FormField>
          </div>
        )}
      </FormField>

      {Number(f.amount) > 0 && (
        <div className={`ml-today${due.tone === 'late' ? ' late' : ''}`}>
          <div className="ml-tk">{W.owed}</div>
          <b className="ml-tv">{rupees(now.owed)}</b>
          <div className="ml-tl">
            {rupees(now.given)} {W.given}{now.interest > 0 && <> + {rupees(now.interest)} interest so far</>}{now.received > 0 && <> − {rupees(now.received)} {W.paid}</>}
          </div>
          {!now.closed && now.owed > 0 && <div className={`ml-tag ${due.tone}`}>{due.text}</div>}
        </div>
      )}

      {isEdit && (
        <FormField label={W.paidList}>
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
              <button type="button" className="ml-lk" onClick={() => setAdd({ date: dayText(toDay(new Date())), amount: '' })}><Plus />{W.addPaid}</button>
            )}
          </div>
        </FormField>
      )}

      {isEdit && (
        <FormField label="Status">
          <Choice label="Status" value={f.status} onChange={(v) => set('status', v)} options={W.status} />
          {f.status !== 'Active' && <p className="ml-hint">Kept as a record. It no longer counts in your net worth.</p>}
        </FormField>
      )}

      <FormField label="Notes">
        <FormTextarea value={f.notes} onChange={(v) => set('notes', v)} placeholder={W.example} />
      </FormField>

      {isEdit && (loan ? <DocUploads loan={initial} /> : <DocUploads property={initial} />)}
      <div className="flex items-center justify-between">
        {isEdit && onDelete ? <DeleteButton onClick={onDelete} /> : <div />}
        <FormActions onCancel={onCancel} onSubmit={submit} submitLabel={isEdit ? 'Update' : 'Add'} loading={saving} />
      </div>
    </div>
  )
}

/** "Got money back" (or, for money borrowed, "Paid some back"): the date and amount; what will still be owed after it.
 *  inv: money lent, or a family loan as money lent ({ investedAmount, status, dynamicFields, investmentName }) */
export function LentReceivedForm({ inv, onSave, onCancel, kind = 'lent' }) {
  const { mv } = useMask()
  const W = WORDS[kind]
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
        <div className="ml-tk">{kind === 'borrowed' ? `You owe ${mv(inv.investmentName, 'name')} today` : `${mv(inv.investmentName, 'name')} owes today`}</div>
        <b className="ml-tv">{rupees(s.owed)}</b>
        <div className="ml-tl">{rupees(s.given)} {W.given}{s.interest > 0 && <> + {rupees(s.interest)} interest</>}{s.received > 0 && <> − {rupees(s.received)} {W.paid}</>}</div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <FormField label="Date"><FormDateInput value={date} onChange={setDate} /></FormField>
        <FormField label={kind === 'borrowed' ? 'Amount paid' : 'Amount received'}><FormInput type="number" inputMode="numeric" value={amount} onChange={setAmount} /></FormField>
      </div>
      {after && (
        <p className={`ml-after${after.owed <= 0 ? ' done' : ''}`}>
          {after.owed <= 0
            ? <>This clears it{amt > s.owed ? ` (${rupees(amt - s.owed)} more than owed)` : ''}. It moves to {kind === 'borrowed' ? 'Closed' : 'Fully repaid'}.</>
            : <>After this, {rupees(after.owed)} is still owed.</>}
        </p>
      )}
      <FormActions onCancel={onCancel} onSubmit={submit} submitLabel="Save" loading={saving} disabled={!(amt > 0) || !date} />
    </div>
  )
}
