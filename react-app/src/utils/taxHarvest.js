// Tax harvesting (/tax-harvesting). Gain from equity funds and Indian shares held over a year is free of tax up to ₹1.25 lakh
// for each person in each financial year; what is not used by 31 March is lost. Selling units that carry that much gain and
// buying the same again books the gain free of tax: the units then cost today's price, and that gain is never taxed later.
// Also here: the gains booked this year and the tax on them, and a loss that would cut that tax.
//   • The oldest units are sold first (FIFO), in each portfolio by itself, as fund houses and the depository do.
//   • Long term: sold later than the same day a year after the purchase.
//   • Only funds taxed as equity and Indian shares. Funds of funds, gold, overseas and debt funds are taxed another way.
//   • Only holdings whose purchase dates are known, and whose purchases add up to what is held, and no fund that takes no new lump sum (marked in
//     Mutual Funds > Fund house stops): it could not be bought back.
//   • Someone under 18 has no free amount of their own: the gain is added to the income of a parent.
//   • What is picked: the holdings that need the smallest sale for that gain, all of them compared together. One more holding only when it makes
//     the sale at least ₹1 lakh smaller (EXTRA). Or the ones the person ticks (chosenPlan).
//   • Bought before February 2018: the gain until 31 January 2018 is not taxed (section 90(7)). A fund's price of that day is
//     known (fmv); a share's is not, so such a share is left out.
// Rules of FY 2026-27: 12.5% long term, 20% short term, 4% cess; losses are set off before the free amount. An estimate:
// sales outside the app, surcharge and clubbing between spouses are not known to it. Tests: taxHarvest.test.js.
import { LTCG_FREE, LTCG_RATE, STCG_RATE } from './familyTax.js'
import { parseDate } from './mfMetrics.js'

export const FREE = LTCG_FREE, CESS = 1.04
/** part of the free amount that the plan leaves unused: the price moves until the sale is done */
export const KEEP = 0.03
const MIN = 2000           // a gain (₹) below this is not worth two orders
const DAY = 864e5, num = (v) => Number(v) || 0, sum = (xs, f) => xs.reduce((s, x) => s + f(x), 0)
const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const plusYears = (d, n) => new Date(d.getFullYear() + n, d.getMonth(), d.getDate())

/** the financial year of a day: { from, to, name: '2026-27', days: left, today included } */
export function yearOf(now) {
  const y = now.getFullYear() - (now.getMonth() < 3 ? 1 : 0), to = new Date(y + 1, 2, 31)
  return { from: new Date(y, 3, 1), to, name: `${y}-${String(y + 1).slice(2)}`, days: Math.round((to - day(now)) / DAY) + 1 }
}
/** is it a long-term gain when something bought then is sold on that day? */
export const isLong = (bought, on, years = 1) => day(on) > plusYears(day(bought), years)

const OLD = new Date(2018, 1, 1)
/** what a unit counts as its cost when it is sold at `price`: for one bought before February 2018 the higher of what was paid and
 *  its price of 31 January 2018 (fmv), which counts up to the sale price only */
export const costOn = (l, price, fmv) => (l.d < OLD && fmv > 0 ? Math.max(l.p, Math.min(fmv, price)) : l.p)

/**
 * The purchases of one holding, oldest first, and what its sales took from them.
 * rows: [{ d: Date, u: units, p: price for one, sell, sure: the date is known }]
 * → { lots: [{ d, u, p, sure }] still held, sales: [{ d, u, p, amount, long, short, sure, old: from before February 2018, its price of then not known }] }
 */
