import { describe, it, expect } from 'vitest'
import { dayKey, fundNews, pctText, shortFund } from './fundNews'

const H = (code, name, units, nav, day, below = 0) => ({ fundCode: code, fundName: name, units, currentNav: nav, navDate: day, belowATHPct: below, athNav: nav / (1 - below / 100) })
const A = (nav, day, b) => H('1', 'Motilal Oswal Midcap Fund - Direct Plan - Growth', 100, nav, day, b), B = (nav, day, b) => H('2', 'HDFC Short Term Debt Fund - Direct Plan - Growth', 100, nav, day, b), US = (nav, day) => H('3', 'Motilal Oswal Nasdaq 100 Fund of Fund - Direct Plan - Growth', 100, nav, day)
const at = (d, h = 10) => new Date(2027, 0, d, h)   // 1 Jan 2027 is a Friday: 4 Mon, 5 Tue … 9 Sat
const start = (l, day = 4) => fundNews(l, null, { now: at(day + 1) }).seen

describe('the daily news of the funds', () => {
  it('the first time it only remembers', () => { const r = fundNews([A(100, '04/01/2027', 12)], null, { now: at(5) }); expect(r.msg).toBe(null); expect(r.seen).toEqual({ day: '2027-01-04', nav: { 1: ['2027-01-04', 100] }, low: { 1: 10 }, lowAt: '' }) })
  it('up and down, by the money in each fund', () => {
    const s = start([A(100, '04/01/2027'), B(50, '04/01/2027')]), up = fundNews([A(102, '05/01/2027'), B(50.1, '05/01/2027')], s, { now: at(6) }).msg
    expect([up.kind, up.title, up.body, up.bars]).toEqual(['up', 'Your funds are up 1.4%', 'Best: Motilal Midcap +2.0%', [['Motilal Midcap', 2], ['HDFC Short Term Debt', 0.2]]]); expect(up.amount).toBeCloseTo(210); expect(up.pct).toBeCloseTo(1.4)
    const d = fundNews([A(97, '05/01/2027'), B(50.1, '05/01/2027')], s, { now: at(6), rupees: (n) => `₹${Math.round(n)}` }).msg; expect([d.kind, d.title, d.body]).toEqual(['down', 'Your funds are down ₹290 (1.9%)', 'Weakest: Motilal Midcap −3.0%'])
  })
  it('once for a day of NAVs: nothing on Sunday, Monday or a holiday', () => {
    const s = start([A(100, '08/01/2027')], 8), same = [A(100, '08/01/2027')]; for (const d of [10, 11]) expect(fundNews(same, s, { now: at(d) }).why).toBe('no new NAV')
    const r = fundNews([A(101, '11/01/2027')], s, { now: at(12) }); expect(r.msg.title).toBe('Your funds are up 1.0%'); expect(fundNews([A(101, '11/01/2027')], r.seen, { now: at(12, 13) }).msg).toBe(null)
  })
  it('waits for an overseas fund, but not for ever, and counts it the next time', () => {
    const s = start([A(100, '04/01/2027'), US(50, '04/01/2027')]), early = [A(101, '05/01/2027'), US(50, '04/01/2027')]; expect(fundNews(early, s, { now: at(6) }).why).toBe('waiting: 67% is in'); expect(fundNews(early, s, { now: at(6) }).seen).toBe(s)
    const noon = fundNews([A(101, '05/01/2027'), US(51, '05/01/2027')], s, { now: at(6, 13) }).msg; expect(noon.title).toBe('Your funds are up 1.3%')
    const end = fundNews(early, s, { now: at(6, 16), last: true }); expect(end.msg.title).toBe('Your funds are up 1.0%'); expect(end.msg.body).toBe('')
    const next = fundNews([A(101, '06/01/2027'), US(52, '06/01/2027')], end.seen, { now: at(7) }).msg; expect(next.amount).toBeCloseTo(200)   // both days of the overseas fund
  })
  it('a small overseas fund does not hold it up', () => { const big = H('9', 'UTI Nifty 50 Index Fund - Direct Plan - Growth', 1000, 100, '04/01/2027'), s = start([big, US(50, '04/01/2027')]); expect(fundNews([{ ...big, currentNav: 101, navDate: '05/01/2027' }, US(50, '04/01/2027')], s, { now: at(6) }).msg.title).toBe('Your funds are up 1.0%') })
  it('hardly moved: no message, and nothing is lost', () => { const s = start([A(100, '04/01/2027')]), r = fundNews([A(100.01, '05/01/2027')], s, { now: at(6) }); expect([r.msg, r.why, r.seen.day]).toEqual([null, 'hardly moved', '2027-01-05']) })
  it('a fund bought since is not a gain', () => { const s = start([A(100, '04/01/2027')]), r = fundNews([A(101, '05/01/2027'), B(50, '05/01/2027')], s, { now: at(6) }); expect(r.msg.amount).toBeCloseTo(100); expect(r.msg.title).toBe('Your funds are up 1.0%') })
  it('says since when, if the job missed some days', () => { const s = start([A(100, '04/01/2027')]); expect(fundNews([A(103, '08/01/2027')], s, { now: at(9) }).msg.title).toBe('Your funds are up 3.0% since 4 Jan') })
  it('the same fund in two portfolios is one', () => { const s = start([A(100, '04/01/2027'), A(100, '04/01/2027')]); expect(fundNews([A(101, '05/01/2027'), A(101, '05/01/2027')], s, { now: at(6) }).msg.amount).toBeCloseTo(200) })
  it('does not trust a date in the future, or a fund with no NAV', () => { const s = start([A(100, '04/01/2027')]); expect(fundNews([A(101, '30/01/2027')], s, { now: at(6) }).msg).toBe(null); expect(fundNews([A(0, '05/01/2027')], s, { now: at(6) }).why).toBe('no funds') })
})

