// PPF: an account's balance worked out from its deposits, the way the bank or the post office does it. Interest is earned
// every month on the lowest balance between the close of the 5th and the end of the month, at the government's rate, and is
// added on 31 March. From the opening date come the lock-in, the day it matures and its 5-year extensions.
// Rules: Public Provident Fund Scheme, 2019. Tests: ppf.test.js (and 4,000 accounts against a separate calculation).
// No React here: the server's copy (server/deposits.js) runs the same code.
import { readPaid, paidReturn, goingTo, addPaid } from './payments.js'

/** The government's rate from that month on, % a year. It is set every quarter: add a line when it changes. */
export const PPF_RATES = [['1986-04', 12], ['2000-01', 11], ['2001-03', 9.5], ['2002-03', 9], ['2003-03', 8], ['2011-12', 8.6], ['2012-04', 8.8], ['2013-04', 8.7], ['2016-04', 8.1], ['2016-10', 8], ['2017-04', 7.9], ['2017-07', 7.8],
  ['2018-01', 7.6], ['2018-10', 8], ['2019-07', 7.9], ['2020-04', 7.1]]
export const PPF_MAX = 150000, PPF_MIN = 500   // a financial year (April to March); the maximum is this since 2014-15
/** the rate of a month. own: rates the family typed, each from a month on ([['2027-04', 7.5]]): one holds until a newer one, theirs or the government's */
export const rateOn = (month, own = []) => { let r = PPF_RATES[0][1], at = ''; for (const [from, x] of PPF_RATES) if (from <= month) { r = x; at = from } for (const [from, x] of own) if (from <= month && from >= at) { r = x; at = from } return r }
/** the typed rates as kept on the account, in order; anything that is not a month and a rate is left out */
export const ratesOf = (raw) => (Array.isArray(raw) ? raw : []).map((x) => [String(x?.[0] || ''), Number(x?.[1])]).filter(([m, r]) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m) && r > 0 && r <= 20).sort((a, b) => (a[0] < b[0] ? -1 : 1))
/** one more typed rate from that month on, in place of the one typed for it before; none kept that says what is known without it */
export function addRate(own, from, rate) { const rest = ratesOf(own).filter(([m]) => m !== from), all = ratesOf([...rest, [from, rate]]); return all.filter(([m, r]) => rateOn(m, all.filter((x) => x[0] !== m)) !== r) }
/** the first month of the quarter a day is in: the government sets the rate for a quarter at a time */
export const quarterOf = (d) => `${d.slice(0, 4)}-${two(Math.floor((Number(d.slice(5, 7)) - 1) / 3) * 3 + 1)}`

const two = (n) => String(n).padStart(2, '0'), num = (v) => Number(v) || 0
const ymd = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
/** a date as the sheet or a form writes it (2012-06-15, 15/06/2012), as 2012-06-15; '' when it is not one */
export function isoDay(v) {
  const t = String(v || '').trim(), m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(t), y = /^(\d{4})-(\d{2})-(\d{2})/.exec(t)
  return m ? `${m[3]}-${two(m[2])}-${two(m[1])}` : y ? y[0] : ''
}
/** the financial year a day falls in, by its first year: 31 March 2026 is in 2025 (2025-26) */
export const fyOf = (d) => { const [y, m] = d.split('-').map(Number); return m >= 4 ? y : y - 1 }
export const fyText = (y) => `${y}-${two((y + 1) % 100)}`
export const yearEnd = (fy) => `${fy + 1}-03-31`
/** 15 years after the end of the year it was opened in: opened in June 2012, on 1 April 2028 */
export const maturesOn = (opened) => `${fyOf(opened) + 16}-04-01`
/** part of the money can be taken out after 5 years from the end of the year it was opened in */
export const partFrom = (opened) => `${fyOf(opened) + 6}-04-01`

const dynOf = (i) => { try { let d = i?.dynamicFields || {}; if (typeof d === 'string') d = JSON.parse(d); if (typeof d === 'string') d = JSON.parse(d); return d && typeof d === 'object' ? d : {} } catch { return {} } }
export const isPpfType = (type) => /^ppf\b|public provident/i.test(String(type || '').trim())

/** what is known of an account: { opened, base: { fy, v, put } or null, paid: [{ d, a }], bank: { 2024: 45312 }, extended, going }
 *  base: the passbook's balance on a 31 March (fy: the year that ended), to start from without every old deposit.
 *  going: a deposit that goes on by itself; its payments up to today are in paid (until it matures, unless it goes on with deposits) */
