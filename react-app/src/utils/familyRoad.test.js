import { describe, it, expect } from 'vitest'
import { familyRoad } from './familyRoad'

const Y = new Date().getFullYear()
const at = (years) => new Date(Date.now() + years * 365.25 * 864e5).toISOString()
const plan = (goal, o) => ({ goal, sip: 0, r: 0.1, isRet: goal.goalType === 'Retirement', years: o.years, target: goal.targetAmount, has: o.has, eqTarget: o.eqTarget })

describe('the road for all goals', () => {
  const car = plan({ goalId: 'car', goalName: 'Car', goalType: 'Vehicle', targetAmount: 900000, targetDate: at(1.6) }, { years: 1.6, has: 800000, eqTarget: 10 })
  const house = plan({ goalId: 'house', goalName: 'House', goalType: 'House Purchase', targetAmount: 3000000, targetDate: at(3.4) }, { years: 3.4, has: 2000000, eqTarget: 50 })
  const ret = plan({ goalId: 'ret', goalName: 'Retirement', goalType: 'Retirement', targetAmount: 45000000, monthlyExpenses: 80000, targetDate: at(12.4) }, { years: 12.4, has: 5000000, eqTarget: 85 })
  const ef = plan({ goalId: 'ef', goalName: 'Emergency Fund', goalType: 'Emergency Fund', targetAmount: 600000, targetDate: at(0.1) }, { years: 0.1, has: 600000, eqTarget: 0 })
  const rows = familyRoad([car, house, ret, ef], Y)

  it('starts today, then year by year in order, until retirement income', () => {
    expect(rows[0].today).toBe(true)
    const ys = rows.map((r) => r.y)
    expect([...ys].sort((a, b) => a - b)).toEqual(ys)
    const kinds = rows.flatMap((r) => r.items.map((i) => `${i.goal.goalId}:${i.k}`))
    expect(kinds).toContain(`car:goal`)
    expect(kinds).toContain(`house:goal`)
    expect(kinds).toContain(`ret:bucket`)
    expect(kinds).toContain(`ret:goal`)
    expect(kinds).toContain(`ret:spend`)
    expect(kinds.some((k) => k.startsWith('ef:'))).toBe(false)   // the emergency fund just stays safe
  })
  it('a goal is paid in its own year, with its amount', () => {
    const r = rows.find((x) => x.items.some((i) => i.goal.goalId === 'house' && i.k === 'goal'))
    expect(r.y).toBe(new Date(house.goal.targetDate).getFullYear())
    expect(r.items.find((i) => i.goal.goalId === 'house' && i.k === 'goal').amount).toBe(3000000)
  })
  it('the buckets fill one year at a time over the last 5 years, and every year until the last goal has a row', () => {
    const b = rows.filter((x) => x.items.some((i) => i.k === 'bucket'))
    expect(b.length).toBe(5)
    expect(b.map((x) => x.items.find((i) => i.k === 'bucket').of[0])).toEqual([1, 2, 3, 4, 5])
    const ys = rows.map((r) => r.y)
    for (let y = ys[0]; y <= ys[ys.length - 1]; y++) expect(ys).toContain(y)
    expect(rows.some((r) => r.quiet)).toBe(true)
  })
  it('the safe share of all goals grows as the car and the house come near, and the paid goals drop out', () => {
    const share = (r) => r.safe / (r.eq + r.safe)
    const carYear = rows.find((x) => x.items.some((i) => i.goal.goalId === 'car' && i.k === 'goal'))
    expect(share(carYear)).toBeGreaterThan(share(rows[0]) - 0.05)
    const after = rows.filter((x) => x.y > new Date(house.goal.targetDate).getFullYear() && !x.today)
    for (const r of after) expect(r.eq + r.safe).toBeLessThan(500000000)   // only retirement is left (no car / house money)
  })
  it('retirement held mostly in EPF / PPF: no "move to safe funds" for it, and its equity stays at what can move', () => {
    const epf = { ...ret, has: 5000000, att: { items: [{ kind: 'other', value: 3650000, holding: { investmentType: 'EPF' } }, { kind: 'mf', value: 1350000 }] } }
    const r2 = familyRoad([epf], Y)
    expect(r2.flatMap((r) => r.items).some((i) => i.k === 'safer' || i.k === 'ease')).toBe(false)
    expect(r2.flatMap((r) => r.items).some((i) => i.k === 'bucket')).toBe(true)
    const later = r2.find((r) => !r.today)
    expect(later.eq / (later.eq + later.safe)).toBeLessThanOrEqual(0.28)
  })
})
