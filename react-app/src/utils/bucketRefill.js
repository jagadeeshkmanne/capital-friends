// Retirement bucket refill check, used by the retirement card on the Goals page, the Action Required list and the
// daily email's copy (pages/goals/useBucketActions.js).
//
// This file adds the yearly refill rules on top of the bucket plan (utils/retirementBuckets.js). The goal's money is
// what Money for goals gives retirement (shares, EPF / PPF / NPS and deposits included); a fund with a breakdown is
// counted in two buckets by its own mix, and selling it takes from both.
//
// Rules (kept in one place so the page and its help text agree):
//   - Income bucket (B1) holds 2 years of expenses, topped up once a year.
//     A refill is due on the yearly refill date (retirement anniversary), or
//     earlier if B1 drops to 12 months. Retired = the retirement date has come (a fully funded goal is "Achieved" in
//     the sheet; that is not retiring).
//   - Only mutual funds are sold or bought. EPF / PPF / NPS, FDs, bonds, savings and shares count in their bucket but
//     are never switched by the plan.
//   - Stability used up in a crash: as soon as the market is good again (growth near its high),
//     growth refills Stability to 5 years, without waiting for the yearly date (gap of 6+ months).
//     A gap of more than 12 months is filled in two steps, a month apart (good market both times).
//   - "Mark done" (RefillLog): this year's Income refill is not asked again; the next one is next year
//     (or earlier if Income drops to 12 months).
//   - Growth market check: the growth funds' (B3) NAV against their all-time
//     high, weighted by value. Within 10% of the high = good, otherwise down.
//   - Good market: Stability's extra above 5 years → B1 first (only funds that can be sold, and never so much that
//     the sellable Stability drops under 2 years: EPF can't pay in the next crash), then growth → B1,
//     then growth → Stability back to 5 years. A growth fund is never sold below what it cost.
//   - Down market (or no all-time-high data): Stability → B1, but Stability never goes below 2 years while Income
//     holds a year. Growth is not sold.
//   - Income under 1 year in a fall: Stability pays more, below its 2 years. With no sellable Stability left, the plan
//     names the safe money that can pay (FDs, EPF / PPF / NPS, bonds) instead of selling growth. Only when there is
//     no safe money at all (a late starter): just enough growth for 1 year of expenses, funds above cost first.
//   - An underfunded corpus never blocks a refill; it only shows a warning.
//   - Last 5 years before retirement: build Income + Stability in quarterly steps
//     of (what is missing) / (quarters left), good market only, one step per
//     quarter. Stability first; Income in the last 2 years. Each bucket's gap counts on its own (EPF above 5 years
//     of Stability does not fill Income).

import {
  allocateFromFundsByTarget,
  buildRetirementBucketPlan,
} from './retirementBuckets.js'
import { getSWR } from './retirementSwr.js'

export const REFILL_RULES = {
  incomeMonths: 24,
  stabilityMonths: 60,
  stabilityFloorMonths: 24,
  earlyRefillMonths: 12,
  stabilityRefillMonths: 6,
  stabilityStepMonths: 12,  // a Stability gap bigger than this is refilled in two steps
  stabilityStepGapDays: 30, // the second step waits a month (and a good market)
  lateStartIncomeMonths: 12,
  goodMarketMaxBelowAthPct: 10,
  refillWindowDays: 45,
  highWithdrawalRate: 0.05,     // the old fixed line; the warning now compares with the goal's own safe rate
  highWithdrawalMargin: 0.01,   // warn when spending is more than 1 point above that safe rate
  buildYears: 5,
  incomeBuildYears: 2,
}

const DAY_MS = 24 * 60 * 60 * 1000
const BUCKETS = ['b1', 'b2', 'b3']

function validDate(value) {
  const date = value ? new Date(value) : null
  return date && !Number.isNaN(date.getTime()) ? date : null
}

export function belowAthPct(fund) {
  const ath = Number(fund?.athNav) || 0
  const nav = Number(fund?.currentNav) || 0
  if (ath <= 0) return null
  if (nav > 0) return Math.max(0, ((ath - nav) / ath) * 100)
  const stored = Number(fund?.belowATHPct)
  return Number.isFinite(stored) ? Math.max(0, stored) : null
}

