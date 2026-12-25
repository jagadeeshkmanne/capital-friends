import { describe, it, expect } from 'vitest'
import { retireNeed, retirementTarget, livingShare, payAt, extraOf, untilText, monthIndex, goalWithIncome, rateOf } from './retireNeed'
import { nextGoalExtras, withGoalExtras } from './goalExtras'

const now = new Date(2026, 11, 25)   // 25 December 2026
const row = (kind, name, amount, till = 'always', x = {}) => ({ id: name, kind, name, amount, per: 'month', till, ...x })
const budget = (expenses, income, x = {}) => ({ b: { expenses, income }, auto: [], by: {}, ...x })

describe('What savings must pay after retiring', () => {
  it('takes off the rent that comes every month', () => {
    const n = retireNeed(budget([row('groceries', 'Home', 20000)], [row('rent', 'Shop rent', 12000)]), { from: '2026-06-30' }, now)
    expect(n).toMatchObject({ spend: 20000, inc: 12000, incNames: ['Shop rent'], pay: 8000, now: 8000, extra: 0, some: [] })
    // retired at 45: 3% a year. ₹20,000 alone is ₹80 lakh; with the rent, ₹32 lakh
    expect(retirementTarget({ spend: 20000, retirementAge: 45, targetDate: '2026-06-30' }, now).target).toBe(8000000)
    expect(retirementTarget({ ...n, retirementAge: 45, targetDate: '2026-06-30' }, now).target).toBe(3200000)
  })

  it('does not count interest on the same savings, or pay from work', () => {
    const n = retireNeed(budget([row('groceries', 'Home', 20000)], [row('interest', 'FD interest', 30000), row('salary', 'Salary', 90000, 'retire', { member: 'M1' }), row('business', 'Shop', 40000, 'always', { member: 'M1' })],
      { by: { M1: 2026 } }), { from: '2026-06-30', who: 'M1' }, now)
    expect(n).toMatchObject({ inc: 0, pay: 20000, some: [] })
  })

  it('counts school fees until 2032 for those years only', () => {
    const n = retireNeed(budget([row('groceries', 'Home', 20000), row('school', 'School fees', 180000, '2032', { per: 'year' })], [row('rent', 'Rent', 12000)]), { from: '2026-06-30' }, now)
    expect(n.pay).toBe(8000)                 // for life
    expect(n.now).toBe(23000)                // while the fees last
    expect(n.some).toEqual([{ name: 'School fees', amount: 15000, end: 2032 * 12 + 11 }])
    expect(n.extra).toBe(15000 * 73)         // December 2026 to December 2032
    expect(untilText(n.some[0].end)).toBe('until Dec 2032')
    expect(retirementTarget({ ...n, retirementAge: 45, targetDate: '2026-06-30' }, now).target).toBe(3200000 + 15000 * 73)
  })

  it('retire now, during college or after college: only the years left after retiring count', () => {
    const b = budget([row('groceries', 'Home', 40000), row('college', 'College fees', 25000, '2031')], [])
    const at = (d) => retireNeed(b, { from: d }, now)
    expect(at('2026-12-31').extra).toBe(25000 * 61)      // Dec 2026 .. Dec 2031
    expect(at('2029-01-01').extra).toBe(25000 * 36)      // Jan 2029 .. Dec 2031
    expect(at('2032-01-01')).toMatchObject({ extra: 0, some: [] })
    expect(at('2032-01-01').pay).toBe(40000)
  })

  it('lets the other parent’s salary pay until they retire', () => {
    const b = budget([row('groceries', 'Home', 30000)], [row('salary', 'Salary – Ananya', 25000, 'retire', { member: 'M2' })], { by: { M1: 2026, M2: 2030 } })
    const n = retireNeed(b, { from: '2026-12-01', who: 'M1' }, now)
    expect(n).toMatchObject({ pay: 30000, now: 5000, inc: 0 })
    expect(n.extra).toBe(-25000 * 49)                    // Dec 2026 .. Dec 2030
    // more pay than the home spends never turns into money saved
    const rich = retireNeed(budget([row('groceries', 'Home', 30000)], [row('salary', 'Salary', 90000, 'retire', { member: 'M2' })], { by: { M2: 2030 } }), { from: '2026-12-01', who: 'M1' }, now)
    expect(rich).toMatchObject({ now: 0, extra: -30000 * 49 })
  })

  it('an EMI counts until it is paid off, health cover for life, term cover not at all', () => {
    const auto = [{ group: 'emi', name: 'Home Loan', month: 30000, endMonth: 2028 * 12 + 5 }, { group: 'premium', name: 'Health', month: 2500, after: 2500 }, { group: 'premium', name: 'Term plan', month: 1800, after: 0 }, { group: 'invest', name: 'SIPs', month: 50000 }]
    const n = retireNeed({ ...budget([row('groceries', 'Home', 20000)], []), auto }, { from: '2027-07-01' }, now)
    expect(n.pay).toBe(22500)
    expect(n.some).toEqual([{ name: 'Home Loan EMI', amount: 30000, end: 2028 * 12 + 5 }])
    expect(n.extra).toBe(30000 * 12)                     // July 2027 .. June 2028
  })

  it('needs nothing from savings when rent pays for everything', () => {
    const n = retireNeed(budget([row('groceries', 'Home', 20000)], [row('rent', 'Rent', 25000)]), {}, now)
    expect(n).toMatchObject({ pay: 0, now: 0, extra: 0 })
    // rent left over pays part of what ends later
    expect(payAt({ spend: 20000, inc: 25000, some: [{ amount: 15000, end: monthIndex(now) }] }, monthIndex(now))).toBe(10000)
    expect(extraOf({ spend: 20000, inc: 25000, some: [{ amount: 15000, end: monthIndex(now) + 1 }] }, monthIndex(now))).toBe(20000)
  })

  it('knows how much of the amount the first years of living take', () => {
    const g = { targetAmount: 8000000, targetDate: '2026-06-30', retirementAge: 45 }
    expect(livingShare(g, 5, now)).toBeCloseTo(0.15)
    expect(livingShare(g, 0, now)).toBe(0)
    expect(livingShare(g, 60, now)).toBe(1)
    const s = { ...g, retPay: { spend: 20000, inc: 12000, some: [{ name: 'School fees', amount: 15000, end: 2032 * 12 + 11 }] } }
    expect(livingShare(s, 5, now)).toBeCloseTo((23000 * 60) / (3200000 + 15000 * 73), 5)
  })
})

