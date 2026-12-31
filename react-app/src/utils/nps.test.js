import { describe, it, expect } from 'vitest'
import sample from './npsSample.json'
import { npsRows, readScheme, matchScheme, npsHolding, npsHouses } from './nps'
const rows = npsRows(sample), by = (id) => rows.find((r) => r.id === id), short = (r) => [r.house, r.name, r.tier, r.plan].join(' · ')

describe('NPS schemes, from NPS Trust’s own list', () => {
  it('says what each one is in plain words', () => {
    expect(['SM008001', 'SM008004', 'SM008018', 'SM008016', 'SM001007'].map((id) => short(by(id)))).toEqual(['HDFC · Equity (E) · 1 · regular', 'HDFC · Equity (E) · 2 · regular', 'HDFC · Equity (E) · 1 · direct', 'HDFC · Company bonds (C) · 1 · gs', 'SBI · Company bonds (C) · 2 · regular'])
    expect(['SM008010', 'SM008014', 'SM008025', 'SM001001', 'SM001011', 'SM008030'].map((id) => short(by(id)))).toEqual(['HDFC · Tax Saver · 2 · regular', 'HDFC · Vatsalya · 1 · direct', 'HDFC · Sanchay · 1 · regular', 'SBI · Central Govt · 1 · regular', 'SBI · Atal Pension (APY) · 1 · regular', 'HDFC · Swasthya · 1 · regular'])
    expect(['SM008013', 'SM008012', 'SM007012', 'SM010010', 'SM002021'].map((id) => short(by(id)))).toEqual(['HDFC · Equity Advantage Fund · 1 · regular', 'HDFC · Surakshit Income Fund · 2 · regular', 'ICICI Prudential · Dream Equity Maximiser Fund · 1 · regular', 'Aditya Birla · Secure Retirement Equity Fund · 1 · regular', 'UTI · Dynamic Asset Allocator Scheme · 1 · regular'])
  })
  it('every row has a fund house, a price and a name', () => { expect(rows.filter((r) => !r.house || !(r.nav > 0) || !r.name).map((r) => r.full)).toEqual([]); expect(npsHouses(rows)).toContain('HDFC') })
  it('finds the scheme a statement names: the tier, the class and the plan each count', () => {
    expect(matchScheme(rows, 'NPS TRUST- A/C HDFC PENSION FUND MANAGEMENT LIMITED SCHEME E - TIER I', '', 54.2)?.id).toBe('SM008001')
    expect(matchScheme(rows, 'NPS TRUST- A/C HDFC PENSION FUND MANAGEMENT LIMITED SCHEME E - TIER II', '', 47.9)?.id).toBe('SM008004')
    expect(matchScheme(rows, 'NPS TRUST A/C SBI PENSION FUND SCHEME G - TIER I DIRECT', '', 42)?.id).toBe('SM001027')
    expect(matchScheme(rows, 'HDFC NPS EQUITY ADVANTAGE FUND - DIRECT')?.id).toBe('SM008028')
  })
  it('not certain: nothing is picked', () => {
    expect(matchScheme(rows, 'SOME OTHER PENSION FUND SCHEME E - TIER I')).toBe(null); expect(matchScheme(rows, 'HDFC PENSION SCHEME E - TIER I', '', 12)).toBe(null); expect(matchScheme(rows, '')).toBe(null)
  })
  it('the value today: units times the price of that very code', () => {
    const h = npsHolding([{ id: 'SM008001', units: 1000 }, { id: 'SM008004', units: '10.5' }], rows)
    expect(Math.round(h.total * 100) / 100).toBe(55587.81); expect(h.on).toBe('2026-12-30')
    expect(npsHolding([{ id: 'SM008001', units: 10 }, { id: 'SM999999', units: 5 }], rows).total).toBe(0); expect(npsHolding(undefined, rows)).toMatchObject({ list: [], total: 0 })
  })
  it('a name in lower case, with odd spaces', () => { expect(readScheme('  hdfc  pension fund scheme  c -  tier  ii ')).toMatchObject({ house: 'HDFC', cls: 'C', tier: 2 }) })
})
