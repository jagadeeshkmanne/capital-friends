// The road for all goals together (Goals page): year by year from today until the last goal, and retirement's
// income after it. Each year says what happens (money moves to safe funds as a goal comes near, the retirement
// buckets fill, a goal is paid, retirement income starts) and how much of all the goals' money should be in equity
// and how much in safe funds that year: each goal's expected value that year × its glide path that year
// (retirement's last 5 years and after: its Income + Stability buckets). The money is shared, so it is one road.
import { goalRoad, projectValue } from './goalPlan'
import { getGoalAllocation } from '../data/glidePath'
import { retirementSafeShare } from './retirementBuckets'

const isEF = (g) => g?.goalType === 'Emergency Fund'
const LOCKED_RX = /\b(epf|ppf|nps|vpf|sukanya|ssy)\b/i
/** Share of a goal's money in EPF / PPF / NPS: safe, and never sold, so its equity can't go above the rest. */
const lockedShare = (p) => {
  const locked = (p.att?.items || []).filter((it) => it.kind === 'other' && LOCKED_RX.test(it.holding?.investmentType || '')).reduce((t, it) => t + (it.value || 0), 0)
  return p.has > 0 ? Math.min(1, locked / p.has) : 0
}
const yearOf = (g) => new Date(g.targetDate).getFullYear()
const ORDER = { safer: 0, ease: 1, bucket: 2, goal: 3, spend: 4 }

/** Equity share (0..1) a goal's plan wants in a given year (yl = whole years left then). */
function planEq(p, yl, value) {
  if (isEF(p.goal)) return 0
  if (p.isRet) {
    const s = retirementSafeShare(p.goal, yl, value)
    if (s != null) return 1 - s
  }
  if (!(yl > 0)) return p.isRet ? 0.75 : 0
  return getGoalAllocation(p.goal, yl).equity / 100
}

/**
 * @param plans    buildGoalPlan(...).goals (pool mode)
 * @returns rows [{ y, y1?, today?, items: [{ k, p, goal, amount?, eq0?, eq?, bucket? }], eq, safe }] — eq / safe in ₹
 */
export function familyRoad(plans, nowYear = new Date().getFullYear(), today = null) {
  const live = (plans || []).filter((p) => p?.goal?.targetDate && Number.isFinite(new Date(p.goal.targetDate).getTime()) && (p.target > 0 || p.has > 0))
  const events = []
  for (const p of live) {
    if (isEF(p.goal)) continue   // the emergency fund is kept safe all the time: nothing moves on its road
    let stops = []
    try { stops = goalRoad(p, nowYear) } catch { stops = [] }
    // retirement held mostly in EPF / PPF / NPS is already safer than its glide path: no "move to safe funds" for it
    const cap = p.isRet ? (1 - lockedShare(p)) * 100 : 100
    for (const s of stops) {
      if (s.k === 'today' || s.k === 'quiet') continue
      if ((s.k === 'safer' || s.k === 'ease') && cap <= (s.eq ?? 100) + 0.5) continue
      if (s.k === 'goal' && p.years <= 0 && !p.isRet) continue   // date already reached: it is in This month's steps
      events.push({ k: s.k, y: s.y0 || s.y, y1: s.y0 ? s.y : null, p, goal: p.goal, amount: s.amount ?? (s.k === 'goal' && !p.isRet ? p.target : null), eq0: s.eq0, eq: s.eq, bucket: s.bucket || null })
    }
  }
  // what all goals should hold that year, in ₹ (expected values, each goal's plan for that year)
  const mixOf = (y) => {
    let eq = 0, safe = 0
    for (const p of live) {
      const end = yearOf(p.goal)
      if (y > end && !(p.isRet && y === end)) continue   // paid out (retirement: its income years are not projected)
      const v = y === nowYear ? p.has : projectValue({ has: p.has, sip: p.sip || 0, annualReturn: p.r || 0.1, years: y - nowYear })
      const e = Math.min(y === nowYear && p.eqTarget != null ? p.eqTarget / 100 : planEq(p, end - y, v), 1 - lockedShare(p))
      eq += v * e; safe += v * (1 - e)
    }
    return { eq: Math.round(eq), safe: Math.round(safe) }
  }
  // one row per year: the buckets' range of years becomes one row each ("year 2 of 5")
  const byYear = {}
  for (const e of events) {
    if (e.y1) {
      const n = e.y1 - e.y + 1
      for (let y = e.y; y <= e.y1; y++) (byYear[y] = byYear[y] || []).push({ ...e, y, y1: null, of: [y - e.y + 1, n] })
    } else (byYear[e.y] = byYear[e.y] || []).push(e)
  }
  const last = Math.max(nowYear, ...events.map((e) => e.y1 || e.y))
  // today: the same numbers as This month (the family plan), when given
  const rows = [{ y: nowYear, today: true, items: byYear[nowYear] || [], ...(today && today.eq + today.safe > 0 ? { eq: Math.round(today.eq), safe: Math.round(today.safe) } : mixOf(nowYear)) }]
  for (let y = nowYear + 1; y <= last; y++) {
    const items = (byYear[y] || []).sort((a, b) => (ORDER[a.k] - ORDER[b.k]) || (yearOf(a.goal) - yearOf(b.goal)))
    rows.push({ y, items, quiet: !items.length, ...mixOf(y) })
  }
  for (const r of rows) r.items.sort((a, b) => (ORDER[a.k] - ORDER[b.k]) || (yearOf(a.goal) - yearOf(b.goal)))
  return rows
}
