// Money put into an investment, payment by payment (NPS; PPF and the like): typed by hand or filled for every month at once,
// and kept with the entry as short rows [date, amount, tier]. A minus amount is money taken out. With the dates known, the
// yearly return (XIRR) can be worked out, as for mutual funds.
import { computeXIRR } from './mfMetrics'

const two = (n) => String(n).padStart(2, '0')
const byDate = (a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : (a.t || 0) - (b.t || 0))

/** the payments saved with an entry, the oldest first: [{ d: '2024-04-05', a: 5000, t: 1 }] */
export const readPaid = (dyn) => (Array.isArray(dyn?.paid) ? dyn.paid : []).map((p) => ({ d: String(p?.[0] || ''), a: Number(p?.[1]) || 0, t: Number(p?.[2]) || 0 })).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.d) && x.a).sort(byDate)
export const packPaid = (list) => [...list].filter((x) => x.a).sort(byDate).map((x) => (x.t ? [x.d, x.a, x.t] : [x.d, x.a]))
/** put in, less what was taken out */
export const paidSum = (list) => list.reduce((s, x) => s + x.a, 0)

/** the same amount every month ('2022-04' to '2026-12', both in it); every: 3 or 12 for quarterly or yearly. Never after today. */
export function everyMonth({ amount, from, to, day = 5, tier = 0, every = 1, now = new Date() }) {
  const [y1, m1] = String(from).split('-').map(Number), [y2, m2] = String(to).split('-').map(Number), a = Number(amount), out = []
  if (!(a > 0) || !y1 || !m1 || !y2 || !m2) return out
  const today = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`
  for (let k = y1 * 12 + m1 - 1; k <= y2 * 12 + m2 - 1 && out.length < 720; k += every) {
    const y = Math.floor(k / 12), m = (k % 12) + 1, last = new Date(y, m, 0).getDate(), d = `${y}-${two(m)}-${two(Math.min(day, last))}`
    if (d <= today) out.push({ d, a, t: tier })
  }
  return out
}
/** One that goes on by itself: { a, every (months), day, next: '2027-02-05' }. Its payments from that day up to today, and the
 *  same with the day after them: { paid, going } */
export function goingTo(g, now = new Date()) {
  if (!(Number(g?.a) > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(String(g?.next || ''))) return { paid: [], going: null }
  const every = [1, 3, 12].includes(Number(g.every)) ? Number(g.every) : 1, day = Number(g.day) || Number(g.next.slice(8)), at = (k) => { const n = Number(g.next.slice(0, 4)) * 12 + Number(g.next.slice(5, 7)) - 1 + k * every, y = Math.floor(n / 12), m = (n % 12) + 1; return `${y}-${two(m)}-${two(Math.min(day, new Date(y, m, 0).getDate()))}` }
  const today = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`, paid = []
  let k = 0
  while (at(k) <= today && k < 720) paid.push({ d: at(k++), a: Number(g.a), t: Number(g.t) || 0 })
  return { paid, going: { a: Number(g.a), every, day, next: at(k), ...(g.t ? { t: g.t } : {}) } }
}
/** these added to those: a payment of the same day and tier is there already, so it is not added again */
export function addPaid(list, more) {
  const had = new Set(list.map((x) => `${x.d}|${x.t || 0}|${x.a < 0}`))
  return [...list, ...more.filter((x) => !had.has(`${x.d}|${x.t || 0}|${x.a < 0}`))].sort(byDate)
}

/** the yearly return, as for mutual funds: every payment on its date, and the value today. A decimal, or null (no payments, or
 *  the first one is less than three months ago) */
export function paidReturn(list, value, now = new Date()) {
  if (!list.length || !(value > 0)) return null
  const flows = list.map((x) => ({ date: new Date(`${x.d}T00:00:00`), amount: -x.a })), first = Math.min(...flows.map((f) => +f.date))
  if ((now - first) / 864e5 < 90) return null
  const r = computeXIRR([...flows, { date: now, amount: value }])
  return r != null && Number.isFinite(r) && r > -0.95 && r < 5 ? r : null
}
