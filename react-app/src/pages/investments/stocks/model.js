// Stocks as the pages show them, in the same shape as Mutual Funds (../mf/model.js), so both use the same cards, tables
// and summary (../mf/ui.jsx):
//   Current cost  what the shares held today cost
//   Invested      the money put in: the current cost less the profit already booked (as in Mutual Funds)
//   Total profit  unrealised (value less current cost) plus realised (booked when sold)
// Plain data in, plain data out. Tests: model.test.js.
import { stockReturns, belowHighs } from '../../../utils/stockReturns.js'
import { parseDate } from '../../../utils/mfMetrics.js'
import { vsIndex, together } from '../../../utils/fundVsIndex.js'

const num = (v) => Number(v) || 0
/** a share price as it is (₹1,745, not ₹1.7K) */
export const price = (v) => `₹${num(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const isSell = (t) => String(t.type || '').toUpperCase() === 'SELL'
const costOf = (h) => (num(h.totalInvestment) > 1 ? num(h.totalInvestment) : num(h.currentValue))
const sum = (xs, f) => xs.reduce((s, x) => s + f(x), 0)
const booked = (txns) => sum(txns.filter((t) => isSell(t) && t.realizedPL != null), (t) => num(t.realizedPL))
const why = (r) => (r.why === 'new' ? 'too-new' : r.why)
const off = (x) => (x == null ? null : Math.max(0, -x * 100))   // 12.4 = 12.4% below the high

/**
 * bench: Map(code -> prices) of the Nifty 500 and Nifty 50 index funds (utils/benchmarks.js), or null: each stock is
 * compared with the same money in the Nifty 500 (vs, in the shape Mutual Funds uses).
 * portfolioData: [{ portfolioId, portfolioName, ownerName, platform, holdings, txns, … }]; highs(h): utils/stockHighs.js.
 * Returns { ports, stocks, sold, tot, undated, portBy(id), stockBy(symbol), group(stocks) → { xirr, index } }
 *   port:  { id, p, name, owner, platform, value, cost, realised, moneyIn, xirr, cagr, why, undated, pos }
 *   pos:   { key, h, pid, code, name, exchange, sector, units, avg, price, value, cost, realised, moneyIn, xirr, cagr, why, low, below, yr, txns }
 *   stock: one row a stock over every portfolio (the same fields, pos: its positions)
 *   sold:  stocks no longer held anywhere: { code, name, gl, last, txns }
 */
export const BENCH_IDS = '120716,147625'
const N500 = '147625', NAMES = { 147625: 'Nifty 500', 120716: 'Nifty 50' }
const foreign = (code) => /^(?!NSE:|BOM:|BSE:)[A-Z]+:/i.test(String(code || ''))
export function buildStocks({ portfolioData, highs = () => null, bench = null, now = new Date() }) {
  // one stock's purchases and sales in the index: the Nifty 500 since 2019, the Nifty 50 for money that went in before
  const rows = (txns) => txns.map((t) => ({ date: t.date, type: t.type, totalAmount: num(t.netAmount) || num(t.totalAmount), units: num(t.quantity) }))
  const against = (code, txns, own) => {
    if (!bench || foreign(code)) return null
    const r = vsIndex({ txns: rows(txns), own, indexes: [N500, '120716'], bench, now })
    return r && { ...r, name: NAMES[r.code], what: `in a ${NAMES[r.code]} index fund`, first: r.code === N500, want: NAMES[N500], who: 'this stock' }
  }
  const shown = (vs) => (vs?.ahead != null ? vs : null)
  // several stocks, the sold ones too, each in the index
  const groupVs = (txns, held, own, who) => {
    if (!bench || own == null) return null
    const by = {}
    for (const t of txns) (by[`${t.portfolioId}::${t.symbol}`] ||= []).push(t)
    const value = Object.fromEntries(held.map((x) => [x.key, x.value]))
    const g = together(Object.entries(by).map(([k, ts]) => ({ txns: rows(ts), value: value[k] || 0, vs: against(ts[0].symbol, ts, null) })), now)
    if (g.index == null || g.xirr == null || Math.abs(g.xirr - own) > 0.003) return null
    return { xirr: g.index, ahead: own - g.index, first: true, name: 'the Nifty 500', what: 'in a Nifty 500 index fund (the Nifty 50 for money that went in before Sep 2019)', who }
  }
  const txt = (h) => ({ code: h.symbol, name: h.companyName || h.symbol, exchange: h.exchange || '', sector: h.sector || '' })
  const high = (h) => { const low = belowHighs(h, highs(h)); return { low, below: off(low?.all), yr: off(low?.yr) } }
  const ports = (portfolioData || []).map((p) => {
    const holdings = (p.holdings || []).filter((h) => num(h.quantity) > 0), txns = p.txns || [], ret = stockReturns(holdings, txns, now)
    const pos = holdings.map((h) => {
      const r = ret.of(h), own = txns.filter((t) => t.symbol === h.symbol), cost = costOf(h), realised = booked(own), units = num(h.quantity)
      return { key: `${p.portfolioId}::${h.symbol}`, h, pid: p.portfolioId, ...txt(h), units, avg: num(h.avgBuyPrice) || (units ? cost / units : 0), price: num(h.currentPrice),
        value: num(h.currentValue), cost, realised, moneyIn: cost - realised, xirr: r.xirr, cagr: r.cagr, why: why(r), vs: r.why ? null : shown(against(h.symbol, own, r.xirr)), ...high(h), txns: own }
    })
    const cost = sum(pos, (x) => x.cost), realised = booked(txns)
    return { id: p.portfolioId, p, name: p.portfolioName, owner: p.ownerName || '', platform: p.platform && p.platform !== '—' ? p.platform : '', value: sum(pos, (x) => x.value), cost, realised, moneyIn: cost - realised,
      xirr: ret.total.xirr, cagr: ret.total.cagr, why: why(ret.total), vs: groupVs(txns, pos, ret.total.xirr, 'this portfolio'), undated: ret.undated, pos, txns }
  })
  const all = ports.flatMap((q) => q.pos), allTx = ports.flatMap((q) => q.txns)
  const by = new Map()
  for (const x of all) by.set(x.code, [...(by.get(x.code) || []), x])
  const stocks = [...by.values()].map((pos) => {
    if (pos.length === 1) return { ...pos[0], pos }
    // the same stock in several portfolios, taken together
    const units = sum(pos, (x) => x.units), cost = sum(pos, (x) => x.cost), value = sum(pos, (x) => x.value), realised = sum(pos, (x) => x.realised), txns = pos.flatMap((x) => x.txns)
    const h = { ...pos[0].h, portfolioId: 'all', quantity: units, totalInvestment: cost, currentValue: value }
    const r = stockReturns([h], txns.map((t) => ({ ...t, portfolioId: 'all' })), now).of(h)
    return { ...pos[0], key: `all::${pos[0].code}`, h, pid: null, units, avg: units ? cost / units : 0, value, cost, realised, moneyIn: cost - realised, xirr: r.xirr, cagr: r.cagr, why: why(r), vs: r.why ? null : shown(against(pos[0].code, txns, r.xirr)), txns, pos }
  })
  const gone = {}
  for (const t of allTx) if (!by.has(t.symbol)) (gone[t.symbol] ||= []).push(t)
  const sold = Object.entries(gone).filter(([, ts]) => ts.some(isSell)).map(([code, txns]) => {
    const last = txns.filter(isSell).map((t) => parseDate(t.date)).filter(Boolean).sort((a, b) => b - a)[0] || null
    return { code, name: txns.find((t) => t.companyName)?.companyName || code, gl: booked(txns), last, txns }
  }).sort((a, b) => (b.last || 0) - (a.last || 0))
  const t = stockReturns(all.map((x) => x.h), allTx, now), cost = sum(ports, (q) => q.cost), realised = sum(ports, (q) => q.realised)
  const tot = { value: sum(ports, (q) => q.value), cost, realised, moneyIn: cost - realised, xirr: t.total.xirr, cagr: t.total.cagr, why: why(t.total), vs: groupVs(allTx, all, t.total.xirr, 'these stocks') }
  // some of them taken together (what is picked in the filter): { xirr, index }
  const group = (xs) => { const pos = xs.flatMap((x) => x.pos || [x]), ts = pos.flatMap((x) => x.txns), r = stockReturns(pos.map((x) => x.h), ts, now).total; return { xirr: r.xirr, index: groupVs(ts, pos, r.xirr, '')?.xirr ?? null } }
  return { ports, stocks, sold, tot, group, undated: t.undated, txns: allTx, portBy: (id) => ports.find((q) => q.id === id) || null, stockBy: (code) => stocks.find((s) => s.code === code) || null }
}
