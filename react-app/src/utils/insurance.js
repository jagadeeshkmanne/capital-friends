// Insurance policies: whom each one covers (a family floater has several people), when its next premium or renewal is due and
// when it ends, and in which order a family uses its health covers: the base policies first, then a top-up or super top-up for
// the part of the bill above its deductible. All kept in the policy's Dynamic Fields, so the sheet needs no new columns:
//   startDate, renewalDate (the next premium of a life policy; the day any other policy is valid until), maturityDate (life),
//   covers: ['MEM-001', …], healthKind: 'topup' | 'super' ('' = base), deductible.
// No React here (tests: insurance.test.js).
import { toDay, addMonths, dayText } from './moneyLent.js'
import { isHealth, isLife, fromOffice } from '../data/insuranceEmergency.js'

const DAY = 864e5, num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0)
export function dynOf(p) { let d = p?.dynamicFields; try { if (typeof d === 'string') d = JSON.parse(d || '{}') } catch { d = {} } return d && typeof d === 'object' ? d : {} }
const live = (p) => (p?.status || 'Active') === 'Active'

/** the members a policy covers: the ones ticked on it, or the one it was added for */
export function coversOf(p) { const c = dynOf(p).covers, l = Array.isArray(c) ? c.map(String).filter(Boolean) : []; return l.length ? l : p?.memberId ? [String(p.memberId)] : [] }
export const coversPerson = (p, id) => coversOf(p).includes(id)

// ── health: base, top-up, super top-up ──
export const HEALTH_KINDS = { base: ['Base policy', 'Pays first'], topup: ['Top-up', 'Pays above its deductible, each hospital bill on its own'], super: ['Super top-up', 'Pays above its deductible, all bills of the year added up'] }
export const healthKind = (p) => (['topup', 'super'].includes(dynOf(p).healthKind) ? dynOf(p).healthKind : 'base')
export const deductibleOf = (p) => (healthKind(p) === 'base' ? 0 : num(dynOf(p).deductible))

/** The health covers of one person (or of all policies given) in the order to use them:
 *  { steps: [{ p, kind, from, to }], total, gaps: [{ from, to }] } (amounts of one hospital bill). The office's cover is first, so
 *  the family's own policy keeps its no-claim bonus; then the family's own, the biggest first; then the top-ups, by deductible.
 *  A gap is a part of the bill no policy pays: a top-up that begins above what the policies before it cover. */
export function healthOrder(policies, id) {
  const mine = (policies || []).filter((p) => live(p) && isHealth(p.policyType) && (!id || coversPerson(p, id)))
  const base = mine.filter((p) => healthKind(p) === 'base').sort((a, b) => fromOffice(b) - fromOffice(a) || num(b.sumAssured) - num(a.sumAssured))
  const tops = mine.filter((p) => healthKind(p) !== 'base').sort((a, b) => deductibleOf(a) - deductibleOf(b) || num(b.sumAssured) - num(a.sumAssured))
  const steps = [], gaps = []
  let at = 0
  for (const p of [...base, ...tops]) {
    const from = Math.max(at, deductibleOf(p)), to = from + num(p.sumAssured)
    if (from > at) gaps.push({ from: at, to: from })
    steps.push({ p, kind: healthKind(p), office: fromOffice(p), from, to }); at = to
  }
  return { steps, gaps, total: steps.reduce((s, x) => s + num(x.p.sumAssured), 0) }
}
/** The people with the same covers together: [{ people: [ids], steps, gaps, total }], the most covers first; bare: the ids with none */
export function healthGroups(policies, ids) {
  const by = new Map(), bare = []
  for (const id of ids || []) {
    const o = healthOrder(policies, id)
    if (!o.steps.length) { bare.push(id); continue }
    const key = o.steps.map((s) => s.p.policyId).join('|')
    if (!by.has(key)) by.set(key, { people: [], ...o }); by.get(key).people.push(id)
  }
  return { groups: [...by.values()].sort((a, b) => b.steps.length - a.steps.length || b.people.length - a.people.length), bare }
}

