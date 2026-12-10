import { BUCKET_BUILD_YEARS, getRecommendedAllocation } from '../data/glidePath.js'

// The Income bucket holds 2 years of spending and the Stability bucket 5 years: together the safe part of retirement.
export const BUCKET_SAFE_MONTHS = 24 + 60

/**
 * Retirement in its last 5 years and after: the safe part is the Income and Stability buckets in rupees (spending at
 * retirement, grown by inflation), not a fixed %. Over the 5 build years it moves from the glide path's safe part
 * (25% at 5 years left) to the full buckets at retirement; after retiring it follows today's spending.
 * EPF / PPF / NPS count inside Stability (they are safe and are never sold).
 * @param amount  the money the goal holds (or should hold) today
 * @returns the safe share 0..1, or null when the glide path decides (more than 5 years left, or no monthly spending entered)
 */
export function retirementSafeShare(goal, yearsLeft, amount, planDate = new Date()) {
  const y = Number(yearsLeft)
  if (!(y <= BUCKET_BUILD_YEARS) || !(amount > 0)) return null
  const monthly = getRetirementExpenseBasis(goal, planDate).monthlyExpense
  if (!(monthly > 0)) return null
  const buckets = monthly * BUCKET_SAFE_MONTHS
  if (y <= 0) return Math.min(1, buckets / amount)                       // retired: 7 years of today's spending
  const target = Number(goal?.targetAmount) || 0
  const atRetirement = Math.min(1, buckets / (target > 0 ? target : amount))
  const glide = getRecommendedAllocation('Retirement', BUCKET_BUILD_YEARS).debt / 100
  const f = (BUCKET_BUILD_YEARS - y) / BUCKET_BUILD_YEARS                   // 0 at 5 years left, 1 at retirement
  return (1 - f) * glide + f * atRetirement
}

const EQUITY_CATEGORY_WORDS = [
  'equity', 'elss', 'index', 'large cap', 'mid cap', 'small cap', 'flexi cap',
  'multi cap', 'focused', 'value', 'contra', 'dividend yield', 'sectoral',
  'thematic', 'international',
  // Name-only signals (the app's category is often just "Other" for these).
  'flexicap', 'multicap', 'midcap', 'smallcap', 'largecap', 'large & mid',
  'factor', 'momentum', 'quality', 'low volatility', 'alpha', 'nasdaq', 's&p',
  'nifty', 'sensex', 'etf', 'global', 'us equity', 'tax saver',
]

const B1_CATEGORY_WORDS = [
  'liquid', 'overnight', 'money market', 'ultra short', 'ultra-short',
  'low duration', 'short duration', 'cash',
]

const B2_CATEGORY_WORDS = [
  'hybrid', 'multi-asset', 'multi asset', 'balanced advantage',
  'dynamic asset allocation', 'equity savings', 'arbitrage', 'debt', 'gilt',
  'medium duration', 'long duration',
  'corporate bond', 'banking & psu', 'credit risk', 'floater',
  // Name-only signals
  'bond', 'g-sec', 'gsec', 'government securities', 'sdl', 'asset allocation',
  'conservative', 'income fund', 'accrual', 'dynamic bond',
]

// Hybrid funds that are mostly equity (65-80%) belong with growth.
const GROWTH_HYBRID_WORDS = ['aggressive hybrid', 'equity hybrid', 'equity & debt', 'equity and debt', 'aggressive']

const COMMODITY_WORDS = ['gold', 'silver', 'commodit', 'precious metal']

function includesAny(value, words) {
  const normalized = String(value || '').trim().toLowerCase()
  return words.some(word => normalized.includes(word))
}

function validDate(value, fallback) {
  const date = value ? new Date(value) : null
  return date && !Number.isNaN(date.getTime()) ? date : fallback
}

export function yearsBetween(from, to) {
  return Math.max(0, (to.getTime() - from.getTime()) / (365.25 * 24 * 60 * 60 * 1000))
}

