// What a family's savings must pay once work stops, in today's money. Every line of Income & expenses counts for as long
// as it lasts: what has no end (groceries, medical, health cover; rent, a pension) for life; what ends (school fees until
// 2032, an EMI until 2031, the other parent's salary until they retire) only until then.
//
// A retirement goal keeps what it was made from in its extras (utils/goalExtras.js), as goal.retPay:
//   spend  ₹ a month the home spends for life      inc  ₹ a month that keeps coming for life (rent, pension)
//   some   [{ name, amount, end }] lines that end later: amount below 0 is income, end = year × 12 + month (0-11)
// Its "monthly expenses" in the sheet are what savings pay for life: spend − inc, never below 0.
// Plain JS (no React): the goals engine also runs on the server (gas-webapp/GoalsEngine.js).
import { getSWR } from './retirementSwr.js'
import { retPayOf } from './goalExtras.js'

const num = (v) => Number(v) || 0
const YEAR_MS = 365.25 * 864e5
const WORK = new Set(['salary', 'business', 'freelance'])   // income from someone's work (budget.js EARNED)
export const monthIndex = (d) => d.getFullYear() * 12 + d.getMonth()
const yearEnd = (y) => y * 12 + 11                           // "until 2032" runs through December 2032
const perMonth = (r) => (r.per === 'year' ? num(r.amount) / 12 : num(r.amount))
const to100 = (v) => Math.round(v / 100) * 100

/** What savings pay in month m (today's money): spending less the income that still comes, never below 0 */
export const payAt = ({ spend = 0, inc = 0, some = [] }, m) => Math.max(0, num(spend) - num(inc) + (some || []).reduce((t, x) => t + (x.end >= m ? num(x.amount) : 0), 0))
/** ... and every month for life, once every line with an end has ended */
export const payForLife = ({ spend = 0, inc = 0 }) => Math.max(0, num(spend) - num(inc))
/** ₹ the lines that end later add, in all, to what savings must pay from month m0 on (below 0: they take off) */
export function extraOf(p, m0) {
  const last = Math.max(-1, ...(p?.some || []).map((x) => x.end)), life = payForLife(p || {})
  let t = 0
  for (let m = m0; m <= Math.min(last, m0 + 720); m++) t += payAt(p, m) - life
  return Math.round(t)
}

/**
 * @param budget  utils/budgetModel.js: { b, auto, by (each person's retirement year), gone }
 * @param from    the day work stops (a past day: from today)
 * @param who     the member who stops working ('' = nobody in particular: every "until I retire" line ends then)
 * @returns { spend, inc, incNames, some, pay, now, extra, typed }  pay: a month for life · now: in the first month ·
 *          typed: the part of `spend` the family wrote down itself (without insurance premiums and EMIs)
 */
export function retireNeed({ b, auto, by, gone } = {}, { from, who = '' } = {}, now = new Date()) {
  const day = from ? new Date(from) : now
  const m0 = monthIndex(day > now ? day : now)
  // the month a line ends: Infinity = for life, -1 = it has ended by the time this person retires
  const endOf = (r) => {
    // work never pays for life: a salary marked "always" ends when its person retires
    const till = WORK.has(r.kind) && !/^\d{4}$/.test(String(r.till || '')) ? 'retire' : r.till
    if (till === 'retire') return who && r.member && r.member !== who && by?.[r.member] ? yearEnd(by[r.member]) : -1
    return /^\d{4}$/.test(String(till || '')) ? yearEnd(+till) : Infinity
  }
  const lines = []
  for (const r of b?.expenses || []) if (!gone?.(r)) lines.push({ name: r.name || 'Other', amount: perMonth(r), end: endOf(r), typed: true })
  for (const r of auto || []) {
    if (r.group === 'emi') lines.push({ name: /emi$|^loan from/i.test(r.name) ? r.name : `${r.name} EMI`, amount: num(r.month), end: r.endMonth ?? Infinity })
    else if (r.group === 'premium') lines.push({ name: r.name, amount: num(r.month), end: num(r.after) > 0 ? Infinity : -1 })   // term cover stops with work
  }
  // interest and dividends are left out: that money comes from the same savings, so it would be counted twice
  for (const r of b?.income || []) if (!gone?.(r) && r.kind !== 'interest') lines.push({ name: r.name || 'Income', amount: -perMonth(r), end: endOf(r) })
  const life = lines.filter((x) => x.end === Infinity)
  const spend = to100(life.reduce((t, x) => t + Math.max(0, x.amount), 0)), inc = to100(life.reduce((t, x) => t + Math.max(0, -x.amount), 0))
  const some = lines.filter((x) => x.end !== Infinity && x.end >= m0 && Math.abs(x.amount) >= 1).map((x) => ({ name: x.name, amount: Math.round(x.amount), end: x.end })).sort((x, y) => x.end - y.end)
  const p = { spend, inc, some }
  return { ...p, typed: to100(life.reduce((t, x) => t + (x.typed ? x.amount : 0), 0)), incNames: life.filter((x) => x.amount < 0).map((x) => x.name), pay: payForLife(p), now: payAt(p, m0), extra: extraOf(p, m0) }
}

