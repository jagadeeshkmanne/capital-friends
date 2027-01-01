import { describe, it, expect } from 'vitest'
import { autoReminders, ownReminders, allReminders, forMail, nextStage, yearAhead, missingDates, ppfMaturity, maturityOf, mailStage, ownDay, ownDone, hasMaturity } from './autoReminders'
import { renewed } from './insurance'

const NOW = new Date(2026, 11, 31)   // Thu 31 Dec 2026
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const loan = (x = {}, dyn = { emiDay: 5 }) => ({ liabilityId: 'L1', liabilityType: 'Home Loan', lenderName: 'SBI', familyMemberId: 'M1', familyMemberName: 'Ravi', outstandingBalance: 3150000, emiAmount: 38500, status: 'Active', dynamicFields: dyn, ...x })
const policy = (x = {}, dyn = {}) => ({ policyId: 'P1', policyType: 'Health', company: 'Niva Bupa', policyName: 'Floater', memberId: 'M1', insuredMember: 'Ravi', premium: 32800, premiumFrequency: 'Annual', status: 'Active', dynamicFields: dyn, ...x })
const other = (x = {}, dyn = {}) => ({ investmentId: 'O1', investmentType: 'Fixed Deposit', investmentName: 'SBI FD', familyMemberId: 'M2', familyMemberName: 'Ananya', currentValue: 528400, status: 'Active', dynamicFields: dyn, ...x })
const one = (d, now = NOW) => autoReminders(d, now)[0]

describe('loan EMIs', () => {
  it('is on its day of every month, and moves on by itself', () => {
    const r = one({ liabilityList: [loan()] })
    expect(r).toMatchObject({ id: 'emi:L1', title: 'Home Loan EMI', sub: 'SBI', who: 'M1', amount: 38500, every: 1, when: '5th of every month', flow: 'out', days: 5, mail: true })
    expect(ymd(r.date)).toBe('2027-01-05')
    expect(ymd(one({ liabilityList: [loan()] }, new Date(2027, 0, 5)).date)).toBe('2027-01-05')   // on the day itself: today
    expect(ymd(one({ liabilityList: [loan()] }, new Date(2027, 0, 6)).date)).toBe('2027-02-05')
  })
  it('on the 31st is the last day of a shorter month', () => {
    const d = { liabilityList: [loan({}, { emiDay: 31 })] }
    expect(ymd(one(d, new Date(2027, 1, 1)).date)).toBe('2027-02-28')
    expect(yearAhead(autoReminders(d, new Date(2027, 1, 1)), new Date(2027, 1, 1)).slice(0, 4).map((m) => m.items[0].date.getDate())).toEqual([28, 31, 30, 31])
  })
  it('is not there without a day, for a closed loan, or once nothing is owed', () => {
    for (const l of [loan({}, {}), loan({ status: 'Closed' }), loan({ outstandingBalance: 0 }), loan({ emiAmount: 0 }), loan({}, { emiDay: 45 })]) expect(autoReminders({ liabilityList: [l] }, NOW)).toEqual([])
  })
  it('reads details kept as text, and text inside text', () => {
    expect(one({ liabilityList: [loan({ dynamicFields: '{"emiDay":10}' })] }).days).toBe(10)
    expect(one({ liabilityList: [loan({ dynamicFields: JSON.stringify('{"emiDay":"10"}') })] }).days).toBe(10)
  })
})

