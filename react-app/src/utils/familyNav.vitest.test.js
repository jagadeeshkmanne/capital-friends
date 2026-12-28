import { describe, it, expect } from 'vitest'
import { buildFamilyNav, daySec, unitize, periodChanges, yearTable, highlights, monthTable, dayChange, heldSpans, fundMoves, START_NAV } from './familyNav'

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
  it('a dividend reinvested adds units, not money: the NAV does not fall with it', () => {
    // the fund pays 4 a unit: its NAV falls from 100 to 96 that day and the 100 units become 104.17
    const navs = daily('2025-01-01', '2025-03-31', (i) => (i < 43 ? 100 : 96))
    const navMap = new Map([['1', hist(navs)]])
    const txns = [buy('2025-01-01', '1', 100, 100), { date: navs[43][0], fundCode: '1', type: 'BUY', transactionType: 'DIVIDEND', units: (100 * 4) / 96, price: 96 }]
    const r = buildFamilyNav({ mfTransactions: txns, navMap, rows: [], today: D('2025-03-31') })
    expect(r.last.nav).toBeCloseTo(10, 9)
    expect(r.last.value).toBeCloseTo(10000, 6)
    expect(r.years[0].moneyIn).toBeCloseTo(10000, 6)   // only the first buy
  })

  it('the NAV is the time-weighted return: SIPs, a sale, a switch, a full exit and a dividend change units only', () => {
    const days = daily('2024-01-01', '2025-12-31', () => 0).map(([d]) => d)
    const px = {   // B pays 1.2 a unit on day 300 (its NAV falls by that)
      A: days.map((_, i) => 50 * (1 + 0.25 * Math.sin(i / 37)) * (1 + i / 1500)),
      B: days.map((_, i) => 20 * (1 + 0.15 * Math.cos(i / 23)) - (i >= 300 ? 1.2 : 0)),
    }
    const navMap = new Map(['A', 'B'].map((k) => [k, hist(days.map((d, i) => [d, px[k][i]]))]))
    const txns = [], h = { A: 0, B: 0 }, want = []
    let I = START_NAV
    days.forEach((d, i) => {
      const add = (k, u, type, transactionType) => { txns.push({ date: d, fundCode: k, type, transactionType, units: Math.abs(u), price: px[k][i] }); h[k] += u }
      if (i) {   // the answer worked out on its own: yesterday's units at today's prices (a dividend's units are part of it)
        const div = i === 300 ? (h.B * 1.2) / px.B[i] : 0
        I *= (h.A * px.A[i] + (h.B + div) * px.B[i]) / (h.A * px.A[i - 1] + h.B * px.B[i - 1])
        if (div) add('B', div, 'BUY', 'DIVIDEND')
      }
      if (i % 21 === 0) { add('A', 10000 / px.A[i], 'BUY', 'SIP'); if (i < 250 || i > 280) add('B', 5000 / px.B[i], 'BUY', 'SIP') }
      if (i === 150) add('A', -h.A * 0.3, 'SELL', 'WITHDRAWAL')
      if (i === 200) { const u = h.A * 0.2; add('A', -u, 'SELL', 'SWITCH'); add('B', (u * px.A[i]) / px.B[i], 'BUY', 'SWITCH') }
      if (i === 260) add('B', -h.B, 'SELL', 'WITHDRAWAL')   // all of B sold; its SIPs start again later
      want.push(I)
    })
    const r = buildFamilyNav({ mfTransactions: txns, navMap, rows: [], today: D(days[days.length - 1]) })
    expect(r.series.length).toBe(days.length)
    r.series.forEach((p, i) => expect(p.nav).toBeCloseTo(want[i], 9))
  })

  // ── the newest day's change (the figure beside the NAV) ──────────────────────────────────────────────────────────
  // every calendar day from a to b, weekends too (a liquid fund)
  const everyDay = (a, b, fn) => { const out = []; for (let t = D(a), i = 0; t <= D(b); t += DAY) out.push([new Date(t * 1000).toISOString().slice(0, 10), fn(i++)]); return out }
  const isoOf = (t) => new Date(t * 1000).toISOString().slice(0, 10)
  // Thu 24 Dec 2026 is the last market day; Fri 25 is a holiday, then the weekend
  const equity = (to = '2026-12-24') => hist(daily('2026-12-01', to, (i) => 100 + i).filter(([d]) => d !== '2026-12-25'))

  it('a fund sold long ago adds no days: its weekend NAVs do not make a flat last day', () => {
    const navMap = new Map([['E', equity()], ['L', hist(everyDay('2026-12-01', '2026-12-27', (i) => 1000 + i * 0.2))]])
    const txns = [buy('2026-12-01', 'E', 100, 100), buy('2026-12-01', 'L', 1, 1000), sell('2026-12-03', 'L', 1, 1000.4)]
    const r = buildFamilyNav({ mfTransactions: txns, navMap, rows: [], today: D('2026-12-28') })
    expect(isoOf(r.last.t)).toBe('2026-12-24')                       // not Sunday the 27th
    expect(r.series.some((p) => [0, 6].includes(new Date(p.t * 1000).getUTCDay()) && p.t > D('2026-12-06'))).toBe(false)
    expect(r.series.find((p) => p.t === D('2026-12-05'))).toBeUndefined()   // the Saturday after it was sold
    expect(isoOf(r.day.t)).toBe('2026-12-24')
    expect(r.day.pct).toBeCloseTo(117 / 116 - 1, 9)                  // Thursday's move, not 0
    expect(r.day.pct).toBeCloseTo(r.last.nav / r.prev.nav - 1, 12)
  })

  it('a small liquid fund priced over a holiday weekend: the change shown is the last market day\'s', () => {
    const navMap = new Map([['E', equity()], ['L', hist(everyDay('2026-12-01', '2026-12-27', (i) => 1000 + i * 0.2))]])
    const txns = [buy('2026-12-01', 'E', 100, 100), buy('2026-12-01', 'L', 0.5, 1000)]   // 5% in the liquid fund
    const r = buildFamilyNav({ mfTransactions: txns, navMap, rows: [], today: D('2026-12-28') })
    expect(isoOf(r.last.t)).toBe('2026-12-27')                       // the line still has Sunday (the liquid fund moved)
    expect(Math.abs(r.last.nav / r.prev.nav - 1)).toBeLessThan(0.00005)   // which on its own would read 0.00%
    expect(r.last.share).toBeLessThan(0.06)
    expect(isoOf(r.day.t)).toBe('2026-12-24')
    const at = (d) => r.series.find((p) => p.t === D(d))
    expect(at('2026-12-24').share).toBe(1)
    expect(r.day.pct).toBeCloseTo(at('2026-12-24').nav / at('2026-12-23').nav - 1, 12)
    expect(r.day.pct).toBeGreaterThan(0.008)                         // about +0.8%
    expect(r.day.gain).toBeCloseTo(100 * 1 + 0.5 * 0.2, 6)           // 100 units up 1, and the liquid fund's day
    expect(r.changes.find((c) => c.key === '1D').pct).toBeCloseTo(r.day.pct, 12)
    expect(r.changes.find((c) => c.key === '1W').to.t).toBe(r.last.t)   // the other periods still end at the newest point
  })

  it('an evening with a few funds\' NAVs in: the change waits until most of the money is priced', () => {
    const upTo = (to) => hist(daily('2026-12-01', to, (i) => 100 + i))
    const txns = [buy('2026-12-01', 'A', 60, 100), buy('2026-12-01', 'B', 40, 100)]
    const early = buildFamilyNav({ mfTransactions: txns, navMap: new Map([['A', upTo('2026-12-17')], ['B', upTo('2026-12-18')]]), rows: [], today: D('2026-12-18') })
    expect(isoOf(early.last.t)).toBe('2026-12-18')
    expect(early.last.share).toBeCloseTo(0.4, 2)                     // only B has Friday's NAV
    expect(isoOf(early.day.t)).toBe('2026-12-17')                    // so the change is still Thursday's
    expect(early.day.pct).toBeCloseTo(112 / 111 - 1, 9)
    const late = buildFamilyNav({ mfTransactions: txns, navMap: new Map([['A', upTo('2026-12-18')], ['B', upTo('2026-12-17')]]), rows: [], today: D('2026-12-18') })
    expect(late.last.share).toBeCloseTo(0.6, 2)                      // most of the money has it
    expect(isoOf(late.day.t)).toBe('2026-12-18')
    const full = buildFamilyNav({ mfTransactions: txns, navMap: new Map([['A', upTo('2026-12-18')], ['B', upTo('2026-12-18')]]), rows: [], today: D('2026-12-18') })
    expect(isoOf(full.day.t)).toBe('2026-12-18')
    expect(full.day.pct).toBeCloseTo(113 / 112 - 1, 9)
  })

  it('only liquid funds: a Sunday is a priced day like any other', () => {
    const navMap = new Map([['L', hist(everyDay('2026-12-01', '2026-12-27', (i) => 1000 + i * 0.2))]])
    const r = buildFamilyNav({ mfTransactions: [buy('2026-12-01', 'L', 10, 1000)], navMap, rows: [], today: D('2026-12-28') })
    expect(isoOf(r.day.t)).toBe('2026-12-27')
    expect(r.day.share).toBe(1)
    expect(r.day.pct).toBeCloseTo(1005.2 / 1005 - 1, 9)
  })

  it('most of the money in a fund without NAV history: still the last market day, not the weekend', () => {
    const navMap = new Map([['E', equity()], ['L', hist(everyDay('2026-12-01', '2026-12-27', (i) => 1000 + i * 0.2))]])
    const txns = [buy('2026-12-01', 'X', 1000, 100), buy('2026-12-01', 'E', 100, 100), buy('2026-12-01', 'L', 0.5, 1000)]   // X: ₹1 lakh, no history
    const r = buildFamilyNav({ mfTransactions: txns, navMap, rows: [], today: D('2026-12-28') })
    expect(r.missing).toEqual(['X'])
    expect(isoOf(r.last.t)).toBe('2026-12-27')
    expect(r.series.find((p) => p.t === D('2026-12-24')).share).toBeLessThan(0.2)   // never half
    expect(isoOf(r.day.t)).toBe('2026-12-24')
  })

  it('a purchase dated on a day with no NAV yet: no new price, so not the day shown', () => {
    const txns = [buy('2026-12-01', 'E', 100, 100), buy('2026-12-26', 'E', 10, 117)]   // an entry dated Saturday
    const r = buildFamilyNav({ mfTransactions: txns, navMap: new Map([['E', equity()]]), rows: [], today: D('2026-12-28') })
    expect(isoOf(r.last.t)).toBe('2026-12-26')
    expect(r.last.nav).toBeCloseTo(r.prev.nav, 12)                   // money in, the NAV does not move
    expect(r.last.share).toBe(0)
    expect(isoOf(r.day.t)).toBe('2026-12-24')
    expect(r.day.pct).toBeCloseTo(117 / 116 - 1, 9)
  })

  it('the day\'s change on a line without priced shares, a short line and an old kept result', () => {
    const s = unitize([D('2025-01-01'), D('2025-01-02'), D('2025-01-03')], [1000, 1100, 1210], [1000, 0, 0])
    expect(s.every((p) => p.share === 1)).toBe(true)
    expect(dayChange(s).pct).toBeCloseTo(0.1, 9)
    expect(dayChange(s).t).toBe(D('2025-01-03'))
    expect(dayChange(s).gain).toBeCloseTo(110, 6)
    expect(dayChange(s.slice(0, 1))).toBe(null)
    expect(dayChange([])).toBe(null)
    expect(dayChange(s.map((p) => ({ t: p.t, nav: p.nav, value: p.value, units: p.units, flow: p.flow }))).pct).toBeCloseTo(0.1, 9)   // points kept before shares existed
    // nothing priced at all in the last ten days (only entries): the newest point against the one before
    const flat = unitize([D('2025-01-01'), D('2025-01-02'), D('2025-01-03')], [1000, 1100, 1100], [1000, 0, 0], [1000, 0, 0])
    expect(dayChange(flat).t).toBe(D('2025-01-03'))
    expect(dayChange(flat).pct).toBeCloseTo(0, 12)
    // a priced day more than ten days back does not count as the newest day
    const old = unitize([D('2025-01-01'), D('2025-01-02'), D('2025-02-20'), D('2025-02-21')], [1000, 1100, 1100, 1100], [1000, 0, 0, 0], [1000, 1100, 0, 0])
    expect(dayChange(old).t).toBe(D('2025-02-21'))
  })

  it('when a fund was held: sold and bought again, a same-day switch, more sold than bought', () => {
    const m = (list) => fundMoves(list)
    expect(heldSpans(m([buy('2025-01-01', '1', 10, 5), sell('2025-01-10', '1', 10, 5), buy('2025-02-01', '1', 4, 5)]))).toEqual([[D('2025-01-01'), D('2025-01-10')], [D('2025-02-01'), Infinity]])
    expect(heldSpans(m([buy('2025-01-01', '1', 10, 5), sell('2025-01-10', '1', 10, 5), buy('2025-01-10', '1', 3, 5)]))).toEqual([[D('2025-01-01'), Infinity]])
    expect(heldSpans(m([sell('2025-01-01', '1', 10, 5), buy('2025-01-05', '1', 4, 5)]))).toEqual([])               // never above zero
    expect(heldSpans(m([buy('2025-01-01', '1', 10, 5), sell('2025-01-02', '1', 9.9999999, 5)]))).toEqual([[D('2025-01-01'), D('2025-01-02')]])   // dust
    // while one fund is out and another is held, the first fund's NAV days in the gap add nothing
    const navMap = new Map([['A', hist(daily('2025-01-01', '2025-01-31', () => 10))], ['L', hist(everyDay('2025-01-01', '2025-01-31', () => 100))]])
    const txns = [buy('2025-01-01', 'A', 100, 10), buy('2025-01-01', 'L', 1, 100), sell('2025-01-08', 'L', 1, 100), buy('2025-01-24', 'L', 1, 100)]
    const r = buildFamilyNav({ mfTransactions: txns, navMap, rows: [], today: D('2025-01-31') })
    const days = r.series.map((p) => isoOf(p.t))
    expect(days).toContain('2025-01-04')        // a Saturday while the liquid fund was held
    expect(days).not.toContain('2025-01-11')    // a Saturday while it was not
    expect(days).not.toContain('2025-01-18')
    expect(days).toContain('2025-01-25')        // held again
    expect(r.last.nav).toBeCloseTo(10, 9)
  })
})
