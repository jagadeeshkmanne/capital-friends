// End-to-end checks of the Goals page numbers on the sample family, in 5 situations (as on the previews):
// the pool share, each goal's numbers, "Rebalance this month", the gap step, the withdraw plan and the
// retirement refill must all add up. Pure functions only (the same ones the page uses).
import { describe, it, expect } from 'vitest'
import * as F from '../data/familyData'
import { inferCategory } from './fundCategory'
import { computeGoalPool } from '../hooks/useGoalPoolSync'
import { computeGoalsPlan, computeGoalPreview } from '../hooks/useGoalsPlan'
import { buildBucketRefillPlan } from './bucketRefill'
import { attributeFamilyGoals } from './goalAttribution'
import { getRecommendedAllocation } from '../data/glidePath'
import { sipForAmount } from './goalPlan'
import { goalStatus, goalNeed } from './goalStatus'
import { allGoalsToday } from './familyRoad'
import { riskFraction } from './goalAttribution'
import { sipToCover } from './goalFlow'

const past = (y) => { const d = new Date(); d.setFullYear(d.getFullYear() - y); return d.toISOString().slice(0, 10) }
const H = F.mfHoldings.map((h) => ({ ...h, category: inferCategory(h.fundName) }))
const OTHER = [...F.otherInvestments, { investmentId: 'OI-EPF', investmentType: 'EPF', investmentCategory: 'Debt', investmentName: 'EPF', familyMemberId: 'FM-001', familyMemberName: 'Jagadeesh', investedAmount: 1500000, currentValue: 2000000, status: 'Active' }]
const SCENARIOS = {
  base: (g) => g,
  short: (g) => ({ ...g, targetAmount: g.targetAmount * 3 }),
  due: (g) => (/car/i.test(g.goalName) ? { ...g, targetDate: past(0.1) } : g),
  done: (g) => (/car/i.test(g.goalName) ? { ...g, isActive: false, notes: 'Withdrawn on 05/10/2026' } : g),
  retired: (g) => (g.goalType === 'Retirement' && /2045/.test(g.goalName) ? { ...g, targetDate: past(2), monthlyExpenses: 50000 } : g),
}
const dataFor = (sc) => ({
  goalList: F.goals.map(SCENARIOS[sc]), goalPortfolioMappings: [...F.goalPortfolioMappings], mfHoldings: H, mfPortfolios: F.mfPortfolios,
  stockPortfolios: F.stockPortfolios, stockHoldings: F.stockHoldings, otherInvList: OTHER, assetAllocations: [], settings: {},
  members: F.familyMembers, investmentAccounts: F.investmentAccounts, mfTransactions: F.mfTransactions,
})
const near = (a, b, tol) => Math.abs(a - b) <= tol

