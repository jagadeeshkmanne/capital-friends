// Actual spending: what really came in and went out, from bank and card statements and cash added by hand. It never
// changes the monthly plan (Income & expenses) by itself: the plans need a usual month, not the month of a trip.
//   entry: { id, date: '2026-12-07', name, text (the bank's own words), amount (+ in, − out), cat, one (a one-off),
//            acc (the account's name), who (member id), by: 'statement' | 'hand', note }
// A month: money in − spent − invested = left. A SIP, a deposit or PPF is investing, not spending (and a matured deposit is not
// income): the pages of those investments keep their own figures, so nothing is added to them here. Money moved between own
// accounts, and the card's bill (its purchases are in the card's statement), count as nothing.

/** key, name, colour, what it is: 'out' spending · 'in' money in · 'inv' investing (out, or back again) · 'skip' none of these */
export const SPEND_CATS = [
  ['groceries', 'Groceries', '#34d399', 'out'], ['eating', 'Eating out', '#fb923c', 'out'], ['home', 'Rent & home', '#60a5fa', 'out'], ['bills', 'Bills & recharges', '#fbbf24', 'out'], ['fuel', 'Fuel & travel', '#38bdf8', 'out'],
  ['shopping', 'Shopping', '#f472b6', 'out'], ['kids', 'Kids & school', '#22d3ee', 'out'], ['health', 'Health', '#f87171', 'out'], ['trips', 'Trips', '#a78bfa', 'out'], ['fun', 'Fun & subscriptions', '#c084fc', 'out'], ['family', 'Family & gifts', '#fda4af', 'out'],
  ['emi', 'Loan EMIs', '#fb7185', 'out'], ['insurance', 'Insurance', '#2dd4bf', 'out'], ['tax', 'Tax & bank charges', '#a3a3a3', 'out'], ['cash', 'Cash withdrawn', '#94a3b8', 'out'], ['cardbill', 'Card bills', '#818cf8', 'out'], ['other', 'Not sorted yet', '#64748b', 'out'],
  ['salary', 'Salary', '#34d399', 'in'], ['interest', 'Interest & dividends', '#5eead4', 'in'], ['refund', 'Refunds', '#93c5fd', 'in'], ['income', 'Other money in', '#86efac', 'in'],
  ['invest', 'Investing', '#5fe0bd', 'inv'], ['self', 'Own transfer', '#64748b', 'skip'], ['card', 'Card bill paid', '#64748b', 'skip'], ['lent', 'Lent or borrowed', '#64748b', 'skip'],
].map(([key, name, color, is]) => ({ key, name, color, is }))
const BY = Object.fromEntries(SPEND_CATS.map((c) => [c.key, c]))
export const catOf = (key) => BY[key] || BY.other
const num = (v) => Number(v) || 0
export const monthOf = (d) => String(d || '').slice(0, 7)                   // 2026-12
export const addMonth = (m, n) => { const [y, k] = m.split('-').map(Number), d = new Date(y, k - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }

/** what an entry adds to spending: money out of a spending kind; a refund takes it back */
export const spentOf = (e) => { const c = catOf(e.cat); return c.is === 'out' ? -num(e.amount) : e.cat === 'refund' ? -num(e.amount) : 0 }
export const inOf = (e) => (catOf(e.cat).is === 'in' && e.cat !== 'refund' ? num(e.amount) : 0)
export const invOf = (e) => (catOf(e.cat).is === 'inv' ? -num(e.amount) : 0)
/** cash spends added by hand come out of the cash withdrawn that month, so the same rupee is not counted twice */
const byHand = (e) => e.by === 'hand' && e.cat !== 'cash' && e.acc === 'Cash'
function cashTwice(rows) { const out = rows.filter((e) => e.cat === 'cash').reduce((s, e) => s + spentOf(e), 0); return Math.min(Math.max(0, out), rows.filter(byHand).reduce((s, e) => s + spentOf(e), 0)) }
export const spentIn = (rows) => rows.reduce((s, e) => s + spentOf(e), 0) - cashTwice(rows)

/** the first and the last day there is an entry of, and is a month there from its start? (a first statement often begins in the middle of one) */
export const spanOf = (list) => (list || []).reduce((o, e) => ({ first: !o.first || e.date < o.first ? e.date : o.first, last: e.date > o.last ? e.date : o.last }), { first: '', last: '' })
const whole = (span, m) => !!span.first && m >= monthOf(span.first) && m <= monthOf(span.last) && !(m === monthOf(span.first) && Number(span.first.slice(8)) > 5)
export const inRow = (months) => months.every((m, i) => !i || m === addMonth(months[i - 1], 1))
export const thisMonth = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
/** n months up to one */
export const lastMonths = (m, n) => Array.from({ length: n }, (_, i) => addMonth(m, i - n + 1))
/** the months of a financial year (2026: Apr 2026 to Mar 2027) or of a year, as far as they have come */
export const fyMonths = (y, now = new Date()) => Array.from({ length: 12 }, (_, i) => addMonth(`${y}-04`, i)).filter((m) => m <= thisMonth(now))
export const yearMonths = (y, now = new Date()) => Array.from({ length: 12 }, (_, i) => addMonth(`${y}-01`, i)).filter((m) => m <= thisMonth(now))
/** the period before or after: as many months again; a year steps to a whole year */
export function stepPeriod(months, dir, now = new Date()) { const l = [...months].sort(), n = l.length; return (n > 6 ? Array.from({ length: 12 }, (_, i) => addMonth(l[0], 12 * dir + i)) : l.map((m) => addMonth(m, n * dir))).filter((m) => m <= thisMonth(now)) }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
/** "December 2026", "Oct to Dec 2026", "Nov 2025 to Jan 2026", "April 2025 to March 2026" as "FY 2025-26", "3 months" */
export function periodName(months, short) {
  const l = [...(months || [])].sort(), p = (m) => m.split('-').map(Number); if (!l.length) return 'All months'; const [y, k] = p(l[0]), [y2, k2] = p(l[l.length - 1])
  if (l.length === 1) return `${(short ? MON : FULL)[k - 1]} ${y}`; if (!inRow(l)) return `${l.length} months`; if (l.length === 12 && k === 4) return `FY ${y}-${String(y2).slice(2)}`; if (l.length === 12 && k === 1) return `Year ${y}`
  return y === y2 ? `${MON[k - 1]} to ${MON[k2 - 1]} ${y}` : `${MON[k - 1]} ${y} to ${MON[k2 - 1]} ${y2}`
}

/** what a filter keeps, the months aside: { who: [], accs: [], cats: [], min } */
export const keeps = (f = {}) => (e) => (!f.who?.length || f.who.includes(e.who)) && (!f.accs?.length || f.accs.includes(e.acc)) && (!f.cats?.length || f.cats.includes(e.cat)) && (!f.min || Math.abs(num(e.amount)) >= f.min)

/** some months (none picked: all of them): { rows, moneyIn, spent (regular + oneOff), invested, left, cats: [{ …, total, n, last }], names: [{ name, cat, total, n }], unsorted,
 *  last, upTo } — last: spent in as many months before, when those are all here; upTo: a month that is not over yet is compared with the same days
 *  of the one before it (1 to 10 with 1 to 10), else it always looks cheap */
export function periodView(list, f = {}, now = new Date()) {
  const mine = (list || []).filter(keeps(f)), span = spanOf(list), months = f.months?.length ? [...f.months].sort() : null, end = months?.[months.length - 1], rows = mine.filter((e) => !months || months.includes(monthOf(e.date))).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  const upTo = end === thisMonth(now) && monthOf(span.last) === end ? Number(span.last.slice(8)) : 0, old = months && inRow(months) ? months.map((m) => addMonth(m, -months.length)) : null, has = !!old && old.every((m) => whole(span, m)), before = has ? mine.filter((e) => old.includes(monthOf(e.date)) && (!upTo || monthOf(e.date) !== old[old.length - 1] || Number(e.date.slice(8)) <= upTo)) : []
  const sum = (l, g) => l.reduce((s, e) => s + g(e), 0), by = (l) => { const o = {}; for (const e of l) { const v = spentOf(e), k = e.cat; if (v) (o[k] ||= { total: 0, n: 0 }, o[k].total += v, o[k].n++) } if (o.cash) { o.cash.total -= cashTwice(l); if (o.cash.total < 1) delete o.cash } return o }
  const sums = by(rows), was = by(before), spent = spentIn(rows), oneOff = sum(rows.filter((e) => e.one), spentOf), moneyIn = sum(rows, inOf), invested = sum(rows, invOf), names = new Map(); for (const e of rows) { const v = spentOf(e); if (!v || e.cat === 'cash') continue; const n = e.cat === 'refund' ? e.name.replace(/ refund$/i, '') : e.name, o = names.get(n) || { name: n, cat: e.cat, total: 0, n: 0 }; o.total += v; o.n += v > 0 ? 1 : 0; if (e.cat !== 'refund') o.cat = e.cat; names.set(n, o) }
  return { rows, spent, oneOff, regular: spent - oneOff, moneyIn, invested, left: moneyIn - spent - invested, last: has ? spentIn(before) : null, unsorted: rows.filter((e) => e.cat === 'other').length, upTo,
    cats: Object.entries(sums).filter(([k]) => k !== 'refund').map(([k, v]) => ({ ...catOf(k), ...v, last: has ? was[k]?.total ?? 0 : null })).sort((a, b) => b.total - a.total), names: [...names.values()].filter((n) => n.total > 0).sort((a, b) => b.total - a.total) }
}
/** one month of the family or of one person */
export const monthView = (list, month, member = 'all', now = new Date()) => periodView(list, { months: [month], who: member === 'all' ? [] : [member] }, now)
/** each of these months: [{ month, regular, oneOff, spent, any }] */
export function byMonth(list, months, f = {}) { const at = new Map(months.map((m) => [m, []])); for (const e of (list || []).filter(keeps(f))) at.get(monthOf(e.date))?.push(e); return months.map((m) => { const rows = at.get(m), spent = spentIn(rows), oneOff = rows.filter((e) => e.one).reduce((s, e) => s + spentOf(e), 0); return { month: m, spent, oneOff, regular: spent - oneOff, any: rows.length > 0 } }) }
export const monthsBack = (list, month, n = 6, member = 'all') => byMonth(list, lastMonths(month, n), { who: member === 'all' ? [] : [member] })

/**
 * A card's bill is not spending when the card's own statement is here (its purchases are). When it is not, the bill is all that is known, so it counts
 * as 'Card bills'. Here: the same sum came in on a card within five days, or a card (one for each bill of a month) has purchases in the 60 days before.
 */
export function withCardBills(list, accounts = {}) {
  const isCard = (acc) => accounts[acc]?.kind === 'card' || (!accounts[acc] && /\bcard\b|amex|slice|scapia/i.test(acc)), day = (d) => Date.parse(`${d}T00:00:00Z`) / 864e5, bills = (list || []).filter((e) => e.cat === 'card' && e.amount < 0 && !isCard(e.acc)); if (!bills.length) return list || []
  const cards = new Map(); for (const e of list) if (isCard(e.acc)) { const c = cards.get(e.acc) || { got: [], days: [] }; if (e.amount > 0) c.got.push(e); else c.days.push(day(e.date)); cards.set(e.acc, c) }
  const used = new Set(), known = new Set(), rest = []; for (const b of bills) { const hit = [...cards].find(([, c]) => c.got.some((g) => Math.abs(g.amount + b.amount) < 1 && Math.abs(day(g.date) - day(b.date)) <= 5)); if (hit) { known.add(b); used.add(`${hit[0]}|${monthOf(b.date)}`) } else rest.push(b) }
  for (const b of rest) { const d = day(b.date), c = [...cards].find(([n, x]) => !used.has(`${n}|${monthOf(b.date)}`) && x.days.some((y) => y <= d && y >= d - 60)); if (c) { used.add(`${c[0]}|${monthOf(b.date)}`); known.add(b) } }
  return list.map((e) => (e.cat === 'card' && e.amount < 0 && !isCard(e.acc) && !known.has(e) ? { ...e, cat: 'cardbill' } : e))
}

/** which line of the monthly plan a kind of spending belongs to (utils/budget.js EXPENSE_KINDS) */
const PLAN = { groceries: ['groceries'], eating: ['fun'], fun: ['fun'], home: ['rent', 'maid', 'maintenance'], bills: ['power', 'phone'], fuel: ['travel'], kids: ['school', 'tuition', 'college'], health: ['medical'], family: ['parents'] }
/**
 * the monthly plan beside what is really spent: the average of the full months (one-offs left out), for the kinds both have.
 * plan: [{ kind, month (rupees a month) }]. Returns [{ key, name, color, plan, real, diff, kinds }], the biggest gap first;
 * nothing until there are two full months to go by.
 */
export function planVsReal(list, plan, now = new Date(), member = 'all') {
  const span = spanOf(list), months = [1, 2, 3].map((k) => addMonth(thisMonth(now), -k)).filter((m) => whole(span, m)); if (months.length < 2) return []
  const groups = new Map(); for (const [cat, kinds] of Object.entries(PLAN)) { const k = kinds.join(), g = groups.get(k) || { cats: [], kinds }; g.cats.push(cat); groups.set(k, g) }
  return [...groups.values()].map(({ cats, kinds }) => { const real = months.reduce((s, m) => s + monthView(list, m, member).rows.filter((e) => cats.includes(e.cat) && !e.one).reduce((t, e) => t + spentOf(e), 0), 0) / months.length, p = plan.filter((x) => kinds.includes(x.kind)).reduce((s, x) => s + num(x.month), 0); return { key: cats[0], name: cats.map((c) => catOf(c).name).join(' and '), color: catOf(cats[0]).color, plan: p, real: Math.max(0, Math.round(real / 100) * 100), kinds } })
    .filter((x) => x.plan > 0 || x.real >= 500).map((x) => ({ ...x, diff: x.real - x.plan })).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
}
