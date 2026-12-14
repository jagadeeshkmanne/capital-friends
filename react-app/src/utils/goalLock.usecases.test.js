// Every use case of a goal's locked money (utils/goalSetAside.js), the good paths and the bad ones: what the statement
// shows, switches, deposits, data that did not load, two goals on one fund, and that nothing else ever sells or
// counts the locked units (the all-goals rebalance, the near-goal safety step, Need money).
import { describe, it, expect } from 'vitest'
import { poolItems, sharePool } from './goalPool'
import { nextSetAside, lockStatus, inLock, lockedValues, spentHold } from './goalSetAside'
import { goalStatus } from './goalStatus'
import { moneySources } from './needMoney'
import * as F from '../data/familyData'
import { inferCategory } from './fundCategory'
import { computeGoalPool } from '../hooks/useGoalPoolSync'
import { computeGoalsPlan } from '../hooks/useGoalsPlan'
import { withGoalExtras } from './goalExtras'
import { familyPlan } from './familyPlan'
import { goalTodo } from './goalTodo'
import { soldInStatement, goalsToAsk } from './goalLockView'

const now = new Date(2026, 9, 14)   // 14 Oct 2026, local
const day = (n) => { const d = new Date(now.getTime() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const dmy = (n) => day(n).split('-').reverse().join('/')
const eqOf = (h) => h.eqPct
const P = [
  { portfolioId: 'PF', portfolioName: 'Core', status: 'Active', ownerName: 'Meera' },
  { portfolioId: 'PG', portfolioName: 'Growth', status: 'Active', ownerName: 'Meera' },
  { portfolioId: 'PA', portfolioName: 'Arjun', status: 'Active', ownerName: 'Arjun' },
]
const fund = (pid, code, units, nav, eq) => ({ portfolioId: pid, schemeCode: code, fundName: code, units, currentNav: nav, currentValue: units * nav, eqPct: eq })
const HOLD = (o = {}) => [
  fund('PF', 'LIQ', o.liq ?? 3000, 100, 0), fund('PF', 'EQ', o.eq ?? 20000, 200, 1),
  fund('PG', 'FLEXI', o.flexi ?? 10000, 50, 1), fund('PA', 'LIQ2', o.liq2 ?? 2000, 100, 0), ...(o.extra || []),
]
const FD = (v = 300000, extra = []) => [{ investmentId: 'FD1', investmentName: 'HDFC FD', investmentType: 'Fixed Deposit', investmentCategory: 'Debt', currentValue: v, status: 'Active', familyMemberName: 'Meera' }, ...extra]
const items = (o = {}) => poolItems({ mfPortfolios: P, mfHoldings: HOLD(o), otherInvList: o.fd ?? FD(), eqOf })
const car = { goalId: 'CAR', goalName: 'Car', goalType: 'Vehicle', targetDate: day(20), targetAmount: 600000, isActive: true, priority: 'High' }
const house = { goalId: 'HOUSE', goalName: 'House', goalType: 'House Purchase', targetDate: day(3 * 365), targetAmount: 2500000, isActive: true, priority: 'Medium' }
const ret = { goalId: 'RET', goalName: 'Retire', goalType: 'Retirement', targetDate: day(18 * 365), targetAmount: 30000000, isActive: true }
const GOALS = [car, house, ret]
const T = (pid, code, type, tt, n, units, amount) => ({ portfolioId: pid, fundCode: code, fundName: code, type, transactionType: tt, date: dmy(n), units, totalAmount: amount })
const owner = (pid) => P.find((p) => p.portfolioId === pid)?.ownerName || ''

// the car is locked from today (20 days before its date), with what the pool gives it today
const r0 = sharePool({ goals: GOALS, items: items(), now })
const SA = nextSetAside({ current: {}, goals: GOALS, bySub: r0.bySub, now }).next
const lockedUnits = (id) => SA.CAR.items.find((x) => x.id === id)?.units || 0
const run = ({ tx = [], o = {}, sa = SA, goals = GOALS, otherKnown = true } = {}) =>
  sharePool({ goals, items: items(o), now, setAside: sa, lock: lockStatus({ setAside: sa, mfTransactions: tx, ownerOf: owner }), otherKnown })
const base = run()

describe('when a goal is locked', () => {
  it('20 days before its date: locked; 45 days before: not yet', () => {
    expect(Object.keys(SA)).toEqual(['CAR'])
    expect(inLock({ ...car, targetDate: day(45) }, now)).toBe(false)
  })
  it('never retirement or the emergency fund, never a goal holding nothing, never a closed goal', () => {
    const ef = { goalId: 'EF', goalName: 'EF', goalType: 'Emergency Fund', targetDate: day(10), targetAmount: 100000, isActive: true }
    const n = nextSetAside({ current: {}, goals: [{ ...ret, targetDate: day(-10) }, ef, { ...car, isActive: false }], bySub: r0.bySub, now }).next
    expect(n).toEqual({})
    expect(nextSetAside({ current: {}, goals: [car], bySub: {}, now }).next).toEqual({})
  })
  it('Need more time: a date moved beyond a month lets the lock go; a few days later keeps it', () => {
    expect(nextSetAside({ current: SA, goals: [{ ...car, targetDate: day(60) }], bySub: r0.bySub, now }).next.CAR).toBeUndefined()
    expect(nextSetAside({ current: SA, goals: [{ ...car, targetDate: day(25) }], bySub: r0.bySub, now }).next.CAR).toBe(SA.CAR)
  })
  it('the locked money stays exactly the same while nothing happens, and other goals do not get it', () => {
    expect(Math.round(base.aside.CAR.now)).toBe(Math.round(SA.CAR.items.reduce((t, x) => t + x.value, 0)))
    expect(base.aside.CAR.done).toBe(false)
    expect(base.aside.CAR.withdrawn).toBe(0)
  })
})

describe('what the statement shows', () => {
  const liq = lockedUnits('PF::LIQ'), eqU = lockedUnits('PF::EQ'), liq2 = lockedUnits('PA::LIQ2')
  const fdLocked = SA.CAR.items.find((x) => x.id === 'FD1')?.value || 0
  const sold = { liq: 3000 - liq, eq: 20000 - eqU, liq2: 2000 - liq2 }
  const sellAll = (k) => SA.CAR.items.filter((x) => x.units > 0).map((x) => { const [pid, code] = x.id.split('::'); return T(pid, code, 'SELL', 'WITHDRAWAL', 2, x.units, x.value * k) })
  it('everything sold: done, at the rupees in the statement; other goals keep what they had', () => {
    const r = run({ tx: sellAll(1.01), o: { ...sold, fd: FD(300000 - fdLocked) } })
    expect(r.aside.CAR.withdrawn).toBe(Math.round(SA.CAR.items.reduce((t, x) => t + x.value * (x.units > 0 ? 1.01 : 1), 0)))
    expect(r.aside.CAR.done).toBe(true)
    expect(r.byGoal.HOUSE.got).toBeCloseTo(base.byGoal.HOUSE.got, 0)
    expect(r.byGoal.RET.got).toBeCloseTo(base.byGoal.RET.got, 0)
  })
  it('part sold: not done, the rest stays locked, and the goal is not called short', () => {
    const half = Math.floor(liq / 2)
    const r = run({ tx: [T('PF', 'LIQ', 'SELL', 'WITHDRAWAL', 2, half, half * 100)], o: { liq: 3000 - half } })
    expect(r.aside.CAR.done).toBe(false)
    expect(r.aside.CAR.withdrawn).toBe(half * 100)
    expect(r.aside.CAR.now).toBeCloseTo(base.aside.CAR.now - half * 100, -2)
    const st = goalStatus({ goal: car, isRet: false, years: 20 / 365.25, state: 'due', target: car.targetAmount, has: r.aside.CAR.now, withdrawn: r.aside.CAR.withdrawn, sip: 0 })
    expect(st.short).toBe(0)
  })
  it('prices fell and every locked unit was sold: done, even though the rupees are below the goal', () => {
    const r = run({ tx: sellAll(0.8), o: { ...sold, fd: FD(300000 - fdLocked) } })
    expect(r.aside.CAR.withdrawn).toBeLessThan(car.targetAmount * 0.98)
    expect(r.aside.CAR.done).toBe(true)
  })
  it('a sale before the lock day is not the goal\'s', () => {
    expect(run({ tx: [T('PF', 'LIQ', 'SELL', 'WITHDRAWAL', -3, liq, liq * 100)] }).aside.CAR.withdrawn).toBe(0)
  })
  it('the transactions did not load: nothing withdrawn, never done', () => {
    const r = run({ tx: [] })
    expect(r.aside.CAR.withdrawn).toBe(0); expect(r.aside.CAR.done).toBe(false)
  })
  it('the holdings did not load: the statement still counts, and the goal is not closed for a missing holding', () => {
    const r = sharePool({ goals: GOALS, items: [], now, setAside: SA, lock: lockStatus({ setAside: SA, mfTransactions: [], ownerOf: owner }), otherKnown: false })
    expect(r.aside.CAR.done).toBe(false)
    expect(r.aside.CAR.withdrawn).toBe(0)
  })
})

describe('switches: the lock follows the money', () => {
  const liq = lockedUnits('PF::LIQ')
  it('a switch in the same fund house: still locked, nothing withdrawn, other goals unchanged', () => {
    const tx = [T('PF', 'LIQ', 'SELL', 'SWITCH', 2, liq, liq * 100), T('PF', 'NEWF', 'BUY', 'SWITCH', 2, liq * 4, liq * 100)]
    const r = run({ tx, o: { liq: 3000 - liq, extra: [fund('PF', 'NEWF', liq * 4, 25, 1)] } })
    expect(r.aside.CAR.withdrawn).toBe(0)
    expect(r.aside.CAR.done).toBe(false)
    expect(r.aside.CAR.now).toBeCloseTo(base.aside.CAR.now, -2)
    expect(r.byGoal.HOUSE.got).toBeCloseTo(base.byGoal.HOUSE.got, -2)
  })
  it('another fund house (a sale, then a buy): no guessing, the sale counts as withdrawn', () => {
    const tx = [T('PF', 'LIQ', 'SELL', 'WITHDRAWAL', 2, liq, liq * 100), T('PG', 'MULTI', 'BUY', 'LUMPSUM', 5, liq * 2, liq * 100)]
    const r = run({ tx, o: { liq: 3000 - liq, extra: [fund('PG', 'MULTI', liq * 2, 50, 0.5)] } })
    expect(r.aside.CAR.withdrawn).toBe(Math.round(liq * 100))
    expect(r.aside.CAR.rows.some((x) => x.id === 'PG::MULTI')).toBe(false)
  })
  it('not a move: a SIP, a buy in someone else\'s name, or a buy more than a week later', () => {
    for (const b of [T('PG', 'MULTI', 'BUY', 'SIP', 3, 100, liq * 100), T('PA', 'MULTI', 'BUY', 'LUMPSUM', 3, 100, liq * 100), T('PG', 'MULTI', 'BUY', 'LUMPSUM', 12, 100, liq * 100)]) {
      const r = run({ tx: [T('PF', 'LIQ', 'SELL', 'WITHDRAWAL', 2, liq, liq * 100), b], o: { liq: 3000 - liq } })
      expect(r.aside.CAR.withdrawn).toBe(Math.round(liq * 100))
    }
  })
  it('a fund the import moved to another of the same person\'s portfolios (no sale) stays locked', () => {
    const o = { liq: 3000 - liq, extra: [fund('PG', 'LIQ', liq, 100, 0)] }
    const r = run({ o })
    expect(r.aside.CAR.now).toBeCloseTo(base.aside.CAR.now, -2)
    expect(r.aside.CAR.withdrawn).toBe(0)
  })
})

describe('deposits (no statement: the value you keep in Other Investments)', () => {
  const fdLock = { CAR: { date: day(0), items: [{ id: 'FD1', units: 0, value: 200000, total: 300000, eq: 0 }] } }
  it('lowered by hand: that much is withdrawn; interest added: nothing is', () => {
    expect(run({ sa: fdLock, o: { fd: FD(150000) } }).aside.CAR.withdrawn).toBe(150000)
    expect(run({ sa: fdLock, o: { fd: FD(310000) } }).aside.CAR.withdrawn).toBe(0)
  })
  it('closed: withdrawn; the deposits did not load: still locked', () => {
    const closed = [{ ...FD()[0], status: 'Matured', currentValue: 0 }]
    expect(run({ sa: fdLock, o: { fd: closed } }).aside.CAR.done).toBe(true)
    expect(run({ sa: fdLock, o: { fd: [] }, otherKnown: false }).aside.CAR.withdrawn).toBe(0)
  })
  it('one FD locked for two goals: a withdrawal counts once, for the earlier lock first', () => {
    const two = { CAR: { date: day(0), items: [{ id: 'FD1', units: 0, value: 100000, total: 300000, eq: 0 }] },
      HOUSE: { date: day(5), items: [{ id: 'FD1', units: 0, value: 150000, total: 300000, eq: 0 }] } }
    const goals = [car, { ...house, targetDate: day(25) }, ret]
    const r = run({ sa: two, goals, o: { fd: FD(200000) } })
    expect(r.aside.CAR.withdrawn).toBe(100000)
    expect(r.aside.HOUSE.withdrawn).toBe(0)
  })
})

describe('closing the goal: what was ticked as withdrawn', () => {
  // the person withdrew and ticked everything locked (the Withdraw step gives an FD row its whole value as total)
  const closed = [{ ...car, isActive: false }, house, ret]
  // as the Withdraw step sends them: an FD with its whole value, a fund with the whole holding's units now
  const unitsNow = (id) => HOLD().find((h) => `${h.portfolioId}::${h.schemeCode}` === id)?.units || 0
  const ticked = base.aside.CAR.rows.map((r) => (r.kind === 'other' ? { ...r, total: 300000 } : { ...r, unitsAt: unitsNow(r.id) }))
  const { key, hold } = spentHold(car, ticked, now)
  const SP = { [key]: hold }
  const runC = ({ tx = [], o = {}, sp = SP } = {}) => sharePool({ goals: closed, items: items(o), now, setAside: sp, lock: lockStatus({ setAside: sp, mfTransactions: tx, ownerOf: owner }), otherKnown: true })
  const freeNow = sharePool({ goals: closed, items: items(), now })   // the same goals with nothing held
  it('not sold yet: the ticked money stays out of the other goals, so nothing is counted twice', () => {
    const r = runC()
    expect(r.held[key].now).toBeCloseTo(base.aside.CAR.now, -2)
    expect(r.byGoal.HOUSE.got).toBeCloseTo(base.byGoal.HOUSE.got, -2)
    expect(r.byGoal.HOUSE.got).toBeLessThanOrEqual(freeNow.byGoal.HOUSE.got + 1)
  })
  it('the statement then shows it sold: the hold ends, and the other goals lose nothing more', () => {
    const tx = SA.CAR.items.filter((x) => x.units > 0).map((x) => { const [pid, code] = x.id.split('::'); return T(pid, code, 'SELL', 'WITHDRAWAL', 5, x.units, x.value) })
    const fdV = SA.CAR.items.find((x) => x.id === 'FD1')?.value || 0
    const o = { liq: 3000 - lockedUnits('PF::LIQ'), eq: 20000 - lockedUnits('PF::EQ'), liq2: 2000 - lockedUnits('PA::LIQ2'), fd: FD(300000 - fdV) }
    const r = runC({ tx, o })
    expect(r.held[key].now).toBeLessThan(1)
    expect(r.byGoal.HOUSE.got).toBeCloseTo(base.byGoal.HOUSE.got, -2)
  })
  it('a sale dated before the goal was closed but imported after still ends the hold (no dates needed)', () => {
    const tx = SA.CAR.items.filter((x) => x.units > 0).map((x) => { const [pid, code] = x.id.split('::'); return T(pid, code, 'SELL', 'WITHDRAWAL', -5, x.units, x.value) })
    const o = { liq: 3000 - lockedUnits('PF::LIQ'), eq: 20000 - lockedUnits('PF::EQ'), liq2: 2000 - lockedUnits('PA::LIQ2') }
    const r = runC({ tx, o })
    expect(r.held[key].rows.filter((x) => x.kind === 'units').length).toBe(0)
  })
  it('what was not ticked goes back to the other goals at once', () => {
    const big = ticked.slice().sort((a, b) => b.value - a.value)
    const one = spentHold(car, [big[0]], now)
    const r = runC({ sp: { [one.key]: one.hold } })
    expect(r.held[one.key].now).toBeCloseTo(big[0].value, -2)
    expect(r.left + Object.values(r.byGoal).reduce((t, m) => t + m.got, 0)).toBeCloseTo(runC().left + Object.values(runC().byGoal).reduce((t, m) => t + m.got, 0) + (base.aside.CAR.now - big[0].value), -2)
  })
  it('the hold is let go after 60 days, even if the statement never shows it sold', () => {
    expect(nextSetAside({ current: SP, goals: closed, bySub: {}, now: new Date(now.getTime() + 30 * 864e5) }).next[key]).toBeDefined()
    expect(nextSetAside({ current: SP, goals: closed, bySub: {}, now: new Date(now.getTime() + 61 * 864e5) }).next[key]).toBeUndefined()
  })
  it('Need money and the rebalance leave the held money out too, named for its goal', () => {
    const r = runC()
    const lv = lockedValues({ ...r.aside, ...r.held }, closed)
    const any = Object.values(lv)[0]
    expect(any).toMatchObject({ spent: true, goals: ['Car'] })
    const src = moneySources({ mfHoldings: [{ ...fund('PF', 'LIQ', 3000, 100, 0), category: 'Liquid', fundName: 'HDFC Liquid Fund' }], mfPortfolios: P, mfTransactions: [],
      stockHoldings: [], stockPortfolios: [], otherInvList: [], needBy: now, now, locked: lv })
    expect(src.skipped.some((x) => /Used for Car/.test(x.why))).toBe(true)
  })
})

describe('nothing else sells or counts the locked units', () => {
  it('lockedValues: ₹ per fund, and the goals they are kept for', () => {
    const lv = lockedValues(base.aside), named = lockedValues(base.aside, GOALS)
    const id = Object.keys(lv)[0]
    expect(lv[id]).toBeGreaterThan(0)
    expect(named[id]).toMatchObject({ value: lv[id], goals: ['Car'] })
  })
  // one equity fund of ₹10 L: a goal wants almost all of it in debt, so the rebalance would sell up to ₹9 L of it
  const HE = [{ portfolioId: 'PF', schemeCode: 'EQ', fundName: 'EQ', units: 10000, currentNav: 100, currentValue: 1000000, eqPct: 1 },
    { portfolioId: 'PF', schemeCode: 'LIQ', fundName: 'LIQ', units: 1000, currentNav: 100, currentValue: 100000, eqPct: 0 }]
  const items2 = [{ kind: 'mf', portfolioId: 'PF', holding: HE[0], fraction: 1, value: 1000000, eq: 1 }, { kind: 'mf', portfolioId: 'PF', holding: HE[1], fraction: 1, value: 100000, eq: 0 }]
  // a step lists its sales (sells), or is one sale itself ({ t: 'sell' }, the all-goals plan)
  const soldEq = (steps) => steps.flatMap((x) => (x.t === 'sell' ? [x] : x.sells || [])).filter((r) => (r.fund?.schemeCode) === 'EQ').reduce((t, r) => t + r.value, 0)
  it('the all-goals rebalance sells only what is free of a lock', () => {
    const home = { goal: { goalId: 'H', goalName: 'House' }, has: 1100000, years: 1.5, eqTarget: 10, eqNow: 91, state: 'onplan', att: { equity: 1000000, items: items2 } }
    const args = { plans: [home], mfHoldings: HE, included: new Set(['PF']), eqOf: (h) => h.eqPct }
    expect(soldEq(familyPlan(args).steps)).toBeGreaterThan(400000)                      // no lock: it would sell more than ₹4 L
    expect(soldEq(familyPlan({ ...args, lockedRs: { 'PF::EQ': 600000 } }).steps)).toBeLessThanOrEqual(400001)
  })
  it('the near-goal safety step sells only what is free of a lock', () => {
    const near = { goal: { goalId: 'N', goalName: 'Trip' }, has: 1100000, years: 2, eqTarget: 30, eqNow: 91, state: 'onplan', att: { equity: 1000000, items: items2 } }
    const free = goalTodo({ plans: [near], family: { steps: [] }, mfHoldings: HE })
    expect(soldEq(free.steps)).toBeGreaterThan(400000)
    const kept = goalTodo({ plans: [near], family: { steps: [] }, mfHoldings: HE, lockedRs: { 'PF::EQ': 600000 } })
    expect(soldEq(kept.steps)).toBeLessThanOrEqual(400001)
  })
  it('Need money leaves the locked part out and says which goal it is kept for', () => {
    const locked = { 'PF::LIQ': { value: 150000, goals: ['Car'] }, FD1: { value: 300000, goals: ['Car'] } }
    const src = moneySources({ mfHoldings: [{ ...fund('PF', 'LIQ', 3000, 100, 0), category: 'Liquid', fundName: 'HDFC Liquid Fund' }], mfPortfolios: P, mfTransactions: [],
      stockHoldings: [], stockPortfolios: [], otherInvList: FD(), needBy: now, now, locked })
    const liqSrc = src.sources.find((x) => x.key === 'mf:PF::LIQ')
    expect(liqSrc.value).toBe(150000)
    expect(src.sources.find((x) => x.key === 'oi:FD1')).toBeUndefined()
    expect(src.skipped.filter((x) => /Locked for Car/.test(x.why)).length).toBe(2)
  })
})

describe('the sample family: a goal whose money is locked', () => {
  const soon = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
  const H = F.mfHoldings.map((h) => ({ ...h, category: inferCategory(h.fundName) }))
  const d0 = {
    goalList: F.goals.map((g) => (/car/i.test(g.goalName) ? { ...g, targetDate: soon(15) } : g)), goalPortfolioMappings: [...F.goalPortfolioMappings], mfHoldings: H,
    mfPortfolios: F.mfPortfolios, stockPortfolios: F.stockPortfolios, stockHoldings: F.stockHoldings, otherInvList: F.otherInvestments, assetAllocations: [], settings: {},
    members: F.familyMembers, investmentAccounts: F.investmentAccounts, mfTransactions: F.mfTransactions,
  }
  const pool0 = computeGoalPool(d0)
  const sa = nextSetAside({ current: {}, goals: withGoalExtras(d0.goalList, {}), bySub: pool0.bySub }).next
  const d = { ...d0, settings: { GoalSetAside: JSON.stringify(sa) } }
  const pool = computeGoalPool(d)
  const { plan, todo } = computeGoalsPlan(d, pool)
  const carId = d0.goalList.find((g) => /car/i.test(g.goalName))?.goalId
  const lv = lockedValues(pool.aside)
  const key = (h) => `${h.portfolioId}::${h.schemeCode || h.fundCode}`
  it('the car is locked and shows its Withdraw step', () => {
    expect(Object.keys(sa)).toContain(carId)
    expect(todo.steps.some((s) => s.t === 'ready' && s.goal.goalId === carId)).toBe(true)
  })
  it('the all-goals check leaves the locked goal out', () => {
    const carP = plan.goals.find((p) => p.goal.goalId === carId)
    expect(carP.state).toBe('due'); expect(carP.has).toBeGreaterThan(0)
    const others = plan.goals.filter((p) => p.has > 0 && !p.bucketMode && !(p.state === 'due' && !p.isRet)).reduce((t, p) => t + p.has, 0)
    expect(plan.family.P).toBeCloseTo(others, 0)
  })
  it('no step sells more of a fund than is free of the lock', () => {
    const sold = {}
    for (const s of todo.steps) for (const r of s.sells || []) if (r.fund) sold[key(r.fund)] = (sold[key(r.fund)] || 0) + (r.value || 0)
    for (const [k, v] of Object.entries(sold)) {
      const h = H.find((x) => key(x) === k)
      expect(v).toBeLessThanOrEqual((Number(h?.currentValue) || 0) - (lv[k] || 0) + 1)
    }
  })
})

describe('before a statement import: which goals to ask about', () => {
  const aside = { CAR: { rows: [{ id: 'PF::LIQ', kind: 'units', units: 1000, value: 100000 }, { id: 'FD1', kind: 'other', value: 50000 }] } }
  const step = (date) => ({ t: 'ready', goal: { ...car, targetDate: date }, has: 150000 })
  it('the statement sells part of the locked fund: that part, in rupees and units', () => {
    const preview = { funds: [{ portfolioId: 'PF', code: 'LIQ', before: { units: 3000 }, after: { units: 2600 } }] }
    expect(soldInStatement(aside.CAR, preview)).toEqual({ rs: 40000, units: { 'PF::LIQ': 400 } })
  })
  it('a buy in the same fund is not a sale', () => {
    const preview = { funds: [{ portfolioId: 'PF', code: 'LIQ', before: { units: 3000 }, after: { units: 3200 } }] }
    expect(soldInStatement(aside.CAR, preview).rs).toBe(0)
  })
  it('asks when the date has come, or when the statement sells its locked money; not for a goal still ahead with nothing sold', () => {
    const none = { funds: [] }, sells = { funds: [{ portfolioId: 'PF', code: 'LIQ', before: { units: 3000 }, after: { units: 2000 } }] }
    expect(goalsToAsk({ steps: [step(day(-3))] }, aside, none, now).length).toBe(1)
    expect(goalsToAsk({ steps: [step(day(20))] }, aside, none, now).length).toBe(0)
    expect(goalsToAsk({ steps: [step(day(20))] }, aside, sells, now).length).toBe(1)
    expect(goalsToAsk({ steps: [step(day(0))] }, aside, none, new Date(now.getTime() + 60e3)).length).toBe(1)   // due today
    expect(goalsToAsk({ steps: [step(day(-400))] }, aside, none, now).length).toBe(1)                            // long past
  })
})

describe('a goal due now that is short', () => {
  // ₹15 L in all: a liquid fund ₹5 L and an equity fund ₹10 L
  const small = poolItems({ mfPortfolios: P, mfHoldings: [fund('PF', 'LIQ', 5000, 100, 0), fund('PF', 'EQ', 5000, 200, 1)], otherInvList: [], eqOf })
  const lowCar = { ...car, priority: 'Low', targetAmount: 600000 }
  const highHouse = { ...house, priority: 'High', targetAmount: 3000000 }
  const ef = { goalId: 'EF', goalName: 'EF', goalType: 'Emergency Fund', targetDate: day(200), targetAmount: 200000, isActive: true }
  it('comes first, even with a lower priority: it gets all it needs, the safe money first', () => {
    const r = sharePool({ goals: [lowCar, highHouse, ef], items: small, now })
    expect(r.byGoal.CAR.got).toBeCloseTo(600000, -2)
    // the nearest goal takes the safe money first: all ₹5 L of liquid, the rest from equity
    const carSafe = r.bySub.CAR.reduce((t, x) => t + x.value * (1 - x.eq), 0)
    expect(carSafe).toBeCloseTo(500000, -2)
    // the emergency fund comes after the goals in their last 5 years for safe money and never holds equity: with no
    // safe money left it is short and refills from new money (it is not filled by selling equity)
    expect(r.byGoal.EF.got).toBe(0)
  })
  it('a lock that holds less than the goal takes what it misses from the money for goals, listed to withdraw too', () => {
    const shortLock = { CAR: { date: day(0), items: [{ id: 'PF::LIQ', units: 2000, value: 200000, eq: 0 }] } }
    const r = sharePool({ goals: [lowCar, highHouse, ef], items: small, now, setAside: shortLock, lock: lockStatus({ setAside: shortLock, mfTransactions: [] }) })
    expect(r.aside.CAR.now).toBeCloseTo(600000, -2)
    expect(r.aside.CAR.topUp).toBeCloseTo(400000, -2)
    expect(r.aside.CAR.rows.some((x) => x.topUp)).toBe(true)
    expect(r.byGoal.EF.got).toBe(0)                        // no safe money left after the car: it refills from new money
  })
  it('a lock already holding all it needs takes nothing more', () => {
    const fullLock = { CAR: { date: day(0), items: [{ id: 'PF::LIQ', units: 4000, value: 400000, eq: 0 }, { id: 'PF::EQ', units: 1000, value: 200000, eq: 1 }] } }
    const r = sharePool({ goals: [lowCar, highHouse, ef], items: small, now, setAside: fullLock, lock: lockStatus({ setAside: fullLock, mfTransactions: [] }) })
    expect(r.aside.CAR.topUp || 0).toBe(0)
    expect(r.aside.CAR.now).toBeCloseTo(600000, -2)
  })
  it('money withdrawn already counts: it does not take that again', () => {
    const shortLock = { CAR: { date: day(-5), items: [{ id: 'PF::LIQ', units: 5000, value: 500000, eq: 0 }] } }
    const tx = [T('PF', 'LIQ', 'SELL', 'WITHDRAWAL', -1, 3000, 300000)]
    const r = sharePool({ goals: [lowCar, highHouse, ef], items: poolItems({ mfPortfolios: P, mfHoldings: [fund('PF', 'LIQ', 2000, 100, 0), fund('PF', 'EQ', 5000, 200, 1)], otherInvList: [], eqOf }),
      now, setAside: shortLock, lock: lockStatus({ setAside: shortLock, mfTransactions: tx }) })
    expect(r.aside.CAR.withdrawn).toBe(300000)
    expect(r.aside.CAR.now + r.aside.CAR.withdrawn).toBeCloseTo(600000, -2)   // ₹2 L still locked + ₹1 L topped up
  })
})