for (const sc of Object.keys(SCENARIOS)) {
  describe(`goals numbers · ${sc}`, () => {
    const d = dataFor(sc)
    const pool = computeGoalPool(d)
    const { plan, todo } = computeGoalsPlan(d, pool)
    const live = plan.goals

    it('pool: every rupee is either in a goal or left over, and no investment is shared more than 100%', () => {
      const total = pool.items.filter((i) => i.included && i.value > 0).reduce((t, i) => t + i.value, 0)
      const got = Object.values(pool.byGoal).reduce((t, m) => t + m.got, 0)
      expect(near(got + pool.left, total, 2)).toBe(true)
      const byItem = {}
      for (const m of pool.mappings) byItem[m.portfolioId] = (byItem[m.portfolioId] || 0) + m.allocationPct
      for (const [id, pct] of Object.entries(byItem)) expect(pct, id).toBeLessThanOrEqual(100.05)
      expect(pool.extra).toBeGreaterThanOrEqual(0)
    })

    it('each goal shows what the pool gave it, and its state matches its numbers', () => {
      for (const p of live) {
        const m = pool.byGoal[p.goal.goalId]
        expect(near(p.has, m.got, Math.max(10, m.got * 0.01)), `${p.goal.goalName} has ${p.has} vs pool ${m.got}`).toBe(true)
        expect(p.need, p.goal.goalName).toBeLessThanOrEqual(p.target + 1)
        if (p.state === 'short') expect(p.has, p.goal.goalName).toBeLessThan(p.need)
        if (p.state === 'ok') expect(p.has + 1000, p.goal.goalName).toBeGreaterThanOrEqual(p.need)
      }
    })

    it('no free money while a goal is short (only retirement-only money may be left)', () => {
      const short = live.filter((p) => p.state === 'short' && p.years > 0)
      if (short.length) expect(pool.extra).toBeLessThan(1000)
    })

    it('the gap step adds up: SIP rows = SIP, one-time = gap, fund split = one-time', () => {
      const s = todo.steps.find((x) => x.t === 'short')
      // every goal short today is in it (a goal whose date has come and a retired goal too); the amount once is at
      // least what they miss (more when new money fills the nearest goals first: checked on the whole plan)
      const short = live.filter((p) => (goalStatus(p).short || 0) >= 1000)
      if (!short.length) { expect(s).toBeUndefined(); return }
      expect(near(s.gap, short.reduce((t, p) => t + goalStatus(p).short, 0), 1)).toBe(true)
      expect(s.lump).toBeGreaterThanOrEqual(s.gap - 100 * short.length)
      expect(s.sipRows.reduce((t, r) => t + r.sip, 0)).toBe(s.sip)
      if (s.buys.length) expect(s.buys.reduce((t, b) => t + b.amount, 0)).toBeLessThanOrEqual(s.lump + 1)
      for (const b of s.buys) if (b.fund) expect(b.fund.lumpsumRestricted ? 'restricted' : 'ok').toBe('ok')
      // the new money is split by kind: debt first while debt is short for all goals, the rest equity
      expect(s.toDebt + s.toEq).toBe(s.lump)
      const kindSum = (k) => s.buys.filter((b) => b.kind === k).reduce((t, b) => t + b.amount, 0)
      expect(kindSum('debt')).toBeLessThanOrEqual(s.toDebt + 1); expect(kindSum('equity')).toBeLessThanOrEqual(s.toEq + 1)
      for (const b of s.buys) if (b.fund) expect(riskFraction(b.fund, {}) < 0.2 ? 'debt' : 'equity', b.fund.fundName).toBe(b.kind)
    })

    it('the withdraw plan of a goal whose date has come adds up to what it holds', () => {
      for (const s of todo.steps.filter((x) => x.t === 'ready')) {
        const sum = s.rows.reduce((t, r) => t + r.value, 0)
        expect(near(sum, s.has, Math.max(10, s.has * 0.01)), s.goal.goalName).toBe(true)
        for (const r of s.rows.filter((x) => x.kind === 'mf')) {
          const h = H.find((x) => x.fundName === r.name && x.portfolioId === r.portfolioId)
          expect(r.units).toBeLessThanOrEqual((Number(h.units) || 0) + 0.001)
        }
      }
    })

    it('a near goal never sits far above its equity target without a "Make it safer" step', () => {
      for (const p of live.filter((x) => !x.isRet && x.state !== 'due' && x.years > 0 && x.years <= 5 && x.eqNow != null)) {
        // this month's switches to safe funds already make the nearest goals safer (todo.covered): "Make it safer"
        // is only for what they leave
        const amount = ((p.eqNow - p.eqTarget) / 100) * p.has - (todo.covered?.[p.goal.goalId] || 0), over = p.has > 0 ? (amount / p.has) * 100 : 0
        const step = todo.steps.find((x) => (x.t === 'protect' || x.t === 'warn') && x.goal.goalId === p.goal.goalId)
        if (over > 20 && Math.round(amount / 1000) * 1000 >= 25000) {
          expect(step, p.goal.goalName).toBeTruthy()
          expect(step.total).toBeLessThanOrEqual(p.has + 1)
          for (const r of step.sells || []) if (r.units != null) expect(near(r.units * (Number(r.fund.currentNav) || 0), r.value, 2)).toBe(true)
        } else expect(step, p.goal.goalName).toBeFalsy()
      }
    })

    it('family mix and the switch stay within 0–100%, and a sale and its buy are in the same person\'s name', () => {
      const f = plan.family
      if (f?.P > 0) { expect(f.haveEq).toBeGreaterThanOrEqual(0); expect(f.haveEq).toBeLessThanOrEqual(100); expect(f.needEq).toBeGreaterThanOrEqual(0); expect(f.needEq).toBeLessThanOrEqual(100) }
      for (const s of todo.steps.filter((x) => x.t === 'switch')) {
        expect(near(s.total, s.buys.reduce((t, b) => t + b.value, 0), 2)).toBe(true)
        const who = (pid) => String(pool.items.find((i) => i.id === pid)?.owner || '').trim() || pid
        for (const b of s.buys) expect(who(b.portfolioId)).toBe(who(s.portfolioId))
      }
    })

    it('the banner shows only when SIPs clearly cannot reach the goals', () => {
      if (todo.banner) expect(todo.banner.extraSip).toBeGreaterThanOrEqual(Math.max(5000, todo.runningSip * 0.25))
    })

    it('retirement refill keeps the money (it only moves) and never sells more growth than there is', () => {
      for (const p of live.filter((x) => x.isRet)) {
        const g = p.goal
        const att = attributeFamilyGoals({ goals: d.goalList.filter((x) => x.isActive !== false), mappings: pool.mappings, mfHoldings: H, stockHoldings: F.stockHoldings, otherInvList: OTHER, allocMap: {} })
        const yearsLeft = Math.max(0, (new Date(g.targetDate) - new Date()) / (365.25 * 864e5))
        const r = buildBucketRefillPlan({ goal: g, mappings: pool.mappings, holdings: H, portfolios: F.mfPortfolios, assetAllocations: [], targetEquityPct: getRecommendedAllocation('Retirement', yearsLeft).equity, otherInvestments: OTHER, attribution: att[g.goalId] })
        if (!r || r.noExpenses) continue
        const sum = (o) => (o.b1 || 0) + (o.b2 || 0) + (o.b3 || 0)
        expect(near(sum(r.after), sum(r.totals), 2), g.goalName).toBe(true)
        for (const k of ['b1', 'b2', 'b3']) expect(r.after[k]).toBeGreaterThanOrEqual(-1)
        for (const op of r.operations) for (const a of op.allocations) {
          const h = H.find((x) => x.portfolioId === a.portfolioId && String(x.schemeCode) === String(a.schemeCode))
          expect(h, a.fundName).toBeTruthy() // only real funds are sold (never EPF / PPF)
          expect(a.units).toBeLessThanOrEqual((Number(h.units) || 0) + 0.001)
        }
      }
    })
  })
}

