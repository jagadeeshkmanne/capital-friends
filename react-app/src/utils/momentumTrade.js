// Momentum trade (admin only, /momentum-trade): turns the stock rule's paper book (book H) into whole-share orders for ONE
// real Zerodha account. Pure functions, no network. The page shows the orders and opens Zerodha Kite with them filled in
// (Kite Publisher basket); the owner approves every order in Kite. Nothing here places an order.
//
// The rule's book for today comes from the morning snapshot:
//   snapshot.ahead   what the paper book will hold after TODAY's close, worked out from the last close (paper.py look_ahead):
//                    { asof, for, kind, nav, cash, split, split_before, gold, liq: [sym, price], hold: [[sym, units, price,
//                      value, rank]], trades: [[side, sym, units, price, amount, why]], ca: {sym: note}, px: {sym: last close},
//                      units: [[ex-date, sym, factor]] (splits / bonuses of held stocks), renames: [[day, old, new]] }
//   else             the paper book as it stood at the last close (shown for reference; the page sends nothing from it).
// The account copies the book's proportions: each holding gets the same share of the money, in whole shares.
// The account's holdings come from one stock portfolio in the app (its imported Zerodha tradebooks), with the shares a
// split or bonus added (a tradebook never shows them), the cash the owner typed, and the orders already sent to Kite that
// the tradebook does not show yet.

export const KITE_BASKET_URL = 'https://kite.zerodha.com/connect/basket'
export const BASKET_MAX = 10          // Kite takes 10 orders in one basket
export const MIN_TOPUP = 5000         // spare cash below this waits for the next rule trade
export const MIN_ORDER = 2000         // a top-up or a correction smaller than this is not worth its charges
export const OUT_OF_LINE = 0.15       // a holding this far ABOVE its share, and by a whole share or more, is trimmed
export const SLEEVE_GAP = 0.04        // stocks, gold or the liquid fund this far (in points) from the book's: put right
export const LIMIT_CHOICES = [1, 2, 3, 5]
export const KEEP_RANK = 45          // a held stock stays while its rank is within this, else it goes at the next picks: the snapshot's `keep` (paper.py book_buf), 45 for a snapshot without it
export const BUY_COST = 0.0012, SELL_COST = 0.0011, SELL_FIXED = 16   // Zerodha's charges, roughly: STT, stamp, exchange, DP
/** What a sale brings in and a buy costs, after the charges. */
export const netSale = (qty, price) => qty * price * (1 - SELL_COST) - SELL_FIXED
export const grossBuy = (qty, price) => qty * price * (1 + BUY_COST)

const r2 = (v) => Math.round(v * 100) / 100

/** A price step that is valid whatever NSE's tick for the stock is this month (ticks run from 1 paisa to ₹5 by price
 *  band, and a stock can sit one band higher by last month's close): always a multiple of every smaller tick. */
export function grid(p) { return p < 250 ? 0.05 : p < 1000 ? 0.1 : p < 5000 ? 0.5 : p < 10000 ? 1 : p < 20000 ? 5 : 10 }

/** The limit price: `pct` above the last close for a buy (rounded down), below it for a sell (rounded up), on the grid. */
export function limitPrice(close, side, pct) {
  if (!(close > 0)) return 0
  const raw = close * (1 + (side === 'BUY' ? pct : -pct) / 100), g = grid(close), n = raw / g
  const k = side === 'BUY' ? Math.floor(n + 1e-9) : Math.ceil(n - 1e-9)
  return r2(Math.max(g, k * g))
}

/** The time in India: { day: 'YYYY-MM-DD', mins: minutes since midnight, dow: 0 Sunday … 6 Saturday }. */
export function istNow(now = new Date()) {
  const t = new Date(now.getTime() + 330 * 60000)
  return { day: t.toISOString().slice(0, 10), mins: t.getUTCHours() * 60 + t.getUTCMinutes(), dow: t.getUTCDay() }
}

/** How Kite takes an order now. On a trading day: an after-market order until 8:58 am and from 4:00 pm (placed when the
 *  market opens), a normal order from 9:00 am to 3:30 pm, and none in between. On a weekend or holiday: after-market. */
export function marketWindow(ist = istNow(), trading = ist.dow >= 1 && ist.dow <= 5) {
  if (!trading) return { variety: 'amo', note: '' }
  const m = ist.mins
  if (m < 538) return { variety: 'amo', note: '' }
  if (m < 540) return { variety: null, note: 'Kite takes orders again at 9:00 am' }
  if (m < 930) return { variety: 'regular', note: '' }
  if (m < 960) return { variety: null, note: 'Kite takes after-market orders from 4:00 pm' }
  return { variety: 'amo', note: '' }
}
export function defaultVariety(ist = istNow(), trading) { return marketWindow(ist, trading).variety || 'amo' }

/** Any date the app stores → 'YYYY-MM-DD' in India ('' when unreadable). DD/MM/YYYY is the app's own form; a time in UTC
 *  is moved to India's day; MM/DD/YYYY is read when the day can only be the second number. */
export function isoDay(d) {
  const s = String(d ?? '').trim()
  if (!s) return ''
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/)
  if (m) {
    if (m[4] != null && /(Z|[+-]\d{2}:?\d{2})$/i.test(s)) { const t = new Date(s); if (!isNaN(t)) return istNow(t).day }
    return `${m[1]}-${m[2]}-${m[3]}`
  }
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/)
  if (m) {
    let a = Number(m[1]), b = Number(m[2])
    if (b > 12 && a <= 12) [a, b] = [b, a]
    if (a < 1 || a > 31 || b < 1 || b > 12) return ''
    return `${m[3]}-${String(b).padStart(2, '0')}-${String(a).padStart(2, '0')}`
  }
  const t = new Date(s)
  return isNaN(t) ? '' : istNow(t).day
}

