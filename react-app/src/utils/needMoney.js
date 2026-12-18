// Need money: what the family could take out, in what order and at what cost, worked out from fixed rules on its own
// data. A plan only: it never changes anything (funds update from the next CAMS statement, FDs on Other Investments).
//
// Left out always: lock-ins (EPF, PPF, NPS, VPF, Sukanya, tax-saver FDs, SGBs, ELSS units under 3 years), property,
// gold (its own market) and anything that is not money.
// Order (the market is your own equity funds against their all-time high, weighted by value: within 10% = good):
//   1. cash in savings, and FDs that mature before the money is needed (no cost)
//   2. liquid, overnight and money market funds   3. arbitrage funds
//   good market, like the bucket refill (growth pays, the stable part is kept for bad times):
//     4. equity funds and stocks in profit: the part above a fund's target first (held over a year), then the rest,
//        nearest their high first   5. hybrid, multi-asset and debt funds   6. breaking an FD early
//   market down: 4. hybrid, multi-asset and debt funds   5. breaking an FD early
//     6. equity funds and stocks in profit, the ones that fell least first
//   equity in a loss is never picked: it shows under "Not used" with the reason.
import { isHeld } from './held.js'
import { classifyRetirementHolding } from './retirementBuckets'

const DAY = 864e5
const num = (v) => Number(v) || 0
export const GOOD_MARKET_BELOW = 10   // % below the all-time high

/** Anything that can be taken out quickly: a fund other than ELSS, a stock, cash or savings, an FD that is not a tax-saver.
    Need money shows only then: EPF, PPF, NPS, property and gold alone cannot be taken out in a hurry. */
export function canTakeOut({ mfHoldings, stockHoldings, otherInvList }) {
  if ((mfHoldings || []).some((h) => num(h.units) > 0 && num(h.currentValue) > 0 && !/\b(elss|tax ?saver)\b|gold|silver|commodit/i.test(`${h.fundName || ''} ${h.category || ''}`))) return true
  if ((stockHoldings || []).some((s) => num(s.quantity) > 0)) return true
  return (otherInvList || []).some((i) => {
    if (!isHeld(i) || !(num(i.currentValue) > 0)) return false
    const type = String(i.investmentType || ''), name = String(i.investmentName || '')
    if (/cash|saving|sweep/i.test(type)) return true
    return /fixed deposit|^fd$/i.test(type) && !/tax/i.test(`${type} ${name}`)
  })
}
const LOCKED_RE = /\b(epf|ppf|nps|vpf|sukanya|ssy|sgb|sovereign gold|provident|pension|superannuation|gratuity)\b/i

const parseDate = (s) => {
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(String(s || '').trim())
  const d = m ? new Date(+m[3], +m[2] - 1, +m[1]) : new Date(s)
  return Number.isNaN(d.getTime()) ? null : d
}
const parseDyn = (v) => { if (v && typeof v === 'object') return v; try { return JSON.parse(v || '{}') || {} } catch { return {} } }

/** The share of the units still held that were bought more than `days` ago (first in, first out). null with no buys. */
export function heldOver(txns, days, now = new Date()) {
  const lots = []
  ;[...(txns || [])].map((t) => ({ d: parseDate(t.date), u: num(t.units), sell: String(t.type || '').toUpperCase() !== 'BUY' }))
    .filter((t) => t.d && t.u > 0).sort((a, b) => a.d - b.d).forEach((t) => {
      if (!t.sell) { lots.push({ d: t.d, u: t.u }); return }
      let u = t.u
      while (u > 1e-6 && lots.length) { const l = lots[0], k = Math.min(u, l.u); l.u -= k; u -= k; if (l.u <= 1e-6) lots.shift() }
    })
  const all = lots.reduce((s, l) => s + l.u, 0)
  if (!(all > 0)) return null
  return lots.filter((l) => (now - l.d) / DAY >= days).reduce((s, l) => s + l.u, 0) / all
}

/**
 * "good" when the equity funds are within 10% of their all-time high (weighted by value), else "down".
 * "unknown" when less than half of the equity (funds and stocks) has an all-time high on record: missing data never
 * counts as a good market, and the careful (market down) order is used. "none" when there is no equity at all.
 */
