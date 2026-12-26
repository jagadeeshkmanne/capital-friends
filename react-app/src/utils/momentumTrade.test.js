import { describe, it, expect } from 'vitest'
import { grid, kiteName, idleSales, limitPrice, istNow, marketWindow, defaultVariety, isoDay, normSym, renamer, parseRupees, ruleBook, accountFrom, cashState,
  effectiveAccount, planOrders, baskets, kiteOrders, nextWeekday, MIN_TOPUP, MIN_ORDER, BASKET_MAX, netSale, grossBuy, BUY_COST, addCash, parseSignedRupees, holdingsView, xirr, whyText, ruleNav } from './momentumTrade'

// A small made-up book: four stocks at 17.5% each and gold at 30% (the rule's 70 / 30), ₹10 lakh on paper.
const HOLD = [['GOLDX', 3000, 100, 300000, null], ['AAA', 1750, 100, 175000, 1], ['BBB', 350, 500, 175000, 4], ['CCC', 87.5, 2000, 175000, 9], ['DDD', 14.5833, 12000, 175000, 30]]
const snapOf = (ahead, over = {}) => ({
  updated: '2026-12-31', next_rebalance: '2027-01-01',
  books: { H: { nav: 1000000, split: { FUND: 0.7, GOLD: 0.3, LIQ: 0 }, holdings: HOLD.map((h) => [h[0], h[1], h[2], h[2], h[3], 0, h[3] / 10000, h[4], '2026-12-01']),
    trades: [['2026-10-02', 'BUY', 'OLD', 10, 30, 300, 'monthly rebalance'], ['2026-12-01', 'BUY', 'AAA', 1750, 100, 175000, 'monthly rebalance'], ['2026-12-01', 'SELL', 'OLD', 10, 50, 500, 'rank 60 > 45']], ...over } },
  charts: { ZZZ: [null, 40, 41] }, ahead })
const AHEAD = (x = {}) => ({ asof: '2026-12-31', for: '2027-01-01', kind: 'none', nav: 1000000, cash: 0, split: { FUND: 0.7, GOLD: 0.3, LIQ: 0 }, split_before: { FUND: 0.7, GOLD: 0.3, LIQ: 0 },
  gold: 'GOLDX', liq: ['LIQX', 1000], hold: HOLD, trades: [], ca: {}, px: { OLD: 55 }, units: [], renames: [], ...x })
const sumAmt = (a) => a.reduce((x, o) => x + o.qty * o.limit, 0)
const HELD = { GOLDX: 3000, AAA: 1750, BBB: 350, CCC: 88, DDD: 15 }   // the account as a whole-share copy of the book
const rule = (x) => ruleBook(snapOf(AHEAD(x)))
const tx = (date, type, symbol, quantity, pricePerShare, portfolioId = 'P1') => ({ portfolioId, date, type, symbol, quantity, pricePerShare, totalAmount: quantity * pricePerShare })
const hold = (symbol, quantity, portfolioId = 'P1') => ({ portfolioId, symbol, quantity, currentPrice: 0 })

describe('limit prices', () => {
  it('uses a step that every NSE tick divides', () => {
    expect([grid(84), grid(249.99), grid(250), grid(999), grid(1000), grid(4999), grid(5000), grid(12655), grid(25000)]).toEqual([0.05, 0.05, 0.1, 0.1, 0.5, 0.5, 1, 5, 10])
  })
  it('a buy is at most pct above the close, a sell at most pct below', () => {
    expect(limitPrice(82.94, 'BUY', 2)).toBe(84.55)
    expect(limitPrice(82.94, 'SELL', 2)).toBe(81.3)
    expect(limitPrice(12655, 'BUY', 2)).toBe(12905)
    expect(limitPrice(12655, 'SELL', 2)).toBe(12405)
    for (const p of [21.3, 99.99, 250, 777.7, 1234.5, 7654.3, 15001, 43210, 99999]) for (const pc of [1, 2, 3, 5]) {
      const b = limitPrice(p, 'BUY', pc), s = limitPrice(p, 'SELL', pc)
      expect(b).toBeLessThanOrEqual(p * (1 + pc / 100) + 1e-6); expect(b).toBeGreaterThan(0)
      expect(s).toBeGreaterThanOrEqual(p * (1 - pc / 100) - 1e-6); expect(s).toBeLessThan(p)
      expect(Math.abs(b / grid(p) - Math.round(b / grid(p)))).toBeLessThan(1e-6)
    }
    expect(limitPrice(0, 'BUY', 2)).toBe(0)
  })
})

