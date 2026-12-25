import { describe, it, expect, afterEach, vi } from 'vitest'
import { targets, replay, nextDue, checks, limitsAt, WORDS_STOCKS } from './fundRule'

// weekday NAVs from 2 Jan 2025 to Fri 23 Oct 2026: a slow rise, then a sharp fall in the last week (Mon 19 – Fri 23 Oct)
function history() {
  const times = [], navs = []; let v = 100
  for (let t = Date.parse('2025-01-02T00:00:00Z'); t <= Date.parse('2026-10-23T00:00:00Z'); t += 864e5) {
    const d = new Date(t); if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue
    v *= d.toISOString().slice(0, 10) >= '2026-10-19' ? 0.98 : 1.0005
    times.push(t / 1000); navs.push(v)
  }
  return { times, navs }
}

// the same fall, then a steady recovery (+1% a day) from Mon 26 Oct to `end`
function recovery(end) {
  const times = [], navs = []; let v = 100
  for (let t = Date.parse('2025-01-02T00:00:00Z'); t <= Date.parse(end + 'T00:00:00Z'); t += 864e5) {
    const d = new Date(t), s = d.toISOString().slice(0, 10); if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue
    v *= s >= '2026-10-26' ? 1.01 : s >= '2026-10-19' ? 0.98 : 1.0005
    times.push(t / 1000); navs.push(v)
  }
  return { times, navs }
}
const H_OPT = { floor: 0.2, floorFrom: '2026-10-28', lifts: [['2026-11-03', '2026-11-04', 0.013]] }

