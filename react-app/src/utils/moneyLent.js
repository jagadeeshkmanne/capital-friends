// Money lent to family or friends: an Other Investment of the type "Money lent". The person enters what was given,
// when, the interest and how it comes back; the app works out the rest, every day, so nobody does the maths:
//   interest so far, the amount owed today, when the next money is due and how late it is.
// Hand loans charge simple interest. "₹2 per ₹100 a month" (24% a year) counts whole months and the days over them
// as part of a month, the way it is counted by hand; "% a year" counts days. Money received pays the interest that
// is due first, then the amount given. Its extra details are kept in the investment's Dynamic Fields:
//   { relation, phone, givenOn, mode, rateKind: 'none' | 'year' | 'month', rate,
//     backKind: 'once' | 'monthly' | 'open', dueDate, monthly, firstDue, received: [{ date, amount }] }
// The amount given is its Invested amount; what is owed today is its Current value (kept up to date by the app).
// It counts in net worth, but never in goals or Need money: it comes back only when they pay.

export const LENT = 'Money lent'
export const LENT_CATEGORY = 'Lent'
export const LENT_STATUSES = ['Active', 'Repaid', 'Written off']
export const MODES = ['Bank transfer', 'UPI', 'Cash', 'Cheque']
const DAY = 864e5
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0)

export const isLent = (i) => /^money lent$/i.test(String(i?.investmentType || '').trim())

/** a date from the form (yyyy-mm-dd), the sheet (dd/mm/yyyy) or a Date, at midnight; null when there is none */
export function toDay(v) {
  if (!v) return null
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : new Date(v.getFullYear(), v.getMonth(), v.getDate())
  const s = String(v).trim()
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return new Date(+m[1], +m[2] - 1, +m[3])
  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/)
  if (m) return new Date(+m[3], +m[2] - 1, +m[1])
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate())
}
/** yyyy-mm-dd, as the form and the sheet keep dates */
export const dayText = (d) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '')
/** the same day n months later (31 Jan + 1 month = 28 or 29 Feb) */
export function addMonths(d, n) {
  const y = d.getFullYear(), m = d.getMonth() + n
  const last = new Date(y, m + 1, 0).getDate()
  return new Date(y, m, Math.min(d.getDate(), last))
}
/** months from a to b: whole months, and the days over them as part of a month (30 days) */
export function monthsBetween(a, b) {
  if (!a || !b || b <= a) return 0
  let whole = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth())
  if (addMonths(a, whole) > b) whole -= 1
  const rest = Math.round((b - addMonths(a, whole)) / DAY)
  return whole + rest / 30
}
const daysBetween = (a, b) => (a && b && b > a ? Math.round((b - a) / DAY) : 0)

/** its details as kept in Dynamic Fields (an object, a JSON string, or JSON inside JSON on older rows) */
export function lentDyn(i) {
  let d = i?.dynamicFields || {}
  try { if (typeof d === 'string') d = JSON.parse(d); if (typeof d === 'string') d = JSON.parse(d) } catch { d = {} }
  d = d && typeof d === 'object' ? d : {}
  const received = (Array.isArray(d.received) ? d.received : []).map((p) => ({ date: dayText(toDay(p?.date)), amount: num(p?.amount) }))
    .filter((p) => p.date && p.amount > 0)
  return { ...d, rateKind: ['year', 'month'].includes(d.rateKind) ? d.rateKind : 'none', rate: num(d.rate),
    backKind: ['once', 'monthly'].includes(d.backKind) ? d.backKind : 'open', monthly: num(d.monthly), received }
}

/** % a year: "₹2 per ₹100 a month" is 24% a year */
export const yearRate = (kind, rate) => (kind === 'month' ? num(rate) * 12 : kind === 'year' ? num(rate) : 0)
/** the interest in words: "No interest", "12% a year", "₹2 per ₹100 a month (24% a year)" */
export function rateText(kind, rate, long = true) {
  const r = num(rate)
  if (kind === 'month' && r > 0) return long ? `₹${trim(r)} per ₹100 a month (${trim(r * 12)}% a year)` : `${trim(r * 12)}% a year`
  if (kind === 'year' && r > 0) return `${trim(r)}% a year`
  return 'No interest'
}
const trim = (v) => String(Math.round(v * 100) / 100)