export function termsOf(i, now = new Date()) {
  const d = dynOf(i), b = d.base, opened = isoDay(d.openedOn), g = goingTo(d.going, now), stop = opened && d.extended !== 'with' ? maturesOn(opened) : '9999', base = b && num(b.v) > 0 && Number.isInteger(Number(b.fy)) ? { fy: Number(b.fy), v: num(b.v), put: num(b.put) } : null
  return { opened, base, paid: addPaid(readPaid(d), g.paid.filter((x) => x.d < stop)).filter((x) => !base || x.d > yearEnd(base.fy)), going: g.going && g.going.next < stop ? g.going : null, bank: d.bankInterest && typeof d.bankInterest === 'object' ? d.bankInterest : {}, rates: ratesOf(d.rates),
    extended: d.extended === 'with' || d.extended === 'without' ? d.extended : '', monthly: num(d.monthlyContribution) }
}

/** The balance month by month through one financial year. open: on 1 April; rows: its deposits (+) and withdrawals (−); until:
 *  the last day to count. A month's interest is earned at its end. { interest, months, bal (without this year's interest) } */
function yearOf(fy, open, rows, until, own) {
  let interest = 0, months = 0, k = 0, bal = open
  for (let q = 0; q < 12; q++) {
    const y = q < 9 ? fy : fy + 1, m = ((q + 3) % 12) + 1, key = `${y}-${two(m)}`, end = `${key}-${two(new Date(y, m, 0).getDate())}`
    while (k < rows.length && rows[k].d <= `${key}-05`) bal += rows[k++].a
    let low = bal
    while (k < rows.length && rows[k].d <= end) { bal += rows[k++].a; low = Math.min(low, bal) }
    if (end > until) continue
    interest += (Math.max(0, low) * rateOn(key, own)) / 1200; months += 1
  }
  return { interest, months, bal }
}

/**
 * An account on a day. { ok: false, missing: ['opened', 'money'] } until both are known, else:
 *   value     the balance with this year's interest so far; book: as in the passbook (without it); soFar: that interest
 *   put       what was put in, less what was taken out; null when the starting balance came without it
 *   years     [{ fy, open, put, out, interest, bank (the bank's own figure is used), close, now, short (less than ₹500), over }]
 *   matures, partFrom, matured, daysLeft; block: { n, from, to } after it matured (5 years each); next: the day to act on
 *   thisYear  { put, left, min } against the ₹1.5 lakh and the ₹500 of the year
 *   take      { amount, say, from, needs }: what can be taken out now
 *   loan      what can be borrowed against it now, between its 3rd and 6th year
 *   xirr, since: the yearly return, and from when when it is not from the start
 *   part      how much of the time to its maturity (or of these 5 years) has passed, 0 to 1
 *   rate      today's, % a year
 *   ahead     { each, atEnd, rate }: what it comes to on the day it matures (or its 5 years end) if each year goes on like the last one
 */
