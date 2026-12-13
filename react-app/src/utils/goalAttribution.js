/**
 * Goal attribution: which part of each shared investment belongs to which goal.
 *
 * A portfolio (or stock portfolio, or other investment) can be linked to several goals, e.g. 50% to a
 * home purchase next year and 50% to retirement in 20 years. Splitting every fund 50/50 makes each goal
 * look exactly like the whole portfolio, so the near goal is told "move to debt" even when the portfolio
 * already holds more than enough debt for it (and the move would push the portfolio away from what the
 * two goals need together).
 *
 * Here each goal still gets the same AMOUNT (its allocation % of the investment), but the safe money is
 * given to the goals that need it most first: goals with the lowest target equity (nearest date, goals
 * already due) take the debt-like holdings first, goals far away take the equity. So a goal is only told
 * to move money when the investment as a whole really lacks it.
 */

import { getGoalAllocation, spendsOverYears } from '../data/glidePath'

const EQUITY_CATS = new Set(['Equity', 'ELSS', 'Index'])
const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000

/** Target equity share (0..1) a goal's money should have today. Goals due now / Emergency Fund: 0. A retirement
 *  goal keeps its mix after its date too (the money must last for decades; its buckets then decide), the same as
 *  the pool treats it (utils/goalPool.js goalWant), so a retired person's emergency fund keeps the safe money. */
export function goalTargetEquity(goal, now = new Date()) {
  if (!goal?.targetDate) return null
  const yearsLeft = (new Date(goal.targetDate) - now) / YEAR_MS
  if (goal.goalType === 'Emergency Fund') return 0
  if (goal.goalType === 'Retirement') return (getGoalAllocation(goal, Math.max(0, yearsLeft)).equity || 0) / 100
  if (!(yearsLeft > 0 || (spendsOverYears(goal) && yearsLeft > -1))) return 0
  return (getGoalAllocation(goal, yearsLeft).equity || 0) / 100
}

/** attributeGoals for a family's active goals with the app's glide path targets. Goals that want the same mix
 *  take the safe money in the pool's order: the emergency fund first, then the nearest date. */
export function attributeFamilyGoals({ goals, mappings, mfHoldings, stockHoldings, otherInvList, allocMap, now = new Date() }) {
  const rankOf = (g) => (g.goalType === 'Emergency Fund' ? -Infinity : new Date(g.targetDate).getTime() || 0)
  return attributeGoals({ goals, targetOf: (g) => goalTargetEquity(g, now), rankOf, mappings, mfHoldings, stockHoldings, otherInvList, allocMap })
}

/** Share of a mutual fund holding that is equity (0..1), from the fund's breakdown or its category. */
const GOLD_RX = /gold|silver|\bsgb\b|sovereign/i
/** Gold / silver are not safe money: for goals they count with equity as "growth" money (they can fall 20-30%). */
export function isGoldHolding(h) { return GOLD_RX.test(`${h?.category || ''} ${h?.fundName || ''} ${h?.schemeName || ''} ${h?.investmentType || ''} ${h?.investmentCategory || ''}`) }
export function riskFraction(h, allocMap) {
  if (isGoldHolding(h)) return 1
  const detailed = allocMap?.[h.schemeCode || h.fundCode]
  if (detailed) return Math.max(0, Math.min(1, ((Number(detailed.Equity) || 0) + (Number(detailed.Gold) || 0) + (Number(detailed.Commodities) || 0)) / 100))
  return equityFraction(h, allocMap)
}
export function equityFraction(h, allocMap) {
  const detailed = allocMap?.[h.schemeCode || h.fundCode]
  if (detailed) return Math.max(0, Math.min(1, (Number(detailed.Equity) || 0) / 100))
  if (EQUITY_CATS.has(h.category)) return 1
  if (h.category === 'Hybrid') return 0.65
  if (h.category === 'Multi-Asset') return 0.5
  return 0
}

/**
 * @param goals       [{ goalId, ... }] the goals that take part (active ones)
 * @param targetOf    goal => target equity share 0..1 (null/undefined = no target: served last)
 * @param rankOf      goal => order among goals with the same target (lower first); optional
 * @param mappings    [{ goalId, portfolioId, allocationPct }]
 * @returns { [goalId]: { total, equity, items: [{ kind, portfolioId, key, holding, value, eq, fraction }] } }
 *          `fraction` = part of that holding (units / value) that belongs to the goal.
 */