/** The retirement goal's amount: 12 × what savings pay for life ÷ the safe withdrawal rate, plus the lines that end
 *  later for the months they last, all grown with inflation to the retirement date (today, once retired). */
export function retirementTarget({ spend, inc = 0, some = [], retirementAge, rate, inflation = 0.06, targetDate }, now = new Date()) {
  const day = targetDate ? new Date(targetDate) : now
  const years = Math.max(0, (day - now) / YEAR_MS), p = { spend, inc, some }
  const today = Math.max(0, (12 * payForLife(p)) / (rate || getSWR(retirementAge).rate) + extraOf(p, monthIndex(day > now ? day : now)))
  return { today, target: Math.round(today * Math.pow(1 + num(inflation), years)), years }
}

/** The safe withdrawal rate a saved retirement goal was made with: by its retirement age, or (goals saved before the sheet
 *  kept the age) read back from its own monthly expenses and amount */
export function rateOf(goal) {
  if (num(goal?.retirementAge) > 0) return getSWR(goal.retirementAge).rate
  const monthly = num(goal?.monthlyExpenses), target = num(goal?.targetAmount)
  const day = new Date(goal?.targetDate), asOf = new Date(goal?.expenseAsOf || goal?.createdDate)
  if (monthly > 0 && target > 0 && !goal?.retPay?.some?.length && !isNaN(day) && !isNaN(asOf)) {
    const r = (12 * monthly * Math.pow(1 + num(goal.expectedInflation), Math.max(0, (day - asOf) / YEAR_MS))) / target
    if (r >= 0.028 && r <= 0.065) return r
  }
  return getSWR(60).rate
}

/**
 * A retirement goal that plans for all of the home's spending although rent or a pension pays part of it, or that counts
 * what ends later (an EMI, school fees) for life or not at all: the same goal with Income & expenses counted.
 * null: nothing to ask (already counted, "Leave it out" chosen, or a number of the family's own).
 * @param extras   the goal's saved extras (goalExtras.js)   @param incUsed  rent / pension another retirement goal counts
 * @returns { spend, inc, incNames, some, pay, now, extra, target, was: { pay, target } }  target 0: rent pays for all of it
 */
export function goalWithIncome(goal, extras, budget, { incUsed = 0 } = {}, now = new Date()) {
  if (goal?.goalType !== 'Retirement' || goal.isActive === false || extras?.noInc || !budget?.started || !(budget.b?.expenses || []).length) return null
  const saved = retPayOf(goal, extras)
  if (saved && (saved.inc > 0 || saved.some.length)) return null
  const need = retireNeed(budget, { from: goal.targetDate, who: goal.familyMemberId || '' }, now)
  const base = saved ? saved.spend : num(goal.monthlyExpenses), inc = Math.max(0, need.inc - incUsed)
  // a goal set well below what the home spends (premiums aside: they are often forgotten) has the rent taken off already,
  // or is the family's own number
  if (!(need.spend > 0) || base < 0.9 * (need.typed || need.spend)) return null
  const withLater = need.spend + need.some.reduce((t, x) => t + Math.max(0, x.amount), 0), own = base > 1.1 * withLater
  const p = { spend: own ? Math.round(base) : need.spend, inc, some: own ? [] : need.some }
  const day = new Date(goal.targetDate), m0 = monthIndex(day > now ? day : now), extra = extraOf(p, m0), pay = payForLife(p)
  if (inc < 500 && Math.abs(extra) < 25000) return null
  const target = retirementTarget({ ...p, rate: rateOf(goal), inflation: goal.expectedInflation, targetDate: goal.targetDate }, now).target
  const was = { pay: num(goal.monthlyExpenses), target: num(goal.targetAmount) }
  if (Math.abs(target - was.target) < 0.02 * was.target) return null
  return { ...p, incNames: need.incNames, pay, now: payAt(p, m0), extra, target, was }
}

/** The share (0..1) of a retirement goal's amount that is spent on living in its first `years` years */
export function livingShare(goal, years, now = new Date()) {
  if (!(years > 0)) return 0
  const target = num(goal?.targetAmount), rate = rateOf(goal)
  const p = goal?.retPay
  if (!p?.some?.length || !(target > 0)) return Math.min(1, rate * years)
  // with lines that end later, the first years cost more (or less) than the later ones
  const day = new Date(goal.targetDate), m0 = monthIndex(day > now ? day : now)
  let first = 0
  for (let k = 0; k < Math.round(years * 12); k++) first += payAt(p, m0 + k)
  const all = (12 * payForLife(p)) / rate + extraOf(p, m0)
  return all > 0 ? Math.max(0, Math.min(1, first / all)) : 0
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** "until Dec 2032" */
export const untilText = (end) => `until ${MON[((end % 12) + 12) % 12]} ${Math.floor(end / 12)}`