describe('fund rule (G and H)', () => {
  afterEach(() => vi.useRealTimers())

  it('targets: the 60% gold limit and the sharp fall both send money to the liquid fund', () => {
    const near = (w, f, g, l) => { expect(w.fund).toBeCloseTo(f); expect(w.gold).toBeCloseTo(g); expect(w.liq).toBeCloseTo(l) }
    near(targets(0.5, 0.5, false, false), 0.25, 0.6, 0.15)
    near(targets(0.5, 0.5, false, true), 0, 0.6, 0.4)
    expect(targets(0.8, 1, false, false, 0.7).fund).toBe(0.7)   // H: stocks never above 70%
  })

  it('checks: gold-limit overflow excludes the sharp-fall share', () => {
    expect(checks({ e: 0.5, x: 0.5, up: false, fast: false }, null).goldOver).toBeCloseTo(0.15)
    expect(checks({ e: 0.5, x: 0.5, up: false, fast: true }, null).goldOver).toBeCloseTo(0.15)
    expect(checks({ e: 0.5, x: 1, up: false, fast: true }, null).goldOver).toBe(0)
  })

  it('on the weekend after a sharp fall: the switch is due Monday and the checks shown are the new ones', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-24T04:30:00Z'))   // Sat 24 Oct, 10 am in India
    const h = history(), R = replay(h, 0.7, WORDS_STOCKS)
    expect(R.asOf).toBe('2026-10-23')
    expect(R.fast).toBe(false)                         // this week's checks came from the 16 Oct close
    const N = nextDue(h, R, 0.7, WORDS_STOCKS)
    expect(N.date).toBe('2026-10-26')
    expect(N.target.fund).toBe(0)
    const C = checks(R, N, 0.7)
    expect(C.fast).toBe(true)                          // from the 23 Oct close, same as the badge
    expect(C.fgap).toBeLessThan(-0.04)
  })

  it('Tuesday early morning, Monday\'s NAV not in yet: the Monday switch still shows, marked past', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-26T22:46:00Z'))   // Tue 27 Oct, 4:16 am in India
    const h = history(), R = replay(h, 0.7, WORDS_STOCKS)                      // NAVs to Fri 23 Oct only
    const N = nextDue(h, R, 0.7, WORDS_STOCKS)
    expect(N.date).toBe('2026-10-26')
    expect(N.past).toBe(true)
    expect(N.target.fund).toBe(0)
    vi.setSystemTime(new Date('2026-10-24T04:30:00Z'))                         // the same on Saturday: not past
    expect(nextDue(h, R, 0.7, WORDS_STOCKS).past).toBe(false)
  })

  it('mid-week with nothing due: the checks are the replay\'s own', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-22T04:30:00Z'))   // Thu 22 Oct
    const h = history(), n = h.times.findIndex((t) => t >= Date.parse('2026-10-22T00:00:00Z') / 1000)
    const hh = { times: h.times.slice(0, n), navs: h.navs.slice(0, n) }   // NAVs to Wed 21 Oct
    const R = replay(hh, 0.7, WORDS_STOCKS)
    expect(nextDue(hh, R, 0.7, WORDS_STOCKS)).toBe(null)
    expect(checks(R, null, 0.7).fgap).toBe(R.fgap)
  })

  it('H: never below 20% in stocks, taken from the liquid fund first, then gold', () => {
    const near = (w, f, g, l) => { expect(w.fund).toBeCloseTo(f); expect(w.gold).toBeCloseTo(g); expect(w.liq).toBeCloseTo(l) }
    near(targets(0.2, 0.5, false, false, 0.7, 0.2), 0.2, 0.6, 0.2)     // guard on at the low base share: 10% would be in stocks
    near(targets(0.5, 1, false, true, 0.7, 0.2), 0.2, 0.5, 0.3)        // sharp fall: 20% stays in stocks
    near(targets(0.2, 0.5, false, false, 0.7, 0.5), 0.5, 0.5, 0)       // a higher floor takes the liquid first, then gold
    near(targets(0.5, 0.5, false, false, 0.7, 0.2), 0.25, 0.6, 0.15)   // above the floor: unchanged
    expect(checks({ e: 0.2, x: 0.5, up: false, fast: false }, null, 0.7, 0.2).goldOver).toBeCloseTo(0.2)
  })

  it('H: the 20% minimum from its start, and a follow-through day from the paper book lifts the guards', () => {
    const h = recovery('2026-11-06'), plain = replay(h, 0.7, WORDS_STOCKS), R = replay(h, 0.7, WORDS_STOCKS, H_OPT)
    expect(plain.x).toBe(0.5)                                    // without it the guard is still on
    expect(R.x).toBe(1)
    expect(R.lift[0]).toBe('2026-11-03')
    const at = (d) => R.log.find((l) => l.date === d)
    expect(at('2026-10-26').target.fund).toBe(0)                 // before the rule start: all stock money in liquid
    expect(at('2026-10-28').target.fund).toBeCloseTo(0.2)        // from it: 20% stays in stocks
    expect(at('2026-11-04').target.fund).toBeCloseTo(0.5)
    expect(at('2026-11-04').why).toMatch(/Follow-through day on 3 Nov 2026/)
  })

  it('H: a follow-through day at the next NAV shows as the switch due', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-04T04:30:00Z'))   // Wed 4 Nov, NAVs to Tue 3 Nov
    const h = recovery('2026-11-03'), R = replay(h, 0.7, WORDS_STOCKS, H_OPT), N = nextDue(h, R, 0.7, WORDS_STOCKS, H_OPT)
    expect(R.target.fund).toBeCloseTo(0.2)
    expect(N.date).toBe('2026-11-04')
    expect(N.target.fund).toBeCloseTo(0.5)
    expect(nextDue(h, R, 0.7, WORDS_STOCKS, { ...H_OPT, lifts: [] })).toBe(null)   // mid-week: nothing else due
  })

  it('H: its own limits from the day the paper book names, and only from that day', () => {
    const near = (w, f, g, l) => { expect(w.fund).toBeCloseTo(f); expect(w.gold).toBeCloseTo(g); expect(w.liq).toBeCloseTo(l) }
    near(targets(0.8, 1, false, false, 0.65, 0.2, 0.5), 0.65, 0.35, 0)     // good times: 65% in stocks, the rest gold
    near(targets(0.5, 0.5, false, false, 0.65, 0.2, 0.5), 0.25, 0.5, 0.25) // guard on: at most half in gold, the rest waits in liquid
    near(targets(0.8, 1, false, true, 0.65, 0.2, 0.5), 0.2, 0.35, 0.45)    // sharp fall: 20% stays in stocks, the rest of the stock money in liquid
    const lim = { day: '2026-10-28', smax: 0.65, gmax: 0.5, split: 0.1 }
    expect(limitsAt('2026-10-27', 0.7, lim)).toEqual({ cap: 0.7, gold: 0.6, band: 0.05 })
    expect(limitsAt('2026-10-28', 0.7, lim)).toEqual({ cap: 0.65, gold: 0.5, band: 0.1 })
    expect(limitsAt('2026-10-28', 0.7, null)).toEqual({ cap: 0.7, gold: 0.6, band: 0.05 })
    const h = history(), up = replay(h, 0.7, WORDS_STOCKS)                  // the same NAVs without and with the new limits
    const early = { ...lim, day: '2026-10-07' }, R = replay(h, 0.7, WORDS_STOCKS, { limits: early })
    const at = (r, d) => r.full.find((x) => x[0] === d)
    expect(at(R, '2026-10-06').slice(2)).toEqual(at(up, '2026-10-06').slice(2))
    R.full.filter((x) => x[0] >= early.day).forEach((x) => { expect(x[2]).toBeLessThanOrEqual(0.65); expect(x[3]).toBeLessThanOrEqual(0.5); expect(x[2] + x[3] + x[4]).toBeCloseTo(1) })
  })

  it('H: the first day of its new limits shows as the switch due, a day early', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-14T04:30:00Z'))   // Wed 14 Oct, NAVs to Tue 13 Oct: no week or month check is due
    const all = history(), n = all.times.findIndex((t) => t >= Date.parse('2026-10-14T00:00:00Z') / 1000)
    // a strong rise, so the rule holds the most it may
    const h = { times: all.times.slice(0, n), navs: all.times.slice(0, n).map((_, i) => 100 * 1.0015 ** i) }
    const opt = { limits: { day: '2026-10-14', smax: 0.65, gmax: 0.5, split: 0.1 } }
    const R = replay(h, 0.7, WORDS_STOCKS, opt), N = nextDue(h, R, 0.7, WORDS_STOCKS, opt)
    expect(R.target.fund).toBeCloseTo(0.7)
    expect(N.date).toBe('2026-10-14')
    expect(N.target.fund).toBeCloseTo(0.65)
    expect(N.why).toMatch(/New limits: at most 65% in stocks and 50% in gold/)
    expect(nextDue(h, replay(h, 0.7, WORDS_STOCKS), 0.7, WORDS_STOCKS)).toBe(null)
  })
})
