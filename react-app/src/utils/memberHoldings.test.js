import { describe, it, expect } from 'vitest'
import { memberHoldings, moveSteps } from './memberHoldings'

const d = {
  investmentAccounts: [{ accountId: 'A1', accountName: 'Zerodha - Ravi', memberId: 'M1', status: 'Active', bankAccountId: 'B1' }, { accountId: 'A2', memberId: 'M2', status: 'Active' }],
  mfPortfolios: [{ portfolioId: 'P1', investmentAccountId: 'A1', ownerId: 'M1', status: 'Active' }, { portfolioId: 'P2', investmentAccountId: 'A2', ownerId: 'M2' }],
  mfHoldings: [{ portfolioId: 'P1', units: 10, currentValue: 500000 }, { portfolioId: 'P1', units: 0, currentValue: 9 }, { portfolioId: 'P2', units: 5, currentValue: 70000 }],
  stockPortfolios: [{ portfolioId: 'S1', ownerId: 'M1', portfolioName: 'Kite' }],
  stockHoldings: [{ portfolioId: 'S1', quantity: 3, currentValue: 30000 }],
  otherInvList: [{ investmentId: 'O1', investmentName: 'FD', familyMemberId: 'M1', currentValue: 100000, status: 'Active' }, { investmentId: 'O2', familyMemberId: 'M1', currentValue: 5, status: 'Sold' },
    { investmentId: 'O3', investmentType: 'Money lent', investmentName: 'Suresh', familyMemberId: 'M1', currentValue: 20000, status: 'Active' }],
  banks: [{ accountId: 'B1', accountName: 'HDFC Savings', memberId: 'M1', status: 'Active' }],
  liabilityList: [{ liabilityId: 'L1', liabilityType: 'Home Loan', lenderName: 'SBI', familyMemberId: 'M1', outstandingBalance: 300000, status: 'Active' }],
  reminderList: [{ reminderId: 'R1', title: 'FD renews', familyMemberId: 'M1', status: 'Pending' }],
  insurancePolicies: [{ policyId: 'I1', policyName: 'Term plan', memberId: 'M1', status: 'Active' }],
  goalList: [{ goalId: 'G1', goalName: 'Retirement', familyMemberId: 'M1', isActive: true }],
}

describe("a member's money", () => {
  it('lists what they have: money that moves, policies and goals that stay', () => {
    const h = memberHoldings('M1', d)
    expect(h.groups.map((g) => [g.key, g.items.length, g.move])).toEqual([
      ['accounts', 1, true], ['stocks', 1, true], ['other', 2, true], ['banks', 1, true], ['loans', 1, true], ['reminders', 1, true], ['policies', 1, false], ['goals', 1, false]])
    expect(h.groups[0].value).toBe(500000)   // the funds in the Zerodha account (a sold-out fund counts nothing)
    expect(h.value).toBe(500000 + 30000 + 120000 - 300000)
    expect(h.count).toBe(7)
  })
  it('someone with nothing has nothing to move', () => {
    expect(memberHoldings('M9', d)).toEqual({ groups: [], value: 0, count: 0 })
  })
  it('moving: every record saved with the new member, the accounts before what follows them', () => {
    const s = moveSteps('M1', 'M2', d)
    expect(s.map((x) => x.kind)).toEqual(['bank', 'account', 'stocks', 'other', 'other', 'loan', 'reminder'])
    expect(s.find((x) => x.kind === 'account').data).toMatchObject({ accountId: 'A1', memberId: 'M2', bankAccountId: 'B1' })
    expect(s.find((x) => x.kind === 'stocks').data.ownerId).toBe('M2')
    expect(s.filter((x) => x.kind === 'other').every((x) => x.data.familyMember === 'M2' && x.data.familyMemberId === 'M2')).toBe(true)
    expect(s.find((x) => x.kind === 'loan').data.familyMemberId).toBe('M2')
    expect(s.some((x) => x.id === 'I1' || x.id === 'G1')).toBe(false)   // a policy and a goal stay
  })
})