export function bookOf(rows, fmv = 0) {
  const lots = [], sales = []
  for (const t of [...rows].filter((r) => r.d && r.u > 0).sort((a, b) => day(a.d) - day(b.d) || (a.sell ? 1 : 0) - (b.sell ? 1 : 0))) {
    if (!t.sell) { lots.push({ d: t.d, u: t.u, p: t.p, sure: t.sure !== false }); continue }
    const s = { d: t.d, u: t.u, p: t.p, amount: t.u * t.p, long: 0, short: 0, sure: true }; let left = t.u
    while (left > 1e-6 && lots.length) {
      const l = lots[0], k = Math.min(left, l.u); s[isLong(l.d, t.d) ? 'long' : 'short'] += k * (t.p - costOn(l, t.p, fmv)); s.sure = s.sure && l.sure; if (l.d < OLD && !(fmv > 0)) s.old = true
      l.u -= k; left -= k; if (l.u <= 1e-6) lots.shift()
    }
    if (left > Math.max(1e-3, t.u * 0.005)) s.sure = false   // sold more than the purchases here explain
    sales.push(s)
  }
  return { lots, sales }
}

/** gains booked (long, short) → the tax on them, and how much more long-term gain is still free */
export function taxOf({ long = 0, short = 0 }) {
  let l = long, s = short; if (s < 0) { l += s; s = 0 }   // a short-term loss is also set off against long-term gain, a long-term loss only against long-term gain
  const over = Math.max(0, l - FREE)
  return { tax: (over * LTCG_RATE + s * STCG_RATE) * CESS, over, shortTaxed: s, used: Math.min(FREE, Math.max(0, l)), room: Math.max(0, FREE - l) }
}

/** the first units of a holding, oldest first: what selling them brings. → { amount, long, short, from, to } */
function cut(p, units) {
  const o = { units, amount: units * p.price, long: 0, short: 0, from: null, to: null }; let left = units
  for (const l of p.lots) { if (left <= 1e-9) break; const k = Math.min(left, l.u); o[isLong(l.d, p.now) ? 'long' : 'short'] += k * (p.price - costOn(l, p.price, p.fmv)); o.from ||= l.d; o.to = l.d; left -= k }
  return o
}
const whole = (p, u) => (p.kind === 'share' ? Math.floor(u + 1e-9) : Math.floor(u * 1000 + 1e-6) / 1000)
/** ₹ that selling and buying back costs: STT and stamp duty; for shares also the exchange's and the depository's charges */
const costOf = (p, amount) => (p.kind === 'share' ? amount * 0.0023 + 20 : amount * 0.00006)

/** the units of a holding, from its oldest, that bring `need` of long-term gain, or the most it can give */
function reach(p, need) {
  let u = 0, g = 0, best = null
  for (const l of p.lots) {
    if (!isLong(l.d, p.now) || (p.lock && !isLong(l.d, p.now, p.lock)) || !l.sure) break
    const per = p.price - costOn(l, p.price, p.fmv)
    if (per > 0 && g + per * l.u >= need - 1e-6) { const c = cut(p, whole(p, u + (need - g) / per)); return { ...c, full: true } }
    u += l.u; g += per * l.u; if (!best || g > best.g) best = { u, g }
  }
  return best && best.g > 0 ? { ...cut(p, whole(p, best.u)), full: false } : null
}

const line = (x) => ({ ...x.r, p: x.p, gain: x.r.long, cost: costOf(x.p, x.r.amount), all: x.r.units >= x.p.units * 0.999 })
const planOf = (rows, room, others = []) => {
  const gain = sum(rows, (r) => r.gain)
  return { rows, others, gain, amount: sum(rows, (r) => r.amount), cost: sum(rows, (r) => r.cost), later: gain * LTCG_RATE * CESS, left: Math.max(0, room - gain), short: Math.max(0, room * (1 - KEEP) - gain) }
}
/** one more holding in the plan has to make the sale this much (₹) smaller: each one is a sale and a purchase more to do */
export const EXTRA = 100000
/** a holding's purchases that count, oldest first, added up: each point where the gain is higher than ever before, as { g, a: gain and amount until
 *  there, g0, a0: the same where that purchase starts } */
