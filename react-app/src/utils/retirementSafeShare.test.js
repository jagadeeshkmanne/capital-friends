import { describe, it, expect } from 'vitest'
import { retirementSafeShare, BUCKET_SAFE_MONTHS } from './retirementBuckets'
import { goalWant } from './goalPool'

const now = new Date(2026, 11, 10)
const ret = (yearsLeft, extra = {}) => ({ goalId: 'r', goalType: 'Retirement', targetAmount: 45000000, monthlyExpenses: 80000, expectedInflation: 0,
  createdDate: '2026-01-01', targetDate: new Date(now.getTime() + yearsLeft * 365.25 * 864e5).toISOString(), ...extra })

describe('retirement: the safe part is the Income + Stability buckets in rupees', () => {
  it('more than 5 years left, or no monthly spending: the glide path decides', () => {
    expect(retirementSafeShare(ret(8), 8, 5000000, now)).toBeNull()
    expect(retirementSafeShare(ret(3, { monthlyExpenses: 0 }), 3, 5000000, now)).toBeNull()
  })
  it('5 years left: the glide path\'s 25% safe; at retirement: the buckets (7 years of spending) of the goal amount', () => {
    expect(retirementSafeShare(ret(5), 5, 30000000, now)).toBeCloseTo(0.25, 5)
    const atRet = (80000 * BUCKET_SAFE_MONTHS) / 45000000   // ₹67.2 L of ₹4.5 Cr ≈ 15%
    expect(retirementSafeShare(ret(0.0001), 0.0001, 40000000, now)).toBeCloseTo(atRet, 3)
    expect(retirementSafeShare(ret(2.5), 2.5, 30000000, now)).toBeCloseTo(0.5 * 0.25 + 0.5 * atRet, 5)   // halfway
  })
  it('retired: 7 years of today\'s spending of what it holds, never more than all of it', () => {
    expect(retirementSafeShare(ret(-2), 0, 20000000, now)).toBeCloseTo((80000 * 84) / 20000000, 5)
    expect(retirementSafeShare(ret(-2), 0, 3000000, now)).toBe(1)
  })
  it('spending grown by inflation makes the buckets bigger', () => {
    const plain = retirementSafeShare(ret(0.0001), 0.0001, 40000000, now)
    const inflated = retirementSafeShare(ret(0.0001, { expectedInflation: 0.06 }), 0.0001, 40000000, now)
    expect(inflated).toBeGreaterThan(plain)
  })
  it('the pool uses it too: 2 years before retiring, the equity it asks for comes from the buckets', () => {
    const w = goalWant(ret(2), now)
    const share = retirementSafeShare(ret(2), w.years, w.want, now)
    expect(w.eq).toBeCloseTo(1 - share, 5)
    expect(w.eq).not.toBeCloseTo(0.75, 2)   // no longer the fixed 75%
  })
})
