import { describe, it, expect } from 'vitest'
import { computeGoalPool, computeGoalsPlan, poolAttribution } from './goalsCompute'
import { buildBucketRefillPlan } from './bucketRefill'
import { bucketCheck, bucketReminders, growthStep, growthWords, growthLater, retiredShort, planNotes } from './bucketCheck'
import { bucketActions } from './bucketActions'
import { getRetirementExpenseBasis } from './retirementBuckets'
import { goalStatus, goalNeed } from './goalStatus'
import { allGoalsToday, goalYears } from './familyRoad'
import { budgetModel } from './budgetModel'
import { goalWithIncome, retirementTarget } from './retireNeed'
import { readGoalExtras } from './goalExtras'
import { planCheck } from './planChecks'
import { forEmail } from '../server/goalsForEmail'

// Every kind of savings a family can have (most of them without mutual funds) in every stage of life: the plan must
// add up, never show a broken number, and never leave the children's fees with nothing while a retired parent has money.
const now = new Date()
const inY = (y) => new Date(now.getTime() + y * 365.25 * 864e5).toISOString().slice(0, 10)
const day = now.toISOString().slice(0, 10)
const members = [['M1', 'Suresh', 'Self'], ['M2', 'Lakshmi', 'Spouse'], ['M3', 'Karthik', 'Son'], ['M4', 'Sneha', 'Daughter']]
  .map(([memberId, memberName, relationship]) => ({ memberId, memberName, relationship, status: 'Active' }))

let n = 0
const CAT = { 'Cash / Savings': 'Cash', 'Sweep-in FD': 'Cash', 'Sovereign Gold Bond': 'Gold', 'Digital Gold': 'Gold', 'Physical Gold': 'Gold', 'Real Estate': 'Property', Equity: 'Equity', 'ESOP / RSU': 'Equity', 'Money lent': 'Lent', Crypto: 'Alternative', Other: 'Other' }
const oi = (type, lakh, x = {}) => ({ investmentId: `O${++n}`, investmentType: type, investmentCategory: CAT[type] || 'Debt', investmentName: `My ${type}`, familyMemberId: 'M1', familyMemberName: 'Suresh',
  investedAmount: lakh * 1e5, currentValue: lakh * 1e5, status: 'Active', dynamicFields: {}, lastUpdated: day, ...x })
const fund = (code, name, category, lakh, eq, sip = 0) => ({ portfolioId: 'P1', schemeCode: code, fundCode: code, fundName: name, category, units: 1000, currentNav: lakh * 100, currentValue: lakh * 1e5, investment: lakh * 9e4, avgNav: lakh * 90,
  athNav: lakh * 101, belowATHPct: 1, targetAllocationPct: 0, ongoingSIP: sip, _alloc: { Equity: eq, Debt: 100 - eq } })
const mf = (...list) => ({ mfPortfolios: [{ portfolioId: 'P1', portfolioName: 'PFL-Suresh', ownerName: 'Suresh', investmentAccountId: 'A1', status: 'Active' }], mfHoldings: list, assetAllocations: list.map((h) => ({ fundCode: h.fundCode, assetAllocation: h._alloc })) })
const EQ = (l, sip) => fund('100', 'Nifty 50 Index Fund', 'Index Fund', l, 99, sip), DEBT = (l) => fund('200', 'Short Term Debt Fund', 'Short Duration', l, 0), LIQ = (l) => fund('300', 'Liquid Fund', 'Liquid', l, 0)
const loan = { liabilityId: 'L1', liabilityType: 'Home Loan', lenderName: 'SBI', familyMemberId: 'M1', outstandingBalance: 1500000, emiAmount: 25000, interestRate: 8.5, status: 'Active' }
const lic = { policyId: 'I1', policyName: 'Jeevan Anand', policyType: 'Endowment', company: 'LIC', memberId: 'M1', insuredMember: 'Suresh', sumAssured: 1000000, premium: 48000, premiumFrequency: 'Annual', status: 'Active', dynamicFields: {} }

