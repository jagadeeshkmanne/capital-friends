import { useMemo, useState } from 'react'
import MFBuyOpportunities from '../../components/forms/MFBuyOpportunities'
import HomeView from './HomeView'
import useActionItems, { daysUntil } from '../../hooks/useActionItems'
import { useGoalsPlan } from '../../hooks/useGoalsPlan'
import { useNavigate } from 'react-router-dom'
import { useData } from '../../context/DataContext'
import { useIsPhone } from '../../components/native'
import PageLoading from '../../components/PageLoading'
import Modal from '../../components/Modal'
import MFRebalanceDialog from '../../components/forms/MFRebalanceDialog'
import { useFamily } from '../../context/FamilyContext'
import { splitFundName } from '../../data/familyData'
import { getGoalAllocation, followsBucketPlan } from '../../data/glidePath'
import { attributeFamilyGoals } from '../../utils/goalAttribution'
import { withGoalExtras } from '../../utils/goalExtras'
import { buildFundsModel } from '../../utils/fundsDashboard'
import { openPortfolios, isClosedPortfolio } from '../../utils/mfClosed'
import { isBuyOpportunity, isStrongBuyOpportunity } from '../../utils/buyOpportunities'

const STEADY_CATS = new Set(['Debt', 'Liquid', 'Gilt', 'Cash', 'Money Market', 'Overnight', 'Arbitrage'])
const isSteadyFund = (h) => {
  const n = h.fundName || ''
  if (/equity/i.test(n)) return false // equity & debt (aggressive hybrid) still moves with the market
  return STEADY_CATS.has(h.category) || STEADY_CATS.has(inferCategory(n)) || /arbitrage|overnight|money market|liquid|duration|debt|bond|gilt/i.test(n)
}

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
    otherInvList, liabilityList,
    banks, investmentAccounts, insurancePolicies,
    reminderList, goalList: rawGoalList, goalPortfolioMappings, settings,
    assetAllocations,
    activeMembers, refreshData, isRefreshing
  } = useData()
  const phone = useIsPhone()
  // goals with their paid-over-years / repeat settings (the glide path of a goal paid over years follows each year's part)
  const goalList = useMemo(() => withGoalExtras(rawGoalList, settings), [rawGoalList, settings])

  const [showRebalanceDialog, setShowRebalanceDialog] = useState(false)
  const [showBuyOpp, setShowBuyOpp] = useState(false)

  // ── Filter helper ──
  const filterOwner = (items, ownerKey) =>
    selectedMember === 'all' ? items : items.filter((i) => i[ownerKey] === selectedMember)

  // Which part of each shared investment belongs to which goal (whole family: links cross members).
  // Near goals get the debt first, so a shared portfolio never gets a false "de-risk" alert.
  const goalAttribution = useMemo(() => {
    const allocMap = {}
    for (const a of (assetAllocations || [])) if (a.assetAllocation) allocMap[a.fundCode] = a.assetAllocation
    return attributeFamilyGoals({ goals: (goalList || []).filter(g => g.isActive !== false), mappings: goalPortfolioMappings,
      mfHoldings, stockHoldings, otherInvList, allocMap })
  }, [goalList, goalPortfolioMappings, mfHoldings, stockHoldings, otherInvList, assetAllocations])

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

    // Liabilities
    const activeLiabilities = filterOwner((liabilityList || []).filter((l) => l.status === 'Active'), 'familyMemberId')
    const totalLiabilities = activeLiabilities.reduce((s, l) => s + l.outstandingBalance, 0)
    const totalEMI = activeLiabilities.reduce((s, l) => s + l.emiAmount, 0)

    // Insurance
    const activeInsurance = filterOwner((insurancePolicies || []).filter((p) => p.status === 'Active'), 'memberId')
    const lifeCover = activeInsurance.filter((p) => p.policyType === 'Term Life').reduce((s, p) => s + p.sumAssured, 0)
    const healthCover = activeInsurance.filter((p) => p.policyType === 'Health').reduce((s, p) => s + p.sumAssured, 0)
    const totalPremium = activeInsurance.reduce((s, p) => s + (p.premium || 0), 0)

    // Bank accounts
    const filteredBanks = filterOwner((banks || []).filter((b) => b.status === 'Active'), 'memberId')

    // Investment accounts
    const filteredInvAccounts = filterOwner((investmentAccounts || []).filter((a) => a.status === 'Active'), 'memberId')

    // Goals
    const activeGoals = filterOwner((goalList || []).filter((g) => g.isActive !== false), 'familyMemberId')

    // Reminders
    const activeReminders = filterOwner((reminderList || []).filter((r) => r.isActive !== false && r.status !== 'Completed'), 'familyMemberId')

    // Members
    const filteredMembers = selectedMember === 'all'
      ? (activeMembers || [])
      : (activeMembers || []).filter((m) => m.memberId === selectedMember)

    // Totals
    const totalAssets = mfCurrentValue + stkCurrentValue + otherCurrentValue
    const netWorth = totalAssets - totalLiabilities
    const totalInvested = mfInvested + stkInvested + otherInvested
    const totalPL = totalAssets - totalInvested
    const plPct = totalInvested > 0 ? (totalPL / totalInvested) * 100 : 0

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

    // Rebalance needed (MF holdings with allocation drift beyond threshold)
    // Skip portfolios where user has opted out of rebalance alerts
    const rebalanceItems = []
    activeMFPortfolios.filter(p => !p.skipRebalance).forEach((p) => {
      const pHoldings = (mfHoldings || []).filter((h) => h.portfolioId === p.portfolioId && h.units > 0)
      const pValue = pHoldings.reduce((s, h) => s + h.currentValue, 0)
      const threshold = (p.rebalanceThreshold || 0.05) * 100
      pHoldings.forEach((h) => {
        if (h.targetAllocationPct > 0 && pValue > 0) {
          const currentPct = (h.currentValue / pValue) * 100
          const drift = currentPct - h.targetAllocationPct
          if (Math.abs(drift) > threshold) {
            const { main } = splitFundName(h.fundName)
            rebalanceItems.push({
              fundName: main,
              portfolioName: p.portfolioName,
              ownerName: p.ownerName,
              currentPct: Math.round(currentPct),
              targetPct: Math.round(h.targetAllocationPct),
              drift: Math.round(drift),
            })
          }
        }
      })
    })
    rebalanceItems.sort((a, b) => Math.abs(b.drift) - Math.abs(a.drift))

    // Group rebalance items by portfolio for tabbed display
    const rebalanceByPortfolio = {}
    rebalanceItems.forEach(item => {
      const key = `${item.ownerName}'s ${item.portfolioName}`
      if (!rebalanceByPortfolio[key]) rebalanceByPortfolio[key] = { label: key, ownerName: item.ownerName, portfolioName: item.portfolioName, items: [] }
      rebalanceByPortfolio[key].items.push(item)
    })
    const rebalancePortfolios = Object.values(rebalanceByPortfolio)

    // Investments table rows (grouped by type)
    const investmentRows = []

    // MF row
    if (mfCurrentValue > 0) {
      const mfOwners = [...new Set(activeMFPortfolios.map((p) => p.ownerName))].join(', ')
      const mfPlatforms = [...new Set(activeMFPortfolios.map((p) => {
        const ia = (investmentAccounts || []).find((a) => a.accountId === p.investmentAccountId)
        return ia ? ia.platformBroker : p.investmentAccountName || ''
      }).filter(Boolean))].join(', ')
      investmentRows.push({ type: 'Mutual Funds', platform: mfPlatforms, owner: mfOwners, invested: mfInvested, current: mfCurrentValue, pl: mfPL })
    }

    // Stocks row
    if (stkCurrentValue > 0) {
      const stkOwners = [...new Set(activeStockPortfolios.map((p) => p.ownerName))].join(', ')
      const stkPlatforms = [...new Set(activeStockPortfolios.map((p) => {
        const ia = (investmentAccounts || []).find((a) => a.accountId === p.investmentAccountId)
        return ia ? ia.platformBroker : p.investmentAccountName || ''
      }).filter(Boolean))].join(', ')
      investmentRows.push({ type: 'Stocks', platform: stkPlatforms, owner: stkOwners, invested: stkInvested, current: stkCurrentValue, pl: stkPL })
    }

    // Other investments (grouped by type)
    const otherByType = {}
    activeOther.forEach((inv) => {
      const t = inv.investmentType || 'Other'
      if (!otherByType[t]) otherByType[t] = { invested: 0, current: 0, owners: new Set(), platforms: new Set() }
      otherByType[t].invested += inv.investedAmount
      otherByType[t].current += inv.currentValue
      otherByType[t].owners.add(inv.familyMemberName)
      // Use investment name as platform placeholder for other investments
      if (inv.investmentName) otherByType[t].platforms.add(inv.investmentName)
    })
    Object.entries(otherByType).forEach(([type, d]) => {
      const pl = d.current - d.invested
      investmentRows.push({
        type,
        platform: d.platforms.size <= 2 ? [...d.platforms].join(', ') : `${d.platforms.size} investments`,
        owner: [...d.owners].join(', '),
        invested: d.invested,
        current: d.current,
        pl: d.invested > 0 ? pl : null,
      })
    })

    // Per-member net worth computation
    const memberNetWorth = {}
    // MF by owner
    activeMFPortfolios.forEach((p) => {
      const ph = activeMFHoldings.filter((h) => h.portfolioId === p.portfolioId)
      const val = ph.reduce((s, h) => s + h.currentValue, 0)
      memberNetWorth[p.ownerId] = (memberNetWorth[p.ownerId] || 0) + val
    })
    // Stocks by owner
    activeStockPortfolios.forEach((p) => {
      const ph = activeStockHoldings.filter((h) => h.portfolioId === p.portfolioId)
      const val = ph.reduce((s, h) => s + h.currentValue, 0)
      memberNetWorth[p.ownerId] = (memberNetWorth[p.ownerId] || 0) + val
    })
    // Other investments by member
    activeOther.forEach((inv) => {
      memberNetWorth[inv.familyMemberId] = (memberNetWorth[inv.familyMemberId] || 0) + inv.currentValue
    })
    // Subtract liabilities
    activeLiabilities.forEach((l) => {
      memberNetWorth[l.familyMemberId] = (memberNetWorth[l.familyMemberId] || 0) - l.outstandingBalance
    })

    // ── Top Performing Funds (Gainers & Losers) — deduplicated by schemeCode ──
    const fundMap = {}
    activeMFHoldings.filter(h => h.investment > 0).forEach(h => {
      const key = h.schemeCode || splitFundName(h.fundName).main
      const pName = (activeMFPortfolios.find(p => p.portfolioId === h.portfolioId)?.portfolioName || '').replace(/^PFL-/, '')
      if (!fundMap[key]) fundMap[key] = { fundName: splitFundName(h.fundName).main, investment: 0, currentValue: 0, portfolios: [] }
      fundMap[key].investment += h.investment
      fundMap[key].currentValue += h.currentValue
      if (pName && !fundMap[key].portfolios.includes(pName)) fundMap[key].portfolios.push(pName)
    })
    const fundPerformance = Object.values(fundMap)
      .map(f => ({ ...f, pl: f.currentValue - f.investment, plPct: ((f.currentValue - f.investment) / f.investment) * 100 }))
      .sort((a, b) => b.plPct - a.plPct)
    const topGainers = fundPerformance.filter(f => f.plPct >= 5).slice(0, 3)
    const topLosers = fundPerformance.filter(f => f.plPct <= -5).sort((a, b) => a.plPct - b.plPct).slice(0, 3)

    // ── Portfolio Leaderboard ──
    const memberAt = Object.fromEntries((activeMembers || []).map((m, i) => [m.memberId, i]))
    const portfolioLeaderboard = activeMFPortfolios
      .map(p => {
        const invested = p.totalInvestment || p.invested || 0
        const current = p.currentValue || p.current || 0
        const pl = p.totalPL || p.pl || (current - invested)
        const plPct = p.totalPLPct || p.plPct || (invested > 0 ? (pl / invested) * 100 : 0)
        const ia = (investmentAccounts || []).find((a) => a.accountId === p.investmentAccountId)
        return { portfolioId: p.portfolioId, portfolioName: p.portfolioName?.replace(/^PFL-/, '') || p.portfolioName,
          ownerName: p.ownerName, ownerAt: memberAt[p.ownerId], platform: ia ? ia.platformBroker : p.investmentAccountName || '', invested, current,
          pl, plPct }
      })
      .filter(p => p.invested > 0)
      .sort((a, b) => b.plPct - a.plPct)

    // ── SIP Tracker ──
    const totalMonthlySIP = activeMFHoldings.reduce((s, h) => s + (h.ongoingSIP || 0), 0)
    const activeSIPCount = activeMFHoldings.filter(h => h.ongoingSIP > 0).length

    const nearATHMap = {}
    activeMFPortfolios.forEach(p => {
      activeMFHoldings.filter(h => h.portfolioId === p.portfolioId).forEach(h => {
        // debt / liquid funds sit at their high almost every day, so "near high" says nothing useful for them
        if (isSteadyFund(h)) return
        if (h.athNav > 0 && h.belowATHPct >= 0 && h.belowATHPct < 1.5) {
          const name = splitFundName(h.fundName).main
          if (!nearATHMap[name] || h.belowATHPct < nearATHMap[name].belowATHPct) {
            const roundedPct = Math.round(h.belowATHPct * 10) / 10
            nearATHMap[name] = { fundName: name, belowATHPct: roundedPct, isAtATH: roundedPct === 0, held: nearATHMap[name]?.held || new Set() }
          }
          nearATHMap[name].held.add(p.portfolioId)
        }
      })
    })
    const nearATHFunds = Object.values(nearATHMap)
      .map(({ held, ...f }) => ({ ...f, portfolios: held.size }))
      .sort((a, b) => a.belowATHPct - b.belowATHPct)   // Home shows the first three

    // ── Goal Allocation Health (for dashboard goals section) ──
    const nowGH = new Date()
    const dashGoalHealth = {}
    activeGoals.forEach(g => {
      if (g.status === 'Achieved') return
      const yearsLeft = (new Date(g.targetDate) - nowGH) / (365.25 * 24 * 60 * 60 * 1000)
      if (yearsLeft <= 0) return
      const rec = g.goalType === 'Emergency Fund'
        ? { equity: 0, debt: 100, label: 'Safety' }
        : getGoalAllocation(g, yearsLeft)
      const maps = (goalPortfolioMappings || []).filter(m => m.goalId === g.goalId)
      const att = goalAttribution[g.goalId] || { total: 0, equity: 0 }
      const totalVal = att.total, eqVal = att.equity
      const actualEq = totalVal > 0 ? Math.round((eqVal / totalVal) * 100) : null
      const mismatch = maps.length > 0 && actualEq !== null ? Math.round(actualEq - rec.equity) : null
      // Live SIP/lumpsum
      const cagr = g.expectedCAGR || 0.12, mr = Math.pow(1 + cagr, 1 / 12) - 1
      const months = Math.max(0, Math.round(yearsLeft * 12))
      const fvCur = (g.currentValue || 0) * (months > 0 ? Math.pow(1 + mr, months) : 1)
      const gap = Math.max(0, (g.targetAmount || 0) - fvCur)
      const liveSIP = gap > 0 && months > 0 ? (mr > 0 ? Math.ceil(gap / ((Math.pow(1 + mr, months) - 1) / mr)) : Math.ceil(gap / months)) : 0
      const liveLS = gap > 0 && months > 0 ? Math.round(gap / Math.pow(1 + mr, months)) : 0
      dashGoalHealth[g.goalId] = {
        yearsLeft, label: rec.label, recommendedEquity: rec.equity, recommendedDebt: rec.debt,
        actualEquity: actualEq, isMapped: maps.length > 0,
        mismatch, needsAttention: mismatch !== null && Math.abs(mismatch) > 15 && !followsBucketPlan(g.goalType, yearsLeft),
        liveSIP, liveLumpsum: liveLS,
      }
    })

    return {
      mfCurrentValue, mfInvested, mfPL,
      stkCurrentValue, stkInvested, stkPL,
      otherCurrentValue, otherInvested, otherPL,
      totalLiabilities, totalEMI,
      lifeCover, healthCover, totalPremium,
      totalAssets, totalInvested, totalPL, plPct, netWorth,
      assetClassList, allocByType,
      buyOpportunities, rebalanceItems, rebalancePortfolios,
      investmentRows,
      activeLiabilities, activeInsurance, activeGoals, activeReminders,
      filteredBanks, filteredInvAccounts, filteredMembers,
      memberNetWorth,
      activeMFPortfolios, activeStockPortfolios,
      topGainers, topLosers, portfolioLeaderboard,
      totalMonthlySIP, activeSIPCount,
      nearATHFunds, dashGoalHealth,
    }
  }, [selectedMember, mfPortfolios, mfHoldings, stockPortfolios, stockHoldings, otherInvList, liabilityList, banks, investmentAccounts, insurancePolicies, goalList, goalPortfolioMappings, reminderList, assetAllocations, activeMembers, goalAttribution])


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
    <>
      <HomeView data={data} mfXirr={mfXirr} actions={actionList} goals={goalCards} steps={goalsTodo?.steps} reminders={upcomingReminders} navigate={navigate}
        onDialog={(d) => { if (d === 'rebalance') setShowRebalanceDialog(true); else if (d === 'below') setShowBuyOpp(true) }}
        asOf={pricesAsOf} onRefresh={!phone && refreshData ? () => refreshData(true) : null} refreshing={isRefreshing} />
      <Modal open={showRebalanceDialog} onClose={() => setShowRebalanceDialog(false)} title="Target split" wide>{showRebalanceDialog && <MFRebalanceDialog />}</Modal>
      <Modal open={showBuyOpp} onClose={() => setShowBuyOpp(false)} title="Funds below their high" wide>{showBuyOpp && <MFBuyOpportunities />}</Modal>
    </>
  )
}
