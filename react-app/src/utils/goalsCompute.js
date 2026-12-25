// The goals engine from plain data, with no React: what the Goals pages show and what the family email sends.
// The hooks (hooks/useGoalPoolSync.js, hooks/useGoalsPlan.js) call these with the app's data; the Apps Script web app
// runs the same code, bundled into gas-webapp/GoalsEngine.js (src/server/goalsForEmail.js, `npm run build:gas`), so
// the email always shows the app's numbers. Keep this file free of React, the browser and network calls.
import { attributeFamilyGoals, riskFraction } from './goalAttribution'
import { buildGoalPlan } from './goalPlan'
import { familyPlan } from './familyPlan'
import { goalTodo } from './goalTodo'
import { poolItems, sharePool } from './goalPool'
import { resolvePortfolioOwners } from './fundsDashboard'
import { withPortfolioSip } from './portfolioSip'
import { withGoalExtras, readGoalExtras } from './goalExtras'
import { taxInfo } from './familyTax'
import { readSetAside, lockStatus, lockedValues } from './goalSetAside'
import { goalStatus } from './goalStatus'
import { allGoalsToday } from './familyRoad'

/** The person's "Money for goals" switches, kept in the Settings tab as JSON { off: [ids], on: [ids] }. */
export function readPoolChoice(settings) {
  try { const c = JSON.parse(settings?.GoalsPool || '{}'); return { off: Array.isArray(c.off) ? c.off : [], on: Array.isArray(c.on) ? c.on : [] } } catch { return { off: [], on: [] } }
}

/** Pool + its share per goal, computed live from today's data (used by the goals page and the sync below). */
/** The pool share for all goals, from plain data (no React): used by useGoalPool and by the validation tests. */
export function computeGoalPool(d) {
  const { goalList, mfPortfolios, mfHoldings: rawHoldings, stockPortfolios, stockHoldings, otherInvList, assetAllocations, settings, members, investmentAccounts, goalPortfolioMappings: savedLinks, mfTransactions, stockTransactions } = d
  const mfHoldings = withPortfolioSip(rawHoldings, mfPortfolios, d.mfTransactions) // same SIPs as the goals page
  const allocMap = {}; (assetAllocations || []).forEach((a) => { if (a.assetAllocation) allocMap[a.fundCode] = a.assetAllocation })
  const eqOf = (h) => riskFraction(h, allocMap) // gold counts as growth, not safe
  const choice = readPoolChoice(settings)
  const goals = (withGoalExtras(goalList, settings) || []).filter((g) => g.isActive !== false)
  // owners: MF portfolios get theirs from the investment account, stock portfolios from the member id
  const people = members || []
  const mfP = resolvePortfolioOwners(mfPortfolios, investmentAccounts, people)
  const stP = (stockPortfolios || []).map((p) => ({ ...p, ownerName: p.ownerName || people.find((m) => m.memberId === p.ownerId)?.memberName || '' }))
  const withGoal = new Set(goals.map((g) => String(g.familyMemberName || '').trim().toLowerCase()))
  const kidNames = people.filter((m) => /^(son|daughter)$/i.test(String(m.relationship || '').trim()) && !withGoal.has(String(m.memberName || '').trim().toLowerCase())).map((m) => m.memberName)
  const kidGoalNames = people.filter((m) => /^(son|daughter)$/i.test(String(m.relationship || '').trim()) && withGoal.has(String(m.memberName || '').trim().toLowerCase())).map((m) => m.memberName)
  // who has retired: by their own retirement goal; someone without one, once every retirement goal's date has passed
  const rets = goals.filter((g) => g.goalType === 'Retirement' && Number.isFinite(new Date(g.targetDate).getTime())), today = new Date()
  const retired = (owner) => { const own = rets.filter((g) => nm(g.familyMemberName) && nm(g.familyMemberName) === nm(owner)), l = own.length ? own : rets; return l.length > 0 && l.every((g) => new Date(g.targetDate) <= today) }
  const items = poolItems({ mfPortfolios: mfP, mfHoldings, stockPortfolios: stP, stockHoldings, otherInvList, eqOf, choice, kidNames, kidGoalNames, retired })
  const reserved = savedLinks || [] // goals past their date keep the shares saved in the sheet
  const setAside = readSetAside(settings) // ... or, once locked a month before their date, exactly those units
  // what the statement shows since then: sold (withdrawn) or moved to another fund (still locked)
  const ownerOf = (pid) => items.find((i) => i.id === pid)?.owner || ''
  const lock = lockStatus({ setAside, mfTransactions, stockTransactions, ownerOf })
  const otherKnown = Array.isArray(otherInvList) && otherInvList.length > 0 // a missing FD counts as closed only then
  // one pass: each goal wants what it should hold today with no new money (its own path, utils/goalFlow.js), and the
  // money fills that nearest goal first. The running SIPs are shared after this, as one stream for all goals
  // (goalPlan.js), so which fund a SIP happens to run in no longer changes what a goal needs.
  const shared = sharePool({ goals, items, reserved, setAside, lock, otherKnown })
  return { items, choice, eqOf, allocMap, lock, ...shared }
}


