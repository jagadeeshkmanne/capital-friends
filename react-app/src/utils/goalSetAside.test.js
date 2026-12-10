import { describe, it, expect } from 'vitest'
import { poolItems, sharePool } from './goalPool'
import { nextSetAside, snapshotOf, soldSinceOf } from './goalSetAside'

const now = new Date('2026-10-14T00:00:00Z')
const inY = (y) => new Date(now.getTime() + y * 365.25 * 864e5).toISOString().slice(0, 10)
const eqOf = (h) => h.eqPct
const P = [{ portfolioId: 'PF', portfolioName: 'Family', status: 'Active' }]
const H = (liqUnits, liqNav = 100, eqUnits = 50000, eqNav = 200) => [
  { portfolioId: 'PF', schemeCode: 'LIQ', units: liqUnits, currentNav: liqNav, currentValue: liqUnits * liqNav, eqPct: 0 },
  { portfolioId: 'PF', schemeCode: 'EQ', units: eqUnits, currentNav: eqNav, currentValue: eqUnits * eqNav, eqPct: 1 },
]
const car = { goalId: 'CAR', goalName: 'Car', goalType: 'Vehicle', targetDate: inY(-0.02), targetAmount: 500000, isActive: true }
const ret = { goalId: 'RET', goalName: 'Retire', goalType: 'Retirement', targetDate: inY(18), targetAmount: 60000000, isActive: true }

describe('money set aside on the goal date (exact units)', () => {
  const items0 = poolItems({ mfPortfolios: P, mfHoldings: H(10000), eqOf })
  const r0 = sharePool({ goals: [car, ret], items: items0, now })
  const sa = nextSetAside({ current: {}, goals: [car, ret], bySub: r0.bySub, now }).next
  it('a due goal gets a snapshot, retirement never', () => {
    expect(Object.keys(sa)).toEqual(['CAR'])
    expect(sa.CAR.items.length).toBeGreaterThan(0)
  })
  it('units sold outside the app come off the set-aside, not off the other goals', () => {
    const before = sharePool({ goals: [car, ret], items: items0, now, setAside: sa })
    const carUnits = sa.CAR.items.find((x) => x.id === 'PF::LIQ')?.units || 0
    const items1 = poolItems({ mfPortfolios: P, mfHoldings: H(10000 - carUnits), eqOf })   // the statement shows the sale
    const tx = [{ portfolioId: 'PF', fundCode: 'LIQ', type: 'SELL', transactionType: 'WITHDRAWAL', date: '15/10/2026', units: carUnits }]
    const after = sharePool({ goals: [car, ret], items: items1, now, setAside: sa, soldSince: soldSinceOf(sa, tx, []) })
    expect(Math.round(after.byGoal.RET.got)).toBe(Math.round(before.byGoal.RET.got))
    expect(after.aside.CAR.goneShare).toBeGreaterThan(0.5)
  })
  it('a fall in the market does not move money from the other goals into the set-aside', () => {
    const before = sharePool({ goals: [car, ret], items: items0, now, setAside: sa })
    const items1 = poolItems({ mfPortfolios: P, mfHoldings: H(10000, 100, 50000, 150), eqOf })  // equity -25%
    const after = sharePool({ goals: [car, ret], items: items1, now, setAside: sa })
    expect(after.byGoal.CAR.got).toBeLessThanOrEqual(before.byGoal.CAR.got + 1)
    expect(after.aside.CAR.goneShare).toBe(0)
  })
  it('closed goals and goals moved to next year lose their snapshot', () => {
    const closed = nextSetAside({ current: sa, goals: [{ ...car, isActive: false }, ret], bySub: {}, now })
    expect(closed.next.CAR).toBeUndefined(); expect(closed.changed).toBe(true)
    const moved = nextSetAside({ current: sa, goals: [{ ...car, targetDate: inY(1) }, ret], bySub: {}, now })
    expect(moved.next.CAR).toBeUndefined()
  })
  it('a goal paid over years sets aside this year\'s part, safest first', () => {
    const s = snapshotOf({ ...car, targetAmount: 800000, payYears: 4 }, [{ id: 'A', value: 300000, units: 3000, eq: 1 }, { id: 'B', value: 300000, units: 3000, eq: 0 }], now)
    expect(s.items).toEqual([{ id: 'B', value: 200000, units: 2000, eq: 0 }])
  })
})

