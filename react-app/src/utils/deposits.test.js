import { describe, it, expect } from 'vitest'
import { depositOn, withDepositsToday, worksItself, plusMonths, monthsTo, ymd, termsOf, missingOf } from './deposits'

const fd = (x = {}, amount = 100000) => ({ investmentType: 'Fixed Deposit', investedAmount: amount, currentValue: amount, status: 'Active', dynamicFields: { interestRate: 7, startDate: '2024-04-10', maturityDate: '2029-04-10', interestTo: 'deposit', interestEvery: 'Quarterly', ...x } })
const rd = (x = {}) => ({ investmentType: 'Recurring Deposit', investedAmount: 0, currentValue: 0, status: 'Active', dynamicFields: { monthlyContribution: 5000, interestRate: 7, startDate: '2026-01-05', maturityDate: '2027-01-05', ...x } })
const at = (d) => new Date(`${d}T10:00:00`)

describe('dates', () => {
  it('months, and days in any form', () => {
    expect(plusMonths('2026-01-31', 1)).toBe('2026-02-28'); expect(plusMonths('2026-11-15', 3)).toBe('2027-02-15'); expect(plusMonths('2024-02-29', 12)).toBe('2025-02-28'); expect(monthsTo('2026-01-31', '2026-02-28')).toBe(1); expect(monthsTo('2026-01-10', '2026-03-09')).toBe(1); expect(monthsTo('2026-01-10', '2026-01-09')).toBe(0)
    expect(ymd('10/02/2026')).toBe('2026-02-10'); expect(ymd('2026-02-10T00:00:00.000Z')).toBe('2026-02-10'); expect(ymd('')).toBe(''); expect(ymd(new Date(2026, 1, 3))).toBe('2026-02-03')
  })
})
describe('a cumulative FD', () => {
  it('5 years at 7%, added every quarter: the amount banks print', () => {
    const d = depositOn(fd(), at('2026-12-31')); expect(Math.round(d.atEnd)).toBe(141478); expect(d.yearly).toBeCloseTo(0.0719, 4); expect(d.matured).toBe(false)
    // 10 whole quarters to 10 October 2026, then 82 days
    expect(d.value).toBeCloseTo(100000 * Math.pow(1.0175, 10) * (1 + (0.07 * 82) / 365), 6); expect(d.earned).toBeCloseTo(d.value - 100000, 6)
  })
  it('monthly, half-yearly and yearly', () => { const e = (every) => Math.round(depositOn(fd({ interestEvery: every }), at('2026-12-31')).atEnd); expect(e('Monthly')).toBe(141763); expect(e('Half-yearly')).toBe(141060); expect(e('Yearly')).toBe(140255) })
  it('the years add up to the whole interest', () => {
    const d = depositOn(fd(), at('2026-12-31')); expect(d.years.map((y) => y.fy)).toEqual([2024, 2025, 2026, 2027, 2028, 2029]); expect(d.years.reduce((s, y) => s + y.interest, 0)).toBeCloseTo(d.total, 4); expect(d.years.filter((y) => y.now).map((y) => y.fy)).toEqual([2026]); expect(d.years.every((y) => y.interest > 0)).toBe(true)
  })
  it('up to six months: simple interest', () => expect(depositOn(fd({ startDate: '2026-07-01', maturityDate: '2026-12-28' }), at('2027-01-05')).atEnd).toBeCloseTo(100000 * (1 + (0.07 * 180) / 365), 6))
  it('the receipt’s maturity amount wins, on the way too', () => {
    const d = depositOn(fd({ maturityAmount: 141500 }), at('2026-12-31')), w = depositOn(fd(), at('2026-12-31')); expect(d.atEnd).toBe(141500); expect(d.earned / w.earned).toBeCloseTo((141500 - 100000) / (w.atEnd - 100000), 6); expect(depositOn(fd({ maturityAmount: 141500 }), at('2029-05-01')).value).toBeCloseTo(141500, 6)
    expect(depositOn(fd({ maturityAmount: 5000 }), at('2026-12-31')).atEnd).toBeCloseTo(w.atEnd, 6)   // less than what was put in: a slip of the finger
  })
  it('after maturity it stays at the maturity amount; before it starts there is nothing', () => { const d = depositOn(fd(), at('2030-01-01')); expect(d.value).toBeCloseTo(d.atEnd, 6); expect(d.matured).toBe(true); expect(depositOn(fd({ startDate: '2027-02-01' }), at('2026-12-31')).started).toBe(false) })
})
describe('the figures banks and the Post Office publish', () => {
  const one = (r, x) => depositOn(fd({ interestRate: r, startDate: '2024-01-01', maturityDate: '2025-01-01', ...x }, 10000), at('2025-06-01'))
  it('HDFC Bank: 150 days at 8%, a normal and a leap year', () => {
    const h = (a, b) => depositOn(fd({ interestRate: 8, startDate: a, maturityDate: b }), at('2015-01-01')).total; expect(h('2010-01-01', '2010-05-31')).toBeCloseTo(3287.67, 2); expect(h('2012-01-01', '2012-05-30')).toBeCloseTo(3278.69, 2)
  })
  it('Post Office Time Deposit: ₹10,000 brings 708, 719, 729 and 771 a year', () => expect([6.9, 7, 7.1, 7.5].map((r) => Math.round(one(r).total))).toEqual([708, 719, 729, 771]))
  it('Post Office RD at 6.7%: ₹100 a month is ₹7,137 after five years; ₹1,000 a month year by year', () => {
    const p = (amt, day) => depositOn(rd({ monthlyContribution: amt, interestRate: 6.7, startDate: '2024-01-01', maturityDate: '2029-01-01' }), at(day)); expect(Math.round(p(100, '2030-01-01').atEnd)).toBe(7137); expect(Math.round(p(5000, '2030-01-01').atEnd)).toBe(356829)
    // on the 1st the next instalment is in it too
    expect([2025, 2026, 2027, 2028].map((y) => Math.round(p(1000, `${y}-01-01`).value - 1000))).toEqual([12442, 25739, 39949, 55136]); expect(Math.round(p(1000, '2029-01-01').value)).toBe(71366)
  })
  it('a monthly payout is discounted: 6% pays 5.97% ÷ 12; quarterly pays a full quarter', () => {
    const m = one(6, { interestTo: 'bank', interestEvery: 'Monthly' }), q = one(6, { interestTo: 'bank' }); expect((m.each * 12) / 100).toBeCloseTo(5.97, 2); expect(q.each).toBeCloseTo(150, 6); expect(m.yearly).toBeCloseTo(q.yearly, 4)
    expect(one(6, { interestTo: 'bank', interestEvery: 'Monthly', interestEach: 49 }).received).toBeCloseTo(49 * 12, 6)
  })
})
describe('a non-cumulative FD', () => {
  it('pays its interest out; the value keeps only what was not paid yet', () => {
    const d = depositOn(fd({ interestTo: 'bank', interestEvery: 'Quarterly' }), at('2026-12-31')); expect(d.received).toBeCloseTo(1750 * 10, 6); expect(d.value).toBeCloseTo(100000 + (100000 * 0.07 * 82) / 365, 6); expect(d.atEnd).toBe(100000); expect(d.next.on).toBe('2027-01-10'); expect(d.next.amount).toBeCloseTo(1750, 6); expect(d.total).toBeCloseTo(35000, 6); expect(d.yearly).toBeCloseTo(0.0719, 4)
    expect(d.years.reduce((s, y) => s + y.interest, 0)).toBeCloseTo(35000, 4); expect(depositOn(fd({ interestTo: 'bank' }), at('2030-01-01')).value).toBe(100000)
  })
})
describe('a recurring deposit', () => {
  it('₹5,000 for 12 months at 7%: ₹62,310 at maturity', () => {
    const d = depositOn(rd(), at('2026-12-31')); expect(d.n).toBe(12); expect(d.nPaid).toBe(12); expect(d.putIn).toBe(60000); expect(Math.abs(d.atEnd - 62310)).toBeLessThan(6); expect(d.value).toBeGreaterThan(61900); expect(d.value).toBeLessThan(d.atEnd)
    const h = depositOn(rd(), at('2026-06-20')); expect(h.nPaid).toBe(6); expect(h.putIn).toBe(30000); expect(h.next).toEqual({ on: '2026-07-05', amount: 5000 }); expect(h.value).toBeGreaterThan(30000); expect(depositOn(rd(), at('2027-06-01')).value).toBeCloseTo(d.atEnd, 6)
    expect(d.years.reduce((s, y) => s + y.interest, 0)).toBeCloseTo(d.total, 4); expect(d.years.reduce((s, y) => s + y.put, 0)).toBe(60000)
  })
  it('the bank’s own maturity amount', () => { const d = depositOn(rd({ maturityAmount: 62400 }), at('2027-02-01')); expect(d.value).toBeCloseTo(62400, 6); expect(d.yearly).toBeGreaterThan(0.07) })
})
describe('the days at the edges', () => {
  const book = (R, r, n) => { const i = r / 400; return (R * (Math.pow(1 + i, n / 3) - 1)) / (1 - Math.pow(1 + i, -1 / 3)) }
  it('an RD begun on the 31st, or with its maturity typed a day early, is the printed formula to the paisa', () => {
    const e = (a, b) => depositOn(rd({ startDate: a, maturityDate: b }), at('2040-01-01')); expect(e('2023-07-31', '2032-12-31').atEnd).toBeCloseTo(book(5000, 7, 113), 4); expect(e('2024-08-30', '2026-02-28').atEnd).toBeCloseTo(book(5000, 7, 18), 4)
    const d = e('2026-01-05', '2027-01-04'); expect(d.n).toBe(12); expect(d.atEnd).toBeCloseTo(book(5000, 7, 12), 4); expect(d.putIn).toBe(60000)
  })
  it('exactly six months is simple interest, even when they are 184 days; a day more is not', () => {
    const e = (b) => depositOn(fd({ startDate: '2025-07-22', maturityDate: b }), at('2030-01-01')).total; expect(e('2026-01-22')).toBeCloseTo((100000 * 0.07 * 184) / 365, 6); expect(e('2026-01-23')).toBeCloseTo(100000 * 1.0175 * 1.0175 * (1 + 0.07 / 365) - 100000, 6)
  })
  it('the yearly return of a one-year deposit is what it brings in the year', () => { const d = depositOn(fd({ interestRate: 7.25, startDate: '2026-02-10', maturityDate: '2027-02-10' }), at('2026-12-31')); expect(d.yearly).toBeCloseTo(Math.pow(1 + 0.0725 / 4, 4) - 1, 8) })
})
describe('the list', () => {
  it('only deposits with all their terms move; the rest keep what was typed', () => {
    const old = { ...fd(), currentValue: 111111 }, L = [old, { ...fd({ interestTo: undefined }), currentValue: 5 }, { ...fd({ valueByHand: true }), currentValue: 6 }, { investmentType: 'PPF', currentValue: 7 }, rd()], out = withDepositsToday(L, at('2026-12-31'))
    expect(out[0].currentValue).toBe(Math.round(depositOn(old, at('2026-12-31')).value)); expect(out.slice(1, 4).map((i) => i.currentValue)).toEqual([5, 6, 7]); expect(out[4].investedAmount).toBe(60000); expect(worksItself(L[1])).toBe(false); expect(missingOf(termsOf(L[1]))).toEqual(['interest'])
    const same = [{ investmentType: 'PPF' }]; expect(withDepositsToday(same)).toBe(same); expect(withDepositsToday(null)).toBe(null)
    expect(worksItself({ ...old, dynamicFields: JSON.stringify(JSON.stringify(old.dynamicFields)) })).toBe(true)
  })
})
