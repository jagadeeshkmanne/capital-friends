// @vitest-environment jsdom
// A detail filled in from "Finish your family's plan" must save the same policy the Insurance form saves, with only that
// detail different: the server writes the whole row, so anything missed here would be wiped from the policy.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, fireEvent, cleanup } from '@testing-library/react'
import { policyRecord } from './policyRecord'

const members = [{ memberId: 'M1', memberName: 'Ravi Verma', relationship: 'Self' }, { memberId: 'M2', memberName: 'Ananya Verma', relationship: 'Spouse' }]
vi.mock('../context/DataContext', () => ({ useData: () => ({ activeMembers: members, members, settings: {} }) }))
// the form's Documents section (the folder and who can add to it)
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { email: 'ravi@x.in' } }) }))
vi.mock('../context/ToastContext', () => ({ useToast: () => ({ showToast() {}, showBlockUI() {}, hideBlockUI() {} }) }))
vi.mock('../context/ConfirmContext', () => ({ useConfirm: () => async () => true }))
vi.mock('../context/MaskContext', () => ({ useMask: () => ({ mv: (v) => v, masked: false }) }))
const { default: InsuranceForm } = await import('../components/forms/InsuranceForm')

afterEach(cleanup)

/** what the Insurance form saves for p when Update is pressed with nothing changed */
async function formSaves(p) {
  let saved = null
  const { getAllByRole } = render(<InsuranceForm initial={p} onSave={async (d) => { saved = d }} onCancel={() => {}} />)
  for (const b of getAllByRole('button', { name: 'Update' })) fireEvent.click(b)
  await new Promise((r) => setTimeout(r, 0))
  return saved
}

const POLICIES = [
  { policyId: 'P1', policyType: 'Term Life', company: 'HDFC Life', policyNumber: 'T-1', policyName: 'Click 2 Protect', insuredMember: 'Ravi Verma', memberId: 'M1',
    sumAssured: 20000000, nominee: 'M2', premium: 18000, premiumFrequency: 'Annual', status: 'Active', notes: 'Online',
    dynamicFields: { premium: 18000, premiumFrequency: 'Annual', agentName: ' Suresh ', helpline: '1800 266 9777', riders: 'ADB', startDate: '2021-04-01' } },
  { policyId: 'P2', policyType: 'Health', company: 'Niva Bupa', policyName: 'ReAssure', insuredMember: 'Ravi Verma', memberId: 'M1', sumAssured: 1500000,
    status: 'Active', dynamicFields: {} },
  // an older policy: no premium frequency, no notes, no number
  { policyId: 'P3', policyType: 'Life Insurance', company: 'LIC', policyName: 'Jeevan Anand', insuredMember: 'Ananya Verma', memberId: 'M2', sumAssured: 500000, premium: 12000 },
  // the office's group health cover
  { policyId: 'P4', policyType: 'Health', company: 'ICICI Lombard', policyName: 'Group Mediclaim', insuredMember: 'Ravi Verma', memberId: 'M1', sumAssured: 500000,
    status: 'Active', dynamicFields: { employer: 'yes', helpline: '1800 2666' } },
]

/** without what the form asks on every health policy: its kind and whom it covers (a policy added before has neither) */
const plain = (r) => { const d = { ...r.dynamicFields }; delete d.healthKind; delete d.covers; return { ...r, dynamicFields: d } }

describe('A policy detail filled in from the plan', () => {
  it('saves exactly what the Insurance form saves when nothing is changed', async () => {
    for (const p of POLICIES) expect(policyRecord(p)).toEqual(plain(await formSaves(p)))
    expect((await formSaves(POLICIES[1])).dynamicFields).toMatchObject({ healthKind: 'base', covers: ['M1'] })
  })
  it('changes only that detail, and keeps everything else on the policy', () => {
    const p = POLICIES[0], before = policyRecord(p)
    const prem = policyRecord(p, { premium: 24000, premiumFrequency: 'Monthly' })
    expect({ ...prem, premium: before.premium, premiumFrequency: before.premiumFrequency }).toEqual(before)
    const help = policyRecord(p, { dynamicFields: { helpline: '1800 000 2222' } })
    expect(help.dynamicFields).toEqual({ ...before.dynamicFields, helpline: '1800 000 2222' })
    expect(help.dynamicFields.riders).toBe('ADB')
    expect(policyRecord(p, { nominee: 'M1' }).nominee).toBe('M1')
    const whose = policyRecord(POLICIES[1], { memberId: 'M2', insuredMember: 'Ananya Verma' })
    expect([whose.memberId, whose.insuredMember, whose.sumAssured, whose.company]).toEqual(['M2', 'Ananya Verma', 1500000, 'Niva Bupa'])
  })
  it('a cover from the office: ticked on the form, kept by a detail filled in from the plan', async () => {
    // ticking it saves it on the policy, with nothing else changed
    let saved = null
    const v = render(<InsuranceForm initial={POLICIES[1]} onSave={async (d) => { saved = d }} onCancel={() => {}} />)
    fireEvent.click(v.getByLabelText('From my office (my employer’s group cover)'))
    for (const b of v.getAllByRole('button', { name: 'Update' })) fireEvent.click(b)
    await new Promise((r) => setTimeout(r, 0))
    expect(saved.dynamicFields.employer).toBe('yes')
    saved = plain(saved)
    expect({ ...saved, dynamicFields: { ...saved.dynamicFields, employer: undefined } }).toEqual({ ...policyRecord(POLICIES[1]), dynamicFields: { ...policyRecord(POLICIES[1]).dynamicFields, employer: undefined } })
    cleanup()
    // shown ticked, and unticking it saves that too
    const w = render(<InsuranceForm initial={POLICIES[3]} onSave={async (d) => { saved = d }} onCancel={() => {}} />)
    expect(w.getByLabelText('From my office (my employer’s group cover)').checked).toBe(true)
    fireEvent.click(w.getByLabelText('From my office (my employer’s group cover)'))
    for (const b of w.getAllByRole('button', { name: 'Update' })) fireEvent.click(b)
    await new Promise((r) => setTimeout(r, 0))
    expect(saved.dynamicFields.employer).toBe('')
    // a detail filled in from the plan keeps it
    expect(policyRecord(POLICIES[3], { premium: 0 }).dynamicFields.employer).toBe('yes')
    cleanup()
    // not asked for a motor policy
    const m = render(<InsuranceForm initial={{ ...POLICIES[1], policyType: 'Motor' }} onSave={async () => {}} onCancel={() => {}} />)
    expect(m.queryByLabelText('From my office (my employer’s group cover)')).toBeNull()
  })

  it('reads details kept as text', () => {
    const p = { ...POLICIES[0], dynamicFields: JSON.stringify(POLICIES[0].dynamicFields) }
    expect(policyRecord(p).dynamicFields.riders).toBe('ADB')
    expect(policyRecord(p).dynamicFields.agentName).toBe('Suresh')
  })
})
