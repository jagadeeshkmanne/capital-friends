import { isHeld } from '../utils/held'
import { useMemo } from 'react'
import { useData } from '../context/DataContext'
import { readBudget, autoRows, budgetTotals, retireYearOf, retireYears, isLive, linesToCheck } from '../utils/budget'
import { canTakeOut } from '../utils/needMoney'

/**
 * The family's Income & expenses with every sum worked out (utils/budget.js):
 *   { b: { income, expenses }, auto: rows filled in from the other pages, t: totals a month, retireYear (the family's
 *     first retirement still to come), retireFor(row) (the year a row's "until I retire" ends: its person's own),
 *     live(row), gone(row) (its person is no longer in Members: not counted until the check says whose it is now),
 *     started, check: the lines to look at again (not confirmed for 6 months, or income without its person) }
 * started: something has been added by hand (income or an expense).
 */
export function useBudget() {
  const { settings, liabilityList, insurancePolicies, mfTransactions, mfHoldings, mfPortfolios, otherInvList, goalList, members } = useData()
  return useMemo(() => budgetModel({ settings, liabilityList, insurancePolicies, mfTransactions, mfHoldings, mfPortfolios, otherInvList, goalList, members }),
    [settings, liabilityList, insurancePolicies, mfTransactions, mfHoldings, mfPortfolios, otherInvList, goalList, members])
}
/** the same, from plain data (the checks build it this way too) */
export function budgetModel({ settings, liabilityList, insurancePolicies, mfTransactions, mfHoldings, mfPortfolios, otherInvList, goalList, members, now = new Date() }) {
  const b = readBudget(settings)
  const retireYear = retireYearOf(goalList, now), by = retireYears(goalList)
  const ids = members ? new Set(members.filter((m) => m.status !== 'Inactive').map((m) => m.memberId)) : null
  const gone = (r) => !!(ids && r?.member && !ids.has(r.member))
  const auto = autoRows({ liabilityList, insurancePolicies, mfTransactions, mfHoldings, mfPortfolios, otherInvList, retireYear, now })
  const live = (r) => isLive(r, retireYear, now, by) && !gone(r)
  return { b, auto, t: budgetTotals(b, auto, retireYear, now, { by, gone }), retireYear, by, retireFor: (r) => (r?.member && by[r.member]) || retireYear, live, gone,
    started: b.income.length + b.expenses.length > 0, ready: !!settings, check: linesToCheck(b, retireYear, now, { by, ids }) }
}

/** What a goal's "Monthly expenses (today)" can start from: retirement, what carries on after retiring; the emergency
    fund, what is spent each month (EMIs and premiums included). Rounded to ₹100; 0 when nothing has been added. */
export function budgetFor(budget, goalType) {
  if (!budget?.started) return 0
  const v = goalType === 'Retirement' ? budget.t.after : goalType === 'Emergency Fund' ? budget.t.out : 0
  return v > 0 ? Math.round(v / 100) * 100 : 0
}

/** Has the family added any investment yet? Need money and the Income & expenses card on Home show only then. */
/** Need money shows only when something can be taken out quickly (not EPF, PPF, NPS, property or gold alone). */
export function useCanTakeOut() {
  const { mfHoldings, stockHoldings, otherInvList } = useData()
  return useMemo(() => canTakeOut({ mfHoldings, stockHoldings, otherInvList }), [mfHoldings, stockHoldings, otherInvList])
}
export function useHasInvestments() {
  const { mfHoldings, stockHoldings, otherInvList } = useData()
  return (mfHoldings || []).some((h) => Number(h.units) > 0) || (stockHoldings || []).length > 0 || (otherInvList || []).some(isHeld)
}
