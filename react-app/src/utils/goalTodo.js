import { monthlyContribution } from './portfolioSip'
import { isClosedPortfolio } from './mfClosed'
/**
 * "To do this month" for the Goals page: one list of exact steps (withdraw / SIP / buy / sell), worked out
 * from the goals plan (buildGoalPlan, pool mode) and the one family plan (familyPlan). Nothing to enter:
 * the person only follows the steps.
 *
 *   ready   a goal's date has come: withdraw its money (units per fund), then Withdrawn / More time / Not needed
 *   short   ("Add money") the goals together are short: one amount once, or a SIP increase (or, for the emergency
 *           fund, moving part of the running equity SIPs into a debt fund for a year). The new money goes to the KIND that is
 *           missing for all goals together (allGoalsToday): into a debt / liquid fund you hold while debt is short
 *           (an emergency fund or a near goal without safe money), the rest into equity funds, split by the
 *           portfolio's own fund targets
 *   cash    idle cash into equity funds (from the family plan)
 *   switch  last resort, sell units of one fund and buy another in the same portfolio (from the family plan)
 *   refill  (optional, good market only) fill a short emergency fund now from equity funds instead of month by month
 *
 * banner   only when today's SIPs and investments cannot reach the goals: the extra SIP the goals need
 */
import { splitSip } from './goalPlan'
import { allGoalsToday } from './familyRoad'
import { marketOf } from './needMoney'

const isLocked = (h) => /elss/i.test(h?.category || '') || /\b(elss|tax ?saver)\b/i.test(h?.fundName || '')
const fkey = (h) => `${h?.portfolioId}::${h?.schemeCode || h?.fundCode || h?.fundName}`
const navOf = (h) => Number(h.currentNav) || ((Number(h.currentValue) || 0) / (Number(h.units) || 1)) || 0

/** The portfolio a short goal should add money to: the MF portfolio it already uses most, else one owned by
 *  the goal's member, else the biggest included one. */
function portfolioFor(p, { mfHoldings, poolItems, mfPortfolios }) {
  const byP = {}
  for (const it of p.att?.items || []) if (it.kind === 'mf') byP[it.portfolioId] = (byP[it.portfolioId] || 0) + it.value
  const used = Object.entries(byP).sort((a, b) => b[1] - a[1])[0]
  if (used) return used[0]
  // never a closed portfolio (everything sold): it would ask to buy back into sold funds. New ones with planned funds stay.
  const mf = (poolItems || []).filter((i) => i.type === 'MF' && i.included && (mfHoldings || []).some((h) => h.portfolioId === i.id)
    && !isClosedPortfolio((mfPortfolios || []).find((p) => p.portfolioId === i.id), mfHoldings))
  const who = String(p.goal.familyMemberName || '').trim().toLowerCase()
  const own = mf.filter((i) => who && String(i.owner || '').trim().toLowerCase() === who).sort((a, b) => b.value - a.value)[0]
  return (own || mf.sort((a, b) => b.value - a.value)[0])?.id || null
}

/**
 * How much of each goal's extra equity this month's family switches to safe funds already fix (₹ per goalId):
 * the new safe money goes to the Emergency Fund first, then to the nearest goals, each up to its extra equity.
 */
export function coveredBySwitches(plans, steps) {
  let left = (steps || []).filter((x) => x.t === 'switch' && x.toSafe).reduce((t, x) => t + (Number(x.total) || 0), 0)
  const out = {}
  if (!(left > 0)) return out
  const isEF = (p) => p.goal?.goalType === 'Emergency Fund'
  const order = (plans || []).filter((p) => p.has > 0 && p.eqNow != null && p.state !== 'due' && !p.bucketMode)
    .sort((a, b) => (isEF(b) - isEF(a)) || ((a.years ?? 99) - (b.years ?? 99)))
  for (const p of order) {
    if (left <= 0) break
    const extra = Math.max(0, ((p.eqNow - (p.eqTarget || 0)) / 100) * p.has)
    const c = Math.min(left, extra)
    if (c > 0) { out[p.goal.goalId] = c; left -= c }
  }
  return out
}

