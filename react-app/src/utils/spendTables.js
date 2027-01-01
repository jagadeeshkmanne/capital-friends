// Actual spending as plain tables: what the page's filter shows, for its PDF and Excel file and for the Spending part of Reports. The rows are the
// same in all of them. A cell is a raw value and its column says how to show it (reportTables.js has the list).
import { tagsFor } from './ticks'
import { catOf, inOf, incomeVsReal, lastMonths, monthEnd, monthName, monthOf, monthStart, monthsOf, periodView, planVsReal, rangeName, spanOf, spentOf, wholeMonths } from './spending.js'

const col = (t, k = 'rs', w = 1) => ({ t, k, w }), less = (c) => ({ ...c, no: true }), day = (d) => new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8))), sum = (l, g) => l.reduce((s, e) => s + g(e), 0), dash = (v) => (Math.abs(v) < 0.5 ? null : v)
/** a column with nothing in it takes no room (no: not on a phone) */
const lean = (t) => { const keep = t.cols.map((c, i) => !i || c.k === 'text' || t.rows.some((r) => r.cells[i] != null && r.cells[i] !== '')); return keep.every(Boolean) ? t : { ...t, cols: t.cols.filter((_, i) => keep[i]), rows: t.rows.map((r) => ({ ...r, cells: r.cells.filter((_, i) => keep[i]) })) } }
/** more entries than this are in the Excel file only: fifty fit on a page of the PDF */
export const MOST = 700

/**
 * list: the entries (withCardBills); f: the filter; people: [{ id, first }]; plan, income: the monthly plan's lines, [{ kind, member, month }]; want: the tables to make, in their order.
 * Returns { v: the period's figures, tables }.
 */
