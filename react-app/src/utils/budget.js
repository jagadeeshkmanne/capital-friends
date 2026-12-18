// Income & expenses: the family's money in and out each month, kept in the Settings tab as JSON under "Budget".
//   { v: 1, income: [row], expenses: [row] }
//   row: { id, kind, name, member, amount, per: 'month' | 'year', till: 'always' | 'retire' | '2032' }
// What the app already knows is added on its own and is never typed in: EMIs (Loans), insurance premiums (Insurance),
// SIPs (Mutual Funds: the CAMS statement, or the SIP on a fund) and monthly contributions (PPF, NPS, RD and the like in Other Investments).
// Plans read it from here: the emergency fund (months of spending), the retirement goal (what carries on after
// retiring), Need money (what a loan's EMI would leave).
import { detectSips } from './sipDetect'
import { CONTRIB_TYPES_RE, monthlyContribution, withPortfolioSip } from './portfolioSip'

export const BUDGET_KEY = 'Budget'
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const num = (v) => Number(v) || 0
// months to clear a loan at its EMI, counting the interest (as on the Loans tab); null without a balance or EMI
function loanMonthsLeft(balance, emi, ratePct) {
  const b = num(balance), e = num(emi), r = num(ratePct) / 1200
  if (b <= 0 || e <= 0) return null
  if (r <= 0) return Math.ceil(b / e)
  const x = 1 - (r * b) / e
  return x <= 0 ? Infinity : Math.ceil(-Math.log(x) / Math.log(1 + r))
}

/** The saved lists, or empty ones. Never throws. */
export function readBudget(settings) {
  try {
    const b = JSON.parse(settings?.[BUDGET_KEY] || '{}') || {}
    const rows = (l) => (Array.isArray(l) ? l.filter((r) => r && r.id && num(r.amount) > 0) : [])
    return { income: rows(b.income), expenses: rows(b.expenses) }
  } catch { return { income: [], expenses: [] } }
}
/** The value to save in Settings */
export const budgetValue = (b) => JSON.stringify({ v: 1, income: b.income, expenses: b.expenses })
export const newId = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** a row's amount for one month (a yearly amount spread over 12) */
export const perMonth = (r) => (r.per === 'year' ? num(r.amount) / 12 : num(r.amount))

// the kinds of income and expense people add, with what each usually is (how often, until when)
// income: [kind, name, until, how often]. Business and freelance earnings change month to month, so a year's is easier to give.
export const INCOME_KINDS = [
  ['salary', 'Salary', 'retire', 'month'], ['business', 'Business profit', 'retire', 'year'], ['freelance', 'Freelance / consulting', 'retire', 'year'],
  ['rent', 'Rent received', 'always', 'month'], ['pension', 'Pension', 'always', 'month'], ['interest', 'Interest & dividends', 'always', 'year'],
  ['family', 'Support from family', 'always', 'month'], ['other', 'Other income', 'always', 'month'],
]
/** income that changes month to month: the form suggests giving a year's */
export const IRREGULAR = new Set(['business', 'freelance', 'interest'])
export const EXPENSE_KINDS = [
  ['groceries', 'Groceries', 'month', 'always'], ['rent', 'House rent', 'month', 'always'], ['power', 'Power & water', 'month', 'always'],
  ['phone', 'Phone & internet', 'month', 'always'], ['maid', 'Maid & help', 'month', 'always'], ['maintenance', 'Maintenance', 'month', 'always'],
  ['school', 'School fees', 'year', ''], ['tuition', 'Tuition & classes', 'month', ''], ['college', 'College fees', 'year', ''], ['travel', 'Fuel & travel', 'month', 'always'],
  ['medical', 'Medical', 'month', 'always'], ['parents', 'Parents', 'month', 'always'], ['loan', 'Other loan EMI', 'month', ''],
  ['fun', 'Eating out & fun', 'month', 'always'], ['other', 'Other', 'month', 'always'],
]
export const kindName = (list, k) => (list.find((x) => x[0] === k) || [])[1] || 'Other'