// An emergency fund is needed in full any day: when the date typed for it passes it must not turn into a goal
// "whose date has come" (Ready to withdraw, a Withdraw step, no more first claim on the safe money).
describe('emergency fund · its date never comes', () => {
  const isEF = (x) => x.goal.goalType === 'Emergency Fund'
  const run = (fn) => { const d = { ...dataFor('base'), goalList: F.goals.map(fn) }; const pool = computeGoalPool(d); return { pool, ...computeGoalsPlan(d, pool) } }
  const base = run((g) => g)
  const passed = run((g) => (g.goalType === 'Emergency Fund' ? { ...g, targetDate: past(1) } : g))
  // an emergency fund bigger than all the money there is: it takes everything first and is still short
  const passedShort = run((g) => (g.goalType === 'Emergency Fund' ? { ...g, targetDate: past(1), targetAmount: g.targetAmount * 40 } : g))

  it('is never due and never gets a Withdraw step', () => {
    for (const r of [passed, passedShort]) {
      const ef = r.plan.goals.find(isEF), gs = goalStatus(ef)
      expect(ef.state).not.toBe('due')
      expect(gs.due).toBe(false)
      expect(gs.when).toBe('needed any time')
      expect(r.todo.steps.some((s) => s.t === 'ready' && s.goal.goalType === 'Emergency Fund')).toBe(false)
    }
  })

  it('keeps its first claim on the safe money, in full', () => {
    const a = base.plan.goals.find(isEF), b = passed.plan.goals.find(isEF)
    expect(near(b.has, a.has, Math.max(10, a.has * 0.01)), `${b.has} vs ${a.has}`).toBe(true)
    expect(b.state).toBe(a.state)
  })

  it('short: it is part of Close the gap, with a SIP that fills it in a year', () => {
    const ef = passedShort.plan.goals.find(isEF)
    expect(ef.state).toBe('short')
    expect(ef.addSip).toBeGreaterThan(0)
    expect(Number.isFinite(ef.addSip)).toBe(true)
    const s = passedShort.todo.steps.find((x) => x.t === 'short')
    expect(s.goals.some((g) => g.goalType === 'Emergency Fund')).toBe(true)
  })
})