export function marketOf(equityFunds) {
  const all = equityFunds.filter((f) => f.value > 0)
  const totAll = all.reduce((s, f) => s + f.value, 0)
  if (!totAll) return { state: 'none', below: null }
  const w = all.filter((f) => f.below != null)
  const tot = w.reduce((s, f) => s + f.value, 0)
  const below = tot ? w.reduce((s, f) => s + f.value * f.below, 0) / tot : null
  if (tot < totAll / 2) return { state: 'unknown', below }
  return { state: below <= GOOD_MARKET_BELOW ? 'good' : 'down', below }
}

/**
 * Everything that could be taken out, as sources: { key, kind, cls, name, sub, value (what can be taken), gain (₹ of
 * profit in it), gainPct, below, over (₹ above its target), lt (share held over a year), reach (when the money lands),
 * maturity }. And what is left out, with why: skipped [{ key, name, sub, value, why }].
 */
export function moneySources({ mfHoldings, mfPortfolios, mfTransactions, stockHoldings, stockPortfolios, otherInvList, member, needBy, now = new Date(), locked = {} }) {
  const sources = [], skipped = []
  // money locked for a goal whose date is near (utils/goalSetAside.js: lockedValues(aside, goals)) is kept for it
  const keep = (id, key, name, sub, value) => {
    const lk = locked[id]
    if (!lk || !(lk.value > 0) || !(value > 0)) return 0
    const v = Math.min(value, lk.value)
    skipped.push({ key: `${key}:goal`, name, sub, value: v, why: lk.spent ? `Used for ${lk.goals.join(', ')}: you closed that goal, so it is not counted here` : `Locked for ${lk.goals.join(', ')}: its date is near, so this money is kept for it` })
    return v
  }
  const mine = (owner) => !member || member === 'all' || owner === member
  const ports = new Map((mfPortfolios || []).filter((p) => p.status !== 'Inactive').map((p) => [p.portfolioId, p]))
  const tx = {}
  for (const t of mfTransactions || []) { const k = `${t.portfolioId}::${t.fundCode}`; (tx[k] ||= []).push(t) }
  // each portfolio's value, for "above its target"
  const portValue = {}
  for (const h of mfHoldings || []) if (num(h.units) > 0) portValue[h.portfolioId] = (portValue[h.portfolioId] || 0) + num(h.currentValue)

  for (const h of mfHoldings || []) {
    const p = ports.get(h.portfolioId)
    if (!p || !(num(h.units) > 0) || !mine(p.ownerId)) continue
    const code = String(h.schemeCode || h.fundCode || ''), key = `mf:${h.portfolioId}::${code}`
    const value = num(h.currentValue), cost = num(h.investment), name = String(h.fundName || '').trim()
    const sub = p.portfolioName || ''
    const c = classifyRetirementHolding(h)
    const text = `${h.category || ''} ${name}`.toLowerCase()
    let cls = c.bucket === 'b1' ? 'liquid' : /arbitrage/.test(text) ? 'arbitrage' : c.bucket === 'b2' ? 'debt' : c.bucket === 'b3' ? 'equity' : null
    if (/gold|silver|commodit/.test(text)) cls = 'gold'
    const lt = heldOver(tx[`${h.portfolioId}::${code}`], 365, now)
    let avail = value
    // ELSS: each purchase is locked for 3 years
    if (/elss|tax saver|long term equity/.test(text)) {
      const free = heldOver(tx[`${h.portfolioId}::${code}`], 3 * 365, now) ?? 0
      if (free < 1) skipped.push({ key: key + ':lock', name, sub, value: value * (1 - free), why: 'ELSS: units bought in the last 3 years are still locked' })
      avail = value * free
    }
    if (!cls) { skipped.push({ key, name, sub, value, why: 'Not sure what kind of fund it is, so it is left out' }); continue }
    if (cls === 'gold') { skipped.push({ key, name, sub, value, why: 'Gold moves with its own market, so it is not used here. Selling it takes 2 working days if you need to.' }); continue }
    avail -= keep(`${h.portfolioId}::${code}`, key, name, sub, avail)
    if (!(avail > 0)) continue
    const target = num(h.targetAllocationPct), pv = portValue[h.portfolioId] || 0
    const over = target > 0 && pv > 0 ? Math.max(0, value - (pv * target) / 100) : 0
    sources.push({ key, kind: 'mf', cls, name, sub, value: avail, gain: (value - cost) * (avail / (value || 1)), gainPct: cost > 0 ? ((value - cost) / cost) * 100 : null,
      // no all-time high on record (the server then sends 0% below) is not known, not "at its high"
      below: ('athNav' in h && !(num(h.athNav) > 0)) || h.belowATHPct == null || h.belowATHPct === '' ? null : num(h.belowATHPct), over: Math.min(over, avail), lt: lt ?? 0,
      reach: cls === 'liquid' ? 'next working day' : cls === 'equity' ? 'in 2 to 3 working days' : 'in 1 to 2 working days' })
  }

  const sports = new Map((stockPortfolios || []).filter((p) => p.status !== 'Inactive').map((p) => [p.portfolioId, p]))
  for (const s of stockHoldings || []) {
    const p = sports.get(s.portfolioId)
    if (!p || !(num(s.quantity) > 0) || !mine(p.ownerId)) continue
    const all = num(s.currentValue), cost = num(s.totalInvestment) || num(s.avgBuyPrice) * num(s.quantity)
    const value = all - keep(`${s.portfolioId}::${s.symbol}`, `st:${s.portfolioId}::${s.symbol}`, s.companyName || s.symbol, p.portfolioName || '', all)
    if (!(value > 0)) continue
    sources.push({ key: `st:${s.portfolioId}::${s.symbol}`, kind: 'stock', cls: 'stock', name: s.companyName || s.symbol, sub: p.portfolioName || '', value,
      gain: (all - cost) * (value / (all || 1)), gainPct: cost > 0 ? ((value - cost) / cost) * 100 : null, below: null, over: 0, lt: 0, reach: 'the next working day after you sell' })
  }

  for (const i of otherInvList || []) {
    // only what is still held: a Sold or Matured one (like an Inactive one) has no money left in it
    if ((i.status && i.status !== 'Active') || !mine(i.familyMemberId)) continue
    const type = String(i.investmentType || ''), name = i.investmentName || type
    const key = `oi:${i.investmentId}`
    const value = num(i.currentValue) - keep(i.investmentId, key, name, type, num(i.currentValue))
    if (!(value > 0)) continue
    if (/cash|saving/i.test(type) || /sweep/i.test(type)) { sources.push({ key, kind: 'cash', cls: 'cash', name, sub: type, value, gain: 0, reach: 'today' }); continue }
    if (/fixed deposit|^fd$/i.test(type)) {
      if (/tax/i.test(`${type} ${name}`)) { skipped.push({ key, name, sub: type, value, why: 'Tax-saver FD: locked for 5 years' }); continue }
      const m = parseDate(parseDyn(i.dynamicFields).maturityDate)
      if (m && m <= needBy) sources.push({ key, kind: 'fd', cls: 'fd-due', name, sub: type, value, gain: 0, maturity: m, reach: `when it matures on ${m.getDate()} ${m.toLocaleString('en-GB', { month: 'short' })}` })
      else sources.push({ key, kind: 'fd', cls: 'fd-break', name, sub: type, value, gain: 0, maturity: m, reach: 'the same or next working day', noDate: !m })
      continue
    }
    if (LOCKED_RE.test(`${type} ${name}`)) { skipped.push({ key, name, sub: type, value, why: `${type || 'It'} is locked in, so it is left out` }); continue }
    if (/real estate|property|land|plot|flat|house/i.test(type)) { skipped.push({ key, name, sub: type, value, why: 'Property: it can take months to sell' }); continue }
    if (/gold|silver/i.test(type)) { skipped.push({ key, name, sub: type, value, why: 'Gold and silver are not used here. You can sell them if you need to.' }); continue }
    if (/money lent/i.test(type)) { skipped.push({ key, name, sub: type, value, why: 'Money lent comes back only when they pay it' }); continue }
    skipped.push({ key, name, sub: type, value, why: 'Not something to take out quickly' })
  }
  return { sources, skipped }
}

