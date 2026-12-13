// A goal year by year, and what a goal needs today. The money for all goals is checked together (This month); each
// goal shows only what it needs (today, and in its own year-by-year plan inside the goal).
//
// - Today: a goal's equity / debt is the family plan's (its glide path, but never more equity than the money that
//   can move: EPF / PPF / NPS can't be sold and count as debt).
// - Later years: it grows with its SIPs on its own path (utils/goalFlow.js): the equity part at the goal's return,
//   the debt part at 7%, EPF / PPF / NPS at 8%, and it follows the glide path for the years left
//   (85 / 75 / 65 / 50 / 30 / 10 % equity at >10 / 10 / 7 / 5 / 3 / 1 years), then it is paid.
// - Paid over several years (college over 4 years): one part a year, each later part bigger (fees rise with the goal's
//   inflation); what is not paid yet stays invested on the glide path of its own date.
// - Retirement: 85% easing to 75% by 5 years before. Then its 3 buckets (bucketRefill.js) decide: Stability (5 years
//   of expenses, hybrid and debt funds, EPF / PPF / NPS) is built first and Income (2 years, liquid funds) in the last 2
//   years, a little each quarter when the market is good. Growth (equity) is the rest.
import { goalPath, runGoal } from './goalFlow'
import { getGoalAllocation, payParts, BUCKET_BUILD_YEARS } from '../data/glidePath'
import { getRetirementExpenseBasis } from './retirementBuckets'
import { otherKind } from './goalPool'
import { goalNeed, goalStatus } from './goalStatus'

const isEF = (g) => g?.goalType === 'Emergency Fund'
const yearOf = (g) => new Date(g.targetDate).getFullYear()
export const INCOME_MONTHS = 24, STABILITY_MONTHS = 60, INCOME_BUILD_YEARS = 2

/** Share of a goal's money in EPF / PPF / NPS / Sukanya: retirement only and never sold, so it counts as debt and
 *  the goal can't hold more equity than the rest (the same money the family plan treats as locked). */
export function lockedShare(p) {
  const locked = (p?.att?.items || []).filter((it) => it.kind === 'other' && otherKind(it.holding) === 'retirement').reduce((t, it) => t + (it.value || 0), 0)
  return p?.has > 0 ? Math.min(1, locked / p.has) : 0
}

/** How many parts a goal is paid in (college fees over 4 years = 4), 1 for one-time goals, retirement and the EF. */
export const partsOf = (p) => (p.isRet || isEF(p.goal) ? 1 : Math.max(1, Math.round(Number(p.goal?.payYears) || 1)))

/** Retirement's 3 buckets for a monthly spend: Income (2 years) and Stability (5 years); Growth is the rest. */
export function bucketTargets(monthly, total) {
  const income = monthly * INCOME_MONTHS, stability = monthly * STABILITY_MONTHS
  return { income, stability, growth: Math.max(0, (total || 0) - income - stability) }
}

/**
 * Today for one goal: what it should hold in equity and in debt (₹), and what it holds now.
 * Should be = its glide path, but EPF / PPF / NPS count as debt and can't be sold, so never more equity than the rest
 * (the same numbers the family plan uses). Retirement in its last 5 years and after: its 3 buckets instead (`buckets`).
 */
export function goalToday(p) {
  const has = p?.has || 0
  const locked = has * lockedShare(p)
  if (p?.bucketMode) {
    const monthly = getRetirementExpenseBasis(p.goal).monthlyExpense || 0
    return { has, locked, buckets: monthly > 0 ? { monthly, ...bucketTargets(monthly, has) } : { monthly: 0 } }
  }
  const plan = p?.eqTarget != null ? p.eqTarget / 100 : 0
  const needEq = Math.max(0, Math.min(has * plan, has - locked))
  const nowEq = p?.att?.equity != null ? Math.min(has, p.att.equity) : p?.eqNow != null ? (has * p.eqNow) / 100 : null
  return { has, locked, needEq, needDebt: has - needEq, nowEq, nowDebt: nowEq != null ? has - nowEq : null, capped: has * plan > has - locked + 1 }
}

export const BIG_MOVE = 5   // points: a smaller step is left to new SIPs

/**
 * What one goal needs today, and how much of THAT should be safe money: its glide path share of what it needs (not of
 * what it happens to hold), with EPF / PPF / NPS counted as debt. Retirement in its last 5 years and after: its 3
 * buckets decide (Growth is the equity).
 * @returns { need, eq, debt, locked }
 */
