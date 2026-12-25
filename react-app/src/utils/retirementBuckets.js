import { isHeld } from './held.js'
import { getSWR } from './retirementSwr.js'
import { payAt, monthIndex } from './retireNeed.js'

// The retirement goal's money in three buckets: Income (2 years of expenses, cash-like), Stability (5 years, debt) and
// Growth (the rest, equity, gold and silver). A fund with a breakdown (published or entered) is split by it, the same
// way the goals count equity and debt (utils/goalAttribution.js riskFraction): a balanced advantage fund that is 64%
// equity is 64% Growth and 36% Stability. A fund without one goes whole into the bucket its category and name say.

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
  'liquid', 'overnight', 'money market', 'money manager', 'ultra short', 'ultra-short',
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

// Index funds and ETFs that hold bonds (state / central government, PSU, target maturity): debt, not equity.
const DEBT_INDEX_WORDS = ['sdl', 'g-sec', 'gsec', 'gilt', 'government securities', 'bond', 'crisil ibx', 'target maturity', 'psu', 'debt', 't-bill', 'treasury']

// Hybrid funds that are mostly equity (65-80%) belong with growth.
const GROWTH_HYBRID_WORDS = ['aggressive hybrid', 'equity hybrid', 'equity & debt', 'equity and debt', 'aggressive']

const COMMODITY_WORDS = ['gold', 'silver', 'commodit', 'precious metal']

const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

function includesAny(value, words) {
  const normalized = String(value || '').trim().toLowerCase()
  return words.some(word => normalized.includes(word))
}

function validDate(value, fallback) {
  const date = value ? new Date(value) : null
  return date && !Number.isNaN(date.getTime()) ? date : fallback
}

export function yearsBetween(from, to) {
  return Math.max(0, (to.getTime() - from.getTime()) / YEAR_MS)
}

/**
 * The day the goal's "monthly expenses (today)" were today. The goal form sets a retirement goal's target to
 * 12 × expenses ÷ safe withdrawal rate, grown with inflation from the day it is saved; editing keeps the Created Date.
 * So the day is (1) the one the form saved with the goal (expenseAsOf, from the goal's extras), else (2) the day the
 * target was worked out on, read back from the target itself, when that day falls between the goal's creation and
 * today (a target not set that way gives a day outside: then 3), else (3) the Created Date.
 */
export function expenseAsOf(goal, planDate = new Date()) {
  const createdDate = validDate(goal?.createdDate, planDate)
  const saved = validDate(goal?.expenseAsOf, null)
  if (saved && saved <= new Date(planDate.getTime() + 2 * DAY_MS)) return saved
  const todayExpense = Number(goal?.monthlyExpenses) || 0
  const inflation = Math.max(0, Number(goal?.expectedInflation) || 0)
  const target = Number(goal?.targetAmount) || 0
  const targetDate = validDate(goal?.targetDate, null)
  if (!(todayExpense > 0) || !(inflation > 0) || !(target > 0) || !targetDate) return createdDate
  const atRetirement = target * getSWR(goal?.retirementAge).rate / 12
  const years = Math.log(atRetirement / todayExpense) / Math.log(1 + inflation)
  if (!Number.isFinite(years)) return createdDate
  const day = new Date(targetDate.getTime() - years * YEAR_MS)
  if (day < new Date(createdDate.getTime() - 60 * DAY_MS) || day > new Date(planDate.getTime() + 2 * DAY_MS)) return createdDate
  return day
}

/**
 * What savings pay a month at the retirement date (or today, once retired), grown with inflation: the goal's monthly
 * expenses (rent and pension already taken off, utils/retireNeed.js) and the lines that end later (school fees until
 * 2032) while they last, so Income and Stability hold 2 and 5 years of what is really taken out now.
 * at(k): the same k months later, in the money of that first month (what ends has ended).
 */