describe('India time, the kind of order, dates and names', () => {
  it('reads the day and the minutes in India', () => {
    expect(istNow(new Date('2027-01-01T02:05:00Z'))).toEqual({ day: '2027-01-01', mins: 455, dow: 5 })
    expect(istNow(new Date('2026-12-31T19:00:00Z')).day).toBe('2027-01-01')
  })
  it('after-market until 8:58 and from 4 pm, normal 9:00 to 3:30, none in between, after-market on a holiday', () => {
    const w = (iso, trading) => marketWindow(istNow(new Date(iso)), trading).variety
    expect(w('2027-01-01T03:27:00Z')).toBe('amo')        // 8:57
    expect(w('2027-01-01T03:28:00Z')).toBe(null)         // 8:58
    expect(w('2027-01-01T03:30:00Z')).toBe('regular')    // 9:00
    expect(w('2027-01-01T09:59:00Z')).toBe('regular')    // 3:29 pm
    expect(w('2027-01-01T10:00:00Z')).toBe(null)         // 3:30 pm
    expect(w('2027-01-01T10:30:00Z')).toBe('amo')        // 4:00 pm
    expect(w('2027-01-02T05:00:00Z')).toBe('amo')        // Saturday
    expect(w('2027-01-26T05:00:00Z', false)).toBe('amo') // a weekday holiday
    expect(defaultVariety(istNow(new Date('2027-01-01T03:28:00Z')))).toBe('amo')
  })
  it('reads the app’s dates in India', () => {
    expect([isoDay('01/01/2027'), isoDay('2027-01-01T00:00:00.000Z'), isoDay('5/1/2027'), isoDay(''), isoDay('12/31/2026'), isoDay('2026-12-31T19:00:00.000Z'), isoDay('31.12.2026')])
      .toEqual(['2027-01-01', '2027-01-01', '2027-01-05', '', '2026-12-31', '2027-01-01', '2026-12-31'])
    expect(nextWeekday('2026-12-19')).toBe('2026-12-21'); expect(nextWeekday('2026-12-21')).toBe('2026-12-21')
  })
  it('names: exchange and series dropped, renames followed', () => {
    expect([normSym('NSE:SBC'), normSym('raymond-be'), normSym('BSE:TFCILTD'), normSym('BAJAJ-AUTO'), normSym('M&M')]).toEqual(['SBC', 'RAYMOND', 'TFCILTD', 'BAJAJ-AUTO', 'M&M'])
    const r = renamer([['2026-11-01', 'OLDCO', 'MIDCO'], ['2026-12-01', 'MIDCO', 'NEWCO']])
    expect([r('OLDCO'), r('NSE:MIDCO'), r('AAA')]).toEqual(['NEWCO', 'NEWCO', 'AAA'])
  })
  it('cash as typed: commas, ₹, decimals', () => {
    expect([parseRupees('1,00,000.50'), parseRupees('₹ 2,150.75'), parseRupees('100000'), parseRupees('Rs. 500'), parseRupees(''), parseRupees('abc'), parseRupees('1.2.3')]).toEqual([100000, 2150, 100000, 500, NaN, NaN, NaN])
  })
})

describe('the rule’s book for today', () => {
  it('takes the look-ahead when it is made from the same close, with every price it gives', () => {
    const r = rule()
    expect(r.source).toBe('ahead'); expect(r.forDay).toBe('2027-01-01')
    expect(r.targets.map((t) => [t.sym, Math.round(t.w * 1000) / 1000, t.kind])).toEqual([['GOLDX', 0.3, 'gold'], ['AAA', 0.175, 'stock'], ['BBB', 0.175, 'stock'], ['CCC', 0.175, 'stock'], ['DDD', 0.175, 'stock']])
    expect(r.everHeld.has('OLD')).toBe(true)
    expect(r.px.OLD).toBe(55)               // the look-ahead's last close, not a trade's price
    expect(r.px.ZZZ).toBe(41)
  })
  it('the paper book starting again today is passed on, and off on any other day', () => {
    expect(rule().restart).toBe(false)
    expect(rule({ restart: true }).restart).toBe(true)
  })

  it('without a look-ahead a dropped stock is priced at its LATEST trade', () => {
    expect(ruleBook(snapOf(undefined)).px.OLD).toBe(50)
  })
  it('falls back to the book at the last close when the look-ahead is missing, from another day, or failed', () => {
    expect(ruleBook(snapOf(undefined)).source).toBe('close')
    expect(ruleBook(snapOf(AHEAD({ asof: '2026-12-30' }))).source).toBe('close')
    const r = ruleBook(snapOf({ asof: '2026-12-31', for: '2027-01-01', error: 'no index level' }))
    expect(r.source).toBe('close'); expect(r.note).toMatch(/no index level/)
    expect(ruleBook({}).ok).toBe(false)
  })
  it('a holding without a price in the list keeps its place (never an exit)', () => {
    const r = rule({ hold: HOLD.map((h) => (h[0] === 'AAA' ? ['AAA', 1750, null, null, 1] : h)), px: {} })
    expect(r.targets.find((t) => t.sym === 'AAA')).toMatchObject({ px: 100 })      // the book's holding price at the last close
    const r2 = ruleBook({ ...snapOf(AHEAD({ hold: HOLD.concat([['NEW', 5, null, null, 2]]), px: {} })) })
    const p = planOrders(r2, { held: { ...HELD, NEW: 5 }, cash: 0 })
    expect(p.sells.find((o) => o.sym === 'NEW')).toBeUndefined(); expect(p.noPrice).toContain('NEW')
  })
  it('the liquid part becomes the liquid ETF, both ways', () => {
    const hold2 = HOLD.map((h) => (h[0] === 'GOLDX' ? ['GOLDX', 6000, 100, 600000, null] : [h[0], h[1] * 2 / 7, h[2], 50000, h[4]]))
    const r = rule({ kind: 'split', cash: 200000, split: { FUND: 0.2, GOLD: 0.6, LIQ: 0.2 }, hold: hold2 })
    expect(r.targets.find((t) => t.kind === 'liquid')).toMatchObject({ sym: 'LIQX', w: 0.2, px: 1000 }); expect(r.ruleTrades.LIQX.side).toBe('BUY')
    expect(rule({ split_before: { FUND: 0.2, GOLD: 0.6, LIQ: 0.2 } }).ruleTrades.LIQX.side).toBe('SELL')
  })
})

describe('stocks outside NSE’s normal group', () => {
  const books = { H: { nav: 1000, holdings: [['RAYMOND', 1, 1200, 1100, 1100, -8, 100, null, '2026-11-09', 14]], trades: [] } }
  it('come with the snapshot, with today’s list or without it', () => {
    expect(ruleBook({ updated: '2026-12-24', books, ser: { RAYMOND: 'BE' } }).ser).toEqual({ RAYMOND: 'BE' })
    expect(ruleBook({ updated: '2026-12-24', books, ser: { RAYMOND: 'BE' }, ahead: { asof: '2026-12-24', for: '2026-12-28', nav: 1000, cash: 0, hold: [['RAYMOND', 1, 1100, 1100, null]] } }).ser).toEqual({ RAYMOND: 'BE' })
    expect(ruleBook({ updated: '2026-12-24', books }).ser).toEqual({})      // a snapshot from before 25 Dec 2026
  })
})

