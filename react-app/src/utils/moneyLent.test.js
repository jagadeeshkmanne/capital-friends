import { describe, it, expect } from 'vitest'
import { lentNow, withLentToday, afterReceiving, monthsBetween, addMonths, rateText, dueText, yearRate, isLent, toDay, isFamilyLoan, loanNow, withFamilyLoansToday, afterPaying } from './moneyLent'

const at = (s) => toDay(s)
const lent = (dyn, extra = {}) => ({ investmentId: 'OI-9', investmentType: 'Money lent', investmentName: 'Suresh', investedAmount: 200000, status: 'Active', dynamicFields: dyn, ...extra })

describe('money lent: interest and what is owed', () => {
  it('₹2 per ₹100 a month counts whole months: 9 months on ₹2,00,000 is ₹36,000', () => {
    const s = lentNow(lent({ givenOn: '2026-03-10', rateKind: 'month', rate: 2 }), at('2026-12-10'))
    expect(s.interest).toBe(36000)
    expect(s.owed).toBe(236000)
    expect(s.rate).toBe(24)
  })
  it('days over whole months count as part of a month (30 days)', () => {
    const s = lentNow(lent({ givenOn: '2026-03-10', rateKind: 'month', rate: 2 }), at('2026-12-25'))
    expect(s.interest).toBe(Math.round(200000 * 0.02 * (9 + 15 / 30)))
  })
  it('% a year counts days', () => {
    const s = lentNow(lent({ givenOn: '2026-03-10', rateKind: 'year', rate: 24 }), at('2026-12-10'))
    expect(s.interest).toBe(Math.round(200000 * 0.24 * 275 / 365))
  })
  it('money received pays the interest due first, then the amount given', () => {
    const onlyInterest = lentNow(lent({ givenOn: '2026-03-10', rateKind: 'month', rate: 2, received: [{ date: '2026-06-10', amount: 12000 }] }), at('2026-12-10'))
    expect(onlyInterest.left).toBe(200000)
    expect(onlyInterest.owed).toBe(224000)
    const more = lentNow(lent({ givenOn: '2026-03-10', rateKind: 'month', rate: 2, received: [{ date: '2026-06-10', amount: 50000 }] }), at('2026-12-10'))
    expect(more.left).toBe(162000)
    expect(more.owed).toBe(162000 + Math.round(162000 * 0.02 * 6))
  })
  it('no interest: what was given less what came back', () => {
    const s = lentNow(lent({ givenOn: '2026-01-01', received: [{ date: '2026-02-01', amount: 20000 }] }, { investedAmount: 50000 }), at('2026-12-10'))
    expect(s.interest).toBe(0)
    expect(s.owed).toBe(30000)
  })
  it('money dated after today is not counted yet', () => {
    const s = lentNow(lent({ givenOn: '2026-01-01', received: [{ date: '2027-01-05', amount: 20000 }] }, { investedAmount: 50000 }), at('2026-12-10'))
    expect(s.owed).toBe(50000)
  })
  it('without the date given there is no interest to count', () => {
    expect(lentNow(lent({ rateKind: 'month', rate: 2 }), at('2026-12-10')).owed).toBe(200000)
  })
  it('repaid or written off: nothing is owed', () => {
    expect(lentNow(lent({ givenOn: '2026-01-01' }, { status: 'Repaid' })).owed).toBe(0)
    const w = lentNow(lent({ givenOn: '2026-01-01' }, { status: 'Written off' }))
    expect(w.owed).toBe(0)
    expect(w.closed).toBe('Written off')
  })
})

describe('money lent: when it is due', () => {
  it('all at once by a date: late after it', () => {
    const s = lentNow(lent({ givenOn: '2026-03-10', backKind: 'once', dueDate: '2026-12-01' }), at('2026-12-10'))
    expect(s.late).toBe(9)
    expect(dueText(s)).toEqual({ text: '9 days late', tone: 'late' })
  })
  it('due in a few days, and due today', () => {
    const s = lentNow(lent({ givenOn: '2026-03-10', backKind: 'once', dueDate: '2026-12-15' }), at('2026-12-10'))
    expect(s.soon).toBe(true)
    expect(dueText(s).text).toBe('due in 5 days')
    expect(dueText(lentNow(lent({ givenOn: '2026-03-10', backKind: 'once', dueDate: '2026-12-10' }), at('2026-12-10'))).text).toBe('due today')
  })
  it('every month: the next unpaid month, and how many are late', () => {
    const s = lentNow(lent({ givenOn: '2026-03-10', backKind: 'monthly', monthly: 10000, firstDue: '2026-04-10',
      received: [{ date: '2026-04-10', amount: 10000 }, { date: '2026-05-10', amount: 10000 }, { date: '2026-06-10', amount: 10000 }] }), at('2026-12-10'))
    expect(s.due.getTime()).toBe(at('2026-07-10').getTime())
    expect(s.missed).toBe(5)
    expect(dueText(s).tone).toBe('late')
    expect(dueText(s).text).toBe('₹10,000 a month · 5 payments late')
  })
  it('every month, paid up: the next date, not late', () => {
    const s = lentNow(lent({ givenOn: '2026-11-01', backKind: 'monthly', monthly: 10000, received: [{ date: '2026-12-01', amount: 10000 }] }), at('2026-12-10'))
    expect(s.due.getTime()).toBe(at('2027-01-01').getTime())
    expect(s.late).toBe(0)
    expect(dueText(s).text).toBe('₹10,000 a month · next 1 Jan 2027')
  })
  it('no fixed date: never late', () => {
    const s = lentNow(lent({ givenOn: '2020-01-01' }), at('2026-12-10'))
    expect(s.due).toBe(null)
    expect(dueText(s)).toEqual({ text: 'No fixed date', tone: 'open' })
  })
})

