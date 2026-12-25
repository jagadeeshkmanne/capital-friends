/**
 * "Money for goals": one pool for all goals instead of linking investments to each goal by hand.
 *
 * 1. poolItems(): every investment, sorted automatically —
 *    Goals need money you can take out when the date comes, so only liquid money counts:
 *      mutual fund portfolios, stock portfolios, FD / RD / bonds / cash / savings, other listed equity
 *                                                                    -> in the pool (each can be switched off)
 *      EPF, PPF, NPS, VPF, Sukanya                                   -> retirement only, never moved (EPF and PPF of
 *        someone who has retired: in the pool, for retirement first)
 *      ESOP / RSU, SGB, digital gold / silver, 'Other', a child's own money -> left out (can be switched on;
 *        gold counts as growth money, never as safe money)
 *      real estate, physical gold / silver, unlisted shares, crypto, money lent -> never for goals ('locked': not easy to sell
 *        at a fair price on the day). Once sold, the money is added as cash / FD in Other Investments and counts then.
 * 2. sharePool(): shares the pool across goals, no input needed —
 *      A. safe money first to the nearest goals (Emergency Fund first), up to the safe part each needs
 *         (retirement takes its EPF / PPF / NPS here, counted in full)
 *      B. equity: the goals with the most time first (a 10-year goal before a 4-year one)
 *      C. anything a goal still needs, from whatever is left
 *      When the money is short: the emergency fund first, then the nearest goal first (a near goal is paid first in
 *      real life; a far goal has the most time to catch up, so a gap shows on the farthest goal)
 *      Retirement is not paid on one day but month by month: what the family lives on until a later goal is paid comes
 *      first, then that goal (college), and the later years of retirement last. So the children's college is never left
 *      with nothing because a parent has retired; a gap shows as "the money lasts until …"
 *      Once a person has retired, their EPF and PPF can pay for any goal too: for retirement first, for another goal
 *      only when the other money is not enough (NPS stays with retirement: part of it must buy a pension)
 *      Money left over stays extra (not pushed into any goal), shown once for the family
 *    Every goal's mix follows its timeline, also when it is already fully covered.
 *    Each goal's "want" is what it should hold today to reach its amount on its own path with no new money at all
 *    (utils/goalFlow.js: equity at its return, debt at 7%, EPF / PPF / NPS at 8%). Money fills that first; the
 *    family's running SIPs then build what money does not cover (goalPlan.js, shareStream).
 *    The result is written as ordinary goal links (goalId, portfolioId, allocationPct), so the buckets page,
 *    dashboard, email report and everything else keep working unchanged.
 */
import { getGoalAllocation, spendsOverYears } from '../data/glidePath'
import { openPortfolios } from './mfClosed'
import { goalPath, needFree } from './goalFlow'
import { monthlyContribution } from './portfolioSip'
import { lockNeed, LOCK_DAYS } from './goalSetAside'
import { classifyRetirementHolding, classifyOtherInvestment, getRetirementExpenseBasis } from './retirementBuckets'
import { livingShare } from './retireNeed'

const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000
const INCOME_MONTHS = 24   // the Income bucket: 2 years of what savings pay
/** What can be taken out once its owner has retired (NPS can't, in full; Sukanya is the daughter's) */
const OPENS_AT_RETIREMENT = ['epf', 'vpf', 'ppf']
const RET_ONLY = ['epf', 'ppf', 'nps', 'vpf', 'sukanya samriddhi', 'sukanya', 'ssy']
const LEFT_OUT = ['esop / rsu', 'esop', 'rsu', 'other', 'sovereign gold bond', 'sgb', 'digital gold', 'digital silver']
const LOCKED = ['real estate', 'property', 'land', 'plot', 'house', 'flat', 'apartment',
  'physical gold', 'gold', 'physical silver', 'silver', 'unlisted shares', 'crypto', 'money lent']
const norm = (s) => String(s || '').trim().toLowerCase()

/** How an Other Investment is treated: 'pool' | 'retirement' | 'out' (can be switched on) | 'locked' (never for goals) */
export function otherKind(inv) {
  const t = norm(inv?.investmentType), c = norm(inv?.investmentCategory)
  if (RET_ONLY.includes(t)) return 'retirement'
  if (LEFT_OUT.includes(t)) return 'out'   // SGB / digital gold can be sold, so the person decides
  if (LOCKED.includes(t) || ['property', 'gold', 'silver', 'alternative'].includes(c)) return 'locked'   // not liquid: never sold for a goal
  return 'pool' // FD, RD, bonds, cash / savings, other listed equity
}