/** ₹ of a goal's extra equity that this month's family switch already moves to safe money (0 when there is none, or
 *  it is under ₹25,000). Used to say "the switch makes this goal safer" where its own step would have been. */
export function switchCovers(todo, p) {
  if (!p?.goal || p.isRet || p.state === 'due' || !(p.years > 0)) return 0
  const c = Number(todo?.covered?.[p.goal.goalId]) || 0
  return c >= 25000 ? c : 0
}

/** Add money from the goals' own numbers only (no whole data to check it on): what the short goals miss, and their SIPs. */
function ownGaps(plans) {
  const short = (plans || []).filter((p) => p.state === 'short' && -p.gap >= 1000 && p.years > 0)
  if (!short.length) return null
  const parts = short.map((p) => ({ p, goal: p.goal, gap: -p.gap }))
  const sip = short.reduce((t, p) => t + Math.max(0, Math.ceil((p.addSip || 0) / 100) * 100), 0)
  // sipDebt null: the monthly money is split like the one-time money
  return { lump: short.reduce((t, p) => t + Math.round(-p.gap / 100) * 100, 0), sip, sipDebt: null, now: 0, nowGoals: [],
    sipStops: short.some((p) => Number.isFinite(p.flow?.plusUntil) && (p.path?.n || 0) > p.flow.plusUntil), parts }
}

const SAFE_MAX = 0.2, EQ_MIN = 0.65   // a debt fund holds under 20% equity, an equity fund 65% or more
// money that may be needed any day sits best in these (they come before other debt funds)
const liquidLike = (h) => (/liquid|overnight|money market|ultra short|low duration/i.test(`${h?.category || ''} ${h?.fundName || ''}`) ? 1 : 0)

/**
 * @param addMoney  "Add money" worked out on the whole plan (hooks/useGoalsPlan.js addMoneyFor): { lump, sip, now,
 *                  nowGoals, sipDebt, sipStops, parts: [{ p, gap }] }. Without it (tests): the goals' own gaps and SIPs.
 * @param efCredit  ₹ of the emergency fund's equity that the debt SIPs already running replace within a year: not sold
 */
