// Extra goal settings kept in the Settings tab (key GoalExtras, JSON { goalId: { repeat, payYears } }), so the
// Goals sheet keeps its columns and nothing changes for goals that don't use them.
//   repeat   — years until the goal comes again (0 = once): closing it adds the next one automatically
//   payYears — the amount is paid over this many years from the goal date (college fees: 4), 1 = all at once
//   picked   — payYears was chosen in the goal form (so "All at once" on an education goal is kept as chosen)
//   asOf     — retirement: the day its "monthly expenses (today)" were saved (yyyy-mm-dd), so its buckets grow those
//              expenses with inflation from the same day as its target (utils/retirementBuckets.js expenseAsOf)

export function readGoalExtras(settings) {
  try { const o = JSON.parse(settings?.GoalExtras || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {} } catch { return {} }
}

/**
 * The GoalExtras map after saving one goal's extras from the goal form ({ repeat, payYears, picked, orig, asOf }).
 * picked is kept: "All at once" chosen for an education goal must stay 1 year (without it the goal falls back to the
 * 4-year default). A goal with nothing to keep is dropped from the map. null: nothing changes.
 */
export function nextGoalExtras(all, goalId, extras) {
  if (!goalId || !extras) return null
  const e = { repeat: Math.max(0, Number(extras.repeat) || 0), payYears: Math.max(1, Number(extras.payYears) || 1) }
  // orig: the full amount and years of a goal paid over several years, so a repeat starts again from them
  if (extras.orig && Number(extras.orig.amount) > 0) e.orig = { amount: Math.round(Number(extras.orig.amount)), payYears: Math.max(1, Number(extras.orig.payYears) || 1) }
  // asOf: the day a retirement goal's monthly expenses were saved (its buckets grow them from that day)
  if (extras.asOf && /^\d{4}-\d{2}-\d{2}$/.test(String(extras.asOf))) e.asOf = String(extras.asOf)
  if (extras.picked) e.picked = true
  const next = { ...(all || {}) }
  if (e.repeat === 0 && e.payYears === 1 && !e.orig && !e.asOf && !e.picked) {
    if (!next[goalId]) return null
    delete next[goalId]
  } else {
    // the same extras as saved: nothing to write
    const norm = (x) => JSON.stringify([Number(x?.repeat) || 0, Math.max(1, Number(x?.payYears) || 1), x?.orig ? [Number(x.orig.amount) || 0, Number(x.orig.payYears) || 1] : null, x?.asOf || null, !!x?.picked])
    if (next[goalId] && norm(next[goalId]) === norm(e)) return null
    next[goalId] = e
  }
  return next
}

/** Years a goal is paid over when none was chosen: education (college fees) over 4 years, every other goal at once. */
export const defaultPayYears = (g) => (/education/i.test(String(g?.goalType || '')) ? 4 : 1)

/**
 * The years a goal is paid over. Kept as saved when it was chosen in the goal form, when the goal is part-paid, or
 * when it is more than 1. Otherwise the goal type's default: an education goal saved before this choice existed
 * ("All at once" was only the form's starting value) is planned over 4 years.
 */
export function payYearsOf(g, e) {
  const n = Math.max(1, Math.round(Number(e?.payYears) || 1))
  return e && (e.picked || e.orig || n > 1) ? n : defaultPayYears(g)
}

/** goalList with repeatYears / payYears on each goal (from the settings); the same array when nothing changes */
export function withGoalExtras(goalList, settings) {
  if (!Array.isArray(goalList)) return goalList
  const ex = readGoalExtras(settings)
  let changed = false
  const out = goalList.map((g) => {
    const e = ex[g.goalId]
    const repeatYears = Math.max(0, Math.round(Number(e?.repeat) || 0)), payYears = payYearsOf(g, e)
    const orig = e?.orig && Number(e.orig.amount) > 0 ? { origAmount: Number(e.orig.amount), origPayYears: Math.max(1, Number(e.orig.payYears) || 1) } : {}
    const asOf = e?.asOf && /^\d{4}-\d{2}-\d{2}/.test(String(e.asOf)) ? { expenseAsOf: String(e.asOf).slice(0, 10) } : {}
    if (!(repeatYears || payYears > 1 || orig.origAmount || asOf.expenseAsOf)) return g
    changed = true
    return { ...g, repeatYears, payYears, ...orig, ...asOf }
  })
  return changed ? out : goalList
}

/**
 * Goals keep only the member's name in the sheet (the backend sends familyMemberId: ''): fill in the member's id from
 * the name, so "Viewing as <person>" shows that person's goals. "Self" is the member whose relationship is Self. A goal
 * for the whole family ("Family", or a name that is not in the family) keeps no id and shows in every view.
 */
export function withGoalMembers(goalList, members) {
  if (!Array.isArray(goalList)) return goalList
  const byName = {}
  for (const m of members || []) {
    const n = String(m.memberName || '').trim().toLowerCase()
    if (n && m.memberId) byName[n] = m.memberId
    if (String(m.relationship || '').toLowerCase() === 'self' && m.memberId && !byName.self) byName.self = m.memberId
  }
  return goalList.map((g) => {
    if (g.familyMemberId) return g
    const id = byName[String(g.familyMemberName || '').trim().toLowerCase()]
    return id ? { ...g, familyMemberId: id } : g
  })
}

export const REPEAT_OPTIONS = [
  { value: '0', label: 'Only once' }, { value: '1', label: 'Every year' }, { value: '2', label: 'Every 2 years' },
  { value: '3', label: 'Every 3 years' }, { value: '5', label: 'Every 5 years' },
]
export const PAY_OPTIONS = [
  { value: '1', label: 'All at once' }, { value: '2', label: 'Over 2 years' }, { value: '3', label: 'Over 3 years' },
  { value: '4', label: 'Over 4 years' }, { value: '5', label: 'Over 5 years' }, { value: '6', label: 'Over 6 years' },
  { value: '8', label: 'Over 8 years' }, { value: '10', label: 'Over 10 years' },
]