/** A stock's NSE symbol as the rule writes it: no exchange in front, no series behind (RAYMOND-BE, NSE:SBC → RAYMOND, SBC). */
export function normSym(s) {
  return String(s || '').toUpperCase().trim().replace(/^(NSE|BSE)\s*:\s*/, '').replace(/-(EQ|BE|BZ|SM|ST|IL|BL|GB|GS)$/, '')
}

/** Old symbol → today's, from the renames NSE made (a stock renamed twice ends at its last name). */
export function renamer(renames) {
  const m = {}
  ;(renames || []).forEach((r) => { if (r && r[1] && r[2]) m[normSym(r[1])] = normSym(r[2]) })
  return (s) => { let x = normSym(s); for (let i = 0; i < 10 && m[x] && m[x] !== x; i++) x = m[x]; return x }
}

/** "1,00,000.50", "₹ 2,150.75" → 100000, 2150 (whole rupees); '' or nonsense → NaN. */
export function parseRupees(txt) {
  const s = String(txt ?? '').replace(/[₹,\s]/g, '').replace(/^rs\.?/i, '')
  if (!/^\d*\.?\d*$/.test(s) || !/\d/.test(s)) return NaN
  return Math.floor(Number(s) + 1e-9)
}
/** The same with a sign: "-20,000" or "−20000" is money taken out. */
export function parseSignedRupees(txt) {
  const t = String(txt ?? '').trim(), neg = /^[-−–]/.test(t)
  const v = parseRupees(t.replace(/^[-−–+]\s*/, ''))
  return Number.isFinite(v) ? (neg ? -v : v) : NaN
}

const pct0 = (v) => `${Math.round((v || 0) * 100)}%`
const KIND_NAME = { stock: 'stocks', gold: 'gold', liquid: 'liquid fund' }
const SPLIT_KEY = { stock: 'FUND', gold: 'GOLD', liquid: 'LIQ' }

/** paper.py's reason for a trade, in the page's words. */
export function whyText(side, why, rule, kind) {
  const w = String(why || '')
  let m = w.match(/^rank (\d+) > (\d+)/); if (m) return `rank ${m[1]} · out of the top ${m[2]}`
  m = w.match(/^rank > (\d+)/); if (m) return `out of the top ${m[1]}`
  if (/^skipped: /.test(w)) return w.replace(/^skipped: /, '')
  if (/^G's rule/.test(w) || /back to G's split/.test(w)) {
    const a = rule.split || {}, b = rule.splitBefore || {}, k = SPLIT_KEY[kind] || 'FUND', nm = KIND_NAME[kind] || 'stocks'
    return a[k] != null && b[k] != null && Math.abs(a[k] - b[k]) > 0.001 ? `${nm} ${pct0(b[k])} → ${pct0(a[k])}` : `${nm} back to ${pct0(a[k])}`
  }
  if (/^trim stocks to target/.test(w)) return 'trim to the rule’s share'
  m = w.match(/^(monthly|weekly) rebalance/); if (m) return side === 'BUY' ? '' : `${m[1]} rebalance`
  return w
}

/**
 * The rule's book for today, from the snapshot the morning job pushes.
 * → { ok, source: 'ahead' | 'close', forDay, asof, kind, restart (the paper book starts again that day: all of it is bought then), keep, weekly, next, split, splitBefore, nav, targets: [{ sym, w, px, rank, kind }],
 *     ser: { sym: 'BE' } (stocks outside NSE's EQ group), ruleTrades: { sym: { side, why } }, everHeld: Set, px: { sym: price }, ca: { sym: note }, units, renames, gold, liq, note }
 */
