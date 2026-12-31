import { describe, it, expect } from 'vitest'
import sample from '../npsSample.json'
import { npsRows } from '../nps'
import { extrasOf, bondName, goneFrom } from './dematExtras'

const bond = { isin: 'INE148I07QX7', name: 'SAMMAAN CAPITAL LIMITED 10.03% SR-IV 2030', kind: 'bond', qty: 50, price: 571.42, value: 28571, face: 571.42, rate: 10.03, matures: '2030-11-09', pays: 'Yearly' }
const cdsl = { isin: 'INE413U07301', name: 'IIFL SAMASTA FINANCE LIMITED NCD', kind: 'bond', qty: 25, price: 1008, value: 25200, face: 0, rate: 0, matures: '', pays: '' }
const gold = { isin: 'IN0020200104', name: '2.50% SOVEREIGN GOLD BONDS JUN 2028', kind: 'gold', qty: 8, price: 12274.4, value: 98195, face: 4677, rate: 2.5, matures: '2028-06-16', pays: 'Half-yearly' }
const nps = { pran: '', schemes: [{ name: 'NPS TRUST- A/C HDFC PENSION FUND MANAGEMENT LIMITED SCHEME E - TIER I', units: 100, nav: 54, value: 5400 }, { name: 'NPS TRUST- A/C HDFC PENSION FUND MANAGEMENT LIMITED SCHEME C - TIER II', units: 10, nav: 28.8, value: 288 }] }
const ctx = { owner: 'M1', ownerName: 'Ananya Verma', asOf: '2026-11-30', source: 'NSDL statement', npsRows: npsRows(sample) }

