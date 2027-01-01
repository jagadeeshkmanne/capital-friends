import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseCSV } from '../holdingsImport'
import { npsRows } from '../nps'
import { paidReturn, readPaid } from '../payments'
import { dayIn, joinNps, lineOf, npsEntry, npsShort, num, parseNpsStatement } from './statement'
import { C1, E1, E2, G1, npsStatements } from './sampleStatement'

const rows = npsRows(JSON.parse(readFileSync(new URL('../npsSample.json', import.meta.url), 'utf8')))
const THREE = [{ name: E1, nav: 38, grow: 0.11, share: 0.5 }, { name: C1, nav: 25, grow: 0.075, share: 0.3 }, { name: G1, nav: 23.5, grow: 0.07, share: 0.2 }]
const read = (f) => parseNpsStatement(parseCSV(f.text))
const one = npsStatements({ schemes: THREE }), all = one.files.map(read)   // April 2023 to December 2026: four files

describe('one NPS statement', () => {
  it('whose, which tier, which year, up to which day', () => {
    expect(all.map((s) => [s.tier, s.pran, s.name, s.fy, s.on])).toEqual([[1, '5678', 'SHRI RAVI KUMAR VERMA', 2023, '2024-03-31'], [1, '5678', 'SHRI RAVI KUMAR VERMA', 2024, '2025-03-31'], [1, '5678', 'SHRI RAVI KUMAR VERMA', 2025, '2026-03-31'], [1, '5678', 'SHRI RAVI KUMAR VERMA', 2026, '2026-12-31']])
  })
  it('each scheme with its units, NAV and value, and its lines end at those units', () => {
    const s = all[3]; expect(s.schemes.map((x) => x.name)).toEqual([E1, C1, G1]); s.schemes.forEach((x) => expect(x.units).toBeCloseTo(one.units[x.name], 3))
    expect(s.schemes.reduce((t, x) => t + x.value, 0)).toBeCloseTo(one.value, 1); expect(all.every((x) => x.adds)).toBe(true)
  })
  it('every contribution on its day; charges are not money in or out', () => {
    expect(all[0].paid).toHaveLength(12); expect(all[0].paid[0]).toEqual({ d: '2023-04-05', a: 5000, t: 1, boss: 0 }); expect(all.flatMap((s) => s.paid).map((p) => [p.d, p.a])).toEqual(one.paid)
    expect([all[3].total.put, all[3].total.out]).toEqual([45 * 5000, 0])
  })
  it('the employer’s part, and money taken out', () => {
    const x = npsStatements({ schemes: THREE, each: 2000, boss: 3000, from: '2024-04', upto: '2026-03', out: { on: '2025-09', a: 20000 } }), s = x.files.map(read)
    expect(s[0].paid[0]).toEqual({ d: '2024-04-05', a: 5000, t: 1, boss: 3000 }); expect(s[1].paid.find((p) => p.a < 0)).toEqual({ d: '2025-09-20', a: -20000, t: 1, boss: 0 }); expect(s[1].total.out).toBe(20000); expect(s[1].adds).toBe(true)
  })
  it('the older layout, the schemes side by side', () => {
    const x = npsStatements({ schemes: THREE, from: '2020-04', upto: '2021-03', wide: true }), s = read(x.files[0])
    expect(s.schemes.map((y) => y.name)).toEqual([E1, C1, G1]); s.schemes.forEach((y) => expect(y.units).toBeCloseTo(x.units[y.name], 3)); expect(s.paid.map((p) => [p.d, p.a])).toEqual(x.paid); expect([s.on, s.adds]).toEqual(['2021-03-31', true])
  })
  it('without its contributions part, what the schemes got', () => {
    const t = one.files[1].text, cut = t.slice(0, t.indexOf('Contribution/Redemption')) + t.slice(t.indexOf('Transaction Details')); expect(parseNpsStatement(parseCSV(cut)).paid.map((p) => [p.d, Math.round(p.a)])).toEqual(one.paid.slice(12, 24))
  })
  it('a file that is something else is not taken for one', () => {
    for (const t of ['Date,Narration,Withdrawal,Deposit\n01/04/2025,Salary,,50000', 'Symbol,Quantity,Avg price\nTCS,10,3400', '', 'Transaction Details\nDate,Description\n01-Apr-2025,Tea']) expect(parseNpsStatement(parseCSV(t))).toBe(null)
  })
  it('amounts, days and lines as they are printed', () => {
    expect(['Rs 1,23,456.78', '(12.50)', '-3.2', '', 'NA', '₹ 5,000'].map(num)).toEqual([123456.78, -12.5, -3.2, null, null, 5000])
    expect(['05-Apr-2025', 'as on March 31, 2026 (in Rs)', '05/04/2025', '2025-04-05', '45752', 'Total', '31-Foo-2025'].map(dayIn)).toEqual(['2025-04-05', '2026-03-31', '2025-04-05', '2025-04-05', '2025-04-05', '', ''])
    expect(['By Contribution for April,2025', 'By Arrear for 2024', 'Billing for Q1, 2025-2026', 'To Withdrawal on account of Subscriber Initiated Scheme Preference Change', 'By Contribution on account of Rebalancing of Assets as per Regulatory Requirement', 'To Withdrawal due to Partial Withdrawal', 'Opening balance', 'Closing Balance'].map((t) => lineOf(t, 1))).toEqual(['in', 'in', 'charge', 'switch', 'switch', 'out', 'open', 'close'])
  })
})

