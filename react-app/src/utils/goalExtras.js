// Extra goal settings kept in the Settings tab (key GoalExtras, JSON { goalId: { repeat, payYears } }), so the
// Goals sheet keeps its columns and nothing changes for goals that don't use them.
//   repeat   — years until the goal comes again (0 = once): closing it adds the next one automatically
//   payYears — the amount is paid over this many years from the goal date (college fees: 4), 1 = all at once
//   picked   — payYears was chosen in the goal form (so "All at once" on an education goal is kept as chosen)
//   asOf     — retirement: the day its "monthly expenses (today)" were saved (yyyy-mm-dd), so its buckets grow those
//              expenses with inflation from the same day as its target (utils/retirementBuckets.js expenseAsOf)
//   spend, inc, some — retirement: what its monthly amount was made from: ₹ a month the home spends for life, ₹ a month
//              that keeps coming (rent, pension), and lines that end later (utils/retireNeed.js). The sheet's monthly
//              expenses are what savings pay: spend − inc
//   noInc    — retirement: "Leave it out" was chosen when the app asked to count the rent / pension

const amt = (v) => Math.max(0, Math.round(Number(v) || 0))
/** The lines that end later, kept short: [{ name, amount, end }] (at most 12) */
const someOf = (list) => (Array.isArray(list) ? list : []).filter((x) => x && Number(x.amount) && Number(x.end) > 0).slice(0, 12)
  .map((x) => ({ name: String(x.name || '').slice(0, 40), amount: Math.round(Number(x.amount)), end: Math.round(Number(x.end)) }))

export function readGoalExtras(settings) {
  try { const o = JSON.parse(settings?.GoalExtras || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {} } catch { return {} }
}

/**
 * The GoalExtras map after saving one goal's extras from the goal form ({ repeat, payYears, picked, orig, asOf, spend, inc, some, noInc }).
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
  // a retirement goal: what its monthly amount was made from
  if (amt(extras.spend) > 0) { e.spend = amt(extras.spend); if (amt(extras.inc) > 0) e.inc = amt(extras.inc); const some = someOf(extras.some); if (some.length) e.some = some }
  if (extras.noInc) e.noInc = true
  const next = { ...(all || {}) }
  if (e.repeat === 0 && e.payYears === 1 && !e.orig && !e.asOf && !e.picked && !e.spend && !e.noInc) {
    if (!next[goalId]) return null
    delete next[goalId]
  } else {
    // the same extras as saved: nothing to write
    const norm = (x) => JSON.stringify([Number(x?.repeat) || 0, Math.max(1, Number(x?.payYears) || 1), x?.orig ? [Number(x.orig.amount) || 0, Number(x.orig.payYears) || 1] : null, x?.asOf || null, !!x?.picked, amt(x?.spend), amt(x?.inc), someOf(x?.some), !!x?.noInc])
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

/** What a retirement goal's monthly amount was made from: { spend, inc, some }, or null. Only when it still adds up to
 *  the goal's own monthly expenses (changed somewhere else since: the goal's own number counts). */
export function retPayOf(g, e) {
  if (g?.goalType !== 'Retirement' || !(amt(e?.spend) > 0)) return null
  const spend = amt(e.spend), inc = amt(e.inc)
  if (Math.abs(Math.max(0, spend - inc) - (Number(g.monthlyExpenses) || 0)) > 1) return null
  return { spend, inc, some: someOf(e.some) }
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
    const retPay = retPayOf(g, e)
    if (!(repeatYears || payYears > 1 || orig.origAmount || asOf.expenseAsOf || retPay)) return g
    changed = true
    return { ...g, repeatYears, payYears, ...orig, ...asOf, ...(retPay ? { retPay } : {}) }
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
