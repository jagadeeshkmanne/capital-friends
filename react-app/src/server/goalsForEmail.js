// The family email's goals, worked out by the app's own goals code. `npm run build:gas` bundles this file (with
// utils/goalsCompute.js and what it uses) into gas-webapp/GoalsEngine.js as the global CFGoals, so the Apps Script
// web app sends the same split, statuses, steps and Add money as the Goals pages, without anyone opening the app.
// No React, no browser: plain data in, plain data out.
import { computeGoalPool, computeGoalsPlan } from '../utils/goalsCompute'
import { allGoalsToday } from '../utils/familyRoad'
import { withGoalMembers } from '../utils/goalExtras'
import { withPortfolioOwners } from '../utils/portfolioOwners'
import { isLent, lentNow, isFamilyLoan, loanNow } from '../utils/moneyLent'

// the Family safety plan for the email's PDF (server/safetyForEmail.js): cfGoalsEngine_().safety(data, now, ownerEmail)
export { safety } from './safetyForEmail'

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

// a day as yyyy-mm-dd, in the server's own time zone (the script's, Asia/Kolkata)
const dayOf = (d) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '')

/**
 * Money lent and money borrowed from family or friends, worked out today the way the app does (utils/moneyLent.js), so
 * the email's net worth, tables and dates match the app. Only what is still owed.
 * @param raw  { otherInvList, liabilityList } as the server reads them
 * @returns { lent: [row], borrowed: [row] }, row: { id, name, member, relation, phone, given, givenOn, owed, interestDue,
 *   rate (% a year), plan ('once' | 'monthly' | 'open'), monthly, dueOn, late (days), missed, inDays, soon, received }
 */
export function lending(raw, nowMs) {
  const now = nowMs ? new Date(nowMs) : new Date()
  const row = (id, name, member, s) => ({ id, name: String(name || '').trim(), member: member || '', relation: String(s.dyn.relation || '').trim(),
    phone: String(s.dyn.phone || '').trim(), given: r0(s.given), givenOn: dayOf(s.givenOn), owed: r0(s.owed), interestDue: r0(s.interestDue),
    rate: Number(s.rate) || 0, plan: s.plan, monthly: r0(s.monthly), dueOn: dayOf(s.due), late: s.late || 0, missed: s.missed || 0,
    inDays: s.inDays == null ? null : s.inDays, soon: !!s.soon, received: r0(s.received) })
  const lent = (raw.otherInvList || []).filter((i) => isLent(i) && (!i.status || i.status === 'Active'))
    .map((i) => row(i.investmentId, i.investmentName, i.familyMemberName, lentNow(i, now))).filter((x) => x.owed > 0)
  const borrowed = (raw.liabilityList || []).filter((l) => isFamilyLoan(l) && l.status === 'Active')
    .map((l) => row(l.liabilityId, l.lenderName, l.familyMemberName, loanNow(l, now))).filter((x) => x.owed > 0)
  return { lent, borrowed }
}