/** Why a locked investment is not used for goals (shown in Money for goals). */
export function lockedWhy(inv) {
  const s = `${norm(inv?.investmentType)} ${norm(inv?.investmentCategory)}`
  if (/real estate|property|land|plot|house|flat|apartment/.test(s)) return 'Real estate'
  if (/gold/.test(s)) return 'Gold'
  if (/silver/.test(s)) return 'Silver'
  if (/unlisted/.test(s)) return 'Unlisted shares'
  if (/crypto|alternative/.test(s)) return 'Crypto'
  if (/money lent/.test(s)) return 'Money lent: it comes back only when they pay'
  return ''
}

/**
 * @param choice { off: [ids], on: [ids] } the person's switches (off = left out, on = put in although left out by default;
 *   real estate is never put in)
 * @param retired (owner's name) => true once that person has retired: their EPF / PPF then counts like a deposit
 * @returns [{ id, type: 'MF'|'Stock'|'Other', name, owner, value, eq (0..1), kind: 'pool'|'retirement'|'out', included, locked }]
 */
export function poolItems({ mfPortfolios, mfHoldings, stockPortfolios, stockHoldings, otherInvList, eqOf, choice = {}, kidNames = [], kidGoalNames = [], retired = () => false }) {
  const off = new Set(choice.off || []), on = new Set(choice.on || [])
  // a son's / daughter's own money is theirs: left out by default (switch it on to use it for a goal)
  const kids = new Set((kidNames || []).map(norm))
  const kidsWithGoal = new Set((kidGoalNames || []).map(norm)) // a child who has a goal of their own: their money counts, for that goal first
  const items = []
  for (const p of openPortfolios((mfPortfolios || []).filter((x) => x.status !== 'Inactive'), mfHoldings)) {   // closed (all sold): no money for goals
    const hs = (mfHoldings || []).filter((h) => h.portfolioId === p.portfolioId && Number(h.units) > 0)
    const value = hs.reduce((t, h) => t + (Number(h.currentValue) || 0), 0)
    const eq = value > 0 ? hs.reduce((t, h) => t + (Number(h.currentValue) || 0) * eqOf(h), 0) / value : 0
    // each fund keeps its own mix: a hybrid fund is sold whole (its equity and debt together), so goals take funds, not mixes
    const parts = hs.map((h) => ({ key: String(h.schemeCode || h.fundCode || h.fundName || ''), value: Number(h.currentValue) || 0, units: Number(h.units) || 0, eq: eqOf(h), cash: classifyRetirementHolding(h).shares?.b1 === 1 })).filter((x) => x.value > 0)
    items.push({ id: p.portfolioId, type: 'MF', name: String(p.portfolioName || '').replace(/^PFL-/, ''), owner: p.ownerName, value, eq, kind: 'pool', parts })
  }
  for (const p of (stockPortfolios || []).filter((x) => x.status !== 'Inactive')) {
    const hs = (stockHoldings || []).filter((h) => h.portfolioId === p.portfolioId && !(Number(h.quantity) <= 0))
    const value = hs.reduce((t, h) => t + (Number(h.currentValue) || 0), 0)
    const parts = hs.map((h) => ({ key: String(h.symbol || ''), value: Number(h.currentValue) || 0, units: Number(h.quantity) || 0, eq: 1 })).filter((x) => x.value > 0)
    items.push({ id: p.portfolioId, type: 'Stock', name: p.portfolioName || 'Stocks', owner: p.ownerName, value, eq: 1, kind: 'pool', parts })
  }
  for (const i of (otherInvList || []).filter((x) => x.status === 'Active')) {
    // EPF / PPF of someone who has retired can be taken out: it counts like a deposit, for retirement first
    const opened = OPENS_AT_RETIREMENT.includes(norm(i.investmentType)) && retired(i.familyMemberName)
    const kind = opened ? 'pool' : otherKind(i)
    items.push({ id: i.investmentId, type: 'Other', name: i.investmentName || i.investmentType, owner: i.familyMemberName, value: Number(i.currentValue) || 0,
      eq: norm(i.investmentCategory) === 'equity' || /gold|silver|sgb|sovereign/i.test(`${i.investmentType} ${i.investmentCategory}`) ? 1 : 0, kind, otherType: i.investmentType, locked: kind === 'retirement', why: kind === 'locked' ? lockedWhy(i) : '',
      monthly: monthlyContribution(i),   // ₹ a month going into it (EPF / PPF / NPS / RD), when the person entered it
      // cash that came from an EPF / PPF / NPS payout ("Received") stays retirement's money first
      fromRetirement: opened || (kind === 'pool' && /^from (epf|ppf|nps|vpf)/i.test(String(i.notes || ''))),
      opened, cash: kind === 'pool' && classifyOtherInvestment(i).bucket === 'b1' })   // cash: it can pay a monthly income
  }
  return items.map((it) => {
    const kid = it.kind === 'pool' && !!it.owner && kids.has(norm(it.owner))
    const kind = kid ? 'out' : it.kind
    const kidGoal = !kid && it.kind === 'pool' && !!it.owner && kidsWithGoal.has(norm(it.owner))
    if (kind === 'locked') return { ...it, kind, kid, included: false }   // not liquid: never sold for a goal
    if (kind === 'retirement') return { ...it, kind, kid, included: true }   // EPF / PPF / NPS always count, for retirement only
    return { ...it, kind, kid, kidGoal, included: kind === 'out' ? on.has(it.id) : !off.has(it.id) }
  })
}