describe('the account', () => {
  it('adds up one portfolio and finds its last trade', () => {
    const a = accountFrom('P1', [{ portfolioId: 'P1', symbol: 'AAA', quantity: 10, currentPrice: 101 }, { portfolioId: 'P1', symbol: 'NSE:BBB', quantity: 2 }, { portfolioId: 'P2', symbol: 'CCC', quantity: 9 }],
      [tx('31/12/2026', 'BUY', 'AAA', 10, 100), tx('01/01/2027', 'BUY', 'BBB', 2, 50), tx('05/01/2027', 'BUY', 'CCC', 9, 5, 'P2')])
    expect(a.held).toEqual({ AAA: 10, BBB: 2 }); expect(a.px).toEqual({ AAA: 101 }); expect(a.lastTrade).toBe('2027-01-01'); expect(a.txs).toHaveLength(2)
  })
  it('a renamed stock is counted under its new name', () => {
    const a = accountFrom('P1', [hold('OLDCO', 10)], [tx('01/12/2026', 'BUY', 'OLDCO', 10, 100)], { renames: [['2026-12-16', 'OLDCO', 'NEWCO']] })
    expect(a.held).toEqual({ NEWCO: 10 })
  })
  it('a bonus or split adds the shares the tradebook never shows', () => {
    const ru = { units: [['2027-01-04', 'AAA', 0.5], ['2027-02-01', 'BBB', 0.2]] }
    const a = accountFrom('P1', [hold('AAA', 111), hold('BBB', 30)],
      [tx('01/01/2027', 'BUY', 'AAA', 111, 500), tx('01/01/2027', 'BUY', 'BBB', 10, 900), tx('15/01/2027', 'BUY', 'BBB', 20, 950)], ru)
    expect(a.held).toEqual({ AAA: 222, BBB: 150 }); expect(a.notes.map((n) => [n.sym, n.from, n.to])).toEqual([['AAA', 111, 222], ['BBB', 30, 150]])
    // bought on the ex-date itself: already at the new price, nothing added
    expect(accountFrom('P1', [hold('AAA', 50)], [tx('04/01/2027', 'BUY', 'AAA', 50, 260)], ru).held).toEqual({ AAA: 50 })
    // entered by hand as a buy at no cost: nothing added again
    expect(accountFrom('P1', [hold('AAA', 222)], [tx('01/01/2027', 'BUY', 'AAA', 111, 500), tx('06/01/2027', 'BUY', 'AAA', 111, 0)], ru).held).toEqual({ AAA: 222 })
    // a 1:2 bonus on 3 shares gives 1 share, and 10,000 shares 5,000 (no rounding loss)
    expect(accountFrom('P1', [hold('AAA', 3)], [tx('01/01/2027', 'BUY', 'AAA', 3, 500)], { units: [['2027-01-04', 'AAA', 2 / 3]] }).held.AAA).toBe(4)
    expect(accountFrom('P1', [hold('AAA', 10000)], [tx('01/01/2027', 'BUY', 'AAA', 10000, 5)], { units: [['2027-01-04', 'AAA', 0.66666667]] }).held.AAA).toBe(15000)
    // all sold after the bonus, bonus shares included: none left; the bonus shares alone left: counted
    expect(accountFrom('P1', [], [tx('01/01/2027', 'BUY', 'AAA', 111, 500), tx('01/02/2027', 'SELL', 'AAA', 222, 300)], ru).held).toEqual({})
    expect(accountFrom('P1', [], [tx('01/01/2027', 'BUY', 'AAA', 111, 500), tx('01/02/2027', 'SELL', 'AAA', 111, 300)], ru).held).toEqual({ AAA: 111 })
    // the app's count does not follow its trades: left as it is, with a warning
    const w = accountFrom('P1', [hold('AAA', 150)], [tx('01/01/2027', 'BUY', 'AAA', 111, 500)], ru)
    expect(w.held.AAA).toBe(150); expect(w.warns.map((x) => x.sym)).toEqual(['AAA'])
  })
})

