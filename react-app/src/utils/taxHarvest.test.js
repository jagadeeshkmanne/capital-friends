import { describe, expect, it } from 'vitest'
import { bookOf, costOn, FREE, fundRows, fundTax, gainPlan, harvest, isLong, lossPlan, shareRows, shareTax, taxOf, yearOf } from './taxHarvest'

const d = (s) => { const [y, m, x] = s.split('-').map(Number); return new Date(y, m - 1, x) }, NOW = d('2027-01-02')
const buy = (s, u, p, sure = true) => ({ d: d(s), u, p, sell: false, sure }), sell = (s, u, p) => ({ d: d(s), u, p, sell: true })
const item = (o) => ({ key: o.key || o.name, who: 'R', kind: 'fund', code: o.name, where: 'Coin', tax: 'equity', lock: 0, ...o })
const one = (items, more) => harvest({ people: [{ id: 'R', name: 'Ravi' }, { id: 'A', name: 'Ananya' }], items, more, now: NOW }).people.find((p) => p.id === 'R')

describe('the year and a year', () => {
  it('runs from 1 April to 31 March', () => { expect(yearOf(NOW)).toMatchObject({ from: d('2026-04-01'), to: d('2027-03-31'), name: '2026-27', days: 89 }); expect(yearOf(d('2027-03-31')).days).toBe(1); expect(yearOf(d('2027-04-01'))).toMatchObject({ name: '2027-28', days: 365 + 1 }) })
  it('is long term only after the same day a year later', () => { expect(isLong(d('2026-01-02'), NOW)).toBe(false); expect(isLong(d('2026-01-01'), NOW)).toBe(true); expect(isLong(d('2024-02-29'), d('2025-03-01'))).toBe(false); expect(isLong(d('2024-02-29'), d('2025-03-02'))).toBe(true) })
})
describe('what was booked', () => {
  it('takes the oldest units first and tells long from short', () => {
    const { lots, sales } = bookOf([buy('2025-01-10', 100, 10), buy('2026-06-10', 100, 20), sell('2026-12-10', 150, 30)])
    expect(sales[0]).toMatchObject({ amount: 4500, long: 2000, short: 500, sure: true }); expect(lots).toEqual([{ d: d('2026-06-10'), u: 50, p: 20, sure: true }])
  })
  it('is not sure when more was sold than bought here, or a buy has no date', () => { expect(bookOf([buy('2025-01-10', 10, 10), sell('2026-12-10', 20, 30)]).sales[0].sure).toBe(false); expect(bookOf([buy('2025-01-10', 10, 10, false), sell('2026-12-10', 10, 30)]).sales[0].sure).toBe(false) })
  it('taxes it by the rules', () => {
    expect(taxOf({ long: 125000 })).toMatchObject({ tax: 0, room: 0, used: 125000 }); expect(taxOf({ long: 225000 }).tax).toBeCloseTo(13000, 6); expect(taxOf({ short: 50000 }).tax).toBeCloseTo(10400, 6)
    expect(taxOf({ long: 200000, short: -40000 })).toMatchObject({ over: 35000, shortTaxed: 0 })   // a short-term loss also cuts long-term gain
    expect(taxOf({ long: -30000, short: 50000 }).tax).toBeCloseTo(10400, 6)                         // a long-term loss does not cut short-term gain
    expect(taxOf({ long: -30000 }).room).toBe(FREE + 30000)
  })
})
describe('what to sell and buy back', () => {
  it('sells just enough of one fund, and leaves a little of the free amount', () => {
    const r = one([item({ name: 'Flexi', units: 10000, price: 100, rows: [buy('2021-01-05', 10000, 40)] })]).plan
    expect(r.rows).toHaveLength(1); expect(r.rows[0].units).toBeCloseTo(121250 / 60, 2); expect(r.gain).toBeCloseTo(121250, 0); expect(r.later).toBeCloseTo(121250 * 0.13, 0); expect(r.rows[0].cost).toBeCloseTo(r.rows[0].amount * 0.00006, 6)
  })
  it('counts what is booked already', () => {
    const x = one([item({ name: 'Flexi', units: 9000, price: 100, rows: [buy('2021-01-05', 10000, 40), sell('2026-08-05', 1000, 90)] })])
    expect(x.booked).toMatchObject({ long: 50000, short: 0, used: 50000, room: 75000, tax: 0 }); expect(x.plan.gain).toBeCloseTo(75000 * 0.97, 0)
  })
  it('stops at units held a year or less: they cannot be jumped over', () => {
    const x = one([item({ name: 'A', units: 300, price: 200, rows: [buy('2024-01-05', 100, 100), buy('2026-05-05', 100, 150), buy('2023-01-05', 100, 50)] })])
    expect(x.plan.rows[0]).toMatchObject({ units: 200, long: 25000, short: 0, all: false, full: false }); expect(x.plan.short).toBeCloseTo(121250 - 25000, 6)
  })
  it('takes the fund that needs the smallest sale, and as few funds as it can', () => {
    const f = (name, p0) => item({ name, units: 5000, price: 100, rows: [buy('2022-01-05', 5000, p0)] })
    expect(one([f('Half', 50), f('Most', 20), f('Little', 90)]).plan.rows.map((r) => r.p.name)).toEqual(['Most'])
    expect(one([item({ name: 'S1', units: 1000, price: 100, rows: [buy('2022-01-05', 1000, 50)] }), item({ name: 'S2', units: 1000, price: 100, rows: [buy('2022-01-05', 1000, 20)] })]).plan.rows.map((r) => [r.p.name, r.gain])).toEqual([['S2', 80000], ['S1', expect.closeTo(41250, 0)]])
  })
  it('names the others that would do as well, the smallest sale first', () => {
    const f = (name, cost, units = 10000) => item({ name, units, price: 100, rows: [buy('2021-01-05', units, cost)] }), r = one([f('A', 50), f('B', 40), f('C', 60), f('Small', 40, 500)]).plan
    expect(r.rows.map((x) => x.p.name)).toEqual(['B']); expect(r.others.map((x) => x.p.name)).toEqual(['A', 'C']); expect(r.others[0].amount).toBeCloseTo(121250 * 2, -1); expect(r.others.every((x) => Math.abs(x.gain - 121250) < 1)).toBe(true)
    expect(one([f('Small', 40, 500), f('Two', 40, 600)]).plan.others).toEqual([])   // no single one is enough: all of them are in the plan
  })
  it('uses funds before shares, and whole shares', () => {
    const fund = item({ name: 'Fund', units: 1000, price: 100, rows: [buy('2022-01-05', 1000, 50)] }), share = item({ name: 'INFY', kind: 'share', units: 60, price: 1612, rows: [buy('2023-02-09', 60, 380)] })
    const r = one([share, fund]).plan.rows; expect(r.map((x) => x.p.name)).toEqual(['Fund', 'INFY']); expect(Number.isInteger(r[1].units)).toBe(true); expect(r[1].units).toBe(Math.floor((121250 - 50000) / 1232)); expect(r[1].cost).toBeGreaterThan(20)
  })
  it('leaves out what it cannot be sure of, with the reason', () => {
    const x = one([item({ name: 'Added', units: 10, price: 100, rows: [buy('2020-01-05', 10, 10, false)] }), item({ name: 'FoF', units: 10, price: 100, tax: 'other', rows: [buy('2020-01-05', 10, 10)] }), item({ name: 'New', units: 10, price: 100, rows: [buy('2026-05-05', 10, 10)] }),
      item({ name: 'Gap', units: 50, price: 100, rows: [buy('2020-01-05', 10, 10)] }), item({ name: 'Down', units: 10, price: 100, rows: [buy('2020-01-05', 10, 200)] }), item({ name: 'ELSS', units: 10, price: 100, lock: 3, rows: [buy('2025-01-05', 10, 10)] })])
    expect(Object.fromEntries(x.out.map((o) => [o.p.name, o.why]))).toEqual({ Added: 'dates', FoF: 'other', New: 'young', Gap: 'units', Down: 'loss', ELSS: 'locked' }); expect(x.plan.rows).toEqual([])
  })
  it('has nothing to do when the free amount is used', () => { expect(gainPlan([], 0)).toMatchObject({ rows: [], gain: 0 }); expect(one([item({ name: 'A', units: 1, price: 10, rows: [buy('2020-01-05', 1, 1)] })], { R: { long: 200000 } }).booked.tax).toBeCloseTo(9750, 6) })
})
describe('bought before February 2018: the gain until 31 January 2018 is not taxed', () => {
  const l = (s2, p) => ({ d: d(s2), p })
  it('counts the price of that day as the cost, up to the sale price, never less than what was paid', () => {
    expect([costOn(l('2016-05-02', 10), 80, 50), costOn(l('2016-05-02', 10), 80, 100), costOn(l('2016-05-02', 60), 80, 50), costOn(l('2018-01-31', 10), 80, 50), costOn(l('2018-02-01', 10), 80, 50), costOn(l('2016-05-02', 90), 40, 50), costOn(l('2016-05-02', 10), 80, 0)]).toEqual([50, 80, 60, 50, 10, 90, 10])
  })
  it('in the plan and in what was booked', () => {
    const f = item({ name: 'Old', units: 9000, price: 80, fmv: 50, rows: [buy('2016-05-02', 10000, 10), sell('2026-10-01', 1000, 70)] }), r = one([f])
    expect(r.booked.long).toBe(20000); expect(r.plan.rows[0].units).toBeCloseTo((105000 * 0.97) / 30, 2); expect(r.plan.gain).toBeCloseTo(101850, 0)
  })
  it('without that price it is left out and said so; a gain all from before has nothing to book', () => {
    const s1 = item({ name: 'Share', kind: 'share', units: 90, price: 80, rows: [buy('2016-05-02', 100, 10), sell('2026-10-01', 10, 70)] }), r = one([s1]); expect(r.plan.rows).toEqual([]); expect(r.out[0].why).toBe('old'); expect(r.booked.rows[0]).toMatchObject({ old: true, long: 600 })
    expect(one([item({ name: 'Flat', units: 9000, price: 80, fmv: 95, rows: [buy('2016-05-02', 9000, 10)] })]).out[0].why).toBe('before')
  })
})
describe('a loss that cuts the tax', () => {
  const down = item({ name: 'TCS', kind: 'share', units: 20, price: 3392, rows: [buy('2024-09-18', 20, 4650)] }), gain = (long, short) => ({ R: { long, short } })
  it('is shown only when there is tax to cut', () => { expect(one([down]).loss.rows).toEqual([]); expect(one([down], gain(0, 30000)).loss.rows).toEqual([]) })   // a long-term loss does not help with short-term gain
  it('cuts long-term gain above the free amount', () => { const l = one([down], gain(200000, 0)).loss; expect(l.rows[0]).toMatchObject({ units: 20, loss: 25160 }); expect(l.saves).toBeCloseTo(25160 * 0.13, 4) })
  it('sells no more than is needed', () => { const l = one([down], gain(135000, 0)).loss; expect(l.after).toBe(0); expect(l.rows[0].units).toBe(Math.ceil(10000 / 1258)) })
  it('uses a short-term loss against short-term gain, and says the exit load', () => {
    const l = lossPlan([{ ...item({ name: 'Mid', units: 1000, price: 80 }), lots: [{ d: d('2026-08-05'), u: 1000, p: 100, sure: true }], now: NOW, why: 'young' }], { long: 0, short: 50000 }); expect(l.rows[0]).toMatchObject({ exit: true, loss: expect.closeTo(20000, 0) }); expect(l.saves).toBeCloseTo(20000 * 0.208, 0)
  })
})
describe('how it is taxed', () => {
  const k = (type, sub, known = true) => ({ type, sub, known })
  it('tells equity funds from the others', () => {
    expect([fundTax(k('Equity', 'Flexi Cap')), fundTax(k('Equity', 'Flexi Cap'), { equity: 74, abroad: 11, debt: 20 }), fundTax(k('Equity', 'Index')), fundTax(k('Hybrid', 'Arbitrage')), fundTax(k('Hybrid', 'Aggressive Hybrid'))]).toEqual(Array(5).fill('equity'))
    expect([fundTax(k('Equity', 'Fund of Funds')), fundTax(k('Debt', 'Liquid')), fundTax(k('Gold & silver', 'Gold')), fundTax(k('Equity', 'Index'), null, 'Motilal Oswal Nasdaq 100 Index Fund'), fundTax(k('Equity', 'Sectoral / Thematic'), { equity: 97, abroad: 95, debt: 3 }), fundTax(k('Hybrid', 'Conservative Hybrid'))]).toEqual(Array(6).fill('other'))
    expect([fundTax(k('Hybrid', 'Multi Asset'), { equity: 50, abroad: 0, debt: 30 }), fundTax(k('Other', '', false)), fundTax(null)]).toEqual(Array(3).fill('unknown')); expect(fundTax(k('Hybrid', 'Multi Asset'), { equity: 70, abroad: 1, debt: 10 })).toBe('equity')
  })
  it('tells shares from gold and overseas ETFs', () => { expect(['INFY', 'NIFTYBEES', 'NSE:GOLDIAM'].map((c) => shareTax(c))).toEqual(['equity', 'equity', 'equity']); expect([shareTax('GOLDBEES', 'Nippon India ETF Gold BeES'), shareTax('MON100', 'Motilal Oswal Nasdaq 100 ETF'), shareTax('NASDAQ:AAPL', 'Apple'), shareTax('LIQUIDBEES', 'Nippon Liquid ETF')]).toEqual(Array(4).fill('other')) })
  it('reads the sheet’s rows', () => {
    expect(fundRows([{ date: '05/04/2021', units: '10', price: '', totalAmount: 1000, type: 'BUY', transactionType: 'INITIAL' }, { date: '05/04/2022', units: 2, price: 120, type: 'SELL', transactionType: 'SWITCH' }])).toEqual([{ d: d('2021-04-05'), u: 10, p: 100, sell: false, sure: false }, { d: d('2022-04-05'), u: 2, p: 120, sell: true, sure: true }])
    const t = { date: '05/04/2021', quantity: 10, pricePerShare: 100, totalAmount: 1000, netAmount: 1005, type: 'BUY' }; expect(shareRows([t], new Set([t]))).toEqual([{ d: d('2021-04-05'), u: 10, p: 100.5, sell: false, sure: false }])
  })
})
