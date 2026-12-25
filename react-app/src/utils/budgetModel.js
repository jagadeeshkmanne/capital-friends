import { readBudget, autoRows, budgetTotals, retireYearOf, retireYears, isLive, linesToCheck } from './budget'
import { retireNeed } from './retireNeed'

/**
 * The family's Income & expenses with every sum worked out (utils/budget.js), from plain data: no React, so the
 * server's email can work it out too. hooks/useBudget.js gives the app the same thing from its data store.
 *   { b: { income, expenses }, auto: rows filled in from the other pages, t: totals a month, retireYear (the family's
 *     first retirement still to come), retireFor(row) (the year a row's "until I retire" ends: its person's own),
 *     live(row), gone(row) (its person is no longer in Members: not counted until the check says whose it is now),
 *     started, check: the lines to look at again (not confirmed for 6 months, or income without its person),
 *     need: what savings must pay once the first person retires (utils/retireNeed.js; null without a retirement goal) }
 */
export function budgetModel({ settings, liabilityList, insurancePolicies, mfTransactions, mfHoldings, mfPortfolios, otherInvList, goalList, members, now = new Date() }) {
  const b = readBudget(settings)
  const retireYear = retireYearOf(goalList, now), by = retireYears(goalList)
  const ids = members ? new Set(members.filter((m) => m.status !== 'Inactive').map((m) => m.memberId)) : null
  const gone = (r) => !!(ids && r?.member && !ids.has(r.member))
  const auto = autoRows({ liabilityList, insurancePolicies, mfTransactions, mfHoldings, mfPortfolios, otherInvList, now })
  const live = (r) => isLive(r, retireYear, now, by) && !gone(r)
  // the first retirement still to come; everyone has retired: from today
  const rets = (goalList || []).filter((g) => g.goalType === 'Retirement' && g.isActive !== false && Number.isFinite(new Date(g.targetDate).getTime()))
    .sort((x, y) => new Date(x.targetDate) - new Date(y.targetDate))
  const first = rets.find((g) => new Date(g.targetDate) > now) || rets[rets.length - 1]
  const need = first ? retireNeed({ b, auto, by, gone }, { from: first.targetDate, who: first.familyMemberId || '' }, now) : null
  return { b, auto, need, t: budgetTotals(b, auto, retireYear, now, { by, gone }), retireYear, by, retireFor: (r) => (r?.member && by[r.member]) || retireYear, live, gone,
    started: b.income.length + b.expenses.length > 0, ready: !!settings, check: linesToCheck(b, retireYear, now, { by, ids }) }
}

/** What a goal's "Monthly expenses (today)" can start from: retirement, what the home spends for life after retiring; the
    emergency fund, what is spent each month (EMIs and premiums included). Rounded to ₹100; 0 when nothing has been added.
    (Rent and pension are taken off in the goal itself, and lines that end later added: utils/retireNeed.js) */
export function budgetFor(budget, goalType) {
  if (!budget?.started) return 0
  const v = goalType === 'Retirement' ? budget.t.after : goalType === 'Emergency Fund' ? budget.t.out : 0
  return v > 0 ? Math.round(v / 100) * 100 : 0
}

