// How long since an Other Investment was last updated (the sheet keeps the date). Net worth, goals and Need money
// use these values, so the app shows when one is old. Gold and silver entered by weight are valued at today's rate, so
// they never go stale.

import { isHeld } from './held.js'
import { worksItself } from './deposits.js'
const parse = (s) => {
  const v = String(s || '').trim()
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(v)
  const d = dmy ? new Date(+dmy[3], +dmy[2] - 1, +dmy[1]) : new Date(v)
  return Number.isNaN(d.getTime()) ? null : d
}
const parseDyn = (v) => { if (v && typeof v === 'object') return v; try { return JSON.parse(v || '{}') || {} } catch { return {} } }

/** gold or silver kept by weight: its value follows the price by itself */
export const valuedByWeight = (i) => /gold|silver/i.test(String(i?.investmentType || '')) && Number(parseDyn(i?.dynamicFields).weightGrams) > 0
/** money lent: what is owed is worked out every day from what was given, the interest and what came back; a deposit with all its
 *  terms: from its rate and dates */
const workedOut = (i) => /^money lent$/i.test(String(i?.investmentType || '').trim()) || worksItself(i)

/** whole months since it was last updated, or null when the date is not known */
export function monthsOld(i, now = new Date()) {
  const d = parse(i?.lastUpdated)
  if (!d) return null
  return Math.max(0, Math.floor((now - d) / (30.44 * 864e5)))
}
/** "this month", "5 months ago", "1 year ago" */
export function agoText(m) {
  if (m == null) return ''
  if (m < 1) return 'this month'
  if (m < 12) return `${m} month${m === 1 ? '' : 's'} ago`
  const y = Math.floor(m / 12)
  return `${y} year${y === 1 ? '' : 's'} ago`
}
/** old enough to ask for an update: 3 months on the page, 6 for an Action Item */
export const STALE_MONTHS = 3, NUDGE_MONTHS = 6
export const isStale = (i, months = STALE_MONTHS, now = new Date()) => {
  if (!isHeld(i) || valuedByWeight(i) || workedOut(i) || !(Number(i.currentValue) > 0)) return false
  const m = monthsOld(i, now)
  return m != null && m >= months
}
