import { describe, it, expect } from 'vitest'
import { poolItems, sharePool } from './goalPool'
import { nextSetAside, snapshotOf, lockStatus, inLock, lockNeed } from './goalSetAside'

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
    const tx = [{ portfolioId: 'PF', fundCode: 'LIQ', type: 'SELL', transactionType: 'WITHDRAWAL', date: '15/10/2026', units: carUnits, totalAmount: carUnits * 100 }]
    const after = sharePool({ goals: [car, ret], items: items1, now, setAside: sa, lock: lockStatus({ setAside: sa, mfTransactions: tx }) })
    expect(Math.round(after.byGoal.RET.got)).toBe(Math.round(before.byGoal.RET.got))
    expect(after.aside.CAR.goneShare).toBeGreaterThan(0.5)
    expect(after.aside.CAR.done).toBe(true)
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

describe('lockStatus: the statement decides, unit for unit', () => {
  const own = { PF: 'Meera', PF2: 'Meera', PA: 'Arjun' }
  const ownerOf = (pid) => own[pid] || ''
  const sa = { CAR: { date: '2026-10-14', items: [{ id: 'PF::LIQ', units: 10, value: 1000 }] } }
  const T = (fund, type, tt, date, units, amount, pid = 'PF') => ({ portfolioId: pid, fundCode: fund, fundName: fund, type, transactionType: tt, date, units, totalAmount: amount })
  it('counts sales of locked funds on or after the lock day (dd/MM/yyyy dates), at the rupees the statement shows', () => {
    const tx = [
      T('LIQ', 'SELL', 'WITHDRAWAL', '15/10/2026', 4, 440),   // a higher price: the units still match one for one
      T('LIQ', 'SELL', 'WITHDRAWAL', '01/10/2026', 5, 500),   // before the lock: not the goal's
      T('EQ', 'SELL', 'WITHDRAWAL', '15/10/2026', 9, 900),    // not a locked fund
      T('LIQ', 'SELL', 'WITHDRAWAL', '14/10/2026', 1, 100),   // on the lock day: counts
    ]
    const st = lockStatus({ setAside: sa, mfTransactions: tx, ownerOf }).CAR
    expect(st.units['PF::LIQ']).toBeCloseTo(5)
    expect(st.withdrawn).toBe(540)
    expect(st.moved).toEqual([])
  })
  it('a switch to another fund moves the lock: still locked, nothing withdrawn', () => {
    const tx = [T('LIQ', 'SELL', 'SWITCH', '20/10/2026', 10, 1000), T('FLEXI', 'BUY', 'SWITCH', '20/10/2026', 40, 1000)]
    const st = lockStatus({ setAside: sa, mfTransactions: tx, ownerOf }).CAR
    expect(st.withdrawn).toBe(0)
    expect(st.units['PF::LIQ']).toBeCloseTo(0)
    expect(st.units['PF::FLEXI']).toBeCloseTo(40)
    expect(st.moved[0]).toMatchObject({ from: 'PF::LIQ', to: 'PF::FLEXI', amount: 1000 })
  })
  it('a sale and then a buy at another fund house is not guessed to be a move: the sale counts as withdrawn', () => {
    const tx = [T('LIQ', 'SELL', 'WITHDRAWAL', '20/10/2026', 10, 1000), T('MULTI', 'BUY', 'LUMPSUM', '23/10/2026', 30, 600, 'PF2'),
      T('SIPF', 'BUY', 'SIP', '21/10/2026', 5, 300, 'PF2')]
    const st = lockStatus({ setAside: sa, mfTransactions: tx, ownerOf }).CAR
    expect(st.units['PF2::MULTI']).toBeUndefined()
    expect(st.units['PF2::SIPF']).toBeUndefined()
    expect(st.withdrawn).toBe(1000)
    expect(st.moved).toEqual([])
  })
  it('a buy more than a week later is not the goal\'s: the sale was withdrawn', () => {
    const tx = [T('LIQ', 'SELL', 'WITHDRAWAL', '20/10/2026', 10, 1000), T('MULTI', 'BUY', 'LUMPSUM', '05/11/2026', 30, 1000)]
    const st = lockStatus({ setAside: sa, mfTransactions: tx, ownerOf }).CAR
    expect(st.withdrawn).toBe(1000)
    expect(st.moved).toEqual([])
  })
  it('a later sale of the fund the lock moved to is the goal\'s too', () => {
    const tx = [T('LIQ', 'SELL', 'SWITCH', '20/10/2026', 10, 1000), T('FLEXI', 'BUY', 'SWITCH', '20/10/2026', 40, 1000), T('FLEXI', 'SELL', 'WITHDRAWAL', '02/11/2026', 40, 1050)]
    const st = lockStatus({ setAside: sa, mfTransactions: tx, ownerOf }).CAR
    expect(st.withdrawn).toBe(1050)
    expect(st.units['PF::FLEXI']).toBeCloseTo(0)
  })
  it('two goals lock the same fund: a sale comes off the earlier lock first', () => {
    const two = { A: { date: '2026-10-01', items: [{ id: 'PF::LIQ', units: 6 }] }, B: { date: '2026-10-10', items: [{ id: 'PF::LIQ', units: 6 }] } }
    const st = lockStatus({ setAside: two, mfTransactions: [T('LIQ', 'SELL', 'WITHDRAWAL', '12/10/2026', 8, 800)], ownerOf })
    expect(st.A.units['PF::LIQ']).toBeCloseTo(0); expect(st.A.withdrawn).toBe(600)
    expect(st.B.units['PF::LIQ']).toBeCloseTo(4); expect(st.B.withdrawn).toBe(200)
  })
})

