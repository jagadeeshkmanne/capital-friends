// The investments besides mutual funds and stocks, ready for their pages: each one with its value today, what was put in,
// the profit, and the few facts its kind has (an FD's maturity, gold's weight, a house's loan). Nothing is added up twice:
// sold or matured ones are history, gold kept by weight follows today's rate, money lent is what is owed today.
import { isHeld, isPast } from '../../../utils/held'
import { isLent } from '../../../utils/moneyLent'
import { metalLiveValue } from '../../../utils/metals'
import { OFFICIAL_RATES } from '../../../utils/fixedIncome'
import { monthsOld, isStale } from '../../../utils/stale'
import { openPortfolios, isClosedPortfolio } from '../../../utils/mfClosed'
import { KINDS, kindOf } from '../../../utils/otherKinds'
import { npsHolding } from '../../../utils/nps'
import { savedEpf, epfReturn } from '../../../utils/epf/passbook'
import { readPaid, paidSum, paidReturn } from '../../../utils/payments'
import { npsShort } from '../../../utils/nps/statement'
import { depositOn, isDepositType } from '../../../utils/deposits'
import { ppfOn, isPpfType } from '../../../utils/ppf'

const num = (v) => Number(v) || 0
/** an investment's extra fields (kept as JSON text in the sheet, sometimes twice over) */
export const dynOf = (i) => { try { let d = i?.dynamicFields || {}; if (typeof d === 'string') d = JSON.parse(d); if (typeof d === 'string') d = JSON.parse(d); return d && typeof d === 'object' ? d : {} } catch { return {} } }
/** a date from the sheet: 2027-02-10 or 10/02/2027 */
export function dateOf(v) {
  const t = String(v || '').trim(), m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(t), y = /^(\d{4})-(\d{2})-(\d{2})/.exec(t)
  const d = m ? new Date(+m[3], +m[2] - 1, +m[1]) : y ? new Date(+y[1], +y[2] - 1, +y[3]) : null
  return d && !Number.isNaN(d.getTime()) ? d : null
}
export const daysTo = (d, now = new Date()) => Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5)
export const inDays = (n) => (n < 0 ? 'matured' : n === 0 ? 'today' : n === 1 ? 'tomorrow' : n <= 60 ? `in ${n} days` : n < 730 ? `in ${Math.round(n / 30.44)} months` : `in ${(n / 365.25).toFixed(1).replace(/\.0$/, '')} years`)
const OFFICIAL = [[/^ppf|public provident/i, 'PPF'], [/^vpf/i, 'VPF'], [/^epf|provident/i, 'EPF'], [/sukanya|^ssy/i, 'SSY']]

/** one investment as its page shows it */
function row(i, { metals, loans, now, npsRows }) {
  const dyn = dynOf(i), kind = kindOf(i), type = String(i.investmentType || '')
  // NPS kept by its units: the price list the page shows (the server does the same for everyone else)
  const nps = kind === 'nps' && npsRows && Array.isArray(dyn.schemes) && dyn.schemes.length ? npsHolding(dyn.schemes, npsRows) : null, units = nps?.total || 0
  const ppf = kind === 'ppf' && isPpfType(type) ? { ...ppfOn(i, now), dyn } : null, p = ppf?.ok ? ppf : null   // its balance worked out from its deposits
  const live = metalLiveValue(type, dyn, metals) || units, value = live > 0 ? live : p ? Math.round(p.value) : num(i.currentValue)
  const dep = kind === 'deposits' && isDepositType(type) ? depositOn(i, now) : null, self = !!dep?.ok && !dep.t.byHand && dep.started   // worked out from its terms
  const epf = kind === 'epf' ? savedEpf(dyn) : null, paid = p ? p.t.paid : readPaid(dyn), short = kind === 'nps' ? npsShort(dyn.npsSums, paid) : 0, put = p ? p.put || 0 : paid.length && !short ? paidSum(paid) : num(i.investedAmount), invested = put > 1 ? put : value   // short: contributions of years whose statement is not here
  const linked = String(i.linkedLiabilityId || '').split(',').map((x) => loans[x.trim()]).filter(Boolean)
  const official = OFFICIAL.find(([re]) => re.test(type))?.[1], matures = dateOf(p ? p.next : dyn.maturityDate)
  // a bond: what it pays a year, and what comes back at the end (its face value, whatever its price is today)
  const back = kind === 'bonds' ? num(dyn.faceValue) * num(dyn.units) : 0, income = kind === 'bonds' ? ((back || value) * num(dyn.interestRate)) / 100 : 0
  return {
    i, id: i.investmentId, kind, type, name: i.investmentName || type, who: i.familyMemberId || '', whoName: i.familyMemberName || '',
    value, invested, profit: self ? dep.earned : p ? p.earned : value - invested, noCost: !(put > 1), live: live > 0 || self || !!p, dep, ppf, paid, short, xirr: p ? p.xirr : short ? null : paid.length ? paidReturn(paid, value, now) : epf ? epfReturn([epf])?.rate ?? null : null,
    rate: p ? p.rate : num(dyn.interestRate) || (official ? OFFICIAL_RATES[official] : 0), rateOfficial: p ? !p.t.rates.length : !num(dyn.interestRate) && !!official,
    nps, epf, units: num(dyn.units), isin: String(dyn.isin || ''), payout: String(dyn.payout || ''), back, income,
    monthly: num(dyn.monthlyContribution), matures, days: matures ? daysTo(matures, now) : null,
    grams: num(dyn.weightGrams), purity: String(dyn.purity || ''), loan: linked.reduce((s, l) => s + num(l.outstandingBalance), 0), loans: linked,
    months: live > 0 || self || p ? null : monthsOld(i, now), stale: isStale(i, undefined, now),
  }
}
const sum = (list, k) => list.reduce((s, x) => s + x[k], 0)
const totalsOf = (rows) => ({ value: sum(rows, 'value'), invested: sum(rows, 'invested'), profit: sum(rows, 'profit') })

