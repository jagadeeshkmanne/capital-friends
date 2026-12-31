import { describe, it, expect } from 'vitest'
import { buildStocks } from './model'

const DAY = 86400, sec = (iso) => Date.parse(iso + 'T00:00:00Z') / 1000, now = new Date(2026, 11, 31, 12)
const line = (a, b, yearly) => { const times = [], navs = []; for (let t = sec(a), i = 0; t <= sec(b); t += DAY, i++) { times.push(t); navs.push(10 * Math.pow(1 + yearly, i / 365.25)) } return { times, navs } }
const bench = new Map([['147625', line('2019-09-01', '2026-12-30', 0.12)], ['120716', line('2013-01-02', '2026-12-30', 0.1)]])
const T = (portfolioId, symbol, date, type, quantity, price, x = {}) => ({ transactionId: `${portfolioId}${symbol}${date}${type}`, portfolioId, symbol, companyName: symbol + ' Ltd', date, type, quantity, pricePerShare: price, totalAmount: quantity * price, netAmount: quantity * price, notes: '', ...x })
const H = (portfolioId, symbol, quantity, cost, price, x = {}) => ({ portfolioId, symbol, companyName: symbol + ' Ltd', gfSymbol: 'NSE:' + symbol, quantity, avgBuyPrice: cost / quantity, totalInvestment: cost, currentPrice: price, currentValue: quantity * price, ...x })
const P = (portfolioId, holdings, txns, x = {}) => ({ portfolioId, portfolioName: 'P' + portfolioId, ownerName: 'Ravi', platform: '—', holdings, txns, ...x })

describe('buildStocks', () => {
  const data = [
    P('1', [H('1', 'TCS', 10, 10000, 1210), H('1', 'INFY', 5, 5000, 1500)], [T('1', 'TCS', '31/12/2024', 'BUY', 10, 1000), T('1', 'INFY', '01/01/2023', 'BUY', 10, 1000), T('1', 'INFY', '01/01/2025', 'SELL', 5, 1400, { realizedPL: 2000 }), T('1', 'OLD', '01/01/2021', 'BUY', 10, 100), T('1', 'OLD', '01/06/2022', 'SELL', 10, 80, { realizedPL: -200 })]),
    P('2', [H('2', 'TCS', 10, 12000, 1210)], [T('2', 'TCS', '30/06/2025', 'BUY', 10, 1200)]),
  ]
  const v = buildStocks({ portfolioData: data, highs: (h) => (h.symbol === 'TCS' ? [1210, 1300, 1500] : null), bench, now })
  it('invested, current cost, unrealised and realised, as Mutual Funds counts them', () => {
    const p = v.portBy('1')
    expect(p.cost).toBe(15000); expect(p.realised).toBe(1800); expect(p.moneyIn).toBe(13200); expect(p.value).toBe(12100 + 7500)   // the sold stock's loss counts too
    expect(v.tot).toMatchObject({ cost: 27000, realised: 1800, moneyIn: 25200, value: 12100 + 7500 + 12100 })
    expect(p.pos.find((x) => x.code === 'INFY')).toMatchObject({ cost: 5000, realised: 2000, moneyIn: 3000 })
  })
  it('one row a stock over the portfolios, with its positions; its own portfolio has its own numbers', () => {
    expect(v.stocks).toHaveLength(2); const t = v.stockBy('TCS')
    expect(t.pos).toHaveLength(2); expect(t.units).toBe(20); expect(t.cost).toBe(22000); expect(t.avg).toBe(1100); expect(t.pid).toBe(null)
    expect(t.xirr).toBeLessThan(v.portBy('1').pos[0].xirr); expect(v.portBy('1').pos[0].xirr * 100).toBeCloseTo(10, 0)
    expect(v.stockBy('INFY')).toMatchObject({ pid: '1', units: 5 })
  })
  it('how far below its highs', () => { const t = v.stockBy('TCS'); expect(t.below).toBeCloseTo((1 - 1210 / 1500) * 100, 6); expect(t.yr).toBeCloseTo((1 - 1210 / 1300) * 100, 6); expect(v.stockBy('INFY').below).toBe(null) })
  it('sold stocks apart, with what they booked', () => { expect(v.sold).toHaveLength(1); expect(v.sold[0]).toMatchObject({ code: 'OLD', gl: -200 }); expect(v.sold[0].last.getFullYear()).toBe(2022) })
  it('against the Nifty 500: a stock, a portfolio, and the Nifty 50 for money before 2019', () => {
    const x = v.portBy('1').pos[0]; expect(x.vs.name).toBe('Nifty 500'); expect(x.vs.xirr * 100).toBeCloseTo(12, 1); expect(x.vs.ahead * 100).toBeCloseTo(x.xirr * 100 - 12, 1)
    expect(v.portBy('1').vs.xirr * 100).toBeCloseTo(12, 0); expect(v.portBy('1').vs.ahead).toBeCloseTo(v.portBy('1').xirr - v.portBy('1').vs.xirr, 9)
    const old = buildStocks({ portfolioData: [P('9', [H('9', 'ITC', 10, 1000, 400)], [T('9', 'ITC', '01/01/2015', 'BUY', 10, 100)])], bench, now })
    expect(old.stocks[0].vs).toMatchObject({ name: 'Nifty 50', first: false, want: 'Nifty 500' }); expect(old.stocks[0].vs.xirr * 100).toBeCloseTo(10, 1)
    const us = buildStocks({ portfolioData: [P('8', [H('8', 'NASDAQ:AAPL', 1, 1000, 2000, { gfSymbol: 'NASDAQ:AAPL' })], [T('8', 'NASDAQ:AAPL', '01/01/2022', 'BUY', 1, 1000)])], bench, now })
    expect(us.stocks[0].vs).toBe(null); expect(us.stocks[0].xirr).toBeGreaterThan(0.1)
  })
  it('too new, no dates, no prices, nothing at all', () => {
    const n = buildStocks({ portfolioData: [P('1', [H('1', 'A', 1, 100, 110)], [T('1', 'A', '01/12/2026', 'BUY', 1, 100)])], bench, now }); expect(n.stocks[0]).toMatchObject({ xirr: null, why: 'too-new', vs: null }); expect(n.tot.why).toBe('too-new')
    const d = buildStocks({ portfolioData: [P('1', [H('1', 'A', 1, 100, 110), H('1', 'B', 1, 100, 110)], [T('1', 'A', '01/12/2025', 'BUY', 1, 100, { notes: 'Imported from CDSL statement' }), T('1', 'B', '01/12/2025', 'BUY', 1, 100, { notes: 'Imported from CDSL statement' })])], bench, now }); expect(d.undated).toBe(2); expect(d.stocks[0].vs).toBe(null)
    expect(buildStocks({ portfolioData: data, now }).stocks[0].vs).toBe(null)
    const e = buildStocks({ portfolioData: [], now }); expect(e.stocks).toEqual([]); expect(e.tot).toMatchObject({ value: 0, xirr: null }); expect(buildStocks({ portfolioData: [P('1', [], [])], now }).ports[0]).toMatchObject({ value: 0, moneyIn: 0, xirr: null })
  })
})