export const validDate = (d) => !!d && Number.isFinite(new Date(d).getTime())
const yearsTo = (g, now) => (new Date(g.targetDate) - now) / YEAR_MS
const isEF = (g) => g.goalType === 'Emergency Fund'
// goals this close to their date keep their own safe money ahead of the emergency fund (the "Make it safer" window)
export const NEAR_YEARS = 5
const isRet = (g) => g.goalType === 'Retirement'
// a goal paid at once whose money is locked now (from a month before its date): it needs all of it, in safe money,
// and it comes first after the emergency fund (the other goals still have time; utils/goalSetAside.js)
const dueSoon = (g, years) => !isRet(g) && !isEF(g) && !spendsOverYears(g) && years * 365.25 <= LOCK_DAYS

/**
 * What a goal should hold today to reach its amount with no new money, and the equity share its glide path wants (0..1).
 * locked / lockedSip: its EPF / PPF / NPS today and what goes into them a month (retirement): they are part of `want`.
 */
export function goalWant(g, now = new Date(), { locked = 0, lockedSip = 0 } = {}) {
  const years = Math.max(0, yearsTo(g, now) || 0)
  const target = Number(g.targetAmount) || 0
  // a goal whose money is locked now needs all of it, in safe money
  if (dueSoon(g, years)) return { want: target, eq: 0, years, target }
  // the emergency fund must be there in full today (it is not invested to grow); so must a goal on its date
  const want = (years > 0 || Number(g.payYears) > 1) && !isEF(g) ? locked + needFree(goalPath(g, { now, years, target }), { locked, lockedSip }) : target
  // a retirement goal keeps its mix after the date (the money must last for decades); other goals are spent then
  // (retirement in its last 5 years and after keeps its glide path here: its buckets then decide its own mix)
  const eq = isEF(g) || (years <= 0 && !isRet(g) && !spendsOverYears(g)) ? 0 : getGoalAllocation(g, years).equity / 100
  return { want, eq, years, target }
}

/**
 * @param goals  active goals
 * @param items  poolItems(...) (only included ones are used)
 * @returns { mappings: [{ goalId, portfolioId, allocationPct, investmentType }], byGoal: { [goalId]: { want, got, eq } }, left: ₹ not used }
 */