describe('the money for the day and the orders already sent', () => {
  const acctOf = (holdings, txs) => accountFrom('P1', holdings, txs)
  const empty = acctOf([], [])
  it('money entered counts for its own trading day only, never carried over', () => {
    const cfg = { cash: { amount: 100000, day: '2027-01-01', at: 1000 } }
    const e = effectiveAccount(empty, cfg, '2027-01-01', '2027-01-01')
    expect(e.cash).toBe(100000); expect(e.typed.amount).toBe(100000)
    const next = effectiveAccount(empty, cfg, '2027-01-04', '2027-01-04')
    expect(next.cash).toBe(0); expect(next.typed.day).toBe('')
    expect(cashState({ cash: 5000, cashDay: '2027-01-01' })).toMatchObject({ amount: 5000, day: '2027-01-01' })   // an older set-up
    expect([parseSignedRupees('1,00,000'), parseSignedRupees('-20,000'), parseSignedRupees('− 5000'), parseSignedRupees('+7000'), parseSignedRupees('abc')]).toEqual([100000, -20000, -5000, 7000, NaN])
    // more the same day adds up; on another day it starts again from what is entered
    expect(addCash(cfg, 50000, '2027-01-01', 3000)).toMatchObject({ amount: 150000, day: '2027-01-01', adds: [[3000, 50000]] })
    expect(addCash(cfg, 25000, '2027-01-04', 4000)).toEqual({ amount: 25000, day: '2027-01-04', at: 4000, adds: [[4000, 25000]] })
    expect(addCash({}, 25000, '2027-01-04', 4000)).toMatchObject({ amount: 25000, day: '2027-01-04' })
    // taken out below zero: nothing to invest, never a negative amount
    expect(effectiveAccount(empty, { cash: addCash(cfg, -120000, '2027-01-01', 5000) }, '2027-01-01', '2027-01-01').cash).toBe(0)
  })
  it('the day’s orders spend its money at their limits; an earlier day’s orders count only as held', () => {
    const sent = { '2027-01-01': { batches: [{ at: 2000, orders: [['BUY', 'AAA', 500, 153], ['BUY', 'BBB', 10, 510]] }] } }
    const cfg = { cash: { amount: 100000, day: '2027-01-01', at: 1000 }, sent }
    const e = effectiveAccount(empty, cfg, '2027-01-01', '2027-01-01')
    expect(e.held).toEqual({ AAA: 500, BBB: 10 }); expect(e.pending).toHaveLength(2); expect(e.openDays).toEqual([])
    expect(e.cash).toBe(Math.floor(100000 - grossBuy(500, 153) - grossBuy(10, 510)))
    // the next trading day, not imported yet: still held, flagged, and the money of 1 Jan is gone
    const n = effectiveAccount(empty, cfg, '2027-01-04', '2027-01-04')
    expect(n.held).toEqual({ AAA: 500, BBB: 10 }); expect(n.openDays).toEqual(['2027-01-01']); expect(n.cash).toBe(0)
    // imported: AAA filled, BBB did not; on its own day the filled one still spends the money, the unfilled one does not
    const a = acctOf([hold('AAA', 500)], [tx('01/01/2027', 'BUY', 'AAA', 500, 151)])
    const same = effectiveAccount(a, cfg, '2027-01-01', '2027-01-01')
    expect(same.held).toEqual({ AAA: 500 }); expect(same.unfilled.map((u) => u.sym)).toEqual(['BBB']); expect(same.cash).toBe(Math.floor(100000 - grossBuy(500, 153)))
    expect(effectiveAccount(a, cfg, '2027-01-04', '2027-01-04').cash).toBe(0)
    // "nothing was placed": the day's orders do not count at all
    const none = effectiveAccount(empty, { ...cfg, sent: { '2027-01-01': { ...sent['2027-01-01'], none: true } } }, '2027-01-01', '2027-01-01')
    expect(none.held).toEqual({}); expect(none.cash).toBe(100000)
  })
  it('a rebalance: the day’s sales pay for its buys, sent the evening before or that morning, with or without new money', () => {
    const a = acctOf([hold('AAA', 100)], [tx('01/12/2026', 'BUY', 'AAA', 100, 150)])
    const sells = { at: 1, orders: [['SELL', 'AAA', 100, 200]] }, buys = { at: 2, orders: [['BUY', 'BBB', 40, 480]] }
    const s1 = effectiveAccount(a, { sent: { '2027-01-04': { batches: [sells] } } }, '2027-01-04', '2027-01-04')
    expect(s1.held).toEqual({}); expect(s1.cash).toBe(Math.floor(netSale(100, 200)))
    const both = { '2027-01-04': { batches: [sells, buys] } }
    expect(effectiveAccount(a, { sent: both }, '2027-01-04', '2027-01-04').cash).toBe(Math.floor(netSale(100, 200) - grossBuy(40, 480)))
    const more = { cash: { amount: 10000, day: '2027-01-04', at: 3 }, sent: both }              // new money entered after the orders
    expect(effectiveAccount(a, more, '2027-01-04', '2027-01-04').cash).toBe(Math.floor(10000 + netSale(100, 200) - grossBuy(40, 480)))
  })
})

describe('sale money not used yet', () => {
  const T = (day, type, sym, qty, price) => ({ day, type, sym, qty, price, amount: qty * price })
  const sold = { lastTrade: '2027-01-06', txs: [T('2027-01-04', 'BUY', 'AAA', 10, 1000), T('2027-01-06', 'SELL', 'AAA', 10, 1100)] }
  it('is asked about the next trading day, not on the day of the sale', () => {
    expect(idleSales(sold, {}, '2027-01-06')).toBeNull()
    const i = idleSales(sold, {}, '2027-01-07'); expect(i.day).toBe('2027-01-06'); expect(i.amount).toBeGreaterThan(10900); expect(i.amount).toBeLessThan(11000)      // after its charges
  })
  it('is nothing when the buys went in the same day, or when only a little is left', () => {
    expect(idleSales({ ...sold, txs: [...sold.txs, T('2027-01-06', 'BUY', 'BBB', 10, 1090)] }, {}, '2027-01-07')).toBeNull()
    expect(idleSales(sold, {}, '2027-01-07', 20000)).toBeNull()
  })
  it('comes from the orders sent when the tradebook is not imported yet', () => {
    const sent = { '2027-01-06': { batches: [{ at: 1, orders: [['SELL', 'AAA', 10, 1100]] }] } }
    expect(idleSales({ lastTrade: '2027-01-04', txs: sold.txs.slice(0, 1) }, { sent }, '2027-01-07').amount).toBeGreaterThan(10900)
    expect(idleSales({ lastTrade: '2027-01-04', txs: sold.txs.slice(0, 1) }, { sent: { '2027-01-06': { ...sent['2027-01-06'], none: true } } }, '2027-01-07')).toBeNull()      // not placed after all
  })
  it('ends once used or left out, and once today’s orders are out', () => {
    expect(idleSales(sold, { idleOff: '2027-01-06' }, '2027-01-07')).toBeNull()
    expect(idleSales(sold, { sent: { '2027-01-07': { batches: [{ at: 1, orders: [['BUY', 'BBB', 10, 1000]] }] } } }, '2027-01-07')).toBeNull()
  })
})