/**
 * The order to take money in, for this market. Equity and stocks in a loss go to skipped.
 * Returns { order: [source with step 1..n and why], skipped }.
 */
// ", 2.3% below its high", or ", at its high" when it is there (a hair above it shows as a small minus)
const belowText = (b, pre = '') => (b == null ? '' : b < 0.05 ? ', at its high' : `, ${pre}${b.toFixed(1)}% below its high`)

export function rankSources({ sources, skipped }, market) {
  const out = [], skip = [...skipped]
  const eq = sources.filter((s) => s.cls === 'equity' || s.cls === 'stock')
  const inLoss = eq.filter((s) => s.gain < 0)
  inLoss.forEach((s) => skip.push({ key: s.key, name: s.name, sub: s.sub, value: s.value,
    why: `${Math.abs(s.gainPct || 0).toFixed(0)}% in loss${market === 'down' ? ' and the market is down' : ''}: selling now would make the loss real` }))
  const inProfit = eq.filter((s) => s.gain >= 0)
  const add = (list, why) => list.forEach((s) => out.push({ ...s, why: typeof why === 'function' ? why(s) : why }))
  const by = (f) => (a, b) => f(a) - f(b)
  add(sources.filter((s) => s.cls === 'cash'), 'Cash in savings: no cost')
  add(sources.filter((s) => s.cls === 'fd-due').sort(by((s) => s.maturity)), 'Matures before you need the money: no penalty')
  add(sources.filter((s) => s.cls === 'liquid').sort(by((s) => -s.value)), 'Liquid fund: in your bank the next working day, almost no cost')
  add(sources.filter((s) => s.cls === 'arbitrage').sort(by((s) => -s.value)), 'Arbitrage fund: low risk, in 1 to 2 working days')
  const stable = sources.filter((s) => s.cls === 'debt').sort(by((s) => -s.value))
  const stableWhy = market === 'good' ? 'Hybrid, multi-asset or debt fund: kept for after equity while the market is good' : 'Hybrid, multi-asset or debt fund: steadier, so it goes before equity while the market is down'
  const breakFd = sources.filter((s) => s.cls === 'fd-break').sort(by((s) => s.value))
  const fdWhy = (s) => (s.noDate ? 'FD broken early: costs its penalty (add its maturity date on Other Investments)' : 'FD broken early: costs its penalty, a small cut in its interest')
  if (market === 'good') {
    const over = inProfit.filter((s) => s.kind === 'mf' && s.over > 0 && s.lt >= 0.99).sort(by((s) => -s.over))
    // the part above its target first; the rest of the fund waits with the other equity
    over.forEach((s) => out.push({ ...s, value: s.over, gain: (s.gain * s.over) / s.value, key: s.key + ':over', why: 'Above its target and held over a year: long-term gains, and it brings the portfolio back to its target' }))
    // nearest their high first; one with no high on record (a stock, or no data) last
    add(inProfit.map((s) => (over.includes(s) ? { ...s, value: s.value - s.over, gain: (s.gain * (s.value - s.over)) / s.value } : s)).filter((s) => s.value > 1).sort(by((s) => s.below ?? 100)),
      (s) => `${s.kind === 'stock' ? 'Stock' : 'Equity fund'} in profit${belowText(s.below)}: good market`)
    add(stable, stableWhy)
    add(breakFd, fdWhy)
  } else {
    add(stable, stableWhy)
    add(breakFd, fdWhy)
    add(inProfit.sort(by((s) => s.below ?? 100)), (s) => `In profit${belowText(s.below, 'only ')}: used only because the safer money is not enough`)
  }
  return { order: out.map((s, i) => ({ ...s, step: i + 1 })), skipped: skip }
}

