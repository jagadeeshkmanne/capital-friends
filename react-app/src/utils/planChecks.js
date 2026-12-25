// "Finish your family's plan": what the plans (goals, the emergency fund, retirement, the family safety plan) still need
// from the family, in one list. The plans read everything from the other pages (Investments, Insurance, Loans, Income &
// expenses, Members); this list asks only for what is missing there, and the answer is saved on that page's own record.
// Only what no page keeps (where gold is kept, a loan's own cover, Google's Inactive Account Manager) is saved with the plan.
// Each page under Family shows how many are open (KeepUpToDate), the side menu marks the pages that have some, and the
// Safety plan lists them all.
// Each item: { key, area, group, title, detail?, act? (the button's word), to? (a page), tab? (a Safety plan tab), who?,
//   href? (outside), also? ({ act, to | tab }: a second button), fix? (answered right in the list: 'cover' | 'where' | 'knows' |
//   'iam' | 'zero' | 'premium' | 'helpline' | 'nominee' | 'whose'), id? (the record a fix is for), ask? }.
// What is too private to write down (where gold is kept, where the property papers are) is never asked for: only that the
// family knows ('knows').
//   area: the page it is changed on: 'family' | 'budget' | 'goals' | 'loans' | 'insurance' | 'other' | 'safety'.
//   group: the hard day it is for: 'hosp' | 'inc' | 'term' | 'find' | 'numbers' (GROUP_ORDER).
// planCheck also says what is already in (done: [{ group, label }]), so the list can show how far along the plan is.
import { linesToCheck, EARNED, isLive, retireYears } from './budget'
import { isStale, NUDGE_MONTHS, monthsOld, agoText } from './stale'
import { isOpenLoan, placeAsk, documentList, documentCounts, loanName, firstName } from './safetyPlan'

export const AREAS = {
  family: { title: 'Members & accounts', to: '/accounts/family' },
  budget: { title: 'Income & expenses', to: '/accounts/budget' },
  goals: { title: 'Goals', to: '/goals' },
  loans: { title: 'Loans', to: '/accounts/loans' },
  insurance: { title: 'Insurance', to: '/accounts/insurance' },
  other: { title: 'Other investments', to: '/investments/other' },
  safety: { title: 'Safety plan', to: '/accounts/safety' },
}
/** The Safety plan tab an item is for (its badge, and listed on top of that tab): where gold or a PPF is and the money's
 *  numbers on Money; a policy's premium on Hospital or Term cover; the goals and income on Income stops; whom to call on
 *  Hospital; documents, the folder and the family's sign-in on Documents. kindOf(policyId): the policy's type. */
export function tabOf(it, kindOf = () => '') {
  if (it.fix === 'where' || (it.fix === 'knows' && !['property', 'will', 'devices'].includes(it.id))) return 'money'
  if (it.key === 'safe:contacts') return 'hosp'
  if (it.area === 'goals' || it.area === 'budget') return 'inc'
  if (it.area === 'insurance' && it.group === 'numbers') return /health/i.test(kindOf(it.id) || '') ? 'hosp' : 'term'
  if (it.group === 'numbers') return 'money'
  if (it.group === 'find') return 'docs'
  return it.group
}

/** the order the list shows the groups in: the hard days first, then what keeps the numbers right */
export const GROUP_ORDER = ['hosp', 'inc', 'term', 'find', 'numbers']
const num = (v) => Number(v) || 0
// Other Investments still held: Sold, Matured and Inactive ones are not asked about
const held = (list) => (list || []).filter((x) => x && (!x.status || x.status === 'Active'))
// loans a bank or lender could have put its own cover on (not a credit card, not money from family or friends)
const COVERABLE = (l) => !/credit card|^other$|^from family or friend$/i.test(String(l.liabilityType || '').trim())
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const lakh = (v) => (v >= 1e7 ? `₹${(v / 1e7).toFixed(2)} Cr` : v >= 1e5 ? `₹${(v / 1e5).toFixed(2)} L` : `₹${Math.round(v).toLocaleString('en-IN')}`)
const isHealthType = (t) => /health/i.test(t || '')
/** below this, one hospital stay may cost more than the cover (the same bar as Action Items) */
export const HEALTH_LOW = 500000

/** The open items, in the order they are worked out (the list shows them by group). */
export function planChecks(input) { return planCheck(input).items }