describe('the years put together, and saved', () => {
  const T2 = npsStatements({ tier: 2, schemes: [{ name: E2, nav: 40, grow: 0.1, share: 1 }], each: 2000, from: '2025-07' })
  it('the newest gives the units, all of them the contributions; a year twice counts once', () => {
    const j = joinNps([all[3], all[1], all[0], all[2], all[1]]); expect(j.tiers).toHaveLength(1); const t = j.tiers[0]
    expect([t.years, t.gaps, t.on, t.paid.length, t.adds]).toEqual([[2023, 2024, 2025, 2026], [], '2026-12-31', 45, true])
  })
  it('a year printed in June and again in December: the later one', () => {
    const june = read(npsStatements({ schemes: THREE, upto: '2026-06' }).files[3]); expect(joinNps([all[3], june]).tiers[0].paid).toHaveLength(9); expect(joinNps([june, all[3]]).tiers[0].paid).toHaveLength(9)
  })
  it('a new NPS: its schemes by their code, what was put in, and the yearly return', () => {
    const e = npsEntry(joinNps(all), { owner: 'M1', ownerName: 'Ravi Kumar Verma', rows })
    expect([e.investmentType, e.investmentName, e.familyMemberId, e.investedAmount, e.short, e.unknown]).toEqual(['NPS', 'NPS – Ravi', 'M1', 225000, 0, 0]); expect(e.dynamicFields.schemes.map((s) => s.id)).toEqual(['SM008001', 'SM008002', 'SM008003'])
    const paid = readPaid(e.dynamicFields), today = e.dynamicFields.schemes.reduce((s, x) => s + x.units * rows.find((r) => r.id === x.id).nav, 0); expect(e.currentValue).toBeCloseTo(today, 1)
    // the same return worked out another way: the rate at which every payment grows to the value
    const now = new Date(2026, 11, 31), at = (r) => paid.reduce((s, p) => s + p.a * (1 + r) ** ((now - new Date(`${p.d}T00:00:00`)) / 864e5 / 365), 0) - one.value; let lo = -0.5, hi = 1; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (at(m) > 0) hi = m; else lo = m }
    expect(paidReturn(paid, one.value, now)).toBeCloseTo(lo, 3); expect(lo).toBeGreaterThan(0.07); expect(lo).toBeLessThan(0.1)
  })
  it('a year missing: says how much is not there, and the money put in is the statement’s own', () => {
    const e = npsEntry(joinNps(all.slice(1)), { owner: 'M1', ownerName: 'Ravi', rows }); expect([e.short, e.investedAmount]).toEqual([60000, 225000])
    const gap = joinNps([all[0], all[3]]); expect(gap.tiers[0].gaps).toEqual([[2024, 2025]]); expect(npsEntry(gap, { owner: 'M1', rows }).short).toBe(120000)
    // the missing year added later: nothing is missing any more
    const later = npsEntry(joinNps([all[0]]), { had: { ...e, investmentId: 'OI-1' }, dyn: e.dynamicFields, owner: 'M1', rows }); expect([later.short, later.investedAmount, readPaid(later.dynamicFields).length, later.investmentId]).toEqual([0, 225000, 45, 'OI-1'])
    expect(later.dynamicFields.schemes).toEqual(e.dynamicFields.schemes)   // an older year does not bring back its old units
  })
  it('typed by hand before: the same years give way, other years and the other tier stay', () => {
    const typed = [['2021-04-05', 1000, 1], ['2025-06-10', 9999, 1], ['2025-08-05', 700, 2]], e = npsEntry(joinNps(all), { had: { investmentId: 'OI-1', investmentName: 'My NPS' }, dyn: { paid: typed, schemes: [{ id: 'SM008004', units: 10 }], monthlyContribution: 5000 }, owner: 'M1', rows }), p = readPaid(e.dynamicFields)
    expect([p.some((x) => x.a === 9999), p.some((x) => x.a === 1000), p.some((x) => x.a === 700), e.investmentName, e.dynamicFields.monthlyContribution]).toEqual([false, true, true, 'My NPS', 5000]); expect(e.dynamicFields.schemes.map((s) => s.id)).toEqual(['SM008004', 'SM008001', 'SM008002', 'SM008003'])
  })
  it('Tier 1 and Tier 2 together in one NPS', () => {
    const e = npsEntry(joinNps([...all, ...T2.files.map(read)]), { owner: 'M1', ownerName: 'Ravi', rows }); expect(e.dynamicFields.schemes.map((s) => s.id)).toEqual(['SM008001', 'SM008002', 'SM008003', 'SM008004']); expect([e.investedAmount, e.short]).toEqual([225000 + 18 * 2000, 0]); expect(readPaid(e.dynamicFields).filter((p) => p.t === 2)).toHaveLength(18)
  })
  it('a scheme that is not in the price list: the value is saved, not half of the units', () => {
    const s = npsStatements({ schemes: [{ name: E1, nav: 51, grow: 0.11, share: 0.5 }, { name: 'XYZ PENSION FUND SCHEME Q - TIER I', nav: 12, grow: 0.05, share: 0.5 }], from: '2026-04' }), e = npsEntry(joinNps(s.files.map(read)), { owner: 'M1', rows }); expect(e.unknown).toBe(1); expect(e.dynamicFields.schemes).toBe(undefined); expect(e.currentValue).toBeCloseTo(s.value, 1)
  })
  it('rounding is not a missing year', () => { expect(npsShort({ 1: ['2026-12-31', 225004, 0] }, [{ d: '2026-04-05', a: 225000, t: 1 }])).toBe(0); expect(npsShort(undefined, [])).toBe(0) })
})
