import { describe, it, expect, vi, beforeEach } from 'vitest'
import { lookupBond, fillBonds, isBondIsin, bondCompanies, searchCompanies, bondsOf, searchBonds } from './bondList'

const FILE = { bonds: { INE413U07301: { name: 'IIFL SAMASTA FINANCE LIMITED', rate: 10.03, pays: 'Monthly', matures: '2029-06-21', face: 1000 }, INE413U08077: { name: 'IIFL SAMASTA FINANCE LIMITED', perpetual: true, face: 1000 } } }
let asked
beforeEach(() => { asked = []; vi.stubGlobal('fetch', async (u) => { asked.push(u); return u.endsWith('/companies.json') ? { ok: true, status: 200, json: async () => ({ companies: [['IIFL SAMASTA FINANCE LIMITED', 'INE413U', 20], ['IIFL SAMASTA FINANCE LIMITED', 'IN8413U', 2], ['IIFL FINANCE LIMITED', 'INE530B', 60], ['MUTHOOT FINANCE LIMITED', 'INE414G', 109], ['SAMASTA HOLDINGS PRIVATE LIMITED', 'INE999Z', 500]] }) } : u.endsWith('/41.json') ? { ok: true, status: 200, json: async () => FILE } : u.endsWith('/99.json') ? Promise.reject(new Error('offline')) : { ok: false, status: 404 } }) })

describe('bond facts by ISIN', () => {
  it('reads one small file, once', async () => {
    expect(await lookupBond(' ine413u07301 ')).toEqual({ isin: 'INE413U07301', name: 'IIFL SAMASTA FINANCE LIMITED', rate: 10.03, payout: 'Monthly', faceValue: 1000, maturityDate: '2029-06-21', perpetual: false })
    expect((await lookupBond('INE413U08077'))).toMatchObject({ rate: null, perpetual: true, maturityDate: '' }); expect(await lookupBond('INE413U09999')).toBe(null)
    expect(asked).toHaveLength(1)
  })
  it('not an ISIN, a file that is not there, no network', async () => {
    expect(isBondIsin('INE413U0730')).toBe(false); expect(await lookupBond('INE413')).toBe(null); expect(await lookupBond('INE000A07011')).toBe(null); await expect(lookupBond('INE994A07011')).rejects.toThrow()
  })
  it('fills only what the statement does not say', async () => {
    const [a, b, c] = await fillBonds([{ isin: 'INE413U07301', kind: 'bond', name: 'IIFL NCD', rate: 0, matures: '', pays: '', face: 0, qty: 25 }, { isin: 'INE413U07301', kind: 'bond', name: 'X', rate: 10, matures: '2029-01-01', pays: '', face: 571.42 }, { isin: 'IN0020200104', kind: 'gold', rate: 0 }])
    expect(a).toMatchObject({ name: 'IIFL NCD', rate: 10.03, matures: '2029-06-21', pays: 'Monthly', face: 1000, qty: 25, filled: true }); expect(b).toMatchObject({ rate: 10, matures: '2029-01-01', pays: 'Monthly', face: 571.42, filled: false }); expect(c).toEqual({ isin: 'IN0020200104', kind: 'gold', rate: 0 })
  })
  it('by the company’s name, then its bonds by rate or year', async () => {
    const list = await bondCompanies(); expect(list).toHaveLength(4); expect(searchCompanies(list, 'samasta').map((c) => [c.name, c.n])).toEqual([['SAMASTA HOLDINGS PRIVATE LIMITED', 500], ['IIFL SAMASTA FINANCE LIMITED', 22]])
    expect(searchCompanies(list, 'iifl fin').map((c) => c.name)).toEqual(['IIFL FINANCE LIMITED', 'IIFL SAMASTA FINANCE LIMITED']); expect(searchCompanies(list, 'x')).toEqual([]); expect(searchCompanies(list, 'hdfc')).toEqual([]); expect(searchCompanies(list, 'muthut fin').map((c) => c.name)[0]).toBe('MUTHOOT FINANCE LIMITED')
    const c = searchCompanies(list, 'iifl samasta')[0]; expect((await bondsOf(c, '2027-01-01')).map((b) => b.isin)).toEqual(['INE413U07301', 'INE413U08077']); expect((await bondsOf(c, '2027-01-01', '2029')).map((b) => b.isin)).toEqual(['INE413U07301']); expect((await bondsOf(c, '2027-01-01', '10.0')).map((b) => b.isin)).toEqual(['INE413U07301'])
    expect((await bondsOf(c, '2030-01-01')).map((b) => b.isin)).toEqual(['INE413U08077'])   // matured ones are left out
    // the bond's own name: company, rate and year together
    const r = await searchBonds('IIFL Samasta 10.03% 2029', '2027-01-01'); expect([r.companies, r.bonds.map((b) => b.isin)]).toEqual([[], ['INE413U07301']])
    expect((await searchBonds('iifl samasta', '2027-01-01')).companies.map((x) => x.name)).toEqual(['IIFL SAMASTA FINANCE LIMITED']); expect((await searchBonds('iifl samasta 2055', '2027-01-01')).companies).toHaveLength(1)
  })
})