describe('insurance', () => {
  it('a yearly renewal, and one nobody marked as renewed: late, until the next one is near', () => {
    const r = one({ insurancePolicies: [policy({}, { renewalDate: '2027-03-12' })] })
    expect(r).toMatchObject({ id: 'prem:P1', title: 'Health insurance renewal', sub: 'Niva Bupa · Floater', notice: 45, amount: 32800, when: 'every year', key: 'ins:P1:2027-03-12' })
    expect(ymd(r.date)).toBe('2027-03-12'); expect(one({ insurancePolicies: [policy({}, { renewalDate: '2024-12-20' })] })).toMatchObject({ days: -11, key: 'ins:P1:2026-12-20' }); expect(one({ insurancePolicies: [policy({}, { renewalDate: '2024-02-10' })] }).key).toBe('ins:P1:2027-02-10')
  })
  it('monthly, quarterly and half-yearly premiums', () => {
    const at = (f, day) => ymd(one({ insurancePolicies: [policy({ policyType: 'Life Insurance', premiumFrequency: f }, { renewalDate: day })] }).date)
    expect(at('Monthly', '2026-05-20')).toBe('2027-01-20')
    expect(at('Quarterly', '2026-02-10')).toBe('2026-11-10'); expect(at('Quarterly', '2026-01-10')).toBe('2027-01-10')   // waits for Paid, until 15 days before the next
    expect(at('Half-Yearly', '2026-01-28')).toBe('2027-01-28')
    expect(at('Monthly', '2026-12-31')).toBe('2026-12-31')
  })
  it('a premium paid once never comes back; a policy with no date says nothing', () => {
    expect(autoReminders({ insurancePolicies: [policy({ policyType: 'Life Insurance', premiumFrequency: 'One time' }, { renewalDate: '2024-03-12' }), policy(), policy({}, { renewalDate: '2027-01-10', employer: 'yes' })] }, NOW)).toEqual([])
  })
  it('premiums stop when the policy matures, and that day is said too', () => {
    const p = policy({ policyType: 'Life Insurance' }, { renewalDate: '2020-01-01', maturityDate: '2027-01-01' })
    expect(autoReminders({ insurancePolicies: [p] }, NOW).map((r) => [r.id, ymd(r.date), r.flow])).toEqual([['end:P1', '2027-01-01', 'in']])
    expect(autoReminders({ insurancePolicies: [policy({ policyType: 'Term Life' }, { maturityDate: '2050-01-01' })] }, NOW)[0].title).toBe('Term cover ends')
  })
  it('an expired policy is left out', () => { expect(autoReminders({ insurancePolicies: [policy({ status: 'Expired' }, { renewalDate: '2027-01-10' })] }, NOW)).toEqual([]) })
})

describe('what matures', () => {
  it('an FD, and one whose date has passed stays until it is closed', () => {
    expect(one({ otherInvList: [other({}, { maturityDate: '2027-02-10' })] })).toMatchObject({ id: 'mat:O1', title: 'SBI FD matures', sub: 'Fixed Deposit', days: 41, flow: 'in', amount: 528400, notice: 30 })
    expect(one({ otherInvList: [other({}, { maturityDate: '28/12/2026' })] }).days).toBe(-3)
    expect(autoReminders({ otherInvList: [other({ status: 'Matured' }, { maturityDate: '2026-12-28' })] }, NOW)).toEqual([])
  })
  it('PPF: 15 financial years after the year it was opened, then every 5 years', () => {
    expect(ymd(ppfMaturity('2012-06-10'))).toBe('2028-04-01')
    expect(ymd(ppfMaturity('2013-03-31'))).toBe('2028-04-01')   // the same financial year
    expect(ymd(ppfMaturity('2013-04-01'))).toBe('2029-04-01')
    expect(maturityOf({ investmentType: 'PPF', dynamicFields: { openedOn: '2005-08-01' } }, NOW)).toMatchObject({ block: true })
    expect(ymd(maturityOf({ investmentType: 'PPF', dynamicFields: { openedOn: '2005-08-01' } }, NOW).date)).toBe('2031-04-01')
  })
  it('bonds, RD and post office schemes have a maturity date; gold and property do not', () => {
    for (const t of ['Bonds', 'Sovereign Gold Bond', 'Recurring Deposit', 'NSC', 'SCSS', 'NCD', 'FD']) expect(hasMaturity(t)).toBe(true)
    for (const t of ['Physical Gold', 'Real Estate', 'NPS', 'EPF', 'Cash / Savings']) expect(hasMaturity(t)).toBe(false)
  })
})

