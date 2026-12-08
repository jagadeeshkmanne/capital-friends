// SIPs worked out from the imported statement (CAMS marks each instalment as SIP): no need to type the SIP amount.
// For each fund in each portfolio: is the SIP still running, how often it is paid (daily, weekly, fortnightly, monthly,
// quarterly; two SIPs a month on different days count as fortnightly) and what it comes to per month.

const DAY = 864e5
const STOPPED_DAYS = 45   // no instalment in the 45 days before the newest data: the SIP has stopped (same rule as the import reminder)
const WINDOW_DAYS = 100   // recent instalments used for the amount (a step-up shows quickly)

function toDate(v) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(v || ''))
  const d = m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : new Date(v)
  return v && !Number.isNaN(d.getTime()) ? d : null
}
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null }
function freqOf(gap) {
  if (gap == null) return { key: 'monthly', label: 'monthly' }   // one instalment: CAMS SIPs are monthly unless the gaps say otherwise
  if (gap <= 2) return { key: 'daily', label: 'daily' }
  if (gap <= 10) return { key: 'weekly', label: 'weekly' }
  if (gap <= 20) return { key: 'fortnightly', label: 'fortnightly' }
  if (gap <= 45) return { key: 'monthly', label: 'monthly' }
  return { key: 'quarterly', label: 'quarterly' }
}
const PER_MONTH = { daily: 21.7, weekly: 4.33, fortnightly: 2.17, monthly: 1, quarterly: 1 / 3 }

/** { 'portfolioId::fundCode': { running, frequency, label, amount, perMonth, last, count } } and per portfolio totals. */
export function detectSips(transactions, asOf) {
  const sips = (transactions || []).filter((t) => String(t.type).toUpperCase() === 'BUY' && /SIP/i.test(String(t.transactionType || '')))
  const newest = asOf || (transactions || []).map((t) => toDate(t.date)).filter(Boolean).sort((a, b) => b - a)[0]
  const byFund = {}
  for (const t of sips) { const d = toDate(t.date); if (!d) continue; const k = `${t.portfolioId}::${t.fundCode}`; (byFund[k] ||= []).push({ d, amt: Number(t.totalAmount) || 0 }) }
  const funds = {}, portfolios = {}
  for (const [k, list] of Object.entries(byFund)) {
    list.sort((a, b) => a.d - b.d)
    const last = list[list.length - 1]
    const running = !!newest && newest - last.d <= STOPPED_DAYS * DAY
    const recent = list.filter((x) => last.d - x.d <= WINDOW_DAYS * DAY)
    const gaps = recent.slice(1).map((x, i) => (x.d - recent[i].d) / DAY).filter((g) => g > 0.5)
    const gap = median(gaps)
    const f = freqOf(gap)
    // per month from what was really paid in the recent window (handles two SIPs in one fund, or a step-up)
    const span = recent.length > 1 ? (last.d - recent[0].d) / DAY + (gap || 30.44) : null
    const perMonth = span && (f.key === 'daily' || f.key === 'weekly' || f.key === 'fortnightly') ? recent.reduce((s, x) => s + x.amt, 0) / (span / 30.44) : last.amt * PER_MONTH[f.key]
    funds[k] = { running, frequency: f.key, label: f.label, amount: last.amt, perMonth: Math.round(perMonth), last: last.d, count: list.length }
    if (running) { const pid = k.split('::')[0]; portfolios[pid] = (portfolios[pid] || 0) + Math.round(perMonth) }
  }
  return { funds, portfolios }
}
