// "Keep your details up to date": what the plans still need, from each part of the app
import { describe, it, expect } from 'vitest'
import { planChecks, planCheck, areaCounts, summarize, progressOf, tabOf } from './planChecks'

const now = new Date(2026, 11, 15)
const members = [{ memberId: 'M1', memberName: 'Ravi Verma', relationship: 'Self' }, { memberId: 'M2', memberName: 'Ananya Verma', relationship: 'Spouse', email: 'ananya@x.in', includeInEmailReports: 'Yes' }]
const budget = { income: [{ id: 'in1', kind: 'salary', member: 'M1', amount: 1, checked: '2026-11-01' }], expenses: [{ id: 'ex1', kind: 'groceries', amount: 1, checked: '2026-01-01' }] }
const loans = [{ liabilityId: 'L1', liabilityType: 'Home Loan', lenderName: 'SBI', outstandingBalance: 3150000, emiAmount: 38500, interestRate: 8.4, status: 'Active', lastUpdated: '2026-11-20' },
  { liabilityId: 'L2', liabilityType: 'Car Loan', lenderName: 'HDFC', outstandingBalance: 400000, emiAmount: 0, interestRate: 0, status: 'Active' }]
const policies = [{ policyId: 'P1', policyType: 'Term Life', company: 'HDFC Life', memberId: 'M1', status: 'Active', nominee: '', premium: 14000, dynamicFields: { helpline: '1800' } },
  { policyId: 'P2', policyType: 'Health', company: 'Niva Bupa', memberId: 'M1', status: 'Active', premium: 22000, dynamicFields: '{}' }]
const other = [{ investmentId: 'O1', investmentName: 'PPF – Ananya', investmentType: 'PPF', status: 'Active', currentValue: 100, lastUpdated: '2026-01-02' },
  { investmentId: 'O2', investmentName: 'Gold', investmentType: 'Physical Gold', status: 'Active', currentValue: 100, lastUpdated: '2026-12-01', dynamicFields: { weightGrams: 10 } }]