describe('SIPs', () => {
  const holds = [['P1', '1', 10000], ['P1', '2', 5000], ['P2', '3', 2000]].map(([portfolioId, fundCode, ongoingSIP]) => ({ portfolioId, fundCode, fundName: `Fund ${fundCode} - Direct Plan`, ongoingSIP }))
  const tx = (p, f, days) => days.map((date) => ({ portfolioId: p, fundCode: f, date, type: 'BUY', transactionType: 'SIP' }))
  const d = { mfPortfolios: [{ portfolioId: 'P1', ownerId: 'M1', ownerName: 'Ravi' }, { portfolioId: 'P2', ownerId: 'M2', ownerName: 'Ananya' }], mfHoldings: holds,
    mfTransactions: [...tx('P1', '1', ['05/10/2026', '05/11/2026', '07/12/2026']), ...tx('P1', '2', ['05/11/2026', '06/12/2026', '05/10/2026']), ...tx('P2', '3', ['10/12/2026'])] }
  it('one a person for each day, on its usual day (a holiday moves one month only), with no email unless asked', () => {
    const r = autoReminders(d, NOW)
    expect(r.map((x) => [x.id, x.title, x.amount, ymd(x.date), x.mail])).toEqual([['sip:M1:5', '2 SIPs', 15000, '2027-01-05', false], ['sip:M2:10', 'SIP: Fund 3', 2000, '2027-01-10', false]])
    expect(autoReminders({ ...d, settings: { ReminderMail: '{"sip:M1:5":1}' } }, NOW)[0].mail).toBe(true)
  })
  it('a SIP that has no buys in the last year is not guessed', () => { expect(autoReminders({ ...d, mfTransactions: tx('P1', '1', ['05/10/2024']) }, NOW)).toEqual([]) })
})

describe('together', () => {
  const typed = (x = {}) => ({ reminderId: 'R1', reminderType: 'Custom', title: 'Property tax', dueDate: '2027-03-31', frequency: 'Yearly', familyMemberId: 'M1', isActive: true, status: 'Pending', ...x })
  it('the family’s own are listed with them, soonest first', () => {
    expect(allReminders({ liabilityList: [loan()], reminderList: [typed(), typed({ reminderId: 'R2', title: 'School fees', dueDate: '2027-01-02' })] }, NOW).map((r) => r.title)).toEqual(['School fees', 'Home Loan EMI', 'Property tax'])
    expect(ownReminders([typed({ status: 'Completed' }), typed({ isActive: false }), typed({ dueDate: '' })], NOW)).toEqual([])
  })
  it('one typed for the same thing on the same day is not said twice', () => {
    const same = typed({ reminderType: 'Loan EMI', title: 'EMI', dueDate: '2027-01-05' })
    expect(allReminders({ liabilityList: [loan()], reminderList: [same] }, NOW).map((r) => r.id)).toEqual(['own:R1'])
    expect(allReminders({ liabilityList: [loan()], reminderList: [typed({ reminderType: 'Loan EMI', dueDate: '2027-01-09' })] }, NOW)).toHaveLength(2)
  })
  it('the 12 months ahead: what goes out and what comes in', () => {
    const y = yearAhead(allReminders({ liabilityList: [loan()], insurancePolicies: [policy({}, { renewalDate: '2026-03-12' })], otherInvList: [other({}, { maturityDate: '2027-02-10' })] }, NOW), NOW)
    expect(y).toHaveLength(12)
    expect(y.map((m) => m.key).slice(0, 4)).toEqual(['2026-12', '2027-01', '2027-02', '2027-03'])
    expect(y[0].items).toEqual([])   // the 5th of December has passed
    expect(y.map((m) => m.out)).toEqual([0, 38500, 38500, 71300, 38500, 38500, 38500, 38500, 38500, 38500, 38500, 38500])
    expect(y[2].in).toBe(528400)
  })
  it('asks only for dates that are missing', () => {
    const d = { liabilityList: [loan({}, {}), loan({ liabilityId: 'L2' }), loan({ liabilityId: 'L3', emiAmount: 0 }, {})], insurancePolicies: [policy(), policy({ policyId: 'P2' }, { renewalDate: '2027-01-01' }), policy({ policyId: 'P3' }, { employer: 'yes' })],
      otherInvList: [other({ investmentType: 'Bonds' }), other({ investmentId: 'O2', investmentType: 'PPF', investmentName: 'PPF' }), other({ investmentId: 'O3', investmentType: 'Physical Gold' })] }
    expect(missingDates(d).map((m) => m.id)).toEqual(['emi:L1', 'prem:P1', 'mat:O1', 'mat:O2'])
  })
  it('money lent or borrowed keeps its own dates, late ones too', () => {
    const lent = { investmentId: 'OL', investmentType: 'Money lent', investmentName: 'Suresh', investedAmount: 100000, status: 'Active', dynamicFields: { givenOn: '2026-01-01', backKind: 'once', dueDate: '2026-12-21' } }
    expect(one({ otherInvList: [lent] })).toMatchObject({ kind: 'lent', title: 'Suresh to pay back', days: -10, flow: 'in', amount: 100000 })
  })
})

