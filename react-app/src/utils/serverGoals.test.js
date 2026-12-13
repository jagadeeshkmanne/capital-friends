// The emails must show the same goal numbers as the app. The server has its own copy of the goal rules
// (gas-webapp/GoalAttribution.js, plain Apps Script). This test runs that file next to the app's own code on the same
// families and fails when a number differs: each goal's allocated / needed today / status, the SIP stream, the one
// "Add money" amount for all goals, the family's equity / debt check and the "Make it safer" steps.
// (The server reads the goal links the app saved; here it gets the links the app would save.)
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import * as F from '../data/familyData'
import { inferCategory } from './fundCategory'
import { computeGoalPool } from '../hooks/useGoalPoolSync'
import { computeGoalsPlan } from '../hooks/useGoalsPlan'
import { resolvePortfolioOwners } from './fundsDashboard'
import { isClosedPortfolio } from './mfClosed'
import { goalPath, runGoal, needFree, sipToCover, capToCover, lockedNeed } from './goalFlow'
import { getGoalAllocation, payParts } from '../data/glidePath'
import { withGoalExtras } from './goalExtras'

const S = vm.createContext({})
vm.runInContext(fs.readFileSync(fileURLToPath(new URL('../../../gas-webapp/GoalAttribution.js', import.meta.url)), 'utf8'), S)

const YEAR = 365.25 * 864e5
const inY = (y) => new Date(Date.now() + y * YEAR).toISOString().slice(0, 10)
const past = (y) => inY(-y)
const H = F.mfHoldings.map((h) => ({ ...h, category: inferCategory(h.fundName) }))
const EPF = { investmentId: 'OI-EPF', investmentType: 'EPF', investmentCategory: 'Debt', investmentName: 'EPF', familyMemberId: 'FM-001', familyMemberName: 'Jagadeesh', investedAmount: 1500000, currentValue: 2000000, status: 'Active' }
const OTHER = [...F.otherInvestments, EPF]
const base = (over = {}) => ({
  goalList: F.goals, goalPortfolioMappings: [...F.goalPortfolioMappings], mfHoldings: H, mfPortfolios: F.mfPortfolios, stockPortfolios: F.stockPortfolios,
  stockHoldings: F.stockHoldings, otherInvList: OTHER, assetAllocations: [], settings: {}, members: F.familyMembers, investmentAccounts: F.investmentAccounts,
  mfTransactions: F.mfTransactions, ...over,
})
const sips = (per) => H.map((h) => ({ ...h, ongoingSIP: per }))
const noTargets = F.mfPortfolios.map((p) => ({ ...p, sipTarget: 0 }))
const goalsWith = (f) => F.goals.map(f)

