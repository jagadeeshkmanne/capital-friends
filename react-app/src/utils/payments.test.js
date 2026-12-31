import { describe, it, expect } from 'vitest'
import { readPaid, packPaid, paidSum, everyMonth, addPaid, paidReturn } from './payments'

const NOW = new Date(2026, 11, 31)
describe('payments by hand', () => {
  it('every month, both ends in it, never after today', () => {
    const p = everyMonth({ amount: 5000, from: '2026-01', to: '2027-03', tier: 1, now: NOW }); expect(p).toHaveLength(12); expect(p[0]).toEqual({ d: '2026-01-05', a: 5000, t: 1 }); expect(p[11].d).toBe('2026-12-05')
    expect(everyMonth({ amount: 5000, from: '2026-01', to: '2026-02', day: 31, now: NOW }).map((x) => x.d)).toEqual(['2026-01-31', '2026-02-28'])
    expect(everyMonth({ amount: 150000, from: '2020-04', to: '2026-04', every: 12, now: NOW })).toHaveLength(7)
    expect(everyMonth({ amount: 0, from: '2026-01', to: '2026-02' })).toEqual([])
  })
  it('kept short, and read back in order', () => {
    const dyn = { paid: packPaid([{ d: '2026-02-05', a: 5000, t: 2 }, { d: '2026-01-05', a: 5000, t: 0 }, { d: '2026-01-06', a: 0 }]) }; expect(dyn.paid).toEqual([['2026-01-05', 5000], ['2026-02-05', 5000, 2]])
    expect(readPaid(dyn)).toEqual([{ d: '2026-01-05', a: 5000, t: 0 }, { d: '2026-02-05', a: 5000, t: 2 }]); expect(readPaid({ paid: [['bad', 5], null] })).toEqual([]); expect(readPaid({})).toEqual([])
  })
  it('the same months again are not counted twice; money taken out counts against', () => {
    const p = everyMonth({ amount: 5000, from: '2026-01', to: '2026-12', tier: 1, now: NOW }), q = addPaid(p, everyMonth({ amount: 5000, from: '2025-07', to: '2026-12', tier: 1, now: NOW })); expect(q).toHaveLength(18); expect(addPaid(q, everyMonth({ amount: 1000, from: '2026-12', to: '2026-12', tier: 2, now: NOW }))).toHaveLength(19)
    expect(paidSum([...q, { d: '2026-12-20', a: -10000, t: 2 }])).toBe(80000)
  })
  it('the yearly return', () => {
    expect(paidReturn([{ d: '2025-12-31', a: 100000 }], 112000, NOW)).toBeCloseTo(0.12, 3)
    const p = everyMonth({ amount: 5000, from: '2022-01', to: '2026-12', now: NOW }), i = Math.pow(1.1, 1 / 365.25), v = p.reduce((s, x) => s + x.a * Math.pow(i, (NOW - new Date(`${x.d}T00:00:00`)) / 864e5), 0); expect(paidReturn(p, v, NOW)).toBeCloseTo(0.1, 2)
    expect(paidReturn([{ d: '2026-12-01', a: 5000 }], 5100, NOW)).toBe(null); expect(paidReturn([], 5100, NOW)).toBe(null)
  })
})
