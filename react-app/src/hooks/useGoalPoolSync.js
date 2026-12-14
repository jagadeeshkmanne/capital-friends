import { useEffect, useMemo, useRef, useState } from 'react'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { linksChanged } from '../utils/goalPool'
import { withGoalExtras } from '../utils/goalExtras'
import { readSetAside, nextSetAside } from '../utils/goalSetAside'
import { computeGoalPool } from '../utils/goalsCompute'

export { readPoolChoice, computeGoalPool } from '../utils/goalsCompute'

export function useGoalPool() {
  const d = useData()
  const { goalList, mfPortfolios, mfHoldings, stockPortfolios, stockHoldings, otherInvList, assetAllocations, settings, members, investmentAccounts, goalPortfolioMappings: savedLinks } = d
  return useMemo(() => computeGoalPool(d), [goalList, mfPortfolios, mfHoldings, stockPortfolios, stockHoldings, otherInvList, assetAllocations, settings, members, investmentAccounts, savedLinks, d.mfTransactions, d.stockTransactions]) // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * Keeps the goal links in the sheet equal to the pool's share (so the buckets page, dashboard and the family
 * email report read the same numbers), and undoes the earlier "goal sets the portfolio targets" approach once:
 * any portfolio with saved original targets (column V) gets them back.
 * Runs on fresh server data only, once per change per session.
 */
export function useGoalPoolSync() {
  const { goalList, goalPortfolioMappings, mfHoldings, mfPortfolios, settings, settingsAt, updateGoalMappings, updateManyGoalMappings, updateSettings, restoreOriginalTargets, loading, isRefreshing, freshLoad } = useData()
  const { showToast } = useToast()
  const pool = useGoalPool()
  const busy = useRef(false)
  const [pass, setPass] = useState(0)

  const work = useMemo(() => {
    const failed = (freshLoad?.errors || []).map((e) => e.fn)
    if (loading || isRefreshing || !freshLoad?.at || !settingsAt || ['getAllGoals', 'getGoalPortfolioMappings', 'getAllMFHoldings', 'getAllPortfolios', 'getAllInvestments', 'getAllInvestmentsStrict_', 'getAllPortfoliosStrict_', 'getAllStockPortfolios', 'getAllStockPortfoliosStrict_', 'getAllStockHoldingsData'].some((f) => failed.includes(f))) return null
    if (!Array.isArray(goalList) || !Array.isArray(goalPortfolioMappings) || !Array.isArray(mfHoldings) || !settings) return null
    // (a failed read of other investments is reported by the server as getAllInvestmentsStrict_ — see above)
    const live = new Set(goalList.filter((g) => g.isActive !== false).map((g) => g.goalId))
    // closed goals let go of their money: any links they still have are cleared
    const closed = [...new Set(goalPortfolioMappings.filter((m) => !live.has(m.goalId) && Number(m.allocationPct) > 0).map((m) => m.goalId))]
    const current = goalPortfolioMappings.filter((m) => live.has(m.goalId))
    const restores = [...new Set(mfHoldings.filter((h) => h.originalTargetPct !== null && h.originalTargetPct !== undefined).map((h) => h.portfolioId))]
    // only goals whose own links changed are written
    const goals = [...live].filter((gid) => linksChanged(current.filter((m) => m.goalId === gid), pool.mappings.filter((m) => m.goalId === gid)))
    // goals whose date has come: set their money aside (exact units), drop the set-aside of closed goals
    const sa = nextSetAside({ current: readSetAside(settings), goals: withGoalExtras(goalList, settings), bySub: pool.bySub })
    return { restores, changed: goals.length > 0 || closed.length > 0, goals, closed, next: pool.mappings, setAside: sa.changed ? sa.next : null }
  }, [loading, isRefreshing, freshLoad, settingsAt, pass, goalList, goalPortfolioMappings, mfHoldings, settings, pool.mappings]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!work || (!work.changed && !work.restores.length && !work.setAside) || busy.current) return
    try { if (sessionStorage.getItem('cf-record') === '1') return } catch { /* ignore */ }
    const once = (key) => { try { if (sessionStorage.getItem(key)) return false; sessionStorage.setItem(key, '1') } catch { /* ignore */ } return true }
    busy.current = true
    let did = false        // something was written: look again once the data has it (never loop when nothing was)
    ;(async () => {
      // the earlier approach changed portfolio targets for goals: give people their own targets back
      for (const pid of work.restores) {
        if (typeof restoreOriginalTargets !== 'function' || !once(`cf-pool-restore:${pid}`)) continue
        try {
          did = true
          await restoreOriginalTargets(pid)
          const name = (mfPortfolios || []).find((p) => p.portfolioId === pid)?.portfolioName || 'a portfolio'
          showToast(`${name}: your own target allocation is back.`, 'success', 5000)
        } catch (e) { showToast(`Could not restore targets: ${e.message}`, 'error') }
      }
      if (work.changed && typeof updateGoalMappings === 'function') {
        const sig = work.next.map((m) => `${m.goalId}:${m.portfolioId}:${Math.round(m.allocationPct)}`).sort().join('|')
        if (once(`cf-pool-links:${sig}`)) {
          did = true
          try {
            // keep a copy of the old hand-made links once, so they can be brought back
            if (!settings?.GoalLinksBackup && typeof updateSettings === 'function') await updateSettings({ GoalLinksBackup: JSON.stringify(goalPortfolioMappings || []) })
            // shares that shrink are saved before shares that grow, so an investment is never linked over 100% midway
            const grow = (gid) => work.next.filter((m) => m.goalId === gid).reduce((t, m) => t + m.allocationPct, 0) - (goalPortfolioMappings || []).filter((m) => m.goalId === gid).reduce((t, m) => t + Number(m.allocationPct || 0), 0)
            const list = work.closed.map((gid) => [gid, []]).concat(work.goals.slice().sort((a, b) => grow(a) - grow(b))
              .map((gid) => [gid, work.next.filter((m) => m.goalId === gid).map(({ portfolioId, allocationPct, investmentType }) => ({ portfolioId, allocationPct, investmentType }))]))
            if (typeof updateManyGoalMappings === 'function') await updateManyGoalMappings(list)
            else for (const [gid, ms] of list) await updateGoalMappings(gid, ms)
          } catch (e) { showToast(`Could not save goal money: ${e.message}`, 'error') }
        }
      }
      if (work.setAside && typeof updateSettings === 'function' && once(`cf-setaside:${JSON.stringify(work.setAside).length}:${Object.keys(work.setAside).sort().join(',')}`)) {
        did = true
        try { await updateSettings({ GoalSetAside: JSON.stringify(work.setAside) }) } catch (e) { showToast(`Could not set the goal money aside: ${e.message}`, 'error') }
      }
      busy.current = false
      if (did) setPass((n) => n + 1)
    })()
  }, [work, goalPortfolioMappings, settings, updateGoalMappings, updateManyGoalMappings, updateSettings, restoreOriginalTargets, mfPortfolios, showToast])
}
