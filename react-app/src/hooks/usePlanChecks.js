import { useMemo } from 'react'
import { useData } from '../context/DataContext'
import { useAuth } from '../context/AuthContext'
import { useBudget } from './useBudget'
import { readSafety } from '../utils/safetyPlan'
import { planCheck, areaCounts } from '../utils/planChecks'

/** "Finish your family's plan" (utils/planChecks.js): the open items, what is already in, and how many items each area has; empty while loading */
export function usePlanChecks() {
  const { settings, liabilityList, insurancePolicies, otherInvList, members, goalList } = useData()
  const { user, isOwner } = useAuth() || {}
  // what the family spends (the emergency fund and retirement goals are checked against it), and the lines to check
  const { b, t, need, check, retireYear, auto } = useBudget()
  return useMemo(() => {
    if (!settings || !members) return { items: [], done: [], counts: {}, ready: false }
    const { items, done } = planCheck({ budget: b, check, retireYear, totals: t, need, auto, goals: goalList, loans: liabilityList, policies: insurancePolicies,
      otherInvList, members, safety: readSafety(settings), me: user?.email || '', isOwner: isOwner !== false })
    return { items, done, counts: areaCounts(items), ready: true }
  }, [settings, liabilityList, insurancePolicies, otherInvList, members, goalList, b, t, need, auto, check, retireYear, user, isOwner])
}