export function getRetirementExpenseBasis(goal, planDate = new Date()) {
  const forLife = Number(goal?.monthlyExpenses) || 0
  const inflation = Math.max(0, Number(goal?.expectedInflation) || 0)
  const asOf = expenseAsOf(goal, planDate)
  const targetDate = validDate(goal?.targetDate, planDate)
  const expenseDate = targetDate > planDate ? targetDate : planDate
  const inflationYears = yearsBetween(asOf, expenseDate)
  const some = goal?.retPay?.some?.length ? goal.retPay : null, m0 = monthIndex(expenseDate)
  // (another person's pay that ends later lowers it for a while: the buckets still hold what is paid after that)
  const todayExpense = some ? Math.max(forLife, payAt(some, m0)) : forLife
  const grown = Math.pow(1 + inflation, inflationYears)

  return {
    todayExpense,
    monthlyExpense: todayExpense * grown,
    at: some ? (k) => payAt(some, m0 + k) * grown : null,
    inflation,
    inflationYears,
    expenseDate,
    asOf,
  }
}

/** Growth share of a fund (0..1) from its own breakdown: equity, gold and silver, as the goals count it
 *  (utils/goalAttribution.js riskFraction). null when there is no usable breakdown. */
export function growthShareOf(allocation) {
  if (!allocation) return null
  const known = Object.values(allocation).reduce((sum, value) => sum + Math.max(0, Number(value) || 0), 0)
  if (known < 50) return null
  const growth = (Number(allocation.Equity) || 0) + (Number(allocation.Gold) || 0) + (Number(allocation.Commodities) || 0)
  return Math.max(0, Math.min(1, growth / 100))
}

const whole = (bucket, reason, equity, confidence) => ({ bucket, reason, equity, confidence, shares: bucket ? { [bucket]: 1 } : null })

// Which bucket a fund belongs to. Works without any manual input: the app's
// automatic category (from the scheme name) and the fund name are enough. A
// fund's asset breakdown (published or entered) splits it by its own mix.
// shares: the part of the fund in each bucket ({ b2: 0.36, b3: 0.64 }); bucket: the larger part.
export function classifyRetirementHolding(holding, assetAllocation) {
  const category = holding?.category || ''
  const name = holding?.fundName || holding?.schemeName || ''
  const text = `${category} ${name}`
  // B1 is intentionally limited to cash-like and short-duration funds (their breakdown is all debt and cash).
  // A generic debt label is not enough because duration and credit risk matter.
  if (includesAny(text, B1_CATEGORY_WORDS)) {
    return whole('b1', category && category !== 'Other' ? category : 'Liquid fund', 0, 'category')
  }

  const allocation = assetAllocation || null
  const metal = allocation ? (Number(allocation.Gold) || 0) + (Number(allocation.Commodities) || 0) : 0
  // Gold and silver swing a lot, so they are not used for near-term income.
  if (metal >= 50) return whole('b3', 'Gold/silver', 0, 'allocation')

  const growth = growthShareOf(allocation)
  if (growth !== null) {
    const pct = Math.round(growth * 100)
    if (growth >= 0.98) return whole('b3', `${pct}% equity`, 100, 'allocation')
    if (growth <= 0.02) return whole('b2', 'Debt and cash', 0, 'allocation')
    return {
      bucket: growth >= 0.5 ? 'b3' : 'b2',
      reason: `${pct}% equity · ${100 - pct}% debt and cash`,
      equity: growth * 100,
      confidence: 'allocation',
      shares: { b2: 1 - growth, b3: growth },
    }
  }

  const cat = category.trim().toLowerCase()
  // Bond index funds and ETFs (SDL, G-Sec, target maturity) are debt, whatever the "Index" category says.
  if ((cat === 'index' || includesAny(name, ['index', 'etf'])) && includesAny(name, DEBT_INDEX_WORDS)) {
    return whole('b2', 'Bond index fund', 0, 'name')
  }
  // The app's own categories first (set automatically from the scheme name).
  if (cat === 'equity' || cat === 'elss' || cat === 'index') return whole('b3', category, 100, 'category')
  if (cat === 'debt' || cat === 'gilt' || cat === 'multi-asset') return { ...whole('b2', category, null, 'category'), equity: cat === 'multi-asset' ? 50 : 0 }
  if (cat === 'hybrid') {
    return includesAny(name, GROWTH_HYBRID_WORDS)
      ? whole('b3', 'Aggressive hybrid', 75, 'category')
      : whole('b2', category, 40, 'category')
  }
  if (cat === 'commodity' || includesAny(text, COMMODITY_WORDS)) {
    return whole('b3', 'Gold/silver', 0, 'category')
  }

  // Otherwise read the category label and fund name. Hybrid/debt words are
  // checked before equity words (e.g. "Bharat Bond ETF" is debt, not equity).
  if (includesAny(text, GROWTH_HYBRID_WORDS)) return whole('b3', 'Aggressive hybrid', 75, 'name')
  if (includesAny(text, B2_CATEGORY_WORDS)) return whole('b2', category && category !== 'Other' ? category : 'Hybrid/debt (from name)', 40, 'name')
  if (includesAny(text, EQUITY_CATEGORY_WORDS)) return whole('b3', category && category !== 'Other' ? category : 'Equity (from name)', 100, 'name')
  return { bucket: null, reason: category || 'Category unavailable', equity: null, confidence: 'review', shares: null }
}