describe('Keep your details up to date', () => {
  it('lists what each part still needs, numbers first', () => {
    const items = planChecks({ budget, retireYear: 2046, loans, policies, otherInvList: other, members, safety: { loans: { L1: { cover: 'no' } }, where: { O2: 'Bank locker' } }, now })
    const keys = items.map((it) => it.key)
    expect(keys).toEqual(['budget:check', 'loan:L2:rate', 'ins:P2:help', 'ins:P1:nominee', 'oi:stale', 'safe:cover:L2', 'safe:where:O1', 'safe:contacts', 'safe:docs', 'safe:knows:property', 'safe:iam'])
    expect(items.find((it) => it.key === 'budget:check').detail).toBe('1 amount not checked in 6 months')
    expect(items.find((it) => it.key === 'safe:where:O1').title).toBe('Where is PPF – Ananya?')
    expect(areaCounts(items)).toEqual({ budget: 1, loans: 1, insurance: 2, other: 1, safety: 6 })
    // each item is grouped by the hard day it is for
    expect(Object.fromEntries(items.map((it) => [it.key, it.group]))).toEqual({ 'budget:check': 'inc', 'loan:L2:rate': 'numbers', 'ins:P2:help': 'hosp', 'ins:P1:nominee': 'term',
      'oi:stale': 'numbers', 'safe:cover:L2': 'term', 'safe:where:O1': 'find', 'safe:contacts': 'find', 'safe:docs': 'find', 'safe:knows:property': 'find', 'safe:iam': 'find' })
    // a form opened from the list says what it is for (the item's key in ?ask=)
    expect(items.find((it) => it.key === 'ins:P1:nominee').to).toBe('/accounts/insurance?edit=P1&ask=ins:P1:nominee')
    expect(items.find((it) => it.key === 'ins:P1:nominee').fix).toBe('nominee')
  })

  it('asks a new family to add income and expenses and its two covers', () => {
    const items = planChecks({ budget: { income: [], expenses: [] }, loans: [], policies: [], otherInvList: [], members, safety: {}, now })
    expect(items.map((it) => it.key).slice(0, 3)).toEqual(['budget:add', 'ins:term', 'ins:health'])
    const by = Object.fromEntries(items.map((it) => [it.key, it]))
    expect([by['ins:term'].title, by['ins:health'].title]).toEqual(['Your family needs term life insurance', 'Your family needs health insurance'])
  })

  it('shares the folder once something is in it, and stops asking when all is done', () => {
    const docs = { M1: { pan: { id: 'a' }, aadhaar: { id: 'b' } }, M2: { pan: { id: 'c' }, aadhaar: { id: 'd' } } }
    const items = planChecks({ budget: { income: [{ id: 'i', kind: 'rent', amount: 1, checked: '2026-12-01' }], expenses: [] }, loans: [], otherInvList: [], members, now,
      policies: [{ policyId: 'P1', policyType: 'Term Life', company: 'X', memberId: 'M1', nominee: 'Ananya', premium: 1, dynamicFields: { helpline: '1' } }, { policyId: 'P2', policyType: 'Health', company: 'Y', memberId: 'M2', premium: 1, dynamicFields: { helpline: '2' } }],
      safety: { contacts: [{ name: 'K' }], folder: { id: 'F', shared: [] }, docs: { ...docs, family: { 'pol:P1': { id: 'e' }, 'pol:P2': { id: 'f' }, 'card:P2': { id: 'g' } } }, iam: 'yes' } })
    expect(items.map((it) => it.key)).toEqual(['safe:share'])
  })

  it('names what is missing in a few words', () => {
    expect(summarize(['Aadhaar', 'Aadhaar', 'Aadhaar', 'SBI sanction letter'])).toBe('3 Aadhaar cards, SBI sanction letter')
    expect(summarize(['Birth certificate', 'Birth certificate'])).toBe('2 birth certificates')
    expect(summarize(['A', 'B', 'C', 'D'])).toBe('A, B, C and more')
  })

  it('asks about goals set below what the family spends, low health cover, and term life like Action Items', () => {
    const goals = [{ goalId: 'G1', goalType: 'Emergency Fund', targetAmount: 600000, emergencyMonths: 6 }, { goalId: 'G2', goalType: 'Retirement', monthlyExpenses: 50000 }]
    const items = planChecks({ budget, retireYear: 2046, totals: { out: 125525, after: 65233 }, goals, loans: [], otherInvList: [], members, safety: {}, now,
      policies: [{ policyId: 'E1', policyType: 'Life Insurance', company: 'LIC', memberId: 'M1', nominee: 'Ananya', premium: 1, dynamicFields: { helpline: '1' } }, { policyId: 'H1', policyType: 'Health', company: 'Star', memberId: 'M1', premium: 1, sumAssured: 300000, dynamicFields: { helpline: '2' } }] })
    const by = Object.fromEntries(items.map((it) => [it.key, it]))
    expect(by['goal:ef-size'].title).toBe('Raise the emergency fund goal to ₹7.53 L')
    expect(by['goal:ef-size'].detail).toBe('It is ₹6.00 L. 6 months of what the home spends is ₹7.53 L, EMIs and premiums included')
    expect(by['goal:ret-size'].title).toBe('Your retirement goal plans ₹50,000 a month')
    expect(by['goal:ret-size'].detail).toBe('In today’s money. What you will still spend after retiring comes to ₹65,233 a month')
    expect(by['ins:term:M1'].title).toBe('Ravi has no term cover')   // an endowment alone: still asks for term life
    expect(by['ins:health-low'].title).toBe('Health cover is ₹3.00 L')
    // a goal set at or above what the budget says is the family's choice: not asked
    const fine = planChecks({ budget, totals: { out: 100000, after: 60000 }, goals: [{ goalType: 'Emergency Fund', targetAmount: 600000, emergencyMonths: 6 }, { goalType: 'Retirement', monthlyExpenses: 75000 }], loans: [], policies: [], otherInvList: [], members, safety: {}, now })
    expect(fine.some((it) => it.area === 'goals')).toBe(false)
  })

  it('does not ask a credit card for an EMI, or a loan from family for an EMI or a rate', () => {
    const items = planChecks({ budget, loans: [
      { liabilityId: 'C', liabilityType: 'Credit Card', lenderName: 'HDFC', outstandingBalance: 50000, emiAmount: 0, interestRate: 40, status: 'Active', lastUpdated: '2026-12-01' },
      { liabilityId: 'F', liabilityType: 'Other', lenderName: 'Kiran', outstandingBalance: 100000, emiAmount: 0, interestRate: 0, status: 'Active', lastUpdated: '2026-12-01' },
      { liabilityId: 'P', liabilityType: 'Personal Loan', lenderName: 'Axis', outstandingBalance: 100000, emiAmount: 5000, interestRate: 0, status: 'Active', lastUpdated: '2026-12-01' }],
      policies: [], otherInvList: [], members, safety: {}, now })
    const loanItems = items.filter((it) => it.area === 'loans')
    expect(loanItems.map((it) => it.title)).toEqual(['Axis personal loan: add its rate'])
    // borrowed from family or friends: its own form asks how it is paid back; never asked for an EMI, a rate or its cover
    const fam = planChecks({ budget, loans: [{ liabilityId: 'FL', liabilityType: 'From family or friend', lenderName: 'Uncle Mohan', outstandingBalance: 300000, emiAmount: 0, interestRate: 0,
      status: 'Active', lastUpdated: '2025-01-01', dynamicFields: { amount: 300000, givenOn: '2025-01-01' } }], policies: [], otherInvList: [], members, safety: {}, now })
    expect(fam.filter((it) => it.area === 'loans' || /FL/.test(it.key))).toEqual([])
    // a no-cost EMI: answered right in the list ("It has no interest"), then never asked again
    expect(loanItems[0].fix).toBe('zero')
    const again = planChecks({ budget, loans: [{ liabilityId: 'P', liabilityType: 'Personal Loan', lenderName: 'Axis', outstandingBalance: 100000, emiAmount: 5000, interestRate: 0, status: 'Active', lastUpdated: '2026-12-01' }],
      policies: [], otherInvList: [], members, safety: { loans: { P: { zero: 'yes' } } }, now })
    expect(again.filter((it) => it.area === 'loans')).toEqual([])
    // a credit card and money from family have no loan cover of their own to ask about
    expect(items.filter((it) => /^safe:cover:/.test(it.key)).map((it) => it.key)).toEqual(['safe:cover:P'])
  })

  it('asks for term life only with income from work, and checks every retirement goal together', () => {
    const pension = { income: [{ id: 'in1', kind: 'pension', amount: 60000, checked: '2026-12-01' }], expenses: [{ id: 'e1', kind: 'groceries', amount: 50000, checked: '2026-12-01' }] }
    expect(planChecks({ budget: pension, loans: [], policies: [], otherInvList: [], members, safety: {}, now }).map((it) => it.key).filter((k) => k.startsWith('ins:term'))).toEqual([])
    expect(planChecks({ budget, loans: [], policies: [], otherInvList: [], members, safety: {}, now }).map((it) => it.key)).toContain('ins:term:M1')
    const goals = [{ goalType: 'Retirement', familyMemberId: 'M1', monthlyExpenses: 40000 }, { goalType: 'Retirement', familyMemberId: 'M2', monthlyExpenses: 40000 }]
    const ask = (after) => planChecks({ budget, totals: { out: 0, after }, goals, loans: [], policies: [], otherInvList: [], members, safety: {}, now }).filter((it) => it.key === 'goal:ret-size')
    expect(ask(62733)).toEqual([])                      // ₹80,000 together is more than ₹62,733
    expect(ask(100000).map((it) => it.title)).toEqual(['Your retirement goals plan ₹80,000 a month together'])
  })

  it('asks only the person whose Drive holds the folder to upload, share and pass it on', () => {
    const safety = { folder: { id: 'F1', owner: 'ravi@x.in', shared: [] } }
    const keys = (me) => planChecks({ budget, loans: [], policies: [], otherInvList: [], members, safety, me, now }).map((it) => it.key)
    expect(keys('ravi@x.in')).toEqual(expect.arrayContaining(['safe:docs', 'safe:iam']))
    expect(keys('ananya@x.in').filter((k) => /^safe:(docs|share|iam)$/.test(k))).toEqual([])
    // the folder still open to someone no longer in Members: asked, so they can be taken off
    const gone = [...members.slice(0, 1), { ...members[1], status: 'Inactive' }]
    const its = planChecks({ budget, loans: [], policies: [], otherInvList: [], members: gone, safety: { folder: { id: 'F1', owner: 'ravi@x.in', shared: ['M2'] } }, me: 'ravi@x.in', now })
    expect(its.find((it) => it.key === 'safe:unshare')?.title).toBe('The documents folder still opens for Ananya')
  })

  it('says how many of each are missing, in plain words', () => {
    expect(summarize(['HDFC Life term policy', 'HDFC Life term policy', 'SBI sanction letter', 'SBI sanction letter'])).toBe('2 HDFC Life term policies, 2 SBI sanction letters')
    expect(summarize(['Aadhaar', 'Aadhaar', 'Birth certificate', 'Birth certificate'])).toBe('2 Aadhaar cards, 2 birth certificates')
  })
})

