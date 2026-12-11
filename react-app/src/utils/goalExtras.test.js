import { describe, it, expect } from 'vitest'
import { withGoalExtras, payYearsOf, defaultPayYears } from './goalExtras'

describe('paid over several years: the default for education', () => {
  const edu = { goalId: 'E1', goalType: 'Child Education' }
  const car = { goalId: 'C1', goalType: 'Vehicle' }
  const ret = { goalId: 'R1', goalType: 'Retirement' }
  it('education is planned over 4 years when nothing was chosen; other goals at once', () => {
    expect(defaultPayYears(edu)).toBe(4)
    expect(defaultPayYears(car)).toBe(1)
    expect(defaultPayYears(ret)).toBe(1)
    const out = withGoalExtras([edu, car, ret], {})
    expect(out[0]).toMatchObject({ payYears: 4 })
    expect(out[1]).toBe(car)
    expect(out[2]).toBe(ret)
  })
  it('an old "All at once" (the form only started there) becomes 4 years; one chosen in the form stays', () => {
    expect(payYearsOf(edu, { repeat: 0, payYears: 1 })).toBe(4)
    expect(payYearsOf(edu, { repeat: 0, payYears: 1, picked: true })).toBe(1)
    expect(payYearsOf(edu, { payYears: 3 })).toBe(3)
  })
  it('a part-paid goal keeps the years it has left, even the last one', () => {
    expect(payYearsOf(edu, { payYears: 1, orig: { amount: 2000000, payYears: 4 } })).toBe(1)
    const out = withGoalExtras([edu], { GoalExtras: JSON.stringify({ E1: { payYears: 2, orig: { amount: 2000000, payYears: 4 } } }) })
    expect(out[0]).toMatchObject({ payYears: 2, origAmount: 2000000, origPayYears: 4 })
  })
  it('the same array comes back when no goal changes', () => {
    const goals = [car, ret]
    expect(withGoalExtras(goals, {})).toBe(goals)
  })
})
