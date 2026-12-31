// "Same money in the index": what a fund's own purchases and sales would have made in an index fund. Every purchase buys
// the index on the same day, and every sale sells the same share of it (half the fund's units sold: half the index), so
// money taken out early counts alike on both sides and the index side can never run below zero.
// Plain data in, plain data out (pages/investments/mf/useFundExtras.js, tests: fundVsIndex.test.js).
import { computeXIRR, parseDate } from './mfMetrics.js'

const DAY = 86400
const num = (v) => Number(v) || 0
const dayOf = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 1000   // the date itself, as the price histories keep it
const isSell = (t) => String(t.type || '').toUpperCase() === 'SELL'

/** A fund's transactions, oldest first (on one day the purchases first), as { t, date, sell, amount, units } */
export function rowsOf(txns) {
  return (txns || []).map((x) => ({ date: parseDate(x.date), sell: isSell(x), amount: num(x.totalAmount), units: num(x.units) }))
    .filter((x) => x.date && (x.amount > 0 || x.units > 0)).map((x) => ({ ...x, t: dayOf(x.date) }))
    .sort((a, b) => a.t - b.t || a.sell - b.sell)
}
/** the fund's own money in (−) and out (+), as its XIRR counts it */
export const flowsOf = (rows) => rows.filter((x) => x.amount > 0).map((x) => ({ date: x.date, amount: x.sell ? x.amount : -x.amount }))

/** the last price on or before day t: its place in the list, or -1 */
function at(h, t) {
  let lo = 0, hi = h.times.length - 1, best = -1
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (h.times[mid] <= t) { best = mid; lo = mid + 1 } else hi = mid - 1 }
  return best
}

/** The same rows in the index h ({ times: [UTC day seconds, ascending], navs }): { flows, value, from } today, or null when it
 *  cannot be told: money went in before the index's first price, its prices are old, or a sale's units are not known. */
export function inIndex(rows, h, now = new Date()) {
  if (!rows?.length || !h?.times?.length) return null
  const last = h.times.length - 1
  if (now.getTime() / 1000 - h.times[last] > 10 * DAY || !(h.navs[last] > 0)) return null
  let mine = 0, idx = 0
  const flows = []
  for (const x of rows) {
    // a first price up to five days later still serves (a holiday on the day the index fund began)
    const i = at(h, x.t), k = i >= 0 ? i : h.times[0] - x.t <= 5 * DAY ? 0 : -1
    if (k < 0 || !(h.navs[k] > 0)) return null
    if (!x.sell) {
      mine += x.units
      if (x.amount > 0) { idx += x.amount / h.navs[k]; flows.push({ date: x.date, amount: -x.amount }) }
      continue
    }
    if (!(mine > 0)) continue                 // a sale of units whose purchase is not recorded: nothing to sell here either
    if (!(x.units > 0)) return null
    const share = Math.min(1, x.units / mine)
    const out = idx * share * h.navs[k]
    mine = Math.max(0, mine - x.units); idx *= 1 - share
    if (out > 0) flows.push({ date: x.date, amount: out })
  }
  if (!flows.length) return null
  return { flows, value: idx * h.navs[last], from: rows[0].t }
}

/** XIRR (a fraction, 0.12 = 12% a year) of money in and out plus today's value; null when it cannot be worked out */
export const xirrOf = (flows, value, now = new Date()) => computeXIRR(value > 0 ? [...flows, { date: now, amount: value }] : flows)

/**
 * A fund against its index: { code, xirr, ahead, from, side } or null.
 *   indexes: the codes to try, best first; bench: Map(code -> history); own: the fund's own XIRR as shown (a fraction).
 *   A fund too new for an XIRR has none to compare: ahead is null then, and its side still counts in a group's total.
 */
export function vsIndex({ txns, own, indexes, bench, now = new Date() }) {
  if (!bench) return null
  const rows = rowsOf(txns)
  for (const code of indexes || []) {
    const side = inIndex(rows, bench.get(code), now)
    if (!side) continue
    const x = xirrOf(side.flows, side.value, now), ok = x != null && Number.isFinite(x)
    return { code, xirr: ok ? x : null, ahead: ok && own != null && Number.isFinite(own) ? own - x : null, from: side.from, side }
  }
  return null
}

/**
 * Several funds taken together, each against its own index. list: [{ txns, value, vs }] (vs: vsIndex's, or null).
 * A fund with no index (a gold fund, one already sold) stays on the index side as it is, so only the others make a
 * difference. { xirr, index }: their own XIRR, and the index's; index is null when less than half of the money today is
 * in funds that have one.
 */
export function together(list, now = new Date()) {
  const flows = [], idx = []
  let value = 0, idxValue = 0, with_ = 0
  for (const x of list) {
    const own = flowsOf(rowsOf(x.txns)), v = num(x.value), side = x.vs?.side
    flows.push(...own); value += v
    idx.push(...(side ? side.flows : own)); idxValue += side ? side.value : v
    if (side) with_ += v
  }
  return { xirr: xirrOf(flows, value, now), index: with_ > 0 && with_ >= value / 2 ? xirrOf(idx, idxValue, now) : null }
}
