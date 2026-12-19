// The Family safety plan's numbers, all from the app's own data: Income & expenses (what the home spends, whose income),
// Insurance, Loans, Goals (the emergency fund, what all goals need today), Need money (the quick money, safest first),
// the investments, and what only the family knows (utils/safetyPlan.js). null while the data is loading.
import { useMemo } from 'react'
import { useData } from '../../../context/DataContext'
import { useAuth } from '../../../context/AuthContext'
import { useBudget } from '../../../hooks/useBudget'
import { useGoalsPlan } from '../../../hooks/useGoalsPlan'
import { useGoalPool } from '../../../hooks/useGoalPoolSync'
import { usePlanChecks } from '../../../hooks/usePlanChecks'
import { safetyModel } from '../../../utils/safetyModel'

export { safetyModel }

export function useSafetyModel() {
  const { settings, members, insurancePolicies, liabilityList, otherInvList, mfHoldings, mfPortfolios, mfTransactions, stockHoldings, stockPortfolios,
    investmentAccounts, banks, goalList, assetAllocations, goalPortfolioMappings, stockTransactions } = useData()
  const { user } = useAuth()
  const budget = useBudget()
  const { plan } = useGoalsPlan()
  const pool = useGoalPool()
  const checks = usePlanChecks()
  return useMemo(() => safetyModel({ settings, members, insurancePolicies, liabilityList, otherInvList, mfHoldings, mfPortfolios, mfTransactions, stockHoldings,
    stockPortfolios, investmentAccounts, banks, goalList, assetAllocations, goalPortfolioMappings, stockTransactions, user, budget, plan, pool, checks }),
  [settings, members, insurancePolicies, liabilityList, otherInvList, mfHoldings, mfPortfolios, mfTransactions, stockHoldings, stockPortfolios,
    investmentAccounts, banks, goalList, assetAllocations, goalPortfolioMappings, stockTransactions, user, budget, plan, pool, checks])
}