export function getRetirementExpenseBasis(goal, planDate = new Date()) {
  const todayExpense = Number(goal?.monthlyExpenses) || 0
  const inflation = Math.max(0, Number(goal?.expectedInflation) || 0)
  const createdDate = validDate(goal?.createdDate, planDate)
  const targetDate = validDate(goal?.targetDate, planDate)
  const expenseDate = targetDate > planDate ? targetDate : planDate
  const inflationYears = yearsBetween(createdDate, expenseDate)

  return {
    todayExpense,
    monthlyExpense: todayExpense * Math.pow(1 + inflation, inflationYears),
    inflation,
    inflationYears,
    expenseDate,
  }
}

// Which bucket a fund belongs to. Works without any manual input: the app's
// automatic category (from the scheme name) and the fund name are enough. A
// fund's asset breakdown, if the user entered one, refines the answer.
export function classifyRetirementHolding(holding, assetAllocation) {
  const category = holding?.category || ''
  const name = holding?.fundName || ''
  const text = `${category} ${name}`
  // B1 is intentionally limited to cash-like and short-duration funds.
  // A generic debt label is not enough because duration and credit risk matter.
  if (includesAny(text, B1_CATEGORY_WORDS)) {
    return { bucket: 'b1', reason: category && category !== 'Other' ? category : 'Liquid/short debt', equity: 0, confidence: 'category' }
  }

  const allocation = assetAllocation || null
  if (allocation) {
    const equity = Number(allocation.Equity) || 0
    const debt = Number(allocation.Debt) || 0
    const cash = Number(allocation.Cash) || 0
    const knownTotal = Object.values(allocation).reduce((sum, value) => sum + (Number(value) || 0), 0)

    if (equity >= 70) return { bucket: 'b3', reason: `${equity.toFixed(0)}% equity`, equity, confidence: 'allocation' }
    if (equity >= 30) return { bucket: 'b2', reason: `${equity.toFixed(0)}% equity`, equity, confidence: 'allocation' }
    if (debt + cash >= 70 && includesAny(text, B2_CATEGORY_WORDS)) {
      return { bucket: 'b2', reason: `${(debt + cash).toFixed(0)}% debt/cash`, equity, confidence: 'allocation' }
    }
    if (knownTotal >= 70) return { bucket: null, reason: 'Asset mix needs review', equity, confidence: 'review' }
  }

  const cat = category.trim().toLowerCase()
  // The app's own categories first (set automatically from the scheme name).
  if (cat === 'equity' || cat === 'elss' || cat === 'index') return { bucket: 'b3', reason: category, equity: 100, confidence: 'category' }
  if (cat === 'debt' || cat === 'gilt' || cat === 'multi-asset') return { bucket: 'b2', reason: category, equity: cat === 'multi-asset' ? 50 : 0, confidence: 'category' }
  if (cat === 'hybrid') {
    return includesAny(name, GROWTH_HYBRID_WORDS)
      ? { bucket: 'b3', reason: 'Aggressive hybrid', equity: 75, confidence: 'category' }
      : { bucket: 'b2', reason: category, equity: 40, confidence: 'category' }
  }
  if (cat === 'commodity' || includesAny(text, COMMODITY_WORDS)) {
    // Gold and silver swing a lot, so they are not used for near-term income.
    return { bucket: 'b3', reason: 'Gold/silver', equity: 0, confidence: 'category' }
  }

  // Otherwise read the category label and fund name. Hybrid/debt words are
  // checked before equity words (e.g. "Bharat Bond ETF" is debt, not equity).
  if (includesAny(text, GROWTH_HYBRID_WORDS)) return { bucket: 'b3', reason: 'Aggressive hybrid', equity: 75, confidence: 'name' }
  if (includesAny(text, B2_CATEGORY_WORDS)) return { bucket: 'b2', reason: category && category !== 'Other' ? category : 'Hybrid/debt (from name)', equity: 40, confidence: 'name' }
  if (includesAny(text, EQUITY_CATEGORY_WORDS)) return { bucket: 'b3', reason: category && category !== 'Other' ? category : 'Equity (from name)', equity: 100, confidence: 'name' }
  return { bucket: null, reason: category || 'Category unavailable', equity: null, confidence: 'review' }
}