export function ruleBook(snap, book = 'H') {
  const b = snap?.books?.[book]
  if (!b) return { ok: false, note: 'No snapshot of the stock rule yet. It appears after the next morning run.' }
  const a = snap.ahead
  const keep = Number(snap.keep) || KEEP_RANK, weekly = snap.pick === 'weekly'      // weekly: from 4 Jan 2027 the 15 stocks are picked every week, not once a month
  const px = {}, everHeld = new Set()
  const put = (s, p) => { if (p > 0 && px[s] == null) px[s] = p }
  const useAhead = !!a && !a.error && a.asof === snap.updated && Array.isArray(a.hold) && a.nav > 0
  // prices, best first: the look-ahead's last closes, the book's holdings, the charts' last close, the latest trade
  if (useAhead) { Object.entries(a.px || {}).forEach(([s, p]) => put(s, p)); a.hold.forEach((h) => put(h[0], h[2])); if (a.liq?.[1] > 0) put(a.liq[0], a.liq[1]) }
  ;(b.holdings || []).forEach((h) => { put(h[0], h[3]); everHeld.add(h[0]) })
  Object.entries(snap.charts || {}).forEach(([s, c]) => { for (let i = (c || []).length - 1; i >= 0; i--) if (c[i] > 0) { put(s, c[i]); break } })
  ;[...(b.trades || [])].reverse().forEach((t) => { everHeld.add(t[2]); put(t[2], t[4]) })
  const gold = (useAhead && a.gold) || 'GOLDBEES'
  const kindOf = (s) => (s === gold ? 'gold' : 'stock')
  if (useAhead) {
    const targets = a.hold.filter((h) => h[1] > 0).map((h) => ({ sym: h[0], w: h[3] > 0 ? h[3] / a.nav : 0, units: h[1], px: px[h[0]] || 0, rank: h[4] ?? null, kind: kindOf(h[0]) }))
    // a holding whose value the snapshot does not give: its share from its units at the best price known
    targets.filter((t) => !(t.w > 0) && t.px > 0).forEach((t) => { t.w = (t.units * t.px) / a.nav })
    a.hold.forEach((h) => everHeld.add(h[0]))
    const ruleTrades = {}
    ;(a.trades || []).forEach((t) => { ruleTrades[t[1]] = { side: t[0], why: t[5] }; everHeld.add(t[1]) })
    const liqW = a.cash / a.nav, lq0 = a.split_before?.LIQ || 0, lq1 = a.split?.LIQ || 0
    if (a.liq?.[0]) everHeld.add(a.liq[0])
    if (lq1 >= 0.01 && liqW >= 0.005 && a.liq?.[1] > 0) {   // the liquid part: the paper book keeps it as cash, the account as the liquid ETF
      targets.push({ sym: a.liq[0], w: liqW, units: 0, px: px[a.liq[0]], rank: null, kind: 'liquid' })
      if (Math.abs(lq1 - lq0) > 0.001) ruleTrades[a.liq[0]] = { side: lq1 > lq0 ? 'BUY' : 'SELL', why: "G's rule" }
    } else if (a.liq?.[0] && lq0 >= 0.01) ruleTrades[a.liq[0]] = { side: 'SELL', why: "G's rule" }   // the liquid part goes back into stocks or gold
    return { ok: true, source: 'ahead', forDay: a.for, asof: a.asof, kind: a.kind || 'none', restart: !!a.restart, keep, weekly, next: a.next || '', split: a.split || {}, splitBefore: a.split_before || a.split || {},
      nav: a.nav, targets, ruleTrades, everHeld, px, ca: a.ca || {}, units: a.units || [], renames: a.renames || [], gold, liq: a.liq?.[0] || 'LIQUIDCASE', ser: snap.ser || {}, note: '' }
  }
  // no look-ahead for these books: the paper book as it stood at the last close (for reference only)
  const nav = b.nav > 0 ? b.nav : (b.holdings || []).reduce((x, h) => x + h[4], 0)
  const targets = (b.holdings || []).filter((h) => h[1] > 0).map((h) => ({ sym: h[0], w: h[4] / nav, units: h[1], px: px[h[0]] || 0, rank: h[7] ?? null, kind: kindOf(h[0]) }))
  const ruleTrades = {}
  ;(b.trades || []).filter((t) => t[0] === snap.updated).forEach((t) => { ruleTrades[t[2]] = { side: t[1], why: t[6] } })
  return { ok: true, source: 'close', forDay: null, asof: snap.updated, kind: Object.keys(ruleTrades).length ? 'late' : 'none', keep, weekly, next: '', split: b.split || {}, splitBefore: b.split || {},
    nav, targets, ruleTrades, everHeld, px, ca: {}, units: [], renames: [], gold, liq: 'LIQUIDCASE', ser: snap.ser || {},
    note: a?.error ? `Today’s list could not be worked out (${a.error}).` : '' }
}

/** A trade as a key that survives a re-import (its id may not): day, side, stock, quantity, price. */
export const txKey = (t) => `${t.day}|${t.type}|${t.sym}|${t.qty}|${t.price}`

/**
 * The account from the app's stock portfolio: { held: { sym: shares }, px: { sym: price }, txs, lastTrade, sym, notes, warns }.
 * A split or bonus of a held stock (rule.units) is added to the count, because the tradebook never shows the new shares,
 * unless a buy at no cost on or after its ex-date shows it was entered by hand.
 */
export function accountFrom(portfolioId, stockHoldings, stockTransactions, rule = {}) {
  const sym = renamer(rule.renames)
  const held0 = {}, px = {}
  ;(stockHoldings || []).filter((h) => portfolioId && h.portfolioId === portfolioId).forEach((h) => {
    const s = sym(h.symbol); if (!s) return
    held0[s] = (held0[s] || 0) + (Number(h.quantity) || 0); if (Number(h.currentPrice) > 0) px[s] = Number(h.currentPrice)
  })
  const txs = (stockTransactions || []).filter((t) => portfolioId && t.portfolioId === portfolioId).map((t) => {
    const type = String(t.type || '').toUpperCase(), qty = Number(t.quantity) || 0, price = Number(t.pricePerShare) || 0
    return { day: isoDay(t.date), type, sym: sym(t.symbol), qty, price, amount: Number(t.totalAmount) || qty * price }
  }).filter((t) => (t.type === 'BUY' || t.type === 'SELL') && t.sym && t.day && t.qty > 0)
  txs.forEach((t) => { t.key = txKey(t) })
  const lastTrade = txs.reduce((x, t) => (t.day > x ? t.day : x), '')
  const held = {}
  Object.entries(held0).forEach(([s, q]) => { if (q > 0) held[s] = Math.floor(q + 1e-9) })
  const notes = [], warns = []
  const evs = {}
  ;(rule.units || []).forEach((e) => { const f = Number(e[2]); if (e[0] && f > 0 && Math.abs(f - 1) > 1e-6) (evs[sym(e[1])] ||= []).push({ day: e[0], f }) })
  Object.entries(evs).forEach(([s, list]) => {
    const tx = txs.filter((t) => t.sym === s).sort((x, y) => (x.day < y.day ? -1 : x.day > y.day ? 1 : 0))
    if (!tx.length) return
    const ev = list.filter((e) => e.day > tx[0].day && !tx.some((t) => t.type === 'BUY' && t.price <= 0.01 && t.day >= e.day))
    if (!ev.length) return
    const items = tx.map((t) => ({ d: t.day, k: 1, t })).concat(ev.map((e) => ({ d: e.day, k: 0, e }))).sort((x, y) => (x.d < y.d ? -1 : x.d > y.d ? 1 : x.k - y.k))
    let raw = 0, adj = 0
    items.forEach((it) => {
      if (it.e) adj = Math.floor((adj / it.e.f) * (1 + 1e-7) + 1e-6)     // the shares held before the ex-date take the factor
      else { const q = it.t.type === 'BUY' ? it.t.qty : -it.t.qty; raw += q; adj += q }
    })
    const h = held[s] || 0
    if (raw > 0 ? h !== raw : h !== 0) { warns.push({ sym: s, day: ev[ev.length - 1].day }); return }   // the app's count does not follow its trades
    const to = Math.max(0, adj)
    if (to !== h) { notes.push({ sym: s, from: h, to, day: ev[ev.length - 1].day }); if (to > 0) held[s] = to; else delete held[s] }
  })
  return { held, px, txs, lastTrade, sym, notes, warns }
}

