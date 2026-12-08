// Rebalance suggestions for one portfolio, as plain data (the phone's Rebalance screen draws them).
// Same rules as the three sections of MFRebalanceDialog (laptop): change SIPs, add a lump sum, sell and buy.
// Suggestions only: nothing is recorded.

const pctOf = (h, totalValue) => (totalValue > 0 ? (h.currentValue / totalValue) * 100 : 0)
const thresholdOf = (portfolio) => (portfolio.rebalanceThreshold || 0.05) * 100
const targetsState = (holdings) => {
  const hasTargets = holdings.some((h) => h.targetAllocationPct > 0)
  const hasExit = holdings.some((h) => h.targetAllocationPct === 0 && h.units > 0)
  return { hasTargets, hasExit }
}

/** Change SIPs: overweight drifted funds get ₹0, underweight drifted funds share the SIP by their gap, others keep the normal SIP. */
export function planSIP(portfolio, holdings, totalValue) {
  const sipTarget = portfolio.sipTarget || 0
  const threshold = thresholdOf(portfolio)
  const { hasTargets, hasExit } = targetsState(holdings)
  if (!hasTargets) return { status: hasExit ? 'exitOnly' : 'noTargets', threshold }
  if (sipTarget <= 0) return { status: 'noSipTarget', threshold }
  const activeTargetSum = holdings.filter((h) => h.targetAllocationPct > 0 && !h.sipRestricted).reduce((s, h) => s + h.targetAllocationPct, 0)
  const all = holdings.filter((h) => h.targetAllocationPct > 0).map((h) => {
    const currentPct = pctOf(h, totalValue)
    const target = h.targetAllocationPct
    const drifted = Math.abs(currentPct - target) > threshold
    const gap = (target / 100) * totalValue - h.currentValue
    const normalSIP = h.sipRestricted ? 0 : activeTargetSum > 0 ? (target / activeTargetSum) * sipTarget : 0
    return { h, currentPct, target, drifted, gap, normalSIP, blockedShare: (target / 100) * sipTarget }
  })
  const under = all.filter((x) => x.drifted && x.gap > 0 && !x.h.sipRestricted)
  const totalGap = under.reduce((s, x) => s + x.gap, 0)
  const pool = all.filter((x) => !x.h.sipRestricted).reduce((s, x) => s + x.normalSIP, 0)
  let rows = all.map((x) => ({
    ...x,
    suggestedSIP: x.h.sipRestricted ? 0 : x.drifted && x.gap > 0 && totalGap > 0 ? (x.gap / totalGap) * pool : x.drifted && x.gap <= 0 ? 0 : x.normalSIP,
  }))
  if (!rows.some((x) => x.drifted)) return { status: 'balanced', threshold }
  // no short fund can take SIP (none, or its SIP is stopped): the money freed from overweight funds goes to the funds on
  // target; with none of those either, changing SIPs can't fix it
  if (!under.length) {
    const freed = rows.filter((x) => x.drifted && x.gap <= 0 && !x.h.sipRestricted).reduce((t, x) => t + x.normalSIP, 0)
    const takers = rows.filter((x) => !x.drifted && !x.h.sipRestricted)
    const tSum = takers.reduce((t, x) => t + x.target, 0)
    if (!takers.length || tSum <= 0) return { status: 'noTakers', threshold }
    rows = rows.map((x) => (takers.includes(x) ? { ...x, suggestedSIP: x.normalSIP + (x.target / tSum) * freed } : x))
  }
  const blocked = rows.filter((x) => x.h.sipRestricted)
  return { status: 'ok', threshold, sipTarget, rows, total: rows.reduce((s, x) => s + x.suggestedSIP, 0), blocked, blockedAmount: blocked.reduce((s, x) => s + x.blockedShare, 0) }
}

