import { describe, it, expect } from 'vitest'
import { withGoalExtras, payYearsOf, defaultPayYears, nextGoalExtras } from './goalExtras'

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

describe('saving the goal form: what is kept', () => {
  const edu = { goalId: 'E1', goalType: 'Child Education' }
  const settingsOf = (map) => ({ GoalExtras: JSON.stringify(map) })
  it('"All at once" chosen for an education goal stays 1 year after saving (not the 4-year default)', () => {
    const next = nextGoalExtras({}, 'E1', { repeat: 0, payYears: 1, picked: true })
    expect(next).toEqual({ E1: { repeat: 0, payYears: 1, picked: true } })
    // the goal then has no payYears (the plan reads a missing value as 1 year); without the saved choice it was 4
    expect(Number(withGoalExtras([edu], settingsOf(next))[0].payYears) || 1).toBe(1)
    expect(withGoalExtras([edu], {})[0].payYears).toBe(4)
    expect(payYearsOf(edu, next.E1)).toBe(1)
  })
  it('over 4 years is kept; a goal saved with nothing to keep is dropped; nothing to drop: no write', () => {
    expect(nextGoalExtras({}, 'E1', { repeat: 0, payYears: 4, picked: true }).E1.payYears).toBe(4)
    expect(nextGoalExtras({ C1: { repeat: 2, payYears: 1 } }, 'C1', { repeat: 0, payYears: 1 })).toEqual({})
    expect(nextGoalExtras({}, 'C1', { repeat: 0, payYears: 1 })).toBe(null)
  })
  it('saving the same extras again writes nothing', () => {
    const all = { E1: { repeat: 1, payYears: 1, picked: true } }
    expect(nextGoalExtras(all, 'E1', { picked: true, payYears: 1, repeat: 1 })).toBe(null)
    expect(nextGoalExtras(all, 'E1', { repeat: 1, payYears: 4, picked: true }).E1.payYears).toBe(4)
  })
  it('a retirement goal keeps the day its expenses were saved', () => {
    const next = nextGoalExtras({}, 'R1', { repeat: 0, payYears: 1, asOf: '2026-12-19' })
    expect(next.R1.asOf).toBe('2026-12-19')
    expect(withGoalExtras([{ goalId: 'R1', goalType: 'Retirement' }], settingsOf(next))[0].expenseAsOf).toBe('2026-12-19')
  })
})