describe('Keep your details up to date: each earner, premiums, whose cover, FD dates, family emails', () => {
  const two = { income: [{ id: 'a', kind: 'salary', member: 'M1', amount: 1, checked: '2026-12-01' }, { id: 'b', kind: 'salary', member: 'M2', amount: 1, checked: '2026-12-01' }], expenses: [] }
  const keys = (o) => planChecks({ loans: [], otherInvList: [], members, safety: {}, now, ...o }).map((it) => it.key)
  it("asks each earner for their own term cover: a policy on one person does not pay when the other passes away", () => {
    const items = planChecks({ budget: two, loans: [], otherInvList: [], members, safety: {}, now, policies })
    const t = items.filter((it) => it.key.startsWith('ins:term'))
    expect(t.map((it) => it.key)).toEqual(['ins:term:M2'])
    expect(t[0].title).toBe('Ananya has no term cover')
    expect([t[0].tab, t[0].who, t[0].also.to]).toEqual(['term', 'M2', '/accounts/insurance'])
    // income that does not say whose, and no term policy at all: the old question
    expect(keys({ budget: { income: [{ id: 'c', kind: 'salary', amount: 1, checked: '2026-12-01' }], expenses: [] }, policies: [] })).toContain('ins:term')
    // a removed member's salary is not asked about
    expect(keys({ budget: two, policies, members: [members[0], { ...members[1], status: 'Inactive' }] }).filter((k) => k.startsWith('ins:term'))).toEqual([])
  })
  it('asks for a missing premium, unless there is none to pay', () => {
    const pol = [{ policyId: 'G1', policyType: 'Health', company: 'Employer group', memberId: 'M1', sumAssured: 500000, dynamicFields: { helpline: '1' } }]
    const it1 = planChecks({ budget: two, loans: [], otherInvList: [], members, safety: {}, now, policies: pol }).find((it) => it.key === 'ins:G1:premium')
    expect(it1.title).toBe('How much is the Employer group premium?')
    expect(it1.fix).toBe('premium')
    expect(keys({ budget: two, policies: pol, safety: { pol: { G1: { free: 'yes' } } } })).not.toContain('ins:G1:premium')
  })
  it('asks whose a policy is when no member is picked (an older policy with the name typed in is matched)', () => {
    const pol = [{ policyId: 'A', policyType: 'Health', company: 'A', insuredMember: 'Ananya Verma', premium: 1, dynamicFields: { helpline: '1' } },
      { policyId: 'B', policyType: 'Health', company: 'B', insuredMember: 'Someone', premium: 1, dynamicFields: { helpline: '1' } }]
    const k = keys({ budget: two, policies: pol })
    expect(k).not.toContain('ins:A:who')
    expect(k).toContain('ins:B:who')
  })
  it("asks for an FD's maturity date (not for one sold or matured)", () => {
    const fds = [{ investmentId: 'F1', investmentName: 'SBI FD', investmentType: 'Fixed Deposit', status: 'Active', currentValue: 100, lastUpdated: '2026-12-01' },
      { investmentId: 'F2', investmentName: 'HDFC FD', investmentType: 'Fixed Deposit', status: 'Active', currentValue: 100, lastUpdated: '2026-12-01', dynamicFields: '{"maturityDate":"2027-03-01"}' },
      { investmentId: 'F3', investmentName: 'Old FD', investmentType: 'Fixed Deposit', status: 'Matured', currentValue: 100, lastUpdated: '2026-12-01' }]
    const k = keys({ budget: two, policies, otherInvList: fds })
    expect(k.filter((x) => x.endsWith(':maturity'))).toEqual(['oi:F1:maturity'])
  })
  it('asks for the spouse to get the family emails', () => {
    const noMail = [members[0], { ...members[1], email: '' }], off = [members[0], { ...members[1], includeInEmailReports: 'No' }]
    const one = (m) => planChecks({ budget: two, loans: [], otherInvList: [], members: m, safety: {}, now, policies }).find((it) => it.area === 'family')
    expect(one(noMail).title).toBe('Add Ananya’s email')
    expect(one(noMail).detail).toMatch(/^The monthly family email and this plan reach them/)
    expect(one(off).title).toBe('Send the family emails to Ananya')
    expect(one(off).detail).toMatch(/^Tick Include in email reports/)
    expect(one(members)).toBeUndefined()
    expect(one([members[0], { ...members[1], includeInEmailReports: true }])).toBeUndefined()
  })
})

