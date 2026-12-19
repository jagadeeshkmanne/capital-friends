// Family safety plan: what the family saves, the documents list, close or keep a loan, a term cover's order
import { describe, it, expect } from 'vitest'
import { readSafety, safetyValue, documentList, documentCounts, docLink, loanDocs, accountDocs, memberDocs, folderOf, loanChoice, loanChoices, termPlan, placeAsk, isKid, presentValue, presentValueSeries } from './safetyPlan'

const members = [
  { memberId: 'M1', memberName: 'Ravi Verma', relationship: 'Self' }, { memberId: 'M2', memberName: 'Ananya Verma', relationship: 'Spouse' },
  { memberId: 'M3', memberName: 'Aarav Verma', relationship: 'Son' }, { memberId: 'M4', memberName: 'Diya Verma', relationship: 'Daughter' },
  { memberId: 'M5', memberName: 'Old One', relationship: 'Father', status: 'Inactive' },
]
const policies = [
  { policyId: 'P1', policyType: 'Term Life', company: 'HDFC Life', memberId: 'M1', status: 'Active' },
  { policyId: 'P2', policyType: 'Health', company: 'Niva Bupa', memberId: 'M1', status: 'Active' },
]
const loans = [{ liabilityId: 'L1', liabilityType: 'Home Loan', lenderName: 'SBI', familyMemberId: 'M1', outstandingBalance: 3150000, emiAmount: 38500, interestRate: 8.4, status: 'Active' }]
const L = (P, rate, emi, type = 'Home Loan') => ({ liabilityId: type, liabilityType: type, lenderName: 'Bank', outstandingBalance: P, emiAmount: emi, interestRate: rate, status: 'Active' })

