import { useMemo } from 'react'
import { useData } from '../context/DataContext'
import { useGoalPool } from './useGoalPoolSync'
import { computeGoalsPlan } from '../utils/goalsCompute'

/** The goals plan for all active goals (pool mode), the one family plan, and "To do this month" — shared by the
 *  Goals page and the app-wide "can't reach your goals" banner. */
export function useGoalsPlan() {
  const d = useData()
  const { goalList, mfHoldings, stockHoldings, otherInvList, assetAllocations, mfPortfolios, mfTransactions, settings, stockPortfolios, members, investmentAccounts, goalPortfolioMappings, stockTransactions } = d
  const pool = useGoalPool()
  // all the data the money for goals is worked out from: "Add money" runs it again with the new money added
  return useMemo(() => computeGoalsPlan({ goalList, mfHoldings, stockHoldings, otherInvList, assetAllocations, mfPortfolios, mfTransactions, settings, stockPortfolios, members, investmentAccounts, goalPortfolioMappings, stockTransactions }, pool),
    [goalList, mfHoldings, stockHoldings, otherInvList, assetAllocations, mfPortfolios, mfTransactions, settings, stockPortfolios, members, investmentAccounts, goalPortfolioMappings, stockTransactions, pool])
}

export { computeGoalsPlan, addMoneyFor, computeGoalPreview } from '../utils/goalsCompute'