describe('goal list · needed today and short add up', () => {
  for (const sc of Object.keys(SCENARIOS)) {
    it(`${sc}: a goal is short by what it needs minus what it holds`, () => {
      const d = dataFor(sc), pool = computeGoalPool(d), { plan } = computeGoalsPlan(d, pool)
      for (const p of plan.goals) {
        const gs = goalStatus(p), need = goalNeed(p)
        if (gs.short > 0 && p.has >= 1) expect(near(gs.short, need - p.has, 2), `${p.goal.goalName}: short ${gs.short}, need ${need}, has ${p.has}`).toBe(true)
        if (!(gs.short > 0)) expect(need - p.has, p.goal.goalName).toBeLessThanOrEqual(Math.max(1000, 0.05 * (p.target || 0)) + 1)
      }
    })
  }
})

describe('the SIP that fills an amount', () => {
  it('is never infinite, however near the date (at least one instalment)', () => {
    for (const years of [0.001, 0.02, 0.04, 0.05, 1 / 12, 1, 10]) {
      const sip = sipForAmount({ amountToday: 100000, years, annualReturn: 0.12 })
      expect(Number.isFinite(sip), `${years} yrs: ${sip}`).toBe(true)
      expect(sip).toBeGreaterThan(0)
    }
    expect(sipForAmount({ amountToday: 100000, years: 0, annualReturn: 0.12 })).toBe(0)
  })
})

