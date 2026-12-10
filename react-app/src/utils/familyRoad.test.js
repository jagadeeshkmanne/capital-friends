import { describe, it, expect } from 'vitest'
import { goalYears, goalToday, payPlan, BIG_MOVE } from './familyRoad'
import { getGoalAllocation, payParts } from '../data/glidePath'

const Y = 2026
const plan = (goal, o) => ({ goal, sip: o.sip || 0, r: o.r || 0.1, isRet: goal.goalType === 'Retirement', years: o.years, target: goal.targetAmount, has: o.has, eqTarget: o.eqTarget, att: o.att, bucketMode: o.bucketMode })
const epfAtt = (epf, mf, eq = mf) => ({ equity: eq, items: [{ kind: 'other', value: epf, holding: { investmentType: 'EPF' } }, { kind: 'mf', value: mf }] })

describe('a goal year by year', () => {
  const far = plan({ goalId: 'far', goalName: 'College', goalType: 'Education', targetAmount: 6000000, targetDate: '2039-06-01' }, { years: 12.5, has: 1500000, sip: 15000, eqTarget: 85 })
  it('follows the glide path by years left: 85 · 75 · 65 · 50 · 30 · 10, then it is paid', () => {
    const ys = Object.fromEntries(goalYears(far, Y).map((c) => [c.y, c]))
    expect([2027, 2028, 2029, 2031, 2032, 2033, 2034, 2035, 2036, 2037, 2038].map((y) => ys[y].eq)).toEqual([85, 85, 75, 75, 65, 65, 50, 50, 30, 30, 10])
    expect(ys[2039]).toMatchObject({ k: 'pay', pay: 6000000, v: 0 })
    expect(ys[2034].drop).toBe(15)
    expect(ys[2034].move).toBeCloseTo(ys[2034].v * 0.15, 0)
  })
  it('a date already reached: due now with what is ready', () => {
    const car = plan({ goalId: 'car', goalType: 'Vehicle', targetAmount: 800000, targetDate: '2026-03-01' }, { years: -0.8, has: 790000, eqTarget: 0 })
    expect(goalYears(car, Y)[0]).toMatchObject({ k: 'pay', due: true, pay: 790000, v: 0 })
  })
})

describe('a goal paid over several years', () => {
  const g = { goalId: 'c4', goalType: 'Education', targetAmount: 4000000, payYears: 4, expectedInflation: 0.08, expectedCAGR: 0.1, targetDate: '2030-07-01' }
  const c4 = plan(g, { years: 3.6, has: 2500000, sip: 20000, eqTarget: 40 })
  it('each later payment grows with the fees: 10 L, 10.8 L, 11.66 L, 12.6 L', () => {
    expect(payParts(g).map((x) => Math.round(x))).toEqual([1000000, 1080000, 1166400, 1259712])
    const pays = goalYears(c4, Y).filter((c) => c.k === 'pay')
    expect(pays.map((c) => [c.y, c.part, Math.round(c.pay)])).toEqual([[2030, 1, 1000000], [2031, 2, 1080000], [2032, 3, 1166400], [2033, 4, 1259712]])
    expect(pays[0].eq).toBeGreaterThan(pays[2].eq)    // what is left gets safer as the last payments come near
    expect(pays[3].v).toBe(0)
  })
  it('the payment plan: each year with its own glide path, later ones with more equity', () => {
    const rows = payPlan(c4, Y)
    expect(rows.map((r) => r.y)).toEqual([2030, 2031, 2032, 2033])
    expect(rows[0].equity).toBeLessThan(rows[3].equity)
    const mix = getGoalAllocation(g, 3.6)
    expect(mix.parts.map((x) => x.equity)).toEqual(rows.map((r) => r.equity))
  })
})

describe('retirement', () => {
  const ret = (o) => plan({ goalId: 'ret', goalName: 'Retirement', goalType: 'Retirement', targetAmount: 50000000, monthlyExpenses: 100000, expectedInflation: 0.06, createdDate: '2026-01-01', targetDate: '2036-04-01' }, o)
  it('before its last 5 years: the glide path, never more equity than EPF / PPF allow', () => {
    const ys = Object.fromEntries(goalYears(ret({ years: 9.3, has: 10700000, sip: 60000, eqTarget: 84, att: epfAtt(4300000, 6400000) }), Y).map((c) => [c.y, c]))
    expect(ys[2026]).toMatchObject({ eq: 60, capped: true })
    expect(ys[2028].eq).toBeGreaterThan(60)                   // SIPs go to funds, EPF stays in debt
    expect([2026, 2027, 2028, 2029, 2030].every((y) => ys[y].k === 'hold')).toBe(true)
  })
  it('its last 5 years build the 3 buckets (Income only in the last 2), then it retires', () => {
    const ys = goalYears(ret({ years: 9.3, has: 10700000, sip: 60000, eqTarget: 84 }), Y)
    const build = ys.filter((c) => c.k === 'build')
    expect(build.map((c) => [c.y, c.step, c.incomeToo])).toEqual([[2031, 1, false], [2032, 2, false], [2033, 3, false], [2034, 4, true], [2035, 5, true]])
    const at = ys.find((c) => c.k === 'retire')
    expect(at.y).toBe(2036)
    expect(at.buckets.income).toBeCloseTo(at.income * 24, 0)
    expect(at.buckets.stability).toBeCloseTo(at.income * 60, 0)
    expect(at.buckets.growth).toBeCloseTo(at.v - at.income * 84, 0)
  })
  it('today in its last 5 years: its 3 buckets, not an equity %', () => {
    const t = goalToday(ret({ years: 3, has: 30000000, eqTarget: 75, bucketMode: true }))
    expect(t.buckets.income).toBeGreaterThan(0)
    expect(t.needEq).toBeUndefined()
  })
})

describe('today for one goal', () => {
  it('EPF / PPF count as debt: equity it needs is capped at the rest of its money', () => {
    const t = goalToday({ has: 10700000, eqTarget: 84, att: epfAtt(4300000, 6400000) })
    expect(t.needEq).toBe(6400000)
    expect(t.needDebt).toBe(4300000)
    expect(t.capped).toBe(true)
  })
  it('a small change is left to new SIPs', () => { expect(BIG_MOVE).toBe(5) })
})