describe('how many emails', () => {
  // every day from..to as the server's daily job sees it: an email goes when a date is due for one it has not sent yet. act(d, day): what the family did that day
  const run = (d, from, to, act) => {
    const seen = new Set(), out = []
    for (let t = new Date(...from); t <= new Date(...to); t = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1)) {
      act?.(d, t); for (const r of forMail(d, t)) if (r.stage && !seen.has(`${r.key}:${r.stage}`)) { seen.add(`${r.key}:${r.stage}`); out.push(`${ymd(t).slice(2)} ${r.stage}`) }
    }
    return out
  }
  const term = (x = {}) => policy({ policyType: 'Term Life', ...x }, { renewalDate: '2027-03-10' })
  it('a yearly premium nobody marks as paid: 8 emails, the day before always one of them, then none until the next year’s', () => {
    expect(run({ insurancePolicies: [term()] }, [2027, 0, 1], [2028, 1, 9])).toEqual(['27-02-08 n', '27-03-03 w', '27-03-09 e', '27-03-10 d', '27-03-13 l1', '27-03-20 l2', '27-03-27 l3', '27-04-03 l4', '28-02-09 n'])
  })
  it('paid on the day before: only the first two; paid 5 days late: five', () => {
    const pay = (on) => (d, t) => { if (ymd(t) === on) d.insurancePolicies[0] = { ...d.insurancePolicies[0], dynamicFields: renewed(d.insurancePolicies[0], t) } }
    expect(run({ insurancePolicies: [term()] }, [2027, 0, 1], [2027, 11, 31], pay('2027-03-09'))).toEqual(['27-02-08 n', '27-03-03 w']); expect(run({ insurancePolicies: [term()] }, [2027, 0, 1], [2027, 11, 31], pay('2027-03-15'))).toEqual(['27-02-08 n', '27-03-03 w', '27-03-09 e', '27-03-10 d', '27-03-13 l1'])
  })
  it('an EMI and a monthly premium: one email a month, 3 days before', () => {
    expect(run({ liabilityList: [loan()] }, [2027, 0, 1], [2027, 5, 30])).toEqual(['27-01-02 n', '27-02-02 n', '27-03-02 n', '27-04-02 n', '27-05-02 n', '27-06-02 n']); expect(run({ insurancePolicies: [term({ premiumFrequency: 'Monthly' })] }, [2027, 2, 1], [2027, 4, 31])).toEqual(['27-03-07 n', '27-04-07 n', '27-05-07 n'])
  })
  it('a deposit that matured, left as it is: 8; a day the job did not run is made up the next day', () => {
    const d = { otherInvList: [other({}, { maturityDate: '2027-02-10' })] }; expect(run(d, [2027, 0, 1], [2027, 11, 31])).toHaveLength(8); expect(run(d, [2027, 1, 11], [2027, 1, 12])).toEqual(['27-02-11 d'])
  })
  it('switched off: none', () => { expect(run({ otherInvList: [other({}, { maturityDate: '2027-02-10' })], settings: { ReminderMail: '{"mat:O1":0}' } }, [2027, 0, 1], [2027, 5, 1])).toEqual([]) })
  const own = (x) => ({ reminderId: 'R1', reminderType: 'Custom', title: 'Fees', dueDate: '2027-03-31', frequency: 'One-time', advanceNoticeDays: 7, isActive: true, status: 'Pending', ...x })
  it('the family’s own: once, monthly and quarterly', () => {
    expect(run({ reminderList: [own()] }, [2027, 0, 1], [2027, 11, 31])).toEqual(['27-03-24 n', '27-03-30 e', '27-03-31 d', '27-04-03 l1', '27-04-10 l2', '27-04-17 l3', '27-04-24 l4'])
    expect(run({ reminderList: [own({ frequency: 'Monthly' })] }, [2027, 2, 1], [2027, 4, 5])).toEqual(['27-03-24 n', '27-03-30 e', '27-04-03 l1', '27-04-23 n', '27-04-29 e', '27-05-03 l1']); expect(run({ reminderList: [own({ frequency: 'Monthly', advanceNoticeDays: 0 })] }, [2027, 2, 1], [2027, 3, 5])).toEqual(['27-03-31 d', '27-04-03 l1'])
    expect(run({ reminderList: [own({ frequency: 'Quarterly', advanceNoticeDays: 10 })] }, [2027, 2, 1], [2027, 6, 1])).toEqual(['27-03-21 n', '27-03-24 w', '27-03-30 e', '27-03-31 d', '27-04-03 l1', '27-04-10 l2', '27-06-20 n', '27-06-23 w', '27-06-29 e', '27-06-30 d'])
  })
  it('a typed one on the 31st stays the 31st; Done moves it on, or ends it', () => {
    const r = own({ dueDate: '2027-01-31', frequency: 'Monthly' }); expect(['2027-02-10', '2027-02-25', '2027-03-28'].map((t) => ymd(ownDay(r, new Date(`${t}T09:00:00`))))).toEqual(['2027-01-31', '2027-02-28', '2027-03-31'])
    expect(ownDone(r, new Date(2027, 1, 28))).toEqual({ dueDate: '2027-03-31', status: 'Pending' }); expect(ownDone(own(), NOW)).toEqual({ status: 'Completed' }); expect(ownDone(own({ frequency: 'Yearly', recurrenceEndDate: '2027-12-31' }), NOW)).toEqual({ status: 'Completed' })
    expect(ownDay(own({ frequency: 'Weekly', dueDate: '2020-01-06' }), NOW)).toEqual(new Date(2027, 0, 4)); expect(ownDay(own({ frequency: 'Weekly', dueDate: '2020-01-06', recurrenceEndDate: '2020-02-01' }), NOW)).toBe(null)
  })
  it('the stages, and nothing after 30 days late', () => {
    const at = (days, notice = 30) => mailStage({ days, notice }); expect([31, 30, 8, 7, 1, 0, -2, -3, -10, -24, -30, -31].map((d) => at(d))).toEqual(['', 'n', 'n', 'w', 'e', 'd', 'd', 'l1', 'l2', 'l4', 'l4', '']); expect([8, 7, 2, 1, 0].map((d) => at(d, 7))).toEqual(['', 'n', 'n', 'e', 'd']); expect(mailStage({ days: 1, notice: 3, stages: ['n'] })).toBe('n')
  })
  it('one that is due in the next 3 days is said with today’s, but never the day before, its day or the first late one', () => {
    const at = (days, notice = 30) => nextStage({ days, notice }); expect([33, 31, 30, 10, 8, 7, 3, 0, -1, -3, -7, -9, -10].map((d) => at(d))).toEqual(['n', 'n', '', 'w', 'w', '', '', '', '', '', 'l2', 'l2', ''])
  })
  it('one record that cannot be read does not stop the others', () => { const bad = { get dynamicFields() { throw new Error('x') }, status: 'Active', policyType: 'Health' }; expect(autoReminders({ insurancePolicies: [bad, policy({}, { renewalDate: '2027-01-10' })] }, NOW)).toHaveLength(1) })
})