export function goalNeedSplit(p) {
  const need = goalNeed(p)
  const locked = Math.min(need, (p?.has || 0) * lockedShare(p))
  let eq
  if (p?.bucketMode) {
    // its safe buckets as they are built: Stability (5 years of expenses) from 5 years before retiring, Income (2 years)
    // in the last 2 years and after. Growth (equity) is the rest.
    const monthly = getRetirementExpenseBasis(p.goal).monthlyExpense || 0
    const safe = monthly * (STABILITY_MONTHS + ((p.years ?? 0) <= INCOME_BUILD_YEARS ? INCOME_MONTHS : 0))
    eq = monthly > 0 ? Math.max(0, need - safe) : need * 0.75
  } else eq = need * (p?.eqTarget || 0) / 100
  eq = Math.max(0, Math.min(eq, need - locked))
  return { need, eq, debt: need - eq, locked }
}

/**
 * All goals together, today: what they need, in debt and in equity, against what the money for goals holds. The
 * money is one pot, so this is where "enough or short" and "where should new money go" are decided (not goal by goal).
 * A goal holding more than it needs (only EPF / PPF / NPS can do that: they stay with retirement) counts up to its need.
 * @returns { rows: [{ p, need, eq, debt, locked }], need, has, short, eqNeed, debtNeed, eqHave, debtHave, locked,
 *            bucketDebtShort, bucketGoals } the last two: safe money a retirement on its buckets still has to build
 */
export function allGoalsToday(plans) {
  const rows = (plans || []).map((p) => ({ p, ...goalNeedSplit(p) }))
  let need = 0, eqNeed = 0, has = 0, eqHave = 0, locked = 0, short = 0, bucketDebtShort = 0
  const bucketGoals = []
  for (const r of rows) {
    const h = Math.min(r.p.has || 0, Math.max(r.need, 0)), e = Math.min(h, r.p.att?.equity || 0)
    need += r.need; eqNeed += r.eq; has += h; eqHave += e; locked += Math.min(h, (r.p.has || 0) * lockedShare(r.p)); short += goalStatus(r.p).short || 0
    // a retirement that follows its 3 buckets builds its safe money with its own steps (a little each quarter)
    if (r.p.bucketMode) { bucketGoals.push(r.p.goal); bucketDebtShort += Math.max(0, r.debt - (h - e)) }
  }
  return { rows, need, has, short, eqNeed, debtNeed: need - eqNeed, eqHave, debtHave: has - eqHave, locked, bucketDebtShort, bucketGoals }
}

/**
 * One goal, year by year from nowYear until its last year (its date, its last payment, or retirement).
 * Each cell: { y, k, v, eq?, drop?, rise?, move?, pay?, part?, of?, due?, payThisYear?, income?, buckets?, step?, capped? }
 *   k  'hold'    saving for it: v = its money that year, eq = the equity % its plan wants (0..100)
 *      'pay'     paid this year (pay = ₹, part / of for a goal paid over years); v / eq = what stays invested
 *      'build'   retirement's last 5 years: its buckets are built (step = 1..5); buckets = what they need at retirement
 *      'retire'  the retirement year: buckets = Income / Stability / Growth then, income = ₹ a month
 *      'retired' already retired (today only): its buckets pay the expenses
 *      'ef'      the emergency fund: always in debt
 *   drop / move  points / ₹ its plan moves from equity to debt that year (under BIG_MOVE points: new SIPs do it)
 *   capped       EPF / PPF / NPS keep its equity below what the glide path wants
 */