describe('the orders', () => {
  it('first day: buys every holding in the book’s shares, never more than the cash', () => {
    const p = planOrders(rule(), { held: {}, cash: 1000000 })
    expect(p.firstDay).toBe(true); expect(p.mode).toBe('start'); expect(p.sells).toHaveLength(0); expect(p.buys).toHaveLength(5)
    expect(sumAmt(p.buys)).toBeLessThanOrEqual(1000000); expect(p.cashAfter).toBeGreaterThanOrEqual(0); expect(p.cashAfter).toBeLessThan(12000)
    p.buys.forEach((o) => { expect(Number.isInteger(o.qty)).toBe(true); expect(o.after).toBe(o.qty) })
  })
  it('a share dearer than twice its part of the money is skipped, and said so', () => {
    const p = planOrders(rule(), { held: {}, cash: 30000 })
    expect(p.buys.map((o) => o.sym).sort()).toEqual(['AAA', 'BBB', 'CCC', 'GOLDX'])
    expect(p.skipped).toEqual([{ sym: 'DDD', price: 12000, slot: 5250 }])
    expect(sumAmt(p.buys)).toBeLessThanOrEqual(30000)
  })
  it('a quiet day: a copy of the book has nothing to do; small drifts are left alone', () => {
    const p = planOrders(rule(), { held: HELD, cash: 300 })
    expect(p.mode).toBe('none'); expect(p.sells.concat(p.buys)).toHaveLength(0)
    expect(planOrders(rule(), { held: { ...HELD, AAA: 1900, BBB: 320 }, cash: 300 }).mode).toBe('none')
  })
  it('stocks, gold or liquid more than 4 points from the book’s are put right; 3 points are not', () => {
    // stocks 75% against the book's 70%: every stock trimmed, gold bought
    const p = planOrders(rule(), { held: { GOLDX: 2500, AAA: 1900, BBB: 380, CCC: 95, DDD: 16 }, cash: 0 })
    expect(p.sleeve.stock.why).toMatch(/^stocks 7\d% → 70%$/); expect(p.sleeve.stock.over).toBe(true); expect(p.sells.length).toBeGreaterThanOrEqual(3)
    expect(p.buys.map((o) => o.sym)).toEqual(['GOLDX']); expect(sumAmt(p.buys)).toBeLessThanOrEqual(sumAmt(p.sells))
    expect(planOrders(rule(), { held: { GOLDX: 2700, AAA: 1800, BBB: 360, CCC: 90, DDD: 15 }, cash: 0 }).mode).toBe('none')
  })
  it('a holding well above its share is trimmed; one below waits for cash', () => {
    const p = planOrders(rule(), { held: { ...HELD, AAA: 2300 }, cash: 0 })
    expect(p.sells).toHaveLength(1); expect(p.sells[0]).toMatchObject({ sym: 'AAA', group: 'fix', why: 'above its share' })
    expect(planOrders(rule(), { held: { ...HELD, BBB: 200 }, cash: 0 }).buys).toHaveLength(0)
  })
  it('rebalance: sells what the rule drops, buys the new ones with that money', () => {
    const hold2 = HOLD.filter((h) => h[0] !== 'DDD').concat([['EEE', 437.5, 400, 175000, 2]])
    const r = rule({ kind: 'rebalance', hold: hold2, px: { DDD: 12000 }, trades: [['SELL', 'DDD', 14.5833, 12000, 175000, 'rank 62 > 45'], ['BUY', 'EEE', 437.5, 400, 175000, 'monthly rebalance']] })
    const p = planOrders(r, { held: HELD, cash: 500 })
    expect(p.mode).toBe('rule')
    expect(p.sells).toEqual([expect.objectContaining({ sym: 'DDD', qty: 15, group: 'exit', why: 'rank 62 · out of the top 45', after: 0, limit: 11760 })])
    expect(p.buys).toHaveLength(1); expect(p.buys[0]).toMatchObject({ sym: 'EEE', group: 'rule', isNew: true, rank: 2 })
    expect(sumAmt(p.buys)).toBeLessThanOrEqual(500 + sumAmt(p.sells))
  })
  it('a new buy that did not fill shows again the next day', () => {
    const hold2 = HOLD.filter((h) => h[0] !== 'DDD').concat([['EEE', 437.5, 400, 175000, 2]])
    const p = planOrders(rule({ hold: hold2 }), { held: { GOLDX: 3000, AAA: 1750, BBB: 350, CCC: 88 }, cash: 180000 })
    expect(p.mode).toBe('catchup'); expect(p.buys[0]).toMatchObject({ sym: 'EEE', group: 'fix', why: 'not bought yet', isNew: false })
    expect(p.missing).toEqual([])
    // the next day no money is entered (it is not carried over): no order, but the page is told what it needs
    const hold3 = HOLD.concat([['FFF', 100, 500, 50000, 12]])
    const q = planOrders(rule({ hold: hold3 }), { held: HELD, cash: 0 })
    expect(q.buys).toHaveLength(0); expect(q.sells).toHaveLength(0); expect(q.missing.map((m) => m.sym)).toEqual(['FFF'])
    const f = q.rows.find((r) => r.sym === 'FFF')
    expect(q.missing[0].need).toBeCloseTo(grossBuy(f.target, limitPrice(f.px, 'BUY', 2)), 0)
    const r = planOrders(rule({ hold: hold3 }), { held: HELD, cash: Math.ceil(q.missing[0].need) })   // that money entered
    expect(r.buys.map((o) => o.sym)).toEqual(['FFF']); expect(r.missing).toEqual([])
    expect(planOrders(rule(), { held: {}, cash: 1000 }).missing).toEqual([])          // the first day is the Start, not this
  })
  it('a stock the rule sold earlier is sold at today’s price; a stranger is left alone', () => {
    const p = planOrders(rule(), { held: { ...HELD, OLD: 10, HDFCBANK: 5 }, cash: 0, px: { HDFCBANK: 1700 } })
    expect(p.sells).toEqual([expect.objectContaining({ sym: 'OLD', qty: 10, group: 'exit', limit: limitPrice(55, 'SELL', 2) })])
    expect(p.foreign).toEqual([{ sym: 'HDFCBANK', qty: 5 }])
  })
  it('spare cash under the minimum waits; more goes to the holdings furthest below their share, no tiny orders', () => {
    expect(planOrders(rule(), { held: HELD, cash: MIN_TOPUP - 1 }).mode).toBe('none')
    const p = planOrders(rule(), { held: HELD, cash: 100000 })
    expect(p.mode).toBe('topup'); expect(p.sells).toHaveLength(0); expect(p.buys.length).toBeGreaterThanOrEqual(4)
    expect(sumAmt(p.buys)).toBeLessThanOrEqual(100000); expect(p.cashAfter).toBeLessThan(15000)
    p.buys.forEach((o) => { expect(o.group).toBe('topup'); expect(o.qty * o.limit).toBeGreaterThanOrEqual(MIN_ORDER) })
    const small = planOrders(rule(), { held: HELD, cash: 6000 })
    small.buys.forEach((o) => expect(o.qty * o.limit).toBeGreaterThanOrEqual(MIN_ORDER))
  })
  it('a change of split: trims every stock, buys gold and the liquid ETF, inside the sale money', () => {
    const hold2 = [['GOLDX', 6000, 100, 600000, null]].concat(HOLD.filter((h) => h[0] !== 'GOLDX').map((h) => [h[0], h[1] * 2 / 7, h[2], 50000, h[4]]))
    const why = "G's rule: 20% stocks / 60% gold / 20% liquid"
    const trades = HOLD.filter((h) => h[0] !== 'GOLDX').map((h) => ['SELL', h[0], h[1] * 5 / 7, h[2], 125000, why]).concat([['BUY', 'GOLDX', 3000, 100, 300000, why]])
    const p = planOrders(rule({ kind: 'split', cash: 200000, split: { FUND: 0.2, GOLD: 0.6, LIQ: 0.2 }, hold: hold2, trades }), { held: HELD, cash: 300 })
    expect(p.sells.map((o) => o.sym).sort()).toEqual(['AAA', 'BBB', 'CCC', 'DDD']); expect(p.sells[0].why).toBe('stocks 70% → 20%')
    expect(p.buys.map((o) => o.sym)).toEqual(['GOLDX', 'LIQX']); expect(p.buys[1].why).toBe('liquid fund 0% → 20%')
    expect(sumAmt(p.buys)).toBeLessThanOrEqual(300 + sumAmt(p.sells))
    const pb = planOrders(rule({ kind: 'split', split_before: { FUND: 0.2, GOLD: 0.6, LIQ: 0.2 }, trades: [['BUY', 'AAA', 1250, 100, 125000, why]] }), { held: { GOLDX: 6000, AAA: 500, BBB: 100, CCC: 25, DDD: 4, LIQX: 200 }, cash: 0 })
    expect(pb.sells.find((o) => o.sym === 'LIQX')).toMatchObject({ qty: 200, group: 'exit', why: 'liquid fund 20% → 0%' })
  })
  it('a split or bonus today: that order is by hand, as money, out of the basket', () => {
    const hold2 = HOLD.filter((h) => h[0] !== 'DDD').concat([['EEE', 437.5, 400, 175000, 2]])
    const r = rule({ kind: 'rebalance', hold: hold2, ca: { EEE: 'split, bonus or similar today: check the price' }, trades: [['SELL', 'DDD', 14.58, 12000, 175000, 'rank 62 > 45'], ['BUY', 'EEE', 437.5, 400, 175000, 'monthly rebalance']] })
    const p = planOrders(r, { held: HELD, cash: 500 })
    expect(p.buys).toHaveLength(0); expect(p.byHand).toEqual([expect.objectContaining({ side: 'BUY', sym: 'EEE' })])
    expect(p.cashAfter).toBeCloseTo(500 + netSale(15, 11760) - grossBuy(1, p.byHand[0].amount), 1)
  })
  it('no split correction on a day the rule trades or while orders are out, and only the way that brings it nearer', () => {
    const off = { GOLDX: 2500, AAA: 1900, BBB: 380, CCC: 95, DDD: 16 }
    expect(planOrders(rule(), { held: off, cash: 0 }, { pending: 2 }).sells.filter((o) => o.group === 'fix' && /→/.test(o.why))).toHaveLength(0)
    const r = rule({ trades: [['BUY', 'AAA', 10, 100, 1000, 'weekly split check']] })
    expect(planOrders(r, { held: off, cash: 0 }).sleeve).toEqual({})
    const p = planOrders(rule(), { held: off, cash: 0 })
    p.sells.filter((o) => o.group === 'fix').forEach((o) => expect(o.kind).toBe('stock'))      // stocks over: only stocks sold
    p.buys.filter((o) => o.group === 'fix').forEach((o) => expect(o.kind).toBe('gold'))        // gold under: only gold bought
  })
  it('after a fill a little off the limit, a rule order of under ₹2,000 on a holding already held is not offered', () => {
    const hold2 = HOLD.filter((h) => h[0] !== 'DDD').concat([['EEE', 437.5, 400, 175000, 2]])
    const r = rule({ kind: 'rebalance', hold: hold2, trades: [['SELL', 'DDD', 14.5833, 12000, 175000, 'rank 62 > 45'], ['BUY', 'EEE', 437.5, 400, 175000, 'monthly rebalance']] })
    const p = planOrders(r, { held: { GOLDX: 3000, AAA: 1750, BBB: 350, CCC: 88, EEE: 435 }, cash: 900 })
    expect(p.buys.filter((o) => o.sym === 'EEE')).toHaveLength(0); expect(p.mode).toBe('none')
  })
  it('buys with their charges fit inside the cash and the sales after theirs', () => {
    for (const cash of [5000, 123456, 1000000]) {
      const p = planOrders(rule(), { held: {}, cash })
      expect(p.buys.reduce((x, o) => x + grossBuy(o.qty, o.limit), 0)).toBeLessThanOrEqual(cash + 1e-6)
    }
  })
  it('new money never tops up a stock ranked below 45 (the next rebalance sells it): its part waits as cash', () => {
    const hold2 = HOLD.filter((h) => h[0] !== 'DDD').concat([['DDD', 14.5833, 12000, 175000, 62]])
    const p = planOrders(rule({ hold: hold2 }), { held: HELD, cash: 200000 })
    expect(p.buys.map((o) => o.sym)).not.toContain('DDD'); expect(p.soonOut).toEqual([{ sym: 'DDD', rank: 62 }])
    expect(p.buys.length).toBeGreaterThan(0); expect(p.skipped.map((k) => k.sym)).not.toContain('DDD')
    const hold3 = HOLD.filter((h) => h[0] !== 'DDD').concat([['DDD', 14.5833, 12000, 175000, null]])          // out of the ranking
    expect(planOrders(rule({ hold: hold3 }), { held: HELD, cash: 200000 }).soonOut).toEqual([{ sym: 'DDD', rank: null }])
    expect(planOrders(rule({ hold: hold2 }), { held: HELD, cash: 1000 }).soonOut).toEqual([])                   // no spare cash: nothing to say
    const r = rule({ hold: hold2, trades: [['BUY', 'DDD', 2, 12000, 24000, 'weekly split check']] })   // the rule itself buys it: bought
    expect(planOrders(r, { held: { ...HELD, DDD: 10 }, cash: 200000 }).buys.map((o) => o.sym)).toContain('DDD')
  })
  it('never spends more than the cash and the sales, whatever the amount', () => {
    for (const cash of [1, 999, 5000, 12345, 99999, 250000, 3333333, 98765432]) {
      const p = planOrders(rule(), { held: {}, cash })
      expect(sumAmt(p.buys)).toBeLessThanOrEqual(cash + 1e-6); expect(p.cashAfter).toBeGreaterThanOrEqual(-1e-6)
      p.buys.forEach((o) => expect(o.qty).toBeGreaterThanOrEqual(1))
    }
  })
})