/**
 * Which part of every investment Money for goals gives each active goal (utils/goalAttribution.js), from plain data
 * and a computeGoalPool() result. The goals plan below and the retirement buckets (pages/goals/RetirementBucketsPage.jsx)
 * both read it, so the buckets hold exactly the money the goals page shows for retirement.
 */
export function poolAttribution(raw, pool) {
  const goals = (withGoalExtras(raw?.goalList, raw?.settings) || []).filter((g) => g.isActive !== false)
  const mfHoldings = withPortfolioSip(raw?.mfHoldings, raw?.mfPortfolios, raw?.mfTransactions)
  const allocMap = {}; (raw?.assetAllocations || []).forEach((a) => { if (a.assetAllocation) allocMap[a.fundCode] = a.assetAllocation })
  return attributeFamilyGoals({ goals, mappings: pool?.mappings || [], mfHoldings, stockHoldings: raw?.stockHoldings, otherInvList: raw?.otherInvList, allocMap })
}

const YEAR = 365.25 * 864e5
const nm = (x) => String(x || '').trim().toLowerCase()
const c100 = (x) => Math.ceil(x / 100) * 100
const c500 = (x) => Math.ceil(x / 500) * 500   // no SIP under ₹500

/** The plan for all active goals (pool mode), from plain data and a computeGoalPool() result: no steps yet. */
function planCore(raw, pool) {
  const { goalList: rawGoals, mfHoldings: rawHoldings, assetAllocations, mfPortfolios, mfTransactions, settings } = raw
  const goalList = withGoalExtras(rawGoals, settings) // repeat / paid-over-years settings
  if (!goalList) return null
  const mfHoldings = withPortfolioSip(rawHoldings, mfPortfolios, mfTransactions) // the SIPs from the statement, as on the Mutual Funds page
  const goalPortfolioMappings = pool.mappings
  const allocMap = {}; (assetAllocations || []).forEach((a) => { if (a.assetAllocation) allocMap[a.fundCode] = a.assetAllocation })
  const active = goalList.filter((g) => g.isActive !== false)
  const attribution = poolAttribution(raw, pool)
  const eqOf = (h) => riskFraction(h, allocMap) // gold counts as growth, not safe
  const included = new Set(pool.items.filter((i) => i.included).map((i) => i.id))
  // one stream of SIPs for all goals: every SIP running in the mutual funds that are in Money for goals, and the
  // monthly money into its deposits (an RD). EPF / PPF / NPS contributions stay with their retirement goal.
  // A person's SIPs are counted until that person retires (their own retirement goal; no goal of their own: the
  // family's first retirement), since there is no salary to run them from after that. No retirement goal: no end.
  const now = new Date()
  const rets = active.filter((g) => g.goalType === 'Retirement' && new Date(g.targetDate) > now).sort((a, b) => new Date(a.targetDate) - new Date(b.targetDate))
  const monthsTo = (owner) => { const g = rets.find((x) => nm(x.familyMemberName) && nm(x.familyMemberName) === nm(owner)) || rets[0]; return g ? Math.max(1, Math.round(((new Date(g.targetDate) - now) / YEAR) * 12)) : Infinity }
  const ownerOfItem = Object.fromEntries(pool.items.map((i) => [i.id, i.owner]))
  const byEnd = {}
  const flows = (owner, amount) => { if (amount > 0) { const m = monthsTo(owner); byEnd[m] = (byEnd[m] || 0) + amount } }
  let debtStream = 0   // ₹ a month of it into debt / liquid funds: it fills the emergency fund first
  let eqStream = 0     // ₹ a month of it into equity funds: Add money can move part of it to a debt fund for a year
  for (const h of mfHoldings || []) if (included.has(h.portfolioId) && Number(h.units) > 0) { flows(ownerOfItem[h.portfolioId], Number(h.ongoingSIP) || 0); if (eqOf(h) < 0.2) debtStream += Number(h.ongoingSIP) || 0; else if (eqOf(h) >= 0.65) eqStream += Number(h.ongoingSIP) || 0 }
  for (const i of pool.items) if (i.included && i.type === 'Other' && i.kind === 'pool') { flows(i.owner, Number(i.monthly) || 0); if (!(i.eq > 0)) debtStream += Number(i.monthly) || 0 }
  const stream = Object.entries(byEnd).map(([m, amount]) => ({ amount, months: m === 'Infinity' ? Infinity : Number(m) }))
  // a SIP added today can run as long: until the family's first retirement
  const args = { goals: active, attribution, mfHoldings, mappings: goalPortfolioMappings, eqOf, pool: true, stream, sipMonths: monthsTo(null), debtStream }
  const plan = buildGoalPlan(args)
  // a goal whose money is locked: what the statement shows already withdrawn counts for it (it is not short)
  for (const p of plan.goals) { const a = pool.aside?.[p.goal.goalId]; if (a) p.withdrawn = a.withdrawn || 0 }
  return { plan, args, goalList, mfHoldings, active, allocMap, eqOf, included, goalPortfolioMappings, debtStream, eqStream }
}

