import { describe, it, expect } from 'vitest'
import { lotsOf, taxInfo, taxOn } from './familyTax'
import { familyPlan } from './familyPlan'

const today = new Date('2026-12-11')
describe('units held over a year (fund houses sell the oldest first)', () => {
  it('a sale takes the oldest units first; what is left splits into over and under a year', () => {
    const L = lotsOf([
      { date: '2024-01-10', type: 'BUY', units: 100, price: 50 },
      { date: '2025-03-01', type: 'BUY', units: 100, price: 60 },
      { date: '2026-08-01', type: 'BUY', units: 100, price: 80 },
      { date: '2026-09-01', type: 'SELL', units: 50, price: 90 },
    ], today)
    expect(L.units).toBe(250)
    expect(L.oldUnits).toBe(150)          // 50 left of the 2024 lot + the 2025 lot
    expect(L.oldCost).toBe(50 * 50 + 100 * 60)
  })
  it('gain per ₹ sold, old and new units; tax: 12.5% above ₹1.25 lakh, 20% short term', () => {
    const t = taxInfo({ mfHoldings: [{ portfolioId: 'P', schemeCode: 'X', units: 200, currentNav: 100, currentValue: 20000 }],
      mfTransactions: [{ portfolioId: 'P', fundCode: 'X', date: '2024-01-10', type: 'BUY', units: 100, price: 50 }, { portfolioId: 'P', fundCode: 'X', date: '2026-10-01', type: 'BUY', units: 100, price: 80 }], today })['P::X']
    expect(t.oldShare).toBe(0.5)
    expect(t.gOld).toBeCloseTo(0.5)
    expect(t.gNew).toBeCloseTo(0.2)
    expect(taxOn({ ltGain: 225000, stGain: 10000 })).toBeCloseTo(12500 + 2000)
    expect(taxOn({ ltGain: 100000 })).toBe(0)
  })
})

describe("rebalance per person, with each person's ₹1.25 lakh", () => {
  const eqOf = (h) => (h.category === 'Debt' ? 0 : 1)
  const f = (pid, code, cat, v) => ({ portfolioId: pid, schemeCode: code, fundName: code, category: cat, units: v / 10, currentNav: 10, currentValue: v })
  const EA = f('A1', 'EA', 'Equity', 2000000), DA = f('A2', 'DA', 'Debt', 100000), EB = f('B1', 'EB', 'Equity', 1000000), DB = f('B1', 'DB', 'Debt', 100000)
  const items = [EA, DA, EB, DB].map((h) => ({ kind: 'mf', portfolioId: h.portfolioId, holding: h, value: h.currentValue, fraction: 1 }))
  const house = { has: 3200000, eqTarget: 30, years: 2, att: { equity: 3000000, items } }
  const ownerOf = { A1: 'Jags', A2: 'Jags', B1: 'Priya' }
  const taxOf = { 'A1::EA': { oldShare: 1, gOld: 0.5, gNew: 0 }, 'B1::EB': { oldShare: 1, gOld: 0.5, gNew: 0 } }
  const r = familyPlan({ plans: [house], mfHoldings: [EA, DA, EB, DB], included: new Set(['A1', 'A2', 'B1']), eqOf, ownerOf, taxOf })
  const sells = (o) => r.steps.filter((s) => s.t === 'sell' && s.owner === o).reduce((t, s) => t + s.value, 0)
  const buyOf = (o) => r.steps.find((s) => s.t === 'buy' && s.owner === o)
  it('each person first sells only what their ₹1.25 lakh covers; the rest from the bigger holder', () => {
    expect(r.status).toBe('steps')
    expect(sells('Priya')).toBeCloseTo(250000, -3)        // ₹1.25 lakh of gains at 50% gain = ₹2.5 lakh sold, no tax
    expect(sells('Jags')).toBeGreaterThan(1500000)
    expect(buyOf('Priya').tax.tax).toBeLessThan(100)
    expect(buyOf('Jags').tax.tax).toBeCloseTo((sells('Jags') * 0.5 - 125000) * 0.125, -2)
  })
  it("every buy is in the same person's name, into a safe fund they hold (another portfolio of theirs is fine)", () => {
    expect(buyOf('Jags').fund.schemeCode).toBe('DA')       // Jags's debt fund sits in his other portfolio
    expect(buyOf('Priya').fund.schemeCode).toBe('DB')
    expect(Math.round(buyOf('Jags').value)).toBe(Math.round(sells('Jags')))
    expect(Math.round(buyOf('Priya').value)).toBe(Math.round(sells('Priya')))
  })
})
