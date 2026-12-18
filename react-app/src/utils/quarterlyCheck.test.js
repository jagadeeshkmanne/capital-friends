import { describe, it, expect } from 'vitest'
import { checkItems, checkDue, confirmed, readCheck, CHECK_KEY } from './quarterlyCheck'

const now = new Date(2026, 11, 18)
const base = {
  otherInvList: [
    { investmentId: 'FD', investmentName: 'HDFC FD', investmentType: 'Fixed Deposit', currentValue: 500000, status: 'Active', lastUpdated: '10/06/2026' },
    { investmentId: 'PPF', investmentName: 'PPF', investmentType: 'PPF', currentValue: 900000, status: 'Active', lastUpdated: '01/12/2026' },
    { investmentId: 'G', investmentName: 'Gold', investmentType: 'Physical Gold', currentValue: 970000, status: 'Active', lastUpdated: '01/01/2026', dynamicFields: { weightGrams: 80 } },
    { investmentId: 'L', investmentName: 'Suresh', investmentType: 'Money lent', investedAmount: 200000, currentValue: 225067, status: 'Active', lastUpdated: '10/03/2026',
      dynamicFields: { givenOn: '2026-03-10', received: [{ date: '2026-06-10', amount: 12000 }] } },
    { investmentId: 'OLD', investmentName: 'Sold FD', investmentType: 'Fixed Deposit', currentValue: 1, status: 'Sold', lastUpdated: '01/01/2025' },
  ],
  liabilityList: [{ liabilityId: 'HL', liabilityType: 'Home Loan', lenderName: 'SBI', outstandingBalance: 3150000, emiAmount: 38500, status: 'Active', lastUpdated: '01/05/2026' }],
  insurancePolicies: [{ policyId: 'T', policyName: 'Term plan', company: 'HDFC Life', sumAssured: 20000000, status: 'Active', lastUpdated: 'Mon Nov 30 2026 10:00:00 GMT+0530' }],
  settings: {},
  now,
}

describe('the 3-month check', () => {
  it('lists what was typed in by hand and not updated or confirmed for 3 months', () => {
    const items = checkItems(base)
    expect(items.map((x) => x.key)).toEqual(['oi:FD', 'lent:L', 'loan:HL', 'safety', 'budget'])
    expect(items.find((x) => x.key === 'oi:FD')).toMatchObject({ group: 'Investments', kind: 'other', age: '6 months ago' })
    expect(items.find((x) => x.key === 'lent:L').ask).toBe('Anything paid back since?')
    expect(items.find((x) => x.key === 'safety').age).toBe('not checked yet')
  })
  it('asks a loan from family or friends what was paid since, not whether the amount is still right', () => {
    const fam = { liabilityId: 'FL', liabilityType: 'From family or friend', lenderName: 'Uncle Mohan', outstandingBalance: 309000, status: 'Active', lastUpdated: '01/06/2026',
      dynamicFields: { amount: 300000, givenOn: '2026-06-01', rateKind: 'year', rate: 9, backKind: 'once', dueDate: '2027-06-01', received: [] } }
    const it = checkItems({ ...base, liabilityList: [fam] }).find((x) => x.key === 'loan:FL')
    expect(it).toMatchObject({ group: 'Loans', kind: 'flend', title: 'Borrowed from Uncle Mohan', ask: 'Paid anything since?', ok: 'Nothing new', update: 'Add a payment', to: '/accounts/loans?edit=FL' })
    expect(it.detail).toMatch(/^You owe ₹3\.1\d L$/)
    // a payment made last month: not asked yet
    const paid = { ...fam, dynamicFields: { ...fam.dynamicFields, received: [{ date: '2026-11-20', amount: 20000 }] } }
    expect(checkItems({ ...base, liabilityList: [paid] }).map((x) => x.key)).not.toContain('loan:FL')
  })

  it('not asked: updated lately, gold by weight, sold, a policy saved last month', () => {
    const keys = checkItems(base).map((x) => x.key)
    for (const k of ['oi:PPF', 'oi:G', 'oi:OLD', 'pol:T']) expect(keys).not.toContain(k)
  })
  it('confirmed: not asked again for 3 months; old confirmations are dropped', () => {
    const settings = { [CHECK_KEY]: confirmed({ [CHECK_KEY]: JSON.stringify({ ok: { 'oi:GONE': '2025-01-01' } }) }, ['oi:FD', 'loan:HL'], now) }
    expect(Object.keys(readCheck(settings).ok)).toEqual(['oi:FD', 'loan:HL'])
    expect(checkItems({ ...base, settings }).map((x) => x.key)).toEqual(['lent:L', 'safety', 'budget'])
  })
  it('a new family is not asked on its first day', () => {
    const fresh = { ...base, otherInvList: [{ ...base.otherInvList[1] }], liabilityList: [], insurancePolicies: [] }
    expect(checkItems(fresh)).toEqual([])
  })
  it('the bell asks every 3 months: not again for 3 months after a finished check', () => {
    const items = checkItems(base)
    expect(checkDue(items, {}, now)).toBe(true)
    const done = { [CHECK_KEY]: confirmed({}, [], now, true) }
    expect(readCheck(done).last).toBe('2026-12-18')
    expect(checkDue(items, done, new Date(2027, 1, 1))).toBe(false)
    expect(checkDue(items, done, new Date(2027, 2, 20))).toBe(true)
    expect(checkDue([], {}, now)).toBe(false)
  })
})