describe('Family safety plan', () => {
  it('reads what it saved and survives a bad value', () => {
    const s = readSafety({ SafetyPlan: safetyValue({ contacts: [{ id: 'c1', name: 'Kiran', phone: '98' }, { name: '' }], iam: 'yes', where: { OI2: 'SBI' } }) })
    expect(s.contacts.map((c) => c.name)).toEqual(['Kiran'])
    expect([s.iam, s.where.OI2]).toEqual(['yes', 'SBI'])
    expect(readSafety({ SafetyPlan: '{oops' })).toMatchObject({ contacts: [], docs: {}, iam: '' })
    expect(readSafety(null).folder).toEqual({})
  })

  it('lists each person\'s own papers, and the family\'s kind by kind (insurance and loans whoever is covered or pays)', () => {
    const list = documentList({ members, policies, loans, need: { M3: ['school'] }, extra: { family: [{ key: 'x1', label: 'Car papers' }] } })
    expect(list.map((p) => p.key)).toEqual(['M1', 'M2', 'M3', 'M4', 'family'])    // the inactive member is left out
    const ravi = list[0]
    expect(ravi.groups.map((g) => g.title)).toEqual(['About Ravi'])
    expect(list[1].groups.map((g) => g.title)).toEqual(['About Ananya'])
    // a child: birth certificate, Aadhaar and a minor's PAN needed; the school certificates marked as needed by the family
    expect(isKid(members[2])).toBe(true)
    expect(list[2].groups[0].docs.filter((d) => d.req).map((d) => d.key)).toEqual(['birth', 'aadhaar', 'pan', 'school'])
    // a child with no PAN yet: not asked for once the family says so
    const noPan = documentList({ members, policies, loans, skip: { M4: ['pan'] } })
    expect(noPan[3].groups[0].docs.filter((d) => d.req).map((d) => d.key)).toEqual(['birth', 'aadhaar'])
    const fam = list[4]
    expect(fam.groups.map((g) => [g.title, g.folder])).toEqual([['Insurance', 'insurance'], ['Loans', 'loans'], ['Property', 'property'], ['Other papers', 'papers']])
    expect(fam.groups[0].docs.map((d) => [d.label, d.req])).toEqual([['HDFC Life term policy (Ravi)', true], ['Niva Bupa health policy (Ravi)', true], ['Niva Bupa e-card (Ravi)', true]])
    expect(fam.groups[1].docs.map((d) => [d.label, !!d.req])).toEqual([['SBI sanction letter (Ravi)', true]])   // the statement shows once uploaded
    expect(fam.groups[3].docs.map((d) => d.label)).toEqual(['Car papers'])
    const c = documentCounts(list, { M1: { pan: { id: 'f1' }, degree: { id: 'f2' } }, family: { property: { id: 'f3' } } })
    expect(c.per.M1).toEqual({ have: 1, need: 2 })
    expect(c.per.family).toEqual({ have: 1, need: 5 })
    expect([c.have, c.need]).toEqual([2, 2 + 2 + 4 + 3 + 5])
  })

  it('puts each paper in its folder: a person\'s own in theirs, the family\'s in its kind\'s inside Family', () => {
    expect([folderOf('M1', 'pan'), folderOf('M1', 'x9')]).toEqual(['M1', 'M1'])
    expect(['pol:P1', 'card:P1', 'loan:L1', 'stmt:L1', 'property', 'acct:A1', 'marriage', 'will', 'x9'].map((k) => folderOf('family', k)))
      .toEqual(['insurance', 'insurance', 'loans', 'loans', 'property', 'investments', 'papers', 'papers', 'papers'])
    // papers saved under a person before the family's had a place of their own: read as the family's
    const s = readSafety({ SafetyPlan: safetyValue({ docs: { M1: { pan: { id: 'a' }, 'pol:P1': { id: 'b' }, marriage: { id: 'c' } }, M2: {} }, need: { M1: ['degree', 'acct:A1'] } }) })
    expect(s.docs).toEqual({ M1: { pan: { id: 'a' } }, family: { 'pol:P1': { id: 'b' }, marriage: { id: 'c' } }, M2: {} })
    expect(s.need).toEqual({ M1: ['degree'], family: ['acct:A1'] })
  })

  it("keeps each paper with its record, and opens that record's form for a missing one", () => {
    // a person's optional papers: listed once uploaded (a Will's copy kept for everyone, too); the rest are offered on their form
    const list = documentList({ members, policies, loans, have: { M1: { passport: { id: 'p' } }, family: { will: { id: 'w' } } } })
    expect(list[0].groups[0].docs.map((d) => [d.key, d.label, d.req])).toEqual([['pan', 'PAN card', true], ['aadhaar', 'Aadhaar card', true], ['passport', 'Passport', false]])
    const fam = list.find((p) => p.family)
    expect(fam.groups.map((g) => [g.title, g.docs.map((d) => d.label)])).toEqual([['Insurance', ['HDFC Life term policy (Ravi)', 'Niva Bupa health policy (Ravi)', 'Niva Bupa e-card (Ravi)']],
      ['Loans', ['SBI sanction letter (Ravi)']], ['Property', ['Property papers (soft copy)']], ['Other papers', ['Will (copy)']]])
    expect(memberDocs(members[0]).map((d) => d.label)).toContain('Voter ID')
    // where each is uploaded: a person's on their details, a policy's on the policy, the property's on the home loan
    expect(docLink(list[0].groups[0].docs[0])).toBe('/accounts/family?edit=M1&ask=doc~M1~pan')
    expect(docLink(fam.groups[0].docs[0])).toBe('/accounts/insurance?edit=P1&ask=doc~family~pol%3AP1')
    const home = loans.find((l) => /home/i.test(l.liabilityType))
    expect(loanDocs(home, { loans, members }).map((d) => [d.person, d.key, d.label])).toEqual([['family', `loan:${home.liabilityId}`, 'SBI sanction letter (Ravi)'],
      ['family', `stmt:${home.liabilityId}`, 'SBI statement (Ravi)'], ['family', 'property', 'Property papers (soft copy)']])
    expect(docLink(fam.groups[2].docs[0])).toBe(`/accounts/loans?edit=${home.liabilityId}&ask=doc~family~property`)
    const ac = accountDocs({ accountId: 'A1', memberId: 'M2', platformBroker: 'Zerodha' }, members)[0]
    expect([ac.person, ac.key, ac.label, !!ac.req]).toEqual(['family', 'acct:A1', 'Zerodha statement (Ananya)', false])
  })

  it('closes a loan only when it is worth it, the dearest first', () => {
    // the Vermas' home loan: 8.4%, about 10 years left; keeping it needs ₹33.85 L set aside at 7%, so closing saves ₹2.35 L
    const home = loanChoice(loans[0])
    expect(home.verdict).toBe('close')
    expect(Math.round(home.keepNeeds / 1e3)).toBe(3385)
    expect(Math.round(home.saving / 1e3)).toBe(235)
    expect(Math.round(home.interestLeft / 1e3)).toBe(1543)
    expect(home.months).toBe(122)
    // the same EMI with 16 months left: most interest is paid, closing saves very little, so the money stays in hand
    expect(loanChoice(L(600000, 8.4, 38500)).verdict).toBe('keep')
    expect(loanChoice(L(600000, 8.4, 38500)).why).toMatch(/already paid/)
    // a cheap loan (6.9%) is kept; a loan with its own cover is paid by that insurer
    expect(loanChoice(L(3150000, 6.9, 36500)).verdict).toBe('keep')
    expect(loanChoice(loans[0], 'yes').verdict).toBe('insurer')
    // no EMI or rate: asks for them
    expect(loanChoice(L(300000, 0, 0)).verdict).toBe('check')
    const order = loanChoices([loans[0], L(300000, 14, 14000, 'Personal Loan'), L(600000, 9.5, 19000, 'Car Loan')])
    expect(order.map((d) => [d.name, d.verdict])).toEqual([['Bank personal loan', 'close'], ['Bank car loan', 'close'], ['SBI home loan', 'close']])
  })

  it('a term cover closes loans, fills the goals and keeps the rest for the home', () => {
    const d = loanChoices(loans)
    const t = termPlan({ cover: 2e7, loans: d, goalsShort: 6713000, spend: 123733, income: 92000, sips: 20000 })
    expect(t.closeTotal).toBe(3150000)
    expect(t.goals).toBe(6713000)
    expect(t.kept).toBe(2e7 - 3150000 - 6713000)
    expect(t.home).toBe(123733 - 38500)
    expect(t.topUp).toBe(85233 + 20000 - 92000)
    expect(t.lasts).toBe(11)   // ₹1.01 Cr at ₹85,233 a month (rising 6% a year, at 8%): about 11.3 years, spent month by month
    // a small cover: the loan first if it fits, then what is left to the goals, nothing kept
    const small = termPlan({ cover: 5e6, loans: d, goalsShort: 6713000, spend: 123733, income: 92000, sips: 20000 })
    expect([small.closeTotal, small.goals, small.kept]).toEqual([3150000, 1850000, 0])
  })

  it('asks where gold is kept and which bank holds a PPF', () => {
    expect(placeAsk({ investmentType: 'PPF' })).toBe('Which bank or post office?')
    expect(placeAsk({ investmentType: 'Physical Gold' })).toBe('Kept where?')
    expect(placeAsk({ investmentType: 'Gold ETF' })).toBe('')
    expect(placeAsk({ investmentType: 'EPF' })).toBe('')
  })

  it('treats a grown-up son as an adult, by his date of birth', () => {
    const now = new Date(2026, 11, 15)
    expect(isKid({ relationship: 'Son', dynamicFields: { dob: '2001-05-04' } }, now)).toBe(false)
    expect(isKid({ relationship: 'Son', dynamicFields: JSON.stringify({ 'Date of Birth': '2015-02-01' }) }, now)).toBe(true)
    expect(isKid({ relationship: 'Daughter' }, now)).toBe(true)                       // no date: by the relationship
    expect(isKid({ relationship: 'Spouse', dynamicFields: { dob: '2010-01-01' } }, now)).toBe(true)
    const list = documentList({ members: [{ memberId: 'S', memberName: 'Arjun', relationship: 'Son', dynamicFields: { dob: '2001-05-04' } }],
      policies: [{ policyId: 'P9', policyType: 'Life Insurance', company: 'LIC', memberId: 'S' }], loans: [] })
    expect(list[0].groups[0].docs.filter((d) => d.req).map((d) => d.key)).toEqual(['pan', 'aadhaar'])
    expect(list[1].groups[0].docs[0].label).toBe('LIC life policy (Arjun)')   // an endowment is a life policy, not a term one
  })

  it('closes a credit card without an EMI, keeps a loan with no interest', () => {
    const card = loanChoice({ liabilityId: 'C', liabilityType: 'Credit Card', lenderName: 'HDFC', outstandingBalance: 80000, emiAmount: 0, interestRate: 42, status: 'Active' })
    expect([card.verdict, card.months]).toEqual(['close', undefined])
    const fam = loanChoice({ liabilityId: 'F', liabilityType: 'Other', lenderName: 'Kiran', outstandingBalance: 100000, emiAmount: 10000, interestRate: 0, status: 'Active' })
    expect([fam.verdict, fam.months, fam.interestLeft]).toEqual(['keep', 10, 0])
    expect(loanChoice({ liabilityId: 'X', outstandingBalance: 100000, emiAmount: 0, interestRate: 8 }).verdict).toBe('check')
  })

  it('says how much a term cover is short of the loans and the goals', () => {
    const d = loanChoices(loans)
    const t = termPlan({ cover: 5e6, loans: d, goalsShort: 6713000, spend: 123733, income: 92000, sips: 20000 })
    expect([t.needed, t.shortBy]).toEqual([3150000 + 6713000, 3150000 + 6713000 - 5e6])
    expect(termPlan({ cover: 2e7, loans: d, goalsShort: 6713000, spend: 1, income: 1, sips: 0 }).shortBy).toBe(0)
  })

  it('keeps money for the home before the goals when nobody else earns enough', () => {
    const d = loanChoices([{ liabilityId: 'L1', liabilityType: 'Home Loan', lenderName: 'SBI', outstandingBalance: 5e6, emiAmount: 45000, interestRate: 9, status: 'Active' }])
    const t = termPlan({ cover: 2e6, loans: d, goalsShort: 3e6, spend: 85000, income: 0, sips: 0, years: 20 })
    expect(t.closeTotal).toBe(0)                         // the loan is more than the cover: not closed
    expect([t.forHome, t.goals, t.kept]).toEqual([2e6, 0, 2e6])
    expect(t.homeNeed).toBeGreaterThan(1.5e7)            // ₹85,000 a month for 20 years, rising 6%, at 8%
    // the whole plan closes the loan, so the home then needs only what is left without its EMI: the loan is not counted twice
    expect(t.homeNeedAll).toBeLessThan(t.homeNeed)
    expect(t.shortBy).toBe(5e6 + t.homeNeedAll + 3e6 - 2e6)
    expect(Math.round(termPlan({ cover: 5e8, loans: d, goalsShort: 3e6, spend: 85000, income: 0, sips: 0, years: 20 }).needed)).toBe(Math.round(t.needed))
    expect(Math.round(presentValue(120000, 20))).toBe(Math.round(120000 * (1 - (1.06 / 1.08) ** 20) / 0.02))
  })

  it('counts 9% as dear, keeps a 0% bank loan only once the family says it has no interest, closes a loan that never ends', () => {
    const l = (rate, emi = 20000, type = 'Car Loan', P = 100000) => ({ liabilityId: 'X', liabilityType: type, lenderName: 'HDFC', outstandingBalance: P, emiAmount: emi, interestRate: rate, status: 'Active' })
    expect(loanChoice(l(9)).verdict).toBe('close')
    expect(loanChoice(l(0, 10000, 'Personal Loan')).verdict).toBe('check')          // a rate of 0 on a bank loan: not entered
    expect(loanChoice(l(0, 10000, 'Personal Loan'), '', true).verdict).toBe('keep') // "It has no interest (0%)"
    expect(loanChoice(l(0, 0, 'Other')).verdict).toBe('keep')                       // money from family, no EMI
    // borrowed from family or friends, paid back at once: closed first only when its rate is above the 7% money earns
    expect(loanChoice(l(9, 0, 'From family or friend')).verdict).toBe('close')
    expect(loanChoice(l(6, 0, 'From family or friend')).verdict).toBe('keep')
    expect(loanChoice(l(0, 0, 'From family or friend')).verdict).toBe('keep')
    expect(loanChoice({ ...l(9, 15000, 'From family or friend'), lenderName: 'Uncle Mohan' }).name).toBe('loan from Uncle Mohan')
    const never = loanChoice(l(8, 6000, 'Loan Against Property', 1000000))           // ₹6,000 does not pay ₹6,667 of interest
    expect([never.verdict, never.never]).toEqual(['close', true])
  })

  it("lets a loan's own cover pay it only in its borrower's plan", () => {
    const sbi = [{ liabilityId: 'L1', liabilityType: 'Home Loan', lenderName: 'SBI', familyMemberId: 'M1', outstandingBalance: 3150000, emiAmount: 38500, interestRate: 8.4, status: 'Active' }]
    expect(loanChoices(sbi, { L1: { cover: 'yes' } }, 'M1')[0].verdict).toBe('insurer')
    expect(loanChoices(sbi, { L1: { cover: 'yes' } }, 'M2')[0].verdict).toBe('close')
  })

  it('works out the present value when the return equals inflation', () => {
    expect(presentValue(100000, 10, 0.08, 0.08)).toBeCloseTo(presentValue(100000, 10, 0.08, 0.0799999), -2)
  })
})

