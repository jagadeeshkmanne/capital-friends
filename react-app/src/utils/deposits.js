// Fixed and recurring deposits, worked out from their terms: the amount, the rate, the two dates, and what happens to the
// interest. Added to the deposit (cumulative: every month, quarter, half year or year) or paid to the bank account
// (non-cumulative). From these come the value on any day, the interest of each financial year, what comes back at maturity and
// the yearly return. The server has the same sums (gas-webapp/Deposits.js): the email report shows the same value.
// The way banks publish it (Canara, Bandhan, HDFC Bank's methods): whole quarters compound, the odd days earn simple interest on the
// actual days (366 in a leap year), deposits up to six months earn simple interest, a monthly payout is the quarter's interest
// discounted, a recurring deposit is M = R[(1+i)^n - 1] / [1 - (1+i)^(-1/3)]. An amount typed from the bank's receipt wins (banks
// round, and count odd days, differently).
import { isHeld } from './held.js'

const parse = (raw) => { try { let d = raw || {}; if (typeof d === 'string') d = JSON.parse(d); if (typeof d === 'string') d = JSON.parse(d); return d && typeof d === 'object' ? d : {} } catch { return {} } }
const num = (v) => Number(v) || 0, two = (n) => String(n).padStart(2, '0')
export const TIMES = { Monthly: 12, Quarterly: 4, 'Half-yearly': 2, Yearly: 1 }
export const isRd = (type) => /recurring|^rd$/i.test(String(type || ''))
export const isDepositType = (type) => /^(fixed deposit|fd|recurring deposit|rd|sweep-?in fd)$/i.test(String(type || '').trim())

/** '2026-02-10' from a date, '10/02/2026' or '2026-02-10T…'; '' when it is none */
export function ymd(v) {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? '' : `${v.getFullYear()}-${two(v.getMonth() + 1)}-${two(v.getDate())}`
  const t = String(v || '').trim(), a = /^(\d{4})-(\d{2})-(\d{2})/.exec(t), b = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(t)
  return a ? `${a[1]}-${a[2]}-${a[3]}` : b ? `${b[3]}-${two(b[2])}-${two(b[1])}` : ''
}
const parts = (d) => d.split('-').map(Number), serial = (d) => { const [y, m, k] = parts(d); return Math.round(Date.UTC(y, m - 1, k) / 864e5) }
const days = (a, b) => serial(b) - serial(a)
/** the same day of the month, so many months later (31 January + 1 month: 28 February) */
export function plusMonths(d, n) { const [y, m, k] = parts(d), t = y * 12 + m - 1 + n, Y = Math.floor(t / 12), M = (t % 12) + 1, last = new Date(Date.UTC(Y, M, 0)).getUTCDate(); return `${Y}-${two(M)}-${two(Math.min(k, last))}` }
/** whole months from one day to another */
export function monthsTo(a, b) { const [y1, m1] = parts(a), [y2, m2] = parts(b); let n = (y2 - y1) * 12 + m2 - m1; while (n > 0 && plusMonths(a, n) > b) n--; return n }

/** the part of a year between two days, by actual days: a leap year's have 366 */
function yearPart(a, b) {
  let s = 0
  for (let y = Number(a.slice(0, 4)); y <= Number(b.slice(0, 4)); y++) { const from = a > `${y}-01-01` ? a : `${y}-01-01`, to = b < `${y + 1}-01-01` ? b : `${y + 1}-01-01`; if (to > from) s += days(from, to) / (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 366 : 365) }
  return s
}

