// Family safety plan (Family › Safety plan): what the family does on a hard day, worked out from the app's own numbers.
// A plan to check with someone the family trusts, not investment advice.
// What only the family knows is saved in Settings as one JSON value ('SafetyPlan'), like Income & expenses, so the sheet
// needs no new tab:
//   contacts  the people to call: [{ id, name, who, phone }]
//   where     investmentId → which bank or post office, or where it is kept ("SBI, Kondapur", "Bank locker")
//   loans     liabilityId → { cover: 'yes' | 'no' | 'unsure', zero: 'yes' }: whether the loan has its own cover (it pays
//             the loan off when its borrower dies), and that a loan with no rate really has no interest
//   folder    the Google Drive folder for the documents: { id, owner (email), shared: [memberId] }
//   docs      person ('family' or a memberId) → document key → { id, name, at }: what is in the folder
//   need      person → [document key]: optional documents the family marked as needed
//   skip      person → [document key]: needed documents the person does not have (a child with no PAN yet)
//   extra     person → [{ key, label }]: documents added by hand
//   iam       'yes' once Google's Inactive Account Manager is set up
//   places    { will: where the original Will is, devices: how the family opens the phone and email } (an optional note)
//   knows     what the family knows without the app keeping it: investmentId (gold, a PPF's branch), 'property' (where the
//             property papers are), 'will' (where the original Will is), 'devices' (how to open the phone and email) → 'yes'.
//             Some things are too private to write down anywhere: the plan only asks that the family has been told.
import { isHeld } from './held.js'
import { lastsYears } from './bucketCheck'

export const SAFETY_KEY = 'SafetyPlan'
const num = (v) => Number(v) || 0
const obj = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {})

// the family's papers (kept under 'family', each in its own folder inside Family), and a person's own (in their folder)
const FAMILY_PAPER = /^(pol|card|loan|stmt|acct):|^(property|will|marriage|ration)$/
/** papers saved under a person before the family's papers had a place of their own: moved to the family's list */
function settle(docs, list = false) {
  const out = {}
  for (const [p, l] of Object.entries(obj(docs))) {
    if (list) { out[p] ||= []; for (const k of Array.isArray(l) ? l : []) { const to = p !== 'family' && FAMILY_PAPER.test(k) ? 'family' : p; out[to] = [...new Set([...(out[to] || []), k])] } continue }
    out[p] ||= {}
    for (const [k, f] of Object.entries(obj(l))) {
      const to = p !== 'family' && FAMILY_PAPER.test(k) ? 'family' : p
      if (to !== p && out.family?.[k]?.id) continue   // the family's own copy stays
      out[to] = { ...(out[to] || {}), [k]: f }
    }
  }
  return out
}
/** The saved details, or empty ones. Never throws. */
export function readSafety(settings) {
  let s = {}
  try { s = JSON.parse(settings?.[SAFETY_KEY] || '{}') || {} } catch { s = {} }
  return {
    contacts: (Array.isArray(s.contacts) ? s.contacts : []).filter((c) => c && String(c.name || '').trim()),
    where: obj(s.where), loans: obj(s.loans), folder: obj(s.folder), docs: settle(s.docs), need: settle(s.need, true), extra: obj(s.extra),
    iam: s.iam === 'yes' ? 'yes' : '', places: obj(s.places), pol: obj(s.pol), knows: obj(s.knows), skip: obj(s.skip),
  }
}
/** The value to save in Settings */
export const safetyValue = (s) => JSON.stringify({ v: 1, contacts: s.contacts || [], where: s.where || {}, loans: s.loans || {}, folder: s.folder || {},
  docs: s.docs || {}, need: s.need || {}, extra: s.extra || {}, iam: s.iam || '', places: s.places || {}, pol: s.pol || {}, knows: s.knows || {}, skip: s.skip || {} })