describe('Kite baskets', () => {
  const r = rule({ hold: HOLD.concat(Array.from({ length: 11 }, (_, i) => ['S' + i, 100, 100, 10000, 10 + i])), nav: 1110000 })
  const p = planOrders(r, { held: { OLD: 3 }, cash: 1000000 })
  it('ten orders at a time, sells before buys', () => {
    const b = baskets(p.sells.concat(p.buys))
    expect(b.map((x) => [x.side, x.orders.length, x.n, x.of])).toEqual([['SELL', 1, 1, 1], ['BUY', BASKET_MAX, 1, 2], ['BUY', 6, 2, 2]])
  })
  it('each order as Kite wants it', () => {
    const k = kiteOrders(p.buys.slice(0, 1), 'amo')[0]
    expect(k).toEqual({ variety: 'amo', tradingsymbol: p.buys[0].sym, exchange: 'NSE', transaction_type: 'BUY', order_type: 'LIMIT', product: 'CNC', quantity: p.buys[0].qty, price: p.buys[0].limit, validity: 'DAY', readonly: false, tag: 'cfrule' })
    expect(kiteOrders(p.sells, 'regular')[0]).toMatchObject({ variety: 'regular', transaction_type: 'SELL', tradingsymbol: 'OLD', quantity: 3 })
  })
  it('a stock NSE moved to its trade-to-trade group goes to Kite under that name (RAYMOND-BE)', () => {
    const be = planOrders({ ...r, ser: { OLD: 'BE' } }, { held: { OLD: 3 }, cash: 1000000 })
    expect(be.sells.map((o) => [o.sym, o.ser])).toEqual([['OLD', 'BE']])
    expect(kiteOrders(be.sells, 'regular')[0]).toMatchObject({ transaction_type: 'SELL', tradingsymbol: 'OLD-BE', quantity: 3 })
    expect(kiteOrders(be.buys, 'regular').every((k) => !/-BE$/.test(k.tradingsymbol))).toBe(true)      // the others keep their plain name
    expect(baskets(be.sells)[0].id).toBe(baskets(p.sells)[0].id)      // the record of what was sent does not change
    expect([kiteName({ sym: 'SBC' }), kiteName({ sym: 'SBC', ser: 'EQ' }), kiteName({ sym: 'SBC', ser: 'BZ' })]).toEqual(['SBC', 'SBC', 'SBC-BZ'])
  })
})