/**
 * Words that point to a kind, so a typed name finds it ("electricity bill" is Power & water, "Diya's school fees" is
 * School fees). The kind's own name counts too. Nothing matches: it is Other, with the name as typed.
 */
export const KIND_WORDS = {
  income: {
    salary: ['salary', 'pay', 'wages', 'payslip'], business: ['business', 'shop', 'profit', 'firm'], freelance: ['freelance', 'consult', 'contract', 'side income', 'gig'],
    rent: ['rent', 'rental', 'lease'], pension: ['pension', 'annuity'], interest: ['interest', 'dividend'], family: ['support', 'allowance', 'family', 'gift'],
  },
  expense: {
    groceries: ['grocer', 'kirana', 'vegetable', 'veggies', 'milk', 'provision', 'supermarket', 'food'], rent: ['rent', 'lease'],
    power: ['power', 'electric', 'current bill', 'water', 'gas', 'cylinder', 'lpg'], phone: ['phone', 'mobile', 'internet', 'broadband', 'wifi', 'wi-fi', 'recharge', 'dth', 'cable'],
    maid: ['maid', 'cook', 'driver', 'help', 'nanny', 'cleaning', 'servant'], maintenance: ['maintenance', 'society', 'association', 'repair'],
    school: ['school', 'uniform', 'books', 'school bus', 'van'], tuition: ['tuition', 'class', 'coaching', 'lesson'], college: ['college', 'university', 'hostel', 'degree'],
    travel: ['fuel', 'petrol', 'diesel', 'travel', 'cab', 'taxi', 'uber', 'ola', 'metro', 'bus', 'auto', 'transport', 'commute', 'parking'],
    medical: ['medical', 'medicine', 'doctor', 'hospital', 'pharmacy', 'clinic', 'health', 'dental'], parents: ['parent', 'mother', 'father', 'amma', 'nanna', 'in-law', 'in law'],
    loan: ['emi', 'loan'], fun: ['eating out', 'restaurant', 'movie', 'outing', 'fun', 'entertainment', 'swiggy', 'zomato', 'dining', 'shopping', 'holiday', 'vacation', 'trip'],
  },
}

/** The kind a name belongs to: the same name as a kind, else the first kind whose word is in it, else 'other'. */
export function detectKind(list, words, text) {
  const t = String(text || '').trim().toLowerCase()
  if (!t) return 'other'
  const same = list.find(([, name]) => name.toLowerCase() === t)
  if (same) return same[0]
  // a word counts from the start of a word in the name: a short one (bus, emi, auto) only as a whole word, so "business"
  // is not "bus"; a longer one also as the start of a longer word ("grocer" finds groceries)
  const hit = (w) => new RegExp(`(^|[^a-z])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${w.length <= 4 ? '($|[^a-z])' : ''}`).test(t)
  // income: rent and pension first, so "Shop rent" or "Pay from the rented flat" is rent, not business profit or salary
  const first = words === KIND_WORDS.income ? ['rent', 'pension'] : []
  const rank = (k) => (first.includes(k) ? first.indexOf(k) : first.length)
  for (const [k, name] of [...list].sort((a, b) => rank(a[0]) - rank(b[0]))) {
    if (k === 'other') continue
    const own = name.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3)   // "School fees" -> school
    if ([...(words?.[k] || []), ...own].some(hit)) return k
  }
  return 'other'
}

/** The kinds that a typed text should offer, best first: a kind whose name starts with it, then any that mentions it. */
export function kindMatches(list, words, text) {
  const t = String(text || '').trim().toLowerCase()
  if (!t) return list
  const starts = [], has = []
  for (const row of list) {
    const [k, name] = row, n = name.toLowerCase()
    if (n.startsWith(t) || n.split(/[^a-z]+/).some((w) => w.startsWith(t))) starts.push(row)
    else if (n.includes(t) || (words?.[k] || []).some((w) => w.startsWith(t) || t.includes(w))) has.push(row)
  }
  return [...starts, ...has]
}
/** the children's schooling: its own group, each until the year it ends (saving for future college is a Child Education goal) */
export const EDU = new Set(['school', 'tuition', 'college'])