describe('below its high', () => {
  const run = (days, what) => { let seen = null; const out = []; for (const [d, l] of days) { const r = fundNews(l, seen, { now: at(d), what }); seen = r.seen; if (r.msg) out.push([d, r.msg.title, r.msg.body]) } return out }
  const dd = (d) => `${String(d).padStart(2, '0')}/01/2027`
  it('once at each level, not every day', () => {
    const o = run([[5, [A(100, dd(4), 8), B(50, dd(4))]], [6, [A(97, dd(5), 10.8), B(50, dd(5))]], [7, [A(96, dd(6), 11.7), B(50, dd(6))]], [8, [A(96.5, dd(7), 11.2), B(50, dd(7))]], [13, [A(92, dd(12), 15.4), B(50, dd(12))]], [14, [A(91, dd(13), 16.3), B(50, dd(13))]]])
    expect(o.map((x) => /below/.test(x[2]))).toEqual([true, false, false, true, false]); expect(o[0][2]).toBe('Weakest: Motilal Midcap −3.0%\nMotilal Midcap: 10% below its high'); expect(o[3][2]).toMatch(/15% below its high$/)
  })
  it('a second one within the week waits; then they come together', () => {
    const C = (nav, day, b) => H('5', 'Axis Small Cap Fund - Direct Plan - Growth', 10, nav, day, b), o = run([[5, [A(100, dd(4), 8), C(50, dd(4), 8)]], [6, [A(97, dd(5), 10.8), C(50, dd(5), 8)]], [7, [A(96, dd(6), 11.7), C(48, dd(6), 11)]], [13, [A(95, dd(12), 12), C(47, dd(12), 13)]]]).map((x) => x[2].split('\n')[1] || '')
    expect(o).toEqual(['Motilal Midcap: 10% below its high', '', 'Axis Small Cap: 10% below its high'])
  })
  it('the whole market down: one line for all of them', () => { const s = start([A(100, dd(4), 8), B(50, dd(4), 7)]); expect(fundNews([A(95, dd(5), 12), B(47, dd(5), 12)], s, { now: at(6) }).msg.body).toMatch(/2 funds are now 10% or more below their highs$/) })
  it('Saturday: one line for the week, if nothing new was said', () => { const o = run([[8, [A(100, dd(7), 12), B(50, dd(7))]], [9, [A(101, dd(8), 11.1), B(50, dd(8))]]]); expect(o).toEqual([[9, 'Your funds are up 0.7%', 'Best: Motilal Midcap +1.0%\nMotilal Midcap is 11% below its high']]) })
  it('again only after it has been back near its high', () => { const o = run([[5, [A(100, dd(4), 11), B(50, dd(4))]], [6, [A(110, dd(5), 2), B(50, dd(5))]], [7, [A(99, dd(6), 11.5), B(50, dd(6))]]]); expect(/below/.test(o[0][2])).toBe(false); expect(o[1][2]).toMatch(/Motilal Midcap: 10% below its high$/) })
  it('on its own, when the daily message is switched off', () => { const o = run([[5, [A(100, dd(4), 8), B(50, dd(4))]], [6, [A(97, dd(5), 10.8), B(50, dd(5))]], [7, [A(96, dd(6), 11.7), B(50, dd(6))]]], { day: 0, low: 1 }); expect(o).toEqual([[6, 'Motilal Midcap: 10% below its high', 'Tap to see them in Mutual Funds']]); expect(run([[5, [A(100, dd(4), 8)]], [6, [A(97, dd(5), 10.8)]]], { day: 1, low: 0 })[0][2]).toBe('') })
})

describe('names and dates', () => {
  it('short fund names', () => {
    expect(['Motilal Oswal Midcap Fund - Direct Plan - Growth', 'ICICI Prudential Equity & Debt Fund - Direct Plan - Growth', 'Nippon India Gold Savings Fund - Direct Plan - Growth', 'Axis Small Cap Fund - Direct Plan - Growth', 'Parag Parikh Flexi Cap Fund - Direct Plan - Growth', 'HDFC Flexi Cap Fund Direct Growth', 'Motilal Oswal Nasdaq 100 Fund of Fund - Direct Plan - Growth', 'SBI Gold Fund', ''].map(shortFund))
      .toEqual(['Motilal Midcap', 'ICICI Pru Equity & Debt', 'Nippon Gold Savings', 'Axis Small Cap', 'Parag Parikh Flexi Cap', 'HDFC Flexi Cap', 'Motilal Nasdaq 100 FoF', 'SBI Gold', 'A fund'])
    expect(shortFund('Aditya Birla Sun Life Low Duration Savings and Something Long Fund - Direct').length).toBeLessThan(28)
  })
  it('days and percentages', () => { expect([dayKey('08/01/2027'), dayKey('2027-01-08T10:00:00'), dayKey(new Date(2027, 0, 8)), dayKey(''), dayKey('soon')]).toEqual(['2027-01-08', '2027-01-08', '2027-01-08', '', '']); expect([pctText(1.84), pctText(-0.6), pctText(12.4)]).toEqual(['+1.8%', '−0.6%', '+12%']) })
})