describe('the account as money', () => {
  it('average cost, profit booked on a sale, a bonus that adds shares but no cost, and XIRR', () => {
    const txs = [tx('01/01/2026', 'BUY', 'AAA', 100, 100), tx('01/06/2026', 'BUY', 'AAA', 100, 120), tx('01/09/2026', 'SELL', 'AAA', 50, 150), tx('01/01/2026', 'BUY', 'BBB', 10, 500)]
    const a = accountFrom('P1', [hold('AAA', 150), hold('BBB', 20)], txs, { units: [['2026-10-01', 'BBB', 0.5]] })   // BBB 1:1 bonus
    const v = holdingsView(a, (s) => ({ AAA: 140, BBB: 260 })[s], '2027-01-01')
    const A = v.rows.find((r) => r.sym === 'AAA'), B = v.rows.find((r) => r.sym === 'BBB')
    expect(A).toMatchObject({ shares: 150, cost: 16500, avg: 110, value: 21000, ret: 4500 })      // 22000 cost, 50 sold at the 110 average
    expect(v.booked).toBeCloseTo(50 * 150 - 50 * 110, 6)
    expect(B).toMatchObject({ shares: 20, cost: 5000, avg: 250, value: 5200 })
    expect(v.invested).toBe(21500); expect(v.value).toBe(26200); expect(v.ret).toBe(4700)
    expect(v.xirr).toBeGreaterThan(0.2); expect(v.xirr).toBeLessThan(0.4)
    expect(xirr([['2026-01-01', -100], ['2027-01-01', 110]])).toBeCloseTo(0.1, 3)
  })
})

describe('money invested today', () => {
  it('goes out in full, MIN_ORDER at a time, to the holdings furthest below their share', () => {
    const p0 = planOrders(rule(), { held: HELD, cash: 10000 })
    const p1 = planOrders(rule(), { held: HELD, cash: 10000 }, { spendAll: true })
    expect(p1.cashAfter).toBeLessThan(MIN_ORDER * 1.05); expect(p1.cashAfter).toBeLessThanOrEqual(p0.cashAfter)   // less than one more order of MIN_ORDER with its charges
    const q0 = planOrders(rule(), { held: HELD, cash: 4900 }), q1 = planOrders(rule(), { held: HELD, cash: 4900 }, { spendAll: true })
    expect(q0.buys).toHaveLength(0); expect(q1.buys.length).toBeGreaterThan(0); expect(q1.cashAfter).toBeLessThan(MIN_ORDER * 1.05)   // under MIN_TOPUP: kept, unless invested today
    p1.buys.forEach((o) => expect(o.qty * o.limit).toBeGreaterThanOrEqual(MIN_ORDER - 1e-6))
    expect(p1.buys.reduce((x, o) => x + grossBuy(o.qty, o.limit), 0)).toBeLessThanOrEqual(10000 + 1e-6)
  })
})

