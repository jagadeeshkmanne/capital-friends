// How a detected SIP (utils/sipDetect) reads on screen, shared by the phone and the laptop Mutual Funds pages.
import { formatINR } from '../data/familyData'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const k1 = (v) => formatINR(Math.round(v || 0))

/** The key detectSips uses for one fund in one portfolio. */
export const posKey = (h) => `${h.portfolioId}::${String(h.schemeCode || h.fundCode || '')}`

/** Several funds: per month and how many funds, "No SIP running", or null when none of them ever had one. */
export function sipLine(sips, keys) {
  const run = keys.map((x) => sips.funds[x]).filter((s) => s?.running)
  if (!run.length) return keys.some((x) => sips.funds[x]) ? { on: false, text: 'No SIP running' } : null
  const total = run.reduce((t, s) => t + s.perMonth, 0)
  return { on: true, total, count: run.length, text: `${k1(total)} / month · ${run.length} fund${run.length > 1 ? 's' : ''}` }
}

/** One fund: "₹10,000 monthly", "₹2,500 weekly · ≈ ₹10,833/mo", or when it stopped. */
export function fundSipLine(s) {
  if (!s) return null
  if (!s.running) return { on: false, text: `Stopped · last ${s.last.getDate()} ${MONTHS[s.last.getMonth()]} ${s.last.getFullYear()}` }
  return { on: true, text: s.frequency === 'monthly' ? `${k1(s.amount)} monthly` : `${k1(s.amount)} ${s.label} · ≈ ${k1(s.perMonth)}/mo` }
}
