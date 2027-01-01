import { coversPerson } from '../../utils/insurance'
import { useMemo } from 'react'
import HomeView from './HomeView'
import useActionItems from '../../hooks/useActionItems'
import useReminders from '../../hooks/useReminders'
import { useGoalsPlan } from '../../hooks/useGoalsPlan'
import { useNavigate } from 'react-router-dom'
import { useData } from '../../context/DataContext'
import { useIsPhone } from '../../components/native'
import PageLoading from '../../components/PageLoading'
import { useFamily } from '../../context/FamilyContext'
import { splitFundName } from '../../data/familyData'
import { buildFundsModel } from '../../utils/fundsDashboard'
import { CLASS_COLOR, classesOf, splitsOf } from '../../utils/assetClasses'
import { openPortfolios, isClosedPortfolio } from '../../utils/mfClosed'
import { isBuyOpportunity, isStrongBuyOpportunity } from '../../utils/buyOpportunities'

const ALLOC_TYPE_COLORS = [
  '#f97316', '#8b5cf6', '#fbbf24', '#f59e0b', '#34d399', '#ec4899', '#60a5fa', '#3b82f6',
  '#06b6d4', '#10b981', '#ef4444', '#a855f7',
]

export default function Dashboard() {
  const navigate = useNavigate()
  const { selectedMember } = useFamily()
  const {
    mfPortfolios, mfHoldings, mfTransactions,
    stockPortfolios, stockHoldings,
    otherInvList, liabilityList, insurancePolicies, reminderList,
    assetAllocations, refreshData, isRefreshing
  } = useData()
  const phone = useIsPhone()

  // ── Filter helper ──
  const filterOwner = (items, ownerKey) =>
    selectedMember === 'all' ? items : items.filter((i) => i[ownerKey] === selectedMember)

  // ── Core data computation ──
  const data = useMemo(() => {
    // MF
    // closed portfolios (everything sold) are history: they stay on the Mutual Funds page, not in what is held today
    const activeMFPortfolios = filterOwner(openPortfolios((mfPortfolios || []).filter((p) => p.status === 'Active'), mfHoldings), 'ownerId')
    const mfPortfolioIds = new Set(activeMFPortfolios.map((p) => p.portfolioId))
    const activeMFHoldings = (mfHoldings || []).filter((h) => mfPortfolioIds.has(h.portfolioId) && h.units > 0)
    // Your money in (same as the Mutual Funds page): purchases and SIPs minus withdrawals, per portfolio
    const mfInvested = activeMFPortfolios.reduce((s, p) => s + (Number(p.totalInvestment) || 0), 0)
      || activeMFHoldings.reduce((s, h) => s + (Number(h.investment) > 1 ? Number(h.investment) : Number(h.currentValue)), 0)
    const mfCurrentValue = activeMFHoldings.reduce((s, h) => s + (Number(h.currentValue) || 0), 0)
    // + the profit booked in closed portfolios (everything sold), so the P&L matches the Mutual Funds page
    const mfClosedRealized = filterOwner((mfPortfolios || []).filter((p) => p.status === 'Active' && isClosedPortfolio(p, mfHoldings)), 'ownerId')
      .reduce((s, p) => s + (Number(p.realizedPL) || 0), 0)
    const mfPL = mfCurrentValue - mfInvested + mfClosedRealized

    // Stocks
    const activeStockPortfolios = filterOwner((stockPortfolios || []).filter((p) => p.status === 'Active'), 'ownerId')
    const stkPortfolioIds = new Set(activeStockPortfolios.map((p) => p.portfolioId))
    const activeStockHoldings = (stockHoldings || []).filter((h) => stkPortfolioIds.has(h.portfolioId))
    const stkInvested = activeStockHoldings.reduce((s, h) => s + (Number(h.totalInvestment) > 1 ? Number(h.totalInvestment) : Number(h.currentValue)), 0)
    const stkCurrentValue = activeStockHoldings.reduce((s, h) => s + (Number(h.currentValue) || 0), 0)
    const stkPL = stkCurrentValue - stkInvested

    // Other Investments
    const activeOther = filterOwner((otherInvList || []).filter((i) => i.status === 'Active'), 'familyMemberId')
    const otherInvested = activeOther.reduce((s, i) => s + (Number(i.investedAmount) > 1 ? Number(i.investedAmount) : Number(i.currentValue)), 0)
    const otherCurrentValue = activeOther.reduce((s, i) => s + (Number(i.currentValue) || 0), 0)
    const otherPL = otherCurrentValue - otherInvested
    const otherKinds = [...new Set(activeOther.map((i) => String(i.investmentType || '').trim()).filter(Boolean))]

    // Liabilities
    const activeLiabilities = filterOwner((liabilityList || []).filter((l) => l.status === 'Active'), 'familyMemberId')
    const totalLiabilities = activeLiabilities.reduce((s, l) => s + l.outstandingBalance, 0)
    const totalEMI = activeLiabilities.reduce((s, l) => s + l.emiAmount, 0)

    // Insurance
    const activeInsurance = (insurancePolicies || []).filter((p) => p.status === 'Active' && (selectedMember === 'all' || coversPerson(p, selectedMember)))

    // Reminders
    const activeReminders = filterOwner((reminderList || []).filter((r) => r.isActive !== false && r.status !== 'Completed'), 'familyMemberId')

    // Totals
    const totalAssets = mfCurrentValue + stkCurrentValue + otherCurrentValue
    const netWorth = totalAssets - totalLiabilities

    // Asset class breakdown (Equity/Debt/Gold/Hybrid/etc.): the same sums as the reports
    const assetClasses = classesOf({ funds: activeMFHoldings, stocks: stkCurrentValue, others: activeOther, splits: splitsOf(assetAllocations) })

    const assetClassList = Object.entries(assetClasses)
      .filter(([, val]) => val > 0)
      .sort(([, a], [, b]) => b - a)
      .map(([cls, val]) => ({ name: cls, value: val, pct: totalAssets > 0 ? (val / totalAssets) * 100 : 0, fill: CLASS_COLOR[cls] || '#94a3b8' }))

    // Asset allocation by investment TYPE (for donut chart)
    const typeMap = {}
    if (mfCurrentValue > 0) typeMap['Mutual Funds'] = (typeMap['Mutual Funds'] || 0) + mfCurrentValue
    if (stkCurrentValue > 0) typeMap['Stocks'] = (typeMap['Stocks'] || 0) + stkCurrentValue
    activeOther.forEach((inv) => {
      const t = inv.investmentType || 'Other'
      typeMap[t] = (typeMap[t] || 0) + inv.currentValue
    })
    const allocByType = Object.entries(typeMap)
      .filter(([, val]) => val > 0)
      .sort(([, a], [, b]) => b - a)
      .map(([name, value], idx) => ({ name, value, pct: totalAssets > 0 ? (value / totalAssets) * 100 : 0, fill: ALLOC_TYPE_COLORS[idx % ALLOC_TYPE_COLORS.length] }))

    // Buy opportunities (MF holdings 5%+ below ATH) — deduplicated by fund name
    const buyOppMap = {}
    activeMFPortfolios.forEach((p) => {
      const pHoldings = (mfHoldings || []).filter((h) => h.portfolioId === p.portfolioId && h.units > 0)
      pHoldings.forEach((h) => {
        if (isBuyOpportunity(h)) {
          const { main } = splitFundName(h.fundName)
          if (!buyOppMap[main] || h.belowATHPct > buyOppMap[main].belowATHPct) {
            buyOppMap[main] = { fundName: main, belowATHPct: h.belowATHPct, isStrongBuy: isStrongBuyOpportunity(h), held: buyOppMap[main]?.held || new Set() }
          }
          buyOppMap[main].held.add(p.portfolioId)
        }
      })
    })
    const buyOpportunities = Object.values(buyOppMap).map(({ held, ...f }) => ({ ...f, portfolios: held.size })).sort((a, b) => b.belowATHPct - a.belowATHPct)

    return {
      mfCurrentValue, mfInvested, mfPL,
      stkCurrentValue, stkInvested, stkPL,
      otherCurrentValue, otherInvested, otherPL, otherKinds,
      totalLiabilities, totalEMI,
      totalAssets, netWorth,
      assetClassList, allocByType,
      buyOpportunities,
      activeLiabilities, activeInsurance, activeReminders,
      activeMFPortfolios,
    }
  }, [selectedMember, mfPortfolios, mfHoldings, stockPortfolios, stockHoldings, otherInvList, liabilityList, insurancePolicies, reminderList, assetAllocations])


  // Home: the family's XIRR on mutual funds (the same number as the Mutual Funds page)
  const mfXirr = useMemo(() => {
    if (!data.activeMFPortfolios.length || !mfTransactions) return null
    try {
      return buildFundsModel({ portfolios: data.activeMFPortfolios, holdings: mfHoldings, transactions: mfTransactions, withBreakdown: false }).totals.xirr
    } catch {
      return null
    }
  }, [data.activeMFPortfolios, mfHoldings, mfTransactions])

  // Home: Action Items (the same list as the bell and the Action Items page)
  const actionList = useActionItems()

  // Home: goals, with the same plan and steps as the Goals page
  const { plan: goalsPlan, todo: goalsTodo } = useGoalsPlan()
  const goalCards = useMemo(() => (goalsPlan?.goals || []).filter((p) => selectedMember === 'all' || !p.goal.familyMemberId || p.goal.familyMemberId === selectedMember), [goalsPlan, selectedMember])

  // Home: dates in the next 30 days, soonest first (late ones are in Action Items); an EMI only in its last week
  const { items: dates } = useReminders()
  const upcomingReminders = useMemo(() => dates.filter((r) => r.days >= 0 && r.days <= (r.rolls ? 7 : 30)).map((r) => ({ reminderId: r.id, title: r.title, days: r.days, dueDate: r.date })), [dates])

  // Home: the date of the fund prices (the newest NAV date of a fund held)
  const pricesAsOf = useMemo(() => {
    const t = (mfHoldings || []).filter((h) => (Number(h.units) || 0) > 0 && h.navDate).map((h) => new Date(`${h.navDate}T00:00:00`).getTime()).filter(Number.isFinite)
    return t.length ? new Date(Math.max(...t)) : null
  }, [mfHoldings])

  if (mfPortfolios === null || mfHoldings === null) return <PageLoading title="Loading dashboard" cards={4} />

  return (
    <HomeView data={data} mfXirr={mfXirr} actions={actionList} goals={goalCards} todo={goalsTodo} reminders={upcomingReminders} navigate={navigate}
      asOf={pricesAsOf} onRefresh={!phone && refreshData ? () => refreshData(true) : null} refreshing={isRefreshing} />
  )
}
