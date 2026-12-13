/**
 * A goal's money, month by month, from today to its date (and its later payments).
 *
 * Why: a goal's money does not earn one flat return until its date. The app itself moves it from equity to debt as
 * the date comes near (the glide path, data/glidePath.js), and debt earns less. So what a goal needs today, the SIP
 * that closes a gap and the plan by year are all worked out on that path:
 *   - the part in equity grows at the goal's own expected return (the one typed on the goal)
 *   - the part in debt / liquid funds at DEBT_RETURN
 *   - EPF / PPF / NPS (retirement only, never sold) at LOCKED_RETURN; they count as debt, so the goal can't hold
 *     more equity than the rest of its money
 * A goal whose own return is below these simply grows at its own return all the way (never faster in debt).
 *
 * One period is about a month: T years to the date are n = round(12 · T) equal periods, and a SIP instalment lands at
 * the end of each (the last one on the date, as in the usual SIP formula). A goal paid over several years (college
 * fees) then pays one part a year; what is left stays invested on the path of its next part.
 *
 * The server mirrors this for the emails (gas-webapp/GoalAttribution.js goalPath_, goalRun_): change both together.
 */
import { getGoalAllocation, payParts } from '../data/glidePath'

export const DEBT_RETURN = 0.07     // debt and liquid funds, FDs
export const LOCKED_RETURN = 0.08   // EPF / PPF / NPS
const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000
const STEPS = 50                    // halvings: far below a rupee on any amount

/** The return a goal's equity is counted at (the one on the goal; 12% when none is set). */
export const equityReturn = (goal) => Math.max(0, Number(goal?.expectedCAGR) || 0.12)

/**
 * The goal's path from today.
 * @returns { T, n, N, eq, pay, gE, gD, gL, total, parts, rE, rD, rL }
 *   n    periods until its date (0: the date has come)        N   periods until its last payment
 *   eq   [k] the equity share its plan wants during period k (0..1), k = 1..N
 *   pay  [k] ₹ paid at the end of period k (pay[0]: due today)
 *   gE / gD / gL  [growth of one period before the date, of one month after it] for equity, debt and EPF / PPF / NPS
 */
export function goalPath(goal, { now = new Date(), years, target, debtReturn = DEBT_RETURN, lockedReturn = LOCKED_RETURN } = {}) {
  const raw = years ?? (new Date(goal?.targetDate) - now) / YEAR_MS
  const T = Number.isFinite(raw) && raw > 0 ? raw : 0
  const amount = Number(target ?? goal?.targetAmount) || 0
  const rE = equityReturn(goal), rD = Math.min(Math.max(0, debtReturn), rE), rL = Math.min(Math.max(0, lockedReturn), rE)
  const parts = payParts(goal, amount)
  const n = T > 0 ? Math.max(1, Math.round(T * 12)) : 0
  const N = n + 12 * (parts.length - 1)
  const dt = n > 0 ? T / n : 0
  const eq = new Float64Array(N + 1), pay = new Float64Array(N + 1)
  for (let k = 1; k <= n; k++) eq[k] = getGoalAllocation(goal, T - (k - 1) * dt).equity / 100
  for (let k = n + 1; k <= N; k++) {
    const paid = Math.floor((k - n - 1) / 12) + 1   // parts already paid; the rest follow the path of the next one
    eq[k] = getGoalAllocation({ ...goal, payYears: parts.length - paid }, (n + 12 * paid - (k - 1)) / 12).equity / 100
  }
  parts.forEach((a, j) => { pay[n + 12 * j] += a })
  const g = (r) => [Math.pow(1 + r, dt), Math.pow(1 + r, 1 / 12)]
  return { T, n, N, dt, eq, pay, gE: g(rE), gD: g(rD), gL: g(rL), total: parts.reduce((t, a) => t + a, 0), parts, rE, rD, rL }
}

/**
 * Runs the path. free = money that can move (funds, shares, FDs, cash); locked = EPF / PPF / NPS.
 * sip: ₹ into the free money at the end of each period until the date: a number, or an array by period [k]
 *      (cap: at most this much of it each period; plus: a level amount on top, paid for the first `plusUntil`
 *      periods only: new SIPs stop when the family retires). lockedSip: ₹ a month into the locked money.
 * @returns { end, free, locked, rows } end ≥ 0: every payment was covered (what is left over at the end).
 *   rows (trace: true): [k] { before, after, eq, locked } value before / after that period's payment, the equity
 *        share held during it, and the EPF / PPF / NPS part of the value
 */
