import { isHeld } from '../utils/held'
import { useMemo } from 'react'
import { useData } from '../context/DataContext'
import { budgetModel } from '../utils/budgetModel'
import { canTakeOut } from '../utils/needMoney'

// the same sums from plain data, without React (the server's email uses them too)
export { budgetModel, budgetFor } from '../utils/budgetModel'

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