const MONEY = {
  'nothing': {},
  'only policies': { insurancePolicies: [lic] },
  'only loans': { liabilityList: [loan] },
  'only savings': { otherInvList: [oi('Cash / Savings', 75)] },
  'only FD': { otherInvList: [oi('Fixed Deposit', 75)] },
  'only sweep-in FD': { otherInvList: [oi('Sweep-in FD', 75)] },
  'only RD': { otherInvList: [oi('Recurring Deposit', 20, { dynamicFields: { monthlyContribution: 5000 } })] },
  'only bonds': { otherInvList: [oi('Bonds', 60)] },
  'only EPF': { otherInvList: [oi('EPF', 75)] },
  'only PPF': { otherInvList: [oi('PPF', 40, { dynamicFields: { monthlyContribution: 12500 } })] },
  'only NPS': { otherInvList: [oi('NPS', 50)] },
  'EPF + PPF + NPS': { otherInvList: [oi('EPF', 30), oi('PPF', 25), oi('NPS', 20)] },
  'EPF + PPF + NPS + FD + savings': { otherInvList: [oi('EPF', 25), oi('PPF', 15), oi('NPS', 10), oi('Fixed Deposit', 15), oi('Cash / Savings', 10)] },
  'all of it, with a loan and a policy': { otherInvList: [oi('EPF', 25), oi('PPF', 15), oi('NPS', 10), oi('Fixed Deposit', 15), oi('Cash / Savings', 10)], liabilityList: [loan], insurancePolicies: [lic] },
  'EPF received as cash': { otherInvList: [oi('Cash / Savings', 40, { notes: 'From EPF, PPF' }), oi('Fixed Deposit', 10)] },
  'house and gold only': { otherInvList: [oi('Real Estate', 90), oi('Physical Gold', 12)] },
  'gold bonds and money lent': { otherInvList: [oi('Sovereign Gold Bond', 10), oi('Digital Gold', 3), oi('Money lent', 5, { dynamicFields: { rate: 0 } })] },
  'very little': { otherInvList: [oi('Cash / Savings', 0.4)] },
  'both parents have FD and EPF': { otherInvList: [oi('EPF', 20), oi('Fixed Deposit', 20), oi('EPF', 18, { familyMemberId: 'M2', familyMemberName: 'Lakshmi' }), oi('Fixed Deposit', 12, { familyMemberId: 'M2', familyMemberName: 'Lakshmi' })] },
  'equity funds only': mf(EQ(60, 10000)),
  'debt and liquid funds only': mf(DEBT(40), LIQ(15)),
  'funds, FD and EPF': { ...mf(EQ(30, 10000), DEBT(10), LIQ(5)), otherInvList: [oi('Fixed Deposit', 10), oi('EPF', 20)] },
}

const line = (id, kind, name, amount, till = 'always', x = {}) => ({ id, kind, name, amount, per: 'month', till, checked: day, ...x })
const spend = line('e1', 'groceries', 'Home', 20000), rent = line('i1', 'rent', 'Shop rent', 12000), salary = (m, a) => line(`s${m}`, 'salary', 'Salary', a, 'retire', { member: m })
const budgetOf = (income, expenses) => JSON.stringify({ v: 1, income, expenses })
const R = (id, y, who, monthly, age, x = {}) => ({ goalId: id, goalType: 'Retirement', goalName: `${who}'s retirement`, familyMemberId: who === 'Suresh' ? 'M1' : 'M2', familyMemberName: who, monthlyExpenses: monthly, retirementAge: age,
  targetDate: inY(y), targetAmount: retirementTarget({ spend: monthly, retirementAge: age, inflation: 0.06, targetDate: inY(y) }, now).target, expectedInflation: 0.06, expectedCAGR: 0.1, createdDate: day, isActive: true, ...x })
const K = (id, y, who = 'Karthik') => ({ goalId: id, goalType: 'Child Education', goalName: `${who}'s college`, familyMemberId: who === 'Karthik' ? 'M3' : 'M4', familyMemberName: who, targetAmount: 1000000, targetDate: inY(y), expectedInflation: 0.08, expectedCAGR: 0.1, createdDate: day, isActive: true })
const EF = { goalId: 'EF', goalType: 'Emergency Fund', goalName: 'Emergency fund', familyMemberName: 'Suresh', targetAmount: 300000, targetDate: inY(1), monthlyExpenses: 50000, emergencyMonths: 6, expectedInflation: 0, expectedCAGR: 0.07, createdDate: day, isActive: true }
const CAR = { goalId: 'CAR', goalType: 'Car', goalName: 'Car', familyMemberName: 'Suresh', targetAmount: 600000, targetDate: inY(3), expectedInflation: 0.05, expectedCAGR: 0.1, createdDate: day, isActive: true }
const extras = (x) => ({ GoalExtras: JSON.stringify(x) })

