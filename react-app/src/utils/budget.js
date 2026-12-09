// Income & expenses: the family's money in and out each month, kept in the Settings tab as JSON under "Budget".
//   { v: 1, income: [row], expenses: [row] }
//   row: { id, kind, name, member, amount, per: 'month' | 'year', till: 'always' | 'retire' | '2032' }
// What the app already knows is added on its own and is never typed in: EMIs (Loans), insurance premiums (Insurance),
// SIPs (the CAMS statement) and monthly contributions (PPF, NPS, RD and the like in Other Investments).
// Plans read it from here: the emergency fund (months of spending), the retirement goal (what carries on after
// retiring), Need money (what a loan's EMI would leave).
import { detectSips } from './sipDetect'
import { CONTRIB_TYPES_RE, monthlyContribution } from './portfolioSip'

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
/** the children's schooling: its own group, each until the year it ends (saving for future college is a Child Education goal) */
export const EDU = new Set(['school', 'tuition', 'college'])

/** The year the first person retires (the earliest active Retirement goal), or null */
export function retireYearOf(goalList) {
  const ys = (goalList || []).filter((g) => g.goalType === 'Retirement' && g.isActive !== false)
    .map((g) => new Date(g.targetDate).getFullYear()).filter((y) => y > 1900)
  return ys.length ? Math.min(...ys) : null
}
/** "until 2032", "until you retire (2041)", "always" */
export function tillText(till, retireYear) {
  if (till === 'retire') return retireYear ? `until you retire (${retireYear})` : 'until you retire'
  if (/^\d{4}$/.test(String(till || ''))) return `until ${till}`
  return 'always'
}
/** Is it still paid this year? "until 2033" runs through December 2033; "until you retire" through the retirement year.
    Rows that have ended stay saved (shown as ended), but no sum counts them. */
export function isLive(r, retireYear, now = new Date()) {
  const y = now.getFullYear()
  if (r.till === 'retire') return !retireYear || y <= retireYear
  if (/^\d{4}$/.test(String(r.till || ''))) return y <= +r.till
  return true
}
/** Does it still go on after retiring? */
const goesOn = (till, retireYear) => (till === 'retire' ? false : /^\d{4}$/.test(String(till || '')) ? !retireYear || +till > retireYear : true)

// policies whose premium stops when work stops (term and life cover is bought for the working years)
const WORK_COVER = /term|life/i
const PER_YEAR = { Monthly: 12, Quarterly: 4, 'Half-Yearly': 2, 'Half Yearly': 2, Annual: 1, Yearly: 1 }

/**
 * What the app fills in by itself, each { key, group, name, sub, month, till, after }:
 *   after: the part of it that goes on after retiring (a month)
 */
export function autoRows({ liabilityList, insurancePolicies, mfTransactions, otherInvList, retireYear, now = new Date() }) {
  const rows = []
  // EMIs, each until the month it ends at this EMI
  for (const l of liabilityList || []) {
    if (l.status === 'Inactive' || l.status === 'Closed' || !(num(l.emiAmount) > 0)) continue
    const n = loanMonthsLeft(l.outstandingBalance, l.emiAmount, l.interestRate)
    const end = n == null || n === Infinity ? null : new Date(now.getFullYear(), now.getMonth() + n, 1)
    rows.push({ key: `emi:${l.liabilityId}`, group: 'emi', name: l.liabilityType || 'Loan', sub: l.lenderName || '', month: num(l.emiAmount),
      till: end ? String(end.getFullYear()) : 'always', endText: end ? `until ${MON[end.getMonth()]} ${end.getFullYear()}` : 'no end date at this EMI',
      after: !end || !retireYear || end.getFullYear() > retireYear ? num(l.emiAmount) : 0 })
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
  // SIPs still going in (from the statement): investing, not spending
  const sips = detectSips(mfTransactions || [])
  const sipTotal = Object.values(sips.funds || {}).filter((s) => s?.running).reduce((t, s) => t + num(s.perMonth), 0)
  const sipN = Object.values(sips.funds || {}).filter((s) => s?.running).length
  if (sipTotal > 0) rows.push({ key: 'sip', group: 'invest', name: 'Mutual fund SIPs', sub: `${sipN} SIP${sipN === 1 ? '' : 's'} going in, from your statement`, month: sipTotal, endText: '', after: 0 })
  // monthly contributions (PPF, NPS, RD…). EPF and VPF come out of the salary before take-home, so they are left out.
  for (const i of otherInvList || []) {
    if (i.status === 'Inactive' || !CONTRIB_TYPES_RE.test(i.investmentType || '') || /^(epf|vpf)\b/i.test(i.investmentType || '')) continue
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
export function budgetTotals(b, auto, retireYear, now = new Date()) {
  const sum = (l, f = (r) => r.month) => l.reduce((t, r) => t + f(r), 0)
  const live = (l) => l.filter((r) => isLive(r, retireYear, now))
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