// Other investments linked to a retirement goal (EPF, PPF, FD, gold, ...). They count in the
// buckets but are never sold or bought by the refill plan (the app can't switch them).
export function classifyOtherInvestment(investment) {
  const type = String(investment?.investmentType || '').trim()
  const category = String(investment?.investmentCategory || '').trim().toLowerCase()
  const t = type.toLowerCase()
  // EPF / PPF / NPS-like money is never Income, whatever category it was saved with: it stays invested
  // (EPF can keep earning interest after retirement) until you withdraw it by its own rules.
  if (/\b(epf|ppf|nps|vpf)\b|provident|pension|superannuation/i.test(`${type} ${investment?.investmentName || ''}`)) return { bucket: 'b2', reason: type || 'Locked (EPF / PPF / NPS)', equity: 0, confidence: 'type' }
  // A sweep-in FD is linked to savings and the bank breaks it as needed: it can pay monthly income.
  if (/sweep/.test(t)) return { bucket: 'b1', reason: 'Sweep-in FD', equity: 0, confidence: 'type' }
  // A regular FD can't pay a monthly amount: it is safe money for Stability and refills Income when it matures.
  if (t === 'fixed deposit' || t === 'fd') return { bucket: 'b2', reason: 'Fixed deposit (refills Income when it matures)', equity: 0, confidence: 'type' }
  if (t === 'cash / savings' || category === 'cash') return { bucket: 'b1', reason: 'Cash / savings', equity: 0, confidence: 'type' }
  if (['epf', 'ppf', 'bonds', 'nps'].includes(t)) return { bucket: 'b2', reason: type, equity: 0, confidence: 'type' }
  if (category === 'gold' || category === 'silver' || includesAny(t, COMMODITY_WORDS)) return { bucket: 'b3', reason: 'Gold/silver', equity: 0, confidence: 'type' }
  if (category === 'equity') return { bucket: 'b3', reason: type || 'Equity', equity: 100, confidence: 'type' }
  if (category === 'debt') return { bucket: 'b2', reason: type || 'Debt', equity: 0, confidence: 'type' }
  if (category === 'property') return { bucket: null, reason: 'Property (not used for income)', equity: 0, confidence: 'review' }
  return { bucket: null, reason: type || 'Other', equity: null, confidence: 'review' }
}

export function buildGoalAdjustedTargets(funds, targetEquityPct) {
  const targetEquity = Math.max(0, Math.min(100, Number(targetEquityPct)))
  if (!Number.isFinite(targetEquity)) return funds || []

  const byPortfolio = (funds || []).reduce((groups, fund) => {
    if (!groups[fund.portfolioId]) groups[fund.portfolioId] = []
    groups[fund.portfolioId].push(fund)
    return groups
  }, {})

  const adjusted = new Map()
  for (const portfolioFunds of Object.values(byPortfolio)) {
    const savedTargetTotal = portfolioFunds.reduce((sum, fund) => sum + (Number(fund.targetAllocationPct) || 0), 0)
    const currentTotal = portfolioFunds.reduce((sum, fund) => sum + (Number(fund.goalValue) || 0), 0)
    const withBaseline = portfolioFunds.map(fund => ({
      fund,
      baseline: savedTargetTotal > 0
        ? (Number(fund.targetAllocationPct) || 0) / savedTargetTotal
        : currentTotal > 0 ? (Number(fund.goalValue) || 0) / currentTotal : 0,
      equity: Math.max(0, Math.min(1, (Number(fund.equityPercent) || 0) / 100)),
    }))
    const growth = withBaseline.filter(item => item.fund.bucket === 'b3')
    const defensive = withBaseline.filter(item => item.fund.bucket !== 'b3')
    const growthWeight = growth.reduce((sum, item) => sum + item.baseline, 0)
    const defensiveWeight = defensive.reduce((sum, item) => sum + item.baseline, 0)
    const growthEquity = growthWeight > 0
      ? growth.reduce((sum, item) => sum + item.baseline * item.equity, 0) / growthWeight
      : 1
    const defensiveEquity = defensiveWeight > 0
      ? defensive.reduce((sum, item) => sum + item.baseline * item.equity, 0) / defensiveWeight
      : 0

    let adjustedGrowthWeight = growthWeight
    if (growth.length && defensive.length && growthEquity > defensiveEquity) {
      adjustedGrowthWeight = Math.max(0, Math.min(1,
        (targetEquity / 100 - defensiveEquity) / (growthEquity - defensiveEquity),
      ))
    }
    const adjustedDefensiveWeight = 1 - adjustedGrowthWeight

    for (const item of growth) {
      const withinGroup = growthWeight > 0 ? item.baseline / growthWeight : 1 / growth.length
      adjusted.set(item.fund.key, adjustedGrowthWeight * withinGroup * 100)
    }
    for (const item of defensive) {
      const withinGroup = defensiveWeight > 0 ? item.baseline / defensiveWeight : 1 / defensive.length
      adjusted.set(item.fund.key, adjustedDefensiveWeight * withinGroup * 100)
    }
  }

  return (funds || []).map(fund => ({
    ...fund,
    effectiveTargetAllocationPct: adjusted.has(fund.key)
      ? adjusted.get(fund.key)
      : (Number(fund.targetAllocationPct) || 0),
  }))
}