/** every NPS scheme of these accounts, with its person: { id, row (its facts and price), units, value, tier, who, i } */
export const schemesOf = (rows) => rows.flatMap((r) => (r.nps?.list || []).filter((s) => s.row && s.units > 0).map((s) => ({ ...s, tier: s.row.tier, who: r.whoName, key: `${r.id}:${s.id}`, i: r.i })))

/** the members who hold these, the one with the most first; those without a member come last */
export function byMember(rows) {
  const m = new Map()
  for (const r of rows) { if (!m.has(r.who)) m.set(r.who, { who: r.who, name: r.whoName, rows: [] }); m.get(r.who).rows.push(r) }
  return [...m.values()].map((g) => ({ ...g, ...totalsOf(g.rows), rows: g.rows.sort((a, b) => b.value - a.value) })).sort((a, b) => (!a.who - !b.who) || b.value - a.value)
}

/** everything the pages need. list: Other Investments (money lent already at what is owed today); member: 'all' or one person */
export function buildOthers({ list, member = 'all', metals = null, liabilities = [], npsRows = null, now = new Date() }) {
  const mine = (list || []).filter((i) => member === 'all' || i.familyMemberId === member)
  const loans = Object.fromEntries((liabilities || []).map((l) => [l.liabilityId, l]))
  const rows = mine.filter(isHeld).map((i) => row(i, { metals, loans, now, npsRows }))
  const kinds = KINDS.map((k) => { const r = rows.filter((x) => x.kind === k.key); return { ...k, rows: r, n: r.length, ...totalsOf(r), people: byMember(r).filter((g) => g.who) } }).filter((k) => k.n)
  return { rows, kinds, ...totalsOf(rows), kind: (key) => kinds.find((k) => k.key === key) || null,
    past: mine.filter((i) => isPast(i) && !isLent(i)), lent: mine.filter((i) => isLent(i) && isHeld(i)), lentClosed: mine.filter((i) => isLent(i) && !isHeld(i) && i.status !== 'Inactive') }
}

/** mutual funds and stocks together, worked out as Home does it (money in, less what was taken out; closed portfolios' profit counted) */
export function marketTotals({ mfPortfolios, mfHoldings, stockPortfolios, stockHoldings, member = 'all' }) {
  const mine = (l) => (l || []).filter((p) => p.status === 'Active' && (member === 'all' || p.ownerId === member))
  const open = openPortfolios(mine(mfPortfolios), mfHoldings), ids = new Set(open.map((p) => p.portfolioId)), held = (mfHoldings || []).filter((h) => ids.has(h.portfolioId) && h.units > 0)
  const mfVal = held.reduce((s, h) => s + num(h.currentValue), 0), mfIn = open.reduce((s, p) => s + num(p.totalInvestment), 0) || held.reduce((s, h) => s + (num(h.investment) > 1 ? num(h.investment) : num(h.currentValue)), 0)
  const closed = mine(mfPortfolios).filter((p) => isClosedPortfolio(p, mfHoldings)).reduce((s, p) => s + num(p.realizedPL), 0)
  const sids = new Set(mine(stockPortfolios).map((p) => p.portfolioId)), sh = (stockHoldings || []).filter((h) => sids.has(h.portfolioId))
  const stVal = sh.reduce((s, h) => s + num(h.currentValue), 0), stIn = sh.reduce((s, h) => s + (num(h.totalInvestment) > 1 ? num(h.totalInvestment) : num(h.currentValue)), 0)
  const people = (ps) => [...new Map(ps.map((p) => [p.ownerId, { who: p.ownerId, name: p.ownerName }])).values()]
  return {
    mf: { value: mfVal, invested: mfIn, profit: mfVal - mfIn + closed, n: new Set(held.map((h) => h.schemeCode || h.fundCode || h.fundName)).size, people: people(open) },
    stocks: { value: stVal, invested: stIn, profit: stVal - stIn, n: new Set(sh.map((h) => h.symbol)).size, people: people(mine(stockPortfolios).filter((p) => sh.some((h) => h.portfolioId === p.portfolioId))) },
  }
}

/** what adding one of a kind is called */
export const addWordOf = (key) => ({ more: 'Add an investment', cash: 'Add an account', gold: 'Add gold or silver', property: 'Add a property', lent: 'Add money lent', deposits: 'Add a deposit', bonds: 'Add a bond', shares: 'Add shares', epf: 'Add EPF', ppf: 'Add PPF', nps: 'Add NPS', crypto: 'Add crypto' })[key] || 'Add an investment'