// The money for goals is one pot. What it should hold (debt for the emergency fund and near goals, equity for far
// goals) is checked for all goals together, from what the investments hold today; the steps say what to move and
// where new money goes.
describe('one pot · debt and equity for all goals', () => {
  const onlyEquity = (k) => H.filter((h) => h.portfolioId === 'PFL-002').map((h) => ({ ...h, units: h.units * k, currentValue: h.currentValue * k }))
  const run = (over) => { const d = { ...dataFor('base'), goalPortfolioMappings: [], mfTransactions: [], ...over }; const pool = computeGoalPool(d); const r = computeGoalsPlan(d, pool); return { pool, ...r, all: allGoalsToday(r.plan.goals) } }
  const isEF = (p) => p.goal.goalType === 'Emergency Fund'
  const moved = (todo) => todo.steps.reduce((t, x) => t + (x.t === 'protect' ? x.total : x.t === 'switch' ? (x.toSafe ? 1 : -1) * x.total : 0), 0)

  it('the totals add up: needed = debt + equity, held = debt + equity, short = needed - held', () => {
    for (const sc of Object.keys(SCENARIOS)) {
      const d = dataFor(sc), pool = computeGoalPool(d), { plan } = computeGoalsPlan(d, pool), a = allGoalsToday(plan.goals)
      expect(near(a.debtNeed + a.eqNeed, a.need, 1), sc).toBe(true)
      expect(near(a.debtHave + a.eqHave, a.has, 1), sc).toBe(true)
      expect(a.has, sc).toBeLessThanOrEqual(a.need + 1)
      for (const r of a.rows) { expect(r.eq, r.p.goal.goalName).toBeGreaterThanOrEqual(0); expect(r.debt, r.p.goal.goalName).toBeGreaterThanOrEqual(-0.5); if (isEF(r.p)) expect(r.eq).toBe(0) }
    }
  })

  it('all the money in equity, enough in total: a step moves what the near goals need in debt; the emergency fund is refilled with new money, never by a sale', () => {
    const r = run({ mfHoldings: onlyEquity(6), otherInvList: [], stockHoldings: [] })
    const ef = r.plan.goals.find(isEF)
    expect(ef.has).toBeLessThan(1)                                            // it never holds equity, and there is no safe money
    expect(['short', 'filling']).toContain(ef.state)
    const s = r.todo.steps.find((x) => x.t === 'short')
    expect(s).toBeTruthy()                                                    // Add money refills it
    expect(s.goals.some((g) => g.goalType === 'Emergency Fund')).toBe(true)
    expect(s.efSip).toBeGreaterThan(0)                                        // a month at a time, within a year
    expect(r.todo.steps.some((x) => (x.t === 'protect' || x.t === 'warn') && x.goal?.goalType === 'Emergency Fund')).toBe(false)
    // the moves cover the other goals' debt; the emergency fund's part waits for new money (Add money counts the moves)
    const m = moved(r.todo)
    expect(near(m + s.toDebt, s.debtNeed - r.all.debtHave, Math.max(5000, s.debtNeed * 0.02)), `moved ${m} + new ${s.toDebt} vs debt missing ${s.debtNeed - r.all.debtHave}`).toBe(true)
    // no debt fund is held, so the buy names none (the app never picks a new fund for you)
    for (const st of r.todo.steps.filter((x) => x.t === 'switch')) for (const b of st.buys) expect(b.fund).toBeNull()
  })

  it('all the money in equity and short: the emergency fund holds no equity, the others nearest first; moves + new money give exactly the debt needed', () => {
    const r = run({ mfHoldings: onlyEquity(1), otherInvList: [], stockHoldings: [] })
    const ef = r.plan.goals.find(isEF)
    expect(ef.has).toBeLessThan(1)
    const byDate = r.plan.goals.filter((p) => !isEF(p)).sort((a, b) => a.years - b.years)
    // nearest first: once a goal is short, every later goal holds nothing
    const firstShort = byDate.findIndex((p) => p.has < p.need - Math.max(1000, 0.02 * p.need))
    expect(firstShort).toBeGreaterThanOrEqual(0)
    for (const p of byDate.slice(firstShort + 1)) expect(p.has, p.goal.goalName).toBeLessThan(1)
    const s = r.todo.steps.find((x) => x.t === 'short')
    expect(s).toBeTruthy()
    const debtBuy = s.buys.find((b) => b.kind === 'debt')
    expect(debtBuy.fund).toBeNull()                                           // none held: "start a debt or liquid fund"
    expect(near(moved(r.todo) + s.toDebt, s.debtNeed - r.all.debtHave, Math.max(5000, s.debtNeed * 0.02))).toBe(true)   // the debt they need once the money is in
    expect(s.sipRows.reduce((t, x) => t + x.sip, 0)).toBe(s.sip)
  })

  it('debt is what is missing: new money goes to a debt fund already held (a liquid fund first), not by the portfolio targets', () => {
    // the sample family, but with goals 3 times as big: short, and the near goals need safe money
    const r = run({ goalList: F.goals.map(SCENARIOS.short) })
    const s = r.todo.steps.find((x) => x.t === 'short')
    expect(s).toBeTruthy()
    if (s.toDebt > 0) {
      const b = s.buys.find((x) => x.kind === 'debt')
      expect(b.fund?.fundName).toMatch(/Liquid/)
      expect(b.amount).toBe(s.toDebt)
    }
  })
})

