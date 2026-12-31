// PPF worked out from its deposits (ppf.js). The figures are the scheme's rules by hand; 4,000 random accounts were also compared
// with a separate day-by-day calculation (all the same to the paisa).
import { describe, it, expect } from 'vitest'
import { ppfOn, withPpfToday, rateOn, ratesOf, addRate, quarterOf, maturesOn, partFrom, fyOf, isoDay, isPpfType, PPF_RATES } from './ppf'
import { OFFICIAL_RATES } from './fixedIncome'

const NOW = new Date(2027, 0, 10), acc = (dynamicFields, x = {}) => ({ investmentId: 'I', investmentType: 'PPF', status: 'Active', currentValue: 5, investedAmount: 3, dynamicFields, ...x })
const yearly = (from, to, a = 150000) => Array.from({ length: to - from + 1 }, (_, k) => [`${from + k}-04-05`, a])

describe('ppf', () => {
  it('its dates: 15 years after the end of the year it was opened in, part of it after 5', () => {
    expect(maturesOn('2012-06-15')).toBe('2028-04-01'); expect(maturesOn('2012-03-31')).toBe('2027-04-01'); expect(maturesOn('2012-04-01')).toBe('2028-04-01'); expect(partFrom('2012-06-15')).toBe('2018-04-01')
    expect(fyOf('2026-03-31')).toBe(2025); expect(fyOf('2026-04-01')).toBe(2026); expect(isoDay('15/06/2012')).toBe('2012-06-15'); expect(isoDay('soon')).toBe('')
  })
  it('the rate of each quarter, and the app’s official rate is the newest', () => {
    expect(['2011-11', '2011-12', '2016-09', '2016-10', '2020-03', '2020-04', '2026-12'].map((m) => rateOn(m))).toEqual([8, 8.6, 8.1, 8, 7.9, 7.1, 7.1]); expect(OFFICIAL_RATES.PPF).toBe(PPF_RATES[PPF_RATES.length - 1][1])
  })
  it('a rate the family types holds from its month, until a newer one', () => {
    const own = [['2027-04', 7.5]]; expect(['2027-03', '2027-04', '2030-01'].map((m) => rateOn(m, own))).toEqual([7.1, 7.5, 7.5]); expect(rateOn('2018-02', [['2017-08', 9]])).toBe(7.6)   // the government's next one came after it
    expect(addRate(own, '2027-04', 7.4)).toEqual([['2027-04', 7.4]]); expect(addRate(own, '2027-04', 7.1)).toEqual([]); expect(addRate(own, '2028-01', 7.2)).toEqual([['2027-04', 7.5], ['2028-01', 7.2]]); expect(ratesOf([['2027-13', 7], ['soon', 7], ['2027-04', 0], ['2027-01', '7.3'], null])).toEqual([['2027-01', 7.3]]); expect(['2027-01-01', '2027-03-31', '2027-12-05'].map(quarterOf)).toEqual(['2027-01', '2027-01', '2027-10'])
    const d = { openedOn: '2020-04-05', base: { fy: 2025, v: 1200000 } }, of = (rates, now) => ppfOn(acc({ ...d, rates }), now), end = new Date(2027, 11, 31)
    expect(of([['2027-10', 8]], end).soFar - of([], end).soFar).toBeCloseTo((of([], end).book * 0.9 * 3) / 1200, 6); expect(of([['2027-10', 8]], end)).toMatchObject({ rate: 8, ahead: { rate: 8 } }); expect(of([['2027-10', 8]], NOW)).toMatchObject({ rate: 7.1, ahead: { rate: 8 } })
  })
  it('a deposit by the 5th earns that month, one after it does not', () => {
    const of = (d) => ppfOn(acc({ openedOn: '2026-04-01', paid: [['2026-04-01', 1000], [d, 99000]] }), new Date(2026, 4, 31)).soFar
    expect(of('2026-05-05')).toBeCloseTo((1000 * 7.1) / 1200 + (100000 * 7.1) / 1200, 6); expect(of('2026-05-06')).toBeCloseTo((2 * 1000 * 7.1) / 1200, 6)
  })
  it('money taken out in a month earns nothing that month', () => {
    const p = ppfOn(acc({ openedOn: '2010-04-01', base: { fy: 2025, v: 1000000 }, paid: [['2026-04-20', -400000]] }), new Date(2026, 3, 30)); expect(p.soFar).toBeCloseTo((600000 * 7.1) / 1200, 6); expect(p.book).toBe(600000); expect(p.put).toBe(null)
  })
  it('eleven years of ₹1.5 lakh: interest added every 31 March, rounded to the rupee', () => {
    const p = ppfOn(acc({ openedOn: '2016-04-05', paid: yearly(2016, 2026) }), NOW)
    expect(p.years.map((y) => y.interest).slice(0, 10)).toEqual([12075, 24264, 37934, 53436, 62317, 77392, 93537, 110828, 129347, 149180]); expect(p.book).toBe(2400310); expect(p.value).toBeCloseTo(2528126.51, 1)
    expect(p.take).toEqual({ amount: 705477, say: 'half' }); expect(p.thisYear).toMatchObject({ put: 150000, left: 0, min: true }); expect(p.xirr).toBeGreaterThan(0.07); expect(p.xirr).toBeLessThan(0.076)
  })
  it('from a passbook balance: nine months at 7.1%, and what it comes to', () => {
    const p = ppfOn(acc({ openedOn: '2015-06-15', base: { fy: 2025, v: 1000000, put: 700000 }, paid: [['2026-03-20', 9999], ['2026-04-03', 150000]] }), NOW)   // the one before that day is in the balance already
    expect(p.value).toBeCloseTo(1211237.5, 2); expect(p.put).toBe(850000); expect(p.ahead).toEqual({ each: 150000, atEnd: 2334819, rate: 7.1 }); expect(p.take).toEqual({ amount: null, say: 'half', needs: 2022 }); expect(p.since).toBe('2026-03-31')
  })
  it('the bank’s own interest of a year replaces ours, and the next years follow it', () => {
    const a = ppfOn(acc({ openedOn: '2016-04-05', paid: yearly(2016, 2026), bankInterest: { 2016: 12500 } }), NOW); expect(a.years[0]).toMatchObject({ interest: 12500, worked: 12075, bank: true, close: 162500 }); expect(a.book).toBeGreaterThan(2400310)
  })
  it('too early: nothing can be taken out, but a loan between the 3rd and the 6th year', () => {
    const p = ppfOn(acc({ openedOn: '2023-05-02', paid: yearly(2024, 2026).concat([['2023-05-02', 100000]]) }), NOW); expect(p.take).toMatchObject({ amount: 0, say: 'early', from: '2029-04-01' }); expect(p.loan).toBe(Math.floor(p.years.find((y) => y.fy === 2024).close / 4))
    expect(ppfOn(acc({ openedOn: '2026-05-02', paid: [['2026-05-02', 500]] }), NOW).loan).toBe(0)
  })
  it('matured: asks about the extension, for a year with the form', () => {
    const p = ppfOn(acc({ openedOn: '2010-08-10', base: { fy: 2025, v: 2000000 } }), NOW); expect(p).toMatchObject({ matured: true, matures: '2026-04-01', block: { n: 1, from: '2026-04-01', to: '2031-04-01' }, next: '2031-04-01', formBy: '2027-03-31' }); expect(p.take).toEqual({ amount: 2000000, say: 'all' })
    expect(ppfOn(acc({ openedOn: '2008-08-10', base: { fy: 2025, v: 2000000 } }), NOW).formBy).toBe('')
  })
  it('extended with deposits: 60% of the balance the 5 years began with, once a year', () => {
    const d = { openedOn: '2003-08-10', base: { fy: 2022, v: 1000000 }, extended: 'with' }, on = (paid, now = NOW) => ppfOn(acc({ ...d, paid }), now)
    const p = on([['2024-04-02', 100000]]); expect(p.block).toEqual({ n: 2, from: '2024-04-01', to: '2029-04-01' }); const start = p.years.find((y) => y.fy === 2023).close; expect(p.take).toEqual({ amount: Math.floor(start * 0.6), say: 'sixty' })
    const q = on([['2025-06-10', -200000]]); expect(q.take.amount).toBe(Math.floor(start * 0.6 - 200000)); expect(on([['2026-06-10', -1000]]).take).toEqual({ amount: 0, from: '2027-04-01', say: 'taken' })
  })
  it('extended without deposits: any amount once a year, no limit to fill, no ₹500 to pay', () => {
    const p = ppfOn(acc({ openedOn: '2008-08-10', base: { fy: 2023, v: 2000000 }, extended: 'without' }), NOW); expect(p.take).toEqual({ amount: Math.floor(p.book), say: 'any' }); expect(p.thisYear.closed).toBe(true); expect(p.years.some((y) => y.short)).toBe(false); expect(p.ahead.each).toBe(0)
  })
  it('years without ₹500, and more than ₹1.5 lakh, are named', () => {
    const p = ppfOn(acc({ openedOn: '2019-05-02', paid: [['2019-05-02', 1000], ['2021-07-01', 160000], ['2022-07-01', 499], ['2026-04-02', 100]] }), NOW); expect(p.years.filter((y) => y.short).map((y) => y.fy)).toEqual([2020, 2022, 2023, 2024, 2025]); expect(p.years.filter((y) => y.over).map((y) => y.fy)).toEqual([2021]); expect(p.thisYear.min).toBe(false)
    expect(ppfOn(acc({ openedOn: '2019-05-02', paid: [['2022-07-01', 5000]] }), NOW).years[0].fy).toBe(2019)   // the years before the first deposit are there too
  })
  it('a deposit that goes on by itself is added on its day, until it matures (or on, with deposits)', () => {
    const d = { openedOn: '2026-04-01', paid: [['2026-04-05', 5000]], going: { a: 5000, every: 1, day: 5, next: '2026-05-05' } }, p = ppfOn(acc(d), NOW); expect(p.t.paid.map((x) => x.d)).toEqual(['2026-04-05', '2026-05-05', '2026-06-05', '2026-07-05', '2026-08-05', '2026-09-05', '2026-10-05', '2026-11-05', '2026-12-05', '2027-01-05'])
    expect(p.t.going).toEqual({ a: 5000, every: 1, day: 5, next: '2027-02-05' }); expect(p.thisYear.put).toBe(50000); expect(p.ahead.each).toBe(60000)
    const old = { openedOn: '2010-05-01', base: { fy: 2024, v: 100000 }, going: { a: 1000, every: 1, day: 31, next: '2025-12-31' } }, a = ppfOn(acc(old), NOW), b = ppfOn(acc({ ...old, extended: 'with' }), NOW)   // matured on 1 April 2026
    expect(a.t.paid.map((x) => x.d)).toEqual(['2025-12-31', '2026-01-31', '2026-02-28', '2026-03-31']); expect(a.t.going).toBe(null); expect(b.t.paid.length).toBe(13); expect(b.t.going.next).toBe('2027-01-31')
  })
  it('on 31 March the year is over: its interest is in the balance', () => {
    const p = ppfOn(acc({ openedOn: '2025-04-01', paid: [['2025-04-01', 120000]] }), new Date(2026, 2, 31)); expect(p.soFar).toBe(0); expect(p.book).toBe(120000 + 8520); expect(p.thisYear.put).toBe(120000)
  })
  it('not enough known: says what is missing, and leaves the value typed alone', () => {
    expect(ppfOn(acc({}), NOW)).toMatchObject({ ok: false, missing: ['opened', 'money'] }); expect(ppfOn(acc({ openedOn: '2030-01-01', base: { fy: 2025, v: 5 } }), NOW).missing).toEqual(['opened']); expect(ppfOn(acc({ openedOn: '2020-01-01', paid: [['2028-01-01', 5]] }), NOW).missing).toEqual(['money'])
    const l = [acc({}), acc({ openedOn: '2015-06-15', base: { fy: 2025, v: 1000000 } }, { investmentType: 'EPF' })]; expect(withPpfToday(l, NOW)).toEqual(l); expect(withPpfToday(null)).toBe(null)
  })
  it('the list gets today’s balance, what was put in and the day it matures; details kept as text stay text', () => {
    const d = { openedOn: '2015-06-15', base: { fy: 2025, v: 1000000, put: 700000 }, paid: [['2026-04-03', 150000]] }, [a, b, c] = withPpfToday([acc(d), acc(JSON.stringify(d)), acc(d, { status: 'Matured' })], NOW)
    expect(a).toMatchObject({ currentValue: 1211238, investedAmount: 850000, dynamicFields: { maturityDate: '2031-04-01', openedOn: '2015-06-15' } }); expect(typeof b.dynamicFields).toBe('string'); expect(JSON.parse(b.dynamicFields).maturityDate).toBe('2031-04-01'); expect(c.currentValue).toBe(5)
    expect(['PPF', 'PPF account', 'Public Provident Fund', 'EPF', 'VPF'].map(isPpfType)).toEqual([true, true, true, false, false])
  })
})
