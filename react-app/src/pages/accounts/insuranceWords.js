// The Insurance page's words and what each policy still has to say (used by InsurancePage.jsx and InsuranceHelp.jsx).
import { fromOffice, isHealth, isLife } from '../../data/insuranceEmergency'
import { dynOf, endOf, paidUp, premiumMonths } from '../../utils/insurance'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const dayOf = (d) => `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`
export const daysSay = (n) => (n < 0 ? `${-n} day${n === -1 ? '' : 's'} late` : n === 0 ? 'today' : n === 1 ? 'tomorrow' : n <= 60 ? `in ${n} days` : n < 730 ? `in ${Math.round(n / 30.44)} months` : `in ${Math.round(n / 365.25)} years`)
export const isTerm = (p) => /term/i.test(p?.policyType || '')
export const live = (p) => (p.status || 'Active') === 'Active'

/** what each policy still has to say, in the order of the list: [{ p, ask: 'covers' | 'dates' }] */
export function questions(list, people) {
  const out = []
  for (const p of list.filter(live)) {
    const d = dynOf(p), life = isLife(p.policyType)
    if (isHealth(p.policyType) && !Array.isArray(d.covers) && people.length > 1) out.push({ p, ask: 'covers' })
    if (fromOffice(p)) continue   // the office renews its own policy
    if (life ? (premiumMonths(p) > 0 && !d.renewalDate && !paidUp(p)) || !d.maturityDate : !d.renewalDate) out.push({ p, ask: 'dates' })
  }
  return out
}
/** life: the day it matures or its cover ends; null for the others */
export const endField = (p) => { const e = endOf(p); return e && { label: isTerm(p) ? 'Cover ends' : 'Matures', value: dayOf(e.date), note: e.days >= 0 ? daysSay(e.days) : 'has passed' } }
