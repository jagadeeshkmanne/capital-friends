// A month before a goal's date the app locks its money: the exact units of each fund / share and the cash amounts it
// holds then (Settings → GoalSetAside, { goalId: { date, items: [{ id, units, value, eq, total }] } }). A month early,
// so a payment made a little before the date is caught too.
// - Locked money is not shared with other goals. It still counts in net worth until it is sold.
// - The statement shows what was sold (lockStatus): a sale of a locked fund after the lock day comes off the lock unit
//   for unit, whatever the price that day. A switch the statement labels as one moves the lock to the new fund (still
//   locked). Nothing else is guessed.
// - FDs and cash have no statement: closing or lowering one in Other Investments is what the app sees.
// - The person closes the goal: they tick what they withdrew and confirm. What they ticked stays out of the other
//   goals until the statement shows it sold (or the FD closed), for at most SPENT_DAYS; the rest goes back at once.
//   Those holds are kept in the same setting, under 'spent:<goalId>:<day>' ({ spent: true, goalName, date, items }).
// A goal paid over several years locks only this year's part (safest money first).
import { parseDate } from './mfMetrics'
import { payParts } from '../data/glidePath'

export const LOCK_DAYS = 30
export const SPENT_DAYS = 60
const DAY = 864e5
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }
const norm = (s) => String(s || '').trim().toLowerCase()
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
/** yyyy-mm-dd as the person's own calendar day (not UTC), else dd/MM/yyyy and the other statement formats */
const dayOf = (s) => {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const d = parseDate(s); return d && Number.isFinite(d.getTime()) ? d : null
}
const plusDays = (d, n) => new Date(d.getTime() + n * DAY)

/** The day a goal's money is locked: LOCK_DAYS before its date. */
export function lockFrom(g) { const d = dayOf(g?.targetDate); return d ? plusDays(d, -LOCK_DAYS) : null }

/** A goal whose money is locked now (from a month before its date). Never retirement or the emergency fund. */
export function inLock(g, now = new Date()) {
  if (!g || g.isActive === false || g.goalType === 'Retirement' || g.goalType === 'Emergency Fund') return false
  const f = lockFrom(g)
  return !!f && f <= now
}

