// One detail of an insurance policy, filled in from "Finish your family's plan" (its premium, claim helpline, nominee, or
// whose cover it is). The server writes the policy's whole row, so this is the same record the Insurance form saves when
// nothing else is changed (components/forms/InsuranceForm.jsx, handleSubmit), with only that detail different.
import { EMERGENCY_KEYS } from '../data/insuranceEmergency'

const obj = (d) => {
  if (d && typeof d === 'object') return d
  try { const o = JSON.parse(d || '{}'); return o && typeof o === 'object' ? o : {} } catch { return {} }
}

/** the record to save: p as it is, with change on top (change.dynamicFields is merged into the policy's own) */
export function policyRecord(p, change = {}) {
  const dyn = obj(p?.dynamicFields)
  const { dynamicFields: more, ...top } = change || {}
  // the form trims its emergency details (agent, helpline, papers, the note for the family) when it saves them
  const em = Object.fromEntries(EMERGENCY_KEYS.map((k) => [k, String(dyn[k] ?? '').trim()]))
  return {
    policyType: p?.policyType || '', company: p?.company || '', policyNumber: p?.policyNumber || '', policyName: p?.policyName || '',
    insuredMember: p?.insuredMember || '', memberId: p?.memberId || '', sumAssured: Number(p?.sumAssured || ''), nominee: p?.nominee || '',
    premium: Number(p?.premium || '') || 0, premiumFrequency: p?.premiumFrequency || 'Annual', status: p?.status || 'Active', notes: p?.notes || '',
    ...top,
    dynamicFields: { ...dyn, ...em, ...(more || {}) },
  }
}