export function spendTables({ list, f = {}, people = [], plan = [], income = [], now = new Date(), want = ['cats', 'months', 'in', 'plan', 'names', 'who', 'accs', 'all'] }) {
  const v = periodView(list, f, now), ms = f.from && f.to ? wholeMonths(f.from, f.to) : null, one = ms?.length === 1, name = rangeName(f), part = f.cats?.length || f.accs?.length || f.min, out = [], first = (id) => people.find((p) => p.id === id)?.first || 'The family'
  const add = (key, title, note, cols, rows, more = {}) => { if (rows.length) out.push(lean({ key: `sp-${key}`, title, note, cols, rows, ...more })) }, share = (x) => (v.spent > 0 ? (x / v.spent) * 100 : null)
  // one month has the months before it beside it; any other range, its own months, with only its days
  const span = spanOf(list), a = f.from || span.first, z = f.to || span.last, months = one ? lastMonths(ms[0], 6) : monthsOf(a, z), dates = (m) => ({ from: one || monthStart(m) > a ? monthStart(m) : a, to: one || monthEnd(m) < z ? monthEnd(m) : z })
  for (const k of want) {
    if (k === 'cats') {
      const back = sum(v.rows.filter((e) => e.cat === 'refund'), spentOf), was = v.last != null, old = was ? rangeName(v.old, true) : '', ring = v.cats.filter((c) => c.total > 0), big = ring.slice(0, ring.length > 6 ? 5 : 6), rest = sum(ring.slice(big.length), (c) => c.total), all = sum(ring, (c) => c.total) || 1
      if (v.cats.length > 1 || !part) add(k, 'Where it went', name, [col('What it was for', 'text', 1.7), less(col('Times', 'num', 0.6)), col('Spent'), ...(was ? [less(col(old))] : []), col('Share', 'pct', 0.65)], [
        ...v.cats.map((c) => ({ kind: 'row', color: c.color, cells: [c.name, c.n, c.total, ...(was ? [c.last || null] : []), share(c.total)] })),
        ...(back ? [{ kind: 'row', color: '#93c5fd', cells: ['Refunds', v.rows.filter((e) => e.cat === 'refund').length, back, ...(was ? [null] : []), null] }] : []),
        { kind: 'net', cells: ['Total spent', null, v.spent, ...(was ? [v.last] : []), v.spent > 0 ? 100 : null] },
      ], { ring: [...big.map((c) => ({ name: c.name, color: c.color, value: c.total, pct: (c.total / all) * 100 })), ...(rest > 0 ? [{ name: 'Other', color: '#94a3b8', value: rest, pct: (rest / all) * 100 }] : [])], sum: all })
    }
    if (k === 'months') {
      const rows = months.map((m) => [m, periodView(list, { ...f, ...dates(m) }, now)]).filter(([, x]) => x.rows.length), cells = (x) => [...(part ? [] : [dash(x.moneyIn)]), x.spent, dash(x.oneOff), ...(part ? [] : [dash(x.invested), x.left])], t = { moneyIn: sum(rows, ([, x]) => x.moneyIn), spent: sum(rows, ([, x]) => x.spent), oneOff: sum(rows, ([, x]) => x.oneOff), invested: sum(rows, ([, x]) => x.invested), left: sum(rows, ([, x]) => x.left) }
      if (rows.length > 1) add(k, one ? 'The last months' : 'Month by month', '', [col('Month', 'text', 1.3), ...(part ? [] : [col('Money in')]), col('Spent'), less(col('One-off in it', 'rs', 0.9)), ...(part ? [] : [less(col('Invested')), col('Left')])], [...rows.map(([m, x]) => ({ kind: 'row', cells: [monthName(m), ...cells(x)] })), { kind: 'net', cells: ['Total', ...cells(t)] }], { sums: true })
    }
    if (k === 'in') {
      const rows = ['salary', 'interest', 'income'].map((c) => [catOf(c), v.rows.filter((e) => e.cat === c)]).filter(([, l]) => l.length).map(([c, l]) => ({ kind: 'row', color: c.color, cells: [c.name, l.length, sum(l, inOf)] })); if (rows.length) rows.push({ kind: 'net', cells: ['Total', null, v.moneyIn] })
      add(k, 'Money in', '', [col('From', 'text', 1.9), col('Times', 'num', 0.6), col('Amount')], rows, { narrow: true, sums: true })
    }
    if (k === 'plan' && !part && one) { const w = f.who?.length === 1 ? f.who[0] : 'all', rows = [...incomeVsReal(list, income, now, w).map((x) => ({ kind: 'row', color: '#34d399', cells: [people.length > 1 && x.who ? `${x.name}, ${first(x.who)}` : x.name, x.plan || null, x.real] })), ...planVsReal(list, plan, now, w).slice(0, 8).map((x) => ({ kind: 'row', color: x.color, cells: [x.name, x.plan || null, x.real] }))]; add(k, 'Your monthly plan and real life', 'The average of the last full months', [col('A month', 'text', 1.9), col('Plan'), col('Really')], rows, { narrow: true }) }
    if (k === 'names') { const l = v.names.slice(0, 20); add(k, 'Shops and people', v.names.length > 20 ? `The 20 biggest of ${v.names.length}` : '', [col('Name', 'text', 2.2), less(col('What for', 'text', 1.2)), less(col('Times', 'num', 0.6)), col('Spent'), col('Share', 'pct', 0.65)], l.map((x) => ({ kind: 'row', color: catOf(x.cat).color, cells: [x.name, catOf(x.cat).name, x.n || null, x.total, share(x.total)] }))) }
    if (k === 'who' || k === 'accs') {
      const of = k === 'who' ? (e) => e.who : (e) => e.acc, keys = [...new Set(v.rows.map(of))]; if (keys.length < 2) continue
      const rows = keys.map((id) => { const x = periodView(list, { ...f, [k]: [id] }, now); return { kind: 'row', x, cells: [k === 'who' ? first(id) : id, x.rows.length, ...(part ? [] : [dash(x.moneyIn)]), x.spent, ...(part ? [] : [dash(x.invested)])] } }).sort((a, b) => b.x.spent - a.x.spent)
      add(k, k === 'who' ? 'Each person' : 'Each account and card', '', [col(k === 'who' ? 'Person' : 'Account or card', 'text', 1.6), less(col('Entries', 'num', 0.6)), ...(part ? [] : [col('Money in')]), col('Spent'), ...(part ? [] : [less(col('Invested'))])], rows.map((r) => ({ kind: r.kind, cells: r.cells })))
    }
    if (k === 'all') {
      const many = new Set(v.rows.map((e) => e.who)).size > 1
      add(k, 'Every entry', `${v.rows.length} ${v.rows.length === 1 ? 'entry' : 'entries'}`, [col('Date', 'date', 1.05), col('Name', 'text', 2.6), less(col('What for', 'text', 1.4)), less(col('Account', 'text', 1.35)), ...(many ? [less(col('Person', 'text', 0.85))] : []), col('Out', 'rs', 0.95), col('In', 'rs', 0.95)],
        v.rows.map((e) => { const c = catOf(e.cat); return { kind: 'row', out: e.amount < 0, sub: '', cells: [day(e.date), [e.name, c.is === 'skip' && 'not counted', e.one && 'one-off', e.note].filter(Boolean).join(' · '), c.name, e.acc, ...(many ? [e.who ? first(e.who) : ''] : []), e.amount < 0 ? -e.amount : null, e.amount > 0 ? e.amount : null] } }), { long: true, plainFirst: true })
    }
  }
  return { v, tables: out }
}

/** the heading and the first figures of the file. mv: names as they are (a file never hides them) */
export function spendHead({ v, f = {}, people = [], list = [] }) {
  const say = (key, of, name) => (list.length ? (tagsFor(f[key], [...new Set(list.map(of))]) || []).map((t) => `${t.out ? 'without ' : ''}${name(t.id)}`) : (f[key] || []).map(name))   // in the fewest words: what is in, or what is left out
  const who = people.filter((p) => f.who?.includes(p.id)), picks = [...say('cats', (e) => e.cat, (c) => catOf(c).name), ...say('accs', (e) => e.acc, (a) => a), ...(f.min ? [`₹${f.min.toLocaleString('en-IN')} and more`] : [])], some = f.cats?.length || f.accs?.length || f.min, n = Math.max(1, new Set(v.rows.map((e) => monthOf(e.date))).size), name = rangeName(f)
  return {
    head: { title: `Spending, ${name}`, who: who.length === 1 ? who[0].name || who[0].first : who.length ? who.map((p) => p.first).join(', ') : 'The whole family', what: picks.join(', ') },
    top: some ? [['Spent', v.spent], ...(n > 1 ? [['A month', v.spent / n]] : []), ...(v.oneOff > 0 ? [['One-off in it', v.oneOff]] : [])] : [['Money in', v.moneyIn], ['Spent', v.spent], ['Invested', v.invested], ['Left', v.left]],
    file: `Capital Friends spending ${name}${who.length ? ` ${who.map((p) => p.first).join(' ')}` : ''}`,
  }
}