/** The typed cash as it is kept: { amount, day, at, known: [trade keys of that day], before: [[side, sym, day]], adds: [[at, ₹]] }. */
export function cashState(cfg = {}) {
  const c = cfg.cash
  if (c && typeof c === 'object') return { amount: Number(c.amount) || 0, day: c.day || '', at: Number(c.at) || 0, known: c.known || [], before: c.before || [], adds: c.adds || [] }
  if (typeof c === 'number') return { amount: c, day: cfg.cashDay || '', at: 0, known: [], before: [], adds: [] }   // an older set-up
  return { amount: 0, day: '', at: 0, known: [], before: [], adds: [] }
}

/**
 * Money added to Kite for the rule (below zero: taken out), at any time, orders out or not: it only moves the amount the
 * count starts from, so the trades and the orders already counted stay counted. With nothing counted yet it is the cash.
 *   txs: the account's trades (those of today are in Kite's cash already)
 */
export function addCash(cfg, v, today, now) {
  const c = cashState(cfg)
  if (!c.day || c.day !== today) return { amount: Math.max(0, v), day: today, at: now, adds: [[now, v]] }   // money from an earlier day is not carried over
  return { ...c, amount: c.amount + v, adds: [...c.adds, [now, v]].slice(-30) }
}

/**
 * Sale money still lying in Kite: on the last day with trades (the imported tradebook, else the orders sent that day) more was sold than bought,
 * and nothing has gone out since. The page counts money for one day only, so it asks once whether to use it: without that the
 * other holdings look too big and pieces of them would be sold. → { day, amount } or null. `least`: smaller leftovers are not worth asking about.
 */
export function idleSales(acct, cfg = {}, moneyDay = '', least = MIN_TOPUP) {
  const days = Object.entries(cfg.sent || {}).filter(([, r]) => r && !r.none && (r.batches || []).some((b) => (b.orders || []).length)).map(([d]) => d)
  const day = [acct.lastTrade || '', ...days].sort().pop()
  if (!day || !moneyDay || day >= moneyDay || cfg.idleOff === day) return null
  const tx = (acct.txs || []).filter((t) => t.day === day)
  const net = tx.length ? tx.reduce((x, t) => x + (t.type === 'SELL' ? netSale(t.qty, t.price) : -grossBuy(t.qty, t.price)), 0)
    : (cfg.sent[day]?.batches || []).flatMap((b) => b.orders || []).reduce((x, [side, , qty, limit]) => x + (side === 'SELL' ? netSale(qty, limit) : -grossBuy(qty, limit)), 0)
  return net >= Math.max(MIN_ORDER, least) ? { day, amount: Math.floor(net) } : null
}

/**
 * The account as it stands now: the portfolio, plus the orders sent to Kite that its trades do not show yet (counted as
 * filled until the day's tradebook is imported). The money to invest counts for one trading day only (moneyDay, the
 * day the orders placed now fill): the amount entered for it, plus what that day's sales bring, less what its buys
 * cost (each order at its limit, filled or still out; one the imported tradebook shows did not fill is left out).
 * Money entered for an earlier day is never carried over.
 */
export function effectiveAccount(acct, cfg = {}, listDay = '', moneyDay = '') {
  const held = { ...acct.held }, sym = acct.sym || normSym
  const c = cashState(cfg)
  const typed = c.day && c.day === moneyDay ? c : cashState({})
  let cash = typed.amount
  const pending = [], unfilled = [], openDays = new Set()
  Object.entries(cfg.sent || {}).sort((x, y) => (x[0] < y[0] ? -1 : 1)).forEach(([D, rec]) => {
    if (!rec || rec.none) return
    const after = acct.txs.filter((t) => t.day >= D)
    ;(rec.batches || []).forEach((b) => (b.orders || []).forEach(([side, s0, qty, limit]) => {
      const s = sym(s0)
      const filled = after.some((t) => t.sym === s && t.type === side)               // in the imported tradebook
      if (!filled && after.length) { unfilled.push({ day: D, side, sym: s, qty }); return }   // the day was imported and this did not fill
      if (D === moneyDay) cash += side === 'BUY' ? -grossBuy(qty, limit) : netSale(qty, limit)   // the day's sales pay for its buys
      if (filled) return
      pending.push({ day: D, side, sym: s, qty, limit, at: b.at })
      held[s] = Math.max(0, (held[s] || 0) + (side === 'BUY' ? qty : -qty))
      if (!held[s]) delete held[s]
      if (D < listDay) openDays.add(D)
    }))
  })
  return { held, cash: Math.max(0, Math.floor(cash)), cashRaw: cash, typed, pending, unfilled, openDays: [...openDays].sort() }
}

