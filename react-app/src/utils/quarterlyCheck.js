// The 3-month check: what the family typed in by hand (values of FDs, PPF, property..., loans, policies, money lent,
// the safety plan's contacts, income and expenses) goes out of date quietly, and net worth, goals and the safety plan
// all use it. Every 3 months the app lists what has not been updated or confirmed for 3 months; each one is either
// "Still right" (confirmed) or updated on its own form. Funds, stocks and gold by weight update themselves, and what is
// owed on money lent is worked out every day, so they are not asked.
//   Settings › QuarterlyCheck: { last: 'yyyy-mm-dd' (the last check finished), ok: { itemKey: 'yyyy-mm-dd' (confirmed) } }
// An Other Investment confirmed is saved again (its Last Updated is today, as if updated), so its own "3 months old" note
// goes too; the rest are kept as confirmed in Settings. Plain data in, plain data out (pages/CheckPage.jsx, the bell).
import { toDay, dayText, isLent, lentNow, isFamilyLoan, loanNow } from './moneyLent'
import { valuedByWeight } from './stale'
import { formatINR } from '../data/familyData'

export const CHECK_KEY = 'QuarterlyCheck'
export const CHECK_DAYS = 90
const DAY = 864e5
const held = (i) => !i?.status || i.status === 'Active'
const ago = (d, now) => (d ? Math.floor((toDay(now) - d) / DAY) : null)

/** the check as kept in Settings */
export function readCheck(settings) {
  try { const v = JSON.parse(settings?.[CHECK_KEY] || '{}') || {}; return { last: v.last || '', ok: v.ok && typeof v.ok === 'object' ? v.ok : {} } } catch { return { last: '', ok: {} } }
}
/** confirmed today: the new Settings value (confirmations older than 6 months are dropped) */
export function confirmed(settings, keys, now = new Date(), finished = false) {
  const c = readCheck(settings), today = dayText(toDay(now))
  const ok = Object.fromEntries(Object.entries(c.ok).filter(([, d]) => ago(toDay(d), now) != null && ago(toDay(d), now) < 2 * CHECK_DAYS))
  for (const k of keys) ok[k] = today
  return JSON.stringify({ last: finished ? today : c.last, ok })
}
/** "this month", "5 months ago", "over a year ago", or "" when not known */
export function ageText(days) {
  if (days == null) return 'not checked yet'
  const m = Math.floor(days / 30.44)
  return m < 1 ? 'this month' : m < 12 ? `${m} month${m === 1 ? '' : 's'} ago` : 'over a year ago'
}

/**
 * What is due a check today: [{ key, group, title, detail, ask, age, days, kind, id, to, update }]
 *   group: 'Investments' | 'Money lent' | 'Loans' | 'Insurance' | 'Family'; kind: how "Still right" is saved
 *   ('other': saved again; anything else: confirmed in Settings); to: where its own form is; update: the button's words
 */
