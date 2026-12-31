// Add or change a deposit (FD, RD, sweep-in FD): the amount, the rate, the two dates, and what happens to the interest. The value
// today, the amount at maturity and the yearly return are worked out while typing (utils/deposits.js); what the bank's receipt
// says can be typed instead.
import { useMemo, useState } from 'react'
import { PiggyBank, Landmark, ChevronDown } from 'lucide-react'
import { FormField, FormInput, FormDateInput, FormSelect, FormTextarea, FormActions } from '../Modal'
import { depositOn, isRd, plusMonths, ymd } from '../../utils/deposits'
import './deposit-form.css'

const parse = (raw) => { try { let d = raw || {}; if (typeof d === 'string') d = JSON.parse(d); if (typeof d === 'string') d = JSON.parse(d); return d && typeof d === 'object' ? d : {} } catch { return {} } }
const rs = (n) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], day = (d) => { const [y, m, k] = d.split('-').map(Number); return `${k} ${MON[m - 1]} ${y}` }
const EVERY = [['Monthly', 'Month'], ['Quarterly', 'Quarter'], ['Half-yearly', 'Half year'], ['Yearly', 'Year']]
const ASK = { amount: 'the amount', rate: 'the rate', start: 'the start date', end: 'the maturity date', interest: 'where its interest goes' }

