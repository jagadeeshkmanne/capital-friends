// Extra goal settings kept in the Settings tab (key GoalExtras, JSON { goalId: { repeat, payYears } }), so the
// Goals sheet keeps its columns and nothing changes for goals that don't use them.
//   repeat   — years until the goal comes again (0 = once): closing it adds the next one automatically
//   payYears — the amount is paid over this many years from the goal date (college fees: 4), 1 = all at once

export function readGoalExtras(settings) {
  try { const o = JSON.parse(settings?.GoalExtras || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {} } catch { return {} }
}

/** goalList with repeatYears / payYears on each goal (from the settings) */
export function withGoalExtras(goalList, settings) {
  if (!Array.isArray(goalList)) return goalList
  const ex = readGoalExtras(settings)
  if (!Object.keys(ex).length) return goalList
  return goalList.map((g) => {
    const e = ex[g.goalId]
    if (!e) return g
    const repeatYears = Math.max(0, Math.round(Number(e.repeat) || 0)), payYears = Math.max(1, Math.round(Number(e.payYears) || 1))
    const orig = e.orig && Number(e.orig.amount) > 0 ? { origAmount: Number(e.orig.amount), origPayYears: Math.max(1, Number(e.orig.payYears) || 1) } : {}
    return repeatYears || payYears > 1 || orig.origAmount ? { ...g, repeatYears, payYears, ...orig } : g
  })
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