describe('Covers from the office: they end when the job ends', () => {
  const off = (p) => ({ ...p, dynamicFields: { ...(p.dynamicFields || {}), employer: 'yes' } })
  const term = { policyId: 'T1', policyType: 'Term Life', company: 'ICICI Pru', memberId: 'M1', status: 'Active', nominee: 'M2', premium: 14000, dynamicFields: { helpline: '1' } }
  const health = { policyId: 'H1', policyType: 'Health', company: 'Star', memberId: 'M1', status: 'Active', sumAssured: 1500000, premium: 22000, dynamicFields: { helpline: '1' } }
  const run = (pols, b = budget) => Object.fromEntries(planChecks({ budget: b, retireYear: 2046, loans: [], policies: pols, otherInvList: [], members, safety: {}, now }).map((it) => [it.key, it]))

  it('an earner whose only term cover is from the office is asked for one of their own', () => {
    const by = run([off(term), health])
    expect(by['ins:term-office:M1'].title).toBe('Ravi’s term cover is only from the office')
    expect(by['ins:term-office:M1'].detail).toBe('It ends when Ravi changes or leaves the job. A term policy of Ravi’s own keeps the family covered till retirement')
    expect(by['ins:term-office:M1'].to).toBe('/accounts/insurance')
    expect(by['ins:term:M1']).toBeUndefined()
    // with a policy of their own as well: nothing to ask
    expect(run([off(term), { ...term, policyId: 'T2' }, health])['ins:term-office:M1']).toBeUndefined()
  })

  it('health cover only from the office is asked for a family floater of its own', () => {
    const by = run([term, off(health)])
    expect(by['ins:health-office'].title).toBe('Your health cover is only from the office')
    expect(by['ins:health-office'].group).toBe('hosp')
    expect(run([term, off(health), { ...health, policyId: 'H2' }])['ins:health-office']).toBeUndefined()
  })

  it('before Income & expenses is filled in: an office-only term cover is still flagged', () => {
    const by = run([off(term), health], { income: [], expenses: [] })
    expect(by['ins:term-office'].title).toBe('Your term cover is only from the office')
  })

  it('an office policy has no premium of the family’s own to ask for', () => {
    const by = run([term, off({ ...health, premium: 0 })])
    expect(by['ins:H1:premium']).toBeUndefined()
    expect(run([term, { ...health, premium: 0 }])['ins:H1:premium']).toBeTruthy()
  })
})