// the families: the sample one, and the situations where the rules differ
const CASES = {
  'sample family': base(),
  'goals 3x bigger (short)': base({ goalList: goalsWith((g) => ({ ...g, targetAmount: g.targetAmount * 3 })) }),
  'a goal whose date has come': base({ goalList: goalsWith((g) => (/car/i.test(g.goalName) ? { ...g, targetDate: past(0.1) } : g)) }),
  'a goal 20 days away (locked)': base({ goalList: goalsWith((g) => (/car/i.test(g.goalName) ? { ...g, targetDate: inY(20 / 365.25) } : g)) }),
  'a closed goal': base({ goalList: goalsWith((g) => (/car/i.test(g.goalName) ? { ...g, isActive: false } : g)) }),
  'retired 2 years ago': base({ goalList: goalsWith((g) => (g.goalType === 'Retirement' && /2045/.test(g.goalName) ? { ...g, targetDate: past(2), monthlyExpenses: 50000 } : g)) }),
  'retiring in 3 years (SIPs stop then)': base({ mfHoldings: sips(8000), mfTransactions: [], goalList: goalsWith((g) => (g.goalType === 'Retirement' && /2045/.test(g.goalName) ? { ...g, targetDate: inY(3) } : g)) }),
  'no SIPs at all': base({ mfHoldings: sips(0), mfPortfolios: noTargets, mfTransactions: [] }),
  'small SIPs': base({ mfHoldings: sips(3000), mfTransactions: [] }),
  'big SIPs': base({ mfHoldings: sips(40000), mfTransactions: [] }),
  'SIPs from the portfolio targets only': base({ mfHoldings: sips(0), mfTransactions: [] }),
  'little money, good SIPs': base({ mfHoldings: sips(15000).map((h) => ({ ...h, units: h.units * 0.05, currentValue: h.currentValue * 0.05 })), stockHoldings: [], otherInvList: [], mfTransactions: [] }),
  'everything in equity funds': base({ mfHoldings: sips(5000).filter((h) => !/liquid|duration|debt|bond|gilt/i.test(h.fundName)), otherInvList: [EPF], mfTransactions: [] }),
  'EPF with a monthly contribution': base({ otherInvList: OTHER.map((o) => (o.investmentType === 'EPF' ? { ...o, dynamicFields: { monthlyContribution: 12000 } } : o)) }),
  'an RD with a monthly instalment': base({ otherInvList: [...OTHER, { investmentId: 'OI-RD', investmentType: 'Recurring Deposit', investmentCategory: 'Debt', investmentName: 'RD', familyMemberName: 'Priya', currentValue: 120000, status: 'Active', dynamicFields: JSON.stringify({ monthlyContribution: 10000 }) }] }),
  'Money for goals: one portfolio off, the gold bond on': base({ settings: { GoalsPool: JSON.stringify({ off: ['PFL-002'], on: ['OI-002'] }) } }),
  'education paid at once (chosen), car over 3 years': base({ settings: { GoalExtras: JSON.stringify({ 'GOL-003': { payYears: 1, picked: true }, 'GOL-005': { payYears: 3, picked: true } }) } }),
  'a child with their own portfolio': base({ members: [...F.familyMembers, { memberId: 'FM-005', memberName: 'Aarav', relationship: 'Son', status: 'Active' }],
    investmentAccounts: F.investmentAccounts.map((a) => (a.accountId === 'IA-003' ? { ...a, memberId: 'FM-005', memberName: 'Aarav' } : a)) }),
  'a child with their own portfolio and goal': base({ members: [...F.familyMembers, { memberId: 'FM-005', memberName: 'Aarav', relationship: 'Son', status: 'Active' }],
    investmentAccounts: F.investmentAccounts.map((a) => (a.accountId === 'IA-003' ? { ...a, memberId: 'FM-005', memberName: 'Aarav' } : a)),
    goalList: goalsWith((g) => (g.goalType === 'Child Education' ? { ...g, familyMemberName: 'Aarav' } : g)) }),
  'big SIPs, units bought in the last year (tax order)': base({ mfHoldings: sips(40000), mfPortfolios: noTargets,
    mfTransactions: F.mfTransactions.map((t, i) => ({ ...t, transactionType: 'PURCHASE', date: inY(-(0.15 + (i % 9) * 0.21)) })) }),
  'big SIPs, with an ELSS fund and a fund closed for lump sums': base({ mfTransactions: [],
    mfHoldings: sips(40000).map((h, i) => (i === 3 ? { ...h, fundName: 'Axis ELSS Tax Saver Fund - Direct Growth', category: 'ELSS' } : /liquid/i.test(h.fundName) ? { ...h, lumpsumRestricted: true } : h)) }),
  'only an emergency fund': base({ goalList: F.goals.filter((g) => g.goalType === 'Emergency Fund') }),
  'no retirement goal': base({ mfHoldings: sips(6000), mfTransactions: [], goalList: F.goals.filter((g) => g.goalType !== 'Retirement') }),
  'no investments': base({ mfHoldings: [], stockHoldings: [], otherInvList: [], mfTransactions: [] }),
}

/** The server's numbers for one family, from what the email job reads: active goals, open portfolios with their
 *  owners, holdings with units, active other investments, the saved goal links. */
