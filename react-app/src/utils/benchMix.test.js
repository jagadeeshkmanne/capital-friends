import { describe, it, expect } from 'vitest'
import { mixOf, MIXES, MORE, BENCH, benchName, benchWhat } from './benchmarks'

const DAY = 86400, sec = (iso) => Date.parse(iso + 'T00:00:00Z') / 1000
const line = (a, b, f, skip = () => false) => { const times = [], navs = []; for (let t = sec(a), i = 0; t <= sec(b); t += DAY, i++) if (!skip(t)) { times.push(t); navs.push(f(i)) } return { times, navs } }
const grow = (y, from = 10) => (i) => from * Math.pow(1 + y, i / 365.25)

describe('mixOf', () => {
  it('one part alone is that part; equal parts of the same fund are that fund', () => {
    const a = line('2020-01-01', '2022-12-31', grow(0.1)), m = mixOf([[a, 100]]), m2 = mixOf([[a, 65], [a, 35]])
    for (const x of [m, m2]) expect(x.navs[x.navs.length - 1] / x.navs[0]).toBeCloseTo(a.navs[a.navs.length - 1] / a.navs[0], 9)
  })
  it('a 65:35 mix earns close to the weighted return, set back each month', () => {
    const e = line('2020-01-01', '2024-12-31', grow(0.12)), d = line('2020-01-01', '2024-12-31', grow(0.07)), m = mixOf([[e, 65], [d, 35]])
    const y = Math.pow(m.navs[m.navs.length - 1] / m.navs[0], 365.25 / (m.times.length - 1)) - 1
    expect(y * 100).toBeCloseTo(0.65 * 12 + 0.35 * 7, 0); expect(y).toBeGreaterThan(0.1015); expect(y).toBeLessThan(0.1035)
  })
  it('by hand: up 10% in January, set back to 50:50 on 1 February, up 10% again', () => {
    const t = ['2024-01-02', '2024-01-31', '2024-02-01', '2024-02-29'].map(sec)
    const m = mixOf([[{ times: t, navs: [10, 11, 11, 12.1] }, 50], [{ times: t, navs: [10, 10, 10, 10] }, 50]])
    expect(m.navs[0]).toBe(100); expect(m.navs[1]).toBeCloseTo(105, 9); expect(m.navs[2]).toBeCloseTo(105, 9); expect(m.navs[3]).toBeCloseTo(110.25, 9)
  })
  it('starts when every part has prices, ends when one stops, and carries a price over a holiday', () => {
    const wk = (t) => [0, 6].includes(new Date(t * 1000).getUTCDay())
    const e = line('2020-01-01', '2024-12-31', grow(0.12), wk), d = line('2021-06-01', '2024-11-30', grow(0.07)), m = mixOf([[e, 50], [d, 50]])
    expect(m.times[0]).toBe(sec('2021-06-01')); expect(m.times[m.times.length - 1]).toBe(sec('2024-11-29') + DAY > sec('2024-11-30') ? sec('2024-11-29') : sec('2024-11-30'))
    expect(m.navs.every((v) => Number.isFinite(v) && v > 0)).toBe(true)
  })
  it('a part missing: no mix', () => { const a = line('2020-01-01', '2020-02-01', grow(0.1)); expect(mixOf([[a, 50], [null, 50]])).toBe(null); expect(mixOf([])).toBe(null) })
  it('every mix is made of funds the app loads, and its shares add up to 100', () => {
    const known = new Set([...BENCH, ...MORE].map((b) => b.code))
    for (const [id, m] of Object.entries(MIXES)) { expect(m.parts.reduce((s, [, w]) => s + w, 0), id).toBe(100); for (const [c] of m.parts) expect(known.has(c), id + ' ' + c).toBe(true) }
    expect(benchName('147666')).toBe('Nifty 100'); expect(benchName('mix:65')).toBe('Nifty 50 + bonds 65:35'); expect(benchWhat('120716')).toBe('in a Nifty 50 index fund'); expect(benchWhat('mix:ma')).toMatch(/AMFI sets none/)
  })
})