/**
 * The orders for one account.
 *   rule     ruleBook(...)
 *   account  { held: { sym: whole shares }, cash, px: { sym: price } (for holdings the rule has no price for) }
 *   opts     { limitPct = 2, minTopUp = MIN_TOPUP, minOrder = MIN_ORDER, outOfLine = OUT_OF_LINE, sleeveGap = SLEEVE_GAP,
 *              pending = orders sent to Kite that the app has no trades for yet (no split correction while any are out),
 *              spendAll = money was invested today: all of it goes out, in orders of MIN_ORDER or more, to the holdings
 *              furthest below their share (none of it waits for the next rule trade) }
 * → { value, cash, parts, bookParts, rows, sells, buys, byHand, skipped, foreign, noPrice, sellAmount, buyAmount, cashAfter,
 *     firstDay, largest, mode, sleeve }
 * A row: { sym, kind, rank, w, px, ideal, target, held, gap (₹, + = short), order, skip }.
 * An order: { side, sym, qty, limit, amount, held, after, group, why, kind, rank, isNew }. The groups:
 *   exit   the rule no longer holds it: sold whole                 rule   the rule trades it today
 *   fix    a holding the rule has and the account does not yet (an order that did not fill), one well above its share,
 *          or stocks, gold or the liquid fund more than SLEEVE_GAP from the book's (only on a day the rule does not trade
 *          and no order is out, and only the way that brings it nearer)
 *   topup  spare cash of MIN_TOPUP or more, into the holdings furthest below their share
 * An order is never smaller than MIN_ORDER unless it buys a holding the account does not have or sells one out whole.
 * A stock ranked below KEEP_RANK is never bought on top (the next rebalance sells it): its part waits as cash (soonOut).
 * The money: the cash plus the sales after their charges; each buy with its charges.
 * byHand: orders for a stock with a split or bonus today (the last close is not today's price): its money only.
 */
