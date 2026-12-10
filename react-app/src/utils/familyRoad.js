// The Goal road: every year from today until the last goal, how much of each goal's money should be in equity and
// how much in debt, what moves to debt that year, what is paid, and all goals added up. The Goals page shows every
// goal side by side; a goal's own "Plan by year" shows its column. Both use these numbers, so they always match.
//
// - Today: each goal's plan is the family plan's (its glide path, but never more equity than the money that can move:
//   EPF / PPF / NPS can't be sold and count as debt), so all goals added up = "Needed today" in This month.
// - Later years: each goal grows with its SIP at its expected return, and its plan follows the glide path for the
//   years left (85 / 75 / 65 / 50 / 30 / 10 % equity at >10 / 10 / 7 / 5 / 3 / 1 years). Retirement eases from 85%
//   to 75% between 10 and 5 years, then moves money to debt step by step so 7 years of expenses are in debt when you
//   retire (the Income and Stability buckets).
// - A goal's year: it is paid and its money leaves. A goal paid over several years pays one part a year; the rest
//   stays invested. Retirement keeps going after its year: it pays the expenses, 7 years of them stay in debt.
import { projectValue } from './goalPlan'
import { getGoalAllocation } from '../data/glidePath'
import { retirementSafeShare, getRetirementExpenseBasis, BUCKET_SAFE_MONTHS } from './retirementBuckets'
import { otherKind } from './goalPool'

const isEF = (g) => g?.goalType === 'Emergency Fund'
const yearOf = (g) => new Date(g.targetDate).getFullYear()
const DEBT_RETURN = 0.07   // what the debt part earns after retirement
const LOCKED_RETURN = 0.08 // EPF / PPF / NPS

/** Share of a goal's money in EPF / PPF / NPS / Sukanya: retirement only and never sold, so it counts as debt and
 *  the goal can't hold more equity than the rest (the same money the family plan treats as locked). */
export function lockedShare(p) {
  const locked = (p?.att?.items || []).filter((it) => it.kind === 'other' && otherKind(it.holding) === 'retirement').reduce((t, it) => t + (it.value || 0), 0)
  return p?.has > 0 ? Math.min(1, locked / p.has) : 0
}

/** The equity share (0..1) a goal's glide path wants with yl whole years left and `value` of money. Retirement's
 *  last 5 years lead to 7 years of expenses in debt out of `atRet` (its expected money when it retires). */
export function glideEq(p, yl, value, atRet = 0) {
  if (isEF(p.goal)) return 0
  if (p.isRet) {
    const s = retirementSafeShare(atRet > 0 ? { ...p.goal, targetAmount: atRet } : p.goal, yl, value)
    if (s != null) return 1 - s
    if (!(yl > 0)) return 0.75
  }
  if (!(yl > 0)) return 0
  return getGoalAllocation(p.goal, yl).equity / 100
}

/** How many parts a goal is paid in (college fees over 4 years = 4), 1 for one-time goals, retirement and the EF. */
export const partsOf = (p) => (p.isRet || isEF(p.goal) ? 1 : Math.max(1, Math.round(Number(p.goal?.payYears) || 1)))

/**
 * One goal, year by year from nowYear to toYear (default: its last year).
 * Each cell: { y, k, v, eq, e, drop?, rise?, move?, pay?, part?, of?, due?, payThisYear?, income?, capped? }
 *   k  'hold'     saving for it: v = its money that year, eq = the equity % its plan wants (0..100, e = 0..1 exact)
 *      'pay'      paid this year (pay = ₹); v / eq = what stays invested (the later parts of a goal paid over years)
 *      'retire'   the retirement year: the money stays invested, 7 years of expenses in debt (income = ₹ a month)
 *      'retired'  after it: the money left after that year's expenses
 *      'ef'       the emergency fund: always in debt
 *      'done'     paid, nothing left
 *   drop / move  points / ₹ its plan moves from equity to debt that year (small steps of under 5 points happen
 *                through new SIPs, so only bigger ones are shown as a move)
 *   capped  true when EPF / PPF / NPS keep its equity below what the glide path wants
 */
export const BIG_MOVE = 5   // points: a smaller step is left to new SIPs