function ends(p) {
  const e = []; let g = 0, a = 0, top = 0
  for (const l of p.lots) { if (!isLong(l.d, p.now) || (p.lock && !isLong(l.d, p.now, p.lock)) || !l.sure) break; const g0 = g, a0 = a; g += l.u * (p.price - costOn(l, p.price, p.fmv)); a += l.u * p.price; if (g > top + 1e-6) { e.push({ g, a, g0, a0 }); top = g } }
  return e
}
/** the amount to sell for a gain of g */
function priceOf(e, g) {
  if (g <= 1e-6) return 0
  let lo = 0, hi = e.length; while (lo < hi) { const m = (lo + hi) >> 1; if (e[m].g >= g - 1e-6) hi = m; else lo = m + 1 }
  const x = e[lo]; return x ? x.a0 + (x.a - x.a0) * Math.min(1, (g - x.g0) / (x.g - x.g0)) : Infinity
}
/** This gain from all of these holdings together with the smallest sale: { s: the amount, g: [gain of each] }, or null. Up to three: every split where all
 *  but one stop at the end of a purchase, as the best one does. More: in blocks, the ones with the most gain for a rupee sold first */
function split(of, goal) {
  let best = null
  if (of.length <= 3) {
    for (let last = 0; last < of.length; last++) {
      const go = (i, left, s, g) => {
        if (best && s >= best.s) return
        if (i === last) return go(i + 1, left, s, [...g, 0])
        if (i >= of.length) { const t = s + priceOf(of[last].e, left); if (t < (best ? best.s - 1e-6 : Infinity)) best = { s: t, g: g.map((x, k) => (k === last ? left : x)) }; return }
        go(i + 1, left, s, [...g, 0]); for (const x of of[i].e) { if (x.g > left + 1e-6) break; go(i + 1, Math.max(0, left - x.g), s + x.a, [...g, x.g]) }
      }
      go(0, goal, 0, [])
    }
    return best
  }
  const g = of.map(() => 0), blocks = of.flatMap(({ e }, i) => { const out = []; let k = 0, was = { g: 0, a: 0 }; while (k < e.length) { let top = null; for (let n = k; n < e.length; n++) { const r = (e[n].g - was.g) / (e[n].a - was.a); if (!top || r > top.r) top = { r, n } } out.push({ i, r: top.r, g: e[top.n].g - was.g }); was = e[top.n]; k = top.n + 1 } return out }).sort((x, y) => y.r - x.r)
  let left = goal; for (const x of blocks) { if (x.g >= left) break; g[x.i] += x.g; left -= x.g }
  const last = of.map((x, i) => ({ i, s: priceOf(x.e, g[i] + left) - priceOf(x.e, g[i]) })).sort((x, y) => x.s - y.s)[0]; if (!(last.s < Infinity)) return null
  g[last.i] += left; return { s: sum(of.map((x, i) => priceOf(x.e, g[i])), (x) => x), g }
}
/** The holdings that bring this gain with the smallest sale, where each one counts as ₹1 lakh more. null: they do not have that much together. A rest
 *  below ₹2,000 is let go */
function cheapest(list, goal) {
  const all = list.map((x) => ({ ...x, e: ends(x.p) })); let best = null
  const score = (of) => { const most = sum(of, (x) => x.most), r = of.length && most >= goal - MIN ? split(of, Math.min(goal, most)) : null; if (!r || !(r.s < Infinity)) return null; const at = of.map((x, i) => ({ x, g: r.g[i] })).filter((y) => y.g > 1); return { at, s: r.s + EXTRA * at.length } }
  const offer = (c) => { if (c && (!best || c.s < best.s - 1e-6)) best = c; return c }, n = all.length, few = n <= 7
  for (let i = 0; i < n; i++) { offer(score([all[i]])); for (let k = i + 1; k < n; k++) { offer(score([all[i], all[k]])); if (few) for (let m = k + 1; m < n; m++) offer(score([all[i], all[k], all[m]])) } }
  // more than that: from the smallest sale of all of them together, leave out one at a time
  for (let c = n > 3 ? offer(score(all)) : null; c && c.at.length > 2;) { const of = c.at.map((y) => y.x); c = offer(of.map((x) => score(of.filter((y) => y !== x))).filter(Boolean).sort((a, b) => a.s - b.s)[0]) }
  return best && best.at.length <= ROWS ? best.at.map((y) => ({ p: y.x.p, r: reach(y.x.p, y.g >= y.x.most - 1e-6 ? Infinity : y.g) })) : null
}
const ROWS = 5
/** What to sell and buy back for one person: the smallest sale that fills the free amount, with few holdings, funds before shares.
 *  others: when one holding is enough, each other one that would do as well, the smallest sale first; alone: the smallest sale with one holding only */