/**
 * The open items and what is already in.
 * check: the lines to look at again, as useBudget works them out (each person's own retirement, removed members).
 * me: the signed-in person's email; isOwner: they set the app up (the sheet is in their Drive). The documents folder is
 * in one person's Drive: only they can upload to it, share it, and pass it on (Inactive Account Manager).
 */
export function planCheck({ budget, check, retireYear, totals, need = null, auto, goals, loans, policies, otherInvList, members, safety, me = '', isOwner = true, now = new Date() }) {
  const out = [], done = []
  const add = (area, group, key, it) => out.push({ area, group, key, ...it })
  const pass = (group, label) => done.push({ group, label })
  const s = safety || {}
  const people = (members || []).filter((m) => m && m.status !== 'Inactive')
  const nameOfId = (id) => firstName(people.find((m) => m.memberId === id)?.memberName)

  // Income & expenses: added, checked in the last 6 months, and income says whose it is
  const b = budget || { income: [], expenses: [] }
  if (!b.income.length && !b.expenses.length) add('budget', 'inc', 'budget:add', { title: 'Add your income and expenses', act: 'Add', to: '/accounts/budget',
    detail: 'Then the plan shows what the home spends, and how long the money lasts if an income stops' })
  else {
    const c = check || linesToCheck(b, retireYear, now)
    if (c.rows.length) add('budget', 'inc', 'budget:check', { title: `Check ${plural(c.rows.length, 'line')} in Income & expenses`, act: 'Check', to: '/accounts/budget?check=1',
      detail: [c.stale > 0 && `${plural(c.stale, 'amount')} not checked in 6 months`, c.whose > 0 && `${c.whose === 1 ? "1 income doesn't" : `${c.whose} incomes don't`} say whose`].filter(Boolean).join(' · ') })
    else pass('inc', 'income and expenses')
  }

  // Goals sized below what the family spends: the emergency fund (its months of spending, EMIs and premiums included),
  // and retirement (what carries on after retiring). A goal set higher than that is the family's choice: not asked.
  // only once the family's spending is in: with no expense lines the totals are just the EMIs and premiums
  const t = (b.expenses || []).length ? totals : null
  const goalsOn = (goals || []).filter((g) => g.isActive !== false)
  const ef = goalsOn.find((g) => g.goalType === 'Emergency Fund')
  if (ef && t?.out > 0) {
    const months = num(ef.emergencyMonths) || 6, want = months * t.out
    if (num(ef.targetAmount) < 0.9 * want) add('goals', 'inc', 'goal:ef-size', { title: `Raise the emergency fund goal to ${lakh(want)}`, act: 'Open goals', to: '/goals',
      detail: `It is ${lakh(num(ef.targetAmount))}. ${months} months of what the home spends is ${lakh(want)}, EMIs and premiums included` })
    else pass('inc', 'the emergency fund goal')
  }
  // retirement: every retirement goal together (a couple may have one each) against what savings must pay after retiring:
  // the family's spending for life, less the rent and pension that keep coming (utils/retireNeed.js)
  const rets = goalsOn.filter((g) => g.goalType === 'Retirement' && num(g.monthlyExpenses) > 0)
  const retMonthly = rets.reduce((a, g) => a + num(g.monthlyExpenses), 0)
  const keeps = t && need ? need.inc : 0, want = t ? Math.max(0, num(t.after) - keeps) : 0
  if (rets.length && want > 0) {
    // EMIs of loans that run past retiring are part of what carries on: said, as the goal may cover living costs only
    const emiAfter = (auto || []).filter((r) => r.group === 'emi').reduce((a, r) => a + num(r.after), 0)
    if (retMonthly < 0.9 * want) add('goals', 'numbers', 'goal:ret-size', { title: `Your retirement ${rets.length > 1 ? 'goals plan' : 'goal plans'} ${lakh(retMonthly)} a month${rets.length > 1 ? ' together' : ''}`,
      act: 'Open goals', to: '/goals', detail: `In today’s money. What you will still spend after retiring comes to ${lakh(t.after)} a month${emiAfter > 0 ? `, ${lakh(emiAfter)} of it EMIs that run past your retirement` : ''}${keeps > 0 ? `, and ${lakh(keeps)} of it is paid by ${need.incNames?.slice(0, 2).join(' and ') || 'rent or pension'}` : ''}` })
    else pass('numbers', 'the retirement goal')
  }

  // Loans: the EMI and rate (to work out close or keep), and what is owed, updated in the last 6 months. A credit card
  // needs no EMI; a loan marked Other (money from family) may have no interest; a no-cost EMI really has none (the family
  // says so right in the list, as a rate of 0 is otherwise taken as not entered).
  for (const l of (loans || []).filter(isOpenLoan)) {
    const type = String(l.liabilityType || '')
    // money from family or friends: its own form asks how it is paid back, and what is owed is worked out every day
    if (/^from family or friend$/i.test(type.trim())) { pass('numbers', 'loan rates and EMIs'); continue }
    const noEmi = !(num(l.emiAmount) > 0) && !/credit card|^other$/i.test(type)   // money from family is often paid back as and when
    const noRate = !(num(l.interestRate) > 0) && !/^other$/i.test(type) && s.loans?.[l.liabilityId]?.zero !== 'yes'
    if (noEmi || noRate) add('loans', 'numbers', `loan:${l.liabilityId}:rate`, { title: `${loanName(l)}: add its ${noEmi && noRate ? 'EMI and rate' : noEmi ? 'EMI' : 'rate'}`,
      detail: 'So the plan can work out whether to close it or keep it', act: 'Add', to: `/accounts/loans?edit=${l.liabilityId}&ask=loan:${l.liabilityId}:rate`, ...(noRate && !noEmi ? { fix: 'zero', id: l.liabilityId } : {}) })
    else if (isStale({ ...l, currentValue: l.outstandingBalance }, NUDGE_MONTHS, now)) add('loans', 'numbers', `loan:${l.liabilityId}:old`, { title: `${loanName(l)}: update what is owed`,
      detail: `Last updated ${agoText(monthsOld(l, now))}`, act: 'Update', to: `/accounts/loans?edit=${l.liabilityId}&ask=loan:${l.liabilityId}:old` })
    else pass('numbers', 'loan rates and EMIs')
  }

  // Insurance: the two covers every family needs, each earner's own term cover, each policy's premium, whose it is,
  // its claim helpline, and a term policy's nominee
  const pol = (policies || []).filter((p) => (p.status || 'Active') === 'Active')
  const term = pol.filter((p) => /term|life/i.test(p.policyType || '')), health = pol.filter((p) => isHealthType(p.policyType))
  const dyn = (p) => { const d = p.dynamicFields; if (d && typeof d === 'object') return d; try { const o = JSON.parse(d || '{}'); return (typeof o === 'string' ? JSON.parse(o) : o) || {} } catch { return {} } }
  // a cover from the office (the employer's group policy) ends when the job ends: the family needs one of its own too
  const office = (p) => dyn(p).employer === 'yes'
  // whose cover a policy is: its member, or (older policies) the member named on it
  const insured = (p) => p.memberId || people.find((m) => String(m.memberName || '').trim() && String(m.memberName).trim() === String(p.insuredMember || '').trim())?.memberId || ''
  const termOf = new Set(pol.filter((p) => /term/i.test(p.policyType || '')).map(insured).filter(Boolean))
  const ownTermOf = new Set(pol.filter((p) => /term/i.test(p.policyType || '') && !office(p)).map(insured).filter(Boolean))
  // term life, as Action Items asks for it: an endowment's small cover is not enough on its own. A cover on one person
  // does not pay when another earner passes away: each earner is asked about their own.
  const by = retireYears(goals || [])
  const earned = (b.income || []).filter((r) => EARNED.has(r.kind) && isLive(r, retireYear, now, by))
  const earners = [...new Set(earned.map((r) => r.member).filter((id) => id && people.some((m) => m.memberId === id)))]
  for (const id of earners) {
    const nm = nameOfId(id) || 'An earner'
    if (ownTermOf.has(id)) { pass('term', `${nm}'s term cover`); continue }
    if (termOf.has(id)) add('insurance', 'term', `ins:term-office:${id}`, { title: `${nm}’s term cover is only from the office`,
      detail: `It ends when ${nm} changes or leaves the job. A term policy of ${nm}’s own keeps the family covered till retirement`, act: 'Add policy', to: '/accounts/insurance' })
    else add('insurance', 'term', `ins:term:${id}`, { title: `${nm} has no term cover`, detail: `If something happens to ${nm}, their income stops. The plan shows how much cover the family would need`,
      act: 'See the plan', tab: 'term', who: id, also: { act: 'Add policy', to: '/accounts/insurance' } })
  }
  // no term cover in the family at all: asked as soon as there is an income, or before Income & expenses is filled in
  const anyTerm = pol.some((p) => /term/i.test(p.policyType || ''))
  if (!earners.length && !anyTerm && (earned.length || !(b.income || []).length)) add('insurance', 'term', 'ins:term', { title: 'Your family needs term life insurance',
    detail: 'If an earner passes away, it pays the family what the income would have', act: 'Add policy', to: '/accounts/insurance' })
  else if (!earners.length && anyTerm && !pol.some((p) => /term/i.test(p.policyType || '') && !office(p))) add('insurance', 'term', 'ins:term-office', {
    title: 'Your term cover is only from the office', detail: 'It ends when the job ends. A term policy of your own keeps the family covered till retirement', act: 'Add policy', to: '/accounts/insurance' })
  if (!health.length) add('insurance', 'hosp', 'ins:health', { title: 'Your family needs health insurance', detail: 'One hospital stay without it can take years of savings', act: 'Add policy', to: '/accounts/insurance' })
  else {
    const cover = health.reduce((a, p) => a + num(p.sumAssured), 0)
    if (health.every(office)) add('insurance', 'hosp', 'ins:health-office', { title: 'Your health cover is only from the office',
      detail: 'It ends when the job ends, and after retirement when it is needed most. A family floater of your own keeps everyone covered', act: 'Add policy', to: '/accounts/insurance' })
    else if (cover > 0 && cover < HEALTH_LOW) add('insurance', 'hosp', 'ins:health-low', { title: `Health cover is ${lakh(cover)}`, detail: 'One hospital stay can cost more: a top-up policy is cheap',
      act: 'Open', to: '/accounts/insurance' })
    else pass('hosp', 'health cover')
  }
  const polName = (p, word = 'policy') => `the ${p.company || p.policyName || 'insurance'} ${word}`
  // the premium is part of what the family spends (and stops when a life cover pays); an employer's or paid-up policy has none
  for (const p of pol) {
    if (!(num(p.premium) > 0) && s.pol?.[p.policyId]?.free !== 'yes' && !office(p)) add('insurance', 'numbers', `ins:${p.policyId}:premium`, { title: `How much is ${polName(p, 'premium')}?`,
      detail: 'It is part of what the home spends, and the plan takes it off when the cover pays', act: 'Open', to: `/accounts/insurance?edit=${p.policyId}&ask=ins:${p.policyId}:premium`, fix: 'premium', id: p.policyId })
    else pass('numbers', 'premiums')
  }
  if (people.length) for (const p of pol) {
    if (!insured(p)) add('insurance', isHealthType(p.policyType) ? 'hosp' : 'term', `ins:${p.policyId}:who`, { title: `Whose cover is ${polName(p)}?`,
      detail: isHealthType(p.policyType) ? 'So the plan knows who it covers' : 'So the plan knows whose income it replaces', act: 'Open', to: `/accounts/insurance?edit=${p.policyId}&ask=ins:${p.policyId}:who`, fix: 'whose', id: p.policyId })
    else pass(isHealthType(p.policyType) ? 'hosp' : 'term', 'whose cover each policy is')
  }
  for (const p of [...health, ...term]) {
    const g = isHealthType(p.policyType) ? 'hosp' : 'term'
    if (!String(dyn(p).helpline || '').trim()) add('insurance', g, `ins:${p.policyId}:help`, { title: `Add the claim helpline for ${polName(p)}`,
      detail: 'It is on the policy and on the insurer’s website. The family calls it on the day', act: 'Open', to: `/accounts/insurance?edit=${p.policyId}&ask=ins:${p.policyId}:help`, fix: 'helpline', id: p.policyId })
    else pass(g, 'claim helplines')
  }
  for (const p of term) {
    if (!String(p.nominee || '').trim()) add('insurance', 'term', `ins:${p.policyId}:nominee`, { title: `Who is the nominee on ${polName(p)}?`, detail: 'The person who receives the money',
      act: 'Open', to: `/accounts/insurance?edit=${p.policyId}&ask=ins:${p.policyId}:nominee`, fix: 'nominee', id: p.policyId })
    else pass('term', 'nominees')
  }

  // Other Investments not updated for 6 months: net worth, goals and Need money use their values
  const old = held(otherInvList).filter((i) => isStale(i, NUDGE_MONTHS, now))
  if (old.length) add('other', 'numbers', 'oi:stale', { title: old.length === 1 ? `Update ${old[0].investmentName || old[0].investmentType}` : `Update ${old.length} investments`,
    detail: 'Not updated for 6 months or more: net worth, goals and Need money use their values', act: 'Update', to: old.length === 1 ? `/investments/other?edit=${old[0].investmentId}&ask=oi:stale` : '/investments/other' })
  else if (held(otherInvList).length) pass('numbers', 'investment values')
  // an FD's maturity date: when its money is free (Need money, the goals and the buckets' refills use it)
  for (const i of held(otherInvList)) {
    if (!/fixed deposit|^fd$/i.test(i.investmentType || '')) continue
    if (!String(dyn(i).maturityDate || '').trim()) add('other', 'numbers', `oi:${i.investmentId}:maturity`, { title: `When does ${i.investmentName || 'the FD'} mature?`,
      detail: 'So Need money and your goals know when this money is free', act: 'Add date', to: `/investments/other?edit=${i.investmentId}&ask=oi:${i.investmentId}:maturity` })
    else pass('numbers', 'FD maturity dates')
  }

  // the family emails (the monthly blueprint, the safety plan) reach the spouse only with an email and the tick on
  const spouse = people.find((m) => /spouse|wife|husband|partner/i.test(m.relationship || ''))
  if (spouse) {
    const hasEmail = String(spouse.email || '').includes('@'), inEmails = /^(yes|true)$/i.test(String(spouse.includeInEmailReports ?? '').trim())
    const nm = firstName(spouse.memberName) || 'Your spouse'
    if (!hasEmail || !inEmails) add('family', 'find', `fam:${spouse.memberId}:email`, hasEmail
      ? { title: `Send the family emails to ${nm}`, detail: 'Tick Include in email reports on their member details', act: 'Open', to: `/accounts/family?edit=${spouse.memberId}&ask=fam:${spouse.memberId}:email` }
      : { title: `Add ${nm}’s email`, detail: 'The monthly family email and this plan reach them there', act: 'Add email', to: `/accounts/family?edit=${spouse.memberId}&ask=fam:${spouse.memberId}:email` })
    else pass('find', 'family emails')
  }

  // Safety plan: what only the family knows
  const coverable = (loans || []).filter(isOpenLoan).filter(COVERABLE)
  for (const l of coverable) {
    if (!s.loans?.[l.liabilityId]?.cover) add('safety', 'term', `safe:cover:${l.liabilityId}`, { title: `Does the ${loanName(l)} have its own insurance?`,
      detail: 'If it does, that insurer pays the loan off, and the term cover money stays with the family', fix: 'cover', id: l.liabilityId })
    else pass('term', 'loan covers')
  }
  for (const i of held(otherInvList)) {
    const ask = placeAsk(i)
    if (!ask) continue
    const name = i.investmentName || i.investmentType
    const known = s.knows?.[i.investmentId] === 'yes' || !!String(s.where?.[i.investmentId] || '').trim()
    // which bank or post office holds a PPF is needed to claim it, and is no secret; where gold is kept is: only that
    // the family knows is asked
    if (!known) add('safety', 'find', `safe:where:${i.investmentId}`, /bank/i.test(ask)
      ? { title: `Where is ${name}?`, detail: 'Which bank or post office, so the family can claim it', ask, fix: 'where', id: i.investmentId }
      : { title: `Does your family know where ${name} is kept?`, detail: 'Don’t write the place here: just make sure they know', fix: 'knows', id: i.investmentId })
    else pass('find', 'where things are kept')
  }
  if (!(s.contacts || []).length) add('safety', 'find', 'safe:contacts', { title: 'Add emergency contacts', detail: 'Who the family calls first: a relative, your insurance agent, your doctor',
    act: 'Add', tab: 'contacts' })
  else pass('find', 'emergency contacts')
  const list = documentList({ members, policies, loans, otherInvList, need: s.need, extra: s.extra, have: s.docs, skip: s.skip })
  const counts = documentCounts(list, s.docs, s.knows)
  // the property papers: a soft copy uploaded like any paper, and the family told where the originals are (asked below)
  const propNeeded = list.some((p) => p.family && p.groups.some((g) => g.docs.some((d) => d.key === 'property' && d.req)))
  const propKnown = s.knows?.property === 'yes'
  const missing = list.flatMap((p) => p.groups.flatMap((g) => g.docs.filter((d) => d.req && !s.docs?.[p.key]?.[d.key]?.id).map((d) => d.label)))
  // the folder is in one person's Drive: only they upload, share and pass it on (with no folder yet, whoever starts it)
  const mine = String(me || '').toLowerCase(), holder = String(s.folder?.owner || '').toLowerCase()
  const canUpload = !s.folder?.id || !holder || !mine || holder === mine
  const driveOwner = holder && mine ? holder === mine : isOwner !== false
  if (missing.length && canUpload) add('safety', 'find', 'safe:docs', { title: `Upload ${plural(missing.length, 'document')}`, detail: summarize(missing), act: 'Upload', tab: 'docs' })
  else if (!missing.length && counts.need > 0) pass('find', 'documents')
  if (propNeeded && !propKnown) add('safety', 'find', 'safe:knows:property', { title: 'Does your family know where the original property papers are?',
    detail: 'The sale deed and tax receipts. A soft copy goes in Documents; the originals stay with you, so just make sure they know where', fix: 'knows', id: 'property' })
  else if (propNeeded) pass('find', 'where the original property papers are')
  if (s.folder?.id && counts.have > 0 && !(s.folder.shared || []).length && canUpload) add('safety', 'find', 'safe:share', { title: 'Share the documents folder',
    detail: 'Only the people you pick can open it', act: 'Share', tab: 'docs' })
  else if ((s.folder?.shared || []).length) pass('find', 'the shared folder')
  const left = (s.folder?.shared || []).map((id) => (members || []).find((x) => x.memberId === id)).filter((x) => x && x.status === 'Inactive')
  if (s.folder?.id && left.length && canUpload) add('safety', 'find', 'safe:unshare', { title: `The documents folder still opens for ${left.map((x) => String(x.memberName || '').split(/\s+/)[0]).join(' and ')}`,
    detail: 'No longer in Members: take them off in Share', act: 'Share', tab: 'docs' })
  const heir = spouse ? firstName(spouse.memberName) : ''
  if (s.iam !== 'yes' && driveOwner) add('safety', 'find', 'safe:iam', { title: 'Let your family get your Google Drive',
    detail: `If you can never sign in again, Google hands your sheet and documents to ${heir || 'the person you pick'}`, href: 'https://myaccount.google.com/inactive', fix: 'iam' })
  else if (s.iam === 'yes') pass('find', 'Google Drive passes on')
  return { items: out, done }
}

/** "3 Aadhaar cards, the SBI sanction letter" from the labels of what is missing (at most three kinds) */
export function summarize(labels) {
  const n = {}
  for (const l of labels) n[l] = (n[l] || 0) + 1
  // "3 Aadhaar cards", "2 birth certificates", "2 HDFC Life term policies": a name that is not a thing (PAN, Aadhaar)
  // gets "cards"; the app's own words are lower-cased (not a company's name); policy → policies
  const GENERIC = /^(Degree|Passport|Driving|Birth|School|Marriage|Property|Will)\b/
  const many = (l, k) => {
    if (/^(pan|aadhaar)$/i.test(l)) return `${k} ${l} cards`
    const w = GENERIC.test(l) ? `${l.charAt(0).toLowerCase()}${l.slice(1)}` : l
    return `${k} ${/[^aeiou]y$/i.test(w) ? `${w.slice(0, -1)}ies` : /s$/i.test(w) ? w : `${w}s`}`
  }
  const parts = Object.entries(n).map(([l, k]) => (k > 1 ? many(l, k) : l))
  return parts.length > 3 ? `${parts.slice(0, 3).join(', ')} and more` : parts.join(', ')
}

/** how many open items each area has: { budget: 1, safety: 4, ... } */
export function areaCounts(items) {
  const c = {}
  for (const it of items) c[it.area] = (c[it.area] || 0) + 1
  return c
}

/** how far along the plan is: the share of checks already in (0 to 100), and what is in, by name, once each */
export function progressOf(items, done) {
  const total = items.length + (done || []).length
  return { pct: total ? Math.round(((done || []).length / total) * 100) : 100, labels: [...new Set((done || []).map((d) => d.label))] }
}