export default function DepositForm({ initial, type, member, memberOptions, onSave, onDelete, onCancel }) {
  const d0 = parse(initial?.dynamicFields), edit = !!initial?.investmentId, rd = isRd(type), sweep = /sweep/i.test(type)
  const [f, setF] = useState({
    name: initial?.investmentName || '', member: member || initial?.familyMemberId || '', amount: rd ? d0.monthlyContribution || '' : initial?.investedAmount || '', put: rd ? initial?.investedAmount || '' : '', rate: d0.interestRate || '', start: ymd(d0.startDate), end: ymd(d0.maturityDate),
    to: d0.interestTo || '', every: d0.interestEvery || 'Quarterly', atEnd: d0.maturityAmount || '', each: d0.interestEach || '', byHand: d0.valueByHand === true, value: initial?.currentValue || '', status: initial?.status || 'Active', notes: initial?.notes || '',
  })
  const [more, setMore] = useState(!!(d0.maturityAmount || d0.interestEach || d0.valueByHand)), [err, setErr] = useState({}), [saving, setSaving] = useState(false)
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErr((e) => ({ ...e, [k]: undefined })) }
  const paid = !rd && f.to === 'bank'
  const dyn = useMemo(() => ({ interestRate: Number(f.rate) || 0, startDate: f.start, maturityDate: f.end, ...(rd ? { monthlyContribution: Number(f.amount) || 0 } : { interestTo: f.to || undefined }), interestEvery: rd ? undefined : f.every, maturityAmount: !paid && Number(f.atEnd) > 0 ? Number(f.atEnd) : undefined, interestEach: paid && Number(f.each) > 0 ? Number(f.each) : undefined, valueByHand: f.byHand || undefined }), [f, rd, paid])
  const w = depositOn({ investmentType: type, investedAmount: Number(f.amount) || 0, dynamicFields: dyn }), auto = w.ok && !f.byHand
  const wants = w.ok ? [] : w.missing.filter((k) => !(k === 'interest' && rd))
  async function save() {
    const e = {}
    if (!f.name.trim()) e.name = 'Required'
    if (!f.member) e.member = 'Pick whose it is'
    if (!(Number(f.amount) > 0)) e.amount = 'Required'
    if (f.rate !== '' && !(Number(f.rate) > 0 && Number(f.rate) < 20)) e.rate = 'A yearly rate, e.g., 7.25'
    if (!sweep && !f.end) e.end = 'Required: plans use it to know when the money is free'
    if (f.start && f.end && f.end <= f.start) e.end = 'After the start date'
    if (!auto && !(Number(f.value) > 0)) e.value = 'The value today'
    setErr(e); if (Object.keys(e).length) return
    setSaving(true)
    try {
      await onSave({ ...(initial || {}), investmentType: type, investmentCategory: initial?.investmentCategory || (sweep ? 'Cash' : 'Debt'), investmentName: f.name.trim(), familyMember: f.member, familyMemberId: f.member,
        investedAmount: rd ? (w.ok ? Math.round(w.putIn) : Number(f.put) || Number(f.value) || 0) : Number(f.amount), currentValue: auto ? Math.round(w.value) || Number(f.amount) : Number(f.value) || 0, linkedLiabilityId: initial?.linkedLiabilityId || '', status: f.status, notes: f.notes, dynamicFields: { ...d0, ...dyn } })
    } finally { setSaving(false) }
  }
  return (
    <div className="space-y-4 dep">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormField label="Bank or name" required error={err.name}><FormInput sensitive value={f.name} onChange={(v) => set('name', v)} placeholder={rd ? 'e.g., SBI RD' : 'e.g., HDFC Bank FD'} /></FormField>
        <FormField label="Family Member" required error={err.member}><FormSelect value={f.member} onChange={(v) => set('member', v)} options={memberOptions} placeholder="Whose is it?" /></FormField>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <FormField label={rd ? 'Every month (₹)' : 'Amount deposited (₹)'} required error={err.amount}><FormInput type="number" inputMode="decimal" value={f.amount} onChange={(v) => set('amount', v)} placeholder={rd ? 'e.g., 5000' : 'e.g., 500000'} /></FormField>
        <FormField label="Interest rate (% a year)" error={err.rate}><FormInput type="number" inputMode="decimal" value={f.rate} onChange={(v) => set('rate', v)} placeholder="e.g., 7.25" /></FormField>
        <FormField label={rd ? 'First instalment' : 'Start date'} error={err.start}><FormDateInput value={f.start} onChange={(v) => set('start', v)} /></FormField>
        <FormField label="Maturity date" required={!sweep} error={err.end}><FormDateInput value={f.end} onChange={(v) => set('end', v)} maxDate={null} /></FormField>
      </div>
      {f.start && !f.end && <div className="dep-y"><span>For</span>{[12, 24, 36, 60].map((m) => <button key={m} type="button" onClick={() => set('end', plusMonths(f.start, m))}>{m / 12} {m === 12 ? 'year' : 'years'}</button>)}</div>}
      {!rd && <div>
        <p className="dep-q">Where does its interest go?</p>
        <div className="dep-to" role="radiogroup" aria-label="Where does its interest go?">
          <button type="button" role="radio" aria-checked={f.to === 'deposit'} onClick={() => set('to', 'deposit')}><PiggyBank size={18} /><span><b>Added to the deposit</b><small>Cumulative: you get it at maturity</small></span></button>
          <button type="button" role="radio" aria-checked={f.to === 'bank'} onClick={() => set('to', 'bank')}><Landmark size={18} /><span><b>Paid to my bank account</b><small>Non-cumulative: it comes regularly</small></span></button>
        </div>
        {f.to && <div className="dep-e"><span>{paid ? 'Paid every' : 'Added every'}</span><div className="ty">{EVERY.map(([k, n]) => <button key={k} type="button" aria-pressed={f.every === k} onClick={() => set('every', k)}>{n}</button>)}</div>{!paid && <small>Most banks: every quarter</small>}</div>}
      </div>}
      {w.ok ? (
        <div className="dep-w" aria-live="polite">
          <p>Value today<b>{rs(f.byHand && Number(f.value) > 0 ? Number(f.value) : w.value)}</b><span>{f.byHand ? 'typed by you' : rd ? `${w.nPaid} of ${w.n} paid` : `${rs(w.value - w.putIn)} interest so far`}</span></p>
          <p>{paid ? 'Interest' : 'At maturity'}<b>{rs(paid ? w.each : w.atEnd)}</b><span>{paid ? `every ${EVERY.find((x) => x[0] === f.every)[1].toLowerCase()}` : `on ${day(f.end)}`}</span></p>
          <p>Yearly return<b>{(w.yearly * 100).toFixed(2)}%</b><span>{rs(w.total)} in all</span></p>
        </div>
      ) : <p className="dep-n">Fill in {wants.map((k) => ASK[k]).join(', ').replace(/, ([^,]*)$/, ' and $1')}, and the value moves by itself every day.</p>}
      {(!w.ok || f.byHand) && <div className="grid grid-cols-2 gap-3">
        {rd && !w.ok && <FormField label="Put in so far (₹)"><FormInput type="number" inputMode="decimal" value={f.put} onChange={(v) => set('put', v)} placeholder="e.g., 60000" /></FormField>}
        <FormField label="Value today (₹)" required error={err.value}><FormInput type="number" inputMode="decimal" value={f.value} onChange={(v) => set('value', v)} placeholder="From your bank" /></FormField>
      </div>}
      {w.ok && <div className="bf-d"><button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more}>The bank’s figure is different?<ChevronDown size={16} style={{ transform: more ? 'rotate(180deg)' : 'none' }} /></button>
        {more && <div className="space-y-3">
          {paid ? <FormField label={`Interest paid every ${EVERY.find((x) => x[0] === f.every)[1].toLowerCase()} (₹)`}><FormInput type="number" inputMode="decimal" value={f.each} onChange={(v) => set('each', v)} placeholder={`${Math.round(w.each)} worked out`} /></FormField>
            : <FormField label="Maturity amount on the receipt (₹)" error={Number(f.atEnd) > 0 && Number(f.atEnd) <= w.all ? 'More than what goes in' : ''}><FormInput type="number" inputMode="decimal" value={f.atEnd} onChange={(v) => set('atEnd', v)} placeholder={`${Math.round(w.atEnd)} worked out`} /></FormField>}
          <label className="dep-h"><input type="checkbox" checked={f.byHand} onChange={(e) => { set('byHand', e.target.checked); if (e.target.checked && !Number(f.value)) set('value', Math.round(w.value)) }} /><span>I type the value today myself<small>It then stays as typed, and does not move by itself</small></span></label>
        </div>}
      </div>}
      {edit && <div className="grid grid-cols-2 gap-3"><FormField label="Status"><FormSelect value={f.status} onChange={(v) => set('status', v)} options={[{ value: 'Active', label: 'Running' }, { value: 'Matured', label: 'Matured, paid out' }, { value: 'Inactive', label: 'Closed early' }]} /></FormField></div>}
      <FormField label="Notes"><FormTextarea value={f.notes} onChange={(v) => set('notes', v)} placeholder="Receipt number, branch, nominee…" rows={2} /></FormField>
      <FormActions onCancel={onCancel} onSubmit={save} loading={saving} submitLabel={edit ? 'Save' : 'Add'} onDelete={edit ? onDelete : undefined} deleteLabel="Remove" />
      {edit && onDelete && <button type="button" className="bf-rm" onClick={onDelete}>Remove this deposit</button>}
    </div>
  )
}
