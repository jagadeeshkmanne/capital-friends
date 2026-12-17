// Income & expenses: whose income it is, and the check every 6 months (utils/budget.js)
import { describe, it, expect } from 'vitest'
import { linesToCheck, checkedOn, monthsSinceCheck, guessMember, needsWhose, ymd, EARNED, retireYearOf, retireYears, isLive, budgetTotals, autoRows, detectKind, INCOME_KINDS, KIND_WORDS } from './budget'

const now = new Date(2026, 11, 15)
// an id made the way the app makes one: a letter, then the time it was added
const idAt = (d, p = 'e') => `${p}${d.getTime().toString(36)}ab12`

describe('Income & expenses: keeping it right', () => {
  it('knows when a line was last confirmed: its check date, else the day it was added', () => {
    expect(ymd(checkedOn({ id: idAt(new Date(2026, 1, 3)) }, now))).toBe('2026-02-03')
    expect(ymd(checkedOn({ id: idAt(new Date(2026, 1, 3)), checked: '2026-11-20' }, now))).toBe('2026-11-20')
    expect(checkedOn({ id: 'in1' }, now)).toBeNull()                         // an id without a time: not known
    expect(checkedOn({ id: idAt(new Date(2027, 5, 1)) }, now)).toBeNull()    // a time in the future: not believed
    expect(monthsSinceCheck({ checked: '2026-06-15' }, now)).toBe(6)
    expect(monthsSinceCheck({ checked: '2026-06-20' }, now)).toBe(5)
    expect(monthsSinceCheck({ id: 'x' }, now)).toBeNull()
  })

  it('asks again after 6 months, or when never confirmed, and only for lines still counted', () => {
    const b = {
      income: [
        { id: idAt(new Date(2026, 1, 1), 'i'), kind: 'salary', member: 'M1', amount: 1, till: 'retire' },   // 10 months
        { id: idAt(new Date(2026, 10, 1), 'i'), kind: 'rent', amount: 1, till: 'always' },                  // 1 month
      ],
      expenses: [
        { id: idAt(new Date(2025, 0, 5)), kind: 'groceries', amount: 1, checked: '2026-09-01' },            // checked 3 months ago
        { id: idAt(new Date(2025, 0, 5)), kind: 'school', amount: 1, till: '2025' },                        // ended: never asked
        { id: idAt(new Date(2026, 5, 14)), kind: 'fun', amount: 1 },                                         // 6 months
        { id: idAt(new Date(2026, 5, 16)), kind: 'maid', amount: 1 },                                        // not quite 6
        { id: 'ex9', kind: 'medical', amount: 1 },                                                           // never
      ],
    }
    const c = linesToCheck(b, 2041, now)
    expect(c.rows.map((x) => x.r.kind)).toEqual(['salary', 'fun', 'medical'])
    expect([c.stale, c.whose]).toEqual([3, 0])
  })

  it('asks whose it is for income from work, at any age, and not for other income or expenses', () => {
    expect([...EARNED]).toEqual(['salary', 'business', 'freelance'])
    expect(needsWhose({ kind: 'salary' })).toBe(true)
    expect(needsWhose({ kind: 'freelance', member: 'M2' })).toBe(false)
    expect(needsWhose({ kind: 'rent' })).toBe(false)
    const b = { income: [{ id: idAt(new Date(2026, 11, 1), 'i'), kind: 'business', amount: 1, till: 'retire' }, { id: idAt(new Date(2026, 11, 1), 'i'), kind: 'pension', amount: 1 }], expenses: [] }
    const c = linesToCheck(b, null, now)
    expect(c.rows.map((x) => [x.r.kind, x.stale, x.whose])).toEqual([['business', false, true]])
    expect([c.stale, c.whose]).toEqual([0, 1])
  })

  it('finds the person a line is named after, only when exactly one active member fits', () => {
    const mem = [{ memberId: 'M1', memberName: 'Ravi Verma' }, { memberId: 'M2', memberName: 'Ananya Verma' },
      { memberId: 'M3', memberName: 'Ravi Kumar', status: 'Inactive' }, { memberId: 'M4', memberName: 'Aarav Verma' }]
    expect(guessMember('Salary – Ravi', mem)).toBe('M1')
    expect(guessMember('Ananya consulting', mem)).toBe('M2')
    expect(guessMember('Salary', mem)).toBe('')
    expect(guessMember('Ravindra pay', mem)).toBe('')                         // a longer word is not the name
    expect(guessMember('Ravi and Ananya rent', mem)).toBe('')                 // two people: no guess
    expect(guessMember('Salary – Ravi', [...mem, { memberId: 'M5', memberName: 'Ravi Shah' }])).toBe('')
  })

  it('does not take a check date still to come: such a line is due', () => {
    expect(checkedOn({ id: 'x', checked: '2027-11-30' }, now)).toBeNull()
    expect(linesToCheck({ income: [], expenses: [{ id: 'x', kind: 'groceries', amount: 1, checked: '2027-11-30' }] }, 2046, now).rows).toHaveLength(1)
  })

  it("ends a line \"until I retire\" at its own person's retirement, and a retirement already reached does not end the others'", () => {
    const goals = [{ goalType: 'Retirement', familyMemberId: 'M1', targetDate: '2025-06-30' }, { goalType: 'Retirement', familyMemberId: 'M2', targetDate: '2041-06-30' }]
    expect(retireYearOf(goals, now)).toBe(2041)                   // the first still to come
    const by = retireYears(goals)
    expect(isLive({ till: 'retire', member: 'M1' }, 2041, now, by)).toBe(false)   // Ravi retired in 2025
    expect(isLive({ till: 'retire', member: 'M2' }, 2041, now, by)).toBe(true)    // Ananya works until 2041
    expect(isLive({ till: 'retire', member: 'M3' }, null, now, {})).toBe(true)    // nobody has a retirement goal yet
  })

  it('leaves out what ends (school fees, loans) from "after you retire" when there is no retirement goal yet', () => {
    const b = { income: [{ id: 'i', kind: 'salary', member: 'M1', amount: 100000, till: 'retire' }],
      expenses: [{ id: 'e1', kind: 'groceries', amount: 20000, till: 'always' }, { id: 'e2', kind: 'school', amount: 240000, per: 'year', till: '2030' }] }
    const auto = autoRows({ liabilityList: [{ liabilityId: 'L', liabilityType: 'Home Loan', outstandingBalance: 3150000, emiAmount: 38500, interestRate: 8.4, status: 'Active' }], retireYear: null, now })
    expect(budgetTotals(b, auto, null, now).after).toBe(20000)
  })

  it('does not count, and asks about, income of someone no longer in Members', () => {
    const b = { income: [{ id: 'i1', kind: 'salary', member: 'M1', amount: 185000, checked: '2026-12-01' }, { id: 'i2', kind: 'salary', member: 'M2', amount: 92000, checked: '2026-12-01' }], expenses: [] }
    const gone = (r) => r.member === 'M2'
    expect(budgetTotals(b, [], 2046, now, { gone }).income).toBe(185000)
    const c = linesToCheck(b, 2046, now, { ids: new Set(['M1']) })
    expect(c.rows.map((x) => [x.r.id, x.whose, x.gone])).toEqual([['i2', true, true]])
  })

  it('takes rent for rent, even next to a word of another kind', () => {
    const k = (t) => detectKind(INCOME_KINDS, KIND_WORDS.income, t)
    expect([k('Shop rent'), k('Rent from shop'), k('Pay from rental property'), k('Salary – Ravi'), k('Business profit')]).toEqual(['rent', 'rent', 'rent', 'salary', 'business'])
  })
})
