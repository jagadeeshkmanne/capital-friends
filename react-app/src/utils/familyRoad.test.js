import { describe, it, expect } from 'vitest'
import { roadGrid, goalYears, BIG_MOVE } from './familyRoad'

const Y = 2026
const plan = (goal, o) => ({ goal, sip: o.sip || 0, r: o.r || 0.1, isRet: goal.goalType === 'Retirement', years: o.years, target: goal.targetAmount, has: o.has, eqTarget: o.eqTarget, att: o.att })
const epfAtt = (epf, mf) => ({ items: [{ kind: 'other', value: epf, holding: { investmentType: 'EPF' } }, { kind: 'mf', value: mf }] })

const ef = plan({ goalId: 'ef', goalName: 'Emergency fund', goalType: 'Emergency Fund', targetAmount: 600000, targetDate: '2026-12-31' }, { years: 0.05, has: 600000, eqTarget: 0 })
const kid = plan({ goalId: 'kid', goalName: 'College', goalType: 'Education', targetAmount: 4587000, targetDate: '2031-06-01' }, { years: 4.5, has: 2400000, sip: 25000, eqTarget: 50 })
const far = plan({ goalId: 'far', goalName: 'Second college', goalType: 'Education', targetAmount: 6000000, targetDate: '2039-06-01' }, { years: 12.5, has: 1500000, sip: 15000, eqTarget: 85 })
const ret = plan({ goalId: 'ret', goalName: 'Retirement', goalType: 'Retirement', targetAmount: 50000000, monthlyExpenses: 100000, expectedInflation: 0.06, createdDate: '2026-01-01', targetDate: '2036-04-01' },
  { years: 9.3, has: 10700000, sip: 60000, eqTarget: 84, att: epfAtt(4300000, 6400000) })

