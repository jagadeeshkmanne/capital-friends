import { useState } from 'react'
import { useData } from '../../context/DataContext'
import { ShieldCheck, Layers, Layers2, Check } from 'lucide-react'
import { FormField, FormInput, FormDateInput, FormSelect, FormTextarea, FormCheckbox, FormActions } from '../Modal'
import { useMask } from '../../context/MaskContext'
import { emergencyOf, isHealth, isLife, fromOffice, OFFICE_TYPES } from '../../data/insuranceEmergency'
import { dynOf, coversOf, noticeOf, paidUp, payTerm, premiumsLeft, HEALTH_KINDS, validFor } from '../../utils/insurance'
import { addMonths, dayText, toDay } from '../../utils/moneyLent'
import './insurance-form.css'
import DocUploads from '../DocUploads'
import AskNote from '../AskNote'

// a short line under a field, saying what to write there
const Hint = ({ children }) => <p className="mt-1 text-[11px] leading-snug text-[var(--text-dim)]">{children}</p>

const POLICY_TYPES = [
  'Term Life', 'Health', 'Motor', 'Home Insurance', 'Travel', 'Personal Accident', 'Life Insurance', 'Others',
].map((t) => ({ value: t, label: t }))

const FREQUENCY = [['Annual', 'Every year'], ['Half-Yearly', 'Every 6 months'], ['Quarterly', 'Every 3 months'], ['Monthly', 'Every month'], ['One time', 'Paid once']].map(([value, label]) => ({ value, label }))
const KIND_ICONS = { base: ShieldCheck, topup: Layers2, super: Layers }

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], sayDay = (d) => `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`
/** a member's date of birth, when it was added (kept with the member's other details) */
const birthOf = (m) => { const d = dynOf(m), k = Object.keys(d).find((x) => /^(dob|birthday|date[ _]?of[ _]?birth|birth date)$/i.test(x.trim())); return k ? toDay(d[k]) : null }

const STATUS_OPTIONS = [
  { value: 'Active', label: 'Active' },
  { value: 'Expired', label: 'Expired' },
  { value: 'Surrendered', label: 'Surrendered' },
  { value: 'Lapsed', label: 'Lapsed' },
  { value: 'Inactive', label: 'Inactive' },
]

