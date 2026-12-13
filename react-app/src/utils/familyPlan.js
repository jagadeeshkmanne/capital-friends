import { LTCG_FREE, taxOn } from './familyTax'
/**
 * One family plan for all goals (instead of switch steps per goal or per portfolio).
 *
 * Compares the equity the goals hold together with the equity their glide paths want together (of what the goals
 * need today: when they are short, new money comes first and fills the kind that is short, so less is sold).
 * Inside the band (10 points of the goals' money) there is nothing to do. Otherwise the cheapest moves first:
 *   1. redirect SIPs for the next 6 months (no selling, no tax): from the funds most above your own target
 *   2. (too little equity) invest idle cash into equity funds that are below target
 *   3. last resort, ONE net switch in as few portfolios as possible: sell units of the funds most above
 *      your target, buy a safe (or equity) fund you already hold in the same portfolio
 * Never sells and buys the same kind of fund in two places; locked money (EPF, PPF, NPS, ELSS) is never sold.
 * Per person (PAN): a sale and its buy are always in the same person's name. Selling equity, each person's units held
 * over a year go first and their gains are kept within that person's ₹1.25 lakh where possible, so husband and wife
 * each use their own tax-free limit; then other long-held units, newer units last. Funds most above your target first.
 * Funds and amounts are exact (sell in units, buy in ₹), so there is nothing to work out by hand.
 */
export const FAMILY_BAND = 10 // points of the goals' money: smaller drifts fix themselves with new SIPs
const MONTHS = 6
const ceil500 = (v) => Math.ceil(v / 500) * 500
const isLocked = (h) => /elss/i.test(h.category || '') || /\b(elss|tax ?saver)\b/i.test(h.fundName || '')
const navOf = (h) => Number(h.currentNav) || ((Number(h.currentValue) || 0) / (Number(h.units) || 1)) || 0

/**
 * @param plans       buildGoalPlan(..., pool: true).goals
 * @param mfHoldings  all MF holdings (with targetAllocationPct, ongoingSIP)
 * @param included    Set of investment ids in the goals pool
 * @param cashItems   included cash / savings items [{ id, name, value }] (money not needed by the emergency fund)
 * @param eqOf        holding => equity share 0..1
 */
/** ownerOf: { portfolioId: person } (default: each portfolio is its own person); taxOf: familyTax.taxInfo();
 *  efCredit: ₹ of the emergency fund's equity that the debt SIPs already running replace within a year (not moved) */