export function sharePool({ goals, items, now = new Date(), reserved = [], setAside = {}, lock = {}, otherKnown = true }) {
  const live = (goals || []).filter((g) => g.isActive !== false && validDate(g.targetDate) && Number(g.targetAmount) > 0)
  // a mutual fund portfolio is shared fund by fund: near goals take the debt / liquid funds first, a hybrid fund
  // counts with its own equity and debt (it cannot be split), far goals take the equity funds
  const its = []
  for (const i of (items || []).filter((x) => x.included && x.value > 0)) {
    const parts = (i.parts || []).filter((p) => p.value > 0)
    if (parts.length) parts.forEach((p) => its.push({ ...i, id: `${i.id}::${p.key}`, parent: i.id, peq: i.eq, value: p.value, units: p.units, eq: p.eq, cash: !!p.cash, left: p.value }))
    else its.push({ ...i, parent: i.id, left: i.value })
  }
  const take = {} // goalId -> itemId -> ₹
  const meta = {}
  for (const g of live) { meta[g.goalId] = { ...goalWant(g, now), got: 0, gotSafe: 0, gotEq: 0 }; take[g.goalId] = {} }
  const give = (g, it, x) => {
    if (!(x > 0.5)) return 0
    const v = Math.min(x, it.left); if (!(v > 0.5)) return 0
    it.left -= v; take[g.goalId][it.id] = (take[g.goalId][it.id] || 0) + v
    const m = meta[g.goalId]; m.got += v; m.gotSafe += v * (1 - it.eq); m.gotEq += v * it.eq
    return v
  }
  // a goal whose date has passed (not retirement) waits for you to confirm it: it never takes money ahead of the
  // other goals, it only keeps what is left after them (so after you withdraw, the others are not touched)
  // (the emergency fund has no such date: it is needed any day and keeps its first claim on safe money)
  const past = (g) => !isRet(g) && !isEF(g) && yearsTo(g, now) <= 0
  const pastLast = () => 0 // (a past goal with saved shares keeps them; without, it is simply the nearest goal)
  // How much each goal gets when the money is short (its cap): the emergency fund first, then the nearest date, so a gap
  // shows on the farthest goal.
  const capOrder = live.slice().sort((a, b) => pastLast(a, b) || (isEF(b) - isEF(a)) || (yearsTo(a, now) - yearsTo(b, now)))
  // Who takes the safe money: goals in their last 5 years first, nearest first (a goal at its date too), then the
  // emergency fund, then the other goals. So near goals keep their own safe money: using the emergency fund never makes
  // a near goal sell equity. The emergency fund holds safe money only; when not enough is left it is short and refills
  // slowly from new money (Add money: a SIP into a debt fund within a year), never by selling equity.
  const near = (g) => !isRet(g) && !isEF(g) && yearsTo(g, now) <= NEAR_YEARS
  const byDate = live.slice().sort((a, b) => pastLast(a, b) || (near(b) - near(a)) || (isEF(b) - isEF(a)) || (yearsTo(a, now) - yearsTo(b, now)))
  // equity goes to the goals with the most time first (they can ride out a fall); when equity is short,
  // the near goals hold the safe money
  const farFirst = live.slice().sort((a, b) => pastLast(a, b) || (yearsTo(b, now) - yearsTo(a, now)))
  const pool = its.filter((i) => i.kind !== 'retirement')
  // (a retired person's EPF / PPF after the other debt money: it earns the most, tax-free)
  const safeKey = (i) => i.eq + (i.opened ? 0.2 : 0)
  const safeItems = pool.filter((i) => i.eq < 0.5).sort((a, b) => safeKey(a) - safeKey(b))
  const eqItems = pool.filter((i) => i.eq >= 0.5).sort((a, b) => b.eq - a.eq)
  const room = (g) => { const m = meta[g.goalId]; return Math.max(0, (m.cap ?? m.want) - m.got) }
  // a goal uses its own family member's money first (Priya's retirement takes Priya's portfolio), then the rest
  const own = (g, it) => !!g.familyMemberName && !!it.owner && norm(it.owner) === norm(g.familyMemberName)
  const mineFirst = (g, list) => list.filter((it) => own(g, it)).concat(list.filter((it) => !own(g, it)))
  let ownOnly = false // first round: each goal only takes its own member's money; second round: everything left
  const from = (g, list, amount) => { let need = Math.min(amount, room(g)); for (const it of mineFirst(g, list)) { if (need <= 0.5) break; if (ownOnly && !own(g, it)) break; need -= give(g, it, need) } }
  // the safe part of a goal, counted in safe ₹: a conservative hybrid (30% equity) gives 70 paise of safe money per ₹
  const fromSafe = (g, list, safeNeed) => {
    let need = safeNeed
    for (const it of mineFirst(g, list)) {
      if (need <= 0.5 || room(g) <= 0.5) break
      const d = 1 - it.eq; if (d <= 0) continue
      need -= give(g, it, Math.min(need / d, room(g))) * d
    }
  }

  // a goal whose date has passed keeps exactly the shares it already had (its money is kept for it until it is
  // sold). After you withdraw, those funds are smaller, so it simply gets less: nothing moves from other goals.
  const kept = new Set()
  // locked a month before its date (Settings → GoalSetAside): the goal keeps exactly those units / that cash. A fund is
  // often shared, so what was sold is read from the statement (lock = lockStatus(): units still locked per fund, the
  // lock moved to another fund by a switch), and a sale comes off the lock first, never off the other goals; market
  // moves stay with each goal's own units. FDs and cash: what they lost since the lock comes off the lock first.
  const aside = {}
  const lockGiven = {} // goalId -> id -> ₹ its lock gave it (the rest it holds is the top-up)
  const usedDrop = {} // an FD locked for two goals: what it lost comes off the earlier lock first, never twice
  // a fund the import moved to another of the same person's portfolios (no sale): the lock follows it there
  const lockItem = (id) => {
    const it = its.find((i) => i.id === id)
    if (it) return it
    const k = id.indexOf('::'), pid = id.slice(0, k), code = id.slice(k + 2)
    const who = norm(its.find((i) => i.parent === pid)?.owner || (items || []).find((i) => i.id === pid)?.owner)
    return k > 0 && who ? its.find((i) => i.parent !== pid && i.id.slice(i.id.indexOf('::') + 2) === code && norm(i.owner) === who) : undefined
  }
  // money ticked as withdrawn when its goal was closed ('spent' holds): kept out of every goal until the statement
  // shows it sold or the FD closed (the hold shrinks to nothing), for at most SPENT_DAYS (utils/goalSetAside.js).
  // Older first, before the locks, so a sale comes off the oldest first.
  const held = {}
  for (const [key, sa] of Object.entries(setAside || {}).filter(([, x]) => x?.spent && Array.isArray(x.items)).sort((a, b) => String(a[1].date).localeCompare(String(b[1].date)))) {
    let now2 = 0
    const rows = []
    const hold = (it, v) => { const x = Math.min(it.left, v); if (x > 0.5) { it.left -= x; now2 += x } return x > 0.5 ? x : 0 }
    for (const e of sa.items) {
      const it = e.units > 0 ? lockItem(e.id) : its.find((i) => i.id === e.id)
      if (!it) continue   // sold out / closed: nothing left to hold
      if (e.units > 0) {
        // what the holding lost since the close (unitsAt) comes off the hold first, whatever the sale's date
        const drop = Math.max(0, (Number(e.unitsAt) || e.units) - it.units - (usedDrop[e.id] || 0))
        const gone = Math.min(e.units, drop); usedDrop[e.id] = (usedDrop[e.id] || 0) + gone
        const u = e.units - gone, px = it.units > 0 ? it.value / it.units : 0
        const v = u > 1e-4 && px > 0 ? hold(it, Math.min(u, it.units) * px) : 0
        if (v) rows.push({ id: it.id, kind: 'units', units: u, value: v, eq: it.eq })
        continue
      }
      const base = Number(e.value) || 0
      const drop = Math.max(0, (Number(e.total) || base) - it.value - (usedDrop[e.id] || 0))
      const gone = Math.min(base, drop); usedDrop[e.id] = (usedDrop[e.id] || 0) + gone
      const v = hold(it, base - gone); if (v) rows.push({ id: e.id, kind: 'other', value: v })
    }
    held[key] = { spent: true, goalId: sa.goalId, goalName: sa.goalName, date: sa.date, now: now2, rows }
  }
  const dayOfLock = (g) => String(setAside?.[g.goalId]?.date || '')
  for (const g of live.slice().sort((a, b) => dayOfLock(a).localeCompare(dayOfLock(b)))) {
    const sa = setAside?.[g.goalId]
    if (!sa || sa.spent || !Array.isArray(sa.items) || !sa.items.length) continue
    // a goal paid over several years: only this year's part is locked; the later parts stay open and keep
    // taking from the pool like any goal (with their own glide path), so they are not left short
    const multi = spendsOverYears(g)
    const st = lock?.[g.goalId]
    const given = (lockGiven[g.goalId] = {})
    const left = st?.units || Object.fromEntries(sa.items.filter((e) => e.units > 0).map((e) => [e.id, Number(e.units)]))
    let was = 0, now2 = 0, withdrawn = Number(st?.withdrawn) || 0, cashLeft = 0
    const rows = []
    for (const e of sa.items) {
      const base = Number(e.value) || 0
      was += base
      if (e.units > 0) continue
      // an FD / cash: what it lost since the lock (closed, or lowered by hand) was withdrawn; interest stays with it
      const it = its.find((i) => i.id === e.id)
      if (!it) {
        // not there any more: closed or deleted (when the deposits loaded at all; else not known yet, still locked)
        if (otherKnown) withdrawn += base; else cashLeft += base
        rows.push({ id: e.id, kind: 'other', locked: base, value: 0, gone: otherKnown ? base : 0 })
        continue
      }
      const drop = Math.max(0, (Number(e.total) || base) - it.value - (usedDrop[e.id] || 0))
      const gone = Math.min(base, drop)
      usedDrop[e.id] = (usedDrop[e.id] || 0) + gone
      withdrawn += gone
      const v = give(g, it, Math.min(it.left, base - gone))
      now2 += v; cashLeft += base - gone; given[e.id] = (given[e.id] || 0) + v
      rows.push({ id: e.id, kind: 'other', locked: base, value: v, gone })
    }
    for (const [id, u] of Object.entries(left)) {
      if (!(u > 1e-4)) continue
      const it = lockItem(id)
      const px = it && it.units > 0 ? it.value / it.units : 0
      const v = px > 0 ? give(g, it, Math.min(it.left, Math.min(u, it.units) * px)) : 0
      now2 += v; if (it) given[it.id] = (given[it.id] || 0) + v
      rows.push({ id: it ? it.id : id, kind: 'units', units: u, value: v, eq: it ? it.eq : 0, moved: !sa.items.some((e) => e.id === id) })
    }
    withdrawn = Math.round(withdrawn)
    const unitsLeft = Object.values(left).reduce((t, u) => t + (u > 1e-4 ? u : 0), 0)
    const need = lockNeed(g)
    // done: everything locked is gone (the statement shows it sold, the FD closed), or the rupees withdrawn reach what
    // the goal needed (prices rose and fewer units were enough: the rest goes back to the other goals)
    const done = withdrawn > 0 && (withdrawn >= need * 0.98 || (unitsLeft <= 1e-3 && cashLeft < 1))
    aside[g.goalId] = { was, now: now2, withdrawn, need, done, goneShare: was > 0 ? Math.min(1, withdrawn / was) : 0, date: sa.date,
      rows: rows.sort((a, b) => (a.eq ?? 0) - (b.eq ?? 0) || b.value - a.value), sales: st?.sales || [], moved: st?.moved || [] }
    if (multi) meta[g.goalId].want = Math.max(0, meta[g.goalId].want - withdrawn) // what was already paid out is not refilled
    else {
      // what was withdrawn is spent; if the lock holds less than the rest, the goal takes what it misses from the
      // money for goals, first after the emergency fund (the top-up below); else it keeps exactly its lock
      meta[g.goalId].want = Math.max(0, meta[g.goalId].want - withdrawn)
      if (need - now2 - withdrawn <= Math.max(1000, need * 0.01)) kept.add(g.goalId)
    }
  }
  for (const g of live.filter(past)) {
    // a goal set aside already holds its set-aside; a goal paid over several years takes its later parts from the
    // pool below (its saved links would add the same money again, and it would grow on every load)
    if (kept.has(g.goalId) || aside[g.goalId]) continue
    const ms = (reserved || []).filter((m) => m.goalId === g.goalId && Number(m.allocationPct) > 0)
    if (!ms.length) continue
    kept.add(g.goalId)
    // its share of each portfolio, from that portfolio's safest funds first: the pool gave a near goal its safe money
    // first, so this is what it held the day before (not the same % of every fund, which would swap its liquid
    // fund for equity on the day it is needed)
    for (const m of ms) {
      const subs = its.filter((i) => i.parent === m.portfolioId).sort((x, y) => x.eq - y.eq)
      let need = subs.reduce((t, it) => t + it.value, 0) * Number(m.allocationPct) / 100
      for (const it of subs) { if (need <= 0.5) break; need -= give(g, it, Math.min(it.left, need)) }
    }
  }
  const open = (g) => !kept.has(g.goalId)

  // retirement-only money (EPF, PPF, NPS) belongs to the owner's retirement goal in full (the first retirement
  // goal when its owner has none); with no retirement goal it is not used
  const rets = byDate.filter(isRet)
  const retOf = (it) => rets.find((g) => own(g, it)) || rets[0]
  const lockedSip = {}
  for (const it of its.filter((i) => i.kind === 'retirement')) { const g = retOf(it); if (g) { const v = give(g, it, it.left); lockedSip[g.goalId] = (lockedSip[g.goalId] || 0) + (Number(it.monthly) || 0) * (it.value > 0 ? v / it.value : 0) } }
  // a retirement goal's EPF / PPF / NPS are part of what it holds and grow on their own (8%, with their monthly
  // contributions): what it still wants in money that can move is worked out with them
  for (const g of rets) { const m = meta[g.goalId]; if (m.got > 0 && open(g)) m.want = goalWant(g, now, { locked: m.got, lockedSip: lockedSip[g.goalId] || 0 }).want }
  // money that came from EPF / PPF / NPS stays with retirement first; for someone already retired see below (after the
  // caps: college is not left with nothing)
  const hasRetired = (g) => !!g && isRet(g) && yearsTo(g, now) <= 0
  for (const it of its.filter((i) => i.fromRetirement && !hasRetired(retOf(i)))) { const g = retOf(it); if (g) { const m = meta[g.goalId]; give(g, it, Math.max(0, m.want - m.got)) } }

  // a child's own money stays with that child's own goals first (nearest first); what they don't need joins the pot
  for (const it of its.filter((i) => i.kidGoal)) for (const g of byDate) { if (open(g) && own(g, it)) give(g, it, Math.min(it.left, room(g))) }

  // When money is short: the emergency fund first, then the nearest goal first. A near goal is paid first in real
  // life, and a far goal has the most time to catch up, so a gap shows on the farthest goal. What a goal is given here
  // is its cap; below it takes that as safe money (near goals) and equity (far goals). The emergency fund holds safe
  // money only: what it cannot take (no safe money left) goes to the other goals that are still short (D).
  // Retirement is paid month by month: up to the last payment of a later goal it only comes first with what is lived on
  // until then; the goal comes next, and the later years of retirement after every goal with a date.
  let avail = its.filter((i) => i.kind !== 'retirement').reduce((t, i) => t + i.left, 0)
  for (const [g, share] of paidInOrder(capOrder, now)) {
    if (!open(g)) continue
    const m = meta[g.goalId], cap = m.cap ?? m.got
    const x = Math.min(avail, Math.max(0, m.want * share - cap)); m.cap = cap + x; avail -= x
  }

  // Someone already retired lives from this money now: 2 years of it (the Income bucket) comes from cash before any goal
  // takes it, and EPF / PPF (or what was taken out of them) goes to retirement before the other money.
  for (const g of rets.filter((r) => hasRetired(r) && open(r))) {
    from(g, pool.filter((i) => i.cash), Math.max(0, getRetirementExpenseBasis(g, now).monthlyExpense * INCOME_MONTHS))
    for (const it of its.filter((i) => i.fromRetirement && retOf(i) === g)) give(g, it, room(g))
  }

  // A. safe part, in the same order (near goals, then the emergency fund, then the rest; whoever owns the money)
  for (const g of byDate) { if (!open(g)) continue; const m = meta[g.goalId]; fromSafe(g, safeItems, m.want * (1 - m.eq) - m.gotSafe) }
  // B. equity part, farthest goal first; the emergency fund never takes equity.
  //    First each goal takes only its own member's equity (Priya's retirement takes Priya's portfolio), then the rest.
  for (const round of [true, false]) {
    ownOnly = round
    for (const g of farFirst) { if (isEF(g) || !open(g)) continue; const m = meta[g.goalId]; from(g, eqItems, m.want * m.eq - m.gotEq) }
  }
  ownOnly = false
  // C. whatever a goal still needs, from what is left (near goals prefer safe money)
  for (const g of byDate) { if (!open(g)) continue; const m = meta[g.goalId]; from(g, isEF(g) ? safeItems : m.eq < 0.5 ? [...safeItems, ...eqItems] : [...eqItems, ...safeItems], m.want - m.got) }
  // D. what the emergency fund could not take (it never holds equity) goes to the goals still short, nearest first
  for (const g of byDate) {
    if (isEF(g) || !open(g)) continue
    const m = meta[g.goalId]
    if (m.got < m.want - 0.5) { m.cap = Math.max(m.cap ?? 0, m.want); from(g, m.eq < 0.5 ? [...safeItems, ...eqItems] : [...eqItems, ...safeItems], m.want - m.got) }
  }
  // money left over is NOT pushed into goals: each goal holds what it needs today (with its SIP), and the rest is
  // "extra" — shown once for the family (lower a SIP, or start a new goal). So no goal is ahead while another is
  // short; only EPF / PPF / NPS (retirement only, never moved) can leave retirement ahead.

  // a locked goal that was short took what it missed from the money for goals: listed with its lock (to withdraw too)
  for (const [gid, a] of Object.entries(aside)) {
    const g = live.find((x) => x.goalId === gid)
    if (!g || kept.has(gid) || spendsOverYears(g)) continue
    for (const [id, v] of Object.entries(take[gid])) {
      const extra = v - (lockGiven[gid]?.[id] || 0)
      if (!(extra > 0.5)) continue
      const it = its.find((i) => i.id === id); if (!it) continue
      const u = it.units > 0 ? (extra / it.value) * it.units : 0
      const same = a.rows.find((x) => x.id === id)   // more of a fund it already locks: one row
      if (same) { same.value += extra; if (u) same.units = (Number(same.units) || 0) + u; same.topUp = (same.topUp || 0) + extra }
      else a.rows.push(u ? { id, kind: 'units', units: u, value: extra, eq: it.eq, topUp: extra } : { id, kind: 'other', locked: extra, value: extra, gone: 0, topUp: extra })
      a.now += extra; a.topUp = (a.topUp || 0) + extra
    }
    a.rows.sort((x, y) => (x.eq ?? 0) - (y.eq ?? 0) || y.value - x.value)
  }

  // what each goal holds, by fund / share / deposit (used to set a goal aside on its date)
  const bySub = {}
  for (const g of live) bySub[g.goalId] = Object.entries(take[g.goalId]).map(([id, v]) => {
    const it = its.find((i) => i.id === id)
    return { id, value: Math.round(v), units: it && it.units > 0 ? Math.round((v / it.value) * it.units * 10000) / 10000 : 0, eq: it ? it.eq : 0, total: it ? Math.round(it.value) : 0 }
  }).filter((x) => x.value > 0)
  const itemOf = Object.fromEntries((items || []).map((i) => [i.id, i]))
  const parentOf = Object.fromEntries(its.map((i) => [i.id, i.parent]))
  // back to whole investments (the goal links stay per portfolio / investment)
  for (const g of live) {
    const t = {}
    for (const [id, v] of Object.entries(take[g.goalId])) { const p = parentOf[id] || id; t[p] = (t[p] || 0) + v }
    take[g.goalId] = t
  }
  const mappings = []
  for (const g of live) for (const [id, v] of Object.entries(take[g.goalId])) {
    const it = itemOf[id]; if (!it || !(it.value > 0)) continue
    const pct = Math.round(v / it.value * 10000) / 100
    if (pct >= 0.01) mappings.push({ goalId: g.goalId, portfolioId: id, allocationPct: pct, investmentType: it.type })
  }
  const freeIts = its.filter((i) => i.kind !== 'retirement' && i.left > 0.5)
  const extra = freeIts.reduce((t, i) => t + i.left, 0)
  const extraEq = freeIts.reduce((t, i) => t + i.left * i.eq, 0)
  const ex = {}
  for (const i of freeIts) { const e = ex[i.parent] || (ex[i.parent] = { id: i.parent, name: i.name, type: i.type, value: 0, eqv: 0, opened: !!i.opened }); e.value += i.left; e.eqv += i.left * i.eq }
  const extraItems = Object.values(ex).map((e) => ({ id: e.id, name: e.name, type: e.type, value: e.value, eq: e.value > 0 ? e.eqv / e.value : 0, opened: e.opened }))
  return { mappings, take, bySub, aside, held, byGoal: meta, left: its.reduce((t, i) => t + i.left, 0), extra, extraEq, extraItems }
}

