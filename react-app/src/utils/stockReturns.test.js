import { describe, it, expect } from 'vitest'
import { stockReturns, belowHighs } from './stockReturns'

const now = new Date(2026, 11, 31)
const T = (symbol, date, type, quantity, price, x = {}) => ({ portfolioId: 'P1', symbol, date, type, quantity, pricePerShare: price, totalAmount: quantity * price, netAmount: quantity * price, notes: '', ...x })
const H = (symbol, quantity, cost, price, x = {}) => ({ portfolioId: 'P1', symbol, quantity, totalInvestment: cost, currentPrice: price, currentValue: quantity * price, ...x })

describe('stockReturns', () => {
  it('one purchase two years ago that grew 21%: 10% a year, both ways', () => {
    const h = H('TCS', 10, 10000, 1210), r = stockReturns([h], [T('TCS', '31/12/2024', 'BUY', 10, 1000)], now)
    expect(r.of(h).xirr * 100).toBeCloseTo(10, 1); expect(r.of(h).cagr * 100).toBeCloseTo(10, 1); expect(r.total.xirr).toBeCloseTo(r.of(h).xirr, 9); expect(r.of(h).why).toBe(null)
  })
  it('brokerage counts as money put in', () => {
    const h = H('TCS', 10, 10100, 1210), a = stockReturns([h], [T('TCS', '31/12/2024', 'BUY', 10, 1000, { netAmount: 10100 })], now)
    expect(a.of(h).xirr).toBeLessThan(0.0999)
  })
  it('a part sale: XIRR counts the money taken out, CAGR is on the shares still held, first bought first sold', () => {
    const t = [T('INFY', '01/01/2023', 'BUY', 10, 100), T('INFY', '01/01/2025', 'BUY', 10, 200), T('INFY', '01/06/2025', 'SELL', 10, 210)]
    const h = H('INFY', 10, 2000, 242), r = stockReturns([h], t, now)
    expect(r.of(h).cagr * 100).toBeCloseTo((Math.pow(1.21, 1 / ((now - new Date(2025, 0, 1)) / (365.25 * 864e5))) - 1) * 100, 6)   // the 2023 shares went first
    expect(r.of(h).xirr).toBeGreaterThan(0.2)
  })
  it('a sold stock still counts in the total', () => {
    const h = H('TCS', 10, 10000, 1210), t = [T('TCS', '31/12/2024', 'BUY', 10, 1000), T('OLD', '01/01/2024', 'BUY', 10, 1000), T('OLD', '31/12/2024', 'SELL', 10, 500)]
    const r = stockReturns([h], t, now); expect(r.of(h).xirr * 100).toBeCloseTo(10, 1); expect(r.total.xirr).toBeLessThan(0); expect(r.total.cagr * 100).toBeCloseTo(10, 1)
  })
  it('says why there is none: too new, no purchase dates, purchases that do not add up, no price', () => {
    const w = (h, t) => stockReturns([h], t, now).of(h)
    expect(w(H('A', 1, 100, 110), [T('A', '01/12/2026', 'BUY', 1, 100)])).toMatchObject({ xirr: null, cagr: null, why: 'new' })
    expect(w(H('A', 5, 500, 110), [T('A', '01/12/2024', 'BUY', 1, 100)]).why).toBe('history')
    expect(w(H('A', 1, 100, 110), []).why).toBe('history')
    expect(w(H('A', 1, 100, 0), [T('A', '01/12/2024', 'BUY', 1, 100)]).why).toBe('price')
    const note = { notes: 'Imported from holdings file' }
    expect(w(H('A', 1, 100, 110), [T('A', '01/02/2026', 'BUY', 1, 100, note)]).why).toBe('dates')          // one imported row, under a year old
    expect(w(H('A', 1, 100, 121), [T('A', '31/12/2024', 'BUY', 1, 100, note)]).xirr * 100).toBeCloseTo(10, 1)   // one old date, typed by the family
    const two = stockReturns([H('A', 1, 100, 110), H('B', 1, 100, 110)], [T('A', '01/02/2020', 'BUY', 1, 100, note), T('B', '01/02/2020', 'BUY', 1, 100, note)], now)
    expect(two.undated).toBe(2); expect(two.total).toMatchObject({ xirr: null, cagr: null, why: 'dates' })   // all on one day: the file's date, not theirs
  })
  it('one stock without dates hides the total, not the others', () => {
    const h = H('TCS', 10, 10000, 1210), n = H('X', 1, 100, 110)
    const r = stockReturns([h, n], [T('TCS', '31/12/2024', 'BUY', 10, 1000), T('X', '01/12/2026', 'BUY', 1, 100, { notes: 'Imported from CDSL statement' })], now)
    expect(r.of(h).xirr * 100).toBeCloseTo(10, 1); expect(r.total.why).toBe('dates'); expect(r.undated).toBe(1)
    // a stock that is only new does not hide it
    const m = stockReturns([h, n], [T('TCS', '31/12/2024', 'BUY', 10, 1000), T('X', '01/12/2026', 'BUY', 1, 100)], now); expect(m.total.xirr).not.toBe(null)
  })
  it('the same stock in two portfolios stays apart, and empty lists do not break it', () => {
    const a = H('TCS', 10, 10000, 1210), b = H('TCS', 10, 10000, 1210, { portfolioId: 'P2' })
    const r = stockReturns([a, b], [T('TCS', '31/12/2024', 'BUY', 10, 1000), T('TCS', '31/12/2025', 'BUY', 10, 1000, { portfolioId: 'P2' })], now)
    expect(r.of(a).xirr * 100).toBeCloseTo(10, 1); expect(r.of(b).xirr * 100).toBeCloseTo(21, 0)
    expect(stockReturns([], [], now).total).toEqual({ xirr: null, cagr: null, why: null }); expect(stockReturns(null, null, now).undated).toBe(0)
  })
})
describe('belowHighs', () => {
  it('uses the holding\'s own price for an Indian stock, and the answer\'s for a foreign one', () => {
    const i = belowHighs({ gfSymbol: 'NSE:TCS', currentPrice: 3400 }, [3392, 4250, 4590]); expect(i.yr).toBeCloseTo(3400 / 4250 - 1, 9); expect(i.all).toBeCloseTo(3400 / 4590 - 1, 9); expect(i.inr).toBe(true)
    const f = belowHighs({ gfSymbol: 'NASDAQ:AAPL', currentPrice: 21000 }, [250, 260, 260]); expect(f.yr).toBeCloseTo(250 / 260 - 1, 9); expect(f.inr).toBe(false)
  })
  it('a new high today is at the high, never above it; no all-time high is lower than the year\'s', () => {
    const n = belowHighs({ gfSymbol: 'NSE:X', currentPrice: 105 }, [100, 101, 101]); expect(n.yr).toBe(0); expect(n.all).toBe(0)
    expect(belowHighs({ gfSymbol: 'NSE:X', currentPrice: 90 }, [90, 120, 110]).allHigh).toBe(120)
  })
  it('nothing known: null, or only the one that is', () => {
    expect(belowHighs({ gfSymbol: 'NSE:X', currentPrice: 90 }, null)).toBe(null); expect(belowHighs({ gfSymbol: 'NSE:X', currentPrice: 90 }, [90, 0, 0])).toBe(null)
    expect(belowHighs({ symbol: 'X', currentPrice: 90 }, [90, 100, 0])).toMatchObject({ all: null }); expect(belowHighs({ gfSymbol: 'NSE:X', currentPrice: 0 }, [0, 100, 100])).toBe(null)
  })
})