const retireGoals = (goalList) => (goalList || []).filter((g) => g.goalType === 'Retirement' && g.isActive !== false)
  .map((g) => ({ who: g.familyMemberId || '', y: new Date(g.targetDate).getFullYear() })).filter((x) => x.y > 1900)
/** The year the first person retires: the earliest active Retirement goal still to come (this year or later), or null.
    One already reached (someone retired) does not end the others' "until I retire". */
export function retireYearOf(goalList, now = new Date()) {
  const ys = retireGoals(goalList).map((x) => x.y).filter((y) => y >= now.getFullYear())
  return ys.length ? Math.min(...ys) : null
}
/** Each person's own retirement year, from their Retirement goal (reached or not): { memberId: year } */
export function retireYears(goalList) {
  const by = {}
  for (const x of retireGoals(goalList)) if (x.who && (!by[x.who] || x.y < by[x.who])) by[x.who] = x.y
  return by
}
/** "until 2032", "until you retire (2041)", "always" */
export function tillText(till, retireYear) {
  if (till === 'retire') return retireYear ? `until you retire (${retireYear})` : 'until you retire'
  if (/^\d{4}$/.test(String(till || ''))) return `until ${till}`
  return 'always'
}
/** Is it still paid this year? "until 2033" runs through December 2033; "until you retire" through the retirement year:
    the line's own person's (by: retireYears), else the family's first. Rows that have ended stay saved (shown as ended),
    but no sum counts them. */
export function isLive(r, retireYear, now = new Date(), by = null) {
  const y = now.getFullYear()
  if (r.till === 'retire') { const ry = (by && r.member && by[r.member]) || retireYear; return !ry || y <= ry }
  if (/^\d{4}$/.test(String(r.till || ''))) return y <= +r.till
  return true
}
/** Does it still go on after retiring? With no retirement goal yet, a line that ends (school fees until 2030) is taken
    to end before then: what carries on is what has no end. */
const goesOn = (till, retireYear) => (till === 'retire' ? false : /^\d{4}$/.test(String(till || '')) ? !!retireYear && +till > retireYear : true)

// policies whose premium stops when work stops (term and life cover is bought for the working years)
const WORK_COVER = /term|life/i
const PER_YEAR = { Monthly: 12, Quarterly: 4, 'Half-Yearly': 2, 'Half Yearly': 2, Annual: 1, Yearly: 1 }

/**
 * What the app fills in by itself, each { key, group, name, sub, month, till, after }:
 *   after: the part of it that goes on after retiring (a month)
 */