export function checkItems({ otherInvList, liabilityList, insurancePolicies, settings, now = new Date() }) {
  const { ok } = readCheck(settings)
  const out = []
  // about when the family started: the oldest date on what they entered. Something with no date of its own counts
  // from then, so a new family is not asked on its first day
  const since = [...(otherInvList || []), ...(liabilityList || []), ...(insurancePolicies || [])].map((r) => toDay(r?.lastUpdated)).filter(Boolean).sort((a, b) => a - b)[0] || null
  // the newest of: its own date in the sheet, and when it was last confirmed here
  const lastOf = (key, ...dates) => dates.concat(ok[key]).map(toDay).filter(Boolean).sort((a, b) => b - a)[0] || null
  const add = (it, ...dates) => {
    const own = lastOf(it.key, ...dates), days = ago(own || since, now)
    if (days != null && days >= CHECK_DAYS) out.push({ ...it, days, age: own ? ageText(days) : 'not checked yet' })
  }
  for (const i of (otherInvList || []).filter((x) => held(x) && Number(x.currentValue) > 0)) {
    if (isLent(i)) {
      const s = lentNow(i, now)
      if (!(s.owed > 0)) continue
      const last = s.dyn.received.length ? s.dyn.received[s.dyn.received.length - 1].date : s.dyn.givenOn
      add({ key: `lent:${i.investmentId}`, group: 'Money lent', kind: 'lent', id: i.investmentId, title: i.investmentName || 'Money lent',
        detail: `Owed today ${formatINR(s.owed)}${s.received ? ` · ${formatINR(s.received)} back so far` : ''}`, ask: 'Anything paid back since?',
        ok: 'Nothing new', to: `/investments/other?edit=${i.investmentId}`, update: 'Add money back' }, last, i.lastUpdated)
      continue
    }
    if (valuedByWeight(i)) continue   // gold and silver by weight follow today's price
    add({ key: `oi:${i.investmentId}`, group: 'Investments', kind: 'other', id: i.investmentId, title: i.investmentName || i.investmentType,
      detail: `${i.investmentType} · ${formatINR(Number(i.currentValue))}`, ask: 'Still worth this?', ok: 'Still right', to: `/investments/other?edit=${i.investmentId}`, update: 'Update' }, i.lastUpdated)
  }
  for (const l of (liabilityList || []).filter((x) => x.status === 'Active' && Number(x.outstandingBalance) > 0)) {
    if (isFamilyLoan(l)) {
      const s = loanNow(l, now)
      const last = s.dyn.received.length ? s.dyn.received[s.dyn.received.length - 1].date : s.dyn.givenOn
      add({ key: `loan:${l.liabilityId}`, group: 'Loans', kind: 'flend', id: l.liabilityId, title: `Borrowed from ${l.lenderName || 'family'}`,
        detail: `You owe ${formatINR(s.owed)}${s.received ? ` · ${formatINR(s.received)} paid so far` : ''}`, ask: 'Paid anything since?',
        ok: 'Nothing new', to: `/accounts/loans?edit=${l.liabilityId}`, update: 'Add a payment' }, last, l.lastUpdated)
      continue
    }
    add({ key: `loan:${l.liabilityId}`, group: 'Loans', kind: 'loan', id: l.liabilityId, title: `${l.liabilityType || 'Loan'}${l.lenderName ? ` · ${l.lenderName}` : ''}`,
      detail: `Outstanding ${formatINR(Number(l.outstandingBalance))}${Number(l.emiAmount) > 0 ? ` · EMI ${formatINR(Number(l.emiAmount))}` : ''}`, ask: 'Still owed this much?',
      ok: 'Still right', to: `/accounts/loans?edit=${l.liabilityId}`, update: 'Update' }, l.lastUpdated)
  }
  for (const p of (insurancePolicies || []).filter((x) => (x.status || 'Active') === 'Active')) {
    add({ key: `pol:${p.policyId}`, group: 'Insurance', kind: 'policy', id: p.policyId, title: p.policyName || p.policyType || 'Policy',
      detail: [p.company, Number(p.sumAssured) > 0 && `cover ${formatINR(Number(p.sumAssured))}`, p.nominee && `nominee ${p.nominee}`].filter(Boolean).join(' · '),
      ask: 'Cover, premium and nominee still right?', ok: 'Still right', to: `/accounts/insurance?edit=${p.policyId}`, update: 'Update' }, p.lastUpdated)
  }
  // the family: who to call and who knows where things are; the month's income and spending
  if ((otherInvList || []).length || (insurancePolicies || []).length) {
    add({ key: 'safety', group: 'Family', kind: 'note', title: 'Safety plan contacts', detail: 'Who to call, and who in the family knows where things are',
      ask: 'Still the right people?', ok: 'Still right', to: '/accounts/safety', update: 'Open' })
    add({ key: 'budget', group: 'Family', kind: 'note', title: 'Income and expenses', detail: 'Take-home pay and monthly spending',
      ask: 'Still about the same?', ok: 'Still right', to: '/accounts/budget?check=1', update: 'Check' })
  }
  return out
}

/** The bell asks for the check every 3 months: something is due, and the last check was 3 months ago or more */
export function checkDue(items, settings, now = new Date()) {
  const { last } = readCheck(settings)
  const days = ago(toDay(last), now)
  return items.length > 0 && (days == null || days >= CHECK_DAYS)
}
export const GROUPS = ['Investments', 'Money lent', 'Loans', 'Insurance', 'Family']