// Other investments linked to a retirement goal (EPF, PPF, FD, gold, ...). They count in the
// buckets but are never sold or bought by the refill plan (the app can't switch them).
// locked: EPF / PPF / NPS-like money, which comes out only by its own rules.
export function classifyOtherInvestment(investment) {
  const type = String(investment?.investmentType || '').trim()
  const category = String(investment?.investmentCategory || '').trim().toLowerCase()
  const name = String(investment?.investmentName || '')
  const t = type.toLowerCase()
  const savings = t === 'cash / savings' || /\bsavings?\b|current account/.test(t)
  // EPF / PPF / NPS-like money is never Income, whatever category it was saved with: it stays invested
  // (EPF can keep earning interest after retirement) until you withdraw it by its own rules. A savings account where
  // a pension is paid ("SBI Pension Account") is cash, not a pension fund.
  if (/\b(epf|ppf|nps|vpf)\b|provident|superannuation/i.test(`${type} ${name}`) || /pension|annuity/i.test(type) || (!savings && /pension/i.test(name))) {
    return { bucket: 'b2', reason: type || 'Locked (EPF / PPF / NPS)', equity: 0, confidence: 'type', locked: true }
  }
  // A sweep-in FD is linked to savings and the bank breaks it as needed: it can pay monthly income.
  if (/sweep/.test(t)) return { bucket: 'b1', reason: 'Sweep-in FD', equity: 0, confidence: 'type' }
  // A regular FD can't pay a monthly amount: it is safe money for Stability and refills Income when it matures.
  if (t === 'fixed deposit' || t === 'fd') return { bucket: 'b2', reason: 'Fixed deposit (refills Income when it matures)', equity: 0, confidence: 'type' }
  if (savings || category === 'cash') return { bucket: 'b1', reason: 'Cash / savings', equity: 0, confidence: 'type' }
  if (['bonds'].includes(t)) return { bucket: 'b2', reason: type, equity: 0, confidence: 'type' }
  if (category === 'gold' || category === 'silver' || includesAny(t, COMMODITY_WORDS)) return { bucket: 'b3', reason: 'Gold/silver', equity: 0, confidence: 'type' }
  if (category === 'equity') return { bucket: 'b3', reason: type || 'Equity', equity: 100, confidence: 'type' }
  if (category === 'debt') return { bucket: 'b2', reason: type || 'Debt', equity: 0, confidence: 'type' }
  if (category === 'property') return { bucket: null, reason: 'Property (not used for income)', equity: 0, confidence: 'review' }
  return { bucket: null, reason: type || 'Other', equity: null, confidence: 'review' }
}

