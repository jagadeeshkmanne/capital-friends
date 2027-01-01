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
export const thisMonth = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
/** n months up to one */
export const lastMonths = (m, n) => Array.from({ length: n }, (_, i) => addMonth(m, i - n + 1))
export const monthStart = (m) => `${m}-01`
export const monthEnd = (m) => { const [y, k] = m.split('-').map(Number); return `${m}-${new Date(y, k, 0).getDate()}` }
const at = (d) => Date.parse(`${d}T00:00:00Z`) / 864e5
export const addDays = (d, n) => new Date((at(d) + n) * 864e5).toISOString().slice(0, 10)
/** the months from one day to another: ['2026-10', '2026-11'] */
export function monthsOf(from, to) { const l = []; for (let m = monthOf(from); m && m <= monthOf(to) && l.length < 600; m = addMonth(m, 1)) l.push(m); return l }
/** when a range is made of whole months, those months; else null */
export const wholeMonths = (from, to) => (from && to && from === monthStart(monthOf(from)) && to === monthEnd(monthOf(to)) && from <= to ? monthsOf(from, to) : null)
/** the range before or after this one: as many months again (a year steps to a whole year), or as many days */
export function stepRange({ from, to }, dir) {
  const ms = wholeMonths(from, to); if (!ms) { const n = at(to) - at(from) + 1; return { from: addDays(from, dir * n), to: addDays(to, dir * n) } }
  const n = ms.length > 6 ? 12 : ms.length, a = addMonth(ms[0], dir * n); return { from: monthStart(a), to: monthEnd(addMonth(a, n - 1)) }
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], say = (d, y = true) => `${Number(d.slice(8))} ${MON[Number(d.slice(5, 7)) - 1]}${y ? ` ${d.slice(0, 4)}` : ''}`
export const monthName = (m, short) => `${(short ? MON : FULL)[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`
/** "December 2026", "Oct to Dec 2026", "FY 2025-26", "Year 2026", "5 Oct to 12 Nov 2026", "All dates" */
export function rangeName({ from, to } = {}, short) {
  if (!from || !to) return 'All dates'; const l = wholeMonths(from, to), same = from.slice(0, 4) === to.slice(0, 4)
  if (!l) return from === to ? say(from) : monthOf(from) === monthOf(to) ? `${Number(from.slice(8))} to ${say(to)}` : `${say(from, !same)} to ${say(to)}`; const a = l[0], b = l[l.length - 1], k = a.slice(5)
  if (l.length === 1) return monthName(a, short); if (l.length === 12 && k === '04') return `FY ${a.slice(0, 4)}-${b.slice(2, 4)}`; if (l.length === 12 && k === '01') return `Year ${a.slice(0, 4)}`
  return `${MON[Number(k) - 1]}${same ? '' : ` ${a.slice(0, 4)}`} to ${monthName(b, true)}`
}
/** the usual ranges, one tap each: [{ key, name, from, to }]. They go by the newest month there is an entry of, so "3 months" is never half empty */
export function quickRanges(list, now = new Date()) {
  const last = monthOf(spanOf(list).last) || thisMonth(now), cur = thisMonth(now), y = Number(cur.slice(0, 4)), fy = Number(cur.slice(5)) < 4 ? y - 1 : y, r = (key, name, a, b) => ({ key, name, from: monthStart(a), to: monthEnd(b) }), word = (m) => (m === cur ? 'This month' : m === addMonth(cur, -1) ? 'Last month' : monthName(m, true))
  return [r('m0', word(last), last, last), r('m1', word(addMonth(last, -1)), addMonth(last, -1), addMonth(last, -1)), r('m3', '3 months', addMonth(last, -2), last), r('m6', '6 months', addMonth(last, -5), last), r('m12', '12 months', addMonth(last, -11), last), r('y', `Year ${last.slice(0, 4)}`, `${last.slice(0, 4)}-01`, `${last.slice(0, 4)}-12`), r('fy', `FY ${fy}-${String(fy + 1).slice(2)}`, `${fy}-04`, `${fy + 1}-03`), r('fy1', `FY ${fy - 1}-${String(fy).slice(2)}`, `${fy - 1}-04`, `${fy}-03`), { key: 'all', name: 'All dates', from: '', to: '' }]
}

/** what a filter keeps, the dates aside: { who: [], accs: [], cats: [], min } */
export const keeps = (f = {}) => (e) => (!f.who?.length || f.who.includes(e.who)) && (!f.accs?.length || f.accs.includes(e.acc)) && (!f.cats?.length || f.cats.includes(e.cat)) && (!f.min || Math.abs(num(e.amount)) >= f.min)

/** the entries from f.from to f.to (none: all of them): { rows, moneyIn, spent (regular + oneOff), invested, left, cats: [{ …, total, n, last }], names: [{ name, cat, total, n }],
 *  unsorted, last, upTo } — last: spent in the range before this one, as long, when all of it is here; upTo: a month that is not over yet is compared
 *  with the same days of the one before it (1 to 10 with 1 to 10), else it always looks cheap */
