import { coversPerson } from '../../utils/insurance'
import { useMemo } from 'react'
import HomeView from './HomeView'
import useActionItems, { daysUntil } from '../../hooks/useActionItems'
import { useGoalsPlan } from '../../hooks/useGoalsPlan'
import { useNavigate } from 'react-router-dom'
import { useData } from '../../context/DataContext'
import { useIsPhone } from '../../components/native'
import PageLoading from '../../components/PageLoading'
import { useFamily } from '../../context/FamilyContext'
import { splitFundName } from '../../data/familyData'
import { buildFundsModel } from '../../utils/fundsDashboard'
import { openPortfolios, isClosedPortfolio } from '../../utils/mfClosed'
import { isBuyOpportunity, isStrongBuyOpportunity } from '../../utils/buyOpportunities'

// Infer asset category from fund name (client-side fallback)
function inferCategory(name) {
  if (!name) return 'Other'
  const n = name.toLowerCase()
  if (n.includes('gold') || n.includes('silver') || n.includes('commodity')) return 'Commodity'
  if (n.includes('liquid') || n.includes('money market') || n.includes('overnight')) return 'Liquid'
  if (n.includes('gilt') || n.includes('government securities') || n.includes('constant maturity')) return 'Gilt'
  if (n.includes('elss') || n.includes('tax saver')) return 'ELSS'
  if (n.includes('debt') || n.includes('bond') || n.includes('income fund') || n.includes('corporate bond') ||
      n.includes('banking & psu') || n.includes('short duration') || n.includes('medium duration') ||
      n.includes('long duration') || n.includes('short term') || n.includes('medium term') ||
      n.includes('floater') || n.includes('floating rate') || n.includes('credit') ||
      n.includes('accrual') || n.includes('savings fund') || n.includes('ultra short')) return 'Debt'
  if (n.includes('multi asset')) return 'Multi-Asset'
  if (n.includes('hybrid') || n.includes('balanced') || n.includes('dynamic asset') ||
      n.includes('arbitrage') || n.includes('retirement') ||
      n.includes('children') || n.includes('pension')) return 'Hybrid'
  if (n.includes('equity') || n.includes('flexi cap') || n.includes('large cap') || n.includes('mid cap') ||
      n.includes('small cap') || n.includes('multi cap') || n.includes('focused') || n.includes('contra') ||
      n.includes('value fund') || n.includes('thematic') || n.includes('sectoral') ||
      n.includes('consumption') || n.includes('infrastructure') || n.includes('pharma') ||
      n.includes('healthcare') || n.includes('technology') || n.includes('fmcg') ||
      n.includes('mnc') || n.includes('opportunities fund') || n.includes('midcap') ||
      n.includes('smallcap') || n.includes('largecap') || n.includes('large & mid')) return 'Equity'
  if (n.includes('index') || n.includes('etf') || n.includes('nifty') || n.includes('sensex')) return 'Index'
  if (n.includes('fund of fund') || n.includes('fof')) return 'Hybrid'
  if (n.includes('aggressive') || n.includes('conservative')) return 'Hybrid'
  return 'Other'
}

const ASSET_CLASS_HEX = { Equity: '#8b5cf6', Debt: '#60a5fa', Gold: '#fbbf24', Commodities: '#eab308', 'Real Estate': '#f97316', Hybrid: '#818cf8', Cash: '#94a3b8', Other: '#94a3b8' }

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

    // Asset class breakdown (Equity/Debt/Gold/Hybrid/etc.)
    const allocMap = {}
    if (assetAllocations) {
      for (const a of assetAllocations) {
        if (a.assetAllocation) allocMap[a.fundCode] = a.assetAllocation
      }
    }

    const assetClasses = { Equity: 0, Debt: 0, Gold: 0, Hybrid: 0, Commodities: 0, 'Real Estate': 0, Cash: 0, Other: 0 }

    activeMFHoldings.forEach((h) => {
      const detailed = allocMap[h.schemeCode || h.fundCode]
      if (detailed) {
        for (const [cls, pct] of Object.entries(detailed)) {
          if (cls in assetClasses) assetClasses[cls] += h.currentValue * (pct / 100)
          else assetClasses.Other += h.currentValue * (pct / 100)
        }
      } else {
        let cat = h.category
        if (!cat || cat === 'Other') cat = inferCategory(h.fundName)
        if (cat === 'Equity' || cat === 'ELSS' || cat === 'Index') assetClasses.Equity += h.currentValue
        else if (cat === 'Debt' || cat === 'Gilt') assetClasses.Debt += h.currentValue
        else if (cat === 'Liquid') assetClasses.Cash += h.currentValue
        else if (cat === 'Commodity') assetClasses.Commodities += h.currentValue
        else if (cat === 'Multi-Asset') {
          assetClasses.Equity += h.currentValue * 0.50
          assetClasses.Debt += h.currentValue * 0.30
          assetClasses.Commodities += h.currentValue * 0.20
        } else if (cat === 'Hybrid' || cat === 'FoF') {
          assetClasses.Equity += h.currentValue * 0.65
          assetClasses.Debt += h.currentValue * 0.35
        } else assetClasses.Other += h.currentValue
      }
    })
    assetClasses.Equity += stkCurrentValue
    activeOther.forEach((inv) => {
      const t = (inv.investmentType || '').toLowerCase()
      if (t.includes('gold') || t.includes('sgb') || t.includes('sovereign gold')) assetClasses.Gold += inv.currentValue
      else if (t.includes('silver') || t.includes('commodity')) assetClasses.Commodities += inv.currentValue
      else if (t.includes('fd') || t.includes('fixed') || t.includes('bond') || t.includes('ppf') || t.includes('epf') || t.includes('nps') || t.includes('rd') || t.includes('nsc') || t.includes('ssy')) assetClasses.Debt += inv.currentValue
      else if (t.includes('real estate') || t.includes('property')) assetClasses['Real Estate'] += inv.currentValue
      else if (inv.investmentCategory === 'Equity' || /equity|esop|rsu|shares/.test(t)) assetClasses.Equity += inv.currentValue
      else assetClasses.Other += inv.currentValue
    })

    const assetClassList = Object.entries(assetClasses)
      .filter(([, val]) => val > 0)
      .sort(([, a], [, b]) => b - a)
      .map(([cls, val]) => ({ name: cls, value: val, pct: totalAssets > 0 ? (val / totalAssets) * 100 : 0, fill: ASSET_CLASS_HEX[cls] || '#94a3b8' }))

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

  // Home: reminders due in the next 30 days, soonest first (overdue ones are in Action Items)
  const upcomingReminders = useMemo(() => {
    const now = new Date()
    return data.activeReminders
      .map((r) => ({ ...r, days: daysUntil(r.dueDate, now) }))
      .filter((r) => r.days >= 0 && r.days <= 30)
      .sort((a, b) => a.days - b.days)
      .slice(0, 5)
  }, [data.activeReminders])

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