describe('the goal date: the right money, and no growing share', () => {
  it('a due goal keeps its saved share from the safest funds first (not the same % of every fund)', () => {
    // one portfolio, liquid ₹10 L + equity ₹1 Cr; the day before its date the car held ₹4.5 L of the liquid fund
    const items = poolItems({ mfPortfolios: P, mfHoldings: H(10000, 100, 50000, 200), eqOf })
    const reserved = [{ goalId: 'CAR', portfolioId: 'PF', allocationPct: 4.09 }]
    const r = sharePool({ goals: [car, ret], items, now, reserved })
    const liq = r.bySub.CAR.find((x) => x.id === 'PF::LIQ')?.value || 0
    const eq = r.bySub.CAR.find((x) => x.id === 'PF::EQ')?.value || 0
    expect(liq).toBeGreaterThan(440000)
    expect(eq).toBe(0)
    // so the set-aside on its date is the liquid fund
    const sa = nextSetAside({ current: {}, goals: [car, ret], bySub: r.bySub, now }).next
    expect(sa.CAR.items.map((x) => x.id)).toEqual(['PF::LIQ'])
  })
  it('a goal paid over several years does not take more of a shared portfolio on every load', () => {
    const edu = { goalId: 'EDU', goalName: 'College', goalType: 'Education', targetDate: inY(-0.02), targetAmount: 2000000, payYears: 4, expectedCAGR: 0.1, isActive: true }
    const items = poolItems({ mfPortfolios: P, mfHoldings: H(10000, 100, 50000, 200), eqOf })
    let r = sharePool({ goals: [edu, ret], items, now })
    const sa = nextSetAside({ current: {}, goals: [edu, ret], bySub: r.bySub, now }).next
    const got = []
    for (let k = 0; k < 4; k++) {   // each app load saves the links, and the next load reads them back
      r = sharePool({ goals: [edu, ret], items, now, setAside: sa, reserved: r.mappings })
      got.push(Math.round(r.byGoal.EDU.got))
    }
    expect(Math.max(...got) - Math.min(...got)).toBeLessThan(1000)
  })
})

describe('soldSinceOf', () => {
  it('counts only sales of the set-aside funds on or after its date (dd/MM/yyyy dates), not switches', () => {
    const sa = { CAR: { date: '2026-10-14', items: [{ id: 'PF::LIQ', units: 10 }] } }
    const tx = [
      { portfolioId: 'PF', fundCode: 'LIQ', type: 'SELL', transactionType: 'WITHDRAWAL', date: '15/10/2026', units: 4 },
      { portfolioId: 'PF', fundCode: 'LIQ', type: 'SELL', transactionType: 'SWITCH', date: '16/10/2026', units: 3 },
      { portfolioId: 'PF', fundCode: 'LIQ', type: 'SELL', transactionType: 'WITHDRAWAL', date: '01/10/2026', units: 5 },
      { portfolioId: 'PF', fundCode: 'EQ', type: 'SELL', transactionType: 'WITHDRAWAL', date: '15/10/2026', units: 9 },
      { portfolioId: 'PF', fundCode: 'LIQ', type: 'SELL', transactionType: 'WITHDRAWAL', date: '14/10/2026', units: 1 },
    ]
    expect(soldSinceOf(sa, tx, [])).toEqual({ CAR: { 'PF::LIQ': 5 } })
  })
})

describe('a goal paid over 4 years, first year due', () => {
  const edu = { goalId: 'EDU', goalName: 'College', goalType: 'Education', targetDate: inY(-0.02), targetAmount: 2000000, payYears: 4, isActive: true }
  const items0 = poolItems({ mfPortfolios: P, mfHoldings: H(20000), eqOf })
  const r0 = sharePool({ goals: [edu, ret], items: items0, now })
  const sa = nextSetAside({ current: {}, goals: [edu, ret], bySub: r0.bySub, now }).next
  it("sets aside only this year's part", () => {
    const was = sa.EDU.items.reduce((t, x) => t + (Number(x.value) || 0), 0)
    expect(was).toBeGreaterThan(400000); expect(was).toBeLessThan(600000)
  })
  it('the later 3 parts keep taking money from the pool (not left short)', () => {
    const r = sharePool({ goals: [edu, ret], items: items0, now, setAside: sa })
    expect(r.byGoal.EDU.got).toBeGreaterThan(r.aside.EDU.was + 1000000)
    expect(r.byGoal.EDU.got).toBeLessThanOrEqual(r.byGoal.EDU.want + 1)
  })
})