describe('Asking to count the rent in a goal that already exists', () => {
  const goal = { goalId: 'G1', goalType: 'Retirement', targetAmount: 8000000, targetDate: '2026-06-30', retirementAge: 45, monthlyExpenses: 20000, expectedInflation: 0.06, familyMemberId: 'M1' }
  const bud = (expenses, income) => ({ ...budget(expenses, income), started: true })
  const home = row('groceries', 'Home', 20000), rent = row('rent', 'Shop rent', 12000)

  it('₹20,000 a month with ₹12,000 rent: from ₹80 lakh to ₹32 lakh', () => {
    const f = goalWithIncome(goal, {}, bud([home], [rent]), {}, now)
    expect(f).toMatchObject({ spend: 20000, inc: 12000, pay: 8000, target: 3200000, was: { pay: 20000, target: 8000000 }, incNames: ['Shop rent'] })
    // the sheet without a retirement age: the rate is read back from the goal's own numbers
    expect(goalWithIncome({ ...goal, retirementAge: null, createdDate: '2026-06-30' }, {}, bud([home], [rent]), {}, now).target).toBe(3200000)
    expect(rateOf({ ...goal, retirementAge: null, createdDate: '2026-06-30' })).toBeCloseTo(0.03)
  })

  it('asks also when the goal forgot the health premium, and then counts it', () => {
    const b = { ...bud([home], [rent]), auto: [{ group: 'premium', name: 'Health', month: 3000, after: 3000 }] }
    expect(goalWithIncome(goal, {}, b, {}, now)).toMatchObject({ spend: 23000, inc: 12000, pay: 11000 })
  })

  it('does not ask again once counted or left out, nor when the goal already has a smaller number', () => {
    const b = bud([home], [rent])
    expect(goalWithIncome(goal, { noInc: true }, b, {}, now)).toBe(null)
    expect(goalWithIncome({ ...goal, monthlyExpenses: 8000 }, { spend: 20000, inc: 12000 }, b, {}, now)).toBe(null)
    expect(goalWithIncome({ ...goal, monthlyExpenses: 8000, targetAmount: 3200000 }, {}, b, {}, now)).toBe(null)   // the rent was taken off by hand
    expect(goalWithIncome(goal, {}, bud([home], []), {}, now)).toBe(null)                                            // no rent, nothing that ends
    expect(goalWithIncome(goal, {}, b, { incUsed: 12000 }, now)).toBe(null)                                          // the other parent's goal counts it
    expect(goalWithIncome(goal, {}, { ...b, started: false }, {}, now)).toBe(null)
    // saved in the form with the rent left empty: still asked
    expect(goalWithIncome(goal, { spend: 20000 }, b, {}, now)?.pay).toBe(8000)
  })

  it('keeps a bigger number the family chose, and only takes the rent off it', () => {
    expect(goalWithIncome({ ...goal, monthlyExpenses: 50000, targetAmount: 20000000 }, {}, bud([home], [rent]), {}, now)).toMatchObject({ spend: 50000, pay: 38000, some: [] })
  })

  it('stops counting an EMI for life when it ends soon after retiring', () => {
    const b = { ...bud([row('groceries', 'Home', 50000)], []), auto: [{ group: 'emi', name: 'Home Loan', month: 15000, endMonth: 2031 * 12 + 5 }] }
    const g = { ...goal, targetDate: '2030-07-01', retirementAge: 60, monthlyExpenses: 65000, targetAmount: Math.round((12 * 65000 / 0.04) * 1.06 ** 3.52) }
    const f = goalWithIncome(g, {}, b, {}, now)
    expect(f).toMatchObject({ spend: 50000, pay: 50000, extra: 15000 * 12 })
    expect(f.target).toBeLessThan(g.targetAmount * 0.8)
  })

  it('keeps it with the goal, and drops it when the goal\'s monthly amount is changed elsewhere', () => {
    const some = [{ name: 'School fees', amount: 15000, end: 2032 * 12 + 11 }]
    const all = nextGoalExtras({}, 'G1', { asOf: '2026-12-25', spend: 20000, inc: 12000, some })
    expect(all.G1).toEqual({ repeat: 0, payYears: 1, asOf: '2026-12-25', spend: 20000, inc: 12000, some })
    expect(nextGoalExtras(all, 'G1', { asOf: '2026-12-25', spend: 20000, inc: 12000, some })).toBe(null)   // the same: nothing to write
    const settings = { GoalExtras: JSON.stringify(all) }
    expect(withGoalExtras([{ ...goal, monthlyExpenses: 8000 }], settings)[0].retPay).toEqual({ spend: 20000, inc: 12000, some })
    expect(withGoalExtras([{ ...goal, monthlyExpenses: 15000 }], settings)[0].retPay).toBeUndefined()
    expect(nextGoalExtras({}, 'G1', { noInc: true }).G1).toMatchObject({ noInc: true })
  })
})