export function goalYears(p, nowYear = new Date().getFullYear()) {
  const g = p.goal, end = yearOf(g), n = partsOf(p)
  // a date already passed and not yet withdrawn is due now: its first part is paid this year
  const due0 = p.isRet ? end : Math.max(end, nowYear), lastPay = due0 + n - 1
  const last = Math.max(nowYear, isEF(g) ? nowYear : p.isRet ? end : lastPay)
  const has = p.has || 0
  const reached = (p.years ?? end - nowYear) <= 0
  // its money month by month on its own path, with its SIPs and the extra SIP its plan asks for (a plan made by hand,
  // as in the tests: one level SIP, EPF / PPF / NPS from its investments)
  const locked0 = p.locked ?? has * lockedShare(p)
  const path = p.path || goalPath({ ...g, expectedCAGR: Number(g.expectedCAGR) || p.r }, { years: Math.max(0, p.years ?? end - nowYear), target: p.target || 0 })
  const flow = p.flow || { free: has - locked0, locked: locked0, lockedSip: 0, sip: Math.max(0, p.sip || 0) }
  const rows = runGoal(path, { ...flow, plus: Math.max(-(typeof flow.sip === 'number' ? flow.sip : 0), (flow.plus || 0) + (p.addSip || 0) - (p.moved || 0)), trace: true }).rows
  // year y = that many whole years from today; its last year = its date
  const kOf = (y) => (y >= end ? path.n : Math.min(path.n, Math.max(0, Math.round((y - nowYear) / (path.dt || 1 / 12)))))
  const grow = (y) => (y <= nowYear ? has : Math.max(0, rows[kOf(y)].before))
  // EPF / PPF / NPS stay in debt (about 8% a year); new SIPs go to funds, so the part that can be in equity grows over
  // the years (today: exactly what the family plan uses)
  const capIn = (y, v) => { const l = y <= nowYear ? locked0 : rows[kOf(y)].locked; return l > 0 && v > 0 ? 1 - Math.min(1, l / v) : 1 }
  const parts = payParts(g, p.target || 0)
  const monthly = p.isRet ? (getRetirementExpenseBasis(g).monthlyExpense || 0) : 0
  const cells = []
  let prev = null, rem = 0
  for (let y = nowYear; y <= last; y++) {
    let c
    if (isEF(g)) c = { k: 'ef', v: has, eq: 0 }
    else if (p.isRet) {
      const yl = end - y, v = grow(y)
      if (y === nowYear && reached) c = { k: 'retired', v: has, income: monthly }
      else if (yl > BUCKET_BUILD_YEARS) {
        const want = y === nowYear && p.eqTarget != null ? p.eqTarget / 100 : getGoalAllocation(g, yl).equity / 100, cap = capIn(y, v)
        c = { k: 'hold', v, eq: Math.round(Math.min(want, cap) * 100), capped: want > cap + 0.005 }
      } else if (yl > 0) c = { k: 'build', v, step: BUCKET_BUILD_YEARS - yl + 1, income: monthly, incomeToo: yl <= INCOME_BUILD_YEARS, buckets: monthly > 0 ? bucketTargets(monthly, grow(end)) : null }
      else c = { k: 'retire', v, income: monthly, buckets: monthly > 0 ? bucketTargets(monthly, v) : null }
    } else if (y < due0 || (y === due0 && y === nowYear && !reached)) {
      const v = grow(y), want = y === nowYear && p.eqTarget != null ? p.eqTarget / 100 : end - y > 0 ? getGoalAllocation(g, end - y).equity / 100 : 0
      c = { k: 'hold', v, eq: Math.round(want * 100) }
      if (y === due0) { c.payThisYear = parts[0]; rem = Math.max(0, v - parts[0]) }   // its date is later this year
    } else if (y <= lastPay) {
      const k = y - due0                                            // which part: 0 = the first
      const before = k === 0 ? grow(y) : Math.max(0, rows[Math.min(path.N, path.n + 12 * k)]?.before ?? rem)
      const dueNow = y === nowYear                                  // date reached: what is ready now
      const pay = dueNow ? Math.min(before, parts[0]) : parts[k] ?? parts[parts.length - 1]
      rem = Math.max(0, before - pay)
      const rest = n - k - 1, left = rest > 0 && rem > 0
      // what is left: the later parts, each on the glide path of its own year
      const later = left ? getGoalAllocation({ ...g, payYears: rest }, 1).equity : null
      c = { k: 'pay', pay, v: left ? rem : 0, eq: later, part: k + 1, of: n, due: dueNow }
    } else c = { k: 'done', v: 0 }
    if ((c.k === 'hold' || c.k === 'pay') && prev != null && c.eq != null && c.eq < prev) { c.drop = prev - c.eq; if (c.k === 'hold') c.move = c.v * c.drop / 100 }
    if (c.k === 'hold' && prev != null && c.eq != null && c.eq > prev) c.rise = c.eq - prev
    if (c.eq != null) prev = c.eq
    cells.push({ y, ...c })
  }
  return cells
}

/**
 * A goal paid over several years: each year's payment, and where that part's money should sit today (its own glide
 * path: a part due within a year in debt, later parts with more equity).
 * @returns [{ y, amount, yearsLeft, equity }] or [] for a one-time goal
 */
export function payPlan(p, nowYear = new Date().getFullYear()) {
  const n = partsOf(p)
  if (n < 2) return []
  const g = p.goal, y0 = Math.max(yearOf(g), nowYear), yl = Math.max(0, p.years ?? yearOf(g) - nowYear)
  const amounts = payParts(g, p.target || 0)
  const mix = getGoalAllocation(g, yl).parts || []
  return amounts.map((amount, k) => ({ y: y0 + k, amount, yearsLeft: mix[k]?.yearsLeft ?? yl + k, equity: mix[k]?.equity ?? 0 }))
}