/** Lump sum: the amount that brings every fund to its target (or the amount typed / the portfolio's lump sum target), split by shortfall. */
export function planLumpsum(portfolio, holdings, totalValue, typed) {
  const { hasTargets, hasExit } = targetsState(holdings)
  if (!hasTargets) return { status: hasExit ? 'exitOnly' : 'noTargets' }
  const funds = holdings.filter((h) => h.targetAllocationPct > 0).map((h) => ({ h, currentPct: pctOf(h, totalValue), target: h.targetAllocationPct }))
  let maxNewTotal = totalValue
  if (totalValue > 0) funds.forEach((x) => { if (x.target > 0) maxNewTotal = Math.max(maxNewTotal, x.h.currentValue / (x.target / 100)) })
  const suggested = totalValue > 0 && funds.length && maxNewTotal - totalValue > 0 ? Math.ceil((maxNewTotal - totalValue) / 100) * 100 : 0
  const amount = Number(typed) || portfolio.lumpsumTarget || suggested
  const newTotal = amount > 0 ? totalValue + amount : totalValue
  let all = funds.map((x) => {
    if (x.h.lumpsumRestricted) return { ...x, invest: 0, shortfall: 0, isOverweight: false }
    return { ...x, shortfall: Math.max(0, (x.target / 100) * newTotal - x.h.currentValue), isOverweight: x.h.currentValue > (x.target / 100) * totalValue }
  })
  const totalShortfall = all.reduce((s, x) => s + x.shortfall, 0)
  all = all.map((x) => {
    if (x.h.lumpsumRestricted) return x
    const invest = amount <= 0 ? 0 : totalShortfall > 0 ? (amount >= totalShortfall ? x.shortfall : (x.shortfall / totalShortfall) * amount) : 0
    return { ...x, invest }
  })
  const activeTargetSum = all.filter((x) => !x.h.lumpsumRestricted).reduce((s, x) => s + x.target, 0)
  if (totalShortfall > 0 && amount > totalShortfall) {
    const extra = amount - totalShortfall
    all = all.map((x) => (x.h.lumpsumRestricted ? x : { ...x, invest: x.invest + (activeTargetSum > 0 ? (x.target / activeTargetSum) * extra : 0) }))
  } else if (totalShortfall === 0 && amount > 0) {
    all = all.map((x) => (x.h.lumpsumRestricted ? x : { ...x, invest: activeTargetSum > 0 ? (x.target / activeTargetSum) * amount : 0 }))
  }
  const invested = all.reduce((s, x) => s + x.invest, 0)
  const actualTotal = totalValue + invested
  const rows = all.map((x) => ({ ...x, newPct: actualTotal > 0 ? ((x.h.currentValue + (x.invest || 0)) / actualTotal) * 100 : 0 }))
  const custom = Number(typed)
  return { status: 'ok', suggested, amount, rows, total: invested, blocked: rows.filter((x) => x.h.lumpsumRestricted), isPartial: custom > 0 && suggested > 0 && custom < suggested }
}

/** Sell and buy: move money from overweight funds (and funds with a 0% target: exit) to underweight ones. */
export function planBuySell(portfolio, holdings, totalValue) {
  const threshold = thresholdOf(portfolio)
  const { hasTargets, hasExit } = targetsState(holdings)
  if (!hasTargets && !hasExit) return { status: 'noTargets', threshold }
  const all = holdings.filter((h) => h.targetAllocationPct > 0 || h.units > 0).map((h) => {
    const isExit = h.targetAllocationPct === 0 && h.units > 0
    const currentPct = pctOf(h, totalValue)
    return { h, isExit, currentPct, isBlocked: h.lumpsumRestricted && !isExit && currentPct < h.targetAllocationPct }
  })
  const blockedSum = all.filter((x) => x.isBlocked).reduce((s, x) => s + x.currentPct, 0)
  const activeTargetSum = all.filter((x) => !x.isBlocked && !x.isExit && x.h.targetAllocationPct > 0).reduce((s, x) => s + x.h.targetAllocationPct, 0)
  const rescale = activeTargetSum > 0 ? Math.max(0, 100 - blockedSum) / activeTargetSum : 1
  const raw = all.map((x) => {
    const target = x.isBlocked ? x.currentPct : x.h.targetAllocationPct * rescale
    const drifted = x.isExit || Math.abs(x.currentPct - target) > threshold
    const amount = drifted ? (target / 100) * totalValue - x.h.currentValue : 0
    return { ...x, target, amount }
  })
  const rows = raw.filter((x) => Math.abs(x.amount) >= 500 || (x.isBlocked && x.amount > 500)).sort((a, b) => a.amount - b.amount)
  if (!rows.length) return { status: 'balanced', threshold }
  const blocked = raw.filter((x) => x.isBlocked)
  const rescaled = blocked.length ? raw.filter((x) => !x.isBlocked && !x.isExit && x.h.targetAllocationPct > 0).map((x) => `${x.h.targetAllocationPct.toFixed(0)}%→${x.target.toFixed(1)}%`).join(', ') : ''
  return { status: 'ok', threshold, rows, blocked, rescaled }
}