// The SIPs are one pot too. Money fills the goals nearest first; the family's running SIPs then build what money
// does not cover, nearest goal first, each until its own date. Checked with a second simulator written out here
// (equity at the goal's return, debt at 7%, EPF / PPF / NPS at 8%, less in equity as the date comes near).
describe('one pot · the SIPs are one stream for all goals', () => {
  const glide = (type, yl) => (type === 'Emergency Fund' ? 0 : type === 'Retirement' ? (yl <= 5 ? 75 : yl >= 10 ? 85 : Math.round(75 + 2 * (yl - 5))) : yl <= 1 ? 10 : yl <= 3 ? 30 : yl <= 5 ? 50 : yl <= 7 ? 65 : yl <= 10 ? 75 : 85)
  const taken = (p, k) => (typeof p.flow.sip === 'number' ? Math.min(p.flow.sip, p.flow.cap) : Math.min(p.flow.sip[k] || 0, p.flow.cap))
  // where a goal's money ends on its date, with `more` added to what it holds today and `plus` a month on top of its
  // SIPs (paid for the first `until` months only: a new SIP stops when the family retires)
  function ends(p, more = 0, plus = 0, until = Infinity) {
    const g = p.goal, T = p.years, n = Math.max(1, Math.round(T * 12)), dt = T / n
    const rE = Number(g.expectedCAGR) || 0.12, rD = Math.min(0.07, rE), rL = Math.min(0.08, rE)
    let free = p.has - p.locked + more, epf = p.locked
    for (let k = 1; k <= n; k++) {
      const e = glide(g.goalType, T - (k - 1) * dt) / 100, inEq = Math.max(0, Math.min(free, e * (free + epf)))
      free = inEq * Math.pow(1 + rE, dt) + (free - inEq) * Math.pow(1 + rD, dt) + taken(p, k) + (k <= until ? plus : 0)
      epf = epf * Math.pow(1 + rL, dt) + p.lockedSip
    }
    return free + epf
  }
  const isEF = (p) => p.goal.goalType === 'Emergency Fund'
  const sims = (plan) => plan.goals.filter((p) => !isEF(p) && !p.due && p.years > 0)
  const withSip = (per, n = 99) => H.map((h, i) => ({ ...h, ongoingSIP: i < n ? per : 0 }))
  const run = (over = {}) => { const d = { ...dataFor('base'), mfTransactions: [], ...over }; const pool = computeGoalPool(d); return { d, pool, ...computeGoalsPlan(d, pool) } }
  // (a portfolio's own SIP target counts when none of its funds has a SIP: switched off for "no SIPs")
  const CASES = { 'no SIPs': run({ mfHoldings: withSip(0), mfPortfolios: F.mfPortfolios.map((p) => ({ ...p, sipTarget: 0 })) }), 'small SIPs': run({ mfHoldings: withSip(3000) }), 'big SIPs': run({ mfHoldings: withSip(40000) }),
    'goals 3x, small SIPs': run({ mfHoldings: withSip(3000), goalList: F.goals.map(SCENARIOS.short) }), 'little money, good SIPs': run({ mfHoldings: withSip(15000).map((h) => ({ ...h, units: h.units * 0.05, currentValue: h.currentValue * 0.05 })), stockHoldings: [], otherInvList: [] }) }

  for (const [name, r] of Object.entries(CASES)) {
    it(`${name}: each goal lands on its amount with its money and its part of the SIPs; a short goal misses by exactly its gap`, () => {
      for (const p of sims(r.plan).filter((x) => !x.multi)) {
        if (p.gap < -1) {
          expect(ends(p), p.goal.goalName).toBeLessThan(p.target)
          expect(Math.abs(ends(p, -p.gap) - p.target) / p.target, `${p.goal.goalName}: its gap fills it`).toBeLessThan(1e-6)
          if (p.state === 'short') {
            expect(ends(p, 0, p.addSip, r.plan.sipMonths), `${p.goal.goalName}: +${p.addSip} a month`).toBeGreaterThanOrEqual(p.target - 1)
            expect(ends(p, 0, Math.max(0, p.addSip - 500), r.plan.sipMonths), `${p.goal.goalName}: ₹500 less is not enough`).toBeLessThan(p.target)
          }
        } else {
          expect(ends(p, Math.max(0, -p.gap)), p.goal.goalName).toBeGreaterThanOrEqual(p.target * (1 - 1e-9))      // (a gap under a rupee still counts as on track)
          // it takes only the SIP it needs
          if (taken(p, p.path.n) > 1 && p.flow.cap !== Infinity) expect(Math.abs(ends(p) - p.target) / p.target, p.goal.goalName).toBeLessThan(1e-6)
        }
      }
    })
    it(`${name}: no month gives out more SIP than is running, and a short goal leaves none for the goals after it`, () => {
      const order = sims(r.plan).sort((a, b) => a.years - b.years)
      const N = Math.max(1, ...order.map((p) => p.path.n))
      // an emergency fund being filled takes its part first, for a year
      const ef = (k) => (k <= 12 ? Math.min(r.plan.streamAt(k), r.plan.efRate || 0) : 0)
      for (let k = 1; k <= N; k++) expect(ef(k) + order.filter((p) => k <= p.path.n).reduce((t, p) => t + taken(p, k), 0), `month ${k}`).toBeLessThanOrEqual(r.plan.streamAt(k) + 0.01)
      expect(r.plan.spareSip).toBeCloseTo(Math.max(0, r.plan.stream - ef(1) - order.reduce((t, p) => t + taken(p, 1), 0)), 4)
      order.forEach((p, i) => { if (p.state === 'short') for (const q of order.slice(i + 1)) expect(taken(q, 1), `${q.goal.goalName} after ${p.goal.goalName}`).toBeLessThan(0.01) })
    })
  }

  it('the stream is every SIP running in the money for goals; EPF / PPF / NPS contributions stay with retirement', () => {
    const epf = OTHER.map((o) => (o.investmentType === 'EPF' ? { ...o, dynamicFields: { monthlyContribution: 12000 } } : o))
    const a = run({ mfHoldings: withSip(3000), otherInvList: epf })
    const included = new Set(a.pool.items.filter((i) => i.included).map((i) => i.id))
    expect(a.plan.stream).toBe(H.filter((h) => included.has(h.portfolioId) && h.units > 0).length * 3000)
    const ret = a.plan.goals.find((p) => p.isRet && p.locked > 0)
    expect(ret.lockedSip).toBe(12000)
    // its contributions grow with its EPF: it wants less money that can move than without them
    const b = run({ mfHoldings: withSip(3000) })
    expect(a.pool.byGoal[ret.goal.goalId].want).toBeLessThan(b.pool.byGoal[ret.goal.goalId].want)
  })

  it('a SIP keeps counting after a near goal is paid: more SIP never leaves the family more short, and enough covers everything', () => {
    const shortOf = (r) => allGoalsToday(r.plan.goals).short
    const a = shortOf(CASES['no SIPs']), b = shortOf(CASES['small SIPs']), c = shortOf(CASES['big SIPs'])
    expect(CASES['no SIPs'].plan.stream).toBe(0)
    expect(a).toBeGreaterThan(0)
    expect(b).toBeLessThan(a); expect(c).toBeLessThanOrEqual(b + 1)
    expect(c).toBeLessThan(1000)
    expect(CASES['big SIPs'].plan.spareSip + (CASES['big SIPs'].plan.efRate || 0)).toBeGreaterThan(0)
    // the goals after a short goal get the SIPs it stops using on its date (the next one first)
    const r = CASES['little money, good SIPs'], order = sims(r.plan).sort((x, y) => x.years - y.years)
    const nearer = order.find((p, i) => p.state === 'short' && i < order.length - 1), next = nearer ? order[order.indexOf(nearer) + 1] : null
    if (nearer) expect(next.flow.sip[nearer.path.n + 1], next.goal.goalName).toBeGreaterThan(next.flow.sip[1])
  })

  it('a person\'s SIPs are counted until that person retires: nothing is counted after the family\'s last retirement', () => {
    const r = CASES['small SIPs'], now = new Date()
    const rets = r.d.goalList.filter((g) => g.isActive !== false && g.goalType === 'Retirement' && new Date(g.targetDate) > now).map((g) => Math.max(1, Math.round(((new Date(g.targetDate) - now) / (365.25 * 864e5)) * 12))).sort((a, b) => a - b)
    expect(rets.length).toBeGreaterThan(0)
    expect(r.plan.streamAt(1)).toBe(r.plan.stream)
    for (let k = 2; k <= rets[rets.length - 1] + 2; k++) expect(r.plan.streamAt(k)).toBeLessThanOrEqual(r.plan.streamAt(k - 1))   // it only ever stops
    expect(r.plan.streamAt(rets[0])).toBe(r.plan.stream)                     // all of it runs until the first retirement
    expect(r.plan.streamAt(rets[0] + 1)).toBeLessThan(r.plan.stream)         // that person's SIPs stop there
    expect(r.plan.streamAt(rets[rets.length - 1] + 1)).toBe(0)               // and nothing after the last one
    // with no retirement goal at all, the SIPs have no end
    const none = run({ mfHoldings: withSip(3000), goalList: F.goals.filter((g) => g.goalType !== 'Retirement') })
    expect(none.plan.streamAt(600)).toBe(none.plan.stream)
    expect(none.plan.sipMonths).toBe(Infinity)
  })

  it('a SIP added today is counted until the family\'s first retirement, so a goal after it asks for a bigger SIP', () => {
    const r = CASES['no SIPs'], now = new Date()
    const first = Math.min(...r.d.goalList.filter((g) => g.isActive !== false && g.goalType === 'Retirement' && new Date(g.targetDate) > now).map((g) => Math.max(1, Math.round(((new Date(g.targetDate) - now) / (365.25 * 864e5)) * 12))))
    expect(r.plan.sipMonths).toBe(first)
    const later = sims(r.plan).filter((p) => p.state === 'short' && !p.multi && p.path.n > first + 6)
    expect(later.length).toBeGreaterThan(0)
    for (const p of later) {
      // paid until its own date it would be less; paid until the first retirement, this much covers it
      const untilItsDate = sipToCover(p.path, { ...p.flow, plusUntil: Infinity })
      expect(p.addSip, p.goal.goalName).toBeGreaterThan(untilItsDate)
      expect(ends(p, 0, p.addSip, first), p.goal.goalName).toBeGreaterThanOrEqual(p.target - 1)
      expect(ends(p, 0, p.addSip), `${p.goal.goalName}: paid until its date it would be more than enough`).toBeGreaterThan(p.target)
    }
    // goals before the first retirement are not changed by it
    for (const p of sims(r.plan).filter((x) => x.state === 'short' && !x.multi && x.path.n <= first)) expect(Math.abs(p.addSip - sipToCover(p.path, { ...p.flow, plusUntil: Infinity }))).toBeLessThanOrEqual(500)
  })

  it('an emergency fund gap is filled within a year (or by its date when that is later), in debt', () => {
    const r = run({ mfHoldings: withSip(0).map((h) => ({ ...h, units: h.units * 0.01, currentValue: h.currentValue * 0.01 })), stockHoldings: [], otherInvList: [] })
    const ef = r.plan.goals.find(isEF)
    expect(ef.state).toBe('short')
    const months = Math.max(12, Math.round(Math.max(0, (new Date(ef.goal.targetDate) - new Date()) / (365.25 * 864e5)) * 12))
    expect(ef.addSip).toBe(Math.ceil(-ef.gap / months / 500) * 500)
    const st = r.todo.steps.find((x) => x.t === 'short')
    expect(st.toDebt).toBeGreaterThanOrEqual(Math.round(-ef.gap / 100) * 100 - 100)
  })

  it('the goal form\'s preview: what all goals need with a goal added is what the plan says after it is saved', () => {
    const { d, todo } = CASES['small SIPs']
    const now = todo.steps.find((x) => x.t === 'short')
    const car = { goalType: 'Car', goalName: 'New car', familyMemberName: 'Family', targetAmount: 1500000, targetDate: new Date(Date.now() + 4 * 365.25 * 864e5).toISOString().slice(0, 10), expectedCAGR: 0.1, expectedInflation: 0.05, _extras: { payYears: 1 } }
    const pv = computeGoalPreview(d, car)
    expect(pv.lump).toBeGreaterThan((now?.lump || 0) + 500000)
    expect(pv.sip).toBeGreaterThanOrEqual(now?.sip || 0)
    // the same numbers once it is in the goal list
    const saved = { ...d, goalList: [...d.goalList, { ...car, goalId: 'NEW', isActive: true, _extras: undefined }] }
    const after = computeGoalsPlan(saved, computeGoalPool(saved)).todo.steps.find((x) => x.t === 'short')
    expect(pv.lump).toBe(after.lump); expect(pv.sip).toBe(after.sip)
    // editing a goal without changing it changes nothing
    const g = d.goalList.find((x) => x.isActive !== false && x.goalType === 'Retirement')
    const same = computeGoalPreview(d, { ...g }, g.goalId)
    expect(same.lump).toBe(now?.lump || 0); expect(same.sip).toBe(now?.sip || 0)
  })
})
