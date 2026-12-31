import { describe, it, expect } from 'vitest'
import { GOLD_BONDS, goldBondOf, findGoldBonds } from './goldBonds'

describe('government gold bonds', () => {
  it('all 67, each once, eight years long', () => {
    expect(GOLD_BONDS).toHaveLength(67); expect(new Set(GOLD_BONDS.map((b) => b.isin)).size).toBe(67); expect(new Set(GOLD_BONDS.map((b) => b.series)).size).toBe(67)
    expect(GOLD_BONDS.every((b) => /^IN00\d{8}$/.test(b.isin) && b.price > 2500 && b.price < 6500)).toBe(true)
    const D = GOLD_BONDS.map((b) => b.issued); expect([...D].sort()).toEqual(D)
    expect(goldBondOf('in0020230184')).toMatchObject({ name: 'Gold bond 2023-24 Series IV', matures: '2032-02-21', price: 6263, rate: 2.5 }); expect(goldBondOf('INE001A01036')).toBe(null)
  })
  it('found by series, year, month or ISIN; matured ones are left out', () => {
    const T = '2026-12-31'; expect(findGoldBonds('', T)).toHaveLength(43); expect(findGoldBonds('', T)[0].series).toBe('2023-24 IV')
    expect(findGoldBonds('2023-24 iv', T).map((b) => b.series)).toEqual(['2023-24 IV']); expect(findGoldBonds('sgb series IV 2021-22', T).map((b) => b.series)).toEqual(['2021-22 IV']); expect(findGoldBonds('21-22', T)).toHaveLength(10)
    expect(findGoldBonds('aug 2028', T).map((b) => b.series)).toEqual(['2020-21 V']); expect(findGoldBonds('IN0020200161', T)).toHaveLength(1); expect(findGoldBonds('2017-18', T)).toEqual([])
  })
})