/**
 * What it stands at on a day.
 * @returns { given, givenOn, rate (% a year), interest (earned so far, paid or not), interestDue (not paid yet), left (of
 *   the amount given), received (so far), owed, closed ('Repaid' | 'Written off' | ''), plan ('once' | 'monthly' | 'open'),
 *   due (the date the next money is due, or null), late (days past it, 0 when not late), soon (due in 0-7 days),
 *   monthly, missed (monthly payments not made by now) }
 */
export function lentNow(i, now = new Date()) {
  const d = lentDyn(i), today = toDay(now)
  const given = Math.max(0, num(i?.investedAmount))
  const givenOn = toDay(d.givenOn)
  const r = yearRate(d.rateKind, d.rate) / 100
  // the interest on an amount between two days: by months for "₹ per ₹100 a month", by days for "% a year"
  const grow = (p, a, b) => (!givenOn || !(r > 0) ? 0 : d.rateKind === 'month' ? p * (r / 12) * monthsBetween(a, b) : p * r * (daysBetween(a, b) / 365))
  const pays = d.received.map((p) => ({ date: toDay(p.date), amount: p.amount })).filter((p) => p.date <= today).sort((a, b) => a.date - b.date)
  let left = given, due = 0, earned = 0, at = givenOn || today
  for (const p of pays) {
    const upTo = p.date > at ? p.date : at
    const add = grow(left, at, upTo)
    due += add; earned += add; at = upTo
    const toInterest = Math.min(p.amount, due)
    due -= toInterest
    left = Math.max(0, left - (p.amount - toInterest))
  }
  const add = grow(left, at, today > at ? today : at)
  due += add; earned += add
  const received = pays.reduce((t, p) => t + p.amount, 0)
  const status = String(i?.status || 'Active')
  const closed = status === 'Repaid' || status === 'Written off' ? status : ''
  const owed = closed ? 0 : Math.max(0, Math.round(left + due))
  let next = null, missed = 0
  if (!closed && owed > 0) {
    if (d.backKind === 'once') next = toDay(d.dueDate)
    else if (d.backKind === 'monthly' && d.monthly > 0) {
      const first = toDay(d.firstDue) || (givenOn ? addMonths(givenOn, 1) : null)
      if (first) {
        const paidFor = Math.floor((received + 0.5) / d.monthly)   // whole monthly payments made so far
        next = addMonths(first, paidFor)
        let k = paidFor
        while (k < paidFor + 600 && addMonths(first, k) < today) { missed += 1; k += 1 }
      }
    }
  }
  const late = next && next < today ? daysBetween(next, today) : 0
  const ahead = next && next >= today ? daysBetween(today, next) : null
  return { given, givenOn, rate: yearRate(d.rateKind, d.rate), rateKind: d.rateKind, interest: Math.round(earned), interestDue: Math.round(due),
    left: Math.round(left), received, owed, closed, plan: d.backKind, due: next, late, soon: ahead != null && ahead <= 7, inDays: ahead,
    monthly: d.monthly, missed, dyn: d }
}

/** The list as the app shows it: every Money lent still lent has what is owed today as its Current value. */
export function withLentToday(list, now = new Date()) {
  if (!Array.isArray(list) || !list.some(isLent)) return list
  return list.map((i) => {
    if (!isLent(i)) return i
    const s = lentNow(i, now)
    return s.closed ? { ...i, currentValue: 0 } : { ...i, currentValue: s.owed }
  })
}