export function gainPlan(list, room) {
  const goal = room * (1 - KEEP), of = (kind) => usable(list).filter((x) => x.p.kind === kind), kinds = [of('fund'), of('share')], rows = []; let left = goal
  for (const can of kinds) {
    if (left < MIN || rows.length >= ROWS) break
    const pick = cheapest(can, left)
    if (pick && pick.length + rows.length <= ROWS) {
      const one = rows.length ? [] : can.map(({ p }) => ({ p, r: reach(p, left) })).filter((x) => x.r?.full).sort((a, b) => a.r.amount - b.r.amount), more = pick.map(line).sort((a, b) => b.gain - a.gain)
      return { ...planOf([...rows, ...more], room, pick.length === 1 ? one.filter((x) => x.p !== pick[0].p).map(line) : []), alone: one.length ? one[0].r.amount : 0 }
    }
    // together they do not have enough: the biggest ones, all they can give
    for (const x of can) if (x.most >= MIN && rows.length < ROWS && left >= MIN) { const r = reach(x.p, left); rows.push(line({ p: x.p, r })); left -= r.long }
  }
  return { ...planOf(rows, room), alone: 0 }
}

/** every holding with gain that can be taken free of tax, and the most it can give: the biggest first */
export const usable = (list) => list.filter((p) => !p.why).map((p) => ({ p, most: reach(p, Infinity)?.long || 0 })).filter((x) => x.most > 0).sort((a, b) => b.most - a.most)

/** The same with the holdings the person ticked (keys): each gives a part of the free amount, in proportion to the gain it has. What one cannot give
 *  (shares are sold whole) goes to the next */
export function chosenPlan(list, room, keys) {
  const of = usable(list).filter((x) => keys.includes(x.p.key)).reverse(), rows = []; let left = room * (1 - KEEP), all = sum(of, (x) => x.most)
  for (const { p, most } of of) {
    const r = left > 0 && all > 0 ? reach(p, all <= left ? Infinity : (left * most) / all) : null; all -= most
    if (r && r.units > 0 && r.long > 0) { rows.push(line({ p, r })); left -= r.long }
  }
  return planOf(rows.reverse(), room)
}

/** A loss that cuts the tax on this year's gains: the holdings whose oldest units are at a loss, the biggest cut first */
export function lossPlan(list, booked) {
  let at = { long: booked.long, short: booked.short }, tax = taxOf(at).tax; const first = tax, rows = []
  let pool = list.filter((p) => !p.stop && (!p.why || p.why === 'young'))
  while (tax > 100 && pool.length && rows.length < 4) {
    const of = pool.map((p) => {
      let u = 0, g = 0, best = null
      for (const l of p.lots) { if (!l.sure || (p.lock && !isLong(l.d, p.now, p.lock))) break; u += l.u; g += l.u * (p.price - costOn(l, p.price, p.fmv)); if (g < 0 && (!best || g < best.g)) best = { u, g } }
      if (!best) return null
      const would = (n) => { const c = cut(p, whole(p, n)); return { ...c, left: taxOf({ long: at.long + c.long, short: at.short + c.short }).tax } }
      let c = would(best.u); if (!(tax - c.left > 100)) return null
      // no more than is needed: the fewest units that bring the tax down as far
      let lo = 0, hi = best.u; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (would(m).left <= c.left + 1) hi = m; else lo = m } c = would(Math.min(best.u, p.kind === 'share' ? Math.ceil(hi) : hi * 1.001))
      const young = p.kind === 'fund' && c.to && !isLong(c.to, p.now)
      return { ...c, p, loss: -(c.long + c.short), saves: tax - c.left, cost: costOf(p, c.amount), exit: young }
    }).filter(Boolean).filter((x) => x.saves > x.cost * 2)
    if (!of.length) break
    const x = of.sort((a, b) => b.saves - a.saves)[0]; rows.push(x); at = { long: at.long + x.long, short: at.short + x.short }; tax = x.left; pool = pool.filter((p) => p !== x.p)
  }
  return { rows, tax: first, after: tax, saves: first - tax }
}