export function planOrders(rule, account, opts = {}) {
  const limitPct = opts.limitPct ?? 2, minTopUp = opts.minTopUp ?? MIN_TOPUP, minOrder = opts.minOrder ?? MIN_ORDER
  const tol = opts.outOfLine ?? OUT_OF_LINE, gapMax = opts.sleeveGap ?? SLEEVE_GAP
  const held = {}
  Object.entries(account.held || {}).forEach(([s, q]) => { const n = Math.floor(Number(q) || 0); if (n > 0) held[s] = n })
  const cash = Math.max(0, Number(account.cash) || 0)
  const P = (s) => rule.px[s] || account.px?.[s] || 0
  const inRule = new Map(rule.targets.map((t) => [t.sym, t]))
  // holdings the rule never had are not this strategy's: left alone and not counted
  const foreign = Object.keys(held).filter((s) => !inRule.has(s) && !rule.everHeld.has(s)).map((s) => ({ sym: s, qty: held[s] }))
  const mine = Object.keys(held).filter((s) => inRule.has(s) || rule.everHeld.has(s))
  const noPrice = mine.filter((s) => !(P(s) > 0)).concat(rule.targets.filter((t) => !(t.px > 0) && !held[t.sym]).map((t) => t.sym))
  const value = cash + mine.reduce((x, s) => x + held[s] * (P(s) || 0), 0)
  const firstDay = mine.length === 0
  const kindOf = (s) => inRule.get(s)?.kind || (s === rule.gold ? 'gold' : s === rule.liq ? 'liquid' : 'stock')
  // stocks, gold and the liquid fund: the account against the book
  const parts = { stock: 0, gold: 0, liquid: 0 }, bookParts = { stock: 0, gold: 0, liquid: 0 }
  mine.forEach((s) => { parts[kindOf(s)] += held[s] * (P(s) || 0) })
  rule.targets.forEach((t) => { bookParts[t.kind] += t.w })
  // the split of the money already invested (new cash is the top-up's job, not a correction)
  const sleeve = {}, inv = value - cash, bookInv = bookParts.stock + bookParts.gold + bookParts.liquid
  const quiet = !Object.keys(rule.ruleTrades || {}).length && !(opts.pending > 0)    // the rule trades today, or orders are out: not now
  if (!firstDay && quiet && inv > 0 && bookInv > 0) ['stock', 'gold', 'liquid'].forEach((k) => {
    const a = parts[k] / inv, b = bookParts[k] / bookInv
    if (Math.abs(a - b) > gapMax) sleeve[k] = { over: a > b, why: `${KIND_NAME[k]} ${pct0(a)} → ${pct0(b)}` }
  })
  const rows = [], sells = [], wants = [], tops = [], skipped = [], soonOut = []
  const ranked = rule.targets.some((t) => t.kind === 'stock' && t.rank != null)     // ranks known: a stock without one is out of the ranking
  const mk = (side, t, qty, group, why) => ({ side, sym: t.sym, qty, limit: limitPrice(t.px, side, limitPct), held: held[t.sym] || 0, group, why, kind: t.kind, rank: t.rank ?? null,
    isNew: side === 'BUY' && rule.ruleTrades[t.sym]?.side === 'BUY' && !(held[t.sym] > 0) && rule.source === 'ahead' && rule.kind === 'rebalance', ca: rule.ca?.[t.sym] || '',
    ...(rule.ser?.[t.sym] ? { ser: rule.ser[t.sym] } : {}) })      // NSE's group, only when it is not EQ
  const big = (n, p) => n * p >= minOrder
  const sellLim = (t) => limitPrice(t.px, 'SELL', limitPct)

  // 1. what the rule no longer holds goes out whole
  mine.filter((s) => !inRule.has(s)).forEach((s) => {
    const t = { sym: s, px: P(s), kind: kindOf(s), rank: null }
    const row = { sym: s, kind: t.kind, rank: null, w: 0, px: t.px, ideal: 0, target: 0, held: held[s], gap: -held[s] * t.px, order: null, skip: null }
    if (t.px > 0) { row.order = mk('SELL', t, held[s], 'exit', whyText('SELL', rule.ruleTrades[s]?.why, rule, t.kind) || 'the rule no longer holds it'); sells.push(row.order) }
    rows.push(row)
  })
  // 2. each holding of the rule: its share of the money in whole shares
  rule.targets.forEach((t) => {
    const h = held[t.sym] || 0
    if (!(t.px > 0)) { rows.push({ sym: t.sym, kind: t.kind, rank: t.rank, w: t.w, px: 0, ideal: h, target: h, held: h, gap: 0, order: null, skip: { noPrice: true } }); return }
    const ideal = (t.w * value) / t.px, target = Math.floor(ideal + 0.5)
    const row = { sym: t.sym, kind: t.kind, rank: t.rank, w: t.w, px: t.px, ideal, target, held: h, gap: (ideal - h) * t.px, order: null, skip: null }
    const rt = rule.ruleTrades[t.sym], sl = sleeve[t.kind]
    if (h > target) {
      const n = h - target, worth = big(n, sellLim(t))      // a sale is whole, or worth its charges
      if (rt?.side === 'SELL' && (target === 0 || worth)) row.order = mk('SELL', t, n, 'rule', whyText('SELL', rt.why, rule, t.kind))
      else if (sl?.over && worth) row.order = mk('SELL', t, n, 'fix', sl.why)
      else if (h - ideal >= 1 && h - ideal > tol * ideal && worth) row.order = mk('SELL', t, n, 'fix', 'above its share')
      if (row.order) sells.push(row.order)
    } else if (target > h) {
      const o = { t, row, want: target - h, limit: limitPrice(t.px, 'BUY', limitPct), qty: 0 }
      const worth = big(target - h, o.limit)
      if (rt?.side !== 'BUY' && t.kind === 'stock' && (t.rank > (rule.keep || KEEP_RANK) || (ranked && t.rank == null))) { row.skip = { soonOut: true }; if (worth && cash >= minTopUp) soonOut.push({ sym: t.sym, rank: t.rank ?? null }) }   // sold at the next rebalance; listed when spare cash would have gone to it
      else if (rt?.side === 'BUY' && (h === 0 || worth)) wants.push({ ...o, group: 'rule', why: whyText('BUY', rt.why, rule, t.kind) })
      else if (h === 0) wants.push({ ...o, group: firstDay ? 'rule' : 'fix', why: firstDay ? '' : 'not bought yet' })
      else if (sl && !sl.over && worth) wants.push({ ...o, group: 'fix', why: sl.why })
      else tops.push({ ...o, group: 'topup', why: 'spare cash' })
    } else if (target === 0 && h === 0) row.skip = { price: t.px, slot: t.w * value }
    rows.push(row)
  })
  // 3. the money: cash and the sales at their limit prices (the worst case), never more
  const sellNet = sells.reduce((x, o) => x + netSale(o.qty, o.limit), 0)
  let left = fit(wants, cash + sellNet)
  wants.forEach((o) => { if (o.row.held > 0 && o.qty > 0 && !big(o.qty, o.limit)) { left += grossBuy(o.qty, o.limit); o.qty = 0 } })   // cut too small to be worth it
  if (wants.every((o) => o.qty === o.want || (o.row.held > 0 && o.qty === 0)) && left >= minTopUp && tops.length) {
    tops.sort((x, y) => y.row.gap - x.row.gap)
    tops.forEach((o) => {
      let q = Math.min(o.want, Math.floor((left + 1e-6) / grossBuy(1, o.limit)))
      if (!big(q, o.limit)) q = 0          // a top-up too small to be worth its charges waits
      o.qty = q; left -= grossBuy(q, o.limit)
    })
  }
  // money invested today: what is left after the top-ups goes out too, MIN_ORDER at a time, each to the holding then
  // furthest below its share (a stock the next rebalance sells, one without a price or with a split today is left out)
  if (opts.spendAll && left >= minOrder) {
    const plan = new Map(wants.concat(tops).map((o) => [o.t.sym, o]))
    const cands = rule.targets.filter((t) => t.px > 0 && !rule.ca?.[t.sym] && !(t.kind === 'stock' && (t.rank > (rule.keep || KEEP_RANK) || (ranked && t.rank == null))) && rule.ruleTrades[t.sym]?.side !== 'SELL')
    for (let guard = 0; guard < 500 && left >= minOrder; guard++) {
      let best = null
      for (const t of cands) {
        const lim = limitPrice(t.px, 'BUY', limitPct), n = Math.max(1, Math.ceil(minOrder / lim))
        if (grossBuy(n, lim) > left + 1e-6 || !(t.w > 0)) continue
        const ratio = ((held[t.sym] || 0) + (plan.get(t.sym)?.qty || 0)) * t.px / (t.w * value)
        if (!best || ratio < best.ratio) best = { t, n, lim, ratio }
      }
      if (!best) break
      let o = plan.get(best.t.sym)
      if (!o) {
        const row = rows.find((r) => r.sym === best.t.sym)
        o = { t: best.t, row, want: 0, limit: best.lim, qty: 0, group: 'topup', why: 'new money' }; tops.push(o); plan.set(best.t.sym, o)
        if (row.skip && !row.skip.soonOut && !row.skip.noPrice) row.skip = null
      }
      o.qty += best.n; left -= grossBuy(best.n, best.lim)
      if (o.group === 'topup') o.why = 'new money'
    }
  }
  const buys = []
  wants.concat(tops).forEach((o) => { if (o.qty >= 1) { o.row.order = mk('BUY', o.t, o.qty, o.group, o.group === 'topup' && opts.spendAll ? 'new money' : o.why); buys.push(o.row.order) } })
  // a holding of the rule not in the account at all and no money for it today (a buy that did not fill): what it needs
  const missing = firstDay ? [] : wants.filter((o) => o.row.held === 0 && !(o.qty >= 1)).map((o) => ({ sym: o.t.sym, need: r2(grossBuy(o.want, o.limit)) }))
  sells.concat(buys).forEach((o) => { o.amount = r2(o.qty * o.limit); o.after = o.side === 'SELL' ? o.held - o.qty : o.held + o.qty })
  // as the rule lists them: stocks by rank, then gold, then the liquid fund
  const ord = (o) => (o.kind === 'liquid' ? 3e6 : o.kind === 'gold' ? 2e6 : o.rank ?? 1e6)
  const cmp = (x, y) => ord(x) - ord(y) || (x.sym < y.sym ? -1 : 1)
  sells.sort(cmp); buys.sort(cmp); rows.sort(cmp)
  // a split or bonus today: the last close is not today's price, so its order goes by hand, as money
  const byHand = sells.concat(buys).filter((o) => o.ca).map((o) => ({ side: o.side, sym: o.sym, amount: o.amount, why: o.why, note: o.ca, kind: o.kind, rank: o.rank }))
  const S = sells.filter((o) => !o.ca), B = buys.filter((o) => !o.ca)
  const any = S.length + B.length + byHand.length > 0
  rows.forEach((r) => { if (r.skip && !r.skip.noPrice && !r.skip.soonOut) skipped.push({ sym: r.sym, ...r.skip }) })
  const sum = (a) => a.reduce((x, o) => x + o.amount, 0)
  const sAmt = sum(S), bAmt = sum(B)
  const net = (list) => list.reduce((x, o) => x + (o.side === 'SELL' ? netSale(o.qty, o.limit) : -grossBuy(o.qty, o.limit)), 0)
  const handNet = byHand.reduce((x, o) => x + (o.side === 'SELL' ? netSale(1, o.amount) : -grossBuy(1, o.amount)), 0)
  // the largest whole-share difference among the holdings left as they are (under half a share is rounding, not a difference)
  const far = rows.filter((r) => !r.order && !r.skip && r.target !== r.held).sort((x, y) => Math.abs(y.target - y.held) * y.px - Math.abs(x.target - x.held) * x.px)[0]
  const groups = new Set(S.concat(B).map((o) => o.group))
  const fixWhy = new Set(B.filter((o) => o.group === 'fix').map((o) => o.why))
  const mode = !any ? 'none' : firstDay ? 'start' : groups.has('rule') || groups.has('exit') || byHand.length ? 'rule'
    : !S.length && cash >= minTopUp && !fixWhy.has('not bought yet') ? 'topup' : groups.has('fix') ? 'catchup' : 'topup'
  return { value, cash, parts, bookParts, rows, sells: S, buys: B, byHand, skipped, soonOut, missing, foreign, noPrice, sleeve,
    sellAmount: r2(sAmt), buyAmount: r2(bAmt), buyCost: r2(-net(B)), sellNet: r2(net(S)), cashAfter: r2(cash + net(S) + net(B) + handNet), firstDay, largest: far ? { sym: far.sym, value: Math.abs(far.target - far.held) * far.px } : null, mode }
}