export function runGoal(path, { free = 0, locked = 0, sip = 0, cap = Infinity, plus = 0, plusUntil = Infinity, lockedSip = 0, trace = false } = {}) {
  const { n, N, eq, pay, gE, gD, gL } = path
  const level = typeof sip === 'number' ? Math.min(sip, cap) : null
  let F = free - pay[0], L = locked
  const rows = trace ? [{ before: free + locked, after: F + L, eq: 0, locked }] : null
  for (let k = 1; k <= N; k++) {
    const i = k <= n ? 0 : 1
    // equity only in the money that can move; a shortfall (F < 0) keeps compounding like the rest
    const e = F > 0 ? Math.min(F, eq[k] * (F + L)) : eq[k] * F
    const held = rows ? (F + L > 0 ? Math.max(0, e) / (F + L) : 0) : 0
    F = e * gE[i] + (F - e) * gD[i]
    L *= gL[i]
    if (k <= n) { F += (level ?? Math.min(sip[k] || 0, cap)) + (k <= plusUntil ? plus : 0); L += lockedSip }
    const before = F + L
    if (pay[k]) F -= pay[k]
    if (rows) rows.push({ before, after: F + L, eq: held, locked: L })
  }
  return { end: F + L, free: F, locked: L, rows }
}

// the smallest x in [lo, hi] where ok(x) holds (ok is false below it and true from it on)
function least(ok, lo, hi) {
  for (let i = 0; i < STEPS; i++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid }
  return hi
}

/** Money that can move the goal should hold today so that it (with these SIPs and its locked money) pays for itself. */
export function needFree(path, o = {}) {
  const end = (f) => runGoal(path, { ...o, free: f, trace: false }).end
  if (end(0) >= 0) return 0
  return least((f) => end(f) >= 0, 0, path.total)
}

/**
 * The level monthly amount, on top of its SIPs, that covers the goal by its date (0: covered; null: the date has
 * come). o.plusUntil: it can be paid for this many months only (until the family retires), so it is bigger then.
 */
export function sipToCover(path, o = {}) {
  if (!(path.n > 0)) return null
  const end = (c) => runGoal(path, { ...o, plus: (o.plus || 0) + c, trace: false }).end
  if (end(0) >= 0) return 0
  const months = Math.max(1, Math.min(path.n, o.plusUntil ?? Infinity))
  return least((c) => end(c) >= 0, 0, path.total / months + 1)
}

/**
 * How much of a monthly stream the goal has to take: at most `cap` of what is there each month (sip[k]).
 * @returns Infinity when all of it is not enough, 0 when it needs none, else the smallest cap that covers it
 */
export function capToCover(path, o = {}) {
  const end = (c) => runGoal(path, { ...o, cap: c, trace: false }).end
  if (end(0) >= 0) return 0
  if (end(Infinity) < 0) return Infinity
  let top = 0
  if (typeof o.sip === 'number') top = o.sip
  else for (let k = 1; k <= path.n; k++) top = Math.max(top, o.sip?.[k] || 0)
  return least((c) => end(c) >= 0, 0, top)
}

/**
 * A goal that is covered by its EPF / PPF / NPS alone: how much of that it needs today (the rest is ahead).
 * @returns ₹ (0 when the monthly contributions alone cover it)
 */
export function lockedNeed(path, { locked = 0, lockedSip = 0 } = {}) {
  const end = (x) => runGoal(path, { free: 0, locked: x, lockedSip }).end
  if (end(0) >= 0) return 0
  if (end(locked) < 0) return locked
  return least((x) => end(x) >= 0, 0, locked)
}

/**
 * One goal on its own, for planning it (the goal form): what it needs and what closes its gap.
 * has / locked / lockedSip / sip: what it holds (a new goal: the lump sum typed) and the SIP counted for it now.
 * @returns { path, need0, need, lump, sip, atDate, atDateSip }
 *   need0  what it should hold today with no SIP at all      need       with its SIPs
 *   lump   one amount today that covers it (0: covered)       sip        or this much more a month until its date
 *   atDate what its money grows to by its date                atDateSip  what that extra SIP adds by then
 */
export function planOne(goal, { now = new Date(), years, target, has = 0, locked = 0, lockedSip = 0, sip = 0 } = {}) {
  const path = goalPath(goal, { now, years, target })
  const held = Math.max(0, Number(has) || 0), lk = Math.min(Math.max(0, Number(locked) || 0), held)
  const flow = { free: held - lk, locked: lk, lockedSip: Math.max(0, Number(lockedSip) || 0), sip: Math.max(0, Number(sip) || 0) }
  const need0 = lk + needFree(path, { locked: lk, lockedSip: flow.lockedSip })
  const need = lk + needFree(path, flow)
  const lump = Math.max(0, need - held)
  const more = lump > 0 ? sipToCover(path, flow) || 0 : 0
  const at = (o) => { const rows = runGoal(path, { ...o, trace: true }).rows; return rows[path.n].before }
  const atDate = at(flow)
  return { path, need0, need, lump, sip: more, atDate, atDateSip: more > 0 ? at({ ...flow, plus: more }) - atDate : 0 }
}