export default function InsuranceForm({ initial, onSave, onDelete, onCancel }) {
  const { mv } = useMask()
  const { activeMembers } = useData()
  const isEdit = !!initial, x0 = dynOf(initial)
  const [form, setForm] = useState({
    policyType: initial?.policyType || '',
    company: initial?.company || '',
    policyNumber: initial?.policyNumber || '',
    policyName: initial?.policyName || '',
    insuredMember: initial?.insuredMember || '',
    memberId: initial?.memberId || '',
    sumAssured: initial?.sumAssured || '',
    nominee: initial?.nominee || '',
    premium: initial?.premium || '',
    premiumFrequency: initial?.premiumFrequency || 'Annual',
    status: initial?.status || 'Active',
    notes: initial?.notes || '',
    ...emergencyOf(initial),   // agentName, agentPhone, helpline, papersAt, familyNote
    employer: fromOffice(initial),   // the employer's group cover (kept in Dynamic Fields)
    // its dates; a health policy's kind and deductible, and everyone it covers (utils/insurance.js)
    startDate: x0.startDate || '', renewalDate: x0.renewalDate || '', maturityDate: x0.maturityDate || '', healthKind: x0.healthKind || 'base', deductible: x0.deductible || '', covers: coversOf(initial),
    pay: Number(x0.payYears) > 0 ? 'years' : 'all', payYears: x0.payYears || '',   // life: premiums until the cover ends, or for so many years from its first day
  })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  function set(key, val) {
    setForm((f) => ({ ...f, [key]: val }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  function setMember(memberId) {
    const m = activeMembers.find((x) => x.memberId === memberId)
    setForm((f) => ({ ...f, memberId, insuredMember: m?.memberName || '' }))
    setErrors((e) => ({ ...e, memberId: undefined }))
  }

  const health = isHealth(form.policyType), life = isLife(form.policyType), above = health && form.healthKind !== 'base', some = life && form.pay === 'years' && form.premiumFrequency !== 'One time'
  const plan = some && form.payYears && form.startDate ? { policyType: form.policyType, premiumFrequency: form.premiumFrequency, dynamicFields: { payYears: Number(form.payYears), startDate: form.startDate, renewalDate: form.renewalDate, maturityDate: form.maturityDate } } : null, term = plan && payTerm(plan)
  // "till age 85": the day, when the app knows the date of birth
  const born = life ? birthOf(activeMembers.find((m) => m.memberId === form.memberId)) : null, ageAt = born && form.maturityDate ? toDay(form.maturityDate).getFullYear() - born.getFullYear() : ''
  const cover = (id) => { setForm((f) => ({ ...f, covers: f.covers.includes(id) ? f.covers.filter((x) => x !== id) : [...f.covers, id] })); setErrors((e) => ({ ...e, covers: undefined })) }

  function validate() {
    const e = {}
    if (!form.policyType) e.policyType = 'Required'
    if (!form.company.trim()) e.company = 'Required'
    if (!form.policyName.trim()) e.policyName = 'Required'
    if (activeMembers.length > 0 && !health && !form.memberId) e.memberId = 'Required'
    if (activeMembers.length > 0 && health && !form.covers.length) e.covers = 'Tick at least one person'
    if (above && !(Number(form.deductible) > 0)) e.deductible = 'The amount it starts paying above'
    if (form.startDate && !life && form.renewalDate && form.renewalDate <= form.startDate) e.renewalDate = 'After the day it started'
    if (some && !(Number(form.payYears) > 0 && Number(form.payYears) <= 60)) e.payYears = 'For how many years'
    if (some && !form.startDate) e.startDate = 'The day the policy started'
    if (!form.sumAssured || Number(form.sumAssured) <= 0) e.sumAssured = 'Must be > 0'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function handleSubmit() {
    if (!validate()) return
    setSaving(true)
    // the emergency details go in the policy's Dynamic Fields, next to what is already kept there
    const { agentName, agentPhone, helpline, papersAt, familyNote, employer, startDate, renewalDate, maturityDate, healthKind, deductible, covers, pay: _pay, payYears, ...rest } = form
    // a floater: everyone ticked, in the family's order; the policy stays under the person it was added for, if still ticked
    const people = health ? activeMembers.filter((m) => covers.includes(m.memberId)) : []
    if (people.length) { rest.memberId = covers.includes(rest.memberId) ? rest.memberId : people[0].memberId; rest.insuredMember = people.map((m) => m.memberName).join(', ') }
    const had = initial?.dynamicFields && typeof initial.dynamicFields === 'object' && Object.prototype.hasOwnProperty.call(initial.dynamicFields, 'employer')
    const dynamicFields = { ...(initial?.dynamicFields || {}), agentName: agentName.trim(), agentPhone: agentPhone.trim(), helpline: helpline.trim(), papersAt: papersAt.trim(), familyNote: familyNote.trim(),
      ...(employer || had ? { employer: employer ? 'yes' : '' } : {}) }
    const put = (k, v) => { if (v || x0[k]) dynamicFields[k] = v || '' }
    if (life) { put('renewalDate', rest.premiumFrequency === 'One time' ? '' : renewalDate); put('maturityDate', maturityDate); put('payYears', some ? Number(payYears) : ''); if (some) put('startDate', startDate) } else { put('startDate', startDate); put('renewalDate', renewalDate) }
    if (health) Object.assign(dynamicFields, { healthKind, covers: people.map((m) => m.memberId) })
    put('deductible', above ? Number(deductible) : '')
    try { await onSave({ ...rest, sumAssured: Number(form.sumAssured), premium: Number(form.premium) || 0, dynamicFields }) } finally { setSaving(false) }
  }

  const memberOptions = activeMembers.map((m) => ({ value: m.memberId, label: `${mv(m.memberName, 'name')} (${m.relationship})` }))

  return (
    <div className="space-y-4">
      <AskNote id={initial?.policyId} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Policy Type" required error={errors.policyType}>
          <FormSelect value={form.policyType} onChange={(v) => set('policyType', v)} options={POLICY_TYPES} placeholder="Select type..." />
        </FormField>
        <FormField label="Insurance Company" required error={errors.company}>
          <FormInput value={form.company} onChange={(v) => set('company', v)} placeholder={health ? 'e.g., Star Health' : 'e.g., HDFC Life'} />
        </FormField>
      </div>
      {OFFICE_TYPES.includes(form.policyType) && (
        <div className="-mt-1">
          <FormCheckbox checked={form.employer} onChange={(v) => set('employer', v)} label="From my office (my employer’s group cover)" />
          <p className="mt-1 pl-6 text-[11px] text-[var(--text-dim)]">It ends when the job ends, so the plan also asks for a policy of your own.</p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Policy Number (optional)" error={errors.policyNumber}>
          <FormInput sensitive value={form.policyNumber} onChange={(v) => set('policyNumber', v)} placeholder="e.g., HL-2024-78901" />
        </FormField>
        <FormField label="Policy Name" required error={errors.policyName}>
          <FormInput value={form.policyName} onChange={(v) => set('policyName', v)} placeholder={health ? 'e.g., Family Health Optima' : 'e.g., Click 2 Protect Life'} />
        </FormField>
      </div>
      <p className="-mt-2 text-[11px] text-[var(--text-dim)]">Policy number is optional, but it makes a claim much faster for your family if something happens to you. It stays only in your own Google Sheet.</p>

      {health && <div>
        <p className="inf-q">What kind of policy is it?</p>
        <div className="inf-k" role="radiogroup" aria-label="What kind of policy is it?">{Object.entries(HEALTH_KINDS).map(([k, [name, say]]) => { const Icon = KIND_ICONS[k]; return <button key={k} type="button" role="radio" aria-checked={form.healthKind === k} onClick={() => set('healthKind', k)}><Icon size={18} /><span><b>{name}</b><small>{say}</small></span></button> })}</div>
        {above && <div className="inf-d"><FormField label="Deductible (₹)" required error={errors.deductible}><FormInput type="number" value={form.deductible} onChange={(v) => set('deductible', v)} placeholder="e.g., 1000000" /></FormField><Hint>It pays only the part of the bill above this. The policy document has it. Your base policy, or you, pay up to it.</Hint></div>}
      </div>}
      {health && activeMembers.length > 0 && <div>
        <p className="inf-q">Who does it cover? <span>Tick everyone on a family floater</span></p>
        <div className="inf-w" role="group" aria-label="Who does it cover?">{activeMembers.map((m) => { const on = form.covers.includes(m.memberId); return <button key={m.memberId} type="button" aria-pressed={on} onClick={() => cover(m.memberId)}><i>{on && <Check size={13} />}</i>{mv(m.memberName, 'name')}</button> })}</div>
        {errors.covers && <p className="inf-e">{errors.covers}</p>}
      </div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {!health && <FormField label="Insured Member" required={activeMembers.length > 0} error={errors.memberId}>
          <FormSelect value={form.memberId} onChange={setMember} options={memberOptions} placeholder="Select member..." />
        </FormField>}
        <FormField label="Nominee">
          <FormSelect value={form.nominee} onChange={(v) => set('nominee', v)} options={memberOptions.map((o) => ({ ...o, label: o.label.split(' (')[0] }))} placeholder="Select nominee (optional)..." />
        </FormField>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField label="Sum Assured (₹)" required error={errors.sumAssured}>
          <FormInput type="number" value={form.sumAssured} onChange={(v) => set('sumAssured', v)} placeholder="e.g., 10000000" />
        </FormField>
        <FormField label="Premium (₹)">
          <FormInput type="number" value={form.premium} onChange={(v) => set('premium', v)} placeholder="e.g., 12500" />
        </FormField>
        <FormField label="Premium Frequency">
          <FormSelect value={form.premiumFrequency} onChange={(v) => set('premiumFrequency', v)} options={FREQUENCY} />
        </FormField>
      </div>

      <div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {life ? (<>
            {form.premiumFrequency !== 'One time' && <FormField label="Next premium due on"><FormDateInput value={form.renewalDate} onChange={(v) => set('renewalDate', v)} maxDate={null} /></FormField>}
            <div><FormField label={/term/i.test(form.policyType) ? 'Cover ends on' : 'Matures on'}><FormDateInput value={form.maturityDate} onChange={(v) => set('maturityDate', v)} maxDate={null} /></FormField>
              {born && <label className="inf-age">or till age <input type="number" inputMode="numeric" aria-label="Till age" value={ageAt} onChange={(e) => { const a = Number(e.target.value); if (a > 0 && a <= 120) set('maturityDate', dayText(addMonths(born, a * 12))) }} placeholder="85" /></label>}</div>
          </>) : (<>
            <FormField label="Started on"><FormDateInput value={form.startDate} onChange={(v) => set('startDate', v)} maxDate={null} /></FormField>
            <FormField label="Valid until" error={errors.renewalDate}><FormDateInput value={form.renewalDate} onChange={(v) => set('renewalDate', v)} maxDate={null} /></FormField>
          </>)}
        </div>
        {life && form.premiumFrequency !== 'One time' && <div className="inf-p">
          <p className="inf-q">How long do you pay premiums?</p>
          <div className="inf-s" role="radiogroup" aria-label="How long do you pay premiums?">{[['all', 'Until the cover ends'], ['years', 'For some years only']].map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={form.pay === k} onClick={() => set('pay', k)}>{l}</button>)}</div>
          {some && <><div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3"><FormField label="Years of premium" required error={errors.payYears}><FormInput type="number" inputMode="numeric" value={form.payYears} onChange={(v) => set('payYears', v)} placeholder="e.g., 7" /></FormField><FormField label="Policy started on" required error={errors.startDate}><FormDateInput value={form.startDate} onChange={(v) => set('startDate', v)} /></FormField></div>
            {term && <Hint>{paidUp(plan) ? 'Every premium is paid. The cover goes on.' : <>Last premium on <b className="inf-g">{sayDay(term.last)}</b>{form.renewalDate && premiumsLeft(plan) > 0 && ` · ${premiumsLeft(plan)} left`}. The cover goes on after it.</>}</Hint>}</>}
        </div>}
        {!life && form.startDate && !form.renewalDate && <div className="inf-y"><span>For</span>{[1, 2, 3].map((n) => <button key={n} type="button" onClick={() => set('renewalDate', validFor(form.startDate, n))}>{n} {n === 1 ? 'year' : 'years'}</button>)}</div>}
        <Hint>{life && form.premiumFrequency === 'Monthly' ? 'An email comes 3 days before it, every month.' : life && form.premiumFrequency === 'One time' ? 'An email comes before it ends.' : `Emails come ${noticeOf(form)} days before, a week before and on the day. If it is not marked as ${life ? 'paid' : 'renewed'}, 4 more.`}</Hint>
      </div>

      {isEdit && (
        <FormField label="Status">
          <FormSelect value={form.status} onChange={(v) => set('status', v)} options={STATUS_OPTIONS} />
        </FormField>
      )}

      <FormField label="Notes">
        <FormTextarea value={form.notes} onChange={(v) => set('notes', v)} placeholder="Additional information..." />
      </FormField>

      {/* for the family: what they need if you are in hospital or cannot speak */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--bg-inset)] p-4 space-y-4">
        <div>
          <p className="text-sm font-semibold text-[var(--text-primary)]">For your family, in an emergency</p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">If you are in hospital or can't speak, this tells your family whom to call and where the papers are. They see it on this policy under "In an emergency" and in the family email, with the steps to follow.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Agent or advisor">
            <FormInput value={form.agentName} onChange={(v) => set('agentName', v)} placeholder="e.g., Suresh Kumar" />
            <Hint>Who sold or looks after this policy. Leave it empty if you bought it online.</Hint>
          </FormField>
          <FormField label="Agent's phone">
            <FormInput type="tel" value={form.agentPhone} onChange={(v) => set('agentPhone', v)} placeholder="e.g., 98765 43210" />
          </FormField>
        </div>
        <FormField label="Claim helpline">
          <FormInput type="tel" value={form.helpline} onChange={(v) => set('helpline', v)} placeholder="e.g., 1800 xxx xxxx" />
          <Hint>The 24x7 claim number printed on the {isHealth(form.policyType) ? 'health card or the policy' : 'policy'}. Copy it from there, not from a search result.</Hint>
        </FormField>
        <FormField label="Where the papers are">
          <FormInput value={form.papersAt} onChange={(v) => set('papersAt', v)} placeholder="e.g., Blue file in the bedroom cupboard, or a Google Drive link" />
          <Hint>The policy document{isHealth(form.policyType) ? ', the health card or e-card' : ''} and the last premium receipt. A Drive link opens with one tap.</Hint>
        </FormField>
        <FormField label="Note for your family">
          <FormTextarea value={form.familyNote} onChange={(v) => set('familyNote', v)} rows={3}
            placeholder={isHealth(form.policyType) ? 'e.g., Call Suresh first; he knows the policy. The e-card is in the insurer\'s app on my phone.' : 'e.g., Call Suresh first; he will help with the claim. Keep the policy number ready.'} />
          <Hint>Anything they should do if you can't tell them yourself.</Hint>
        </FormField>
      </section>

      <DocUploads policy={initial || {}} />
      <FormActions bar onCancel={onCancel} onSubmit={handleSubmit} submitLabel={isEdit ? 'Update' : 'Add Policy'} loading={saving} onDelete={isEdit ? onDelete : undefined} />
    </div>
  )
}