// How far the growth funds are below their all-time high, weighted by value.
export function assessGrowthMarket(growthFunds, maxBelowAthPct = REFILL_RULES.goodMarketMaxBelowAthPct) {
  const funds = (growthFunds || []).map(fund => ({
    key: fund.key,
    fundName: fund.fundName,
    portfolioName: fund.portfolioName,
    schemeCode: fund.schemeCode,
    currentNav: Number(fund.currentNav) || 0,
    athNav: Number(fund.athNav) || 0,
    goalValue: Number(fund.goalValue) || 0,
    belowAthPct: belowAthPct(fund),
  }))
  const withData = funds.filter(fund => fund.belowAthPct !== null && fund.goalValue > 0)
  const weight = withData.reduce((sum, fund) => sum + fund.goalValue, 0)
  const weightedBelowAthPct = weight > 0
    ? withData.reduce((sum, fund) => sum + fund.belowAthPct * fund.goalValue, 0) / weight
    : null

  let status = 'unknown'
  if (weightedBelowAthPct !== null) status = weightedBelowAthPct <= maxBelowAthPct ? 'good' : 'down'

  return {
    status,
    weightedBelowAthPct,
    maxBelowAthPct,
    funds,
    missingCount: funds.length - withData.length,
  }
}

// The refill date is the retirement date's anniversary each year. Retired = that date has come: someone who stops
// working early moves the goal's date (a goal the sheet marks "Achieved" is only fully funded).
export function refillSchedule(goal, planDate = new Date()) {
  const start = validDate(goal?.targetDate)
  if (!start) return { retired: false, retirementDate: null, lastDate: null, nextDate: null, yearsToRetirement: null }
  if (start > planDate) {
    return {
      retired: false,
      retirementDate: start,
      lastDate: null,
      nextDate: start,
      yearsToRetirement: (start.getTime() - planDate.getTime()) / (365.25 * DAY_MS),
    }
  }
  // A 29 Feb retirement date rolls to 1 Mar in non-leap years (JS Date behaviour).
  const last = new Date(start)
  last.setFullYear(planDate.getFullYear())
  if (last > planDate) last.setFullYear(last.getFullYear() - 1)
  const next = new Date(last)
  next.setFullYear(next.getFullYear() + 1)
  return { retired: true, retirementDate: start, lastDate: last, nextDate: next, yearsToRetirement: 0 }
}

/** What a sale takes out of each bucket: a fund counted in two buckets (its own mix) gives from both. */
function saleEffect(allocations) {
  const effect = { b1: 0, b2: 0, b3: 0 }
  for (const a of allocations || []) for (const b of BUCKETS) effect[b] -= (a.shares?.[b] || 0) * a.amount
  return effect
}

// The same fund sold in two passes is one sale.
function joinAllocations(list) {
  const byKey = new Map()
  for (const a of list) {
    const had = byKey.get(a.key)
    if (had) { had.amount += a.amount; had.units += a.units } else byKey.set(a.key, { ...a })
  }
  return [...byKey.values()]
}

function merge(first, second) {
  if (!second) return first
  const effect = { b1: 0, b2: 0, b3: 0 }
  for (const b of BUCKETS) effect[b] = (first.effect?.[b] || 0) + (second.effect?.[b] || 0)
  return {
    allocations: joinAllocations([...first.allocations, ...second.allocations]),
    fundedAmount: first.fundedAmount + second.fundedAmount,
    shortfall: second.shortfall,
    effect,
  }
}

const NONE = { allocations: [], fundedAmount: 0, shortfall: 0, effect: { b1: 0, b2: 0, b3: 0 } }

// Very small sales (spread by the funds' target mix) are folded into the larger ones of the same step, when those
// funds have units left: a ₹9,000 switch in a third portfolio is not worth doing.
function foldSmallSales(allocations, committedUnits) {
  const total = allocations.reduce((sum, a) => sum + a.amount, 0)
  const min = Math.max(5000, Math.min(25000, total * 0.1))
  const big = allocations.filter(a => a.amount >= min).sort((a, b) => b.amount - a.amount)
  if (!big.length) return allocations
  const out = [...big]
  for (const a of allocations.filter(x => x.amount < min)) {
    let left = a.amount
    for (const b of big) {
      if (!(b.currentNav > 0)) continue
      const room = Math.max(0, b.goalUnits - (committedUnits[b.key] || 0)) * b.currentNav
      const x = Math.min(left, room)
      if (x <= 0.01) continue
      b.amount += x
      b.units += x / b.currentNav
      committedUnits[b.key] = (committedUnits[b.key] || 0) + x / b.currentNav
      left -= x
      if (left <= 0.01) break
    }
    const movedUnits = a.currentNav > 0 ? (a.amount - Math.max(0, left)) / a.currentNav : 0
    committedUnits[a.key] = Math.max(0, (committedUnits[a.key] || 0) - movedUnits)
    if (left > 0.01) out.push({ ...a, amount: left, units: a.currentNav > 0 ? left / a.currentNav : 0 })
  }
  return out
}