describe('the Goal road: every year, each goal and all goals', () => {
  const { cols, rows } = roadGrid([ret, far, kid, ef], Y)
  const col = (id) => cols.findIndex((p) => p.goal.goalId === id)
  const cell = (id, y) => rows.find((r) => r.y === y).cells[col(id)]

  it('has a row for every year from today until the last goal, and the emergency fund first, then by date', () => {
    expect(rows.map((r) => r.y)).toEqual(Array.from({ length: 2039 - Y + 1 }, (_, i) => Y + i))
    expect(cols.map((p) => p.goal.goalId)).toEqual(['ef', 'kid', 'ret', 'far'])
  })

  it('today adds up to what the family plan needs today (EPF / PPF count as debt)', () => {
    const want = [ef, kid, ret, far].reduce((t, p) => t + Math.min(p.has * (p.eqTarget / 100), p.has - (p.att ? 4300000 : 0)), 0)
    expect(Math.abs(rows[0].eq - want)).toBeLessThan(Math.max(1, want * 0.001))
    expect(rows[0].eq + rows[0].debt).toBe(600000 + 2400000 + 10700000 + 1500000)
  })

  it('each goal follows the glide path by years left: 85 · 75 · 65 · 50 · 30 · 10, then it is paid', () => {
    const eq = (y) => cell('far', y).eq
    expect([2027, 2028, 2029, 2031, 2032, 2033, 2034, 2035, 2036, 2037, 2038].map(eq)).toEqual([85, 85, 75, 75, 65, 65, 50, 50, 30, 30, 10])
    expect(cell('far', 2039)).toMatchObject({ k: 'pay', pay: 6000000 })
    expect([2027, 2028, 2029, 2030].map((y) => cell('kid', y).eq)).toEqual([50, 30, 30, 10])
    expect(cell('kid', 2028).drop).toBe(20)
    expect(cell('kid', 2028).move).toBeCloseTo(cell('kid', 2028).v * 0.2, 0)
  })

  it('a paid goal leaves the totals in its own year, so the jump shows next to "paid"', () => {
    const r30 = rows.find((r) => r.y === 2030), r31 = rows.find((r) => r.y === 2031)
    expect(r31.paid.map((x) => x.p.goal.goalId)).toEqual(['kid'])
    expect(cell('kid', 2032).k).toBe('done')
    const share = (r) => r.eq / (r.eq + r.debt)
    expect(share(r31)).toBeGreaterThan(share(r30))   // the college money was mostly debt: it is spent
  })

  it('retirement with EPF / PPF: equity is capped at the money that can move, and it keeps going after retiring', () => {
    expect(cell('ret', 2026)).toMatchObject({ eq: 60, capped: true })                  // today: what the family plan uses
    expect(cell('ret', 2028).eq).toBeGreaterThan(60)                                   // new SIPs go to funds, EPF stays in debt
    expect(cell('ret', 2028).capped).toBe(true)
    expect(rows.map((r) => r.cells[col('ret')]).every((c) => !(c.drop >= BIG_MOVE))).toBe(true)
    const at = cell('ret', 2036)
    expect(Math.abs(at.v * (1 - at.eq / 100) - at.income * 84)).toBeLessThan(at.v * 0.01)   // 7 years of expenses in debt
    expect(cell('ret', 2036)).toMatchObject({ k: 'retire' })
    expect(cell('ret', 2036).income).toBeGreaterThan(100000)
    for (const y of [2037, 2038, 2039]) {
      expect(cell('ret', y).k).toBe('retired')
      const r = rows.find((x) => x.y === y)
      expect(r.eq + r.debt).toBeGreaterThan(cell('ret', y).v)   // retirement money is still counted after retiring
    }
  })

  it('retirement without EPF: eases 85 → 75 in small steps, then 7 years of expenses move to debt by retiring', () => {
    const ys = goalYears({ ...ret, att: undefined }, Y)
    const byY = Object.fromEntries(ys.map((c) => [c.y, c]))
    expect(byY[2027].eq).toBe(83)
    expect(byY[2031].eq).toBe(75)
    expect(ys.filter((c) => c.drop > 0).every((c) => c.drop < BIG_MOVE)).toBe(true)   // no big switches: SIPs do it
    const at = byY[2036]
    expect(at.k).toBe('retire')
    expect(Math.abs(at.v * (1 - at.eq / 100) - at.income * 84)).toBeLessThan(at.v * 0.01)   // debt = 7 years of expenses
  })

  it('a goal paid over 4 years pays one part a year; the rest stays invested and gets safer', () => {
    const c4 = plan({ goalId: 'c4', goalName: 'College 4 years', goalType: 'Education', targetAmount: 4000000, payYears: 4, targetDate: '2030-07-01' }, { years: 3.6, has: 2500000, sip: 20000, eqTarget: 40 })
    const ys = goalYears(c4, Y)
    const pays = ys.filter((c) => c.k === 'pay')
    expect(pays.map((c) => [c.y, c.part, c.of, Math.round(c.pay)])).toEqual([[2030, 1, 4, 1000000], [2031, 2, 4, 1000000], [2032, 3, 4, 1000000], [2033, 4, 4, 1000000]])
    expect(pays[0].v).toBeGreaterThan(0)
    expect(pays[0].eq).toBeGreaterThan(pays[2].eq)
    expect(pays[3].v).toBe(0)
  })

  it('a date already reached: due now, and not counted in what the goals need', () => {
    const due = plan({ goalId: 'car', goalName: 'Car', goalType: 'Vehicle', targetAmount: 800000, targetDate: '2026-03-01' }, { years: -0.8, has: 790000, eqTarget: 0 })
    const g = roadGrid([due, kid], Y)
    expect(g.rows[0].cells[0]).toMatchObject({ k: 'pay', due: true, pay: 790000, v: 0 })
    expect(g.rows[0].eq + g.rows[0].debt).toBe(2400000)
    expect(g.rows[1].cells[0].k).toBe('done')
  })
})
