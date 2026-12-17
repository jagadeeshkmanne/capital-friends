import { describe, it, expect } from 'vitest'
import { detectKind, kindMatches, EXPENSE_KINDS, INCOME_KINDS, KIND_WORDS } from './budget'

const ex = (t) => detectKind(EXPENSE_KINDS, KIND_WORDS.expense, t)
const inc = (t) => detectKind(INCOME_KINDS, KIND_WORDS.income, t)
const shown = (t) => kindMatches(EXPENSE_KINDS.filter(([k]) => k !== 'other'), KIND_WORDS.expense, t).map(([k]) => k)

describe('typed expense names find their kind', () => {
  it.each([
    ['Groceries', 'groceries'], ['groceries ', 'groceries'], ['Monthly grocery', 'groceries'], ['Electricity bill', 'power'], ['LPG cylinder', 'power'],
    ["Diya's school fees", 'school'], ['School van', 'school'], ['Music class', 'tuition'], ['College hostel', 'college'],
    ['Petrol', 'travel'], ['Uber rides', 'travel'], ['Mobile recharge', 'phone'], ['Doctor visit', 'medical'], ['Home loan EMI', 'loan'],
    ['House rent', 'rent'], ['Cook', 'maid'], ['Society maintenance', 'maintenance'], ['Eating out', 'fun'], ['Swiggy', 'fun'],
  ])('%s -> %s', (t, k) => expect(ex(t)).toBe(k))
  it.each([['Gym'], ['Netflix'], ['Business lunch'], ['Pet food for Bruno'], ['']])('%s -> other (or a fitting kind)', (t) => {
    // Business lunch must not be "bus" (travel); pet food is food -> groceries is fine, the rest are Other
    const k = ex(t)
    expect(k === 'other' || (t === 'Pet food for Bruno' && k === 'groceries')).toBe(true)
  })
})

describe('typed income names find their kind', () => {
  it.each([['Salary – Ravi', 'salary'], ['Rent from the flat', 'rent'], ["Dad's pension", 'pension'], ['FD interest', 'interest'], ['Consulting', 'freelance'], ['Lottery', 'other']])(
    '%s -> %s', (t, k) => expect(inc(t)).toBe(k))
})

describe('the list narrows while typing', () => {
  it('shows every kind when empty', () => expect(shown('').length).toBe(EXPENSE_KINDS.length - 1))
  it('a name start comes first', () => expect(shown('sc')[0]).toBe('school'))
  it('everyday words find the kind', () => { expect(shown('elec')).toContain('power'); expect(shown('petrol')).toContain('travel'); expect(shown('netf')).toEqual([]) })
})