export function goalTodo({ plans, family, poolItems = [], mfHoldings = [], mfPortfolios = [], otherInvList = [], lockedRs = {}, eqOf = null, addMoney = null, efCredit = 0 }) {
  const steps = []
  const included = new Set(poolItems.filter((i) => i.included).map((i) => i.id))
  const portSip = (pid) => Number((mfPortfolios || []).find((x) => x.portfolioId === pid)?.sipTarget) || 0
  // whose name each portfolio is in: a sale and its buy stay with one person
  const ownerOfP = Object.fromEntries((poolItems || []).map((i) => [i.id, String(i.owner || '').trim() || i.id]))
  const eqH = (h) => (eqOf ? eqOf(h) : (plans || []).flatMap((q) => q.att?.items || []).find((it) => it.kind === 'mf' && fkey(it.holding) === fkey(h))?.eq)

  // 1. goals whose date has come (not retirement: a retired goal keeps paying through its buckets)
  for (const p of plans || []) {
    if (p.state !== 'due' || p.isRet || !(p.has > 0)) continue
    const rows = (p.att?.items || []).filter((it) => it.value > 0.5).map((it) => {
      // holding: the fund / stock / investment itself, so the withdraw window can record what was taken
      if (it.kind === 'mf') { const u = (Number(it.holding.units) || 0) * (it.fraction ?? 1); return { kind: 'mf', name: it.holding.fundName, portfolioId: it.portfolioId, units: u, all: (it.fraction ?? 1) > 0.999, value: it.value, holding: it.holding } }
      if (it.kind === 'stock') return { kind: 'stock', name: it.holding.symbol || it.holding.stockName, portfolioId: it.portfolioId, units: (Number(it.holding.quantity) || 0) * (it.fraction ?? 1), value: it.value, holding: it.holding }
      return { kind: 'other', name: it.holding?.investmentName || it.holding?.investmentType || 'Investment', value: it.value, holding: it.holding }
    }).sort((a, b) => b.value - a.value)
    steps.push({ t: 'ready', goal: p.goal, has: p.has, rows })
  }

  const shortAt = steps.length   // "Close the gap" is listed here (worked out below, once this month's moves are known)

  // 3. + 4. the family plan's moves (idle cash first, then one switch)
  if (family?.status === 'steps') {
    const lumps = family.steps.filter((s) => s.t === 'lump')
    const byCash = {}
    for (const s of lumps) { const k = s.from?.id || 'cash'; (byCash[k] = byCash[k] || { from: s.from, rows: [] }).rows.push(s) }
    for (const g of Object.values(byCash)) steps.push({ t: 'cash', from: g.from, rows: g.rows, total: g.rows.reduce((t, r) => t + r.amount, 0) })
    // one switch per person (or per portfolio when owners are not known): all their sells and their one buy
    const byWho = {}
    for (const s of family.steps.filter((x) => x.t === 'sell' || x.t === 'buy')) (byWho[s.owner || s.portfolioId] = byWho[s.owner || s.portfolioId] || { owner: s.owner, sells: [], buys: [] })[s.t === 'sell' ? 'sells' : 'buys'].push(s)
    for (const g of Object.values(byWho)) if (g.sells.length) steps.push({ t: 'switch', owner: g.owner, portfolioId: g.sells[0].portfolioId, sells: g.sells.map((s) => ({ ...s, units: s.units ?? (navOf(s.fund) ? s.value / navOf(s.fund) : null) })), buys: g.buys, total: g.sells.reduce((t, s) => t + s.value, 0), toSafe: !!g.buys[0]?.wantSafe, tax: g.buys[0]?.tax || null })
  }

  // value each fund is already sold for by the steps above (so two steps never sell the same units twice), and the
  // units locked for a goal whose date is near (utils/goalSetAside.js), which no step sells
  const sold = { ...lockedRs }
  for (const st of steps.filter((x) => x.t === 'switch')) for (const r of st.sells) sold[fkey(r.fund)] = (sold[fkey(r.fund)] || 0) + (r.value || 0)

  // 5. a goal within 5 years holding far more equity than its glide path wants (the family total can look fine
  //    while one near goal sits in equity): move that part to safe money, inside the same portfolio.
  //    This month's family switches to safe funds already make the nearest goals safer: the pool gives new safe money
  //    to the Emergency Fund first, then to the nearest goals (goalPool.js, step A). So "Make it safer" only covers
  //    what those switches leave, and the same extra equity is never sold twice.
  const coveredOf = coveredBySwitches(plans, steps)
  // the funds a "Make it safer" buy can go to: held in the money for goals (and any goal's own funds)
  const safeFunds = (() => {
    const seen = new Set(), out = []
    const all = [...(mfHoldings || []).filter((h) => included.has(h.portfolioId) && Number(h.units) > 0), ...(plans || []).flatMap((q) => q.att?.items || []).filter((it) => it.kind === 'mf').map((it) => it.holding)]
    for (const h of all) { const k = fkey(h); if (h && !seen.has(k)) { seen.add(k); out.push(h) } }
    return out
  })()
  const helped = (plans || []).filter((p) => switchCovers({ covered: coveredOf }, p) > 0).map((p) => p.goal)
  for (const st of steps) if (st.t === 'switch' && st.toSafe && helped.length) st.helps = helped
  // goal by goal, what this month's moves do (shown under each move). Safe money goes to the Emergency Fund and the
  // nearest goals first (coveredOf); new equity is for the goals that hold less equity than their plan, farthest first.
  const whyOf = (p, amount) => ({ goal: p.goal, amount, years: p.years, eqNow: p.eqNow, eqTarget: p.eqTarget, isRet: !!p.isRet })
  const toSafe = steps.filter((x) => x.t === 'switch' && x.toSafe)
  if (toSafe.length) {
    const why = (plans || []).filter((p) => (coveredOf[p.goal.goalId] || 0) >= 1000).sort((a, b) => (a.years ?? 99) - (b.years ?? 99)).map((p) => whyOf(p, coveredOf[p.goal.goalId]))
    const total = toSafe.reduce((t, x) => t + (Number(x.total) || 0), 0)
    Object.assign(toSafe[0], { why, whyRest: Math.max(0, total - why.reduce((t, w) => t + w.amount, 0)), whyAll: toSafe.length > 1 })
  }
  const toEq = steps.filter((x) => (x.t === 'switch' && !x.toSafe) || x.t === 'cash')
  if (toEq.length) {
    const why = (plans || []).filter((p) => p.has > 0 && p.eqNow != null && p.eqTarget != null && !p.bucketMode && p.state !== 'due' && p.eqTarget - p.eqNow > 10)
      .sort((a, b) => (b.years ?? 0) - (a.years ?? 0)).map((p) => whyOf(p, ((p.eqTarget - p.eqNow) / 100) * p.has))
    Object.assign(toEq[0], { why, whyRest: 0, whyAll: toEq.length > 1, wants: true })
  }
  for (const p of plans || []) {
    // the emergency fund is needed any day, whatever date was typed on it
    if (p.isRet || p.state === 'due' || !(p.years > 0) || (!p.ef && p.years > 5) || p.eqNow == null) continue
    // the emergency fund: the debt SIPs already running fill it first, so what they replace within a year needs no sale
    const extra = ((p.eqNow - p.eqTarget) / 100) * p.has - (coveredOf[p.goal.goalId] || 0) - (p.ef ? Math.max(0, efCredit) : 0)
    const over = p.has > 0 ? (extra / p.has) * 100 : 0
    const amount = Math.round(extra / 1000) * 1000
    if (over <= 20 || amount < 25000) continue
    // never ELSS (locked 3 years), and never units another step on this page already sells
    const eqMf = (p.att?.items || []).filter((it) => it.kind === 'mf' && it.eq >= 0.65 && it.value > 0.5 && !isLocked(it.holding)).sort((a, b) => b.value - a.value)
    // one step per person: what is sold in a person's funds is bought back in that person's name (their tax, their PAN)
    const byOwner = {}
    for (const it of eqMf) (byOwner[ownerOfP[it.portfolioId] || it.portfolioId] = byOwner[ownerOfP[it.portfolioId] || it.portfolioId] || []).push(it)
    const groups = Object.entries(byOwner).sort((a, b) => b[1].reduce((t, it) => t + it.value, 0) - a[1].reduce((t, it) => t + it.value, 0))
    let left = amount
    const mine = []
    for (const [owner, its] of groups) {
      if (left < 1000) break
      const sells = []
      for (const it of its) {
        if (left < 1000) break
        const free = Math.min(it.value, (Number(it.holding.currentValue) || 0) - (sold[fkey(it.holding)] || 0))
        const v = Math.min(left, free)
        if (v < 1000) continue
        sold[fkey(it.holding)] = (sold[fkey(it.holding)] || 0) + v
        const nav = navOf(it.holding)
        sells.push({ fund: it.holding, portfolioId: it.portfolioId, value: v, units: nav ? v / nav : null, all: v >= (Number(it.holding.currentValue) || 0) - 1 })
        left -= v
      }
      if (!sells.length) continue
      // buy: a debt fund this person already holds in the money for goals (in the same portfolio first, a liquid-type
      // fund first), else one of their choice in that portfolio
      const pid = sells[0].portfolioId
      const debt = safeFunds.filter((h) => !h.lumpsumRestricted && (ownerOfP[h.portfolioId] || h.portfolioId) === owner && (eqH(h) ?? 1) < SAFE_MAX)
        .sort((x, y) => ((y.portfolioId === pid) - (x.portfolioId === pid)) || (liquidLike(y) - liquidLike(x)) || ((Number(y.currentValue) || 0) - (Number(x.currentValue) || 0)))[0] || null
      mine.push({ t: 'protect', goal: p.goal, portfolioId: pid, owner, eqNow: p.eqNow, eqTarget: p.eqTarget, years: p.years, total: sells.reduce((t, x) => t + x.value, 0), sells, buy: debt })
    }
    if (!mine.length) {
      // nothing the app can switch for it (its equity is in shares or hybrid funds): never stay silent, say how much
      // should move to safe money. ELSS units are locked for 3 years, so they are not counted in it.
      const movable = (p.att?.items || []).filter((it) => it.value > 0.5 && (it.eq || 0) >= 0.2 && !(it.kind === 'mf' && isLocked(it.holding))).reduce((t, it) => t + it.value * (it.eq || 0), 0)
      const can = Math.round(Math.min(amount, movable) / 1000) * 1000
      if (can >= 25000) steps.push({ t: 'warn', goal: p.goal, eqNow: p.eqNow, eqTarget: p.eqTarget, years: p.years, total: can })
      continue
    }
    for (const x of mine) steps.push(mine.length > 1 ? { ...x, split: true } : x)
  }

  // 6. the emergency fund short of safe money (used, or its amount raised): Add money refills it slowly, from new money,
  //    within a year, and equity is never sold for it. Only when the market is good (the equity funds within 10% of their
  //    high, the same rule as the retirement buckets and Need money) moving it from equity now is offered too, as a
  //    choice: the funds most above their own portfolio target first, each sale and its buy in one person's name.
  const efP = (plans || []).find((p) => p.ef && p.state === 'short')
  const efNeed = efP ? Math.round(-efP.gap / 1000) * 1000 : 0
  if (efNeed >= 25000) {
    const eqFunds = (mfHoldings || []).filter((h) => included.has(h.portfolioId) && Number(h.units) > 0 && (eqH(h) ?? 0) >= EQ_MIN && !isLocked(h))
    const belowOf = (h) => (('athNav' in h && !(Number(h.athNav) > 0)) || h.belowATHPct == null || h.belowATHPct === '' ? null : Number(h.belowATHPct))
    const mk = marketOf(eqFunds.map((h) => ({ value: Number(h.currentValue) || 0, below: belowOf(h) })))
    if (mk.state === 'good') {
      const pv = {}
      for (const h of mfHoldings || []) if (Number(h.units) > 0) pv[h.portfolioId] = (pv[h.portfolioId] || 0) + (Number(h.currentValue) || 0)
      const overOf = (h) => { const t = Number(h.targetAllocationPct) || 0; return t > 0 && pv[h.portfolioId] > 0 ? (Number(h.currentValue) || 0) - (pv[h.portfolioId] * t) / 100 : 0 }
      const cands = eqFunds.map((h) => ({ h, free: (Number(h.currentValue) || 0) - (sold[fkey(h)] || 0) })).filter((x) => x.free >= 1000)
        .sort((a, b) => (overOf(b.h) - overOf(a.h)) || (b.free - a.free))
      const byOwner = {}
      for (const c of cands) { const o = ownerOfP[c.h.portfolioId] || c.h.portfolioId; (byOwner[o] = byOwner[o] || []).push(c) }
      const groups = Object.entries(byOwner).sort((a, b) => b[1].reduce((t, c) => t + c.free, 0) - a[1].reduce((t, c) => t + c.free, 0))
      let left = efNeed
      const mine = []
      for (const [owner, cs] of groups) {
        if (left < 1000) break
        const sells = []
        for (const c of cs) {
          if (left < 1000) break
          const v = Math.min(left, c.free)
          if (v < 1000) continue
          sold[fkey(c.h)] = (sold[fkey(c.h)] || 0) + v
          const nav = navOf(c.h)
          sells.push({ fund: c.h, portfolioId: c.h.portfolioId, value: v, units: nav ? v / nav : null, all: v >= (Number(c.h.currentValue) || 0) - 1 })
          left -= v
        }
        if (!sells.length) continue
        const pid = sells[0].portfolioId
        const buy = safeFunds.filter((h) => !h.lumpsumRestricted && (ownerOfP[h.portfolioId] || h.portfolioId) === owner && (eqH(h) ?? 1) < SAFE_MAX)
          .sort((x, y) => ((y.portfolioId === pid) - (x.portfolioId === pid)) || (liquidLike(y) - liquidLike(x)) || ((Number(y.currentValue) || 0) - (Number(x.currentValue) || 0)))[0] || null
        mine.push({ t: 'refill', optional: true, goal: efP.goal, portfolioId: pid, owner, total: sells.reduce((t, x) => t + x.value, 0), sells, buy, below: mk.below, need: efNeed })
      }
      for (const x of mine) steps.push(mine.length > 1 ? { ...x, split: true } : x)
    }
  }

  // 2. "Add money": the goals together are short. One amount once, or more a month, after which no goal is short:
  //    worked out on the whole plan (hooks/useGoalsPlan.js), since new money fills the nearest goals first
  const am = addMoney || ownGaps(plans)
  let extraSip = 0
  if (am && am.lump > 0) {
    // which kind of money is missing for all goals together: new money goes to debt first while debt is short
    const all = allGoalsToday(plans)
    const lump = am.lump, sip = am.sip
    extraSip = sip
    // this month's moves above already turn some equity into debt (or idle cash / debt into equity), and the "move it
    // yourself" ones will: count them, so the same debt is not asked for twice
    const moved = steps.reduce((t, x) => t + (x.t === 'protect' || x.t === 'warn' ? x.total || 0 : x.t === 'switch' ? (x.toSafe ? 1 : -1) * (x.total || 0) : x.t === 'cash' ? -(x.total || 0) : 0), 0)
    // the debt the goals need once the money is in (new money first fills the nearest goals, which want safe money)
    let toDebt = Math.min(lump, Math.round(Math.max(0, (am.debtNeed ?? all.debtNeed) - all.debtHave - moved) / 100) * 100)
    // a sliver of one kind is not worth a second purchase: it goes with the other (the next check picks it up)
    const sliver = Math.min(Math.max(5000, 0.02 * lump), lump * 0.25)
    if (toDebt < sliver) toDebt = 0; else if (lump - toDebt < sliver) toDebt = lump
    const toEq = lump - toDebt
    // the monthly option: the emergency fund's part and the safe part of the near goals go to a debt fund
    let sipDebt = Math.min(sip, Math.max(0, Math.round((am.sipDebt != null ? am.sipDebt : (lump > 0 ? (sip * toDebt) / lump : 0)) / 100) * 100))
    if (sipDebt < 500) sipDebt = 0; else if (sip - sipDebt < 500) sipDebt = sip   // no SIP under ₹500
    const sipEq = sip - sipDebt
    // the funds of each kind the family holds, in portfolios that are in Money for goals and not closed
    const openIds = new Set((poolItems || []).filter((i) => i.type === 'MF' && i.included && !isClosedPortfolio((mfPortfolios || []).find((x) => x.portfolioId === i.id), mfHoldings)).map((i) => i.id))
    const held = (mfHoldings || []).filter((h) => openIds.has(h.portfolioId) && Number(h.units) > 0)
    const debtFund = (mode) => held.filter((h) => { const e = eqH(h); return e != null && e < SAFE_MAX && !(mode === 'sip' ? h.sipRestricted : h.lumpsumRestricted) })
      .sort((x, y) => (liquidLike(y) - liquidLike(x)) || ((Number(y.currentValue) || 0) - (Number(x.currentValue) || 0)))[0] || null
    // a portfolio's SIP can go up only where an equity fund in it takes SIPs: else another of that person's (or the
    // family's) portfolios that has one; none: a new SIP in an equity fund of their choice
    const takesSip = (pid) => held.some((h) => h.portfolioId === pid && !h.sipRestricted && (eqH(h) ?? 1) >= EQ_MIN)
    const sipPortfolio = (pid) => {
      if (pid && takesSip(pid)) return pid
      const who = pid ? ownerOfP[pid] : null
      const cands = [...openIds].filter(takesSip).sort((x, y) => (((ownerOfP[y] === who) - (ownerOfP[x] === who))) || (held.filter((h) => h.portfolioId === y).reduce((t, h) => t + (Number(h.currentValue) || 0), 0) - held.filter((h) => h.portfolioId === x).reduce((t, h) => t + (Number(h.currentValue) || 0), 0)))
      return cands[0] || null
    }
    const funds = {}, ports = {}
    const addBuy = (fund, amount, k) => { if (!(amount > 0)) return; const key = fund ? fkey(fund) : `none::${k}`; (funds[key] = funds[key] || { fund, portfolioId: fund?.portfolioId || null, amount: 0, kind: k }).amount += amount }
    // debt: one fund you already hold (a liquid-type fund first); none held: the step says to start one (fund: null)
    addBuy(debtFund('lump'), toDebt, 'debt')
    // equity: into the portfolios of the goals that are short and have years to go, each by its part of what is
    // missing, into that portfolio's equity funds by its own fund targets
    const parts = (am.parts || []).filter((x) => x.gap >= 1000)
    const eqParts = parts.filter((x) => x.p && !x.p.ef && x.p.state === 'short' && x.p.years > 0)
    const base = eqParts.length ? eqParts : parts.filter((x) => x.p)
    const W = base.reduce((t, x) => t + x.gap, 0) || 1
    let eqLeft = toEq, sipLeft = sipEq
    base.forEach((x, i) => {
      const last = i === base.length - 1
      const eqLump = last ? eqLeft : Math.min(eqLeft, Math.round((toEq * x.gap) / W / 100) * 100)
      const eqSip = last ? sipLeft : Math.min(sipLeft, Math.round((sipEq * x.gap) / W / 100) * 100)
      eqLeft -= eqLump; sipLeft -= eqSip
      const pid = portfolioFor(x.p, { mfHoldings, poolItems, mfPortfolios })
      const hs = (mfHoldings || []).filter((h) => h.portfolioId === pid && Number(h.units) > 0 && !h.lumpsumRestricted && (eqH(h) ?? 1) >= EQ_MIN)
      const att = { items: hs.map((h) => ({ kind: 'mf', portfolioId: pid, holding: h, value: Number(h.currentValue) || 1 })) }
      const buys = pid && eqLump > 0 && hs.length ? splitSip({ att, amount: eqLump, mfHoldings: hs }) : []
      for (const b of buys) addBuy(b.fund, b.amount, 'equity')
      if (eqLump > 0 && !buys.length) addBuy(null, eqLump, 'equity')
      const sp = sipPortfolio(pid), k = sp || ''
      if (eqSip > 0) (ports[k] = ports[k] || { portfolioId: sp, sip: 0, sipFrom: sp ? portSip(sp) : 0, kind: 'equity' }).sip += eqSip
    })
    if (!base.length && toEq > 0) addBuy(null, toEq, 'equity')
    let rows = Object.values(ports).filter((r) => r.sip > 0)
    if (!rows.length && sipEq > 0) rows = [{ portfolioId: null, sip: sipEq, sipFrom: 0, kind: 'equity' }]
    if (sipDebt > 0) { const f = debtFund('sip'); rows.unshift({ portfolioId: f?.portfolioId || null, fund: f, sip: sipDebt, sipFrom: f ? Number(f.ongoingSIP) || 0 : 0, kind: 'debt' }) }
    // the "move SIPs" choice (no new money for the emergency fund): for a year, each person lowers their own equity SIPs
    // (the funds most above their target first) and raises the SIP of their own debt fund (a liquid-type fund first)
    // by the same amount, so the money stays in their name. A SIP is lowered in ₹500 steps and kept at ₹500 or more,
    // or stopped when all of it moves.
    let move = null
    if (am.move?.amount >= 500) {
      const pv = {}
      for (const h of mfHoldings || []) if (Number(h.units) > 0) pv[h.portfolioId] = (pv[h.portfolioId] || 0) + (Number(h.currentValue) || 0)
      const overOf = (h) => { const t = Number(h.targetAllocationPct) || 0; return t > 0 && pv[h.portfolioId] > 0 ? ((Number(h.currentValue) || 0) / pv[h.portfolioId]) * 100 - t : 0 }
      const sips = held.filter((h) => (Number(h.ongoingSIP) || 0) > 0 && (eqH(h) ?? 1) >= EQ_MIN)
      const byOwner = {}
      for (const h of sips) { const o = ownerOfP[h.portfolioId] || h.portfolioId; (byOwner[o] = byOwner[o] || []).push(h) }
      const owners = Object.entries(byOwner).sort((a, b) => b[1].reduce((t, h) => t + Number(h.ongoingSIP), 0) - a[1].reduce((t, h) => t + Number(h.ongoingSIP), 0))
      let left = am.move.amount
      const rowsM = []
      for (const [owner, hs] of owners) {
        if (left < 500) break
        // the person's own debt fund that takes SIPs (a liquid-type fund first); their SIPs in that same portfolio go first
        const debt = held.filter((h) => (ownerOfP[h.portfolioId] || h.portfolioId) === owner && !h.sipRestricted && (eqH(h) ?? 1) < SAFE_MAX)
          .sort((x, y) => (liquidLike(y) - liquidLike(x)) || ((Number(y.currentValue) || 0) - (Number(x.currentValue) || 0)))[0] || null
        const same = (h) => (debt && h.portfolioId === debt.portfolioId ? 1 : 0)
        const cuts = []
        for (const h of hs.slice().sort((a, b) => (same(b) - same(a)) || (overOf(b) - overOf(a)) || (Number(b.ongoingSIP) - Number(a.ongoingSIP)))) {
          if (left < 500) break
          const from = Number(h.ongoingSIP) || 0
          const cut = left >= from ? from : Math.floor(Math.min(left, from - 500) / 500) * 500
          if (cut < 500 && cut !== from) continue
          cuts.push({ fund: h, portfolioId: h.portfolioId, from, to: from - cut, cut })
          left -= cut
        }
        if (!cuts.length) continue
        const pid = cuts[0].portfolioId
        rowsM.push({ owner, portfolioId: debt?.portfolioId || pid, debt, from: debt ? Number(debt.ongoingSIP) || 0 : 0, amount: cuts.reduce((t, c) => t + c.cut, 0), cuts })
      }
      const total = rowsM.reduce((t, r) => t + r.amount, 0)
      // what the SIPs could not cover (₹500 steps) is new money too. Offered only when it saves new money: otherwise a
      // plain SIP into a debt fund does the same, and the equity SIPs keep running
      const newSip = am.move.newSip + Math.max(0, Math.ceil((am.move.amount - total) / 500) * 500)
      if (total >= 500 && newSip + 500 <= sip) move = { ...am.move, total, rows: rowsM, newSip }
    }
    // one step for all goals together (the money is shared by all goals)
    steps.splice(shortAt, 0, { t: 'short', goals: parts.map((x) => x.goal), gap: parts.reduce((t, x) => t + x.gap, 0), sip, lump, now: am.now || 0, nowGoals: am.nowGoals || [], debtNeed: am.debtNeed ?? all.debtNeed, efSip: Math.min(sipDebt, am.efSip || 0),
      toDebt, toEq, moved, sipStops: !!am.sipStops, sipRows: rows.filter((r) => r.sip > 0), move,
      buys: Object.values(funds).sort((x, y) => (x.kind === 'debt' ? -1 : 0) - (y.kind === 'debt' ? -1 : 0) || y.amount - x.amount),
      parts: parts.map((x) => ({ goal: x.goal, gap: x.gap, now: !!x.now, portfolioId: x.p ? portfolioFor(x.p, { mfHoldings, poolItems, mfPortfolios }) : null })) })
  }

  // banner: today's SIPs + investments cannot reach the goals
  const runningSip = Math.round((mfHoldings || []).filter((h) => included.has(h.portfolioId) && Number(h.units) > 0).reduce((t, h) => t + (Number(h.ongoingSIP) || 0), 0))
  // a small top-up is just a step; the banner is for SIPs that clearly can't reach the goals
  const banner = am && am.lump > 0 && extraSip >= Math.max(5000, runningSip * 0.25) ? { runningSip, extraSip, needSip: runningSip + extraSip, shortBy: am.lump } : null
  // monthly contributions to EPF / PPF / NPS / RD that are in Money for goals (shown next to the SIPs)
  const runningContrib = Math.round((otherInvList || []).filter((i) => included.has(i.investmentId)).reduce((t, i) => t + monthlyContribution(i), 0))
  return { steps, banner, runningSip, runningContrib, covered: coveredOf }
}