function server(d, links, now) {
  const people = d.members || []
  const mfP = resolvePortfolioOwners(d.mfPortfolios, d.investmentAccounts, people).filter((p) => p.status === 'Active' && !isClosedPortfolio(p, d.mfHoldings))
  const ids = new Set(mfP.map((p) => p.portfolioId))
  const holdings = S.goalHoldingsWithSip_((d.mfHoldings || []).filter((h) => ids.has(h.portfolioId) && Number(h.units) > 0), mfP, d.mfTransactions || [])
  const stk = new Set((d.stockPortfolios || []).filter((p) => p.status === 'Active').map((p) => p.portfolioId))
  const parse = (v) => { try { return JSON.parse(v || '{}') || {} } catch { return {} } }
  const goals = S.goalsWithExtras_((d.goalList || []).filter((g) => g.isActive !== false), parse(d.settings?.GoalExtras))
  const allocMap = {}; (d.assetAllocations || []).forEach((a) => { if (a.assetAllocation) allocMap[a.fundCode] = a.assetAllocation })
  return S.goalMoves_(goals, links, holdings, (d.stockHoldings || []).filter((h) => stk.has(h.portfolioId)), (d.otherInvList || []).filter((i) => i.status === 'Active'), allocMap, now,
    { mfPortfolios: mfP, members: people, choice: parse(d.settings?.GoalsPool), mfTransactions: d.mfTransactions || [] })
}

const close = (a, b, what) => expect(Math.abs(a - b), `${what}: server ${a} vs app ${b}`).toBeLessThanOrEqual(Math.max(2, Math.abs(b) * 1e-6))
const fkey = (h) => `${h?.portfolioId}::${h?.schemeCode || h?.fundCode || h?.fundName}`

describe('server goal rules · the simulator (goalFlow.js)', () => {
  const now = new Date('2026-06-15T00:00:00')
  const at = (y) => new Date(now.getTime() + y * YEAR).toISOString().slice(0, 10)
  const GOALS = [
    { goalId: 'A', goalType: 'Car', targetAmount: 1200000, expectedCAGR: 0.1, expectedInflation: 0.05, targetDate: at(3.4) },
    { goalId: 'B', goalType: 'Child Education', targetAmount: 4000000, expectedCAGR: 0.12, expectedInflation: 0.1, targetDate: at(9), payYears: 4 },
    { goalId: 'C', goalType: 'Retirement', targetAmount: 50000000, expectedCAGR: 0.11, expectedInflation: 0.06, targetDate: at(18) },
    { goalId: 'D', goalType: 'Retirement', targetAmount: 30000000, expectedCAGR: 0.12, targetDate: at(3) },
    { goalId: 'E', goalType: 'Home Purchase', targetAmount: 2500000, expectedCAGR: 0.06, targetDate: at(0.4) },
    { goalId: 'F', goalType: 'Custom', targetAmount: 900000, expectedCAGR: 0.15, targetDate: at(12.3), payYears: 3, expectedInflation: 0 },
    { goalId: 'G', goalType: 'Emergency Fund', targetAmount: 600000, expectedCAGR: 0.07, targetDate: at(1) },
  ]
  it('the glide path and the parts of a goal paid over years are the same', () => {
    for (const g of GOALS) for (const y of [-0.5, 0, 0.3, 1, 1.01, 2.9, 3, 4.5, 5, 6.2, 7, 9.9, 10, 14, 30]) {
      expect(S.goalAllocation_(g, y).equity, `${g.goalId} at ${y} years`).toBe(getGoalAllocation(g, y).equity)
    }
    for (const g of GOALS) { const a = S.goalPayParts_(g, g.targetAmount), b = payParts(g, g.targetAmount); expect(a.length).toBe(b.length); b.forEach((x, i) => close(a[i], x, `${g.goalId} part ${i + 1}`)) }
  })
  it('the path, what a goal needs today, the SIP that covers it and its part of a SIP stream are the same', () => {
    for (const g of GOALS.filter((x) => x.goalType !== 'Emergency Fund')) {
      const p = goalPath(g, { now }), q = S.goalPath_(g, now)
      expect(q.n).toBe(p.n); expect(q.N).toBe(p.N); close(q.total, p.total, `${g.goalId} total`)
      for (let k = 0; k <= p.N; k++) { expect(q.eq[k], `${g.goalId} eq[${k}]`).toBeCloseTo(p.eq[k], 12); close(q.pay[k], p.pay[k], `${g.goalId} pay[${k}]`) }
      const stream = Array.from({ length: p.n + 1 }, (_, k) => (k === 0 ? 0 : k <= 40 ? 30000 : 9000))
      for (const o of [{}, { free: 250000 }, { free: 100000, locked: 800000, lockedSip: 9000 }, { sip: 12000 }, { free: 50000, sip: stream, cap: 7000 }, { free: 50000, sip: stream, cap: Infinity, plus: 2500, plusUntil: 30 }]) {
        close(S.goalRun_(q, o), runGoal(p, o).end, `${g.goalId} run ${JSON.stringify(o).slice(0, 40)}`)
        close(S.goalNeedFree_(q, o), needFree(p, o), `${g.goalId} needFree`)
        const a = S.goalSipToCover_(q, o), b = sipToCover(p, o); if (b == null) expect(a).toBe(null); else close(a, b, `${g.goalId} sipToCover`)
        const c = S.goalCapToCover_(q, { ...o, sip: stream }), e = capToCover(p, { ...o, sip: stream }); if (e === Infinity) expect(c).toBe(Infinity); else close(c, e, `${g.goalId} capToCover`)
        close(S.goalLockedNeed_(q, { locked: 900000, lockedSip: 5000 }), lockedNeed(p, { locked: 900000, lockedSip: 5000 }), `${g.goalId} lockedNeed`)
      }
    }
  })
  it('the years a goal is paid over: as chosen, else 4 for an education goal', () => {
    const goals = [{ goalId: 'E1', goalType: 'Child Education' }, { goalId: 'E2', goalType: 'Child Education' }, { goalId: 'C1', goalType: 'Car' }, { goalId: 'C2', goalType: 'Car' }, { goalId: 'P', goalType: 'Wedding' }]
    const extras = { E2: { payYears: 1, picked: true }, C2: { payYears: 3 }, P: { payYears: 1, orig: { amount: 500000, payYears: 2 } } }
    const app = withGoalExtras(goals, { GoalExtras: JSON.stringify(extras) }), srv = S.goalsWithExtras_(goals, extras)
    goals.forEach((g, i) => expect(Math.max(1, srv[i].payYears || 1), g.goalId).toBe(Math.max(1, app[i].payYears || 1)))
  })
})

