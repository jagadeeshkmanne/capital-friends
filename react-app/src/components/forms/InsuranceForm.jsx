import { useState } from 'react'
import { useData } from '../../context/DataContext'
import { FormField, FormInput, FormSelect, FormTextarea, FormCheckbox, FormActions } from '../Modal'
import { useMask } from '../../context/MaskContext'
import { emergencyOf, isHealth, fromOffice, OFFICE_TYPES } from '../../data/insuranceEmergency'
import DocUploads from '../DocUploads'
import AskNote from '../AskNote'

// a short line under a field, saying what to write there
const Hint = ({ children }) => <p className="mt-1 text-[11px] leading-snug text-[var(--text-dim)]">{children}</p>

const POLICY_TYPES = [
  'Term Life', 'Health', 'Motor', 'Home Insurance', 'Travel', 'Personal Accident', 'Life Insurance', 'Others',
].map((t) => ({ value: t, label: t }))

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
  const isEdit = !!initial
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

  function validate() {
    const e = {}
    if (!form.policyType) e.policyType = 'Required'
    if (!form.company.trim()) e.company = 'Required'
    if (!form.policyName.trim()) e.policyName = 'Required'
    if (activeMembers.length > 0 && !form.memberId) e.memberId = 'Required'
    if (!form.sumAssured || Number(form.sumAssured) <= 0) e.sumAssured = 'Must be > 0'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function handleSubmit() {
    if (!validate()) return
    setSaving(true)
    // the emergency details go in the policy's Dynamic Fields, next to what is already kept there
    const { agentName, agentPhone, helpline, papersAt, familyNote, employer, ...rest } = form
    const had = initial?.dynamicFields && typeof initial.dynamicFields === 'object' && Object.prototype.hasOwnProperty.call(initial.dynamicFields, 'employer')
    const dynamicFields = { ...(initial?.dynamicFields || {}), agentName: agentName.trim(), agentPhone: agentPhone.trim(), helpline: helpline.trim(), papersAt: papersAt.trim(), familyNote: familyNote.trim(),
      ...(employer || had ? { employer: employer ? 'yes' : '' } : {}) }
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
          <FormInput value={form.company} onChange={(v) => set('company', v)} placeholder="e.g., HDFC Life" />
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
          <FormInput value={form.policyName} onChange={(v) => set('policyName', v)} placeholder="e.g., Click 2 Protect Life" />
        </FormField>
      </div>
      <p className="-mt-2 text-[11px] text-[var(--text-dim)]">Policy number is optional, but it makes a claim much faster for your family if something happens to you. It stays only in your own Google Sheet.</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Insured Member" required={activeMembers.length > 0} error={errors.memberId}>
          <FormSelect value={form.memberId} onChange={setMember} options={memberOptions} placeholder="Select member..." />
        </FormField>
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
          <FormSelect value={form.premiumFrequency} onChange={(v) => set('premiumFrequency', v)} options={[{ value: 'Annual', label: 'Annual' }, { value: 'Monthly', label: 'Monthly' }, { value: 'Quarterly', label: 'Quarterly' }]} />
        </FormField>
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