/** Who uses which cover, in words, for the family's plan: [{ who: 'Ravi and Ananya', text: 'ICICI Lombard Group Mediclaim from the
 *  office (₹5 L), then Star Health Super Surplus above ₹15 L' }]. Empty when one policy covers everyone, or when an older policy
 *  does not say yet whom it covers. inr: the amount in words */
export function coverWords(policies, people, inr) {
  const health = (policies || []).filter((p) => live(p) && isHealth(p.policyType)), name = Object.fromEntries((people || []).map((m) => [m.memberId, String(m.memberName || '').trim().split(/\s+/)[0]]))
  if (!health.length || (people.length > 1 && !health.every((p) => Array.isArray(dynOf(p).covers)))) return []
  const { groups, bare } = healthGroups(health, people.map((m) => m.memberId)), and = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`), who = (ids) => and(ids.map((id) => name[id]))
  if (!groups.length || (groups.length === 1 && groups[0].steps.length < 2 && !bare.length)) return []
  const say = (s, k) => `${k ? 'then ' : ''}${policyWords(s.p)}${s.office ? ' from the office' : ''} ${s.kind === 'base' ? `(${inr(num(s.p.sumAssured))})` : `above ${inr(s.from)}`}`
  return [...groups.map((g) => ({ who: who(g.people), text: g.steps.map(say).join(', ') })), ...(bare.length ? [{ who: who(bare), text: 'no health cover in the app' }] : [])]
}
/** a policy by its company and name, the company once: "Niva Bupa ReAssure", "Star Super Surplus" */
export function policyWords(p) { const c = String(p?.company || '').trim(), n = String(p?.policyName || '').trim(); return !c || !n ? n || c || String(p?.policyType || '') : n.toLowerCase().startsWith(c.toLowerCase().split(/\s+/)[0]) ? n : `${c} ${n}` }

// ── its dates ──
const MONTHS = { Monthly: 1, Quarterly: 3, 'Half-Yearly': 6, 'Half Yearly': 6, 'One time': 0 }
/** how often a premium is paid, in months (0: paid once) */
export const premiumMonths = (p) => MONTHS[p?.premiumFrequency] ?? 12

/** The next premium of a life policy, or the day another policy is valid until: { date, days, months, late, once } or null.
 *  A premium paid in parts of a year goes to its next date by itself. A yearly one waits: once its day has passed it is late,
 *  until the family says it was paid (renewed below), so a policy never lapses unseen. once: a trip's cover just ends. */
export function dueOf(p, now = new Date()) {
  const x = dynOf(p), today = toDay(now), ends = toDay(x.maturityDate), months = isLife(p?.policyType) ? premiumMonths(p) : 12
  const first = toDay(x.renewalDate)
  if (!first || (isLife(p?.policyType) && !months)) return null
  let date = first
  if (months < 12) for (let k = 1; date < today; k++) date = addMonths(first, k * months)   // from its first day, so the 31st stays the 31st
  if (isLife(p?.policyType) && ends && date >= ends) return null   // the last premium was before it matures
  const once = /travel/i.test(p?.policyType || '')
  return { date, days: Math.round((date - today) / DAY), months, late: date < today && !once, once }
}
/** the day a life policy matures, or a term cover ends: { date, days } or null */
export function endOf(p, now = new Date()) { const d = isLife(p?.policyType) ? toDay(dynOf(p).maturityDate) : null; return d && { date: d, days: Math.round((d - toDay(now)) / DAY) } }
/** its dates after "Paid" or "Renewed": on by a year (or its part of one), and the new policy year's first day */
export function renewed(p) {
  const x = dynOf(p), d = toDay(x.renewalDate); if (!d) return x
  const next = dayText(addMonths(d, isLife(p?.policyType) ? premiumMonths(p) || 12 : 12))
  return isLife(p?.policyType) ? { ...x, renewalDate: next } : { ...x, startDate: dayText(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)), renewalDate: next }
}
/** valid for so many years from its first day: 12 Jan 2027 for one year is until 11 Jan 2028 */
export function validFor(start, years) { const d = toDay(start); if (!d) return ''; const e = addMonths(d, years * 12); return dayText(e.getDate() === d.getDate() ? new Date(e.getFullYear(), e.getMonth(), e.getDate() - 1) : e) }