/** The family's data with `amount` of new money in a liquid deposit (how "Add money" is checked). */
function withNewMoney(raw, amount) {
  const fd = { investmentId: '__new_money__', investmentName: 'New money', investmentType: 'Fixed Deposit', investmentCategory: 'Debt', familyMemberName: '', currentValue: amount, investedAmount: amount, status: 'Active', dynamicFields: {} }
  return { ...raw, otherInvList: [...(raw.otherInvList || []), fd] }
}

/**
 * "Add money" for all goals together, checked on the whole plan. New money fills the emergency fund and the nearest
 * goals first and only then the far ones (they get more of the SIPs instead), so the goals' gaps added up are not
 * always enough: the plan is run again with the money added until no goal is short.
 *   lump   one amount today after which no goal is short (a goal whose date has come and a retired goal too)
 *   sip    or this much more a month: the emergency fund's part (filled within a year) + the smallest level SIP,
 *          paid until the family's first retirement, after which no goal with a date is short
 *   now    the part only money today can fill (a goal whose date has come, a retired goal): needed with the SIP too
 * @returns null when no goal is short
 */
export function addMoneyFor(raw, pool, core) {
  const shortOf = (p) => goalStatus(p).short || 0
  const total = (c) => (c ? c.plan.goals.reduce((t, p) => t + shortOf(p), 0) : 0)
  const goals = core.plan.goals
  const s0 = total(core)
  if (!(s0 >= 1000)) return null
  const run = (amount) => { const d = withNewMoney(raw, amount); return planCore(d, computeGoalPool(d)) }
  // once: start from what the goals miss today; add what is still missing until nothing is
  let lump = c100(s0), after = null
  for (let i = 0; i < 6; i++) { after = run(lump); const r = total(after); if (r < 500) break; lump = c100(lump + r) }
  // what the goals then need in debt: new money first fills the nearest goals, which want more safe money
  const needAfter = after ? allGoalsToday(after.plan.goals) : null
  // a month: what only money today can fill is paid once (a goal whose date has come, a retired goal; and then the
  // emergency fund too, since new money fills it first); else the emergency fund is filled within a year by a SIP into
  // a debt fund; the rest is the smallest level SIP after which no goal with a date is short
  const nowGoals = goals.filter((p) => (p.state === 'due' || (p.isRet && p.years <= 0)) && shortOf(p) >= 1000)
  const ef = goals.find((p) => p.ef && p.state === 'short')
  const efShort = ef ? -ef.gap : 0
  if (nowGoals.length && ef) nowGoals.unshift(ef)
  const now = c100(nowGoals.reduce((t, p) => t + shortOf(p), 0))
  const efSip = ef && !nowGoals.length ? c500(Math.max(0, efShort / 12 - (core.debtStream || 0))) : 0
  const fut = (plan) => plan.goals.filter((p) => !p.ef && p.state === 'short' && p.years > 0)
  const base = now > 0 ? run(now) : core
  const short0 = base ? fut(base.plan) : []
  let sipFut = 0
  if (short0.length) {
    // with the emergency fund's SIP running (it then takes its part of the SIPs for a year)
    const a = { ...base.args, stream: [...base.args.stream, ...(efSip > 0 ? [{ amount: efSip, months: base.args.sipMonths }] : [])], debtStream: (base.args.debtStream || 0) + efSip }
    // covered in full (not only "within 2%"): the SIPs then share out exactly as the plan counts them
    const open = (goals) => goals.some((p) => !p.ef && p.state !== 'due' && p.years > 0 && p.gap < -100)
    const ok = (x) => !open(buildGoalPlan({ ...a, stream: [...a.stream, { amount: x, months: a.sipMonths }] }).goals)
    let lo = 0, hi = Math.max(500, short0.reduce((t, p) => t + (p.addSip || 0), 0))
    for (let i = 0; i < 6 && !ok(hi); i++) { lo = hi; hi *= 2 }
    for (let i = 0; i < 24 && hi - lo > 100; i++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid }
    sipFut = c500(hi)
  }
  // or no new money for the emergency fund: for a year, part of the equity SIPs already running goes into a debt fund
  // instead (each person's own, goalTodo.js lists which). The other goals get that much less for the year, so what
  // they then still need a month (new money) is worked out on the whole plan again.
  let move = null
  if (efSip > 0) {
    const want = Math.max(0, efShort / 12 - (core.debtStream || 0))
    const amount = Math.min(c500(want), Math.floor((core.eqStream || 0) / 500) * 500)
    if (amount >= 500) {
      const rest = c500(Math.max(0, want - amount))   // what the moved SIPs cannot cover: new money into the debt fund
      const aR = { ...base.args, stream: [...base.args.stream, ...(rest > 0 ? [{ amount: rest, months: base.args.sipMonths }] : [])], debtStream: (base.args.debtStream || 0) + amount + rest }
      const shortR = (goals) => goals.some((p) => !p.ef && p.state !== 'due' && p.years > 0 && p.gap < -100)
      const okR = (x) => !shortR(buildGoalPlan({ ...aR, stream: [...aR.stream, ...(x > 0 ? [{ amount: x, months: aR.sipMonths }] : [])] }).goals)
      let more = 0
      if (!okR(0)) {
        let lo = 0, hi = Math.max(500, sipFut)
        for (let i = 0; i < 8 && !okR(hi); i++) { lo = hi; hi *= 2 }
        for (let i = 0; i < 24 && hi - lo > 100; i++) { const mid = (lo + hi) / 2; if (okR(mid)) hi = mid; else lo = mid }
        more = c500(hi)
      }
      move = { amount, months: 12, rest, more, newSip: rest + more }
    }
  }
  // the SIP's safe part: the emergency fund's part, and each short goal's safe share of the rest (by its own mix)
  const w = short0.reduce((t, p) => t + (p.addSip || 0), 0)
  const debtShare = w > 0 ? short0.reduce((t, p) => t + (p.addSip || 0) * (1 - (p.eqTarget || 0) / 100), 0) / w : 0
  const sipStops = short0.some((p) => Number.isFinite(p.flow?.plusUntil) && (p.path?.n || 0) > p.flow.plusUntil)
  // which goals it is for: every goal short today, the one-time ones first
  const parts = goals.filter((p) => shortOf(p) >= 1000).map((p) => ({ p, goal: p.goal, gap: shortOf(p), now: nowGoals.includes(p) }))
    .sort((x, y) => (y.now - x.now) || ((y.p.ef ? 1 : 0) - (x.p.ef ? 1 : 0)) || (x.p.years - y.p.years))
  return { lump, sip: sipFut + efSip, sipFut, efSip, sipDebt: efSip + sipFut * debtShare, now, nowGoals: nowGoals.map((p) => p.goal), sipStops, parts,
    debtNeed: needAfter ? needAfter.debtNeed : null, move }
}