describe('term cover: the home year by year (lines that end stop counting)', () => {
  const pvOf = (series, closed = []) => series.reduce((t, y, k) => t + Math.max(0, (y.spend - y.income) * 1.06 ** k
    + Object.entries(y.emis).reduce((a, [id, v]) => a + (closed.includes(id) ? 0 : v), 0)) * 12 / 1.08 ** (k + 1), 0)
  it('discounts a steady gap the same way as before', () => {
    expect(presentValueSeries(Array(20).fill(120000))).toBeCloseTo(presentValue(120000, 20), 2)
    const series = Array(20).fill({ spend: 70000, income: 60000, emis: {} })
    const a = termPlan({ cover: 1e7, loans: [], goalsShort: 0, spend: 70000, income: 60000, sips: 0, years: 20, series })
    const b = termPlan({ cover: 1e7, loans: [], goalsShort: 0, spend: 70000, income: 60000, sips: 0, years: 20 })
    expect(a.homeNeedAll).toBeCloseTo(b.homeNeedAll, 0)
  })
  it('stops school fees after their last year, and counts only the EMIs left (they do not rise)', () => {
    // the only earner passes away: no other income. Groceries 60,000 a month always; school fees 2.4 L a year for the
    // next two years and a month; a car loan's EMI of 21,000 with 10 EMIs left (kept: 8% is not dear)
    const car = { id: 'CAR', verdict: 'keep', P: 200000, emi: 21000, rate: 8 }
    const series = Array.from({ length: 20 }, (_, k) => ({ spend: 60000 + (k < 2 ? 20000 : k === 2 ? 20000 / 12 : 0), income: 0, emis: { CAR: k === 0 ? 21000 * 10 / 12 : 0 } }))
    const tp = termPlan({ cover: 30000000, loans: [car], goalsShort: 0, spend: 101000, income: 0, sips: 0, years: 20, series })
    const steady = termPlan({ cover: 30000000, loans: [car], goalsShort: 0, spend: 101000, income: 0, sips: 0, years: 20 })
    expect(tp.homeNeedAll).toBeCloseTo(pvOf(series), 0)
    expect(steady.homeNeedAll - tp.homeNeedAll).toBeGreaterThan(6000000)   // about ₹68 L less than counting today's spending for 20 years
    expect(tp.homeGapAll).toBe(101000)                                     // today's gap, as the page says it
    expect(tp.needed).toBeCloseTo(tp.homeNeedAll, 0)
  })
  it("takes a closed loan's EMI off only in the years it would have run", () => {
    const home = { id: 'H', verdict: 'close', P: 1000000, emi: 30000, rate: 10 }
    const series = [0, 1, 2].map((k) => ({ spend: 50000, income: 40000, emis: k < 2 ? { H: 30000 } : {} }))
    const tp = termPlan({ cover: 5000000, loans: [home], goalsShort: 0, spend: 80000, income: 40000, sips: 0, years: 3, series })
    expect(tp.closeTotal).toBe(1000000)
    expect(tp.homeGapAll).toBe(10000)          // 50,000 spent, 40,000 still earned, the EMI gone
    expect(tp.homeNeedAll).toBeCloseTo(pvOf(series, ['H']), 0)
    // not closed (no cover for it): its EMIs count while they run
    const none = termPlan({ cover: 0, loans: [{ ...home, verdict: 'keep' }], goalsShort: 0, spend: 80000, income: 40000, sips: 0, years: 3, series })
    expect(none.homeNeedAll).toBeCloseTo(pvOf(series), 0)
  })
})
