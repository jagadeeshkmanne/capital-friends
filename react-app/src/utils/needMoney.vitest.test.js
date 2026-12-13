import { describe, it, expect } from 'vitest'
import { moneySources, rankSources, takeMoney, shareOut, marketOf, heldOver, emiFor, canTakeOut } from './needMoney'

const now = new Date(2026, 11, 9)
const needBy = new Date(2026, 11, 16)
const pf = [{ portfolioId: 'p1', portfolioName: 'Core', ownerId: 'm1', status: 'Active' }]
const h = (code, name, category, value, cost, below, target = 0) => ({ portfolioId: 'p1', schemeCode: code, fundName: name, category, units: 100, currentValue: value, investment: cost, belowATHPct: below, targetAllocationPct: target })
const buy = (code, date, units = 100) => ({ portfolioId: 'p1', fundCode: code, date, type: 'BUY', units, totalAmount: 1000 })
const data = {
  mfPortfolios: pf, now, needBy,
  mfHoldings: [
    h('1', 'XYZ Liquid Fund - Direct Plan - Growth', 'Debt', 100000, 95000, 0),
    h('2', 'XYZ Arbitrage Fund - Direct Plan - Growth', 'Hybrid', 50000, 48000, 0),
    h('3', 'XYZ Flexi Cap Fund - Direct Plan - Growth', 'Equity', 400000, 300000, 4, 40),   // over its target
    h('4', 'XYZ Small Cap Fund - Direct Plan - Growth', 'Equity', 150000, 180000, 20),      // in loss
    h('5', 'XYZ ELSS Tax Saver Fund - Direct Plan - Growth', 'ELSS', 50000, 40000, 5),
    h('6', 'XYZ Multi Asset Fund - Direct Plan - Growth', 'Hybrid', 120000, 100000, 2),
  ],
  mfTransactions: [buy('3', '2023-01-10'), buy('5', '2022-06-01', 50), buy('5', '2025-06-01', 50)],
  otherInvList: [
    { investmentId: 'o1', investmentType: 'Fixed Deposit', investmentName: 'HDFC FD', currentValue: 200000, status: 'Active', dynamicFields: { maturityDate: '2027-03-01' } },
    { investmentId: 'o2', investmentType: 'Fixed Deposit', investmentName: 'SBI FD', currentValue: 80000, status: 'Active', dynamicFields: { maturityDate: '2026-12-12' } },
    { investmentId: 'o3', investmentType: 'EPF', investmentName: 'EPF', currentValue: 900000, status: 'Active' },
    { investmentId: 'o4', investmentType: 'Fixed Deposit', investmentName: 'Tax Saver FD', currentValue: 150000, status: 'Active' },
  ],
}