function allocateFromFunds(funds, requestedAmount, committedUnits = {}) {
  let remaining = Math.max(0, requestedAmount)
  const allocations = []

  for (const fund of funds) {
    if (remaining <= 0.01) break
    const alreadyCommitted = committedUnits[fund.key] || 0
    const availableUnits = Math.max(0, fund.goalUnits - alreadyCommitted)
    const availableValue = availableUnits * fund.currentNav
    const amount = Math.min(remaining, availableValue)
    const units = fund.currentNav > 0 ? amount / fund.currentNav : 0
    if (units <= 0) continue

    allocations.push({ ...fund, amount, units })
    committedUnits[fund.key] = alreadyCommitted + units
    remaining -= amount
  }

  return {
    allocations,
    fundedAmount: Math.max(0, requestedAmount - remaining),
    shortfall: Math.max(0, remaining),
  }
}

function availableFundValue(fund, committedUnits) {
  const alreadyCommitted = committedUnits[fund.key] || 0
  const availableUnits = Math.max(0, fund.goalUnits - alreadyCommitted)
  return {
    availableUnits,
    availableValue: availableUnits * fund.currentNav,
  }
}

// Use the saved fund targets as the baseline for source selection. Existing
// overweights are reduced first; any remaining sale is spread across the
// source bucket in the same relative target mix instead of draining the
// largest fund first.
export function allocateFromFundsByTarget(funds, requestedAmount, committedUnits = {}) {
  const requested = Math.max(0, Number(requestedAmount) || 0)
  if (requested <= 0) return { allocations: [], fundedAmount: 0, shortfall: 0 }

  const portfolioTotals = {}
  for (const fund of funds || []) {
    const knownPortfolioTotal = Number(fund.portfolioGoalValue) || 0
    if (knownPortfolioTotal > 0) {
      portfolioTotals[fund.portfolioId] = Math.max(portfolioTotals[fund.portfolioId] || 0, knownPortfolioTotal)
    } else {
      portfolioTotals[fund.portfolioId] = (portfolioTotals[fund.portfolioId] || 0) + (Number(fund.goalValue) || 0)
    }
  }

  const working = (funds || []).map(fund => {
    const { availableUnits, availableValue } = availableFundValue(fund, committedUnits)
    const targetPct = Math.max(0, Number(fund.effectiveTargetAllocationPct ?? fund.targetAllocationPct) || 0)
    const targetValue = (portfolioTotals[fund.portfolioId] || 0) * targetPct / 100
    return {
      fund,
      availableUnits,
      availableValue,
      targetPct,
      overweightValue: Math.max(0, (Number(fund.goalValue) || 0) - targetValue),
    }
  }).filter(item => item.availableValue > 0.01)

  let remaining = requested
  const amounts = new Map()

  function commit(item, requestedValue) {
    if (remaining <= 0.01 || requestedValue <= 0.01) return
    const alreadyAllocated = amounts.get(item.fund.key) || 0
    const available = Math.max(0, item.availableValue - alreadyAllocated)
    const amount = Math.min(remaining, available, requestedValue)
    if (amount <= 0.01) return
    amounts.set(item.fund.key, alreadyAllocated + amount)
    remaining -= amount
  }

  // First correct fund-level drift that already exists inside each portfolio.
  for (const item of [...working].sort((a, b) =>
    b.overweightValue - a.overweightValue
      || (b.fund.equityPercent || 0) - (a.fund.equityPercent || 0),
  )) {
    commit(item, item.overweightValue)
  }

  // Then preserve the saved relative mix among the remaining source funds.
  // Iterate because a small holding may hit its available-value cap.
  while (remaining > 0.01) {
    const eligible = working.filter(item => {
      const allocated = amounts.get(item.fund.key) || 0
      return item.availableValue - allocated > 0.01
    })
    if (!eligible.length) break
    const targetWeightTotal = eligible.reduce((sum, item) => sum + item.targetPct, 0)
    const valueWeightTotal = eligible.reduce((sum, item) => {
      const allocated = amounts.get(item.fund.key) || 0
      return sum + Math.max(0, item.availableValue - allocated)
    }, 0)
    const before = remaining
    for (const item of eligible) {
      const allocated = amounts.get(item.fund.key) || 0
      const available = Math.max(0, item.availableValue - allocated)
      const weight = targetWeightTotal > 0
        ? item.targetPct / targetWeightTotal
        : available / valueWeightTotal
      commit(item, before * weight)
    }
    if (Math.abs(before - remaining) <= 0.01) break
  }

  const allocations = working.flatMap(item => {
    const amount = amounts.get(item.fund.key) || 0
    if (amount <= 0.01) return []
    const units = item.fund.currentNav > 0 ? amount / item.fund.currentNav : 0
    const alreadyCommitted = committedUnits[item.fund.key] || 0
    committedUnits[item.fund.key] = alreadyCommitted + units
    return [{ ...item.fund, amount, units }]
  })

  return {
    allocations,
    fundedAmount: Math.max(0, requested - remaining),
    shortfall: Math.max(0, remaining),
  }
}

