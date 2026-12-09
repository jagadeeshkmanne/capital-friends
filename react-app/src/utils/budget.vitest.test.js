import { describe, it, expect } from 'vitest'
import { readBudget, budgetValue, perMonth, autoRows, budgetTotals, retireYearOf, tillText, isLive } from './budget'

const now = new Date(2026, 11, 9)
const budget = {
  income: [{ id: 'i1', kind: 'salary', name: 'Salary', amount: 150000, per: 'month', till: 'retire' }],
  expenses: [
    { id: 'e1', kind: 'groceries', name: 'Groceries', amount: 15000, per: 'month', till: 'always' },
    { id: 'e2', kind: 'school', name: 'School fees', amount: 120000, per: 'year', till: '2032' },
    { id: 'e3', kind: 'travel', name: 'Fuel & travel', amount: 6000, per: 'month', till: 'retire' },
  ],
}

describe('Income & expenses', () => {
  it('reads what it saved, and survives a bad value', () => {
    expect(readBudget({ Budget: budgetValue(budget) })).toEqual(budget)
    expect(readBudget({ Budget: 'not json' })).toEqual({ income: [], expenses: [] })
    expect(readBudget(null)).toEqual({ income: [], expenses: [] })
  })
  it('stops counting a row after its last year, without deleting it', () => {
    const later = new Date(2034, 0, 5)
    expect(isLive(budget.expenses[1], 2041, now)).toBe(true)
    expect(isLive(budget.expenses[1], 2041, later)).toBe(false)          // school fees until 2032
    expect(isLive(budget.income[0], 2041, new Date(2042, 0, 1))).toBe(false)   // salary after retiring
    expect(budgetTotals(budget, [], 2041, later).spend).toBe(21000)       // groceries + travel; school fees ended
  })
  it('spreads a yearly amount over 12 months', () => {
    expect(perMonth(budget.expenses[1])).toBe(10000)
  })
  it('finds the first retirement year', () => {
    expect(retireYearOf([{ goalType: 'Retirement', targetDate: '2045-03-01' }, { goalType: 'Retirement', targetDate: '2041-06-01' }, { goalType: 'Car', targetDate: '2030-01-01' }])).toBe(2041)
    expect(retireYearOf([])).toBe(null)
    expect(tillText('retire', 2041)).toBe('until you retire (2041)')
    expect(tillText('2032', 2041)).toBe('until 2032')
  })
  it('fills in EMIs, premiums, SIPs and contributions, and adds it all up', () => {
    const auto = autoRows({
      now, retireYear: 2041,
      liabilityList: [
        { liabilityId: 'L1', liabilityType: 'Home Loan', lenderName: 'HDFC', emiAmount: 45000, outstandingBalance: 4000000, interestRate: 8.5, status: 'Active' },
        { liabilityId: 'L2', liabilityType: 'Car Loan', emiAmount: 12000, outstandingBalance: 100000, interestRate: 9, status: 'Closed' },
      ],
      insurancePolicies: [
        { policyId: 'P1', policyType: 'Term Life', premium: 24000, premiumFrequency: 'Annual', status: 'Active' },
        { policyId: 'P2', policyType: 'Health', premium: 3000, premiumFrequency: 'Monthly', status: 'Active' },
      ],
      mfTransactions: [],
      otherInvList: [
        { investmentId: 'O1', investmentType: 'PPF', dynamicFields: '{"monthlyContribution":12500}' },
        { investmentId: 'O2', investmentType: 'EPF', dynamicFields: { monthlyContribution: 7200 } },
      ],
    })
    expect(auto.map((r) => r.key)).toEqual(['emi:L1', 'ins:P1', 'ins:P2', 'inv:O1'])   // closed loan and EPF left out
    const emi = auto.find((r) => r.key === 'emi:L1')
    expect(emi.endText).toMatch(/until \w{3} 20\d\d/)
    const t = budgetTotals(budget, auto, 2041)
    expect(t.income).toBe(150000)
    expect(t.spend).toBe(31000)
    expect(t.emi).toBe(45000)
    expect(t.premium).toBe(5000)        // 24,000 a year + 3,000 a month
    expect(t.invest).toBe(12500)
    expect(t.spare).toBe(150000 - 31000 - 45000 - 5000 - 12500)
    // a new EMI: 56,500 is left over, but all EMIs within 40% of 1.5 L leaves room for 15,000 only
    expect(t.emiShare).toBeCloseTo(0.3)
    expect(t.emiOk).toBe(15000)
    expect(t.emiStretch).toBe(15000)
    // after retiring: groceries goes on, school fees (2032) and travel (until retiring) stop, term cover stops, health
    // goes on, and the home loan only if it runs past 2041
    const loanAfter = emi.after
    expect(t.after).toBe(15000 + 3000 + loanAfter)
  })
})