const LIFE = {
  'no goals': { goalList: [] },
  'retired, two in college': { goalList: [R('R1', -0.5, 'Suresh', 20000, 45), K('K1', 0.4), K('K2', 1.4, 'Sneha')], settings: { Budget: budgetOf([rent], [spend]) } },
  'the same with the rent counted': { goalList: [{ ...R('R1', -0.5, 'Suresh', 20000, 45), monthlyExpenses: 8000, targetAmount: 3200000 }, K('K1', 0.4), K('K2', 1.4, 'Sneha')],
    settings: { Budget: budgetOf([rent], [spend]), ...extras({ R1: { repeat: 0, payYears: 1, asOf: day, spend: 20000, inc: 12000 } }) } },
  'retired, school fees for 6 more years': { goalList: [{ ...R('R1', -2, 'Suresh', 20000, 50), targetAmount: 7272727 + 15000 * 73 }, K('K1', 6)],
    settings: { Budget: budgetOf([], [spend, line('e2', 'school', 'School fees', 15000, String(now.getFullYear() + 6))]), ...extras({ R1: { repeat: 0, payYears: 1, asOf: day, spend: 20000, some: [{ name: 'School fees', amount: 15000, end: (now.getFullYear() + 6) * 12 + 11 }] } }) } },
  'retired, nothing else': { goalList: [R('R1', -3, 'Suresh', 30000, 60)] },
  'retires during college': { goalList: [R('R1', 2, 'Suresh', 40000, 55), K('K1', 1), K('K2', 3, 'Sneha')], settings: { Budget: budgetOf([salary('M1', 90000)], [line('e1', 'groceries', 'Home', 40000)]) } },
  'retires after college': { goalList: [R('R1', 15, 'Suresh', 40000, 60), K('K1', 5), K('K2', 8, 'Sneha'), EF], settings: { Budget: budgetOf([salary('M1', 120000)], [line('e1', 'groceries', 'Home', 40000)]) } },
  'college only, no retirement goal': { goalList: [K('K1', 2), K('K2', 5, 'Sneha')] },
  'emergency fund only': { goalList: [EF] },
  'one retired, one still working': { goalList: [R('R1', -1, 'Suresh', 25000, 58), R('R2', 6, 'Lakshmi', 25000, 60), K('K1', 0.6)], settings: { Budget: budgetOf([salary('M2', 40000)], [line('e1', 'groceries', 'Home', 45000)]) } },
  'retired, with an emergency fund and a car': { goalList: [R('R1', -1, 'Suresh', 25000, 60), EF, CAR, K('K1', 1.2)] },
}

const EMPTY = { goalPortfolioMappings: [], mfHoldings: [], mfPortfolios: [], stockPortfolios: [], stockHoldings: [], otherInvList: [], assetAllocations: [], liabilityList: [], insurancePolicies: [], settings: {}, members, investmentAccounts: [], mfTransactions: [], stockTransactions: [] }
const family = (m, l) => ({ ...EMPTY, ...MONEY[m], ...LIFE[l] })
const allocOf = (d) => Object.fromEntries(d.assetAllocations.map((a) => [a.fundCode, a.assetAllocation]))
const NPS = /nps/i, EPF = /epf|ppf|nps/i

