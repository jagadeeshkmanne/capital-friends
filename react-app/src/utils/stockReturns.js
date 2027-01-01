// Stocks: XIRR and CAGR for each stock held and for all of them together, and how far each is below its 52-week and
// all-time high. Plain data in, plain data out (pages/investments/stocks/model.js; tests:
// stockReturns.test.js). The limits are the ones Mutual Funds uses (utils/fundsDashboard.js).
import { computeXIRR, computeCAGR, parseDate } from './mfMetrics.js'
import { MIN_HISTORY_DAYS } from './fundsDashboard.js'

const DAY = 86400000
const num = (v) => Number(v) || 0
const isSell = (t) => String(t.type || '').toUpperCase() === 'SELL'
const costOf = (h) => (num(h.totalInvestment) > 1 ? num(h.totalInvestment) : num(h.currentValue))
/** why a stock has no yearly return, in words */
export const WHY = {
  new: 'Held for less than 90 days: a yearly return would mislead',
  dates: 'Its purchase dates are not known: it came from a holdings file. Import your tradebook to see it',
  history: 'Its purchases do not add up to the shares held. Import your tradebook to see it',
  price: 'No price just now',
}
export const stockKey = (h) => `${h.portfolioId}::${h.symbol}`

/** Purchases that carry no real purchase date: a holdings file or a CDSL / NSDL statement gives what is held, not when it
 *  was bought, so all its rows got one date. A row marked "Imported" counts as undated when another imported row of the
 *  portfolio has the same date, or when that date is less than a year old. */
export function undated(txns, now) {
  const days = {}
  const marked = txns.filter((t) => !isSell(t) && /^imported/i.test(String(t.notes || '')))
  for (const t of marked) { const k = `${t.portfolioId}|${t.date}`; days[k] = (days[k] || 0) + 1 }
  return new Set(marked.filter((t) => days[`${t.portfolioId}|${t.date}`] > 1 || !(now - parseDate(t.date) > 365 * DAY)))
}

/** The purchases still held, first bought first sold: { units, cost, date } (date: the average, weighted by cost) */
function lotsHeld(rows) {
  const lots = []
  for (const r of rows) {
    if (!r.sell) { if (r.units > 0) lots.push({ units: r.units, cost: r.amount, date: r.date }); continue }
    let q = r.units
    while (q > 1e-9 && lots.length) {
      const l = lots[0], take = Math.min(q, l.units)
      l.cost *= 1 - take / l.units; l.units -= take; q -= take
      if (l.units <= 1e-9) lots.shift()
    }
  }
  const cost = lots.reduce((s, l) => s + l.cost, 0)
  return { units: lots.reduce((s, l) => s + l.units, 0), cost, date: cost > 0 ? new Date(lots.reduce((s, l) => s + (l.cost / cost) * l.date.getTime(), 0)) : null }
}

/**
 * holdings and transactions as the sheet gives them (one portfolio's, or several). Returns
 *   of(holding) -> { xirr, cagr, why }   fractions a year; why: 'dates' (imported without purchase dates), 'history' (its
 *                  purchases do not add up to what is held), 'new' (held under 90 days), or null
 *   total       -> the same for all the stocks: XIRR counts the sold ones too, CAGR is on what is held
 *   undated     -> how many of the stocks held have no purchase dates
 */
export function stockReturns(holdings, transactions, now = new Date()) {
  const noDate = undated(transactions || [], now)
  const by = {}
  for (const t of transactions || []) {
    const date = parseDate(t.date), amount = num(t.netAmount) || num(t.totalAmount), units = num(t.quantity)
    if (!date || !(units > 0)) continue
    ;(by[stockKey(t)] ||= []).push({ date, sell: isSell(t), amount, units, noDate: noDate.has(t) })
  }
  // oldest first; on one day the purchases first
  for (const k of Object.keys(by)) by[k].sort((a, b) => a.date - b.date || a.sell - b.sell)
  const flows = (rows) => rows.filter((r) => r.amount > 0).map((r) => ({ date: r.date, amount: r.sell ? r.amount : -r.amount }))
  const early = (rows) => rows.reduce((m, r) => Math.min(m, r.date.getTime()), Infinity)
  const out = new Map()
  let all = [], heldCost = 0, heldAt = 0, why = null, noDates = 0
  const held = (holdings || []).filter((h) => num(h.quantity) > 0)
  for (const h of held) {
    const rows = by[stockKey(h)] || [], value = num(h.currentValue), q = num(h.quantity)
    const lots = lotsHeld(rows)
    const r = { xirr: null, cagr: null, why: null }
    if (!rows.length || Math.abs(lots.units - q) > Math.max(0.01, q * 0.02)) r.why = 'history'
    else if (rows.some((x) => x.noDate)) r.why = 'dates'
    else if (!(value > 0)) r.why = 'price'
    else if ((now - early(rows)) / DAY < MIN_HISTORY_DAYS) r.why = 'new'
    else { r.xirr = computeXIRR([...flows(rows), { date: now, amount: value }]); r.cagr = computeCAGR(costOf(h), value, lots.date, now) }
    if (r.why === 'dates') noDates++
    if (r.why && r.why !== 'new' && !why) why = r.why
    if (lots.date) { const c = costOf(h); heldCost += c; heldAt += c * lots.date.getTime() }
    out.set(stockKey(h), r)
  }
  for (const rows of Object.values(by)) { all = all.concat(rows); if (!why && rows.some((x) => x.noDate)) why = 'dates' }
  const value = held.reduce((s, h) => s + num(h.currentValue), 0)
  const total = { xirr: null, cagr: null, why }
  if (!why && all.length) {
    if ((now - early(all)) / DAY < MIN_HISTORY_DAYS) total.why = 'new'
    else {
      total.xirr = computeXIRR(value > 0 ? [...flows(all), { date: now, amount: value }] : flows(all))
      if (heldCost > 0) total.cagr = computeCAGR(held.reduce((s, h) => s + costOf(h), 0), value, new Date(heldAt / heldCost), now)
    }
  }
  return { of: (h) => out.get(stockKey(h)) || { xirr: null, cagr: null, why: 'history' }, total, undated: noDates }
}

/** How far a stock is below its highs: { yr, all } as fractions (0 = at the high, -0.12 = 12% below) with the highs
 *  themselves, or null when they are not known. hi: [price, 52-week high, all-time high] in the stock's own currency
 *  (gas-webapp Stocks.js getStockHighs). An Indian stock's price is the holding's own, the newest one; a foreign one's is
 *  in rupees there, so the price that came with the highs is used. */
export function belowHighs(h, hi) {
  if (!hi) return null
  const inr = /^(NSE|BOM|BSE):/i.test(String(h.gfSymbol || '')) || !String(h.gfSymbol || '').includes(':')
  const p = inr && num(h.currentPrice) > 0 ? num(h.currentPrice) : num(hi[0]), yrHigh = Math.max(num(hi[1]), num(hi[1]) > 0 ? p : 0), allHigh = Math.max(num(hi[2]), num(hi[2]) > 0 ? yrHigh : 0)
  if (!(p > 0) || !(yrHigh > 0 || allHigh > 0)) return null
  return { yr: yrHigh > 0 ? p / yrHigh - 1 : null, all: allHigh > 0 ? p / allHigh - 1 : null, yrHigh, allHigh, inr }
}