/** XIRR of dated cash flows [[iso day, ₹]] (money in below zero, money out or the value now above zero); null if none. */
export function xirr(flows) {
  if (flows.length < 2) return null
  const t0 = Date.parse(flows[0][0] + 'T00:00:00Z')
  const f = (r) => flows.reduce((x, [d, a]) => x + a / (1 + r) ** ((Date.parse(d + 'T00:00:00Z') - t0) / 864e5 / 365), 0)
  let lo = -0.99, hi = 10
  if (f(lo) * f(hi) > 0) return null
  for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (f(lo) * f(m) <= 0) hi = m; else lo = m }
  return (lo + hi) / 2
}

/* ---------- the rule as a fund: its NAV ---------- */

export const NAV_BASE = 10
export const NAV_FROM = '2027-01-04'          // the paper book starts again on this day, together with the real account (book_restart in paper.py)
export const NAV_DIPS = [10, 20, 30]          // % under its top: the levels where extra money can go in, in parts
/** The whole rule as one price, like a mutual fund's NAV: ₹10 on the day its paper book starts, then the book's own return day by day
 *  (time-weighted in the bot, so money added never moves it). Before NAV_FROM it has not started: `trial` is the book running until then. */
export function ruleNav(snap, book = 'H') {
  const b = snap?.books?.[book]
  const rows = (b?.unit_nav || []).filter((r) => r && r[0] && r[1] > 0)
  const last = rows[rows.length - 1]
  if (!last) return { on: false, from: NAV_FROM, trial: null }
  const now = { nav: last[1] * NAV_BASE, day: last[0], start: b.start || rows[0][0], ret: (last[1] - 1) * 100 }
  if (now.start < NAV_FROM) return { on: false, from: NAV_FROM, trial: now }
  const top = rows.reduce((t, r) => (r[1] * NAV_BASE > t.nav ? { nav: r[1] * NAV_BASE, day: r[0] } : t), { nav: NAV_BASE, day: now.start })
  const levels = NAV_DIPS.map((pct) => ({ pct, nav: top.nav * (1 - pct / 100) }))
  const days = (Date.parse(now.day) - Date.parse(now.start)) / 864e5            // a yearly rate (CAGR) only once there is a full year behind it
  return { on: true, ...now, cagr: days >= 365 ? (last[1] ** (365.25 / days) - 1) * 100 : null, top, below: (now.nav / top.nav - 1) * 100, hit: levels.filter((l) => now.nav <= l.nav).pop() || null, next: levels.find((l) => now.nav > l.nav) || null }
}