/**
 * The part of one item of the goal's money (an item of utils/goalAttribution.js: { kind, holding, eq, ... }) in each
 * bucket. Used by the refill plan and by the jars on the Goals page, so both always count the same.
 * A fund the app can't place by its category or name goes by its equity share (eq: 1 → Growth, 0 → Stability).
 * @returns { shares: { b1?, b2?, b3? } | null, reason, locked, equity }
 */
export function bucketSharesOf(item, allocationMap = {}) {
  const h = item?.holding || {}
  if (item?.kind === 'stock') return { shares: { b3: 1 }, reason: 'Shares', locked: false, equity: 100 }
  if (item?.kind === 'other') {
    const c = classifyOtherInvestment(h)
    return { shares: c.bucket ? { [c.bucket]: 1 } : null, reason: c.reason, locked: !!c.locked, equity: c.equity }
  }
  const c = classifyRetirementHolding(h, allocationMap[String(h.schemeCode || h.fundCode || '')])
  if (c.shares) return { shares: c.shares, reason: c.reason, locked: false, equity: c.equity }
  const eq = Math.max(0, Math.min(1, Number(item?.eq) || 0))
  return { shares: eq >= 0.5 ? { b3: 1 } : { b2: 1 }, reason: 'Counted by its equity share', locked: false, equity: eq * 100 }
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

/** This month's income from the Income bucket: money already in the bank (savings, sweep-in FD) first, then units of
 *  the liquid funds. A bank entry's part has no units: it only says how much of it is used. */
export function allocateBucketWithdrawal(bucketFunds, requestedAmount) {
  const want = Math.max(0, Number(requestedAmount) || 0)
  let left = want
  const fromBank = []
  for (const fund of (bucketFunds || []).filter(f => f.isOther && !f.isStock).sort((a, b) => b.goalValue - a.goalValue)) {
    if (left <= 0.01) break
    const amount = Math.min(left, Math.max(0, Number(fund.goalValue) || 0))
    if (amount <= 0.01) continue
    fromBank.push({ ...fund, amount, units: 0, fromBank: true })
    left -= amount
  }
  const funds = allocateFromFunds(
    (bucketFunds || []).filter(fund => !fund.isOther).sort((a, b) => b.goalValue - a.goalValue),
    left,
  )
  return { allocations: [...fromBank, ...funds.allocations], fundedAmount: want - funds.shortfall, shortfall: funds.shortfall }
}

// The goal's part of one holding: from the goal attribution when given (shared portfolios: the near
// goal owns the debt first, see utils/goalAttribution.js), else the plain link %.
function goalPart(attribution, key, linkShare) {
  if (!attribution) return linkShare
  const item = (attribution.items || []).find(i => i.key === key)
  return item ? item.fraction : 0
}

/** The goal's money as items (utils/goalAttribution.js shape) from its saved links, for callers that don't pass the
 *  items Money for goals gives it. null when the goal has no links at all. */
function itemsFromLinks({ goal, mappings, holdings, portfolios, otherInvestments, attribution, stockHoldings }) {
  const links = (mappings || []).filter(mapping => mapping.goalId === goal?.goalId)
  if (!links.length) return null
  const mfIds = new Set((portfolios || []).map(p => p.portfolioId))
  const items = []
  for (const mapping of links) {
    const pid = mapping.portfolioId
    const linkShare = Math.max(0, Number(mapping.allocationPct) || 0) / 100
    if (mfIds.has(pid)) {
      for (const holding of (holdings || []).filter(h => h.portfolioId === pid && Number(h.units) > 0)) {
        const key = `${pid}::${String(holding.schemeCode || holding.fundCode || '')}`
        const share = goalPart(attribution, key, linkShare)
        const full = Number(holding.currentValue) > 0 ? Number(holding.currentValue) : (Number(holding.units) || 0) * (Number(holding.currentNav) || 0)
        items.push({ kind: 'mf', portfolioId: pid, key, holding, value: full * share, fraction: share })
      }
      continue
    }
    const stocks = (stockHoldings || []).filter(h => h.portfolioId === pid && Number(h.quantity) > 0)
    if (stocks.length) {
      for (const holding of stocks) {
        const key = `${pid}::${holding.symbol}`
        const share = goalPart(attribution, key, linkShare)
        items.push({ kind: 'stock', portfolioId: pid, key, holding, value: (Number(holding.currentValue) || 0) * share, fraction: share, eq: 1 })
      }
      continue
    }
    const investment = (otherInvestments || []).find(item => item.investmentId === pid && isHeld(item))
    if (investment) {
      const key = `${pid}::other`
      const share = goalPart(attribution, key, linkShare)
      items.push({ kind: 'other', portfolioId: pid, key, holding: investment, value: (Number(investment.currentValue) || 0) * share, fraction: share })
    }
  }
  return items
}

/** One entry per holding of the goal's money: its value and units for the goal, and its part in each bucket.
 *  role: what the refill plan may sell it as ('income' liquid funds, 'stability' debt-heavy, 'growth' equity-heavy);
 *  other investments and shares are counted but never sold (isOther). */
function entriesFromItems(items, allocationMap, portfolioNames) {
  const out = []
  for (const item of items || []) {
    const value = Number(item?.value) || 0
    if (!(value > 0)) continue
    const holding = item.holding || {}
    const pid = item.portfolioId
    const sh = bucketSharesOf(item, allocationMap)
    const shares = sh.shares
    const common = {
      key: item.key,
      portfolioId: pid,
      goalValue: value,
      portfolioGoalValue: 0,
      shares,
      bucket: shares ? Object.entries(shares).sort((x, y) => y[1] - x[1])[0][0] : null,
      bucketReason: sh.reason,
      equityPercent: sh.equity,
      locked: sh.locked,
    }
    if (item.kind === 'mf') {
      const schemeCode = String(holding.schemeCode || holding.fundCode || '')
      const currentNav = Number(holding.currentNav) || 0
      const units = Number(holding.units) || 0
      const full = Number(holding.currentValue) > 0 ? Number(holding.currentValue) : units * currentNav
      const fraction = Number.isFinite(Number(item.fraction)) ? Math.max(0, Math.min(1, Number(item.fraction))) : (full > 0 ? Math.min(1, value / full) : 0)
      const investedPerUnit = units > 0 && Number(holding.investment) > 0 ? Number(holding.investment) / units : 0
      out.push({
        ...holding,
        ...common,
        kind: 'mf',
        schemeCode,
        portfolioName: portfolioNames[pid] || String(holding.portfolioName || '').replace(/^PFL-/, ''),
        fraction,
        currentNav,
        goalUnits: units * fraction,
        targetAllocationPct: Math.max(0, Number(holding.targetAllocationPct) || 0),
        costNav: Number(holding.avgNav) > 0 ? Number(holding.avgNav) : investedPerUnit,
        isOther: false,
        role: !shares ? null : (shares.b1 || 0) >= 0.999 ? 'income' : (shares.b3 || 0) >= 0.5 ? 'growth' : 'stability',
      })
      continue
    }
    const stock = item.kind === 'stock'
    out.push({
      ...common,
      kind: item.kind,
      schemeCode: '',
      fundName: stock ? (holding.companyName || holding.stockName || holding.symbol || 'Shares') : (holding.investmentName || holding.investmentType || 'Other investment'),
      category: stock ? 'Shares' : (holding.investmentType || ''),
      portfolioName: stock ? (portfolioNames[pid] || 'Shares') : (holding.investmentType || 'Other'),
      investmentId: stock ? undefined : holding.investmentId,
      fraction: Number(item.fraction) || 0,
      currentNav: 0,
      goalUnits: 0,
      targetAllocationPct: 0,
      athNav: 0,
      isOther: true,
      isStock: stock,
      role: null,
    })
  }
  return out
}

/** The bucket parts of the goal's funds: a fund split by its own mix shows in two buckets, each with its part. */
function partsIn(funds, bucket) {
  return funds.filter(fund => (fund.shares?.[bucket] || 0) > 0).map(fund => {
    const share = fund.shares[bucket]
    return share >= 0.999 ? fund : { ...fund, part: bucket, partShare: share, goalValue: fund.goalValue * share, goalUnits: fund.goalUnits * share }
  }).sort((a, b) => b.goalValue - a.goalValue)
}

/**
 * The goal's money in its three buckets, and the plain switches that would fill Income and Stability from the money
 * above Growth's own target (the refill plan, utils/bucketRefill.js, decides what is really done and when).
 * items: the goal's money from Money for goals (utils/goalAttribution.js items, shares included). Without it, the
 * goal's saved links (mappings) and the holdings are used, as before.
 */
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
  items = null,
  stockHoldings = [],
  stockPortfolios = [],
}) {
  const list = Array.isArray(items) ? items.filter(item => Number(item?.value) > 0)
    : itemsFromLinks({ goal, mappings, holdings, portfolios, otherInvestments, attribution, stockHoldings })
  if (!list || (Array.isArray(items) && !list.length)) return null

  const expense = getRetirementExpenseBasis(goal, planDate)
  if (!expense.todayExpense) return { noExpenses: true, expense }

  const allocationMap = {}
  for (const item of assetAllocations || []) {
    if (item.assetAllocation) allocationMap[String(item.fundCode)] = item.assetAllocation
  }
  const portfolioNames = {}
  for (const p of [...(portfolios || []), ...(stockPortfolios || [])]) portfolioNames[p.portfolioId] = String(p.portfolioName || '').replace(/^PFL-/, '')

  const allFunds = entriesFromItems(list, allocationMap, portfolioNames)
  const portfolioGoalTotals = {}
  for (const fund of allFunds) {
    portfolioGoalTotals[fund.portfolioId] = (portfolioGoalTotals[fund.portfolioId] || 0) + fund.goalValue
  }
  for (const fund of allFunds) fund.portfolioGoalValue = portfolioGoalTotals[fund.portfolioId] || 0

  const adjustedFunds = buildGoalAdjustedTargets(allFunds, targetEquityPct)
  const byBucket = {
    b1: partsIn(adjustedFunds, 'b1'),
    b2: partsIn(adjustedFunds, 'b2'),
    b3: partsIn(adjustedFunds, 'b3'),
    unclassified: adjustedFunds.filter(fund => !fund.shares).sort((a, b) => b.goalValue - a.goalValue),
  }

  // Funds the plain switches may sell (never other investments or shares): Stability ones with the least equity first,
  // Growth ones with the most equity first.
  const b2RefillSources = adjustedFunds.filter(fund => fund.role === 'stability').sort((a, b) =>
    (a.equityPercent ?? 100) - (b.equityPercent ?? 100) || b.goalValue - a.goalValue,
  )
  const b3RefillSources = adjustedFunds.filter(fund => fund.role === 'growth').sort((a, b) =>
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
  // Preserve a fully funded B2. Only its surplus may refill B1 (and only what can be sold: EPF / PPF / NPS and FDs
  // can't); otherwise B3 fills B1 directly so the medium-term reserve remains intact.
  const b2Sellable = b2RefillSources.reduce((sum, fund) => sum + fund.goalValue * (fund.shares.b2 || 0), 0)
  const b2Surplus = Math.max(0, Math.min(totals.b2 - b2Target, b2Sellable))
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