// Build an advisory switch preview for the goal's current glide-path target.
// This intentionally does not use the full retirement-date bucket gaps: those
// reserves are built later. Each linked portfolio is balanced independently so
// one portfolio is never used to repair another portfolio's allocation.
export function buildTargetAwareBucketPreview(plan) {
  const funds = plan?.allFunds || []
  const committedUnits = {}
  const portfolioIds = [...new Set(funds.map(fund => fund.portfolioId).filter(Boolean))]
  const operations = []

  for (const portfolioId of portfolioIds) {
    const portfolioFunds = funds.filter(fund => fund.portfolioId === portfolioId)
    const portfolioTotal = Number(portfolioFunds[0]?.portfolioGoalValue) || 0
    const growthSources = portfolioFunds.filter(fund => fund.bucket === 'b3')

    for (const bucket of ['b1', 'b2']) {
      const bucketFunds = portfolioFunds.filter(fund => fund.bucket === bucket)
      const current = bucketFunds.reduce((sum, fund) => sum + (Number(fund.goalValue) || 0), 0)
      const target = bucketFunds.reduce((sum, fund) => {
        const targetPct = Number(fund.effectiveTargetAllocationPct ?? fund.targetAllocationPct) || 0
        return sum + portfolioTotal * targetPct / 100
      }, 0)
      const gap = Math.max(0, target - current)
      if (gap <= 1) continue

      const result = allocateFromFundsByTarget(growthSources, gap, committedUnits)
      if (result.fundedAmount <= 1) continue
      operations.push({
        id: `preview-${portfolioId}-b3-to-${bucket}`,
        from: 'b3',
        to: bucket,
        label: `B3 to ${bucket.toUpperCase()}`,
        portfolioId,
        ...result,
      })
    }
  }

  return operations
}

export function allocateBucketWithdrawal(bucketFunds, requestedAmount) {
  return allocateFromFunds(
    (bucketFunds || []).filter(fund => !fund.isOther).sort((a, b) => b.goalValue - a.goalValue),
    Math.max(0, Number(requestedAmount) || 0),
  )
}

// The goal's part of one holding: from the goal attribution when given (shared portfolios: the near
// goal owns the debt first, see utils/goalAttribution.js), else the plain link %.
function goalPart(attribution, key, linkShare) {
  if (!attribution) return linkShare
  const item = (attribution.items || []).find(i => i.key === key)
  return item ? item.fraction : 0
}