/** every number in a value is finite, every text is free of broken words */
function clean(x, where, seen = new Set(), path = '') {
  if (x == null || typeof x === 'boolean' || typeof x === 'function') return
  if (typeof x === 'number') { if (Number.isNaN(x)) throw new Error(`${where}: NaN at ${path}`); return }
  if (typeof x === 'string') { if (/NaN|undefined|Infinity|\[object|null/.test(x)) throw new Error(`${where}: "${x.slice(0, 90)}" at ${path}`); return }
  if (typeof x !== 'object' || x instanceof Date || ArrayBuffer.isView(x) || seen.has(x)) return
  seen.add(x)
  for (const [k, v] of Object.entries(x)) clean(v, where, seen, `${path}.${k}`)
}

describe('every kind of family', () => {
  for (const l of Object.keys(LIFE)) for (const m of Object.keys(MONEY)) {
    it(`${l} · ${m}`, () => {
      const d = family(m, l), where = `${l} · ${m}`
      const pool = computeGoalPool(d), { plan, todo } = computeGoalsPlan(d, pool)
      clean(pool.byGoal, where); clean(plan.goals, where); clean(todo, where)
      const plans = plan.goals, by = Object.fromEntries(plans.map((p) => [p.goal.goalId, p]))
      const isRet = (p) => p.goal.goalType === 'Retirement', retired = plans.filter((p) => isRet(p) && p.years <= 0)

      // 1. the money adds up: what the goals hold and what is left over is all of it
      const all = pool.items.filter((i) => i.included).reduce((t, i) => t + i.value, 0)
      const given = Object.values(pool.byGoal).reduce((t, g) => t + g.got, 0)
      expect(given + pool.left).toBeCloseTo(all, 0)
      // 2. no goal has more than it needs (only a retirement goal can, with EPF / PPF / NPS)
      for (const [id, g] of Object.entries(pool.byGoal)) if (!isRet(by[id])) expect(g.got, id).toBeLessThanOrEqual(g.want + 2)
      // 3. NPS never pays for another goal; EPF and PPF only once their owner has retired
      const open = retired.length > 0
      for (const p of plans.filter((x) => !isRet(x))) for (const it of p.att.items || []) {
        const t = String(it.holding?.investmentType || '')
        expect(NPS.test(t), `${p.goal.goalName} holds ${t}`).toBe(false)
        if (!open) expect(EPF.test(t), `${p.goal.goalName} holds ${t}`).toBe(false)
      }
      // 4. a retired parent never leaves the children's fees with nothing: when the fees are short, retirement holds no
      //    more than what is lived on until the last fee is paid (and what can pay for nothing else: NPS)
      if (retired.length) {
        const free = (p) => p.has - (p.att.items || []).filter((i) => NPS.test(String(i.holding?.investmentType || ''))).reduce((t, i) => t + i.value, 0)
        for (const p of plans.filter((x) => x.goal.goalType === 'Child Education' && (goalStatus(x).short || 0) > 1000)) {
          const last = Math.max(0, p.years) + 3
          for (const r of retired) expect(free(r), `${r.goal.goalName} against ${p.goal.goalName}`).toBeLessThanOrEqual(Math.max(24, 12 * last) * getRetirementExpenseBasis(r.goal).monthlyExpense * 1.15 + 1000)
        }
      }
      // 5. every text and number a page shows for a goal
      for (const p of plans) { clean(goalStatus(p), where); clean(goalNeed(p), where); clean(goalYears(p), where) }
      clean(allGoalsToday(plans), where)
      const s = (todo?.steps || []).find((x) => x.t === 'short')
      const shortAll = plans.reduce((t, p) => t + (goalStatus(p).short || 0), 0)
      if (plans.length && shortAll > 5000) expect(s?.lump, 'short, but no Add money').toBeGreaterThan(0)
      // 6. the retirement buckets: 2 and 5 years of what savings pay, and words that make sense
      const att = poolAttribution(d, pool)
      for (const p of plans.filter(isRet)) {
        const items = att[p.goal.goalId]?.items || [], b = getRetirementExpenseBasis(p.goal)
        clean(b.monthlyExpense, where)
        const rp = buildBucketRefillPlan({ goal: p.goal, items, portfolios: d.mfPortfolios, assetAllocations: d.assetAllocations, targetEquityPct: p.eqTarget })
        clean(bucketActions({ goal: p.goal, plan: rp, income: null }), where); clean(planNotes(rp), where); clean(bucketReminders({ items, age: 60, retAge: 58 }), where)
        if (rp && !rp.noExpenses && rp.refillTargets) {
          expect(rp.refillTargets.b1).toBeCloseTo(24 * b.monthlyExpense, 0)
          const tgt = { inc: b.monthlyExpense * 24, stb: b.monthlyExpense * 60, gro: Math.max(0, p.target - b.monthlyExpense * 84) }
          for (const free of [0, 500000]) clean(bucketCheck({ tgt, inc: rp.totals.b1, stb: rp.totals.b2, gro: rp.totals.b3, locked: 0, monthly: b.monthlyExpense, plan: rp, retired: p.years <= 0, freeSafe: free }), where)
          const g = growthStep(rp)
          clean(growthLater(rp), where)
          if (g) {
            clean(growthWords(g), where)
            expect(p.years).toBeLessThanOrEqual(0)
            // never money needed in the next 7 years
            expect(rp.totals.b1 + rp.totals.b2 - g.amount).toBeGreaterThanOrEqual(84 * b.monthlyExpense - 1)
          }
        }
        if (p.years <= 0 && (goalStatus(p).short || 0) >= 1000) { const w = retiredShort(p); clean(w, where); expect(w.less).toBeGreaterThan(0) }
      }
      // 7. Income & expenses, the question about rent, the family's checks and the email
      const budget = budgetModel({ ...d, goalList: d.goalList }), ex = readGoalExtras(d.settings)
      clean(budget.need, where)
      for (const g of d.goalList) clean(goalWithIncome(g, ex[g.goalId], budget), where)
      clean(planCheck({ budget: budget.b, check: budget.check, retireYear: budget.retireYear, totals: budget.t, need: budget.need, auto: budget.auto, goals: d.goalList, loans: d.liabilityList, policies: d.insurancePolicies, otherInvList: d.otherInvList, members, safety: {} }).items, where)
      const mail = forEmail(d)
      if (plans.length) for (const p of mail.plans) expect(p.has, 'the email shows the same money').toBeCloseTo(by[p.goal.goalId].has, 0)
      void allocOf
    })
  }
})