function sell(funds, amount, committedUnits) {
  if (!(amount > 0.01) || !funds.length) return { ...NONE, shortfall: Math.max(0, amount || 0) }
  const result = allocateFromFundsByTarget(funds, amount, committedUnits)
  const allocations = foldSmallSales(result.allocations, committedUnits)
  return { ...result, allocations, effect: saleEffect(allocations) }
}

// One step: money arrives in `to`; the effect also has what left each bucket.
function operation(id, from, to, result, reason) {
  const effect = { ...(result.effect || { b1: 0, b2: 0, b3: 0 }) }
  effect[to] = (effect[to] || 0) + result.fundedAmount
  return { id, from, to, label: `${from.toUpperCase()} to ${to.toUpperCase()}`, reason, ...result, effect }
}

// A fund is not sold below what it cost (no NAV or cost known: allowed).
const aboveCost = fund => !(Number(fund.costNav) > 0) || !(Number(fund.currentNav) > 0) || Number(fund.currentNav) >= Number(fund.costNav)

// Sell from growth funds that are near their high first; funds that fell more,
// or have no all-time-high data, are used only if those are not enough. Funds below what they cost are not sold,
// except as the last resort (allowLoss), and then last.
function sellGrowth(growthFunds, amount, committedUnits, maxBelowAthPct, { allowLoss = false } = {}) {
  const near = fund => {
    const below = belowAthPct(fund)
    return below !== null && below <= maxBelowAthPct
  }
  const ok = growthFunds.filter(aboveCost)
  const tiers = [ok.filter(near), ok.filter(fund => !near(fund))]
  if (allowLoss) tiers.push(growthFunds.filter(fund => !aboveCost(fund)))
  let result = null
  for (const tier of tiers) {
    if (!tier.length) continue
    const want = result ? result.shortfall : amount
    if (result && want <= 1) break
    const next = sell(tier, want, committedUnits)
    result = result ? merge(result, next) : next
  }
  return result || { ...NONE, shortfall: amount }
}

// Sell until the bucket bought into has risen by `want` net: when the funds sold also had a part in that bucket
// (a fund split by its own mix), a little more is sold to make up for it.
function sellForNet(sellFn, want, to, committed = null) {
  const gainOf = r => r.fundedAmount + (r.effect?.[to] || 0)
  const first = sellFn(want)
  const gain = gainOf(first)
  if (want - gain <= 1 || first.fundedAmount <= 1 || gain <= 0) return first
  const snap = committed ? { ...committed } : null
  const scaled = merge(first, sellFn((want - gain) * first.fundedAmount / gain))
  if (!committed || gainOf(scaled) <= want + 1) return scaled
  // the second sale hit a fund with less of the target bucket in it, so it went past the target: undo it and sell
  // just what is still missing, a little at a time (never more than the target)
  for (const k of Object.keys(committed)) delete committed[k]
  Object.assign(committed, snap)
  let result = first
  for (let round = 0; round < 6; round++) {
    const left = want - gainOf(result)
    if (left <= 1) break
    const more = sellFn(left)
    if (!(more.fundedAmount > 1)) break
    result = merge(result, more)
  }
  return result
}

