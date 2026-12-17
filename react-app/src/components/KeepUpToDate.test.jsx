// @vitest-environment jsdom
// Action required (the Safety plan's first tab): every answer given in the table saves the right thing, in the right
// place, and nothing else is lost. Answers that only the family knows go into the plan (Settings › SafetyPlan); a
// policy's premium, helpline, nominee or member go onto the policy itself (Insurance), as its own form would save it.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

const D = vi.hoisted(() => ({ data: null, toasts: [] }))
vi.mock('../context/DataContext', () => ({ useData: () => D.data }))
vi.mock('../context/MaskContext', () => ({ useMask: () => ({ mv: (v) => v, masked: false }) }))
vi.mock('../context/ToastContext', () => ({ useToast: () => ({ showToast: (m, t) => D.toasts.push([m, t || 'ok']), showBlockUI() {}, hideBlockUI() {} }) }))
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { email: 'ravi@x.in' }, isOwner: true }) }))

const { FinishList, FinishRows } = await import('./KeepUpToDate')
const { planCheck } = await import('../utils/planChecks')
const { policyRecord } = await import('../utils/policyRecord')
const { readSafety, safetyValue } = await import('../utils/safetyPlan')

const now = new Date(2026, 11, 16)
const members = [{ memberId: 'M1', memberName: 'Ravi Verma', relationship: 'Self', email: 'ravi@x.in', includeInEmailReports: 'Yes' },
  { memberId: 'M2', memberName: 'Ananya Verma', relationship: 'Spouse', email: 'ananya@x.in', includeInEmailReports: 'Yes' }]
const budget = { income: [{ id: 'i1', kind: 'salary', member: 'M1', amount: 150000, checked: '2026-12-01' }, { id: 'i2', kind: 'salary', member: 'M2', amount: 90000, checked: '2026-12-01' }],
  expenses: [{ id: 'e1', kind: 'groceries', amount: 20000, checked: '2026-12-01' }] }
const policies = () => [
  { policyId: 'P1', policyType: 'Term Life', company: 'HDFC Life', policyName: 'Click 2 Protect', insuredMember: 'Ravi Verma', memberId: 'M1', sumAssured: 20000000, nominee: '',
    premium: 18000, premiumFrequency: 'Annual', status: 'Active', notes: 'Online', dynamicFields: { agentName: 'Suresh', riders: 'ADB' } },
  { policyId: 'P2', policyType: 'Health', company: 'Niva Bupa', policyName: 'ReAssure', insuredMember: 'Ravi Verma', memberId: 'M1', sumAssured: 1500000, status: 'Active',
    dynamicFields: { helpline: '1800 000 2222' } },
  { policyId: 'P3', policyType: 'Health', company: 'Star', policyName: 'Family Optima', insuredMember: 'Someone', memberId: '', sumAssured: 700000, premium: 9000,
    status: 'Active', dynamicFields: { helpline: '1800 425 2255' } },
  // Ananya's: an endowment, so she has no term cover of her own
  { policyId: 'P4', policyType: 'Life Insurance', company: 'LIC', policyName: 'Jeevan Anand', insuredMember: 'Ananya Verma', memberId: 'M2', sumAssured: 10000000, nominee: 'M1',
    premium: 12000, status: 'Active', dynamicFields: { helpline: '022 6827 6827' } },
]
const loans = [{ liabilityId: 'L1', liabilityType: 'Home Loan', lenderName: 'SBI', familyMemberId: 'M1', outstandingBalance: 3150000, emiAmount: 38500, interestRate: 8.4, status: 'Active', lastUpdated: '2026-12-01' },
  { liabilityId: 'L2', liabilityType: 'Personal Loan', lenderName: 'Bajaj', familyMemberId: 'M1', outstandingBalance: 60000, emiAmount: 10000, interestRate: 0, status: 'Active', lastUpdated: '2026-12-01' }]
const others = [{ investmentId: 'O1', investmentName: 'PPF', investmentType: 'PPF', familyMemberId: 'M2', status: 'Active', currentValue: 1000000, lastUpdated: '2026-12-01' },
  { investmentId: 'O2', investmentName: 'Gold jewellery', investmentType: 'Physical Gold', familyMemberId: 'M2', status: 'Active', currentValue: 900000, lastUpdated: '2026-12-01' }]
// what the family saved before: an answer that must not be lost when another is saved
const before = { contacts: [{ id: 'c1', name: 'Kiran', who: 'Brother', phone: '98480 12345' }], loans: {}, where: {}, folder: {}, docs: {}, iam: '' }

let settings, updateSettings, updateInsurance, onTab
beforeEach(() => {
  settings = { SafetyPlan: safetyValue(before) }
  updateSettings = vi.fn(async (o) => { Object.assign(settings, o) })
  updateInsurance = vi.fn(async () => {})
  onTab = vi.fn()
  D.toasts = []
  D.data = { settings, updateSettings, insurancePolicies: policies(), updateInsurance, activeMembers: members, members }
})
afterEach(cleanup)