export function readSetAside(settings) {
  try { const o = JSON.parse(settings?.GoalSetAside || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {} } catch { return {} }
}

/** The lock for one goal from what it holds today (pool.bySub[goalId]). */
export function snapshotOf(goal, held, now = new Date()) {
  const n = Math.max(1, Math.round(Number(goal?.payYears) || 1))
  let items = (held || []).filter((x) => x.value > 0)
  if (n > 1) {   // this year's part only, from the safest money first
    let want = payParts(goal)[0]
    items = items.slice().sort((a, b) => a.eq - b.eq).map((x) => {
      if (want <= 0) return null
      const v = Math.min(x.value, want); want -= v
      return { ...x, value: Math.round(v), units: x.units > 0 ? Math.round((x.units * v / x.value) * 10000) / 10000 : 0 }
    }).filter(Boolean)
  }
  return { date: ymd(now), items }
}

/**
 * The new GoalSetAside: locks every goal that reached its lock day and has no lock yet, drops the locks of closed
 * goals and of goals whose date moved ahead again (Need more time, or paid over years: moved to next year).
 * @returns { next, changed }
 */
export function nextSetAside({ current, goals, bySub, now = new Date() }) {
  const next = {}
  let changed = false
  const live = new Map((goals || []).filter((g) => g.isActive !== false).map((g) => [g.goalId, g]))
  for (const [id, sa] of Object.entries(current || {})) {
    // money ticked as withdrawn when its goal was closed: kept out of the other goals for SPENT_DAYS at most
    if (sa?.spent) { const d = dayOf(sa.date); if (d && plusDays(d, SPENT_DAYS) > now) next[id] = sa; else changed = true; continue }
    const g = live.get(id)
    if (g && inLock(g, now)) next[id] = sa; else changed = true
  }
  for (const g of live.values()) {
    if (!inLock(g, now) || next[g.goalId]) continue
    const held = bySub?.[g.goalId] || []
    if (!held.length) continue
    next[g.goalId] = snapshotOf(g, held, now); changed = true
  }
  return { next, changed }
}

/**
 * What the statements say happened to each goal's locked units since its lock day.
 *  - a sale of a locked fund comes off the lock first, unit for unit (the price that day does not matter)
 *  - a switch the statement labels as one moves the lock to the fund switched into, up to the money switched
 *  - what is left of the sale is withdrawn: the rupees the statement shows
 * FDs and cash are not here (no statement): the pool reads their value.
 * @param setAside readSetAside(settings)
 * @param ownerOf  (portfolioId) => the person whose name it is in
 * @returns { [goalId]: { units: { [id]: still locked }, withdrawn: ₹, sales: [{ id, name, date, units, amount }],
 *            moved: [{ from, to, name, date, units, amount }] } }
 */
export function lockStatus({ setAside, mfTransactions = [], stockTransactions = [], ownerOf = () => '' }) {
  const amt = (t, u) => num(t.totalAmount) || u * num(t.price)
  const sells = [
    ...(mfTransactions || []).filter((t) => t.type === 'SELL').map((t) => ({ k: `${t.portfolioId}::${t.fundCode}`, pid: t.portfolioId, d: parseDate(t.date), u: num(t.units), name: t.fundName, sw: /switch/i.test(t.transactionType || ''), t })),
    ...(stockTransactions || []).filter((t) => t.type === 'SELL').map((t) => ({ k: `${t.portfolioId}::${t.symbol}`, pid: t.portfolioId, d: parseDate(t.date), u: num(t.quantity), name: t.symbol, sw: false, t })),
  ].filter((r) => r.d && r.u > 0).map((r) => ({ ...r, a: amt(r.t, r.u), left: r.u })).sort((x, y) => x.d - y.d)
  // buys that can take a lock over: switch-ins and one-time buys (a SIP or a dividend is never the goal's money)
  const buys = (mfTransactions || []).filter((t) => t.type === 'BUY' && !/sip|dividend/i.test(t.transactionType || ''))
    .map((t) => ({ k: `${t.portfolioId}::${t.fundCode}`, pid: t.portfolioId, d: parseDate(t.date), u: num(t.units), name: t.fundName, sw: /switch/i.test(t.transactionType || ''), a: amt(t, num(t.units)) }))
    .filter((b) => b.d && b.u > 0 && b.a > 0).map((b) => ({ ...b, left: b.a }))
  const out = {}
  const locks = Object.entries(setAside || {}).filter(([, sa]) => !sa?.spent && Array.isArray(sa?.items) && sa.items.length && dayOf(sa.date))
    .sort((a, b) => dayOf(a[1].date) - dayOf(b[1].date))   // two goals locking the same fund: the earlier lock first
  for (const [gid, sa] of locks) {
    const from = dayOf(sa.date)
    const units = {}
    for (const e of sa.items) if (num(e.units) > 0) units[e.id] = (units[e.id] || 0) + num(e.units)
    const st = { units, withdrawn: 0, sales: [], moved: [] }
    for (const s of sells) {
      if (s.d < from || !(units[s.k] > 1e-4) || !(s.left > 1e-4)) continue
      const c = Math.min(units[s.k], s.left)
      s.left -= c; units[s.k] -= c
      let rs = s.a * (c / s.u)
      st.sales.push({ id: s.k, name: s.name, date: ymd(s.d), units: c, amount: Math.round(rs) })
      const who = norm(ownerOf(s.pid))
      // a fund bought in the same portfolio, or anywhere in the same person's name (a switch-in can be imported into
      // another of their portfolios)
      // only a switch the statement labels as one: its switch-in (same person, a day before to 5 days after) takes the
      // lock over. Any other sale is just a sale: nothing is guessed from dates or amounts
      const mine = (b) => b.pid === s.pid || (!!who && norm(ownerOf(b.pid)) === who)
      const fits = (b) => s.sw && b.sw && b.left > 1 && mine(b) && b.d >= plusDays(s.d, -1) && b.d <= plusDays(s.d, 5)
      for (const b of buys.filter(fits).sort((x, y) => Math.abs(x.d - s.d) - Math.abs(y.d - s.d))) {
        if (rs <= 1) break
        const take = Math.min(rs, b.left)
        b.left -= take; rs -= take
        const u = b.u * (take / b.a)
        units[b.k] = (units[b.k] || 0) + u
        st.moved.push({ from: s.k, to: b.k, name: b.name, date: ymd(b.d), units: u, amount: Math.round(take) })
      }
      st.withdrawn += Math.max(0, rs)
    }
    st.withdrawn = Math.round(st.withdrawn)
    out[gid] = st
  }
  return out
}

/** What a locked goal needs to withdraw: its amount, or this year's part when it is paid over several years. */
export const lockNeed = (g) => {
  const n = Math.max(1, Math.round(Number(g?.payYears) || 1))
  return Math.round(n > 1 ? payParts(g)[0] : Number(g?.targetAmount) || 0)
}

/** ₹ locked today per fund / share / deposit id (`portfolioId::code`, or the investment id), from the pool's lock
 *  rows (aside), and money ticked as withdrawn for a closed goal (held): the steps that sell or take money out leave
 *  these alone. With goals, also the goals each one is kept for. Pass { ...pool.aside, ...pool.held }. */
export function lockedValues(aside, goals = null) {
  const out = {}
  for (const [gid, a] of Object.entries(aside || {})) {
    const name = goals ? (a?.goalName || goals.find((g) => g.goalId === gid)?.goalName || 'a goal') : null
    for (const r of a?.rows || []) {
      if (!(r.value > 0)) continue
      if (!goals) { out[r.id] = (out[r.id] || 0) + r.value; continue }
      const x = (out[r.id] = out[r.id] || { value: 0, goals: [], spent: false })
      x.value += r.value
      if (a?.spent) x.spent = true
      if (!x.goals.includes(name)) x.goals.push(name)
    }
  }
  return out
}

/** The hold for money ticked as withdrawn when a goal is closed: from the lock's rows (pool aside.rows) that were ticked. */
export function spentHold(goal, rows, now = new Date()) {
  // unitsAt: the whole holding's units when the goal is closed; whatever it loses after that (a sale, even one dated
  // before the close and imported later) comes off the hold first. An FD: its whole value (total), the same way.
  const items = (rows || []).map((r) => (r.kind === 'other'
    ? { id: r.id, units: 0, value: Math.round(r.value), total: Math.round(r.total ?? r.value) }
    : { id: r.id, units: r.units, unitsAt: Number(r.unitsAt) || r.units, value: Math.round(r.value) })).filter((x) => x.value > 0)
  return { key: `spent:${goal.goalId}:${ymd(now)}`, hold: { spent: true, goalId: goal.goalId, goalName: goal.goalName, date: ymd(now), items } }
}