describe('Each Safety plan tab’s own items', () => {
  it('every item is on one tab: hospital, income stops, term cover, money or documents', () => {
    const home = [{ liabilityId: 'H', liabilityType: 'Home Loan', lenderName: 'HDFC', familyMemberId: 'M1', outstandingBalance: 100, emiAmount: 10, interestRate: 8, status: 'Active', lastUpdated: '2026-12-01' }]
    const items = planChecks({ budget, retireYear: 2046, totals: { out: 80000, after: 40000 }, goals: [{ goalId: 'G1', goalType: 'Emergency Fund', targetAmount: 100000, emergencyMonths: 6 }],
      loans: [...loans, ...home], policies: [...policies, { policyId: 'P3', policyType: 'Health', company: 'Star', memberId: 'M2', status: 'Active' }], otherInvList: other, members, safety: {}, now })
    const kind = (id) => [...policies, { policyId: 'P3', policyType: 'Health' }].find((p) => p.policyId === id)?.policyType
    const by = Object.fromEntries(items.map((it) => [it.key, tabOf(it, kind)]))
    expect(by).toMatchObject({ 'budget:check': 'inc', 'goal:ef-size': 'inc', 'loan:L2:rate': 'money', 'oi:stale': 'money', 'safe:where:O1': 'money', 'safe:where:O2': 'money',
      'ins:P3:premium': 'hosp', 'ins:P2:help': 'hosp', 'ins:P1:nominee': 'term', 'safe:cover:L2': 'term', 'safe:contacts': 'hosp', 'safe:docs': 'docs', 'safe:knows:property': 'docs', 'safe:iam': 'docs' })
    expect(items.every((it) => ['hosp', 'inc', 'term', 'money', 'docs'].includes(tabOf(it, kind)))).toBe(true)
  })
})