/** the open items for this data, and the table showing them (routes: where an item's page would open) */
function show(extra = {}) {
  const { items, done } = planCheck({ budget, totals: { out: 80000, after: 40000 }, goals: [], loans, policies: D.data.insurancePolicies, otherInvList: others,
    members, safety: readSafety(settings), me: 'ravi@x.in', now, ...extra })
  render(<MemoryRouter initialEntries={['/accounts/safety']}><Routes>
    <Route path="/accounts/safety" element={<FinishList items={items} done={done} onTab={onTab} />} />
    <Route path="/goals" element={<p>GOALS PAGE</p>} /><Route path="/accounts/insurance" element={<p>INSURANCE PAGE</p>} /><Route path="/accounts/loans" element={<p>LOANS PAGE</p>} />
  </Routes></MemoryRouter>)
  return items
}
const row = (text) => screen.getByText(text).closest('.fl-it')
const saved = () => readSafety(settings)
const lastPlanSave = () => JSON.parse(updateSettings.mock.calls.at(-1)[0].SafetyPlan)

describe('Action required: every row looks the same', () => {
  it('like Documents: what is needed (why under it), the page it is kept on, and one button', () => {
    const items = show()
    const rows = [...document.querySelectorAll('.fl-it')]
    expect(rows.length).toBe(items.length)
    expect([...document.querySelectorAll('.fl-th [role="columnheader"]')].map((h) => h.textContent)).toEqual(['What’s needed', 'Saved in'])
    for (const r of rows) {
      expect(r.querySelector('.fl-tx b')?.textContent).toBeTruthy()
      expect(r.querySelector('.fl-pl')?.textContent).toBeTruthy()
      const buttons = [...r.querySelectorAll('button')]
      expect(buttons.length).toBe(1)
      expect(buttons[0].className).toBe('fl-b pri')
      expect(r.querySelector('input, select')).toBeNull()   // boxes open only when asked for
    }
    expect(within(row('How much is the Niva Bupa premium?')).getByText('Insurance')).toBeTruthy()
    expect(within(row('Does the SBI home loan have its own insurance?')).getByText('Safety plan')).toBeTruthy()
  })
})

describe('A tab’s own items, on top of it', () => {
  it('the same rows, answered right there', async () => {
    const { items } = planCheck({ budget, totals: { out: 80000, after: 40000 }, goals: [], loans, policies: D.data.insurancePolicies, otherInvList: others, members, safety: readSafety(settings), me: 'ravi@x.in', now })
    const mine = items.filter((it) => it.key.startsWith('safe:cover:'))
    render(<MemoryRouter initialEntries={['/accounts/safety?tab=term']}><Routes><Route path="/accounts/safety" element={<FinishRows items={mine} onTab={onTab} />} /></Routes></MemoryRouter>)
    expect(screen.getByText('To add here')).toBeTruthy()
    expect(document.querySelectorAll('.fl-it').length).toBe(mine.length)
    fireEvent.click(within(row('Does the SBI home loan have its own insurance?')).getByRole('button', { name: 'Answer' }))
    fireEvent.click(within(row('Does the SBI home loan have its own insurance?')).getByRole('button', { name: 'Yes' }))
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    expect(lastPlanSave().loans.L1).toEqual({ cover: 'yes' })
  })
  it('nothing on the tab: nothing shown', () => {
    const { container } = render(<MemoryRouter><FinishRows items={[]} onTab={onTab} /></MemoryRouter>)
    expect(container.innerHTML).toBe('')
  })
})