/**
 * The order the goals' money is paid out in, when it is short: [[goal, the share of what it wants reached by then]].
 * goals: the emergency fund first, then by date. A retirement goal before a goal with a date gives way after the living
 * costs up to that goal's last payment; what is left of it comes at the end (one retirement after the other, by date).
 */
export function paidInOrder(goals, now = new Date()) {
  const rets = goals.filter(isRet), out = []
  goals.forEach((g, i) => {
    if (isRet(g)) return
    const lastPay = Math.max(0, yearsTo(g, now)) + Math.max(1, Number(g.payYears) || 1) - 1
    for (const r of rets) if (goals.indexOf(r) < i) { const s = livingShare(r, lastPay - Math.max(0, yearsTo(r, now)), now); if (s > 0) out.push([r, s]) }
    out.push([g, 1])
  })
  return [...out, ...rets.map((r) => [r, 1])]
}

/** True when two sets of links differ enough to be worth saving (a new / dropped link, or a share 2+ points off). */
export function linksChanged(a, b) {
  const key = (m) => m.goalId + '|' + m.portfolioId
  // the sheet hands shares back as whole numbers, so a share under 0.5% reads as 0: treat it as no link
  const A = Object.fromEntries((a || []).filter((m) => Number(m.allocationPct) >= 0.5).map((m) => [key(m), Number(m.allocationPct)]))
  const B = Object.fromEntries((b || []).filter((m) => Number(m.allocationPct) >= 0.5).map((m) => [key(m), Number(m.allocationPct)]))
  const keys = new Set([...Object.keys(A), ...Object.keys(B)])
  for (const k of keys) { if (!(k in A) || !(k in B)) return true; if (Math.abs(A[k] - B[k]) >= 2) return true }
  return false
}