/**
 * people: [{ id, name, kid: under 18, so the gain counts with a parent's }]; items: [{ key, who, kind: 'fund' | 'share', code, name, where, units, price, tax: 'equity' | 'other' | 'unknown', lock: years,
 *   fmv: its price on 31 January 2018 (only for purchases before that), stop: the fund takes no new lump sum, so it could not be bought back, rows }]
 * (also holdings sold out by now: units 0); more: { [person]: { long, short } } gains booked outside the app.
 * → { year, people: [{ id, name, booked: { long, short, rows, more, … }, plan, can: what the person can choose from, loss, out }] }; totalOf(people) adds them up
 */
export function harvest({ people, items, more = {}, now = new Date() }) {
  const year = yearOf(now), by = new Map(people.map((p) => [p.id, { id: p.id, name: p.name, kid: !!p.kid, list: [], sold: [] }]))
  for (const i of items) {
    const o = by.get(i.who); if (!o) continue
    const { lots, sales } = bookOf(i.rows, i.fmv), held = sum(lots, (l) => l.u)
    for (const s of sales) if (s.d >= year.from && day(s.d) <= day(now)) o.sold.push({ ...s, i })
    if (!(i.units > 0 && i.price > 0)) continue
    const p = { ...i, lots, now }, gain = sum(lots, (l) => l.u * (i.price - l.p)), old = lots.filter((l) => isLong(l.d, now) && !(i.lock && !isLong(l.d, now, i.lock)))
    // why it is not used, the first that fits
    p.why = i.tax !== 'equity' ? i.tax : lots.length && lots.every((l) => !l.sure) ? 'dates' : Math.abs(held - i.units) > Math.max(0.01, i.units * 0.005) ? 'units' : !lots[0]?.sure ? 'dates' : lots[0].d < OLD && !(i.fmv > 0) ? 'old'
      : !old.length || lots[0] !== old[0] ? (i.lock && isLong(lots[0].d, now) ? 'locked' : 'young') : i.stop ? 'stop' : null
    p.gain = gain; p.taxed = sum(lots, (l) => l.u * (i.price - costOn(l, i.price, i.fmv))); o.list.push(p)
  }
  const out = [...by.values()].filter((o) => o.list.length || o.sold.length || more[o.id]).map((o) => {
    const eq = o.sold.filter((s) => s.i.tax === 'equity'), m = more[o.id] || {}, long = sum(eq, (s) => s.long) + num(m.long), short = sum(eq, (s) => s.short) + num(m.short), t = o.kid ? { ...taxOf({ long: 0, short: 0 }), room: 0, tax: 0 } : taxOf({ long, short })
    const plan = gainPlan(o.list, t.room), used = new Set(plan.rows.map((r) => r.p.key))
    return {
      id: o.id, name: o.name, kid: o.kid, plan, can: o.kid ? [] : usable(o.list), loss: lossPlan(o.list, o.kid ? { long: 0, short: 0 } : { long, short }),
      booked: { ...t, long, short, more: m, rows: eq.sort((a, b) => b.d - a.d), other: o.sold.filter((s) => s.i.tax !== 'equity').sort((a, b) => b.d - a.d), sure: eq.every((s) => s.sure) },
      // not in the plan, with the reason; 'enough' when the plan did not need it
      out: o.list.filter((p) => !used.has(p.key)).map((p) => ({ p, why: o.kid ? 'kid' : p.why || (p.taxed > 0.5 ? 'enough' : p.gain > 0 ? 'before' : 'loss') })).sort((a, b) => b.p.units * b.p.price - a.p.units * a.p.price),
    }
  })
  return { year, people: out }
}
export const totalOf = (people) => ({ room: sum(people, (o) => o.booked.room), gain: sum(people, (o) => o.plan.gain), later: sum(people, (o) => o.plan.later), tax: sum(people, (o) => o.booked.tax), saves: sum(people, (o) => o.loss.saves) })