describe('Action required: answers kept with the plan', () => {
  it('a loan’s own insurance: one tap saves it, and the rest of the plan is kept', async () => {
    show()
    const r = row('Does the SBI home loan have its own insurance?')
    fireEvent.click(within(r).getByRole('button', { name: 'Answer' }))
    fireEvent.click(within(r).getByRole('button', { name: 'No' }))
    await waitFor(() => expect(updateSettings).toHaveBeenCalledTimes(1))
    expect(lastPlanSave().loans.L1).toEqual({ cover: 'no' })
    expect(lastPlanSave().contacts).toEqual(before.contacts)
    expect(D.toasts.at(-1)).toEqual(['Saved', 'ok'])
    // and the item is no longer asked
    const { items } = planCheck({ budget, loans, policies: policies(), otherInvList: others, members, safety: saved(), now })
    expect(items.some((it) => it.key === 'safe:cover:L1')).toBe(false)
  })

  it('which bank holds the PPF: typed and saved; Save waits for an answer', async () => {
    show()
    const r = row('Where is PPF?')
    expect(within(r).queryByRole('textbox')).toBeNull()   // the box opens only when asked for
    fireEvent.click(within(r).getByRole('button', { name: 'Add' }))
    const save = within(r).getByRole('button', { name: 'Save' })
    expect(save.disabled).toBe(true)
    fireEvent.change(within(r).getByRole('textbox'), { target: { value: '  SBI, Kondapur branch ' } })
    expect(save.disabled).toBe(false)
    fireEvent.click(save)
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    expect(lastPlanSave().where).toEqual({ O1: 'SBI, Kondapur branch' })
  })

  it('Close shuts the box and saves nothing', async () => {
    show()
    const r = row('Where is PPF?')
    fireEvent.click(within(r).getByRole('button', { name: 'Add' }))
    fireEvent.change(within(r).getByRole('textbox'), { target: { value: 'SBI' } })
    fireEvent.click(within(r).getByRole('button', { name: 'Close' }))
    expect(within(r).queryByRole('textbox')).toBeNull()
    expect(updateSettings).not.toHaveBeenCalled()
    fireEvent.click(within(r).getByRole('button', { name: 'Add' }))
    expect(within(r).getByRole('textbox').value).toBe('')   // opened again: empty
  })

  it('or only that the family knows which bank it is', async () => {
    show()
    fireEvent.click(within(row('Where is PPF?')).getByRole('button', { name: 'Add' }))
    fireEvent.click(within(row('Where is PPF?')).getByRole('button', { name: 'My family knows' }))
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    expect(lastPlanSave().knows).toEqual({ O1: 'yes' })
    expect(lastPlanSave().where).toEqual({})
  })

  it('gold: never asks where it is kept, only that the family knows', async () => {
    show()
    const r = row('Does your family know where Gold jewellery is kept?')
    expect(within(r).queryByRole('textbox')).toBeNull()
    fireEvent.click(within(r).getByRole('button', { name: 'They know' }))
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    expect(lastPlanSave().knows).toEqual({ O2: 'yes' })
    expect(JSON.stringify(lastPlanSave().where)).toBe('{}')
  })

  it('the original property papers: only that the family knows where they are', async () => {
    show()
    const r = row('Does your family know where the original property papers are?')
    fireEvent.click(within(r).getByRole('button', { name: 'They know' }))
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    expect(lastPlanSave().knows).toEqual({ property: 'yes' })
    cleanup(); show()
    expect(screen.queryByText('Does your family know where the original property papers are?')).toBeNull()
  })

  it('Google’s Inactive Account Manager: “I have set it up” saves it', async () => {
    show()
    fireEvent.click(within(row('Let your family get your Google Drive')).getByRole('button', { name: 'Set up' }))
    fireEvent.click(within(row('Let your family get your Google Drive')).getByRole('button', { name: 'I have set it up' }))
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    expect(lastPlanSave().iam).toBe('yes')
  })

  it('a loan with no interest: “It has no interest (0%)” saves it, and its rate is not asked again', async () => {
    show()
    fireEvent.click(within(row('Bajaj personal loan: add its rate')).getByRole('button', { name: 'Add' }))
    fireEvent.click(within(row('Bajaj personal loan: add its rate')).getByRole('button', { name: 'It has no interest (0%)' }))
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    expect(lastPlanSave().loans.L2).toEqual({ zero: 'yes' })
    const { items } = planCheck({ budget, loans, policies: policies(), otherInvList: others, members, safety: saved(), now })
    expect(items.some((it) => it.key === 'loan:L2:rate')).toBe(false)
  })

  it('a policy with no premium to pay: saved with the plan, the policy left as it is', async () => {
    show()
    fireEvent.click(within(row('How much is the Niva Bupa premium?')).getByRole('button', { name: 'Add' }))
    fireEvent.click(within(row('How much is the Niva Bupa premium?')).getByRole('button', { name: 'No premium to pay' }))
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    expect(lastPlanSave().pol).toEqual({ P2: { free: 'yes' } })
    expect(updateInsurance).not.toHaveBeenCalled()
  })

  it('a save that fails says so, and saves nothing else', async () => {
    updateSettings.mockRejectedValueOnce(new Error('The sheet did not answer'))
    show()
    fireEvent.click(within(row('Does the SBI home loan have its own insurance?')).getByRole('button', { name: 'Answer' }))
    fireEvent.click(within(row('Does the SBI home loan have its own insurance?')).getByRole('button', { name: 'Yes' }))
    await waitFor(() => expect(D.toasts.at(-1)).toEqual(['The sheet did not answer', 'error']))
    expect(settings.SafetyPlan).toBe(safetyValue(before))
  })
})