/**
 * Take `amount` from the ranked sources. skip: Set of keys left out by hand; set: { key: amount typed by hand }.
 * Amounts typed by hand are kept first (0 = not this one); the rest of `amount` comes from the other places, step by step.
 * Within a step, equity funds, stocks and the steadier funds share the money out in proportion to their value (a part
 * from each, so the family's mix stays the same, and no one fund is emptied), leaving out parts too small to bother
 * with. Cash, liquid and arbitrage funds, the part above a target and FDs are used one after the other. A place added by
 * hand (manual) is never used on its own: only for the amount typed on it.
 * Returns { lines: [{ ...source, take, fixed? , off? }], total, short }.
 */
const SPLIT = new Set(['equity', 'stock', 'debt'])
const tierOf = (s) => (String(s.key).endsWith(':over') ? 'over' : s.cls)
/** `amount` (whole rupees, at most what the places hold) shared out over places in proportion to their value: Map key -> rupees */
export function shareOut(places, amount) {
  let members = places.slice()
  // a part under ₹10,000 is not worth a separate redemption: the smallest places drop out, while the rest can still pay
  // (a small amount ends up coming from one fund)
  const min = 10000
  for (;;) {
    const room = members.reduce((t, s) => t + s.value, 0)
    if (!members.some((s) => (amount * s.value) / room < min)) break
    const drop = members.reduce((a, s) => (s.value < a.value ? s : a))
    const rest = members.filter((s) => s !== drop)
    if (!rest.length || rest.reduce((t, s) => t + Math.floor(s.value), 0) < amount) break
    members = rest
  }
  const room = members.reduce((t, s) => t + s.value, 0)
  const out = new Map(members.map((s) => [s.key, Math.min(Math.floor(s.value), Math.floor((amount * s.value) / room))]))
  let left = amount - [...out.values()].reduce((t, v) => t + v, 0)
  for (const s of members.slice().sort((a, b) => b.value - a.value)) {
    if (left <= 0) break
    const add = Math.min(left, Math.floor(s.value) - out.get(s.key))
    if (add > 0) { out.set(s.key, out.get(s.key) + add); left -= add }
  }
  return out
}
export function takeMoney(order, amount, { skip = new Set(), set = {} } = {}) {
  const need = Math.max(0, num(amount))
  const typed = (s) => !skip.has(s.key) && set[s.key] != null
  const reserved = order.reduce((t, s) => t + (typed(s) ? Math.max(0, Math.min(num(set[s.key]), s.value)) : 0), 0)
  let left = Math.round(Math.max(0, need - reserved))
  const take = new Map()
  for (let i = 0; i < order.length;) {
    const t = tierOf(order[i])
    let j = i
    while (j < order.length && tierOf(order[j]) === t) j++
    // a place added by hand (manual: a fund in a loss, gold) is used only for the amount typed on it
    const free = order.slice(i, j).filter((s) => !skip.has(s.key) && set[s.key] == null && !s.manual)
    if (left > 0 && free.length) {
      if (SPLIT.has(t)) {
        const amt = Math.min(left, free.reduce((x, s) => x + Math.floor(s.value), 0))
        for (const [k, v] of shareOut(free, amt)) take.set(k, v)
        left -= amt
      } else {
        for (const s of free) {
          const v = Math.max(0, Math.round(Math.min(left, s.value)))
          take.set(s.key, v); left -= v
          if (left <= 0) break
        }
      }
    }
    i = j
  }
  const lines = order.map((s) => {
    if (skip.has(s.key)) return { ...s, take: 0, off: true }
    if (set[s.key] != null) return { ...s, take: Math.max(0, Math.round(Math.min(num(set[s.key]), s.value))), fixed: true }
    return { ...s, take: take.get(s.key) || 0 }
  })
  const total = lines.reduce((t, l) => t + l.take, 0)
  return { lines, total, short: Math.max(0, need - total) }
}

/** What borrowing against funds and FDs could give, roughly (lenders vary): about half of equity funds, 80% of debt
    and liquid funds, 90% of an FD. And the EMI to repay `amount` in 12 months at a rate. */
export function borrowOptions(sources) {
  const eq = sources.filter((s) => s.kind === 'mf' && s.cls === 'equity').reduce((t, s) => t + s.value, 0)
  const debt = sources.filter((s) => s.kind === 'mf' && s.cls !== 'equity').reduce((t, s) => t + s.value, 0)
  const fd = sources.filter((s) => s.kind === 'fd').reduce((t, s) => t + s.value, 0)
  return { mf: eq * 0.5 + debt * 0.8, fd: fd * 0.9 }
}
export function emiFor(amount, ratePct = 10.5, months = 12) {
  const r = ratePct / 1200
  return amount > 0 ? (amount * r) / (1 - (1 + r) ** -months) : 0
}
