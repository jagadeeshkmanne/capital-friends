import { describe, it, expect } from 'vitest'
import { goalPath, runGoal, needFree, sipToCover, capToCover, lockedNeed, DEBT_RETURN } from './goalFlow'
import { needToday, needTodayN, sipForAmount } from './goalPlan'
import { getGoalAllocation } from '../data/glidePath'

const now = new Date('2026-06-15T00:00:00')
const inY = (y) => new Date(now.getTime() + y * 365.25 * 864e5).toISOString().slice(0, 10)
const goal = (o = {}) => ({ goalId: 'G', goalType: 'Custom', targetAmount: 1000000, expectedCAGR: 0.12, expectedInflation: 0.06, targetDate: inY(10), ...o })
const near = (a, b, rel = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(Math.max(1, Math.abs(b) * rel))

describe('goalFlow · one flat return gives the usual formulas', () => {
  // debt counted at the goal's own return: nothing changes as money moves to debt, so the old closed forms must hold
  for (const years of [1 / 12, 0.5, 1, 3, 7, 10, 18.25, 30]) {
    for (const sip of [0, 5000]) {
      it(`${years.toFixed(2)} years, SIP ${sip}: needed today`, () => {
        const g = goal({ targetDate: inY(years) })
        const p = goalPath(g, { now, years, debtReturn: 0.12, lockedReturn: 0.12 })
        near(needFree(p, { sip }), needToday({ target: 1000000, years, annualReturn: 0.12, sip }))
      })
    }
    it(`${years.toFixed(2)} years: the SIP that closes a gap`, () => {
      const g = goal({ targetDate: inY(years) })
      const p = goalPath(g, { now, years, debtReturn: 0.12, lockedReturn: 0.12 })
      const need = needFree(p), has = need * 0.4
      const old = (need - has) * Math.pow(1.12, years) / ((Math.pow(Math.pow(1.12, 1 / 12), Math.round(years * 12)) - 1) / (Math.pow(1.12, 1 / 12) - 1))
      near(sipToCover(p, { free: has }), old, 1e-5)
      expect(sipForAmount({ amountToday: need - has, years, annualReturn: 0.12 })).toBe(Math.ceil(old / 500) * 500)
    })
  }

  it('a goal whose own return is below the debt return grows at its own return all the way', () => {
    const g = goal({ expectedCAGR: 0.06, targetDate: inY(8) })
    near(needFree(goalPath(g, { now, years: 8 }), { sip: 3000 }), needToday({ target: 1000000, years: 8, annualReturn: 0.06, sip: 3000 }))
  })

  it('paid over 4 years: the same as the old formula when the return is flat', () => {
    const g = goal({ goalType: 'Child Education', payYears: 4, expectedInflation: 0.1, targetAmount: 4000000, targetDate: inY(9) })
    const p = goalPath(g, { now, years: 9, debtReturn: 0.12 })
    near(needFree(p, { sip: 8000 }), needTodayN({ target: 4000000, years: 9, annualReturn: 0.12, sip: 8000, payYears: 4, inflation: 0.1 }))
    // on its date: this year's part now, the later parts need less today
    const p0 = goalPath(g, { now, years: 0, debtReturn: 0.12 })
    near(needFree(p0), needTodayN({ target: 4000000, years: 0, annualReturn: 0.12, sip: 0, payYears: 4, inflation: 0.1 }))
    expect(p0.pay[0]).toBeCloseTo(1000000, 6)
  })
})

describe('goalFlow · returns fall as the money moves to debt', () => {
  it('needs more today than one flat return says, and the more so the longer the goal', () => {
    let last = 0
    for (const years of [1, 3, 5, 7, 10, 15, 20]) {
      const g = goal({ targetDate: inY(years) })
      const flat = needToday({ target: 1000000, years, annualReturn: 0.12, sip: 0 })
      const need = needFree(goalPath(g, { now, years }))
      expect(need).toBeGreaterThan(flat)
      const more = need / flat - 1
      expect(more).toBeGreaterThan(last)   // every extra year adds a year below the flat return
      last = more
    }
  })

  it('15 years away: grows 85% in equity first, 10% in the last year', () => {
    const g = goal({ targetDate: inY(15) })
    const p = goalPath(g, { now, years: 15 })
    expect(p.n).toBe(180)
    expect(p.eq[1]).toBeCloseTo(0.85, 9)
    expect(p.eq[180]).toBeCloseTo(0.10, 9)
    // by hand, year by year: 5 years at 85%, 3 at 75%, 2 at 65%, 2 at 50%, 2 at 30%, 1 at 10% (the path steps down
    // when the years left reach 10, 7, 5, 3 and 1)
    const yr = (e) => Math.pow(e * Math.pow(1.12, 1 / 12) + (1 - e) * Math.pow(1 + DEBT_RETURN, 1 / 12), 12)
    const growth = Math.pow(yr(0.85), 5) * Math.pow(yr(0.75), 3) * Math.pow(yr(0.65), 2) * Math.pow(yr(0.5), 2) * Math.pow(yr(0.3), 2) * yr(0.1)
    near(needFree(p), 1000000 / growth, 1e-9)
  })

  it('what it needs today, kept on its path, pays for the goal exactly', () => {
    for (const g of [goal({ targetDate: inY(12.4) }), goal({ goalType: 'Retirement', targetAmount: 3e7, targetDate: inY(22) }), goal({ goalType: 'Child Education', payYears: 4, expectedInflation: 0.1, targetDate: inY(6.2) })]) {
      const years = (new Date(g.targetDate) - now) / (365.25 * 864e5)
      const p = goalPath(g, { now, years })
      for (const sip of [0, 7000]) {
        const free = needFree(p, { sip })
        const end = runGoal(p, { free, sip }).end
        expect(end).toBeGreaterThanOrEqual(0)
        if (!(free > 0)) continue   // the SIP alone is more than enough
        expect(end).toBeLessThan(1)
        expect(runGoal(p, { free: free - 100, sip }).end).toBeLessThan(0)
      }
    }
  })

  it('more money, a bigger SIP or a better return never leaves it worse off', () => {
    const g = goal({ targetDate: inY(9) }), p = goalPath(g, { now, years: 9 })
    expect(runGoal(p, { free: 200000 }).end).toBeLessThan(runGoal(p, { free: 300000 }).end)
    expect(runGoal(p, { free: 200000, sip: 1000 }).end).toBeLessThan(runGoal(p, { free: 200000, sip: 2000 }).end)
    expect(needFree(goalPath(goal({ targetDate: inY(9), expectedCAGR: 0.14 }), { now, years: 9 }))).toBeLessThan(needFree(p))
    expect(needFree(goalPath(g, { now, years: 9, debtReturn: 0.05 }))).toBeGreaterThan(needFree(p))
  })

  it('paid over years: after the first payment the rest follows the path of the next part', () => {
    const g = goal({ goalType: 'Child Education', payYears: 3, targetDate: inY(2), targetAmount: 3000000, expectedInflation: 0.1 })
    const p = goalPath(g, { now, years: 2 })
    expect(p.N).toBe(24 + 24)
    expect(p.pay[24]).toBeCloseTo(1000000, 6)
    expect(p.pay[36]).toBeCloseTo(1100000, 6)
    expect(p.pay[48]).toBeCloseTo(1210000, 6)
    expect(p.eq[25]).toBeCloseTo(getGoalAllocation({ ...g, payYears: 2 }, 1).equity / 100, 9)
    expect(p.eq[48]).toBeCloseTo(0.10, 9)   // the last part in its last month
    const free = needFree(p)
    const rows = runGoal(p, { free, trace: true }).rows
    expect(rows[24].before - rows[24].after).toBeCloseTo(1000000, 4)
    expect(rows[48].after).toBeLessThan(1)
  })
})

describe('goalFlow · EPF / PPF / NPS', () => {
  const ret = goal({ goalType: 'Retirement', targetAmount: 5e7, targetDate: inY(20) })
  const p = goalPath(ret, { now, years: 20 })

  it('they count as debt: the goal never holds more equity than the money that can move', () => {
    const rows = runGoal(p, { free: 2000000, locked: 3000000, lockedSip: 15000, sip: 20000, trace: true }).rows
    expect(rows[1].eq).toBeCloseTo(2000000 / 5000000, 9)   // wants 85%, only 40% can be in equity
    for (const r of rows) expect(r.eq).toBeLessThanOrEqual(0.85 + 1e-9)
  })

  it('a little EPF stands in for the debt part (8% against 7%); a lot of it holds the goal below its equity', () => {
    const allFree = needFree(p)
    // inside the 15% the plan keeps in debt anyway: EPF earns a little more than debt funds, so it covers a little more
    const small = needFree(p, { locked: 500000 })
    expect(small).toBeLessThan(allFree - 500000)
    expect(small).toBeGreaterThan(allFree - 500000 * 1.3)
    // far more EPF than the debt part: the rest cannot all be in equity, so the same rupees cover less
    const big = needFree(p, { locked: 4000000 })
    expect(big).toBeGreaterThan(allFree - 4000000)
    expect(big).toBeLessThan(allFree)
    const end = runGoal(p, { free: big, locked: 4000000 }).end
    expect(end).toBeGreaterThanOrEqual(0)
    expect(end).toBeLessThan(1)
  })

  it('EPF contributions count until the date', () => {
    expect(needFree(p, { locked: 1000000, lockedSip: 20000 })).toBeLessThan(needFree(p, { locked: 1000000 }))
  })

  it('covered by EPF alone: needs nothing that can move, and only part of the EPF', () => {
    const big = 5e7 / Math.pow(1.08, 20) * 1.5
    expect(needFree(p, { locked: big })).toBe(0)
    const part = lockedNeed(p, { locked: big })
    near(part, 5e7 / Math.pow(1.08, 20), 1e-6)
    expect(lockedNeed(p, { locked: 100000 })).toBe(100000)   // not enough: all of it is needed
  })
})

describe('goalFlow · taking from a monthly stream', () => {
  const g = goal({ targetDate: inY(5) }), p = goalPath(g, { now, years: 5 })
  const need = needFree(p)
  const stream = (v, from = 1) => { const a = new Float64Array(p.n + 1); for (let k = from; k <= p.n; k++) a[k] = v; return a }

  it('covered by its money: takes nothing', () => {
    expect(capToCover(p, { free: need + 1, sip: stream(50000) })).toBe(0)
  })
  it('takes only what it needs, a level amount', () => {
    const cap = capToCover(p, { free: need * 0.5, sip: stream(50000) })
    near(cap, sipToCover(p, { free: need * 0.5 }), 1e-6)
    expect(cap).toBeLessThan(50000)
    const end = runGoal(p, { free: need * 0.5, sip: stream(50000), cap }).end
    expect(end).toBeGreaterThanOrEqual(0)
    expect(end).toBeLessThan(1)
  })
  it('a stream that starts later (a nearer goal uses it first) is taken more of', () => {
    const early = capToCover(p, { free: need * 0.5, sip: stream(50000) })
    const late = capToCover(p, { free: need * 0.5, sip: stream(50000, 25) })
    expect(late).toBeGreaterThan(early)
  })
  it('all of it is not enough: says so, and what is still missing today', () => {
    expect(capToCover(p, { free: 0, sip: stream(2000) })).toBe(Infinity)
    const left = needFree(p, { sip: stream(2000) })
    expect(left).toBeGreaterThan(0)
    expect(left).toBeLessThan(need)
    near(left, need - (need - needFree(p, { sip: 2000 })), 1e-9)
  })
})

describe('goalFlow · a new SIP that stops before the date (the family retires first)', () => {
  it('no limit, or a limit at or after the date, changes nothing', () => {
    const p = goalPath(goal({ targetDate: inY(8) }), { now })
    const a = sipToCover(p, { free: 100000 })
    near(sipToCover(p, { free: 100000, plusUntil: Infinity }), a, 1e-9)
    near(sipToCover(p, { free: 100000, plusUntil: p.n }), a, 1e-9)
    near(sipToCover(p, { free: 100000, plusUntil: p.n + 40 }), a, 1e-9)
  })

  it('paid for fewer months it is bigger, and it still covers the goal exactly', () => {
    const p = goalPath(goal({ targetDate: inY(8) }), { now })
    const all = sipToCover(p, { free: 100000 })
    let last = all
    for (const m of [72, 48, 24, 12, 3, 1]) {
      const c = sipToCover(p, { free: 100000, plusUntil: m })
      expect(c).toBeGreaterThan(last)
      expect(runGoal(p, { free: 100000, plus: c, plusUntil: m }).end).toBeGreaterThanOrEqual(-1)          // covers
      expect(runGoal(p, { free: 100000, plus: c * 0.999, plusUntil: m }).end).toBeLessThan(0)             // and nothing less does
      last = c
    }
  })

  it('by hand: one instalment today-plus-a-month, flat 12%, 2 years away', () => {
    // a flat goal (emergency-style 0% equity is not flat, so use a goal whose return is below debt's: all at 6%)
    const g = goal({ targetAmount: 500000, expectedCAGR: 0.06, targetDate: inY(2) })
    const p = goalPath(g, { now })
    const m = Math.pow(1.06, p.dt)                       // growth of one period
    // c paid at the end of months 1..6 only, then left to grow until month n
    let f = 0; for (let k = 1; k <= 6; k++) f += Math.pow(m, p.n - k)
    near(sipToCover(p, { plusUntil: 6 }), 500000 / f, 1e-6)
  })

  it('the SIPs it already takes are not cut by the limit (only the new amount is)', () => {
    const p = goalPath(goal({ targetDate: inY(6) }), { now })
    const withSip = runGoal(p, { sip: 5000, plus: 1000, plusUntil: 12 }).end
    const bare = runGoal(p, { sip: 5000 }).end
    const onlyPlus = runGoal(p, { plus: 1000, plusUntil: 12 }).end - runGoal(p, {}).end
    near(withSip - bare, onlyPlus, 1e-6)                 // the two streams simply add up
  })
})