describe('Action required: details saved on the policy, as the Insurance form saves it', () => {
  const pol = (id) => policies().find((p) => p.policyId === id)
  it('the premium and how often', async () => {
    show()
    const r = row('How much is the Niva Bupa premium?')
    fireEvent.click(within(r).getByRole('button', { name: 'Add' }))
    const save = within(r).getByRole('button', { name: 'Save' })
    expect(save.disabled).toBe(true)
    fireEvent.change(within(r).getByLabelText('Premium'), { target: { value: '1,850' } })   // only digits are kept
    fireEvent.change(within(r).getByLabelText('How often'), { target: { value: 'Monthly' } })
    fireEvent.click(save)
    await waitFor(() => expect(updateInsurance).toHaveBeenCalledTimes(1))
    expect(updateInsurance).toHaveBeenCalledWith('P2', policyRecord(pol('P2'), { premium: 1850, premiumFrequency: 'Monthly' }))
    expect(updateInsurance.mock.calls[0][1].dynamicFields.helpline).toBe('1800 000 2222')   // kept
  })

  it('the claim helpline (a full number only)', async () => {
    show()
    const r = row('Add the claim helpline for the HDFC Life policy')
    fireEvent.click(within(r).getByRole('button', { name: 'Add' }))
    const save = within(r).getByRole('button', { name: 'Save' })
    fireEvent.change(within(r).getByLabelText('Claim helpline'), { target: { value: '1800' } })
    expect(save.disabled).toBe(true)
    fireEvent.change(within(r).getByLabelText('Claim helpline'), { target: { value: '1800 266 9777' } })
    fireEvent.click(save)
    await waitFor(() => expect(updateInsurance).toHaveBeenCalled())
    const [id, rec] = updateInsurance.mock.calls[0]
    expect(id).toBe('P1')
    expect(rec).toEqual(policyRecord(pol('P1'), { dynamicFields: { helpline: '1800 266 9777' } }))
    expect([rec.dynamicFields.riders, rec.dynamicFields.agentName, rec.premium, rec.notes]).toEqual(['ADB', 'Suresh', 18000, 'Online'])
  })

  it('the nominee, picked from the family', async () => {
    show()
    const r = row('Who is the nominee on the HDFC Life policy?')
    fireEvent.click(within(r).getByRole('button', { name: 'Add' }))
    fireEvent.change(within(r).getByRole('combobox'), { target: { value: 'M2' } })
    fireEvent.click(within(r).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(updateInsurance).toHaveBeenCalled())
    expect(updateInsurance).toHaveBeenCalledWith('P1', policyRecord(pol('P1'), { nominee: 'M2' }))
  })

  it('whose cover a policy is: the member and their name', async () => {
    show()
    const r = row('Whose cover is the Star policy?')
    fireEvent.click(within(r).getByRole('button', { name: 'Add' }))
    fireEvent.change(within(r).getByRole('combobox'), { target: { value: 'M2' } })
    fireEvent.click(within(r).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(updateInsurance).toHaveBeenCalled())
    expect(updateInsurance).toHaveBeenCalledWith('P3', policyRecord(pol('P3'), { memberId: 'M2', insuredMember: 'Ananya Verma' }))
  })

  it('a policy no longer in Insurance: says so, saves nothing', async () => {
    D.data = { ...D.data, insurancePolicies: [] }
    show({ policies: policies() })
    const r = row('Who is the nominee on the HDFC Life policy?')
    fireEvent.click(within(r).getByRole('button', { name: 'Add' }))
    fireEvent.change(within(r).getByRole('combobox'), { target: { value: 'M2' } })
    fireEvent.click(within(r).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(D.toasts.at(-1)).toEqual(['That policy is no longer in Insurance', 'error']))
    expect(updateInsurance).not.toHaveBeenCalled()
  })
})

describe('Action required: buttons that open where a thing is changed', () => {
  it('“Open” on a missing term cover opens Term cover on that person’s plan', async () => {
    show()
    fireEvent.click(within(row('Ananya has no term cover')).getByRole('button', { name: 'Open' }))
    await waitFor(() => expect(onTab).toHaveBeenCalled())
    expect(onTab.mock.calls[0][0]).toBe('term')
    expect(onTab.mock.calls[0][1].who).toBe('M2')
  })
  it('the goals and a missing cover open their pages', async () => {
    show({ goals: [{ goalId: 'G1', goalType: 'Emergency Fund', targetAmount: 100000, emergencyMonths: 6 }] })
    fireEvent.click(within(row('Raise the emergency fund goal to ₹4.80 L')).getByRole('button', { name: 'Open' }))
    await waitFor(() => expect(screen.getByText('GOALS PAGE')).toBeTruthy())
    cleanup(); show({ policies: policies().filter((p) => p.policyType !== 'Health') })
    expect(within(row('Your family needs health insurance')).getByText('Insurance')).toBeTruthy()
    fireEvent.click(within(row('Your family needs health insurance')).getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(screen.getByText('INSURANCE PAGE')).toBeTruthy())
  })
})
