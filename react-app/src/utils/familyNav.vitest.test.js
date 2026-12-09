import { describe, it, expect } from 'vitest'
import { buildFamilyNav, daySec, unitize, periodChanges, yearTable, highlights, monthTable, START_NAV } from './familyNav'

const D = (s) => daySec(s)
const DAY = 86400
// a NAV history: { times, navs } from [['2025-01-01', 10], ...]
const hist = (pairs) => ({ times: pairs.map(([d]) => D(d)), navs: pairs.map(([, n]) => n) })
// every weekday from a to b with a NAV given by fn(dayIndex)
function daily(a, b, fn) {
  const out = []
  for (let t = D(a), i = 0; t <= D(b); t += DAY) { const wd = new Date(t * 1000).getUTCDay(); if (wd && wd !== 6) out.push([new Date(t * 1000).toISOString().slice(0, 10), fn(i++)]) }
  return out
}
const buy = (date, code, units, price) => ({ date, fundCode: code, type: 'BUY', units, price })
const sell = (date, code, units, price) => ({ date, fundCode: code, type: 'SELL', units, price })

describe('Family NAV', () => {
  it('a SIP every month into a fund that does not move: the NAV stays at 10, the units grow', () => {
    const navMap = new Map([['1', hist(daily('2025-01-01', '2025-06-30', () => 50))]])
    const txns = ['01/01/2025', '03/02/2025', '03/03/2025', '01/04/2025', '02/05/2025', '02/06/2025'].map((d) => buy(d, '1', 100, 50))
    const r = buildFamilyNav({ mfTransactions: txns, navMap, rows: [], today: D('2025-06-30') })
    expect(r.series[0].nav).toBe(START_NAV)
    expect(r.last.nav).toBeCloseTo(10, 9)
    expect(r.last.value).toBeCloseTo(600 * 50, 6)
    expect(r.last.units).toBeCloseTo(3000, 6)
    expect(r.years[0].moneyIn).toBeCloseTo(600 * 50, 6)   // six SIPs of 100 units at 50
    expect(r.years[0].units).toBeCloseTo(3000, 6)
    expect(r.years[0].unitsAdded).toBeCloseTo(3000, 6)
  })

  it('only the market moves it: the fund up 20% is the NAV up 20%, whatever goes in or out after', () => {
    const navs = daily('2025-01-01', '2025-12-31', (i) => 100 * (1 + 0.2 * Math.min(i, 100) / 100))
    const navMap = new Map([['1', hist(navs)]])
    const txns = [buy('01/01/2025', '1', 100, 100), buy('03/03/2025', '1', 50, 110), sell('01/10/2025', '1', 80, 120), buy('03/11/2025', '1', 10, 120)]
    const r = buildFamilyNav({ mfTransactions: txns, navMap, rows: [], today: D('2025-12-31') })
    expect(r.last.nav).toBeCloseTo(12, 6)
  })

  it('stocks and gold join later without a jump; grams added are new money, not growth', () => {
    const navMap = new Map([['1', hist(daily('2025-01-01', '2025-03-31', () => 10))]])
    const txns = [buy('01/01/2025', '1', 1000, 10)]
    const rows = [
      { d: '2025-02-03', s: 50000, sf: 50000, g: 0, gf: 0 },        // first row: all of it is new money
      { d: '2025-02-04', s: 55000, sf: 0, g: 0, gf: 0 },            // stocks up 10%
      { d: '2025-02-05', s: 55000, sf: 0, g: 30000, gf: 30000 },    // 3 grams of gold added
      { d: '2025-02-06', s: 55000, sf: 0, g: 33000, gf: 0 },        // gold up 10%
    ]
    const r = buildFamilyNav({ mfTransactions: txns, navMap, rows, today: D('2025-02-06') })
    const at = (d) => r.series.find((p) => p.t === D(d))
    expect(at('2025-01-31').nav).toBeCloseTo(10, 9)
    expect(at('2025-02-03').nav).toBeCloseTo(10, 9)                            // joined: no jump
    expect(at('2025-02-04').nav).toBeCloseTo(10 * (10000 + 55000) / 60000, 9)  // the stocks' 10% on 60,000
    expect(at('2025-02-05').nav).toBeCloseTo(at('2025-02-04').nav, 9)          // gold bought: no change
    const before = at('2025-02-05').value - 0
    expect(at('2025-02-06').nav / at('2025-02-05').nav).toBeCloseTo((before + 3000) / before, 9)
    expect(r.othersFrom).toBe(D('2025-02-03'))
  })

  it('everything sold, then bought again: the NAV carries on from where it stood', () => {
    const navMap = new Map([['1', hist([['2025-01-01', 10], ['2025-01-02', 12], ['2025-01-03', 12], ['2025-01-06', 15], ['2025-01-07', 15]])]])
    const txns = [buy('01/01/2025', '1', 100, 10), sell('03/01/2025', '1', 100, 12), buy('06/01/2025', '1', 100, 15)]
    const r = buildFamilyNav({ mfTransactions: txns, navMap, rows: [], today: D('2025-01-07') })
    expect(r.last.nav).toBeCloseTo(12, 9)   // the 20% gain kept; the jump from 12 to 15 happened while nothing was held
  })

  it('period changes, the year table and the biggest fall', () => {
    const days = [], value = [], flow = []
    const navs = [10, 12, 9, 13, 14]
    ;['2023-06-01', '2023-12-29', '2024-03-01', '2024-12-31', '2025-01-02'].forEach((d, i) => { days.push(D(d)); value.push(navs[i] * 100); flow.push(i ? 0 : navs[0] * 100) })
    const s = unitize(days, value, flow)
    expect(s.map((p) => +p.nav.toFixed(6))).toEqual(navs)
    const ch = periodChanges(s)
    expect(ch.find((c) => c.key === '1D').pct).toBeCloseTo(14 / 13 - 1, 9)
    expect(ch.find((c) => c.key === 'All').pct).toBeCloseTo(0.4, 9)
    expect(ch.find((c) => c.key === '5Y').pct).toBe(null)
    const y = yearTable(s)
    expect(y.map((r) => r.year)).toEqual([2025, 2024, 2023])
    expect(y[1].change).toBeCloseTo(13 / 12 - 1, 9)   // 2024: from 2023's close
    expect(y[1].low).toBe(9)
    const h = highlights(s, y)
    expect(h.high.nav).toBe(14)
    expect(h.fall.pct).toBeCloseTo(9 / 12 - 1, 9)
    expect(h.fall.recovered.t).toBe(D('2024-12-31'))
  })
  it('a year month by month: each month from the last month\'s close, January from the year before', () => {
    const pts = [['2024-12-31', 10], ['2025-01-15', 11], ['2025-01-31', 10.5], ['2025-02-14', 12], ['2025-02-28', 11.55]]
    const s = unitize(pts.map(([d]) => D(d)), pts.map(([, n]) => n * 100), pts.map((_, i) => (i ? 0 : 1000)))
    const m = monthTable(s, 2025)
    expect(m.map((r) => r.label)).toEqual(['Feb', 'Jan'])
    expect(m[1].change).toBeCloseTo(0.05, 9)          // Jan: 10 → 10.5
    expect(m[0].change).toBeCloseTo(11.55 / 10.5 - 1, 9)
    expect(m[0].high).toBe(12)
  })
})