// shares from abroad, by the fund's name (when what it holds is not known)
const ABROAD = /nasdaq|s ?& ?p ?500|\bu\.?s\.?\b|america|global|world|overseas|international|china|japan|europe|taiwan|asean|hang ?seng|emerging markets|fang/i
/** is a fund taxed as an equity fund (65% or more in Indian shares)? kind: fundKind.kindOf's, held: what it holds (heldOf) or null */
export function fundTax(kind, held = null, name = '') {
  const sub = kind?.sub, home = held ? held.equity - held.abroad : null
  if (!kind || !kind.known) return 'unknown'
  if (sub === 'Fund of Funds' || sub === 'Overseas' || kind.type === 'Debt' || kind.type === 'Gold & silver') return 'other'
  if (kind.type === 'Equity') {
    if (home == null) return ABROAD.test(name) ? 'other' : 'equity'
    return home >= (/^(Index|ETF|Retirement|Children's|Life Cycle|)$/.test(sub) ? 65 : 45) ? 'equity' : 'other'   // an equity scheme of AMFI's list may hold a part abroad and in cash
  }
  // these keep 65% or more in shares with the hedged part, which the published split does not show as shares
  if (/^(Arbitrage|Equity Savings|Aggressive Hybrid|Balanced Advantage)$/.test(sub)) return 'equity'
  if (/^(Conservative|Balanced) Hybrid$/.test(sub)) return 'other'
  return home != null && home >= 65 ? 'equity' : 'unknown'
}
/** a share or ETF of the Stocks pages: gold, silver, bond, liquid and overseas ETFs are not taxed as equity */
export const shareTax = (code, name = '') => (/^(?!NSE:|BOM:|BSE:)[A-Z]+:/i.test(String(code || '')) || (/etf|bees|fund/i.test(`${code} ${name}`) && /gold|silver|liquid|gilt|bond|g-?sec|sdl|money market|nasdaq|s&p|hang ?seng|fang|us tech|china|japan|mon100|mafang|masptop/i.test(`${code} ${name}`)) ? 'other' : 'equity')
/** mutual fund transactions as rows for bookOf; one added with its average price has no real purchase dates */
export const fundRows = (txns) => (txns || []).map((t) => { const u = num(t.units), p = num(t.price) || (u ? num(t.totalAmount ?? t.amount) / u : 0), sell = String(t.type || '').toUpperCase() !== 'BUY'; return { d: parseDate(t.date), u, p, sell, sure: String(t.transactionType || '').toUpperCase() !== 'INITIAL' } })
/** share transactions as rows; brokerage is part of the cost. noDate: the ones without a real purchase date (stockReturns.undated) */
export const shareRows = (txns, noDate = new Set()) => (txns || []).map((t) => { const u = num(t.quantity), net = num(t.netAmount) || num(t.totalAmount); return { d: parseDate(t.date), u, p: u && net ? net / u : num(t.pricePerShare), sell: String(t.type || '').toUpperCase() === 'SELL', sure: !noDate.has(t) } })