export function buildRetirementBucketPlan({
  goal,
  mappings,
  holdings,
  portfolios,
  assetAllocations,
  targetEquityPct,
  b1TargetMonths = 24,
  b2TargetMonths = 60,
  planDate = new Date(),
  otherInvestments = [],
  attribution = null,
}) {
  const goalMappings = (mappings || []).filter(mapping => mapping.goalId === goal?.goalId)
  if (!goalMappings.length) return null

  const expense = getRetirementExpenseBasis(goal, planDate)
  if (!expense.todayExpense) return { noExpenses: true, expense }

  const allocationMap = {}
  for (const item of assetAllocations || []) {
    allocationMap[String(item.fundCode)] = item.assetAllocation || null
  }

  const allFunds = []
  for (const mapping of goalMappings) {
    const portfolio = (portfolios || []).find(item => item.portfolioId === mapping.portfolioId)
    if (!portfolio) {
      const investment = (otherInvestments || []).find(item => item.investmentId === mapping.portfolioId && item.status !== 'Inactive')
      if (!investment) continue
      const share = goalPart(attribution, `${mapping.portfolioId}::other`, Math.max(0, Number(mapping.allocationPct) || 0) / 100)
      const value = (Number(investment.currentValue) || 0) * share
      if (!(value > 0)) continue
      const classification = classifyOtherInvestment(investment)
      allFunds.push({
        key: `${mapping.portfolioId}::other`,
        schemeCode: '',
        fundName: investment.investmentName || investment.investmentType || 'Other investment',
        category: investment.investmentType || '',
        portfolioId: mapping.portfolioId,
        portfolioName: investment.investmentType || 'Other',
        allocationPct: Number(mapping.allocationPct) || 0,
        currentNav: 0,
        goalUnits: 0,
        goalValue: value,
        portfolioGoalValue: 0,
        targetAllocationPct: 0,
        athNav: 0,
        isOther: true,
        bucket: classification.bucket,
        bucketReason: classification.reason,
        equityPercent: classification.equity,
        classificationConfidence: classification.confidence,
      })
      continue
    }
    const linkShare = Math.max(0, Number(mapping.allocationPct) || 0) / 100
    const portfolioName = portfolio.portfolioName?.replace(/^PFL-/, '') || portfolio.portfolioName

    for (const holding of (holdings || []).filter(item => item.portfolioId === mapping.portfolioId && item.units > 0)) {
      const schemeCode = String(holding.schemeCode || holding.fundCode || '')
      const classification = classifyRetirementHolding(holding, allocationMap[schemeCode])
      const currentNav = Number(holding.currentNav) || 0
      const goalShare = goalPart(attribution, `${mapping.portfolioId}::${schemeCode}`, linkShare)
      const goalUnits = (Number(holding.units) || 0) * goalShare
      const holdingValue = Number(holding.currentValue)
      const goalValue = Number.isFinite(holdingValue) && holdingValue > 0
        ? holdingValue * goalShare
        : goalUnits * currentNav
      allFunds.push({
        ...holding,
        key: `${mapping.portfolioId}::${schemeCode}`,
        schemeCode,
        portfolioId: mapping.portfolioId,
        portfolioName,
        allocationPct: Number(mapping.allocationPct) || 0,
        currentNav,
        goalUnits,
        goalValue,
        portfolioGoalValue: 0,
        targetAllocationPct: Math.max(0, Number(holding.targetAllocationPct) || 0),
        bucket: classification.bucket,
        bucketReason: classification.reason,
        equityPercent: classification.equity,
        classificationConfidence: classification.confidence,
      })
    }
  }

  const portfolioGoalTotals = {}
  for (const fund of allFunds) {
    portfolioGoalTotals[fund.portfolioId] = (portfolioGoalTotals[fund.portfolioId] || 0) + fund.goalValue
  }
  for (const fund of allFunds) fund.portfolioGoalValue = portfolioGoalTotals[fund.portfolioId] || 0

  const adjustedFunds = buildGoalAdjustedTargets(allFunds, targetEquityPct)
  const byBucket = {
    b1: adjustedFunds.filter(fund => fund.bucket === 'b1').sort((a, b) => b.goalValue - a.goalValue),
    b2: adjustedFunds.filter(fund => fund.bucket === 'b2').sort((a, b) => b.goalValue - a.goalValue),
    b3: adjustedFunds.filter(fund => fund.bucket === 'b3').sort((a, b) => b.goalValue - a.goalValue),
    unclassified: adjustedFunds.filter(fund => !fund.bucket).sort((a, b) => b.goalValue - a.goalValue),
  }

  const b2RefillSources = byBucket.b2.filter(fund => !fund.isOther).sort((a, b) =>
    (a.equityPercent ?? 100) - (b.equityPercent ?? 100) || b.goalValue - a.goalValue,
  )
  const b3RefillSources = byBucket.b3.filter(fund => !fund.isOther).sort((a, b) =>
    (b.equityPercent ?? 0) - (a.equityPercent ?? 0) || b.goalValue - a.goalValue,
  )

  const totals = Object.fromEntries(
    Object.entries(byBucket).map(([bucket, funds]) => [bucket, funds.reduce((sum, fund) => sum + fund.goalValue, 0)]),
  )
  const b1Target = expense.monthlyExpense * b1TargetMonths
  const b2Target = expense.monthlyExpense * b2TargetMonths
  const retirementTarget = Math.max(0, Number(goal?.targetAmount) || 0)
  const b3Target = Math.max(0, retirementTarget - b1Target - b2Target)
  const b1Deficit = Math.max(0, b1Target - totals.b1)

  const committedUnits = {}
  // Preserve a fully funded B2. Only its surplus may refill B1; otherwise B3
  // fills B1 directly so the medium-term reserve remains intact.
  const b2Surplus = Math.max(0, totals.b2 - b2Target)
  const b2ToB1Requested = Math.min(b1Deficit, b2Surplus)
  const b2ToB1 = allocateFromFundsByTarget(b2RefillSources, b2ToB1Requested, committedUnits)
  // B3 may fund another bucket only from the amount above its own retirement
  // target. This avoids draining growth assets while the goal is underfunded.
  const b3Surplus = Math.max(0, totals.b3 - b3Target)
  const b3ToB1Requested = Math.min(
    Math.max(0, b1Deficit - b2ToB1.fundedAmount),
    b3Surplus,
  )
  const b3ToB1 = allocateFromFundsByTarget(b3RefillSources, b3ToB1Requested, committedUnits)

  const b2AfterB1 = totals.b2 - b2ToB1.fundedAmount
  const b3SurplusAfterB1 = Math.max(0, b3Surplus - b3ToB1.fundedAmount)
  const b3ToB2Requested = Math.min(Math.max(0, b2Target - b2AfterB1), b3SurplusAfterB1)
  const b3ToB2 = allocateFromFundsByTarget(b3RefillSources, b3ToB2Requested, committedUnits)

  const b1AfterMoves = totals.b1 + b2ToB1.fundedAmount + b3ToB1.fundedAmount
  const b2AfterMoves = totals.b2 - b2ToB1.fundedAmount + b3ToB2.fundedAmount
  const totalClassified = totals.b1 + totals.b2 + totals.b3
  const fundingGap = Math.max(0, retirementTarget - totalClassified)

  return {
    expense,
    allFunds: adjustedFunds,
    byBucket,
    totals,
    totalClassified,
    totalGoalValue: allFunds.reduce((sum, fund) => sum + fund.goalValue, 0),
    targets: { b1: b1Target, b2: b2Target, b3: b3Target, total: retirementTarget },
    gaps: {
      b1: Math.max(0, b1Target - b1AfterMoves),
      b2: Math.max(0, b2Target - b2AfterMoves),
      b3: Math.max(0, b3Target - totals.b3 + b3ToB1.fundedAmount + b3ToB2.fundedAmount),
    },
    fundingGap,
    plannedSWR: Number(goal?.targetAmount) > 0
      ? (expense.monthlyExpense * 12) / Number(goal.targetAmount)
      : 0,
    targetEquityPct: Number.isFinite(Number(targetEquityPct)) ? Number(targetEquityPct) : null,
    operations: [
      { id: 'b2-to-b1', from: 'b2', to: 'b1', label: 'B2 to B1', ...b2ToB1 },
      { id: 'b3-to-b1', from: 'b3', to: 'b1', label: 'B3 to B1', ...b3ToB1 },
      { id: 'b3-to-b2', from: 'b3', to: 'b2', label: 'B3 to B2', ...b3ToB2 },
    ].filter(operation => operation.fundedAmount > 0.01),
    targetShortfall: Math.max(
      fundingGap,
      Math.max(0, b1Target - b1AfterMoves) + Math.max(0, b2Target - b2AfterMoves),
    ),
  }
}