/** Same, from plain data and a computeGoalPool() result (used by the validation tests). */
export function computeGoalsPlan(raw, pool) {
  const core = planCore(raw, pool)
  if (!core) return { plan: null, todo: null, pool }
  const { plan, mfHoldings, active, allocMap, eqOf, included, goalPortfolioMappings } = core
  const { otherInvList, mfPortfolios, mfTransactions } = raw
  const efTake = new Set(goalPortfolioMappings.filter((m) => active.find((g) => g.goalId === m.goalId)?.goalType === 'Emergency Fund').map((m) => m.portfolioId))
  const cashItems = pool.items.filter((i) => i.included && i.type === 'Other' && /cash|saving/i.test(i.otherType || '') && !efTake.has(i.id))
  // goals whose money is locked (from a month before their date) wait to be withdrawn: they take no part in the
  // equity / safe moves
  // whose name each portfolio is in (a sale and its buy stay with one person), and what selling would cost in tax
  const ownerOf = Object.fromEntries(pool.items.filter((i) => i.type === 'MF').map((i) => [i.id, String(i.owner || '').trim() || i.id]))
  const taxOf = taxInfo({ mfHoldings, mfTransactions })
  // ₹ locked per fund for goals whose date is near, or ticked as withdrawn for a closed goal: no step sells those units
  const lockedRs = lockedValues({ ...pool.aside, ...pool.held })
  // the emergency fund's equity that the debt SIPs already running (and not needed by another goal) replace within a
  // year: the money for goals gives it that safe money first, so it is not sold
  const ef = plan.goals.find((p) => p.ef)
  const efCredit = ef ? Math.max(0, 12 * (core.debtStream || 0) - Math.max(0, (ef.target || 0) - (ef.has || 0))) : 0
  plan.family = familyPlan({ plans: plan.goals.filter((p) => !(p.state === 'due' && !p.isRet)), mfHoldings, included, cashItems, eqOf, lockedIds: new Set(pool.items.filter((i) => i.locked).map((i) => i.id)), ownerOf, taxOf, lockedRs, efCredit })
  plan.extra = pool.extra || 0
  const addMoney = addMoneyFor(raw, pool, core)
  const todo = goalTodo({ plans: plan.goals, family: plan.family, poolItems: pool.items, mfHoldings, mfPortfolios, otherInvList, lockedRs, eqOf, addMoney, efCredit })
  return { plan, todo, pool, active, allocMap }
}

