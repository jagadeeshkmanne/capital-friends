import { describe, it, expect } from 'vitest'
import { rowsOf, flowsOf, inIndex, xirrOf, vsIndex, together } from './fundVsIndex'

const DAY = 86400
const sec = (iso) => Date.parse(iso + 'T00:00:00Z') / 1000
/** a price every day from a to b: f(days since a) */
function prices(a, b, f) { const times = [], navs = []; for (let t = sec(a), i = 0; t <= sec(b); t += DAY, i++) { times.push(t); navs.push(f(i)) } return { times, navs } }
const grow = (yearly, from = 10) => (i) => from * Math.pow(1 + yearly, i / 365.25)
const buy = (d, amount, nav, x = {}) => ({ date: d.split('-').reverse().join('/'), type: 'BUY', totalAmount: amount, units: amount / nav, ...x })
const sell = (d, units, nav) => ({ date: d.split('-').reverse().join('/'), type: 'SELL', totalAmount: units * nav, units })
const now = new Date(2026, 11, 31, 12)
const navOn = (h, d) => h.navs[h.times.indexOf(sec(d))]

describe('fundVsIndex', () => {
  const idx = prices('2020-01-01', '2026-12-30', grow(0.12))
  it('one purchase: the index side earns what the index earned', () => {
    const r = inIndex(rowsOf([buy('2022-01-03', 100000, 50)]), idx, now)
    expect(r.value).toBeCloseTo(100000 * idx.navs[idx.navs.length - 1] / navOn(idx, '2022-01-03'), 4)
    expect(xirrOf(r.flows, r.value, now) * 100).toBeCloseTo(12, 1)
  })
  it('a fund that is the index itself is level with it: SIPs, part sales, all sold and bought again', () => {
    const t = []
    for (let m = 0; m < 48; m++) { const d = new Date(Date.UTC(2021, m, 5)).toISOString().slice(0, 10); t.push(buy(d, 10000, navOn(idx, d))) }
    const held = () => t.reduce((s, x) => s + (x.type === 'BUY' ? x.units : -x.units), 0)
    t.push(sell('2025-02-10', held() * 0.4, navOn(idx, '2025-02-10')))
    t.push(sell('2025-08-11', held(), navOn(idx, '2025-08-11')))
    t.push(buy('2025-09-01', 300000, navOn(idx, '2025-09-01')))
    const own = xirrOf(flowsOf(rowsOf(t)), held() * idx.navs[idx.navs.length - 1], now)
    const r = vsIndex({ txns: t, own, indexes: ['a'], bench: new Map([['a', idx]]), now })
    expect(r.ahead).toBeCloseTo(0, 6)
    expect(own * 100).toBeCloseTo(12, 1)
  })
  it('a sale takes the same share of the index, never more than is there', () => {
    const flat = prices('2020-01-01', '2026-12-30', () => 10)      // the index stood still while the fund rose tenfold
    const r = inIndex(rowsOf([buy('2022-01-03', 1000, 1), sell('2024-01-03', 500, 10)]), flat, now)
    expect(r.flows).toHaveLength(2)
    expect(r.flows[1].amount).toBeCloseTo(500, 6)                  // half of the ₹1,000 in the index, not the fund's ₹5,000
    expect(r.value).toBeCloseTo(500, 6)
    const over = inIndex(rowsOf([buy('2022-01-03', 1000, 1), sell('2024-01-03', 5000, 1)]), flat, now)
    expect(over.value).toBeCloseTo(0, 9)
  })
  it('on one day the purchase counts before the sale', () => {
    const r = inIndex(rowsOf([sell('2022-01-03', 50, 10), buy('2022-01-03', 1000, 10)]), idx, now)
    expect(r.flows[1].amount).toBeCloseTo(500, 6)
  })
  it('cannot tell: money before the first price, old prices, a sale without units, nothing bought', () => {
    const late = prices('2023-01-02', '2026-12-30', grow(0.1)), old = prices('2020-01-01', '2026-11-30', grow(0.1))
    const t = rowsOf([buy('2022-01-03', 1000, 10)])
    expect(inIndex(t, late, now)).toBe(null)
    expect(inIndex(rowsOf([buy('2022-12-30', 1000, 10)]), late, now)).not.toBe(null)   // the first price came 3 days later: near enough
    expect(inIndex(t, old, now)).toBe(null)
    expect(inIndex(t, null, now)).toBe(null)
    expect(inIndex([], idx, now)).toBe(null)
    expect(inIndex(rowsOf([buy('2022-01-03', 1000, 10), { date: '03/01/2024', type: 'SELL', totalAmount: 500, units: 0 }]), idx, now)).toBe(null)
    expect(inIndex(rowsOf([sell('2022-01-03', 10, 10)]), idx, now)).toBe(null)
  })
  it('takes the next index when the first began too late, and says which', () => {
    const late = prices('2023-01-02', '2026-12-30', grow(0.2))
    const bench = new Map([['m', late], ['n', idx]])
    const r = vsIndex({ txns: [buy('2021-03-01', 1000, 10)], own: 0.15, indexes: ['m', 'n'], bench, now })
    expect(r.code).toBe('n'); expect(r.ahead * 100).toBeCloseTo(3, 1); expect(r.from).toBe(sec('2021-03-01'))
    expect(vsIndex({ txns: [buy('2024-03-01', 1000, 10)], own: 0.15, indexes: ['m', 'n'], bench, now }).code).toBe('m')
    expect(vsIndex({ txns: [buy('2024-03-01', 1000, 10)], own: 0.15, indexes: [], bench, now })).toBe(null)
    expect(vsIndex({ txns: [buy('2024-03-01', 1000, 10)], own: 0.15, indexes: ['m'], bench: null, now })).toBe(null)
    // too new for its own XIRR: nothing to compare, but it still counts in a group
    const fresh = vsIndex({ txns: [buy('2026-12-01', 1000, 10)], own: null, indexes: ['m'], bench, now })
    expect(fresh.ahead).toBe(null); expect(fresh.side.value).toBeGreaterThan(1000)
  })
  it('several funds together: their XIRR and their indexes; a fund without one stays as it is', () => {
    const f1 = [buy('2022-01-03', 100000, 10)], f2 = [buy('2023-01-03', 50000, 10)], bench = new Map([['a', idx]])
    const v1 = vsIndex({ txns: f1, own: 0.1, indexes: ['a'], bench, now }), v2 = vsIndex({ txns: f2, own: 0.1, indexes: ['a'], bench, now })
    const g = together([{ txns: f1, value: 150000, vs: v1 }, { txns: f2, value: 60000, vs: v2 }], now)
    expect(g.index * 100).toBeCloseTo(12, 1)
    expect(g.xirr).toBeCloseTo(xirrOf([...flowsOf(rowsOf(f1)), ...flowsOf(rowsOf(f2))], 210000, now), 9)
    const own = xirrOf([...flowsOf(rowsOf(f1)), ...flowsOf(rowsOf(f2))], 210000, now)
    const part = together([{ txns: f1, value: 150000, vs: v1 }, { txns: f2, value: 60000, vs: null }], now)
    expect(part.xirr).toBeCloseTo(own, 9); expect(part.index).toBeCloseTo(xirrOf([...v1.side.flows, ...flowsOf(rowsOf(f2))], v1.side.value + 60000, now), 9)   // f2 counts alike on both sides
    expect(together([{ txns: f1, value: 50000, vs: v1 }, { txns: f2, value: 60000, vs: null }], now).index).toBe(null)   // most of the money has no index
    expect(together([{ txns: f2, value: 60000, vs: null }], now).index).toBe(null)
    expect(together([], now)).toEqual({ xirr: null, index: null })
  })
  it('reads dates as the sheet writes them, and skips rows without a date or money', () => {
    const r = rowsOf([{ date: '05/03/2021', type: 'BUY', totalAmount: 10, units: 1 }, { date: '', type: 'BUY', totalAmount: 10, units: 1 }, { date: '06/03/2021', type: 'BUY', totalAmount: 0, units: 0 }])
    expect(r).toHaveLength(1); expect(r[0].t).toBe(sec('2021-03-05'))
    expect(rowsOf(null)).toEqual([])
  })
})