export function autoRows({ liabilityList, insurancePolicies, mfTransactions, mfHoldings, mfPortfolios, otherInvList, retireYear, now = new Date() }) {
  const rows = []
  // EMIs, each until the month it ends at this EMI
  for (const l of liabilityList || []) {
    if (l.status === 'Inactive' || l.status === 'Closed' || !(num(l.emiAmount) > 0)) continue
    const n = loanMonthsLeft(l.outstandingBalance, l.emiAmount, l.interestRate)
    const end = n == null || n === Infinity ? null : new Date(now.getFullYear(), now.getMonth() + n, 1)
    const fam = /^from family or friend$/i.test(String(l.liabilityType || '').trim())
    rows.push({ key: `emi:${l.liabilityId}`, group: 'emi', name: fam ? `Loan from ${l.lenderName || 'family'}` : l.liabilityType || 'Loan', sub: fam ? 'Paid back monthly' : l.lenderName || '', month: num(l.emiAmount),
      till: end ? String(end.getFullYear()) : 'always', endMonth: end ? end.getFullYear() * 12 + end.getMonth() : null, endText: end ? `until ${MON[end.getMonth()]} ${end.getFullYear()}` : 'no end date at this EMI',
      // after retiring: a loan that never ends at this EMI goes on; one that ends is taken to end before retiring when there
      // is no retirement goal yet
      after: !end || (retireYear && end.getFullYear() > retireYear) ? num(l.emiAmount) : 0 })
  }
  // insurance premiums, spread over the year
  for (const p of insurancePolicies || []) {
    if (p.status && p.status !== 'Active') continue
    const yr = num(p.premium) * (PER_YEAR[p.premiumFrequency] || 1)
    if (!(yr > 0)) continue
    const work = WORK_COVER.test(p.policyType || '')
    rows.push({ key: `ins:${p.policyId}`, group: 'premium', name: p.policyName || p.policyType || 'Policy', sub: [p.policyType, p.company].filter(Boolean).join(' · '),
      month: yr / 12, yearly: yr, endText: work ? 'until you retire' : 'always', after: work ? 0 : yr / 12 })
  }
  // SIPs still going in: investing, not spending. The same SIPs as Goals and the Safety plan: the statement's, else the
  // SIP typed on a fund or its portfolio (funds added by hand). Without the holdings: the statement's alone.
  let sipTotal = 0, sipN = 0
  if (Array.isArray(mfHoldings)) {
    const off = new Set((mfPortfolios || []).filter((p) => p.status === 'Inactive').map((p) => p.portfolioId))
    const going = (withPortfolioSip(mfHoldings, mfPortfolios, mfTransactions) || []).filter((h) => !off.has(h.portfolioId) && num(h.units) > 0 && num(h.ongoingSIP) > 0)
    sipTotal = going.reduce((t, h) => t + num(h.ongoingSIP), 0); sipN = going.length
  } else {
    const running = Object.values(detectSips(mfTransactions || []).funds || {}).filter((s) => s?.running)
    sipTotal = running.reduce((t, s) => t + num(s.perMonth), 0); sipN = running.length
  }
  if (sipTotal > 0) rows.push({ key: 'sip', group: 'invest', name: 'Mutual fund SIPs', sub: `${sipN} SIP${sipN === 1 ? '' : 's'} going in`, month: sipTotal, endText: '', after: 0 })
  // monthly contributions (PPF, NPS, RD…). EPF and VPF come out of the salary before take-home, so they are left out.
  for (const i of otherInvList || []) {
    if ((i.status && i.status !== 'Active') || !CONTRIB_TYPES_RE.test(i.investmentType || '') || /^(epf|vpf)\b/i.test(i.investmentType || '')) continue
    const c = monthlyContribution(i)
    if (c > 0) rows.push({ key: `inv:${i.investmentId}`, group: 'invest', name: i.investmentName || i.investmentType, sub: i.investmentType, month: c, endText: '', after: 0 })
  }
  return rows
}

// all EMIs together as a share of take-home that people usually find comfortable (banks often lend up to 50-60%)
export const EMI_COMFORT = 0.4

/** Every sum the page and the plans need, all a month.
 *  New EMI room: comfortable = fits in what is left after spending, EMIs, premiums and SIPs, with all EMIs within
 *  40% of take-home; stretch = fits only by cutting SIPs (they can be paused, spending and EMIs cannot). */