// ── people ──
const KID = /^(son|daughter|child|kid|grandson|granddaughter)$/i
const DOB_KEYS = ['dob', 'date of birth', 'dateofbirth', 'birthday', 'birth date', 'date_of_birth']
/** the date of birth the Members form keeps in dynamicFields, or null */
export function birthOf(m) {
  let d = m?.dynamicFields
  if (typeof d === 'string') { try { d = JSON.parse(d || '{}') } catch { d = {} } }
  const k = Object.keys(d || {}).find((x) => DOB_KEYS.includes(x.toLowerCase().trim()))
  const t = k ? new Date(d[k]) : null
  return t && !Number.isNaN(t.getTime()) ? t : null
}
/** under 18: by the date of birth when it is known (a grown-up son is not a child), else by the relationship */
export function isKid(m, now = new Date()) {
  const b = birthOf(m)
  if (b) { const age = now.getFullYear() - b.getFullYear() - (now < new Date(now.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0); return age < 18 }
  return KID.test(String(m?.relationship || '').trim())
}
export const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || ''
/** "SBI home loan", "HDFC credit card", "Kiran loan" (a loan marked Other), "loan from Uncle Mohan" (from family or friends) */
export const loanName = (l) => { const t = String(l?.liabilityType || 'loan'); if (/^from family or friend$/i.test(t.trim())) return `loan from ${String(l?.lenderName || '').trim() || 'family'}`; return /^other$/i.test(t) ? `${l?.lenderName || 'Other'} loan` : [l?.lenderName, t.toLowerCase()].filter(Boolean).join(' ') }
/** a loan a bank or lender could have put its own cover on (not a credit card, not money from family or friends) */
export const coverable = (type) => !/credit card|^other$|^from family or friend$/i.test(String(type || '').trim())
export const isOpenLoan = (l) => !['Inactive', 'Closed'].includes(l?.status) && num(l?.outstandingBalance) > 0
const active = (list) => (list || []).filter((x) => x && x.status !== 'Inactive')

// ── documents ──
// Kept in one folder in the owner's Google Drive ("Verma Family – Important Documents"), with the family's sheet in it:
// a folder for each person holds their own papers (PAN, Aadhaar, licence, passport, education), and Family holds one
// folder for each kind of family paper (Insurance, Loans, Property, Investments, Other papers), whoever pays or is covered.
// Each paper is uploaded on its record's form (a person's papers on their details in Members, a policy's on the policy
// in Insurance, a loan's on the loan, the property papers on the property or the home loan, a statement on the account).
// The Safety plan's Documents tab lists them person by person and the family's kind by kind, and opens the record's form
// for one that is missing.
// [key, label, needed, why]: the types of an adult's and a child's own papers (the member form's list to add from)
export const DOC_TYPES = {
  adult: [
    ['pan', 'PAN card', 1, 'Banks and insurers ask for it in every claim'], ['aadhaar', 'Aadhaar card', 1, 'ID and address proof'],
    ['voter', 'Voter ID', 0, 'ID and address proof'], ['passport', 'Passport', 0, 'ID, and for travel'], ['licence', 'Driving licence', 0, 'ID'],
    ['class10', 'Class 10 certificate', 0, 'Proof of the date of birth'], ['class12', 'Class 12 certificate', 0, 'For studies and jobs'],
    ['degree', 'Degree certificate', 0, 'For jobs and visas'], ['pg', 'Post-graduation certificate', 0, 'For jobs and visas'],
  ],
  child: [
    ['birth', 'Birth certificate', 1, 'For school, a passport, and to claim as a nominee'], ['aadhaar', 'Aadhaar card', 1, 'Their ID'],
    ['pan', 'PAN card', 1, 'A minor’s PAN: for investments and a bank account in their name'], ['passport', 'Passport', 0, 'ID, and for travel'],
    ['class10', 'Class 10 certificate', 0, 'Proof of the date of birth'], ['school', 'School certificates', 0, 'For admissions'],
  ],
}
// the family's own papers, kept for everyone (Family › Other papers): [key, label, why]
export const FAMILY_TYPES = [
  ['marriage', 'Marriage certificate', 'A spouse may be asked for it in a claim'], ['ration', 'Ration card', 'Address proof for the family'],
  ['will', 'Will (copy)', 'Who gets what. Where the original is: under “Where things are kept”'],
]
// the family's folder: a folder for each person (their own papers), and Family with a folder for each kind of paper
export const FAMILY_FOLDERS = { insurance: 'Insurance', loans: 'Loans', property: 'Property', investments: 'Investments', lent: 'Money lent', papers: 'Other papers' }
/** the folder a paper goes in: the person's (their own papers), or the kind's inside Family */
export function folderOf(person, key) {
  if (person !== 'family') return person
  const k = String(key || '')
  return /^(pol|card):/.test(k) ? 'insurance' : /^(loan|stmt):/.test(k) ? 'loans' : /^acct:/.test(k) ? 'investments' : /^lent:/.test(k) ? 'lent' : k === 'property' ? 'property' : 'papers'
}
const kindWord = (t) => (/health/i.test(t || '') ? 'health' : /term/i.test(t || '') ? 'term' : /life/i.test(t || '') ? 'life' : String(t || '').toLowerCase())
const lakh = (v) => (v >= 1e7 ? `₹${(v / 1e7).toFixed(2)} Cr` : v >= 1e5 ? `₹${(v / 1e5).toFixed(2)} L` : `₹${Math.round(v).toLocaleString('en-IN')}`)
const HOME_LOAN = /home|housing|property|mortgage/i
const PROPERTY = /real estate|property|land|house|flat|plot/i
/** whose cover a policy is: its member, or (older policies) the member named on it */
export const insuredOf = (p, members) => p?.memberId || (members || []).find((x) => String(x.memberName || '').trim() && String(x.memberName).trim() === String(p?.insuredMember || '').trim())?.memberId || ''

// Each record's documents: [{ person (whose list it is on), key, label, req, why, at (the record's form) }]
/** a person's own papers: every type for their age (the needed ones first), and the ones the family named */
export function memberDocs(m, extra = {}) {
  const who = m.memberId, at = { page: 'family', id: who }
  const types = (isKid(m) ? DOC_TYPES.child : DOC_TYPES.adult).map(([key, label, req, why]) => ({ person: who, key, label, req: !!req, why, at }))
  return [...types, ...(extra[who] || []).filter((d) => d && d.key && d.label).map((d) => ({ person: who, key: d.key, label: d.label, own: true, at }))]
}
/** whose a paper is, for its name: " (Ravi)", or nothing */
const of = (id, members) => { const n = firstName((members || []).find((x) => x.memberId === id)?.memberName); return n ? ` (${n})` : '' }
/** a policy's: the policy, and the e-card of a health policy. The family's (Family › Insurance), named with whose cover it is */
export function policyDocs(p, members) {
  const who = insuredOf(p, members), at = { page: 'insurance', id: p.policyId }, o = of(who, members)
  return [
    { person: 'family', key: `pol:${p.policyId}`, label: `${[p.company, kindWord(p.policyType)].filter(Boolean).join(' ')} policy${o}`, req: true, at,
      why: Number(p.sumAssured) > 0 ? `To claim the ${lakh(Number(p.sumAssured))} cover` : 'To make a claim' },
    ...(/health/i.test(p.policyType || '') ? [{ person: 'family', key: `card:${p.policyId}`, label: `${p.company || 'Health'} e-card${o}`, req: true, why: 'For cashless at the hospital', at }] : []),
  ]
}
/** the property papers: on the property, or on the home loan when no property is in the app */
const propertyDoc = (at) => ({ person: 'family', key: 'property', label: 'Property papers (soft copy)', req: true, why: 'Sale deed and tax receipts: to sell it or pass it on', at })
const homeOf = (loans, otherInvList) => {
  const prop = (otherInvList || []).filter(isHeld).find((i) => PROPERTY.test(i.investmentType || ''))
  const loan = (loans || []).find((l) => isOpenLoan(l) && HOME_LOAN.test(l.liabilityType || ''))
  return prop ? { page: 'other', id: prop.investmentId } : loan ? { page: 'loans', id: loan.liabilityId } : null
}
/** a loan's: the sanction letter and the latest statement (Family › Loans, named with whose loan it is); a home loan's
 *  property papers too when the property is not in the app (Family › Property) */
export function loanDocs(l, { loans, otherInvList, members } = {}) {
  const at = { page: 'loans', id: l.liabilityId }, o = of(l.familyMemberId, members)
  // borrowed from family or friends: the proof of what was borrowed and on what terms (optional), in Family › Loans
  if (/^from family or friend$/i.test(String(l.liabilityType || '').trim())) return [{ person: 'family', key: `loan:${l.liabilityId}`,
    label: `Borrowed from ${l.lenderName || 'family'}: promissory note${o}`, why: 'What was borrowed, and on what terms', at }]
  const home = homeOf(loans || [l], otherInvList)
  return [
    { person: 'family', key: `loan:${l.liabilityId}`, label: `${l.lenderName || l.liabilityType || 'Loan'} sanction letter${o}`, req: true, why: 'To close the loan, or claim its own cover', at },
    { person: 'family', key: `stmt:${l.liabilityId}`, label: `${l.lenderName || 'Loan'} statement${o}`, why: 'What is owed today', at },
    ...(home?.page === 'loans' && home.id === l.liabilityId ? [propertyDoc(at)] : []),
  ]
}
/** money lent: the proof (a promissory note, the transfer receipt), optional, in Family › Money lent */
export const lentDocs = (i, members) => (/^money lent$/i.test(String(i?.investmentType || '').trim()) && i.investmentId
  ? [{ person: 'family', key: `lent:${i.investmentId}`, label: `Money lent to ${i.investmentName || 'someone'}: proof${of(i.familyMemberId, members)}`,
    why: 'A promissory note or the transfer receipt, if the money has to be asked for', at: { page: 'other', id: i.investmentId } }] : [])
/** a property's papers (an Other Investment of the property kind); money lent's proof */
export const propertyDocs = (i, members) => (PROPERTY.test(i?.investmentType || '') ? [propertyDoc({ page: 'other', id: i.investmentId })] : lentDocs(i, members))
/** an investment account's statement (optional; Family › Investments, named with whose account it is) */
export const accountDocs = (a, members) => (a?.accountId ? [{ person: 'family', key: `acct:${a.accountId}`, label: `${a.platformBroker || a.accountName || 'Account'} statement${of(a.memberId, members)}`,
  why: 'Every holding in the account', at: { page: 'investment', id: a.accountId } }] : [])

/**
 * The documents the family should have, person by person (and the family's own papers):
 * [{ key: memberId | 'family', name, kid, groups: [{ title, docs: [{ person, key, label, req, why, at, own? }] }] }]
 * req: needed (counted and asked for). An optional paper is listed once it is uploaded (have: person → key → file), or
 * once the family marks it as needed (need); the rest are offered on its record's form.
 */
export function documentList({ members, policies, loans, otherInvList, accounts, need = {}, extra = {}, have = {}, skip = {} }) {
  const shown = (d) => d.req || d.own || (need[d.person] || []).includes(d.key) || !!have[d.person]?.[d.key]?.id
  // needed, unless the person does not have one (skip); an optional one the family marked as needed (need)
  const mark = (list) => list.map((d) => ({ ...d, req: (!!d.req && !(skip[d.person] || []).includes(d.key)) || (need[d.person] || []).includes(d.key) })).filter(shown)
  // each person: their own papers (PAN, Aadhaar, licence, passport, education), in their folder
  const out = active(members).map((m) => ({ key: m.memberId, name: m.memberName, kid: isKid(m),
    groups: [{ title: `About ${firstName(m.memberName)}`, folder: m.memberId, docs: mark(memberDocs(m, extra)) }].filter((g) => g.docs.length) }))
  // the family: one group (and one folder inside Family) for each kind of paper, whoever pays or is covered
  const fam = []
  const add = (folder, docs) => { const d = mark(docs); if (d.length) fam.push({ title: FAMILY_FOLDERS[folder], folder, docs: d }) }
  add('insurance', (policies || []).filter((p) => (p.status || 'Active') === 'Active').flatMap((p) => policyDocs(p, members)))
  add('loans', (loans || []).filter(isOpenLoan).flatMap((l) => loanDocs(l, { loans, otherInvList, members }).filter((d) => d.key !== 'property')))
  const home = homeOf(loans, otherInvList)
  if (home) add('property', [propertyDoc(home)])
  add('investments', (accounts || []).filter((a) => a && a.status !== 'Inactive').flatMap((a) => accountDocs(a, members)))
  add('lent', (otherInvList || []).filter((i) => !i.status || i.status === 'Active').flatMap((i) => lentDocs(i, members)))
  add('papers', [...FAMILY_TYPES.map(([key, label, why]) => ({ person: 'family', key, label, why, at: { page: 'safety' } })),
    ...(extra.family || []).filter((d) => d && d.key && d.label).map((d) => ({ person: 'family', key: d.key, label: d.label, own: true, at: { page: 'safety' } }))])
  out.push({ key: 'family', name: 'Family', family: true, groups: fam })
  return out
}
/** a needed paper is in when it is uploaded, or (the property papers) when the family knows where the originals are */
// a paper is in when it is uploaded (where an original is kept is asked on its own: knows.property, knows.will)
export const docIn = (person, d, docs = {}) => !!docs[person]?.[d.key]?.id
/** How many needed documents are in: per person { have, need }, and for everyone */
export function documentCounts(list, docs = {}, knows = {}) {
  const per = {}
  let have = 0, need = 0
  for (const p of list) {
    const req = p.groups.flatMap((g) => g.docs).filter((d) => d.req)
    const h = req.filter((d) => docIn(p.key, d, docs, knows)).length
    per[p.key] = { have: h, need: req.length }
    have += h; need += req.length
  }
  return { per, have, need }
}
/** where a document is uploaded: its record's form, opened with a note on what to add (ask) */
export function docLink(d) {
  const ask = `&ask=${encodeURIComponent(`doc~${d.person}~${d.key}`)}`
  const { page, id } = d.at || {}
  const base = { family: '/accounts/family', insurance: '/accounts/insurance', loans: '/accounts/loans', other: '/investments/other', investment: '/accounts/investment' }[page]
  return base && id ? `${base}?edit=${encodeURIComponent(id)}${ask}` : '/accounts/safety?tab=docs'
}

// ── loans: close or keep ──
/** what money kept safely earns a year (the app's debt return): the bar a loan's rate is measured against */
export const SAFE_RETURN = 0.07
const monthly = (1 + SAFE_RETURN) ** (1 / 12) - 1

// loans that always carry interest: a rate of 0 there means it was not entered (a no-cost EMI or money from family has none)
const BANK_LOAN = /home|housing|car|vehicle|two.?wheeler|bike|education|student|personal|business|gold|property|mortgage|\blap\b/i

/**
 * Close or keep one loan, from its own numbers. Closing "earns" the loan's rate with no risk; keeping means the money
 * stays at the safe return and pays the EMIs from there. cover: 'yes' when the loan has its own cover (it pays the loan).
 * zero: the family said it has no interest (a rate of 0 on a bank loan is otherwise taken as not entered).
 * { name, P (owed), rate, emi, months, interestLeft, keepNeeds (set aside today to pay every EMI), saving (keepNeeds − P),
 *   verdict: 'insurer' | 'close' | 'keep' | 'check', why }
 */
export function loanChoice(l, cover, zero = false) {
  const P = num(l.outstandingBalance), E = num(l.emiAmount), rate = num(l.interestRate), i = rate / 1200
  const name = loanName(l)
  const base = { id: l.liabilityId, name, type: l.liabilityType || '', P, rate, emi: E, member: l.familyMemberId || '' }
  if (cover === 'yes') return { ...base, verdict: 'insurer', why: 'Its own loan cover pays it off: tell the bank and that insurer' }
  if (!(P > 0)) return null
  // dear: 2 points or more above the 7% money earns safely (in whole hundredths, so 9% counts: 0.07 * 100 is not exactly 7)
  const dear = Math.round(rate * 100) - Math.round(SAFE_RETURN * 1e4) >= 200
  if (!(rate > 0)) {
    if (BANK_LOAN.test(l.liabilityType || '') && !zero) return { ...base, verdict: 'check', why: 'Add its interest rate on Loans to work this out' }
    // no interest (money from family, or a 0% offer): paid back as agreed, nothing to gain by closing
    if (!(E > 0)) return { ...base, verdict: 'keep', why: 'It has no interest: pay it back as agreed' }
    const n0 = Math.ceil(P / E), keepNeeds0 = (E * (1 - (1 + monthly) ** -n0)) / monthly
    return { ...base, months: n0, interestLeft: 0, keepNeeds: keepNeeds0, saving: keepNeeds0 - P, verdict: 'keep', why: 'It has no interest: keep paying it as agreed' }
  }
  // money from family or friends paid back at once, or as and when: closing it now saves its interest, and money kept
  // earns about 7% safely, so it is closed first when its rate is above that
  if (!(E > 0) && /^from family or friend$/i.test(String(l.liabilityType || '').trim()))
    return Math.round(rate * 100) > Math.round(SAFE_RETURN * 1e4)
      ? { ...base, verdict: 'close', why: `${rate}% is more than the 7% money earns safely` }
      : { ...base, verdict: 'keep', why: `At ${rate}% it costs less than money earns safely: pay it back as agreed` }
  // no EMI (a credit card, an overdraft): a dear one is closed first; for the rest the plan needs its EMI
  if (!(E > 0)) return dear ? { ...base, verdict: 'close', why: `${rate}% is well above the 7% money earns safely` } : { ...base, verdict: 'check', why: 'Add its EMI on Loans to work this out' }
  // an EMI that does not even pay the interest: at this EMI it never ends, so closing it saves the most
  if (E <= i * P) return { ...base, verdict: 'close', never: true, why: 'Its EMI does not even pay the interest, so at this EMI it never ends (check the EMI on Loans)' }
  const n = Math.log(E / (E - i * P)) / Math.log(1 + i)
  const interestLeft = E * n - P
  const keepNeeds = (E * (1 - (1 + monthly) ** -n)) / monthly
  const saving = keepNeeds - P
  const worth = Math.max(50000, 0.02 * P)   // below this saving, money in hand is worth more than a small saving
  let verdict, why
  if (dear) { verdict = 'close'; why = `${rate}% is well above the 7% money earns safely` }
  else if (saving >= worth) { verdict = 'close'; why = 'Closing it costs less than keeping it, with no risk' }
  else if (interestLeft < worth) { verdict = 'keep'; why = 'Most of its interest is already paid' }
  else { verdict = 'keep'; why = `At ${rate}% it costs about what money earns safely` }
  return { ...base, months: Math.ceil(n), interestLeft, keepNeeds, saving, verdict, why }
}
/**
 * every open loan, the dearest first. answers: Settings › SafetyPlan.loans. who: whose death the plan is for: a loan's own
 * cover pays it only when its borrower dies, so in anyone else's plan the loan is closed or kept like any other.
 */
export function loanChoices(loans, answers = {}, who = null) {
  return (loans || []).filter(isOpenLoan).map((l) => {
    const a = answers[l.liabilityId] || {}
    return loanChoice(l, who == null || (l.familyMemberId || '') === who ? a.cover : '', a.zero === 'yes')
  }).filter(Boolean).sort((a, b) => b.rate - a.rate)
}

// ── when a term cover pays ──
/** today's value of a yearly amount that rises each year (inflation) for `years`, while the money earns `ret` */
export function presentValue(yearly, years, ret = 0.08, inflation = 0.06) {
  if (!(yearly > 0) || !(years > 0)) return 0
  const q = (1 + inflation) / (1 + ret)
  return Math.abs(ret - inflation) < 1e-9 ? (yearly * years) / (1 + ret) : (yearly * (1 - q ** years)) / (ret - inflation)
}
/** The same, year by year: yearly[k] is year k's amount in today's money (it rises with inflation, paid during the year) */
export function presentValueSeries(yearly, ret = 0.08, inflation = 0.06) {
  return (yearly || []).reduce((t, y, k) => t + (y > 0 ? (y * (1 + inflation) ** k) / (1 + ret) ** (k + 1) : 0), 0)
}
/** Years a sum pays spending that changes year to year (yearly[k], rupees of that year; after the last year it goes on
    as that year's, rising 6% a year), at 8%: as lastsYears does for a steady amount */
function lastsSeries(total, yearly, inflation = 0.06, ret = 0.08) {
  const n = yearly.length
  if (!n || !(yearly[n - 1] > 0)) return 99
  // month by month, each month's spending at its start, the rest earning 8% a year (the same count as lastsYears)
  const r = Math.pow(1 + ret, 1 / 12) - 1
  let c = Math.max(0, Number(total) || 0), m = 0
  while (m < 720) {
    const y = Math.floor(m / 12)
    const e = (y < n ? yearly[y] : yearly[n - 1] * (1 + inflation) ** (y - n + 1)) / 12
    if (!(e > 0)) { m++; c *= 1 + r; continue }
    if (c < e) return Math.round((m + c / e) / 12)
    c = (c - e) * (1 + r); m++
  }
  return 60
}

/**
 * The order for a life cover's money:
 *   1. close the loans worth closing, the dearest first (a whole loan, when the money is enough for it)
 *   2. the home: when the others' income does not pay what the home spends, keep enough to pay that gap until
 *      `years` (the first retirement; the retirement goal takes over then), rising 6% a year at 8%
 *   3. the goals: what they need today beyond what they have, without the person's SIPs (goalsShort)
 *   4. the rest is kept for the home too
 * spend: what the home spends a month (EMIs and premiums in, the person's own life premiums out); income and sips: the
 * others' take-home and SIPs a month. topUp: the monthly SWP from the money kept that pays the home and those SIPs;
 * lasts: years the money kept pays all the home's spending (rising 6% a year, at 8%) if nobody earns. needed: what all of
 * it would take; shortBy: how much the cover falls short of that.
 */
export function termPlan({ cover, loans, goalsShort, spend, income, sips, years = 15, series = null }) {
  let left = num(cover)
  const close = []
  for (const d of loans || []) {
    if (d.verdict === 'close' && left >= d.P) { close.push(d); left -= d.P }
  }
  const emiGone = [...close, ...(loans || []).filter((d) => d.verdict === 'insurer')].reduce((t, d) => t + d.emi, 0)
  const home = Math.max(0, num(spend) - emiGone)
  // series: each year from now until then, a month on average: what the home spends besides EMIs and the others'
  // income (today's money: both rise 6% a year), and each loan's EMI (it does not rise). A line that ends (school fees
  // until 2028, a loan's last EMI) counts only for the months it still runs.
  const idsOf = (list) => new Set(list.map((d) => d.id))
  const insurer = (loans || []).filter((d) => d.verdict === 'insurer')
  const emisLeft = (y, ids) => Object.entries(y.emis || {}).reduce((t, [id, v]) => t + (ids.has(id) ? 0 : v), 0)
  // each year's gap in that year's rupees, a year: what the others' income does not pay, the EMIs still running included
  const gaps = (ids) => series.map((y, k) => Math.max(0, (y.spend - y.income) * (1 + 0.06) ** k + emisLeft(y, ids)) * 12)
  const pv = (yearly) => yearly.reduce((t, v, k) => t + v / (1 + 0.08) ** (k + 1), 0)
  const homeNeed = series?.length ? pv(gaps(idsOf([...close, ...insurer]))) : presentValue(Math.max(0, home - num(income)) * 12, years)
  const forHome = Math.min(left, homeNeed)
  left -= forHome
  const goals = Math.min(left, Math.max(0, num(goalsShort)))
  left -= goals
  const kept = forHome + left
  const topUp = Math.max(0, home + num(sips) - num(income))
  // what the whole plan takes: every loan worth closing closed (so its EMI leaves the home's spending), the home's gap, the goals
  const worth = (loans || []).filter((d) => d.verdict === 'close')
  const homeAll = Math.max(0, num(spend) - [...worth, ...(loans || []).filter((d) => d.verdict === 'insurer')].reduce((t, d) => t + d.emi, 0))
  const allIds = idsOf([...worth, ...insurer])
  const homeNeedAll = series?.length ? pv(gaps(allIds)) : presentValue(Math.max(0, homeAll - num(income)) * 12, years)
  const worthTotal = worth.reduce((t, d) => t + d.P, 0)
  const needed = worthTotal + homeNeedAll + Math.max(0, num(goalsShort))
  return { cover: num(cover), close, closeTotal: close.reduce((t, d) => t + d.P, 0), goals, kept, forHome, homeNeed, homeNeedAll, home, topUp, needed, shortBy: Math.max(0, needed - num(cover)),
    worthTotal, homeGapAll: Math.max(0, homeAll - num(income)),
    spare: Math.max(0, num(income) - home - num(sips)), emiGone,
    lasts: kept > 0 && home > 0 ? (series?.length ? lastsSeries(kept, series.map((y, k) => (y.spend * (1 + 0.06) ** k + emisLeft(y, idsOf([...close, ...insurer]))) * 12))
      : lastsYears(kept, home, 0.06, 0.08)) : 0 }
}

// ── where things are kept ──
/** Other Investments whose place the family should know: which bank or post office, or where it is kept */
export function placeAsk(i) {
  const t = String(i?.investmentType || '')
  if (/^(ppf|sukanya|ssy|rd|recurring deposit|post office|kvp|nsc|scss)\b/i.test(t)) return 'Which bank or post office?'
  if (/physical gold|jewel|silver|gold coin|gold bar/i.test(t) || (/gold/i.test(t) && !/fund|etf|sgb|bond|digital/i.test(t))) return 'Kept where?'
  return ''
}
