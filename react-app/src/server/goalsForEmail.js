// The family email's goals, worked out by the app's own goals code. `npm run build:gas` bundles this file (with
// utils/goalsCompute.js and what it uses) into gas-webapp/GoalsEngine.js as the global CFGoals, so the Apps Script
// web app sends the same split, statuses, steps and Add money as the Goals pages, without anyone opening the app.
// No React, no browser: plain data in, plain data out.
import { computeGoalPool, computeGoalsPlan } from '../utils/goalsCompute'
import { allGoalsToday } from '../utils/familyRoad'
import { withGoalMembers } from '../utils/goalExtras'
import { withPortfolioOwners } from '../utils/portfolioOwners'

const r0 = (x) => Math.round(Number(x) || 0)

/**
 * @param raw  what the app loads (the server's loadAllData lists + settings), as JSON — the app's names:
 *             { goalList, mfPortfolios, mfHoldings, mfTransactions, stockPortfolios, stockHoldings, stockTransactions,
 *               otherInvList, assetAllocations, members, investmentAccounts, goalPortfolioMappings, settings }
 * @returns null when there are no goals, else
 *   { byId: { goalId: plan }, plans, mappings, family, steps, all, add } — plan / step objects as the app has them;
 *   add: the one Add money for all goals: { any, goals: [{ goalId, goalName, gap, ef, now }], running, lump, sip, efSip,
 *         now, toDebt, toEq, buys, sipRows, move, sipStops }
 */
export function forEmail(raw) {
  const d = {
    ...raw,
    // as the app's data store has them (context/DataContext.jsx)
    mfHoldings: (raw.mfHoldings || []).map((h) => (h.schemeCode ? h : { ...h, schemeCode: h.fundCode })),
    goalList: withGoalMembers(raw.goalList || [], raw.members || []),
    mfPortfolios: withPortfolioOwners(raw.mfPortfolios || [], raw.investmentAccounts, raw.members),
  }
  const pool = computeGoalPool(d)
  const r = computeGoalsPlan(d, pool)
  if (!r.plan) return null
  const plans = r.plan.goals
  const byId = {}
  for (const p of plans) byId[p.goal.goalId] = p
  const steps = r.todo?.steps || []
  const s = steps.find((x) => x.t === 'short') || null
  const add = {
    any: !!s, running: r0(r.todo?.runningSip),
    goals: s ? s.parts.map((x) => ({ goalId: x.goal.goalId, goalName: x.goal.goalName, gap: r0(x.gap), ef: x.goal.goalType === 'Emergency Fund', now: !!x.now })) : [],
    lump: r0(s?.lump), sip: r0(s?.sip), efSip: r0(s?.efSip), now: r0(s?.now), toDebt: r0(s?.toDebt), toEq: r0(s?.toEq), sipStops: !!s?.sipStops,
    buys: s ? s.buys : [], sipRows: s ? s.sipRows : [], move: s?.move || null,
  }
  return { byId, plans, mappings: pool.mappings, family: r.plan.family, steps, all: allGoalsToday(plans), add }
}