describe('weekly picks (from 4 Jan 2027)', () => {
  const weekly = (x, over = {}) => ruleBook({ ...snapOf(AHEAD({ asof: '2026-12-31', for: '2027-01-06', next: '2027-01-13', pick: 'weekly', ...x })), pick: 'weekly', pick_day: 2, keep: 110, ...over })
  it('takes the selling rank, the weekly wording and the next picks from the snapshot', () => {
    const r = weekly(); expect([r.keep, r.weekly, r.next]).toEqual([110, true, '2027-01-13'])
    const m = rule(); expect([m.keep, m.weekly, m.next]).toEqual([45, false, ''])          // a snapshot from before the change
  })
  it('a holding ranked 62 is bought on top while it stays (110), and waits when it is about to go (45)', () => {
    const hold2 = HOLD.map((h) => (h[0] === 'DDD' ? [...h.slice(0, 4), 62] : h)), acct = { held: { ...HELD, DDD: 10 }, cash: 200000 }
    expect(planOrders(weekly({ hold: hold2 }), acct).buys.map((o) => o.sym)).toContain('DDD')
    expect(planOrders(weekly({ hold: hold2 }), acct).soonOut).toEqual([])
    expect(planOrders(rule({ hold: hold2 }), acct).soonOut).toEqual([{ sym: 'DDD', rank: 62 }])
    const hold3 = HOLD.map((h) => (h[0] === 'DDD' ? [...h.slice(0, 4), 111] : h)); expect(planOrders(weekly({ hold: hold3 }), acct).soonOut).toEqual([{ sym: 'DDD', rank: 111 }])
  })
  it('names the reason of a weekly trade as it does a monthly one', () => {
    const r = weekly({ kind: 'rebalance', trades: [['SELL', 'DDD', 14.5833, 12000, 175000, 'rank 131 > 110'], ['BUY', 'EEE', 437.5, 400, 175000, 'weekly rebalance']] })
    expect(whyText('SELL', 'rank 131 > 110', r, 'stock')).toBe('rank 131 · out of the top 110')
    expect([whyText('BUY', 'weekly rebalance', r, 'stock'), whyText('SELL', 'weekly rebalance', r, 'stock'), whyText('SELL', 'monthly rebalance', r, 'stock')]).toEqual(['', 'weekly rebalance', 'monthly rebalance'])
    expect(whyText('SELL', "weekly: back to G's split", r, 'stock')).toBe('stocks back to 70%')
  })
})

describe('the rule as a fund: its NAV from ₹10', () => {
  const book = (start, units) => ({ books: { H: { start, unit_nav: units } } })
  it('has not started before 4 January: the book running until then is the trial', () => {
    const n = ruleNav(book('2026-10-23', [['2026-10-23', 1], ['2026-12-24', 0.91886]]))
    expect([n.on, n.from, n.trial.start, n.trial.day]).toEqual([false, '2027-01-04', '2026-10-23', '2026-12-24'])
    expect(n.trial.nav).toBeCloseTo(9.1886, 6); expect(n.trial.ret).toBeCloseTo(-8.114, 6)
    expect(ruleNav({})).toEqual({ on: false, from: '2027-01-04', trial: null }); expect(ruleNav(null).on).toBe(false)
  })
  it('starts at ₹10, with its highest day and how far below it the NAV is', () => {
    const n = ruleNav(book('2027-01-04', [['2027-01-04', 0.998], ['2027-01-05', 1.02], ['2027-01-06', 1.08], ['2027-01-07', 1.0422]]))
    expect([n.on, n.start, n.day, n.top.day]).toEqual([true, '2027-01-04', '2027-01-07', '2027-01-06'])
    expect(n.nav).toBeCloseTo(10.422, 6); expect(n.ret).toBeCloseTo(4.22, 6); expect(n.top.nav).toBeCloseTo(10.8, 6); expect(n.below).toBeCloseTo(-3.5, 6)
    expect(n.hit).toBe(null); expect(n.next.pct).toBe(10); expect(n.next.nav).toBeCloseTo(9.72, 6)
  })
  it('gives the yearly rate (CAGR) once a full year has passed, not before', () => {
    const at = (day, u) => ruleNav(book('2027-01-04', [['2027-01-04', 1], [day, u]])).cagr
    expect(at('2027-12-31', 1.2)).toBe(null)
    expect(at('2028-01-04', 1.2)).toBeCloseTo(20, 1)
    expect(at('2029-01-04', 1.44)).toBeCloseTo(20, 1)              // ₹14.40 after two years is 20% a year, not 44%
    expect(at('2029-01-04', 0.81)).toBeCloseTo(-10, 1)
  })
  it('its top is the ₹10 of the first day when it never went above it', () => {
    const n = ruleNav(book('2027-01-04', [['2027-01-04', 0.998], ['2027-01-05', 0.97]]))
    expect(n.top).toEqual({ nav: 10, day: '2027-01-04' }); expect(n.below).toBeCloseTo(-3, 6)
  })
  it('names the deepest level reached and the next one', () => {
    const at = (u) => { const n = ruleNav(book('2027-01-04', [['2027-01-04', 1.2], ['2027-02-05', u]])); return [n.hit?.pct ?? 0, n.next?.pct ?? 0] }
    expect(at(1.09)).toEqual([0, 10]); expect(at(1.08)).toEqual([10, 20]); expect(at(0.95)).toEqual([20, 30]); expect(at(0.8)).toEqual([30, 0])
  })
})