export function budgetTotals(b, auto, retireYear, now = new Date(), { by = null, gone = null } = {}) {
  const sum = (l, f = (r) => r.month) => l.reduce((t, r) => t + f(r), 0)
  // gone: a line of someone no longer in Members (not counted until the check says whose it is now)
  const live = (l) => l.filter((r) => isLive(r, retireYear, now, by) && !(gone && gone(r)))
  const income = sum(live(b.income), perMonth)
  const spend = sum(live(b.expenses), perMonth)
  const emi = sum(auto.filter((r) => r.group === 'emi'))
  const premium = sum(auto.filter((r) => r.group === 'premium'))
  const invest = sum(auto.filter((r) => r.group === 'invest'))
  const out = spend + emi + premium
  // what carries on after the first person retires: your expenses that do, health and other cover, loans still running
  const after = sum(live(b.expenses).filter((r) => goesOn(r.till, retireYear)), perMonth) + sum(auto, (r) => r.after || 0)
  const spare = income - out - invest
  const cap = income * EMI_COMFORT - emi
  const emiOk = income > 0 ? Math.max(0, Math.min(spare, cap)) : 0
  const emiStretch = income > 0 ? Math.max(0, Math.min(spare + invest, cap)) : 0
  return { income, spend, emi, premium, invest, out, spare, after, emiShare: income > 0 ? emi / income : null, emiOk, emiStretch }
}

// ── Keeping it right: whose income it is, and a fresh look every 6 months ──
/** income from someone's work: it stops if they cannot work, so the plans need to know whose it is */
export const EARNED = new Set(['salary', 'business', 'freelance'])
/** pay and prices change: a line is checked again after this many months (as Other Investments are) */
export const CHECK_MONTHS = 6
const pad2 = (n) => String(n).padStart(2, '0')
/** a day as YYYY-MM-DD (local time): saved on a line as the day it was last confirmed */
export const ymd = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
/** When a line was last confirmed: its check date, else the day it was added (its id starts with that time), else null */
export function checkedOn(r, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(r?.checked || ''))
  // a date still to come (a clock set wrong) is not a check: it would never be due again
  if (m) { const d = new Date(+m[1], +m[2] - 1, +m[3]); if (d.getTime() <= now.getTime() + 864e5) return d }
  const id = String(r?.id || '')
  const t = /^[a-z][0-9a-z]{8}/.test(id) ? parseInt(id.slice(1, 9), 36) : NaN
  return t >= Date.UTC(2024, 0, 1) && t <= now.getTime() + 864e5 ? new Date(t) : null
}
/** whole months since a line was confirmed; null when it never was */
export function monthsSinceCheck(r, now = new Date()) {
  const d = checkedOn(r, now)
  return d ? Math.max(0, Math.floor((now - d) / (30.44 * 864e5))) : null
}
/** income from work that does not say whose it is */
export const needsWhose = (r) => EARNED.has(r?.kind) && !r?.member
/**
 * The lines to look at again (only those still counted): not confirmed for 6 months or never, income from work without
 * its person, or income of someone no longer in Members (ids: the active members). by: retireYears.
 * { rows: [{ r, type: 'income' | 'expense', stale, whose, gone }], stale: how many, whose: how many }
 */
export function linesToCheck(b, retireYear, now = new Date(), { by = null, ids = null } = {}) {
  const old = (r) => { const m = monthsSinceCheck(r, now); return m == null || m >= CHECK_MONTHS }
  const goneOf = (r) => !!(ids && r.member && !ids.has(r.member))
  const pick = (list, type) => (list || []).filter((r) => isLive(r, retireYear, now, by))
    .map((r) => ({ r, type, stale: old(r), gone: goneOf(r), whose: type === 'income' && (needsWhose(r) || goneOf(r)) })).filter((x) => x.stale || x.whose)
  const rows = [...pick(b?.income, 'income'), ...pick(b?.expenses, 'expense')]
  return { rows, stale: rows.filter((x) => x.stale).length, whose: rows.filter((x) => x.whose).length }
}
/** The family member a line's name points to ("Salary – Ravi" is Ravi Verma's), when exactly one active member fits */
export function guessMember(name, members) {
  const t = String(name || '').toLowerCase()
  const hits = (members || []).filter((m) => m.status !== 'Inactive').filter((m) => {
    const first = String(m.memberName || '').trim().toLowerCase().split(/\s+/)[0].replace(/[^a-z]/g, '')
    return first.length >= 2 && new RegExp(`(^|[^a-z])${first}($|[^a-z])`).test(t)
  })
  return hits.length === 1 ? hits[0].memberId : ''
}