/** the terms kept with an entry */
export function termsOf(i) {
  const d = parse(i?.dynamicFields), rd = isRd(i?.investmentType)
  return {
    rd, amount: rd ? num(d.monthlyContribution) : num(i?.investedAmount), rate: num(d.interestRate), start: ymd(d.startDate), end: ymd(d.maturityDate),
    paidOut: !rd && d.interestTo === 'bank', added: rd || d.interestTo === 'deposit', every: TIMES[d.interestEvery] ? d.interestEvery : 'Quarterly', atEnd: num(d.maturityAmount), eachTyped: num(d.interestEach), byHand: d.valueByHand === true,
  }
}
const PAID = { Monthly: 'monthly', Quarterly: 'quarterly', 'Half-yearly': 'half-yearly', Yearly: 'yearly' }
/** 'cumulative', 'paid monthly' */
export const kindWord = (t) => (t.paidOut ? `paid ${PAID[t.every]}` : 'cumulative')
const WORDS = { Monthly: 'every month', Quarterly: 'every quarter', 'Half-yearly': 'every six months', Yearly: 'every year' }
/** 'added every quarter', 'paid every month' */
export const everyWord = (t) => (t.rd ? 'added every quarter' : `${t.paidOut ? 'paid' : 'added'} ${WORDS[t.every]}`)
/** what is still missing before it can be worked out: ['rate', 'start', 'end', 'amount', 'interest'] */
export const missingOf = (t) => [!(t.amount > 0) && 'amount', !(t.rate > 0) && 'rate', !t.start && 'start', !(t.end && t.end > t.start) && 'end', !t.paidOut && !t.added && 'interest'].filter(Boolean)

/** one amount left to grow from a day to another: whole periods compound, the odd days earn simple interest */
function grow(p, t, from, to) {
  const m = TIMES[t.every], r = t.rate / 100, step = 12 / m
  if (to <= from) return p
  if (t.end <= plusMonths(t.start, 6)) return p * (1 + r * yearPart(from, to))     // up to six months banks pay simple interest
  const k = Math.floor(monthsTo(from, to) / step)
  return p * Math.pow(1 + r / m, k) * (1 + r * yearPart(plusMonths(from, k * step), to))
}
/** how many instalments a recurring deposit has: its months (a maturity date typed a day or two early is the same month) */
const instalments = (t) => Math.max(1, monthsTo(t.start, new Date((serial(t.end) + 3) * 864e5).toISOString().slice(0, 10)))
/** a recurring deposit: every instalment paid by that day, each grown at the quarterly rate for its own months. The months are
 *  counted from the first instalment, so one paid on the 30th for the 31st is not a day older */
function growRd(t, to, n) {
  const whole = to >= t.end ? n : Math.min(n, monthsTo(t.start, to)), part = to >= t.end ? 0 : days(plusMonths(t.start, whole), to) / 30.4375
  let v = 0
  for (let k = 0; k < n && plusMonths(t.start, k) <= to; k++) v += t.amount * Math.pow(1 + t.rate / 400, (whole - k + part) / 3)
  return v
}