/** Money received back: the investment's new Dynamic Fields, Current value and Status (Repaid once nothing is owed) */
export function afterReceiving(i, { date, amount }, now = new Date()) {
  const d = lentDyn(i)
  const received = [...d.received, { date: dayText(toDay(date) || toDay(now)), amount: Math.round(num(amount)) }]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  const dyn = { ...d, received }
  const s = lentNow({ ...i, status: 'Active', dynamicFields: dyn }, now)
  return { dynamicFields: dyn, currentValue: s.owed, status: s.owed <= 0 ? 'Repaid' : 'Active', owed: s.owed }
}

/** an amount in full, as it is asked for and paid back: ₹2,25,067 */
export const rupees = (v) => `₹${Math.round(Number(v) || 0).toLocaleString('en-IN')}`
/** a date as people read it: 10 Mar 2027 */
export const dateText = (d) => (d ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '')

/** when the next money is due, in words, and how it should look: { text, tone: 'late' | 'soon' | 'due' | 'open' | 'done' } */
export function dueText(s, inr = rupees) {
  if (s.closed === 'Repaid') return { text: 'Fully repaid', tone: 'done' }
  if (s.closed) return { text: 'Written off', tone: 'done' }
  if (!(s.owed > 0)) return { text: 'Nothing owed', tone: 'done' }
  const monthly = s.plan === 'monthly' && s.monthly > 0 ? `${inr(s.monthly)} a month · ` : ''
  if (!s.due) return { text: s.plan === 'monthly' ? `${inr(s.monthly)} a month` : 'No fixed date', tone: 'open' }
  if (s.late > 0) return { text: `${monthly}${s.missed > 1 ? `${s.missed} payments late` : `${s.late} day${s.late === 1 ? '' : 's'} late`}`, tone: 'late' }
  if (s.inDays === 0) return { text: `${monthly}due today`, tone: 'soon' }
  if (s.soon) return { text: `${monthly}due in ${s.inDays} day${s.inDays === 1 ? '' : 's'}`, tone: 'soon' }
  return { text: `${monthly}${s.plan === 'monthly' ? 'next' : 'due'} ${dateText(s.due)}`, tone: 'due' }
}

// ── Money borrowed from family or friends: a loan of the type "From family or friend", the other way round ──
// No EMI or bank: the person enters what was borrowed, when, the interest and how it is paid back; what is still owed
// is worked out every day the same way. Its details are in the loan's Dynamic Fields, with the amount borrowed (amount);
// its Outstanding is what is owed today; payments made are kept as received.
export const FAMILY_LOAN = 'From family or friend'
export const isFamilyLoan = (l) => /^from family or friend$/i.test(String(l?.liabilityType || '').trim())
/** a loan's name in lists: its type ("Home Loan"), or "Loan from Uncle Mohan" for money borrowed from family or friends */
export const loanLabel = (l) => (isFamilyLoan(l) ? `Loan from ${String(l?.lenderName || '').trim() || 'family'}` : (l?.liabilityType || 'Loan'))
/** a family loan as money lent the other way: { investedAmount, status, dynamicFields } */
const asLent = (l) => { const d = lentDyn(l); return { investedAmount: Number(d.amount) || 0, status: l?.status === 'Closed' || l?.status === 'Inactive' ? 'Repaid' : 'Active', dynamicFields: d } }
/** what is owed on it today (lentNow's answer: owed, interest, due, late...) */
export const loanNow = (l, now = new Date()) => lentNow(asLent(l), now)
/** The loans as the app shows them: a family loan's Outstanding is what is owed today */
export function withFamilyLoansToday(list, now = new Date()) {
  if (!Array.isArray(list) || !list.some(isFamilyLoan)) return list
  return list.map((l) => (isFamilyLoan(l) && l.status === 'Active' ? { ...l, outstandingBalance: loanNow(l, now).owed } : l))
}
/** A payment made: the loan's new Dynamic Fields, Outstanding and Status (Closed once nothing is owed) */
export function afterPaying(l, { date, amount }, now = new Date()) {
  const r = afterReceiving(asLent(l), { date, amount }, now)
  return { dynamicFields: r.dynamicFields, outstandingBalance: r.owed, status: r.owed <= 0 ? 'Closed' : 'Active', owed: r.owed }
}