/**
 * The account's holdings as money, like the Mutual Funds page: each stock's shares (after splits and bonuses), what it
 * cost (average cost: a sale takes out its share of the cost), its value at the last price, and the whole account's
 * invested, value, returns, profit booked on sales and XIRR (the trades as cash flows and the value today).
 *   px: (sym) => last price
 */
export function holdingsView(acct, px, today) {
  const by = {}
  ;[...acct.txs].sort((x, y) => (x.day < y.day ? -1 : x.day > y.day ? 1 : 0)).forEach((t) => {
    const r = by[t.sym] || (by[t.sym] = { qty: 0, cost: 0, booked: 0, first: t.day })
    if (t.type === 'BUY') { r.qty += t.qty; r.cost += t.amount }
    else if (r.qty > 0) { const q = Math.min(t.qty, r.qty), c = (r.cost * q) / r.qty; r.booked += (t.amount * q) / t.qty - c; r.cost -= c; r.qty -= q }
  })
  const rows = Object.entries(acct.held).filter(([, q]) => q > 0).map(([sym, shares]) => {
    const r = by[sym] || { cost: 0, first: '' }, price = px(sym) || 0, value = shares * price
    return { sym, shares, cost: r.cost, avg: shares ? r.cost / shares : 0, price, value, ret: value - r.cost, retPct: r.cost > 0 ? (value / r.cost - 1) * 100 : null, since: r.first }
  })
  const sum = (k) => rows.reduce((x, r) => x + r[k], 0)
  const invested = sum('cost'), value = sum('value'), booked = Object.values(by).reduce((x, r) => x + r.booked, 0)
  const flows = [...acct.txs].sort((x, y) => (x.day < y.day ? -1 : 1)).map((t) => [t.day, t.type === 'BUY' ? -t.amount : t.amount])
  return { rows, invested, value, ret: value - invested, retPct: invested > 0 ? (value / invested - 1) * 100 : null, booked, firstDay: flows[0]?.[0] || '',
    xirr: rows.length && flows.length ? xirr([...flows, [today, value]]) : null }
}

/** Buys that fit the money. Each starts at its whole-share target; while they cost more than the money, one share comes
 *  off the order that is furthest over its part (so a one-share holding is kept as long as anything else can give), and
 *  only when every order is down to one share does the dearest of those go. Returns the money left. */
function fit(wants, money) {
  wants.forEach((o) => { o.qty = o.want })
  const over = (o) => (o.row.held + o.qty) / Math.max(o.row.ideal, 1e-9)
  const each = (o) => grossBuy(1, o.limit)
  let cost = wants.reduce((x, o) => x + o.qty * each(o), 0)
  for (let guard = 0; cost > money + 1e-6 && guard < 2000000; guard++) {
    let pick = null
    for (const o of wants) if (o.qty > 1 && (!pick || over(o) > over(pick))) pick = o
    if (!pick) for (const o of wants) if (o.qty === 1 && (!pick || over(o) > over(pick))) pick = o
    if (!pick) break
    const step = pick.qty > 1 ? Math.max(1, Math.min(pick.qty - 1, Math.floor((cost - money) / each(pick) / wants.length))) : 1   // big orders step down faster
    pick.qty -= step; cost -= step * each(pick)
  }
  return money - cost
}

/** Orders in Kite-sized baskets, sells and buys apart: [{ side, n, of, orders, id }]. */
export function baskets(orders, max = BASKET_MAX) {
  const out = []
  ;['SELL', 'BUY'].forEach((side) => {
    const list = orders.filter((o) => o.side === side), of = Math.ceil(list.length / max)
    for (let i = 0; i < list.length; i += max) {
      const part = list.slice(i, i + max)
      out.push({ side, n: i / max + 1, of, orders: part, id: `${side[0]}|${part.map((o) => `${o.sym}:${o.qty}`).join(',')}` })
    }
  })
  return out
}

/** The name Kite has for an order's stock: a stock NSE moved out of its EQ group carries the group's name behind it (RAYMOND-BE), and an order under
 * the plain name is rejected then. */
export function kiteName(o) { return o.ser && o.ser !== 'EQ' ? `${o.sym}-${o.ser}` : o.sym }

/** The basket as Kite Publisher takes it (https://kite.trade/docs/connect/v3/publisher/). */
export function kiteOrders(orders, variety) {
  return orders.map((o) => ({ variety: variety === 'amo' ? 'amo' : 'regular', tradingsymbol: kiteName(o), exchange: 'NSE', transaction_type: o.side, order_type: 'LIMIT',
    product: 'CNC', quantity: o.qty, price: o.limit, validity: 'DAY', readonly: false, tag: 'cfrule' }))
}

/** Opens Kite in a new tab with the basket filled in. The owner checks it and places the orders there. */
export function openKite(orders, apiKey, variety, doc = document) {
  const form = doc.createElement('form')
  form.method = 'post'; form.action = KITE_BASKET_URL; form.target = '_blank'; form.style.display = 'none'
  const add = (k, v) => { const i = doc.createElement('input'); i.type = 'hidden'; i.name = k; i.value = v; form.appendChild(i) }
  add('api_key', apiKey); add('data', JSON.stringify(kiteOrders(orders, variety)))
  doc.body.appendChild(form); form.submit(); form.remove()
}

/** The next trading day from an India date (weekends skipped; NSE holidays are not known here). */
export function nextWeekday(day) {
  const d = new Date(day + 'T00:00:00Z')
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}