/** the deposit worked out for a day: { ok, value, putIn, earned, received, atEnd, total, yearly, … } or { ok: false, missing } */
export function depositOn(i, on = new Date()) {
  const t = termsOf(i), missing = missingOf(t), day = ymd(on)
  if (missing.length) return { ok: false, t, missing }
  const n = t.rd ? instalments(t) : 0, end = t.end, m = TIMES[t.every], r = t.rate / 100
  const calcEnd = t.rd ? growRd(t, end, n) : t.paidOut ? t.amount : grow(t.amount, t, t.start, end), all = t.rd ? t.amount * n : t.amount
  // the receipt's own maturity amount: the interest is spread in the same shape
  const k = !t.paidOut && t.atEnd > all && calcEnd > all ? (t.atEnd - all) / (calcEnd - all) : 1
  const put = (d) => { if (d < t.start) return 0; if (!t.rd) return t.amount; let c = 0; while (c < n && plusMonths(t.start, c) <= d) c++; return t.amount * c }
  const pays = t.paidOut ? Math.floor(monthsTo(t.start, end) / (12 / m)) : 0, each = t.paidOut ? t.eachTyped || t.amount * payRate(t) : 0
  const paidBy = (d) => { let c = 0; while (c < pays && plusMonths(t.start, (c + 1) * (12 / m)) <= d) c++; return c }
  const valueOn = (x) => {
    const d = x > end ? end : x, p = put(d)
    if (d < t.start) return 0
    if (t.paidOut) { const c = paidBy(d); return d >= end ? t.amount : t.amount + t.amount * r * yearPart(plusMonths(t.start, c * (12 / m)), d) }   // the interest since it was last paid out
    const v = p + ((t.rd ? growRd(t, d, n) : grow(t.amount, t, t.start, d)) - p) * k
    return t.rd ? v : Math.min(v, all + (calcEnd - all) * k)      // a 184-day half year counts a day too many on its last day
  }
  // the last payout brings the odd days too
  const tail = t.paidOut ? t.amount * r * yearPart(plusMonths(t.start, pays * (12 / m)), end) : 0, receivedBy = (d) => (t.paidOut ? paidBy(d) * each + (d >= end ? tail : 0) : 0)
  const value = valueOn(day), putIn = put(day > end ? end : day), received = receivedBy(day), atEnd = t.paidOut ? t.amount : t.atEnd > all ? t.atEnd : calcEnd, total = atEnd - all + receivedBy(end)
  // each financial year (April to March): the interest it brings, paid out or not. That is what is taxed
  const years = []
  for (let y = Number(t.start.slice(0, 4)) - (t.start.slice(5) < '04-01' ? 1 : 0); `${y}-04-01` <= end; y++) {
    const a = `${y}-03-31` < t.start ? t.start : `${y}-03-31`, b = `${y + 1}-03-31` > end ? end : `${y + 1}-03-31`, first = `${y}-03-31` < t.start
    const v0 = first ? 0 : valueOn(a), v1 = valueOn(b), p0 = first ? 0 : put(a), p1 = put(b), c0 = first ? 0 : receivedBy(a), c1 = receivedBy(b)
    years.push({ fy: y, interest: v1 - v0 - (p1 - p0) + (c1 - c0), put: p1 - p0, value: v1, done: b < day, now: a <= day && day <= b })
  }
  const next = t.paidOut && day < end ? { on: paidBy(day) < pays ? plusMonths(t.start, (paidBy(day) + 1) * (12 / m)) : end, amount: paidBy(day) < pays ? each : tail } : t.rd && day < end && put(day) < all ? { on: plusMonths(t.start, put(day) / t.amount), amount: t.amount } : null
  return {
    ok: true, t, value, putIn, received, earned: value - putIn + received, atEnd, total, all, each, n, nPaid: t.rd ? Math.round(putIn / t.amount) : 0, years, next, started: day >= t.start, matured: day >= end, daysLeft: days(day, end), part: Math.min(1, Math.max(0, days(t.start, day) / days(t.start, end))),
    // what 100 becomes in a year when the interest stays in: the figure that compares one deposit with another
    yearly: yearlyOf(t, k, all, atEnd, end, each),
  }
}
/** what each payout is of the deposit: a month's is the quarter's, discounted (6% a year: 5.97% ÷ 12) */
function payRate(t) { const R = t.rate / 1200; return t.every === 'Monthly' ? t.rate / 400 / ((1 + R) ** 2 + (1 + R) + 1) : t.rate / 100 / TIMES[t.every] }
function yearlyOf(t, k, all, atEnd, end, each) {
  const T = yearPart(t.start, end)
  if (t.paidOut) return Math.pow(1 + each / t.amount, TIMES[t.every]) - 1
  if (!t.rd) return T >= 1 ? Math.pow(atEnd / all, 1 / T) - 1 : (atEnd / all - 1) / T
  if (k === 1) return Math.pow(1 + t.rate / 400, 4) - 1
  // the receipt's amount for a recurring deposit: the rate that brings the instalments to it
  let lo = 0, hi = 0.5
  const n = instalments(t)
  for (let q = 0; q < 60; q++) { const mid = (lo + hi) / 2; let v = 0; for (let j = 0; j < n; j++) v += t.amount * Math.pow(1 + mid, (n - j) / 12); if (v > atEnd) hi = mid; else lo = mid }
  return lo
}

/** the value follows its terms by itself (nothing to type every month) */
export const worksItself = (i) => isDepositType(i?.investmentType) && isHeld(i) && !termsOf(i).byHand && missingOf(termsOf(i)).length === 0
/** the list with each deposit at today's value (and a recurring deposit's instalments so far), as the pages, net worth and goals use it */
export function withDepositsToday(list, now = new Date()) {
  if (!Array.isArray(list) || !list.some(worksItself)) return list
  return list.map((i) => {
    if (!worksItself(i)) return i
    const d = depositOn(i, now)
    return d.started ? { ...i, currentValue: Math.round(d.value), ...(d.t.rd ? { investedAmount: Math.round(d.putIn) } : {}) } : i
  })
}