export function periodView(list, f = {}, now = new Date()) {
  const mine = (list || []).filter(keeps(f)), span = spanOf(list), { from = '', to = '' } = f, ranged = !!from && !!to, rows = mine.filter((e) => (!from || e.date >= from) && (!to || e.date <= to)).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  const ms = ranged ? wholeMonths(from, to) : null, end = ms?.[ms.length - 1], upTo = end === thisMonth(now) && monthOf(span.last) === end ? Number(span.last.slice(8)) : 0, old = ranged ? (ms ? { from: monthStart(addMonth(ms[0], -ms.length)), to: monthEnd(addMonth(end, -ms.length)) } : stepRange({ from, to }, -1)) : null
  const has = !!old && !!span.first && old.from >= (ms ? monthStart(monthOf(span.first)) : span.first) && (!ms || whole(span, monthOf(old.from))), cut = has && upTo ? `${monthOf(old.to)}-${String(upTo).padStart(2, '0')}` : old?.to, before = has ? mine.filter((e) => e.date >= old.from && e.date <= cut) : []
  const sum = (l, g) => l.reduce((s, e) => s + g(e), 0), by = (l) => { const o = {}; for (const e of l) { const v = spentOf(e), k = e.cat; if (v) (o[k] ||= { total: 0, n: 0 }, o[k].total += v, o[k].n++) } if (o.cash) { o.cash.total -= cashTwice(l); if (o.cash.total < 1) delete o.cash } return o }
  const sums = by(rows), was = by(before), spent = spentIn(rows), oneOff = sum(rows.filter((e) => e.one), spentOf), moneyIn = sum(rows, inOf), invested = sum(rows, invOf), names = new Map(); for (const e of rows) { const v = spentOf(e); if (!v || e.cat === 'cash') continue; const n = e.cat === 'refund' ? e.name.replace(/ refund$/i, '') : e.name, o = names.get(n) || { name: n, cat: e.cat, total: 0, n: 0 }; o.total += v; o.n += v > 0 ? 1 : 0; if (e.cat !== 'refund') o.cat = e.cat; names.set(n, o) }
  return { rows, spent, oneOff, regular: spent - oneOff, moneyIn, invested, left: moneyIn - spent - invested, last: has ? spentIn(before) : null, old: has ? { from: old.from, to: cut } : null, unsorted: rows.filter((e) => e.cat === 'other').length, upTo,
    cats: Object.entries(sums).filter(([k]) => k !== 'refund').map(([k, v]) => ({ ...catOf(k), ...v, last: has ? was[k]?.total ?? 0 : null })).sort((a, b) => b.total - a.total), names: [...names.values()].filter((n) => n.total > 0).sort((a, b) => b.total - a.total) }
}
/** one month of the family or of one person */
export const monthView = (list, month, member = 'all', now = new Date()) => periodView(list, { from: monthStart(month), to: monthEnd(month), who: member === 'all' ? [] : [member] }, now)
/** each of these months (only the days of f.from to f.to, when given): [{ month, regular, oneOff, spent, any }] */
export function byMonth(list, months, f = {}) { const of = new Map(months.map((m) => [m, []])); for (const e of (list || []).filter(keeps(f))) if ((!f.from || e.date >= f.from) && (!f.to || e.date <= f.to)) of.get(monthOf(e.date))?.push(e); return months.map((m) => { const rows = of.get(m), spent = spentIn(rows), oneOff = rows.filter((e) => e.one).reduce((s, e) => s + spentOf(e), 0); return { month: m, spent, oneOff, regular: spent - oneOff, any: rows.length > 0 } }) }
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

/**
 * Income that comes every month: salary, pension, rent, or the same name, in at least two of the last three full months. A salary that comes on the
 * 31st one month and the 1st of the next still counts once a month. Returns [{ kind (as in the plan, utils/budget.js), who, name, month (rupees) }].
 */
export function regularIncome(list, now = new Date(), member = 'all') {
  const span = spanOf(list), months = [1, 2, 3].map((k) => addMonth(thisMonth(now), -k)).filter((m) => whole(span, m)), g = new Map(); if (months.length < 2) return []
  for (const e of list || []) {
    if (!['salary', 'income'].includes(e.cat) || !(e.amount > 0) || !months.includes(monthOf(e.date)) || (member !== 'all' && e.who !== member)) continue
    const said = `${e.name} ${e.text}`, kind = e.cat === 'salary' ? (/pension/i.test(said) ? 'pension' : 'salary') : /\brent\b/i.test(said) ? 'rent' : 'other', k = `${e.who}|${kind === 'other' ? e.name.toLowerCase().replace(/[^a-z0-9]/g, '') : kind}`, o = g.get(k) || { kind, who: e.who, name: { salary: 'Salary', pension: 'Pension', rent: 'Rent received' }[kind] || e.name, l: [], in: new Set() }
    o.l.push(num(e.amount)); o.in.add(monthOf(e.date)); g.set(k, o)
  }
  return [...g.values()].map(({ l, in: seen, ...o }) => { const s = [...l].sort((a, b) => a - b), n = s.length, mid = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; return { ...o, months: seen.size, month: Math.round(mid * Math.max(1, Math.round(n / months.length))), even: s[n - 1] <= s[0] * 1.5 } })
    .filter((o) => o.months >= 2 && o.month >= 500 && (o.kind !== 'other' || o.even)).sort((a, b) => b.month - a.month).map(({ kind, who, name, month }) => ({ kind, who, name, month }))
}
/** the plan's income beside what really comes in. income: [{ kind, member, month }]. Returns [{ kind, who, name, plan, real, diff, near }] */
export function incomeVsReal(list, income = [], now = new Date(), member = 'all') {
  return regularIncome(list, now, member).map((r) => { const plan = income.filter((x) => x.kind === r.kind && (!x.member || x.member === r.who)).reduce((s, x) => s + num(x.month), 0), diff = r.month - plan; return { kind: r.kind, who: r.who, name: r.name, plan, real: r.month, diff, near: plan > 0 && Math.abs(diff) <= Math.max(500, plan * 0.03) } })
}