describe('Need money', () => {
  it('counts lots first in, first out', () => {
    expect(heldOver([buy('5', '2022-06-01', 50), buy('5', '2025-06-01', 50)], 3 * 365, now)).toBe(0.5)
  })
  it('reads the market from the equity funds', () => {
    expect(marketOf([{ value: 100, below: 4 }, { value: 100, below: 12 }]).state).toBe('good')    // 8% on average
    const noAth = moneySources({ mfHoldings: [{ ...h('X', 'No ATH Flexi Cap', 'Equity', 800000, 500000, 0), athNav: 0 }], mfPortfolios: [{ portfolioId: 'p1', portfolioName: 'Core', status: 'Active' }] })
    expect(noAth.sources[0].below).toBe(null)
    expect(marketOf([{ value: 100, below: 20 }]).state).toBe('down')
    // missing data is never a good market: most of the equity with no high on record (or only stocks) -> not known
    expect(marketOf([{ value: 800, below: null }, { value: 200, below: 25 }]).state).toBe('unknown')
    expect(marketOf([{ value: 500, below: null }]).state).toBe('unknown')
    expect(marketOf([]).state).toBe('none')
  })
  it('leaves out lock-ins and equity in a loss, and takes safe money first', () => {
    const src = moneySources(data)
    const keys = src.sources.map((s) => s.key)
    expect(keys).not.toContain('oi:o3')            // EPF
    expect(keys).not.toContain('oi:o4')            // tax-saver FD
    expect(src.skipped.find((s) => s.key === 'mf:p1::5:lock').value).toBeCloseTo(25000)   // half the ELSS is under 3 years
    const good = rankSources(src, 'good')
    // good market: equity in profit before the steadier multi-asset fund; breaking an FD last
    expect(good.order.map((s) => s.cls)).toEqual(['fd-due', 'liquid', 'arbitrage', 'equity', 'equity', 'equity', 'debt', 'fd-break'])
    expect(good.order[3].value).toBe(52000)        // the part of the flexi cap above its target (40% of 8.7 L = 3.48 L)
    expect(good.skipped.some((s) => s.key === 'mf:p1::4')).toBe(true)   // small cap in a loss
    const down = rankSources(src, 'down')
    // market down: the multi-asset fund and the FD before any equity
    expect(down.order.map((s) => s.cls)).toEqual(['fd-due', 'liquid', 'arbitrage', 'debt', 'fd-break', 'equity', 'equity'])
  })
  it('takes the amount in that order, and lets lines be skipped or set by hand', () => {
    const { order } = rankSources(moneySources(data), 'down')
    const a = takeMoney(order, 300000)
    expect(a.lines.map((l) => l.take)).toEqual([80000, 100000, 50000, 70000, 0, 0, 0])
    expect(a.short).toBe(0)
    const b = takeMoney(order, 300000, { skip: new Set(['mf:p1::1']), set: { 'oi:o2': 0 } })
    expect(b.lines.map((l) => l.take)).toEqual([0, 0, 50000, 120000, 130000, 0, 0])
    expect(takeMoney(order, 99999999).short).toBeGreaterThan(0)
    // an amount typed on a later place is kept, and the earlier places give only the rest
    const late = order[order.length - 1]
    const c = takeMoney(order, 300000, { set: { [late.key]: 40000 } })
    expect(c.lines[c.lines.length - 1].take).toBe(Math.min(40000, late.value))
    expect(c.total).toBe(300000)
    expect(c.lines[0].take).toBe(80000)
  })
  it('shares a big amount over the equity funds instead of emptying one', () => {
    const eq = (k, value) => ({ key: k, kind: 'mf', cls: 'equity', value, gain: 0 })
    const order = [{ key: 'c', kind: 'cash', cls: 'cash', value: 50000 }, eq('a', 4300000), eq('b', 2000000), eq('d', 1500000), eq('e', 200000),
      { key: 'f', kind: 'fd', cls: 'fd-break', value: 500000 }]
    const big = takeMoney(order, 4050000)
    const t = Object.fromEntries(big.lines.map((l) => [l.key, l.take]))
    expect(t.c).toBe(50000)                                   // cash first, all of it
    expect(t.a + t.b + t.d + t.e).toBe(4000000)               // then the funds share the rest
    expect(t.a).toBeLessThan(2300000)                         // not ₹40 lakh from one fund
    expect(Math.abs(t.a / t.b - 4300000 / 2000000)).toBeLessThan(0.01)   // in proportion to their value
    expect(t.f).toBe(0)                                       // FDs not needed
    // a small amount uses a few big funds, never tiny parts
    const small = takeMoney(order, 90000)
    const parts = small.lines.filter((l) => l.cls === 'equity' && l.take > 0).map((l) => l.take)
    expect(parts.reduce((x, v) => x + v, 0)).toBe(40000)
    expect(Math.min(...parts)).toBeGreaterThanOrEqual(10000)
    // shareOut never gives more than a place holds, and always the exact amount
    const m = shareOut([{ key: 'x', value: 1000.6 }, { key: 'y', value: 99000 }], 100000)
    expect(m.get('x') + m.get('y')).toBe(100000)
    expect(m.get('x')).toBeLessThanOrEqual(1000)
  })
  it('uses a place added by hand only for the amount typed on it', () => {
    const order = [{ key: 'c', kind: 'cash', cls: 'cash', value: 100000 }, { key: 'e', kind: 'mf', cls: 'equity', value: 500000 },
      { key: 'l', kind: 'mf', cls: 'manual', manual: true, value: 300000 }]
    expect(takeMoney(order, 400000).lines.find((l) => l.key === 'l').take).toBe(0)      // never on its own
    const m = takeMoney(order, 400000, { set: { l: 150000 } })
    const t = Object.fromEntries(m.lines.map((x) => [x.key, x.take]))
    expect(t).toEqual({ c: 100000, e: 150000, l: 150000 })                              // the rest comes from the others
  })
  it('works out a 12-month EMI', () => {
    expect(Math.round(emiFor(100000, 12, 12))).toBe(8885)
  })
  it('shows only when something can be taken out quickly', () => {
    const locked = [{ investmentType: 'EPF', investmentName: 'EPF', currentValue: 2400000, status: 'Active' }, { investmentType: 'PPF', currentValue: 900000, status: 'Active' },
      { investmentType: 'Real Estate', currentValue: 9000000, status: 'Active' }, { investmentType: 'Physical Gold', currentValue: 600000, status: 'Active' },
      { investmentType: 'Fixed Deposit', investmentName: 'Tax Saver FD', currentValue: 150000, status: 'Active' }]
    expect(canTakeOut({ otherInvList: locked })).toBe(false)
    expect(canTakeOut({ mfHoldings: [{ fundName: 'Axis ELSS Tax Saver Fund', units: 100, currentValue: 50000 }], otherInvList: locked })).toBe(false)
    expect(canTakeOut({ otherInvList: [...locked, { investmentType: 'Fixed Deposit', investmentName: 'HDFC FD', currentValue: 200000, status: 'Active' }] })).toBe(true)
    expect(canTakeOut({ mfHoldings: [{ fundName: 'Parag Parikh Flexi Cap Fund', units: 10, currentValue: 900 }] })).toBe(true)
    expect(canTakeOut({ stockHoldings: [{ symbol: 'INFY', quantity: 5 }] })).toBe(true)
  })
})
