import { describe, it, expect } from 'vitest'
import { parseDematCas } from './dematParser'
import { readBondCells, bondKind, isoDate, readNps } from './dematBonds'

// made-up statements in the two layouts (no real person's data): the bonds table of NSDL, bonds among the shares in CDSL
const NSDL = [
  'In the Single Name of', 'TEST PERSON [ABXXXXXX1C]', 'NSDL Demat Account   ACCOUNT HOLDER', 'ALPHA BROKING LIMITED   TEST PERSON (PAN: [ABXXXXXX1C])', 'DP ID : IN300000 Client ID: 11112222',
  'Corporate Bonds (C)कॉर्पोरेट बॉन्ड (C)   1   28,571.00',   // the summary page's row, with its total
  'Equities (E)इक्विटी (E)', 'INE040A01034', 'HDFC BANK LIMITED   1.00   10   1,650.00   16,500.00', 'HDFCBANK.NSE', 'Sub Total   16,500.00',
  'Corporate Bonds (C)कॉर्पोरेट बॉन्ड (C)', 'ISIN   Company Name   Coupon Rate / Frequency   Maturity Date   No. of Bonds   Face Value Per Bond   Value',
  'INE148I07QX7   SAMMAAN CAPITAL LIMITED   Twelve times a year   09-Nov-2030   50   571.42   28,571.00', '10.03% SR-IV 2030   10.03',
  'INE423A07591', 'ADANI ENTERPRISES LIMITED 9.25% NCD   Twice a year   15-Dec-2029   20   1,000.00   20,400.00', '9.25',
  'Sub Total   48,971.00',
  'Government Securities (G)', 'IN0020230085   7.18% GOVERNMENT STOCK 2033   Twice a year   7.18   14-Aug-2033   1,000   100.00   1,00,000.00', 'Sub Total   1,00,000.00',
  'Sovereign Gold Bonds (SGB)', 'IN0020200104   2.50% SOVEREIGN GOLD BONDS JUN 2028 SR.III   Twice a year   2.50   16-Jun-2028   8   4,677.00   98,195.00', 'Total   2,63,666.00',
]
const CDSL = [
  'TEST PERSON ( PAN :ABCDE1234F )', 'DP Name :ALPHA BROKING LIMITED   BO ID :1200000011112222', 'HOLDING STATEMENT AS ON 30-11-2026', 'ISIN   Security   Current Bal   Price   Value',
  'INE202H01019   KERNEX MICROSYSTEMS - EQUITY   11.000   --   11.000   1737.6000   19,113.60', 'INE413U07301   IIFL SAMASTA FINANCE LIMITED 10.03% NCD 2029   25.000   --   25.000   1008.0000   25,200.00',
  'Portfolio Value ` 44,313.60 as on 30-11-2026',
]
const NPS = [
  'NPS-SP : PROT   PRAN ID : 11XXXXXX2233', 'STATEMENT OF TRANSACTIONS FOR THE PERIOD FROM 01-11-2026 TO 30-11-2026', 'NPS TRUST- A/C HDFC PENSION FUND SCHEME E - TIER I   10-11-2026   50.0000   54.0000', 'HOLDING STATEMENT AS ON 30-11-2026', 'Scheme Name   Fund Manager   Units   NAV',
  'NPS TRUST- A/C HDFC PENSION FUND MANAGEMENT   HDFC PENSION FUND   1234.5678   54.2100', 'LIMITED SCHEME E - TIER I   MANAGEMENT LIMITED', 'NPS TRUST- A/C HDFC PENSION FUND MANAGEMENT   HDFC PENSION FUND', 'LIMITED SCHEME C - TIER II   MANAGEMENT LIMITED   100.0000   28.8000', 'Portfolio Value ` 69,805.91 as on 30-11-2026',
]

describe('bonds and NPS in the depository statement', () => {
  it('NSDL: how many, face value, rate, how often, maturity, value; the summary row is not a bond', () => {
    const r = parseDematCas(NSDL), s = (b) => [b.isin, b.kind, b.qty, b.face, b.rate, b.pays, b.matures, b.value]
    expect(r.bonds.map(s)).toEqual([
      ['INE148I07QX7', 'bond', 50, 571.42, 10.03, 'Monthly', '2030-11-09', 28571], ['INE423A07591', 'bond', 20, 1000, 9.25, 'Half-yearly', '2029-12-15', 20400],
      ['IN0020230085', 'gov', 1000, 100, 7.18, 'Half-yearly', '2033-08-14', 100000], ['IN0020200104', 'gold', 8, 4677, 2.5, 'Half-yearly', '2028-06-16', 98195]])
    expect(r.bonds[0].name).toBe('SAMMAAN CAPITAL LIMITED 10.03% SR-IV 2030'); expect(r.bonds[1].price).toBe(1020)
  })
  it('the shares are read as before, and a bond is never among them', () => {
    expect(parseDematCas(NSDL).accounts[0].holdings.map((h) => [h.isin, h.qty, h.value])).toEqual([['INE040A01034', 10, 16500]])
    const c = parseDematCas(CDSL); expect(c.accounts[0].holdings.map((h) => h.isin)).toEqual(['INE202H01019'])
    expect(c.bonds).toEqual([{ isin: 'INE413U07301', name: 'IIFL SAMASTA FINANCE LIMITED 10.03% NCD 2029', kind: 'bond', qty: 25, price: 1008, value: 25200, face: 0, rate: 10.03, matures: '', pays: '' }])
  })
  it('NPS: today’s units and price of each scheme, not the month’s transactions', () => {
    const n = readNps(NPS); expect(n.schemes.map((s) => [s.units, s.nav, s.value])).toEqual([[1234.5678, 54.21, 66925.92], [100, 28.8, 2880]])
    expect(n.schemes[0].name).toMatch(/HDFC PENSION FUND MANAGEMENT.*SCHEME E - TIER I/); expect(n.pran).toBe('11XXXXXX2233'); expect(readNps(CDSL)).toBe(null)
  })
  it('what an ISIN is', () => { expect(['INE148I07QX7', 'INE557F08FQ1', 'IN0020230085', 'INE040A01034', 'INF966L01986'].map((x) => bondKind(x))).toEqual(['bond', 'bond', 'gov', '', '']); expect(bondKind('IN0020200104', 'SOVEREIGN GOLD BONDS')).toBe('gold') })
  it('dates and numbers that do not add up', () => {
    expect([isoDate('09-Nov-2030'), isoDate('9/11/2030'), isoDate('SR-IV 2030'), isoDate('45-13-2030')]).toEqual(['2030-11-09', '2030-11-09', '', '']); expect(readBondCells(['SOME BOND', '5'])).toBe(null)
  })
  it('a statement without any of it', () => { const r = parseDematCas(['nothing here']); expect(r.bonds).toEqual([]); expect(r.nps).toBe(null); expect(r.npsSeen).toBe(false) })
  it('NPS on the summary page only: said, not guessed', () => {
    expect(parseDematCas([...NSDL, 'National Pension System (N)   1   1,20,500.00']).npsSeen).toBe(true); expect(parseDematCas([...NSDL, 'National Pension System (N)   0   0.00']).npsSeen).toBe(false); expect(parseDematCas([...CDSL, ...NPS]).npsSeen).toBe(false)
  })
})
