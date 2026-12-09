import { useMemo } from 'react'
import { useData } from '../context/DataContext'
import { readBudget, autoRows, budgetTotals, retireYearOf, isLive } from '../utils/budget'
import { canTakeOut } from '../utils/needMoney'

/**
 * The family's Income & expenses with every sum worked out (utils/budget.js):
 *   { b: { income, expenses }, auto: rows filled in from the other pages, t: totals a month, retireYear, started }
 * started: something has been added by hand (income or an expense).
 */
export function useBudget() {
  const { settings, liabilityList, insurancePolicies, mfTransactions, otherInvList, goalList } = useData()
  return useMemo(() => {
    const b = readBudget(settings)
    const retireYear = retireYearOf(goalList)
    const auto = autoRows({ liabilityList, insurancePolicies, mfTransactions, otherInvList, retireYear })
    const live = (r) => isLive(r, retireYear)
    return { b, auto, t: budgetTotals(b, auto, retireYear), retireYear, live, started: b.income.length + b.expenses.length > 0, ready: !!settings }
  }, [settings, liabilityList, insurancePolicies, mfTransactions, otherInvList, goalList])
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
/** The Family NAV shows once there are funds (or fund transactions), stocks, or gold and silver with a weight. */
export function useHasMarketMoney() {
  const { mfHoldings, mfTransactions, stockHoldings, otherInvList } = useData()
  return (mfHoldings || []).some((h) => Number(h.units) > 0) || (mfTransactions || []).length > 0 || (stockHoldings || []).some((s) => Number(s.quantity) > 0)
    || (otherInvList || []).some((i) => i.status !== 'Inactive' && Number(i.dynamicFields?.weightGrams) > 0)
}

export function useHasInvestments() {
  const { mfHoldings, stockHoldings, otherInvList } = useData()
  return (mfHoldings || []).some((h) => Number(h.units) > 0) || (stockHoldings || []).length > 0 || (otherInvList || []).some((i) => i.status !== 'Inactive')
}