export function attributeGoals({ goals, targetOf, rankOf, mappings, mfHoldings, stockHoldings, otherInvList, allocMap }) {
  const out = {}
  const goalIds = new Set((goals || []).map((g) => g.goalId))
  ;(goals || []).forEach((g) => { out[g.goalId] = { total: 0, equity: 0, items: [] } })
  const tgt = {}
  ;(goals || []).forEach((g) => { const t = targetOf ? targetOf(g) : null; tgt[g.goalId] = t === null || t === undefined || !Number.isFinite(t) ? 1 : Math.max(0, Math.min(1, t)) })
  // among goals that want the same mix: who takes the safe money first (lower = earlier); none given: the larger share
  const rank = {}
  ;(goals || []).forEach((g) => { rank[g.goalId] = rankOf ? rankOf(g) : 0 })
  const byRank = (a, b) => (rank[a] === rank[b] ? 0 : rank[a] < rank[b] ? -1 : 1)

  // group the links by investment
  const bySource = {}
  ;(mappings || []).forEach((m) => {
    if (!goalIds.has(m.goalId)) return
    const pct = Math.max(0, Number(m.allocationPct) || 0)
    if (!pct) return
    ;(bySource[m.portfolioId] = bySource[m.portfolioId] || []).push({ goalId: m.goalId, share: pct / 100 })
  })

  // the holdings of each investment, each with its value and equity share
  const sources = Object.keys(bySource).map((pid) => {
    let items = (mfHoldings || []).filter((h) => h.portfolioId === pid && Number(h.units) > 0)
      .map((h) => ({ kind: 'mf', key: `${pid}::${h.schemeCode || h.fundCode}`, holding: h, value: Number(h.currentValue) || 0, eq: riskFraction(h, allocMap) }))
    if (!items.length) {
      items = (stockHoldings || []).filter((h) => h.portfolioId === pid && Number(h.quantity) > 0)
        .map((h) => ({ kind: 'stock', key: `${pid}::${h.symbol}`, holding: h, value: Number(h.currentValue) || 0, eq: 1 }))
    }
    if (!items.length) {
      const inv = (otherInvList || []).find((i) => i.investmentId === pid)
      if (inv) items = [{ kind: 'other', key: `${pid}::other`, holding: inv, value: Number(inv.currentValue) || 0, eq: inv.investmentCategory === 'Equity' || isGoldHolding(inv) ? 1 : 0 }]
    }
    items = items.filter((it) => it.value > 0)
    const totalValue = items.reduce((s, it) => s + it.value, 0)
    const shareSum = bySource[pid].reduce((s, l) => s + l.share, 0)
    return { pid, items, totalValue, scale: shareSum > 1 ? 1 / shareSum : 1 }   // links adding up to more than 100%: scale down
  }).filter((x) => x.items.length)
  // A goal's safe money is counted across all it holds: its EPF / PPF / NPS, FDs and cash are debt too, so a portfolio
  // gives it only the debt it still misses (the same as the money for goals shares it: utils/goalPool.js). Deposits and
  // shares are split first, then the mutual fund portfolios.
  const allOf = {}, debtAll = {}
  for (const x of sources) for (const l of bySource[x.pid]) allOf[l.goalId] = (allOf[l.goalId] || 0) + x.totalValue * l.share * x.scale
  const kindRank = (x) => (x.items[0].kind === 'other' ? 0 : x.items[0].kind === 'stock' ? 1 : 2)
  sources.sort((a, b) => kindRank(a) - kindRank(b))

  sources.forEach(({ pid, items, totalValue, scale }) => {
    const left = items.map((it) => it.value)            // value of each holding not yet given to a goal
    // most cautious goal first (lowest target equity); ties: the larger share first, then id for stability
    const links = bySource[pid].slice().sort((a, b) => (tgt[a.goalId] - tgt[b.goalId]) || byRank(a.goalId, b.goalId) || (b.share - a.share) || String(a.goalId).localeCompare(String(b.goalId)))

    // holdings grouped by equity share: inside a group a goal takes the same slice of every fund,
    // so two goals sharing a portfolio both hold a part of each equity fund (not one fund each)
    const eqLevels = [...new Set(items.map((it) => Math.round(it.eq * 1000) / 1000))].sort((a, b) => a - b)
    const groups = eqLevels.map((lv) => items.map((_, i) => i).filter((i) => Math.round(items[i].eq * 1000) / 1000 === lv))

    links.forEach((l) => {
      const budget = totalValue * l.share * scale
      const g = out[l.goalId]
      let taken = 0, debtGot = 0
      const take = (i, x) => {
        if (x <= 1e-9) return
        left[i] -= x; taken += x; debtGot += x * (1 - items[i].eq)
        const ex = g.items.find((y) => y.key === items[i].key)
        if (ex) { ex.value += x; ex.fraction = ex.value / items[i].value } else g.items.push({ kind: items[i].kind, portfolioId: pid, key: items[i].key, holding: items[i].holding, value: x, eq: items[i].eq, fraction: x / items[i].value })
      }
      // take `amount` from one group, in proportion to what is left of each fund in it
      const takeGroup = (grp, amount) => {
        const avail = grp.reduce((t, i) => t + left[i], 0)
        if (avail <= 1e-9 || amount <= 1e-9) return
        const x = Math.min(amount, avail)
        grp.forEach((i) => take(i, (left[i] / avail) * x))
      }
      // 1) the debt it still needs (of all its money, less the debt it already holds elsewhere), most debt-like first
      const wantDebt = Math.min(budget, Math.max(0, (allOf[l.goalId] || 0) * (1 - tgt[l.goalId]) - (debtAll[l.goalId] || 0)))
      for (const grp of groups) {
        const need = wantDebt - debtGot, room = budget - taken
        if (need <= 1e-6 || room <= 1e-6) break
        const d = 1 - items[grp[0]].eq
        if (d <= 1e-9) break
        takeGroup(grp, Math.min(need / d, room))
      }
      // 2) the rest of its amount from the equity-type funds (half or more in equity) together, in proportion,
      //    so a flexi cap with some foreign / cash is not left for last; then anything still missing, equity-rich first
      takeGroup(items.map((_, i) => i).filter((i) => items[i].eq >= 0.5), budget - taken)
      for (const grp of groups.slice().reverse()) {
        const room = budget - taken
        if (room <= 1e-6) break
        takeGroup(grp, room)
      }
      g.total += taken
      g.equity += taken - debtGot
      debtAll[l.goalId] = (debtAll[l.goalId] || 0) + debtGot
    })
  })
  return out
}