describe('Finish your family’s plan: how far along it is', () => {
  it('counts what is already in, so the list can say how much is done', () => {
    const { items, done } = planCheck({ budget, retireYear: 2046, loans, policies, otherInvList: other, members, now,
      safety: { loans: { L1: { cover: 'no' } }, where: { O2: 'Bank locker' }, contacts: [{ name: 'Kiran' }] } })
    const labels = [...new Set(done.map((d) => d.label))]
    expect(labels).toEqual(expect.arrayContaining(['loan rates and EMIs', 'health cover', 'premiums', 'claim helplines', 'loan covers', 'where things are kept', 'emergency contacts']))
    const p = progressOf(items, done)
    expect(p.pct).toBe(Math.round((done.length / (done.length + items.length)) * 100))
    expect(progressOf([], []).pct).toBe(100)
  })
})

describe('Finish your family’s plan: fair questions', () => {
  const goals = [{ goalId: 'G1', goalType: 'Emergency Fund', targetAmount: 100000, emergencyMonths: 6 }, { goalId: 'G2', goalType: 'Retirement', monthlyExpenses: 50000 }]
  const emi = [{ key: 'emi:L1', group: 'emi', month: 65000, after: 65000 }]
  it('does not size the goals against EMIs alone: it waits for the family’s spending', () => {
    // nothing in Income & expenses: what "carries on" would be just the home loan's EMI
    const none = planChecks({ budget: { income: [], expenses: [] }, totals: { out: 65000, after: 65000 }, auto: emi, goals, loans: [], policies: [], otherInvList: [], members, safety: {}, now })
    expect(none.filter((it) => it.area === 'goals')).toEqual([])
    // once the spending is in, the EMI that runs past retiring is named in the reason
    const some = planChecks({ budget, totals: { out: 125000, after: 95000 }, auto: emi, goals, loans: [], policies: [], otherInvList: [], members, safety: {}, now })
    expect(some.find((it) => it.key === 'goal:ret-size').detail).toBe('In today’s money. What you will still spend after retiring comes to ₹95,000 a month, ₹65,000 of it EMIs that run past your retirement')
  })
  it('never asks where gold is kept: only that the family knows', () => {
    const gold = [{ investmentId: 'G', investmentName: 'Ornaments', investmentType: 'Physical Gold', status: 'Active', currentValue: 100, lastUpdated: '2026-12-01' }]
    const it1 = planChecks({ budget, loans: [], policies: [], otherInvList: gold, members, safety: {}, now }).find((it) => it.key === 'safe:where:G')
    expect([it1.title, it1.fix]).toEqual(['Does your family know where Ornaments is kept?', 'knows'])
    expect(planChecks({ budget, loans: [], policies: [], otherInvList: gold, members, safety: { knows: { G: 'yes' } }, now }).some((it) => it.key === 'safe:where:G')).toBe(false)
    // a PPF's bank: asked (needed to claim it), or answered as known
    const ppf = [{ investmentId: 'P', investmentName: 'PPF', investmentType: 'PPF', status: 'Active', currentValue: 100, lastUpdated: '2026-12-01' }]
    expect(planChecks({ budget, loans: [], policies: [], otherInvList: ppf, members, safety: {}, now }).find((it) => it.key === 'safe:where:P').fix).toBe('where')
    expect(planChecks({ budget, loans: [], policies: [], otherInvList: ppf, members, safety: { knows: { P: 'yes' } }, now }).some((it) => it.key === 'safe:where:P')).toBe(false)
  })
  it('the property papers: asks for a soft copy, and on its own whether the family knows where the originals are', () => {
    const home = [{ liabilityId: 'H', liabilityType: 'Home Loan', lenderName: 'HDFC', familyMemberId: 'M1', outstandingBalance: 100, emiAmount: 10, interestRate: 8, status: 'Active', lastUpdated: '2026-12-01' }]
    const keys = (safety) => planChecks({ budget, loans: home, policies: [], otherInvList: [], members, safety, now })
    const a = keys({})
    expect(a.find((it) => it.key === 'safe:knows:property')).toMatchObject({ fix: 'knows', id: 'property', title: 'Does your family know where the original property papers are?' })
    const n = (list) => Number(list.find((it) => it.key === 'safe:docs').title.match(/\d+/)[0])
    const copied = keys({ docs: { family: { property: { id: 'f' } } } })
    expect(n(copied)).toBe(n(a) - 1)   // the soft copy is one of the papers to upload
    expect(copied.some((it) => it.key === 'safe:knows:property')).toBe(true)   // and the originals are still asked about
    // knowing where the originals are is not the soft copy
    const known = keys({ knows: { property: 'yes' } })
    expect(known.some((it) => it.key === 'safe:knows:property')).toBe(false)
    expect(n(known)).toBe(n(a))
  })
})