describe('the lock in the pool', () => {
  const items0 = poolItems({ mfPortfolios: P, mfHoldings: H(10000), eqOf })
  const r0 = sharePool({ goals: [car, ret], items: items0, now })
  const sa = nextSetAside({ current: {}, goals: [car, ret], bySub: r0.bySub, now }).next
  const carUnits = sa.CAR.items.find((x) => x.id === 'PF::LIQ')?.units || 0
  it('locks a month before the date, not earlier; never retirement or the emergency fund', () => {
    const at = (days) => ({ ...car, targetDate: new Date(now.getTime() + days * 864e5).toISOString().slice(0, 10) })
    expect(inLock(at(20), now)).toBe(true)
    expect(inLock(at(45), now)).toBe(false)
    expect(inLock({ ...ret, targetDate: inY(-1) }, now)).toBe(false)
    expect(inLock({ ...car, goalType: 'Emergency Fund' }, now)).toBe(false)
  })
  it('prices rose: fewer units were enough, the goal is done when the rupees reach its amount', () => {
    const items1 = poolItems({ mfPortfolios: P, mfHoldings: H(10000 - carUnits * 0.9, 110), eqOf })
    const tx = [{ portfolioId: 'PF', fundCode: 'LIQ', type: 'SELL', transactionType: 'WITHDRAWAL', date: '20/10/2026', units: carUnits * 0.9, totalAmount: car.targetAmount }]
    const r = sharePool({ goals: [car, ret], items: items1, now, setAside: sa, lock: lockStatus({ setAside: sa, mfTransactions: tx }) })
    expect(r.aside.CAR.withdrawn).toBe(car.targetAmount)
    expect(r.aside.CAR.done).toBe(true)
  })
  it('nothing sold: not done, and the locked money stays out of the other goals', () => {
    const r = sharePool({ goals: [car, ret], items: items0, now, setAside: sa, lock: lockStatus({ setAside: sa, mfTransactions: [] }) })
    expect(r.aside.CAR.done).toBe(false)
    expect(r.aside.CAR.withdrawn).toBe(0)
    expect(Math.round(r.aside.CAR.now)).toBe(Math.round(sa.CAR.items.reduce((t, x) => t + x.value, 0)))
  })
  it('the lock moved to a new fund by a switch: still locked, and the new units are not given to other goals', () => {
    const Hs = [
      { portfolioId: 'PF', schemeCode: 'LIQ', units: 10000 - carUnits, currentNav: 100, currentValue: (10000 - carUnits) * 100, eqPct: 0 },
      { portfolioId: 'PF', schemeCode: 'EQ', units: 50000, currentNav: 200, currentValue: 1e7, eqPct: 1 },
      { portfolioId: 'PF', schemeCode: 'FLEXI', units: carUnits * 2, currentNav: 50, currentValue: carUnits * 100, eqPct: 1 },
    ]
    const before = sharePool({ goals: [car, ret], items: items0, now, setAside: sa })
    const tx = [{ portfolioId: 'PF', fundCode: 'LIQ', type: 'SELL', transactionType: 'SWITCH', date: '20/10/2026', units: carUnits, totalAmount: carUnits * 100 },
      { portfolioId: 'PF', fundCode: 'FLEXI', type: 'BUY', transactionType: 'SWITCH', date: '20/10/2026', units: carUnits * 2, totalAmount: carUnits * 100 }]
    const r = sharePool({ goals: [car, ret], items: poolItems({ mfPortfolios: P, mfHoldings: Hs, eqOf }), now, setAside: sa, lock: lockStatus({ setAside: sa, mfTransactions: tx }) })
    expect(r.aside.CAR.done).toBe(false)
    expect(r.aside.CAR.withdrawn).toBe(0)
    expect(Math.round(r.byGoal.RET.got)).toBe(Math.round(before.byGoal.RET.got))
    expect(r.aside.CAR.rows.find((x) => x.id === 'PF::FLEXI')?.moved).toBe(true)
  })
  it('an FD missing while the deposits did not load is not taken as withdrawn', () => {
    const fd = { CAR: { date: '2026-10-14', items: [{ id: 'FD1', units: 0, value: 300000, total: 300000, eq: 0 }] } }
    expect(sharePool({ goals: [car, ret], items: items0, now, setAside: fd, otherKnown: false }).aside.CAR.withdrawn).toBe(0)
    expect(sharePool({ goals: [car, ret], items: items0, now, setAside: fd, otherKnown: true }).aside.CAR.done).toBe(true)
  })
  it("what a goal paid over years needs now is this year's part", () => {
    expect(lockNeed({ ...car, targetAmount: 800000, payYears: 4 })).toBe(200000)
    expect(lockNeed(car)).toBe(car.targetAmount)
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