/**
 * What all goals together would need if a goal were added or changed. The money and the SIPs are one pot, so a goal's
 * cost is what it adds to the total, not a SIP of its own. (The goal form does not show it: one amount, on the Goals
 * page, is enough. Kept for the checks: adding a goal must change the total by what that goal needs.)
 * @param draft   the goal as the form would save it (targetAmount already with inflation; _extras: { payYears, repeat })
 * @param editId  the goal being edited (null: a new goal)
 * @returns { lump, sip, toDebt, toEq, state } lump / sip: what Close the gap would then ask for (0: all covered)
 */
export function computeGoalPreview(d, draft, editId = null) {
  const id = editId || '__draft__'
  const { _extras: ex = {}, ...fields } = draft || {}
  const goal = { isActive: true, status: 'Active', ...fields, goalId: id }
  const goalList = editId ? (d.goalList || []).map((g) => (g.goalId === editId ? { ...g, ...goal } : g)) : [...(d.goalList || []), goal]
  const extras = readGoalExtras(d.settings)
  const settings = { ...d.settings, GoalExtras: JSON.stringify({ ...extras, [id]: { ...(extras[id] || {}), repeat: Math.max(0, Number(ex.repeat) || 0), payYears: Math.max(1, Number(ex.payYears) || 1), picked: true } }) }
  const data = { ...d, goalList, settings }
  const { plan, todo } = computeGoalsPlan(data, computeGoalPool(data))
  const st = todo?.steps?.find((x) => x.t === 'short')
  return { lump: st?.lump || 0, sip: st?.sip || 0, toDebt: st?.toDebt || 0, toEq: st?.toEq || 0, state: plan?.goals?.find((p) => p.goal.goalId === id)?.state || null }
}