describe('the year’s tax-free gain', () => {
  const at = (v, now) => autoReminders({ settings: { TaxLeft: JSON.stringify(v) } }, now || NOW)
  it('is there only when enough is left, and goes after the year’s last day', () => {
    expect(at({ gain: 242000, to: '2027-03-31' })[0]).toMatchObject({ id: 'tax', kind: 'tax', days: 90, notice: 21, rolls: true, flow: '', key: 'tax:2027-03-31', to: '/tax-harvesting', mail: true })
    expect(at({ gain: 19000, to: '2027-03-31' })).toEqual([]); expect(at({ gain: 242000, to: '2026-03-31' })).toEqual([]); expect(at({})).toEqual([])
    expect(at({ gain: 242000, to: '2027-03-31' }, new Date(2027, 2, 31))[0].days).toBe(0); expect(at({ gain: 242000, to: '2027-03-31' }, new Date(2027, 3, 1))).toEqual([])
    for (const bad of ['{{', 'null', '[]', '5']) expect(autoReminders({ settings: { TaxLeft: bad } }, NOW)).toEqual([])
  })
  it('is said twice by email: three weeks and one week before', () => {
    const said = []; for (let d = new Date(2027, 1, 20); d < new Date(2027, 3, 5); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) for (const r of forMail({ settings: { TaxLeft: '{"gain":242000,"to":"2027-03-31"}' } }, d)) if (r.stage && !said.includes(r.stage)) said.push(r.stage, ymd(d))
    expect(said).toEqual(['n', '2027-03-10', 'w', '2027-03-24'])
  })
})