describe('from the statement to Other Investments', () => {
  it('a new bond, a gold bond by its grams, and an NPS by its units', () => {
    const [b, g, n] = extrasOf({ bonds: [bond, gold], nps }, ctx)
    expect(b.build()).toEqual({ investmentType: 'Bonds', investmentCategory: 'Debt', investmentName: 'Sammaan Capital 10.03% SR-IV 2030', investedAmount: 0, currentValue: 28571, notes: 'From NSDL statement',
      dynamicFields: { isin: 'INE148I07QX7', units: 50, price: 571.42, priceOn: '2026-11-30', faceValue: 571.42, interestRate: 10.03, payout: 'Yearly', maturityDate: '2030-11-09' } })
    expect(g.build('40000')).toMatchObject({ investmentType: 'Sovereign Gold Bond', investmentCategory: 'Gold', investedAmount: 40000, dynamicFields: { weightGrams: 8, maturityDate: '2028-06-16' } })
    expect(n.build()).toMatchObject({ investmentType: 'NPS', investmentName: 'NPS – Ananya', currentValue: 5688, dynamicFields: { schemes: [{ id: 'SM008001', units: 100 }, { id: 'SM008005', units: 10 }], unitsOn: '2026-11-30' } })
  })
  it('next month’s statement updates the same ones and keeps what was typed', () => {
    const list = [{ investmentId: 'OI-7', investmentType: 'Bonds', investmentName: 'My Sammaan bond', familyMemberId: 'M1', investedAmount: 28000, notes: 'gift', status: 'Active', dynamicFields: JSON.stringify({ isin: 'INE148I07QX7', units: 40, branch: 'x' }) },
      { investmentId: 'OI-8', investmentType: 'NPS', investmentName: 'NPS', familyMemberId: 'M1', investedAmount: 5000, status: 'Active', dynamicFields: { monthlyContribution: 2000 } }]
    const [b, n] = extrasOf({ bonds: [bond], nps }, { ...ctx, list })
    expect(b.had.investmentId).toBe('OI-7'); expect(b.build()).toMatchObject({ investmentId: 'OI-7', investmentName: 'My Sammaan bond', investedAmount: 28000, notes: 'gift', currentValue: 28571, dynamicFields: { units: 50, branch: 'x' } })
    expect(n.build()).toMatchObject({ investmentId: 'OI-8', investedAmount: 5000, dynamicFields: { monthlyContribution: 2000, schemes: [{ id: 'SM008001', units: 100 }, { id: 'SM008005', units: 10 }] } })
  })
  it('the same bond of another member, or one sold, is not touched; one once kept as an unlisted share becomes a bond', () => {
    const list = [{ investmentId: 'A', investmentType: 'Bonds', familyMemberId: 'M2', status: 'Active', dynamicFields: { isin: bond.isin } }, { investmentId: 'B', investmentType: 'Bonds', familyMemberId: 'M1', status: 'Sold', dynamicFields: { isin: bond.isin } }]
    expect(extrasOf({ bonds: [bond] }, { ...ctx, list })[0].had).toBe(null)
    const old = [{ investmentId: 'C', investmentType: 'Unlisted Shares', investmentCategory: 'Equity', investmentName: 'Iifl Samasta', familyMemberId: 'M1', status: 'Active', notes: '25 shares · ISIN INE413U07301 · ALPHA demat' }]
    expect(extrasOf({ bonds: [cdsl] }, { ...ctx, list: old })[0].build()).toMatchObject({ investmentId: 'C', investmentType: 'Bonds', investmentCategory: 'Debt', investmentName: 'IIFL Samasta Finance NCD' })
  })
  it('says what the statement does not have; an unknown NPS scheme saves the value without units', () => {
    const [c] = extrasOf({ bonds: [cdsl] }, ctx); expect(c.missing).toEqual(['rate', 'matures']); expect(c.build('', { rate: '10.03', matures: '2029-06-21' }).dynamicFields).toMatchObject({ interestRate: 10.03, maturityDate: '2029-06-21' })
    const [n] = extrasOf({ nps: { schemes: [...nps.schemes, { name: 'NPS TRUST SOMETHING ELSE', units: 1, nav: 10, value: 10 }] } }, ctx); expect(n.unknown).toBe(1); expect(n.build().dynamicFields.schemes).toBeUndefined(); expect(n.build().currentValue).toBe(5698)
  })
  it('the same statement again changes nothing; an older one is said', () => {
    const [b] = extrasOf({ bonds: [bond] }, ctx), saved = { ...b.build(), investmentId: 'X', familyMemberId: 'M1', status: 'Active' }
    expect(extrasOf({ bonds: [bond] }, { ...ctx, list: [saved] })[0]).toMatchObject({ same: true, older: false }); expect(extrasOf({ bonds: [{ ...bond, value: 29000 }] }, { ...ctx, list: [saved], asOf: '2026-12-31' })[0]).toMatchObject({ same: false, older: false }); expect(extrasOf({ bonds: [{ ...bond, value: 28000 }] }, { ...ctx, list: [saved], asOf: '2026-10-31' })[0].older).toBe(true)
    const [n] = extrasOf({ nps }, ctx), kept = { ...n.build(), investmentId: 'Y', familyMemberId: 'M1', status: 'Active' }; expect(extrasOf({ nps }, { ...ctx, list: [kept] })[0].same).toBe(true)
  })
  it('a bond that is not in the new statement: matured or sold, asked, never by itself', () => {
    const [b] = extrasOf({ bonds: [bond] }, ctx), saved = { ...b.build(), investmentId: 'X', familyMemberId: 'M1', status: 'Active' }, typed = { investmentId: 'T', investmentType: 'Bonds', familyMemberId: 'M1', status: 'Active', dynamicFields: { isin: 'INE000A07011' } }
    const at = (asOf, bonds = [cdsl]) => goneFrom({ bonds }, { list: [saved, typed], owner: 'M1', asOf }).map((g) => [g.i.investmentId, g.build().status])
    expect(at('2026-12-31')).toEqual([['X', 'Sold']]); expect(at('2030-12-31')).toEqual([['X', 'Matured']])
    expect(at('2026-12-31', [bond])).toEqual([]); expect(at('2026-10-31')).toEqual([]); expect(goneFrom({ bonds: [] }, { list: [saved], owner: 'M2', asOf: '2026-12-31' })).toEqual([])
  })
  it('typed by hand before: asked if it is the same one, and joined when it is', () => {
    const list = [{ investmentId: 'H', investmentType: 'Bonds', investmentName: 'My sammaan bond', familyMemberId: 'M1', status: 'Active', investedAmount: 28000, currentValue: 28571, dynamicFields: { interestRate: 10.03 } }, { investmentId: 'Z', investmentType: 'Bonds', investmentName: 'Tata Capital 8% 2027', familyMemberId: 'M1', status: 'Active', currentValue: 5000, dynamicFields: {} }]
    const [b, c] = extrasOf({ bonds: [bond, cdsl] }, { ...ctx, list }); expect([b.had.investmentId, b.ask]).toEqual(['H', { id: 'H', name: 'My sammaan bond' }]); expect(b.build()).toMatchObject({ investmentId: 'H', investedAmount: 28000, investmentName: 'My sammaan bond', dynamicFields: { isin: 'INE148I07QX7' } }); expect([c.had, c.ask]).toEqual([null, null])
    const [no] = extrasOf({ bonds: [bond] }, { ...ctx, list, links: { INE148I07QX7: '' } }); expect([no.had, no.ask.id]).toEqual([null, 'H'])
    const g = { investmentId: 'G', investmentType: 'Sovereign Gold Bond', investmentName: 'SGB', familyMemberId: 'M1', status: 'Active', currentValue: 97000, dynamicFields: { weightGrams: 8 } }; expect(extrasOf({ bonds: [gold] }, { ...ctx, list: [g] })[0].had.investmentId).toBe('G')
  })
  it('NPS kept as two entries becomes one', () => {
    const list = ['Tier 1', 'Tier 2'].map((t, k) => ({ investmentId: `N${k}`, investmentType: 'NPS', investmentName: `NPS ${t}`, familyMemberId: 'M1', status: 'Active', currentValue: 100, dynamicFields: {} })), g = goneFrom({ nps }, { list, owner: 'M1', asOf: '2026-12-31' })
    expect(extrasOf({ nps }, { ...ctx, list })[0].had.investmentId).toBe('N0'); expect(g.map((x) => [x.i.investmentId, x.merged, x.build().status])).toEqual([['N1', true, 'Inactive']]); expect(goneFrom({ nps: null }, { list, owner: 'M1', asOf: '2026-12-31' })).toEqual([])
  })
  it('names read well', () => { expect(bondName('NHAI 7.35% TAX FREE BONDS OF 2031')).toBe('NHAI 7.35% Tax Free Bonds of 2031') })
})