export function buildBucketRefillPlan({
  goal,
  mappings,
  holdings,
  portfolios,
  assetAllocations,
  targetEquityPct,
  planDate = new Date(),
  lastBucketMoveDate = null,
  refillLog = [],
  b1Pending = 0, // SWPs paid since the last CAS import (estimated): Income is that much lower than the units say
  rules: customRules,
  otherInvestments = [],
  attribution = null,
  items = null,       // the goal's money from Money for goals (utils/goalAttribution.js items): preferred
  stockHoldings = [],
  stockPortfolios = [],
}) {
  const rules = { ...REFILL_RULES, ...(customRules || {}) }
  const base = buildRetirementBucketPlan({
    goal,
    mappings,
    holdings,
    portfolios,
    assetAllocations,
    targetEquityPct,
    b1TargetMonths: rules.incomeMonths,
    b2TargetMonths: rules.stabilityMonths,
    planDate,
    otherInvestments,
    attribution,
    items,
    stockHoldings,
    stockPortfolios,
  })
  if (!base || base.noExpenses) return base

  const monthly = base.expense.monthlyExpense
  if (!(monthly > 0)) return { noExpenses: true, expense: base.expense }
  // Ignore tiny moves (rounding, a few days of spending): never suggest less than half a month.
  const minMove = Math.max(1000, monthly * 0.5)
  const totals = { ...base.totals, b1: Math.max(0, base.totals.b1 - (Number(b1Pending) || 0)) }
  const months = {
    b1: totals.b1 / monthly,
    b2: totals.b2 / monthly,
    b3: totals.b3 / monthly,
  }
  const targets = {
    b1: monthly * rules.incomeMonths,
    b2: monthly * rules.stabilityMonths,
    b2Floor: monthly * rules.stabilityFloorMonths,
  }

  const market = assessGrowthMarket(base.byBucket.b3.filter(fund => !fund.isOther), rules.goodMarketMaxBelowAthPct)
  const schedule = refillSchedule(goal, planDate)
  // "Mark done" lines (RefillLog): has this year's Income refill been done, and when was the last Stability step?
  const logged = (refillLog || []).map(e => ({ ...e, date: validDate(e.at) })).filter(e => e.date && e.date <= planDate)
  const lastTo = to => logged.filter(e => (e.ops || []).some(o => o.to === to)).sort((a, b) => b.date - a.date)[0] || null
  const incomeDone = lastTo('b1')
  const stabilityDone = lastTo('b2')
  const stabilityFirst = logged.filter(e => (e.ops || []).some(o => o.from === 'b3' && o.to === 'b2' && (Number(o.amount) || 0) >= monthly * rules.stabilityStepMonths * 0.9))
    .sort((a, b) => b.date - a.date)[0] || null

  // What the plan may sell: mutual funds only. Stability: the funds that are mostly debt, least equity first.
  // Growth: the funds that are mostly equity (or gold), most equity first.
  const stabilitySources = base.allFunds.filter(fund => fund.role === 'stability').sort((a, b) =>
    (a.equityPercent ?? 100) - (b.equityPercent ?? 100) || b.goalValue - a.goalValue,
  )
  const growthSources = base.allFunds.filter(fund => fund.role === 'growth').sort((a, b) =>
    (b.equityPercent ?? 0) - (a.equityPercent ?? 0) || b.goalValue - a.goalValue,
  )
  // Stability money that can pay Income: the debt part of those funds (EPF / PPF / NPS, FDs and the debt inside
  // equity-heavy funds can't).
  const sellableB2 = () => stabilitySources.reduce((sum, fund) => {
    const left = Math.max(0, fund.goalUnits - (committedUnits[fund.key] || 0))
    return sum + left * fund.currentNav * (fund.shares.b2 || 0)
  }, 0)
  const sellableB3 = () => growthSources.reduce((sum, fund) => sum + Math.max(0, fund.goalUnits - (committedUnits[fund.key] || 0)) * fund.currentNav, 0)
  // Safe money the plan can't switch, but that can pay when nothing else can: FDs, bonds, EPF / PPF / NPS.
  const otherSafe = base.allFunds.filter(fund => fund.isOther && !fund.isStock && (fund.shares?.b2 || 0) > 0)

  const committedUnits = {}
  const operations = []
  const warnings = []
  const annualExpense = monthly * 12
  const withdrawalRate = base.totalClassified > 0 ? annualExpense / base.totalClassified : 0
  const common = {
    ...base,
    unitTotals: base.totals,
    totals,
    rules,
    months,
    refillTargets: targets,
    market,
    schedule,
    withdrawalRate,
    corpusYears: annualExpense > 0 ? base.totalClassified / annualExpense : null,
  }
  if (base.totals.unclassified > 1) warnings.push({ code: 'unclassified', count: base.byBucket.unclassified.length })

  // ── Before retirement (last 5 years): build the buckets in small quarterly steps ──
  // Target at retirement: Income 2 years + Stability 5 years of retirement-year
  // expenses. Each quarter moves (what is still missing) / (quarters left), only
  // in a good market, so even a late starter never moves a big share in one go.
  const yearsLeft = schedule.yearsToRetirement
  if (!schedule.retired && yearsLeft !== null && yearsLeft <= rules.buildYears) {
    const b1Gap = Math.max(0, targets.b1 - totals.b1)
    const freeB1 = Math.max(0, totals.b1 - targets.b1)   // cash above Income's 2 years: it fills Stability, no sale needed
    const b2Gap = Math.max(0, targets.b2 - totals.b2 - freeB1)
    const safeTarget = targets.b1 + targets.b2
    const safeNow = Math.min(totals.b1, targets.b1) + Math.min(totals.b2, targets.b2)
    const gap = b1Gap + b2Gap
    const quartersLeft = Math.max(1, Math.ceil(yearsLeft * 4 - 1e-9))
    const stepAmount = gap / quartersLeft
    const quarterStart = new Date(planDate.getFullYear(), Math.floor(planDate.getMonth() / 3) * 3, 1)
    const nextQuarter = new Date(quarterStart.getFullYear(), quarterStart.getMonth() + 3, 1)
    const lastMove = validDate(lastBucketMoveDate)
    const markedThisQuarter = logged.some(e => e.date >= quarterStart) // "Mark done" also counts (before the CAS import shows the switch)
    const doneThisQuarter = (!!lastMove && lastMove >= quarterStart && lastMove <= planDate) || markedThisQuarter

    let status
    if (gap <= monthly * 0.5) status = 'built'
    else if (doneThisQuarter) status = 'step-done'
    else if (market.status !== 'good') status = 'building-wait'
    else status = 'building'

    if (status === 'building') {
      let b1Add = 0, b2Add = 0
      if (yearsLeft > rules.incomeBuildYears) {
        // Stability first (it earns more than liquid funds); Income is built in the last 2 years.
        b2Add = Math.min(stepAmount, b2Gap)
        b1Add = Math.min(stepAmount - b2Add, b1Gap)
      } else {
        b1Add = gap > 0 ? stepAmount * b1Gap / gap : 0
        b2Add = stepAmount - b1Add
      }
      let buildShort = 0
      for (const [to, amount] of [['b2', b2Add], ['b1', b1Add]]) {
        if (amount < 1000) continue
        const result = sellForNet(want => sellGrowth(growthSources, want, committedUnits, rules.goodMarketMaxBelowAthPct), amount, to, committedUnits)
        if (result.fundedAmount > 1) operations.push(operation(`build-b3-to-${to}`, 'b3', to, result, 'build-step'))
        if (result.shortfall > 1) buildShort += result.shortfall
      }
      if (buildShort > 1) warnings.push({ code: 'growth-short-build', amount: buildShort })
    }
    if (status !== 'built' && market.status === 'unknown' && growthSources.length) warnings.push({ code: 'market-unknown' })
    // No withdrawal-rate warning yet: the corpus is still growing until retirement.

    const after = { ...totals }
    for (const op of operations) for (const b of BUCKETS) after[b] += op.effect[b]
    return {
      ...common,
      status,
      hasWork: operations.length > 0,
      nextCheckDate: nextQuarter,
      operations,
      warnings,
      after,
      b1Shortfall: 0,
      build: { safeTarget, safeNow, gap, quartersLeft, stepAmount, nextQuarter, doneThisQuarter, lastMove },
      sellable: { b2: sellableB2(), b3: sellableB3() },
    }
  }

  // More than 5 years away: no bucket moves yet (the page shows the glide-path preview).
  if (!schedule.retired) {
    return {
      ...common,
      status: 'not-started',
      hasWork: false,
      nextCheckDate: null,
      operations: [],
      warnings,
      after: { ...totals },
      b1Shortfall: 0,
    }
  }

  const now = { ...totals } // the buckets as the steps go
  const apply = op => { operations.push(op); for (const b of BUCKETS) now[b] += op.effect[b] }
  const b1Gap = Math.max(0, targets.b1 - totals.b1)
  const b1Need = () => Math.max(0, targets.b1 - now.b1)

  if (market.status === 'good') {
    // 1. Stability already above 5 years: its extra goes to income first, from funds that can be sold, as long as
    //    what can be sold still holds 2 years (EPF / PPF / FDs can't pay Income in the next fall).
    const surplus = Math.max(0, Math.min(now.b2 - targets.b2, sellableB2() - targets.b2Floor))
    if (b1Need() > minMove && surplus > minMove) {
      const result = sell(stabilitySources, Math.min(b1Need(), surplus), committedUnits)
      if (result.fundedAmount > 1) apply(operation('b2-to-b1', 'b2', 'b1', result, 'stability-surplus'))
    }
    // 2. Growth refills income directly.
    if (b1Need() > minMove) {
      const result = sellGrowth(growthSources, b1Need(), committedUnits, rules.goodMarketMaxBelowAthPct)
      if (result.fundedAmount > 1) apply(operation('b3-to-b1', 'b3', 'b1', result, 'good-market'))
    }
    // 3. Growth tops stability back up to 5 years.
    // cash above Income's 2 years fills Stability first (the card says so): growth is sold only for the rest
    const b2Gap = Math.max(0, targets.b2 - now.b2 - Math.max(0, now.b1 - targets.b1))
    // A big gap is filled in two steps a month apart, so one bad week can't catch the whole amount.
    const bigGap = b2Gap > monthly * rules.stabilityStepMonths
    const sinceStep = stabilityDone ? (planDate - stabilityDone.date) / DAY_MS : null
    const waitStep = bigGap && sinceStep !== null && sinceStep < rules.stabilityStepGapDays
    // the first of the two steps was done recently (a real first step, not a small top-up): finish it
    const sinceFirst = stabilityFirst ? (planDate - stabilityFirst.date) / DAY_MS : null
    const secondStep = sinceFirst !== null && sinceFirst >= rules.stabilityStepGapDays && sinceFirst <= 180
    const stepAmount = bigGap && !secondStep ? Math.max(monthly * rules.stabilityStepMonths, b2Gap / 2) : b2Gap
    if (waitStep) warnings.push({ code: 'stability-step-wait', amount: b2Gap, nextDate: new Date(stabilityDone.date.getTime() + rules.stabilityStepGapDays * DAY_MS) })
    if (b2Gap > minMove && !waitStep) {
      const result = sellForNet(want => sellGrowth(growthSources, want, committedUnits, rules.goodMarketMaxBelowAthPct), Math.min(b2Gap, stepAmount), 'b2', committedUnits)
      if (result.fundedAmount > 1) apply(operation('b3-to-b2', 'b3', 'b2', result, 'good-market'))
      if (result.shortfall > minMove) warnings.push({ code: 'growth-short-stability', amount: result.shortfall })
    }
  }

  // Down market, no all-time-high data, or growth not enough: stability pays income, but never below its floor
  // while Income holds a year. Growth is not sold.
  if (b1Need() > minMove) {
    const reason = market.status === 'good' ? 'growth-short' : market.status === 'unknown' ? 'market-unknown' : 'down-market'
    let fromStability = sell(stabilitySources, Math.min(b1Need(), Math.max(0, Math.min(sellableB2(), now.b2 - targets.b2Floor))), committedUnits)
    // Income would still hold less than 1 year: Stability pays more, below its 2 years (that is what it is for).
    const yearShort = () => Math.max(0, monthly * rules.lateStartIncomeMonths - (now.b1 + fromStability.fundedAmount))
    let wentBelow = false
    if (yearShort() > minMove && sellableB2() > 1) {
      const more = sell(stabilitySources, Math.min(yearShort(), sellableB2()), committedUnits)
      wentBelow = more.fundedAmount > 1
      fromStability = fromStability.fundedAmount > 1 ? merge(fromStability, more) : more
    }
    const b2Before = now.b2
    if (fromStability.fundedAmount > 1) apply(operation('b2-to-b1-down', 'b2', 'b1', fromStability, reason))
    const belowFloor = wentBelow ? Math.max(0, Math.min(b2Before, targets.b2Floor) - now.b2) : 0
    if (belowFloor > 1) warnings.push({ code: 'below-floor', amount: belowFloor })
    // Still under 1 year, nothing left to switch: name the safe money that can pay, rather than sell growth in a fall.
    const lateNeed = Math.min(b1Need(), Math.max(0, monthly * rules.lateStartIncomeMonths - now.b1))
    const safeLeft = otherSafe.reduce((sum, fund) => sum + fund.goalValue, 0)
    if (lateNeed > minMove && safeLeft > minMove) {
      warnings.push({ code: 'use-safe-money', amount: Math.min(lateNeed, safeLeft), sources: otherSafe.map(fund => ({ name: fund.fundName, value: fund.goalValue, locked: !!fund.locked, investmentId: fund.investmentId })) })
    } else if (lateNeed > minMove && growthSources.length && market.status !== 'good') {
      // A late starter: no safe money at all. Sell just enough growth for 1 year of expenses, funds above cost first.
      const result = sellGrowth(growthSources, lateNeed, committedUnits, rules.goodMarketMaxBelowAthPct, { allowLoss: true })
      if (result.fundedAmount > 1) {
        const atLoss = result.allocations.filter(a => !aboveCost(a)).reduce((sum, a) => sum + a.amount, 0)
        apply(operation('b3-to-b1-late', 'b3', 'b1', result, 'late-start'))
        warnings.push({ code: 'late-start', amount: result.fundedAmount, atLoss, remaining: b1Need() + Math.max(0, targets.b2 - now.b2) })
      }
    }
    if (b1Need() > minMove && !warnings.some(w => w.code === 'late-start' || w.code === 'use-safe-money')) {
      warnings.push({ code: market.status === 'good' ? 'growth-short' : 'stability-floor', amount: b1Need() })
    }
  }

  if (market.status === 'unknown' && growthSources.length) warnings.push({ code: 'market-unknown' })
  const safeRate = getSWR(goal?.retirementAge).rate
  if (withdrawalRate > safeRate + rules.highWithdrawalMargin) warnings.push({ code: 'high-withdrawal', rate: withdrawalRate, safe: safeRate })

  // When is the refill due?
  let status
  const daysSinceRefillDate = schedule.lastDate ? (planDate.getTime() - schedule.lastDate.getTime()) / DAY_MS : null
  const b1Low = months.b1 <= rules.earlyRefillMonths
  const doneThisYear = !!incomeDone && !!schedule.lastDate && incomeDone.date >= new Date(schedule.lastDate.getTime() - rules.refillWindowDays * DAY_MS)
  const inWindow = daysSinceRefillDate !== null && daysSinceRefillDate <= rules.refillWindowDays && !doneThisYear
  const hasWork = operations.length > 0
  // Stability was used in a crash and the market is back near its high: refill Stability from Growth now,
  // don't wait for the yearly date (the next crash may come before it). Only for a real gap, 6+ months of expenses.
  const stabilityTopUp = operations.find(op => op.id === 'b3-to-b2')
  // A refill marked done in the last 30 days: the balances change only after the next CAS import, so don't ask again.
  const recent = e => !!e && (planDate - e.date) / DAY_MS < rules.stabilityStepGapDays
  const waitingForImport = recent(incomeDone) || recent(stabilityDone)
  const stabilityDue = market.status === 'good' && !!stabilityTopUp && stabilityTopUp.fundedAmount >= monthly * rules.stabilityRefillMonths && !recent(stabilityDone)
  if (!hasWork && b1Gap <= monthly * 0.5) {
    status = 'ok'
  } else if (((b1Low || inWindow) && !recent(incomeDone)) || stabilityDue) {
    status = 'due'
  } else {
    // Includes a stability-only top-up while income is full: shown on request.
    status = 'not-due'
  }

  // Rough date when B1 reaches the early-refill level, at today's spending.
  const monthsUntilLow = Math.max(0, months.b1 - rules.earlyRefillMonths)
  const lowDate = new Date(planDate.getTime() + monthsUntilLow * 30.44 * DAY_MS)
  const nextCheckDate = schedule.nextDate && schedule.nextDate < lowDate ? schedule.nextDate : lowDate

  return {
    ...common,
    status,
    sellable: { b2: sellableB2(), b3: sellableB3() },
    incomeRefilledOn: incomeDone?.date || null,
    waitingForImport,
    stabilityRefilledOn: stabilityDone?.date || null,
    hasWork,
    nextCheckDate,
    operations,
    warnings,
    after: { ...now },
    b1Shortfall: b1Need(),
  }
}
