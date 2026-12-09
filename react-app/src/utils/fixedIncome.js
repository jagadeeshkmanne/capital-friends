// Fixed income in the Family NAV: FDs, RDs, EPF, VPF, PPF and Sukanya have no market price, but a known interest rate, so
// the NAV follows them too once their details are complete. The server does the daily work (gas-webapp FamilyNav.js,
// fnavFixedSpec_ and fnavFixed_, same rules); this file decides, for the page and the form, what counts and what is missing.
//   FD: grows from its start date at its own rate until it matures, then leaves as money out. Needs amount, rate, start
//       date and maturity date.
//   EPF, VPF, PPF, Sukanya: the balance you type plus the interest earned since 1 April at the official rate (or yours).
//   RD: the same with its own rate. Update the balance whenever you like: a new balance is money in or out, not growth.
export const OFFICIAL_RATES = { EPF: 8.25, VPF: 8.25, PPF: 7.1, SSY: 8.2 }   // % a year: EPF 2025-26; PPF, Sukanya Oct–Dec 2026

const num = (v) => Number(v) || 0
const validDay = (v) => { const s = String(v || '').trim(); return /^\d{4}-\d{1,2}-\d{1,2}/.test(s) || /^\d{1,2}[/-]\d{1,2}[/-]\d{4}/.test(s) }

/** Which fixed income this is, and what is still missing before the NAV counts it; null when it is not fixed income. */
export function fixedSpec(i) {
  if (/^(inactive|closed|sold|matured|redeemed)/i.test(String(i?.status || ''))) return null
  const type = String(i?.investmentType || ''), name = String(i?.investmentName || ''), df = i?.dynamicFields || {}
  const rate = num(df.interestRate), missing = []
  if (/fixed deposit|^fd$/i.test(type)) {
    if (!(num(i.investedAmount) > 0 || num(i.currentValue) > 0)) missing.push('amount')
    if (!(rate > 0)) missing.push('interest rate')
    if (!validDay(df.startDate)) missing.push('start date')
    if (!validDay(df.maturityDate)) missing.push('maturity date')
    return { kind: 'deposit', key: 'FD', rate, missing }
  }
  const key = /\bvpf\b/i.test(`${type} ${name}`) ? 'VPF' : /\bepf\b|provident/i.test(type) ? 'EPF' : /\bppf\b/i.test(type) ? 'PPF'
    : /sukanya|\bssy\b/i.test(`${type} ${name}`) ? 'SSY' : /recurring|^rd$/i.test(type) ? 'RD' : ''
  if (!key) return null
  if (!(num(i.currentValue) > 0)) missing.push('balance')
  if (key === 'RD' && !(rate > 0)) missing.push('interest rate')
  return { kind: 'balance', key, rate: rate || OFFICIAL_RATES[key] || 0, missing }
}