// what the families above exercise, so the comparison below can never pass by comparing nothing
const SEEN = { switchToSafe: 0, switchSells: 0, protect: 0, short: 0, sipStops: 0, buckets: 0, due: 0, spare: 0, locked: 0, paidOverYears: 0 }

for (const [name, d] of Object.entries(CASES)) {
  describe(`server goal rules · ${name}`, () => {
    const pool = computeGoalPool(d)
    const { plan, todo } = computeGoalsPlan(d, pool)
    const srv = server(d, pool.mappings, new Date())
    const sw = todo.steps.filter((x) => x.t === 'switch' && x.toSafe), sh = todo.steps.find((x) => x.t === 'short')
    SEEN.switchToSafe += sw.length; SEEN.switchSells += sw.reduce((t, x) => t + x.sells.length, 0); SEEN.protect += todo.steps.filter((x) => x.t === 'protect').length
    SEEN.short += sh ? 1 : 0; SEEN.sipStops += sh?.sipStops ? 1 : 0; SEEN.spare += plan.spareSip > 0 ? 1 : 0
    for (const p of plan.goals) { SEEN.buckets += p.bucketMode ? 1 : 0; SEEN.due += p.due ? 1 : 0; SEEN.locked += p.locked > 0 ? 1 : 0; SEEN.paidOverYears += p.multi ? 1 : 0 }

    it('each goal: allocated, needed today, status, its mix and its SIPs are the same', () => {
      expect(srv.plans.length).toBe(plan.goals.length)
      for (const p of plan.goals) {
        const q = srv.byId[p.goal.goalId], n = p.goal.goalName
        expect(q, n).toBeTruthy()
        close(q.has, p.has, `${n} has`); close(q.need, p.need, `${n} need`); close(q.locked, p.locked, `${n} locked`)
        expect(q.state, `${n} state`).toBe(p.state)
        expect(q.eqTarget, `${n} equity target`).toBe(p.eqTarget); expect(q.eqNow, `${n} equity now`).toBe(p.eqNow)
        expect(q.bucketMode, `${n} buckets`).toBe(p.bucketMode); expect(q.due, `${n} due`).toBe(p.due)
        expect(q.sip, `${n} SIP counted`).toBe(p.sip); expect(q.addSip, `${n} SIP to add`).toBe(p.addSip)
      }
    })

    it('the SIP stream: what runs today, what no goal needs, and how long a new SIP can run', () => {
      close(srv.plans.stream, plan.stream, 'stream'); close(srv.plans.spareSip, plan.spareSip, 'spare SIP')
      expect(srv.plans.sipMonths).toBe(plan.sipMonths)
    })

    it('"Add money" for all goals together: the same goals short, each by the same amount (the app works out the one amount)', () => {
      const s = todo.steps.find((x) => x.t === 'short')
      expect(srv.add.any).toBe(!!s)
      expect(srv.add.goals.map((g) => g.goalId).sort()).toEqual((s ? s.parts.map((x) => x.goal.goalId) : []).sort())
      for (const x of s ? s.parts : []) close(srv.add.goals.find((g) => g.goalId === x.goal.goalId).gap, x.gap, `${x.goal.goalName} short`)
    })

    it('the equity / debt check for all goals together gives the same answer', () => {
      const f = plan.family, g = srv.family
      close(g.P, f.P, 'goal money'); close(g.gap, f.gap, 'gap'); close(g.haveEq, f.haveEq, 'equity held %'); close(g.needEq, f.needEq, 'equity needed %')
      // a switch to safe funds (the one the email lists): the same people, funds, units and the fund to buy.
      // (Too little equity is not compared: the app first uses idle cash, which the emails do not list.)
      if (!(f.gap > 0)) return
      expect(g.status).toBe(f.status)
      const mine = (steps) => steps.filter((x) => x.t === 'switch' && x.toSafe)
      const a = mine(srv.steps), b = mine(todo.steps)
      expect(a.map((x) => x.owner || x.portfolioId)).toEqual(b.map((x) => x.owner || x.portfolioId))
      b.forEach((y, i) => {
        const x = a[i]
        close(x.total, y.total, `switch ${i + 1} total`)
        expect(x.sells.map((r) => fkey(r.fund))).toEqual(y.sells.map((r) => fkey(r.fund)))
        y.sells.forEach((r, j) => { close(x.sells[j].value, r.value, `${r.fund.fundName} value`); close(x.sells[j].units ?? 0, r.units ?? 0, `${r.fund.fundName} units`) })
        expect(x.buys.map((r) => (r.fund ? fkey(r.fund) : `none::${r.portfolioId}`))).toEqual(y.buys.map((r) => (r.fund ? fkey(r.fund) : `none::${r.portfolioId}`)))
      })
    })

    it('"Make it safer": the same goals, the same funds, units and amounts', () => {
      const mine = (steps) => steps.filter((x) => x.t === 'protect')
      const a = mine(srv.steps), b = mine(todo.steps)
      const k = (x) => `${x.goal.goalId}|${x.owner || ''}`   // one step per goal and person
      expect(a.map(k).sort()).toEqual(b.map(k).sort())
      for (const y of b) {
        const x = a.find((z) => k(z) === k(y))
        close(x.total, y.total, `${y.goal.goalName} total`)
        expect(x.sells.map((r) => fkey(r.fund)).sort()).toEqual(y.sells.map((r) => fkey(r.fund)).sort())
        for (const r of y.sells) { const q = x.sells.find((z) => fkey(z.fund) === fkey(r.fund)); close(q.value, r.value, `${r.fund.fundName} value`); close(q.units ?? 0, r.units ?? 0, `${r.fund.fundName} units`) }
        expect(x.buy ? fkey(x.buy) : null).toBe(y.buy ? fkey(y.buy) : null)
      }
    })
  })
}

describe('server goal rules · what was compared', () => {
  it('the families cover switches, "Make it safer", Add money, SIPs that stop, buckets, due goals, EPF and goals paid over years', () => {
    for (const [k, v] of Object.entries(SEEN)) expect(v, k).toBeGreaterThan(0)
    expect(SEEN.switchSells).toBeGreaterThan(SEEN.switchToSafe)   // at least one switch sells more than one fund
  })
})