export function goalYears(p, nowYear = new Date().getFullYear(), toYear = null) {
  const g = p.goal, end = yearOf(g), n = partsOf(p)
  // a date already passed and not yet withdrawn is due now: its first part is paid this year
  const due0 = p.isRet ? end : Math.max(end, nowYear), lastPay = due0 + n - 1
  const last = toYear ?? Math.max(nowYear, p.isRet || isEF(g) ? end : lastPay)
  // EPF / PPF / NPS stay in debt and grow at about 8% a year; new SIPs go to funds, so the part that can be in
  // equity grows over the years (today: exactly what the family plan uses)
  const locked0 = (p.has || 0) * lockedShare(p)
  let cap = 1
  const capIn = (y, v) => (locked0 > 0 && v > 0 ? 1 - Math.min(1, locked0 * Math.pow(1 + LOCKED_RETURN, Math.max(0, y - nowYear)) / v) : 1)
  const share = (e) => Math.max(0, Math.min(e, cap))
  const pct = (e) => Math.round(share(e) * 100)
  const sip = Math.max(0, (p.sip || 0) + (p.addSip || 0) - (p.moved || 0))
  const r = p.r || 0.1, has = p.has || 0
  const grow = (y) => (y <= nowYear ? has : projectValue({ has, sip, annualReturn: r, years: y - nowYear }))
  const reached = (p.years ?? end - nowYear) <= 0
  const part = (p.target || 0) / n
  const monthly = p.isRet ? (getRetirementExpenseBasis(g).monthlyExpense || 0) : 0
  const infl = Math.max(0, Number(g.expectedInflation) || 0)
  const monthlyIn = (y) => monthly * Math.pow(1 + infl, Math.max(0, y - Math.max(end, nowYear)))
  const today = (e) => (p.eqTarget != null ? p.eqTarget / 100 : e)
  const atRet = p.isRet ? grow(Math.max(end, nowYear)) : 0
  const glide = (yl, v) => glideEq(p, yl, v, atRet)
  const cells = []
  let prev = null, rem = 0
  for (let y = nowYear; y <= last; y++) {
    let c
    if (isEF(g)) c = { k: 'ef', v: has, eq: 0, e: 0 }
    else if (p.isRet) {
      if (y < end || (y === end && y === nowYear && !reached)) {
        const v = grow(y), want = y === nowYear ? today(glide(end - y, v)) : glide(end - y, v)
        cap = capIn(y, v)
        c = { k: y === end ? 'retire' : 'hold', v, eq: pct(want), e: share(want), capped: want > cap + 0.005, income: y === end ? monthly : undefined }
      } else if (y === end && y > nowYear) {                       // retires this year: the buckets are full
        const v = grow(y), want = glide(0, v)
        cap = capIn(y, v)
        rem = v
        c = { k: 'retire', v, eq: pct(want), e: share(want), capped: want > cap + 0.005, income: monthly }
      } else {                                                      // retired: last year's money, less its expenses
        if (y === nowYear) rem = has
        else { const e0 = (prev ?? 50) / 100; rem = Math.max(0, rem * (1 + e0 * r + (1 - e0) * DEBT_RETURN) - 12 * monthlyIn(y - 1)) }
        const m = monthlyIn(y)
        cap = capIn(y, rem)
        const want = y === nowYear ? today(monthly > 0 ? 1 - Math.min(1, m * BUCKET_SAFE_MONTHS / Math.max(1, rem)) : 0.75)
          : monthly > 0 ? 1 - Math.min(1, m * BUCKET_SAFE_MONTHS / Math.max(1, rem)) : 0.75
        c = { k: 'retired', v: rem, eq: rem > 0 ? pct(want) : null, e: share(want), capped: want > cap + 0.005, income: m }
      }
    } else if (y < due0 || (y === due0 && y === nowYear && !reached)) {
      const v = grow(y), want = y === nowYear ? today(glide(end - y, v)) : glide(end - y, v)
      cap = capIn(y, v)
      c = { k: 'hold', v, eq: pct(want), e: share(want), capped: want > cap + 0.005 }
      if (y === due0) { c.payThisYear = n > 1 ? part : (p.target || v); rem = Math.max(0, v - c.payThisYear) }   // its date is later this year
    } else if (y <= lastPay) {
      const k = y - due0                                            // which part: 0 = the first
      const before = k === 0 ? grow(y) : rem * (1 + r)
      const dueNow = y === nowYear                                  // date reached: what is ready now
      const pay = dueNow ? Math.min(before, n > 1 ? part : before) : n > 1 ? part : (p.target || before)
      rem = Math.max(0, before - pay)
      const rest = n - k - 1
      const left = n > 1 && rest > 0 && rem > 0
      const later = left ? getGoalAllocation({ ...g, payYears: rest }, 1).equity / 100 : null
      c = { k: 'pay', pay, v: left ? rem : 0, eq: left ? pct(later) : null, e: left ? share(later) : null, part: k + 1, of: n, due: dueNow }
    } else c = { k: 'done', v: 0, eq: null }
    if ((c.k === 'hold' || c.k === 'retire') && prev != null && c.eq != null && c.eq < prev) { c.drop = prev - c.eq; c.move = c.v * c.drop / 100 }
    if (c.k === 'hold' && prev != null && c.eq != null && c.eq > prev) c.rise = c.eq - prev
    if (c.eq != null) prev = c.eq
    cells.push({ y, ...c })
  }
  return cells
}

/** The last year a goal needs a row for: its date (retirement), its last payment, or today (the emergency fund). */
export const lastYearOf = (p, nowYear) => (isEF(p.goal) ? nowYear : p.isRet ? Math.max(nowYear, yearOf(p.goal)) : Math.max(nowYear, yearOf(p.goal)) + partsOf(p) - 1)

/**
 * All goals side by side, every year until the last one.
 * @param plans  buildGoalPlan(...).goals (pool mode)
 * @returns { cols: plans (emergency fund first, then by date), rows: [{ y, today, cells, eq, debt, paid: [{ p, amount }] }] }
 *          eq / debt = ₹ all goals should hold in equity / in debt that year (after that year's payments)
 */
export function roadGrid(plans, nowYear = new Date().getFullYear()) {
  const cols = (plans || [])
    .filter((p) => p?.goal?.targetDate && Number.isFinite(new Date(p.goal.targetDate).getTime()) && (p.target > 0 || p.has > 0))
    .sort((a, b) => (isEF(b.goal) - isEF(a.goal)) || (new Date(a.goal.targetDate) - new Date(b.goal.targetDate)))
  const last = Math.max(nowYear, ...cols.map((p) => lastYearOf(p, nowYear)))
  const years = cols.map((p) => goalYears(p, nowYear, last))
  const rows = []
  for (let i = 0; i <= last - nowYear; i++) {
    const cells = years.map((ys) => ys[i])
    let eq = 0, debt = 0
    for (const c of cells) if (c && c.eq != null && c.v > 0) { const e = c.e ?? c.eq / 100; eq += c.v * e; debt += c.v * (1 - e) }
    const paid = cells.map((c, j) => (c?.k === 'pay' ? { p: cols[j], amount: c.pay } : null)).filter(Boolean)
    rows.push({ y: nowYear + i, today: i === 0, cells, eq: Math.round(eq), debt: Math.round(debt), paid })
  }
  return { cols, rows }
}