describe('money lent: in the app', () => {
  it('the list shows what is owed today as the current value', () => {
    const list = [{ investmentId: 'A', investmentType: 'Fixed Deposit', currentValue: 5 }, lent({ givenOn: '2026-03-10', rateKind: 'month', rate: 2 }, { currentValue: 1 })]
    const out = withLentToday(list, at('2026-12-10'))
    expect(out[0]).toBe(list[0])
    expect(out[1].currentValue).toBe(236000)
  })
  it('money back that clears it marks it repaid', () => {
    const i = lent({ givenOn: '2026-03-10', rateKind: 'month', rate: 2 })
    const part = afterReceiving(i, { date: '2026-12-10', amount: 36000 }, at('2026-12-10'))
    expect(part.status).toBe('Active')
    expect(part.currentValue).toBe(200000)
    const all = afterReceiving(i, { date: '2026-12-10', amount: 236000 }, at('2026-12-10'))
    expect(all.status).toBe('Repaid')
    expect(all.currentValue).toBe(0)
    expect(all.dynamicFields.received).toEqual([{ date: '2026-12-10', amount: 236000 }])
  })
  it('helpers', () => {
    expect(isLent({ investmentType: 'Money lent' })).toBe(true)
    expect(isLent({ investmentType: 'Fixed Deposit' })).toBe(false)
    expect(yearRate('month', 2)).toBe(24)
    expect(rateText('month', 2)).toBe('₹2 per ₹100 a month (24% a year)')
    expect(rateText('year', 12)).toBe('12% a year')
    expect(rateText('none', 0)).toBe('No interest')
    expect(monthsBetween(at('2026-01-31'), at('2026-02-28'))).toBe(1)
    expect(addMonths(at('2026-01-31'), 1).getDate()).toBe(28)
  })
})

describe('money borrowed from family or friends', () => {
  const loan = (dyn, extra = {}) => ({ liabilityId: 'L9', liabilityType: 'From family or friend', lenderName: 'Uncle Mohan', outstandingBalance: 1, status: 'Active', dynamicFields: { amount: 300000, ...dyn }, ...extra })
  it('owed today, the same way as money lent', () => {
    const s = loanNow(loan({ givenOn: '2026-06-18', rateKind: 'year', rate: 9, backKind: 'monthly', monthly: 15000, firstDue: '2026-07-18',
      received: ['2026-07-18', '2026-08-18', '2026-09-18', '2026-10-18', '2026-11-18'].map((date) => ({ date, amount: 15000 })) }), at('2026-12-18'))
    expect(s.due.getTime()).toBe(at('2026-12-18').getTime())
    expect(s.inDays).toBe(0)
    expect(s.owed).toBeLessThan(300000)
    expect(isFamilyLoan(loan({}))).toBe(true)
    expect(isFamilyLoan({ liabilityType: 'Home Loan' })).toBe(false)
  })
  it('the loans list shows what is owed today as the outstanding; a closed one is left as it is', () => {
    const out = withFamilyLoansToday([{ liabilityId: 'H', liabilityType: 'Home Loan', outstandingBalance: 5 }, loan({ givenOn: '2026-12-01' }), loan({ givenOn: '2026-12-01' }, { liabilityId: 'C', status: 'Closed', outstandingBalance: 0 })], at('2026-12-18'))
    expect(out[0].outstandingBalance).toBe(5)
    expect(out[1].outstandingBalance).toBe(300000)
    expect(out[2].outstandingBalance).toBe(0)
  })
  it('a payment that clears it closes the loan', () => {
    const l = loan({ givenOn: '2026-12-01' })
    expect(afterPaying(l, { date: '2026-12-18', amount: 100000 }, at('2026-12-18'))).toMatchObject({ outstandingBalance: 200000, status: 'Active' })
    const all = afterPaying(l, { date: '2026-12-18', amount: 300000 }, at('2026-12-18'))
    expect(all).toMatchObject({ outstandingBalance: 0, status: 'Closed' })
    expect(all.dynamicFields.amount).toBe(300000)
  })
})