export function ppfOn(i, now = new Date()) {
  const t = termsOf(i, now), today = ymd(now), missing = [...(t.opened && t.opened <= today ? [] : ['opened']), ...(t.base || t.paid.some((x) => x.d <= today) ? [] : ['money'])]
  if (missing.length) return { ok: false, missing, t }
  const paid = t.paid.filter((x) => x.d <= today), thisFy = fyOf(today), fy0 = fyOf(t.opened), years = []
  let open = t.base ? t.base.v : 0
  for (let fy = t.base ? t.base.fy + 1 : Math.min(fy0, fyOf(paid[0].d)); fy <= thisFy; fy++) {
    const rows = paid.filter((x) => fyOf(x.d) === fy), done = yearEnd(fy) <= today, w = yearOf(fy, open, rows, today, t.rates), own = num(t.bank[fy])
    const interest = done ? (own > 0 ? own : Math.round(w.interest + 4e-8)) : w.interest, put = rows.reduce((s, x) => s + Math.max(0, x.a), 0), out = rows.reduce((s, x) => s + Math.max(0, -x.a), 0)
    years.push({ fy, open, put, out, interest, worked: Math.round(w.interest + 4e-8), bank: done && own > 0, months: w.months, close: w.bal + (done ? interest : 0), now: !done, over: fy >= 2014 && put > PPF_MAX })
    open = w.bal + (done ? interest : 0)
  }
  const last = years[years.length - 1] || null, live = !!last?.now, soFar = live ? last.interest : 0, book = last ? last.close : t.base.v, value = book + soFar
  const end = maturesOn(t.opened), part = partFrom(t.opened), matured = end <= today, endFy = fy0 + 16, nextFy = `${thisFy + 1}-04-01`
  const n = matured ? Math.floor((thisFy - endFy) / 5) + 1 : 0, block = matured ? { n, from: `${endFy + 5 * (n - 1)}-04-01`, to: `${endFy + 5 * n}-04-01` } : null, next = matured ? block.to : end
  // less than ₹500 in a year stops the account until it is paid (after it matured: only when it goes on with deposits)
  for (const y of years) y.short = !y.now && y.fy >= fy0 && (y.fy < endFy || t.extended === 'with') && y.put < PPF_MIN
  const nowRow = years.find((y) => y.fy === thisFy) || { put: 0, out: 0 }, taken = nowRow.out > 0
  // the balance at the end of a year, where it is known
  const closeOf = (fy) => (t.base && fy === t.base.fy ? t.base.v : years.find((y) => y.fy === fy && !y.now)?.close ?? null)
  let take
  if (!matured && today < part) take = { amount: 0, from: part, say: 'early' }
  else if (matured && !t.extended) take = { amount: Math.floor(book), say: 'all' }
  else if (taken) take = { amount: 0, from: nextFy, say: 'taken' }
  else if (matured && t.extended === 'without') take = { amount: Math.floor(book), say: 'any' }
  else if (matured) {
    const at = endFy + 5 * (n - 1) - 1, start = closeOf(at), used = paid.filter((x) => x.a < 0 && x.d >= block.from).reduce((s, x) => s - x.a, 0)
    take = start != null ? { amount: Math.max(0, Math.floor(Math.min(start * 0.6 - used, book))), say: 'sixty' } : { amount: null, say: 'sixty', needs: at }
  } else {
    const a = closeOf(thisFy - 4), b = closeOf(thisFy - 1)
    take = a != null && b != null ? { amount: Math.floor(Math.min(a, b) / 2), say: 'half' } : { amount: null, say: 'half', needs: a == null ? thisFy - 4 : thisFy - 1 }
  }
  const lend = thisFy >= fy0 + 2 && thisFy <= fy0 + 5 ? closeOf(thisFy - 2) : null, sum = paid.reduce((s, x) => s + x.a, 0), put = t.base && !(t.base.put > 0) ? null : (t.base?.put || 0) + sum
  // the last full year's deposits (or this year's), and how much of that year's interest they earned by their dates
  const lastPut = [...years].reverse().find((y) => !y.now && y.put > 0) || years.find((y) => y.put > 0), each = matured && t.extended !== 'with' ? 0 : t.going ? (t.going.a * 12) / t.going.every : lastPut?.put || t.monthly * 12
  const earns = (d) => { const [, m, k] = d.split('-').map(Number); return (12 - ((m + 8) % 12) - (k > 5 ? 1 : 0)) / 12 }
  const mine = lastPut ? paid.filter((x) => x.a > 0 && fyOf(x.d) === lastPut.fy) : [], weight = mine.length ? mine.reduce((s, x) => s + x.a * earns(x.d), 0) / mine.reduce((s, x) => s + x.a, 0) : 6.5 / 12
  const rate = rateOn(today.slice(0, 7), t.rates), later = rateOn('9999-12', t.rates), r = later / 100   // today's, and the last one known: for the years to come
  const share = (a, b) => Math.min(1, Math.max(0, (Date.parse(today) - Date.parse(a)) / (Date.parse(b) - Date.parse(a))))   // of the time between two days
  let atEnd = value
  if (live) for (let q = last.months; q < 12; q++) atEnd += (book * rateOn(`${q < 9 ? thisFy : thisFy + 1}-${two(((q + 3) % 12) + 1)}`, t.rates)) / 1200
  for (let fy = thisFy + 1; fy < fyOf(next); fy++) atEnd = atEnd * (1 + r) + each * (1 + r * weight)
  return {
    ok: true, missing: [], t, value, book, soFar, put, earned: put == null ? value - t.base.v - sum : value - put, years, rate,
    opened: t.opened, matures: end, partFrom: part, matured, block, next, daysLeft: Math.round((Date.parse(next) - Date.parse(today)) / 864e5), part: share(matured ? block.from : t.opened, next),
    // the form to go on with deposits is taken for one year after it matures
    formBy: matured && !t.extended && thisFy === endFy ? yearEnd(endFy) : '',
    thisYear: { fy: thisFy, put: nowRow.put, left: Math.max(0, PPF_MAX - nowRow.put), min: nowRow.put >= PPF_MIN, closed: matured && t.extended !== 'with' }, take, loan: lend != null ? Math.floor(lend / 4) : 0,
    ahead: { each, atEnd: Math.round(atEnd), rate: later }, xirr: paidReturn(t.base ? [{ d: yearEnd(t.base.fy), a: t.base.v }, ...paid] : paid, value, now), since: t.base ? yearEnd(t.base.fy) : '',
  }
}

const worksItself = (i) => isPpfType(i?.investmentType) && (!i.status || i.status === 'Active')
/** the investments with each PPF at its balance of today, and the day it matures (or its 5 years end) beside it */
export function withPpfToday(list, now = new Date()) {
  if (!Array.isArray(list) || !list.some(worksItself)) return list
  return list.map((i) => {
    const p = worksItself(i) ? ppfOn(i, now) : null
    if (!p?.ok) return i
    const d = { ...dynOf(i), maturityDate: p.next }
    return { ...i, currentValue: Math.round(p.value), ...(p.put > 0 ? { investedAmount: Math.round(p.put) } : {}), dynamicFields: typeof i.dynamicFields === 'string' ? JSON.stringify(d) : d }
  })
}