export function familyPlan({ plans, mfHoldings, included, cashItems = [], eqOf, lockedIds = new Set(), ownerOf = null, taxOf = null, lockedRs = {}, efCredit = 0 }) {
  const eqHeld = (p) => Math.max(0, (p.att?.equity || 0) - (p.ef ? Math.max(0, efCredit) : 0))
  // retirement in its last 5 years and after follows its own 3 buckets (Income, Stability in hybrid / debt funds,
  // Growth): its money is not part of this equity / debt check, so the two never ask for opposite moves
  const buckets = (plans || []).filter((p) => p.has > 0 && p.bucketMode)
  const live = (plans || []).filter((p) => p.has > 0 && !p.bucketMode)
  // per goal: the equity it should hold — but locked money (EPF, PPF, NPS) cannot move, so the equity a goal
  // asks for is capped at what it can actually move. A goal with lots of EPF just keeps the rest in equity.
  const per = live.map((p) => {
    const items = p.att?.items || []
    const locked = items.filter((it) => lockedIds.has(it.portfolioId)).reduce((t, it) => t + it.value, 0)
    const want = Math.min(p.has - locked, p.has * (p.eqTarget || 0) / 100)
    const have = eqHeld(p)
    return { p, items, gap: have - want, locked, want, have }
  })
  const P = live.reduce((t, p) => t + p.has, 0)
  const haveE = live.reduce((t, p) => t + eqHeld(p), 0)
  // When the goals are short, "Add money" brings what is missing, into the kind that is short first. So money moves
  // between equity and debt only for what that new money does not fix: the check is on what the goals NEED today
  // (a short goal's missing money too, and a goal that holds nothing yet), not only on what they hold. With no goal
  // short this is the same as comparing what they hold with its own target.
  let needAll = 0, needE = 0
  for (const p of (plans || []).filter((q) => !q.bucketMode)) {
    const need = Math.max(p.has || 0, p.need || 0)
    if (!(need > 0)) continue
    const lk = (p.att?.items || []).filter((it) => lockedIds.has(it.portfolioId)).reduce((t, it) => t + it.value, 0)
    needAll += need; needE += Math.min(need - lk, need * (p.eqTarget || 0) / 100)
  }
  const overE = haveE - needE, overD = (P - haveE) - (needAll - needE)   // more than needed, in equity and in debt
  // too much equity: only what is over moves to debt (new money fills the rest of the debt). Too little equity:
  // only the debt that is over moves (new money brings the rest of the equity). Both short: nothing moves.
  const gapAll = overE > 0 ? overE : overD > 0 ? -overD : 0
  // what the money should hold and holds, in three parts: equity, debt that can be used for any goal, and
  // EPF / PPF / NPS (retirement only, never sold); plus retirement's 3 buckets when it follows them
  const locked = per.reduce((t, x) => t + x.locked, 0)
  const split = { eqNeed: haveE - gapAll, eqHave: haveE, locked, debtNeed: P - locked - (haveE - gapAll), debtHave: P - locked - haveE,
    buckets: buckets.reduce((t, p) => t + p.has, 0), bucketGoals: buckets.map((p) => p.goal) }
  const out = { P, haveEq: P ? haveE / P * 100 : 0, needEq: P ? (haveE - gapAll) / P * 100 : 0, gap: gapAll, steps: [], split }
  if (!(P > 0) || Math.abs(gapAll) / P * 100 < FAMILY_BAND) { out.status = 'ok'; return out }
  const tooMuchEq = gapAll > 0
  // only goals that are off in this direction give money; never another goal's money (e.g. the emergency fund)
  // too little equity is only fixed with money for long goals (6+ years): a near goal is never pushed into
  // equity by selling its safe money — being a bit safe is fine; its new SIP follows its mix
  const givers = per.filter((x) => (tooMuchEq ? x.gap > 0 : x.gap < 0 && (x.p.years ?? 99) > 5))
  const share = {} // holding key -> part of it that belongs to the giving goals (0..1)
  for (const x of givers) for (const it of x.items) if (it.kind === 'mf' && !lockedIds.has(it.portfolioId)) {
    const k = it.portfolioId + '::' + (it.holding.schemeCode || it.holding.fundCode); share[k] = Math.min(1, (share[k] || 0) + (it.fraction || 0))
  }
  const keyOf = (h) => h.portfolioId + '::' + (h.schemeCode || h.fundCode)
  // only what the giving goals are off by can move (never more than the family gap)
  const giveGap = givers.reduce((t, x) => t + Math.abs(x.gap), 0)
  // idle cash that belongs to the giving goals (another goal's cash, e.g. a near goal's, stays where it is)
  const cashOf = {}
  for (const x of givers) for (const it of x.items) if (it.kind === 'other') cashOf[it.portfolioId] = (cashOf[it.portfolioId] || 0) + it.value
  const myCash = cashItems.map((c) => ({ ...c, value: Math.min(c.value, cashOf[c.id] || 0) })).filter((c) => c.value > 0)

  // the pool's funds, with how far each is from YOUR target in its own portfolio
  const pv = {}
  const H = (mfHoldings || []).filter((h) => included.has(h.portfolioId) && Number(h.units) > 0)
  for (const h of H) pv[h.portfolioId] = (pv[h.portfolioId] || 0) + (Number(h.currentValue) || 0)
  const F = H.map((h) => {
    // units locked for a goal whose date is near (utils/goalSetAside.js) are never sold by a rebalance
    const v = Number(h.currentValue) || 0, t = Number(h.targetAllocationPct) || 0, sh = share[keyOf(h)] || 0, free = Math.max(0, v - (Number(lockedRs[keyOf(h)]) || 0))
    const cur = pv[h.portfolioId] > 0 ? v / pv[h.portfolioId] * 100 : 0
    return { h, v, mine: Math.min(v * sh, free), sh, eq: eqOf(h), sip: (Number(h.ongoingSIP) || 0) * sh, sipAll: Number(h.ongoingSIP) || 0, over: t > 0 ? cur - t : 0, overRs: t > 0 ? Math.max(0, v - t / 100 * pv[h.portfolioId]) * sh : 0, underRs: t > 0 ? Math.max(0, t / 100 * pv[h.portfolioId] - v) : 0 }
  })
  const start = Math.min(Math.abs(gapAll), giveGap)
  let left = start
  const band = FAMILY_BAND / 100 * P
  const fromKind = (f) => (tooMuchEq ? f.eq >= 0.5 : f.eq < 0.5) && f.sh > 0
  const toKind = (f) => (tooMuchEq ? f.eq < 0.5 : f.eq >= 0.5)
  // destinations: never a fund you blocked for SIPs (SIP steps) or lump sums (cash / buy steps)
  const destIn = (pid, mode = 'lump') => F.filter((f) => toKind(f) && !(mode === 'sip' ? f.h.sipRestricted : f.h.lumpsumRestricted) && (!pid || f.h.portfolioId === pid)).sort((a, b) => (b.underRs - a.underRs) || (b.v - a.v))[0] || null
  // 1. redirect SIPs for the next months
  const sipFrom = F.filter((f) => fromKind(f) && f.sip >= 500).sort((a, b) => (b.over - a.over) || (b.sip - a.sip))
  const sipTotal = sipFrom.reduce((t, f) => t + f.sip, 0)
  // SIPs are set per portfolio (split by your targets), so there are no fund-level SIP steps: new money already
  // follows your targets. Only idle cash and, last, one switch.
  if (false && sipTotal >= 500) {
    let monthly = Math.min(sipTotal, ceil500(left / MONTHS))
    const cuts = []
    // cut in steps of ₹500, never more than the goals' share of that SIP
    for (const f of sipFrom) { if (monthly < 500) break; const c = Math.floor(Math.min(monthly, f.sip) / 500) * 500; if (c >= 500) { cuts.push({ f, c }); monthly -= c } }
    const moved = cuts.reduce((t, x) => t + x.c, 0)
    if (moved >= 500) {
      // from / to are the fund's real SIP (what the person sees at the AMC), not the goals' part of it
      for (const { f, c } of cuts) out.steps.push({ t: 'sip-cut', fund: f.h, portfolioId: f.h.portfolioId, from: f.sipAll, to: f.sipAll - c })
      // the money goes to the matching fund in the same portfolio when there is one
      const byDest = {}
      // (same portfolio = same owner); with no such fund there, the step says what kind of fund to start in it
      for (const { f, c } of cuts) { const pid = f.h.portfolioId; const d = destIn(pid, 'sip'); const k = d ? pid + '::' + d.h.schemeCode : pid + '::none'; byDest[k] = byDest[k] || { d, pid, amount: 0 }; byDest[k].amount += c }
      for (const { d, pid, amount } of Object.values(byDest)) out.steps.push({ t: 'sip-add', fund: d?.h || null, portfolioId: pid, from: d?.sipAll || 0, to: (d?.sipAll || 0) + amount, amount, wantSafe: tooMuchEq })
      out.steps.push({ t: 'note', text: `For the next ${MONTHS} months. This moves about ₹${Math.round(moved * MONTHS).toLocaleString('en-IN')}.` })
      left -= moved * MONTHS
    }
  }
  // 2. too little equity: idle cash first
  if (!tooMuchEq && left > band) {
    for (const c of myCash) {
      if (left <= band) break
      const amt = Math.floor(Math.min(c.value, left) / 1000) * 1000
      if (amt < 5000) continue
      const dests = F.filter((f) => f.eq >= 0.5 && !f.h.lumpsumRestricted).sort((a, b) => (b.underRs - a.underRs) || (b.v - a.v)).slice(0, 3)
      if (!dests.length) { out.steps.push({ t: 'lump', from: c, fund: null, amount: amt, wantSafe: false }); left -= amt; continue }
      const W = dests.reduce((t, f) => t + (f.underRs || f.v), 0)
      let rest = amt
      dests.forEach((f, i) => { const a = i === dests.length - 1 ? rest : Math.floor(amt * (f.underRs || f.v) / W / 100) * 100; rest -= a; if (a > 0) out.steps.push({ t: 'lump', from: c, fund: f.h, portfolioId: f.h.portfolioId, amount: a }) })
      left -= amt
    }
  }
  // 3. last resort: one net switch, per person (a sale and its buy in the same name)
  if (left > band) {
    const ownerKey = (pid) => (ownerOf && ownerOf[pid]) || pid
    const tx = (f) => (taxOf && taxOf[keyOf(f.h)]) || { oldShare: 1, gOld: 0, gNew: 0 }
    // what can be sold: the giving goals' share of each fund of that kind, never locked money
    // a fund with a SIP running keeps a little (its SIP goes on, and a fund sold to its last unit drops out of the plan)
    const C = F.filter((f) => fromKind(f) && !isLocked(f.h) && f.mine > 0)
      .map((f) => { const t = tx(f), max = f.sipAll > 0 ? Math.max(0, Math.min(f.mine, f.v - Math.max(1000, 0.01 * f.v))) : f.mine; return { f, max, owner: ownerKey(f.h.portfolioId), old: max * t.oldShare, gOld: t.gOld, gNew: t.gNew, sold: 0 } })
      .filter((c) => c.max > 0)
    // inside a person: funds most above your target first, then the ones held longest
    const order = (a, b) => (b.f.overRs - a.f.overRs) || (b.old - a.old) || (b.f.v - a.f.v)
    let need = Math.min(left, C.reduce((t, c) => t + c.max, 0) * 0.9)   // never every last unit
    const take = (c, amount) => { const a = Math.max(0, Math.min(amount, c.max - c.sold, need)); c.sold += a; need -= a; return a }
    const owners = [...new Set(C.map((c) => c.owner))]
    // a. selling equity: each person's units held over a year, while their gains stay inside their ₹1.25 lakh
    if (tooMuchEq && taxOf) {
      for (const o of owners) {
        let room = LTCG_FREE
        for (const c of C.filter((x) => x.owner === o).sort(order)) {
          if (need < 500 || room <= 0) break
          const avail = c.old - c.sold
          if (avail > 0) room -= take(c, c.gOld > 0 ? Math.min(avail, room / c.gOld) : avail) * Math.max(0, c.gOld)
        }
      }
    }
    // b. then other units held over a year (12.5% tax), c. newer units last (20%); the largest first, fewest sales
    for (const c of [...C].sort(order)) { if (need < 500) break; take(c, c.old - c.sold) }
    for (const c of [...C].sort(order)) { if (need < 500) break; take(c, c.max - c.sold) }
    // the sells, and for each person one buy of the same total in their own name
    for (const o of owners) {
      const mine = C.filter((c) => c.owner === o && c.sold >= 500)
      if (!mine.length) continue
      let lt = 0, st = 0, eqSold = 0
      for (const c of mine) {
        const nav = navOf(c.f.h), fromOld = Math.min(c.sold, c.old), fromNew = c.sold - fromOld
        out.steps.push({ t: 'sell', fund: c.f.h, portfolioId: c.f.h.portfolioId, owner: ownerOf ? o : undefined, value: c.sold, units: nav > 0 ? c.sold / nav : null, nav, held: fromNew < 1 ? 'over a year' : fromOld < 1 ? 'under a year' : 'partly under a year' })
        if (c.f.eq >= 0.65) { lt += fromOld * c.gOld; st += fromNew * c.gNew; eqSold += c.sold }
      }
      const sold = mine.reduce((t, c) => t + c.sold, 0)
      const mainPid = mine.slice().sort((a, b) => b.sold - a.sold)[0].f.h.portfolioId
      // buy: a fund of the needed kind the same person already holds (most below its target), else one of their choice
      const dest = F.filter((f) => toKind(f) && !f.h.lumpsumRestricted && ownerKey(f.h.portfolioId) === o)
        .sort((a, b) => (b.underRs - a.underRs) || ((b.h.portfolioId === mainPid) - (a.h.portfolioId === mainPid)) || (b.v - a.v))[0] || null
      const tax = tooMuchEq && taxOf ? { ltGain: lt, stGain: st, tax: taxOn({ ltGain: lt, stGain: st }), other: sold - eqSold } : null
      out.steps.push({ t: 'buy', fund: dest?.h || null, portfolioId: dest ? dest.h.portfolioId : mainPid, owner: ownerOf ? o : undefined, value: sold, wantSafe: tooMuchEq, tax })
      left -= sold
    }
  }
  out.status = out.steps.some((x) => x.t !== 'note') ? 'steps' : 'ok'
  out.doable = Math.max(0, start - left) // what the steps above actually move
  out.after = Math.max(0, Math.abs(gapAll) - out.doable) // the rest comes with the goals' new SIPs
  return out
}
