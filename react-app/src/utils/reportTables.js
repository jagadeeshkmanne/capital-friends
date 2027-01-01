// A report (utils/report.js) as plain tables, one for each part: the PDF draws them and the Excel file writes them, so the
// two always have the same rows. A cell is a raw value; its column says how to show it:
//   text · rs (rupees) · pct (54.6 = 54.6%) · rate (0.126 = 12.6% a year) · num · date
// A row's kind: group (a type or a person, with its own sums), item (inside a group), row, total, net.
import { bestWorst, cardsOf, investGroups, yearsOf } from './report'
import { CLASS_COLOR } from './assetClasses'
import { loanMonthsLeft } from '../pages/accounts/accountKit'
import { nameParts } from '../pages/investments/mf/model'

const PEOPLE = ['#3b82f6', '#db2777', '#d97706', '#7c3aed', '#ea580c', '#0891b2']
const CAP = { Large: ['Large cap', '#3b82f6'], Mid: ['Mid cap', '#8b5cf6'], Small: ['Small cap', '#f59e0b'], Others: ['Not classified', '#94a3b8'] }
const EVERY = { Yearly: 'yearly', Annual: 'yearly', Monthly: 'monthly', Quarterly: 'quarterly', 'Half-Yearly': 'half-yearly', 'One time': 'once' }
const col = (t, k = 'rs', w = 1) => ({ t, k, w })
const join = (...x) => x.filter(Boolean).join(' · ')
/** columns with nothing in them take no room */
function tidy(t) {
  const keep = t.cols.map((c, i) => i === 0 || c.k === 'text' || t.rows.some((r) => r.cells[i] != null && r.cells[i] !== ''))
  return keep.every(Boolean) ? t : { ...t, cols: t.cols.filter((_, i) => keep[i]), rows: t.rows.map((r) => ({ ...r, cells: r.cells.length > 1 ? r.cells.filter((_, i) => keep[i]) : r.cells })) }
}

/** parts: the keys ticked, in order. f: { group, fy, sub (what more a part shows: topEach, netEach, invEach; and only which: cls, size) }. mf: the Mutual Funds
 *  figures (its benchmark). txns: buildTxns(). 'details' is the cards of the page (want: what is in them): a band for each person or type ({ band, figures }), and its
 *  tables. flat: a fund has its portfolio in a column of its own, to sort by: 'inv', for the Excel file. */
export function reportTables({ r, parts, f = {}, mf = null, stocks = null, txns = [], flat = false, want = {} }) {
  const X = f.sub || {}, P = r.people, many = P.length > 1, who = (id) => P.find((p) => p.id === id)?.first || '', T = r.statement.totals, t = r.total, out = []
  const plain = (x) => { const c = colour[x.cat]?.name.toLowerCase() || '', g = String(x.tag || '').toLowerCase(); return g && g !== c && `${g}s` !== c && !String(x.name).toLowerCase().includes(g) ? x.tag : '' }   // a type is said only where it adds something
  const colour = Object.fromEntries(r.cats.map((c) => [c.key, c])), add = (key, title, note, cols, rows, more = {}) => { if (rows.length) out.push(tidy({ key, title, note, cols, rows, ...more })) }
  const share = (v) => (t.assets > 0 ? (v / t.assets) * 100 : 0), pctOf = (x) => (x.noCost || !(x.invested > 0) || !(x.value > 0) ? null : (x.profit / x.invested) * 100)

  for (const part of parts) {
    if (part === 'net') {
      const line = (l, kind = 'row') => ({ kind, color: l.color, cells: [l.name, ...(many ? P.map((p) => l.by[p.id] || null) : []), l.total, ...(many ? [] : [kind === 'row' && !String(l.key).startsWith('loan') ? share(l.total) : null])] })
      const inside = (l) => (X.netEach ? l.items.map((i) => ({ kind: 'item', color: l.color, sub: i.sub || '', cells: [i.name, ...(many ? P.map((p) => (i.who === p.id ? i.value : null)) : []), i.value, ...(many ? [] : [null])] })) : [])
      add(part, r.some ? 'What you picked' : 'Net worth statement', r.some ? 'Loans are left out: only some investments are picked' : '', [col(r.some ? 'Investments' : 'Assets', 'text', 1.7), ...(many ? P.map((p) => col(p.first)) : []), col(many ? (r.everyone ? 'Family' : 'Together') : 'Value'), ...(many ? [] : [col('Share', 'pct', 0.55)])], [
        ...r.statement.assets.flatMap((l) => [line(l), ...inside(l)]),
        ...(r.some ? [] : [line({ name: 'Total assets', ...T.assets }, 'total')]),
        ...(r.statement.loans.length ? [{ kind: 'head', cells: ['Loans'] }, ...r.statement.loans.flatMap((l) => [line(l), ...inside(l)]), line({ name: 'Total loans', ...T.loans }, 'total')] : []),
        line({ name: r.some ? 'Total' : 'Net worth', ...T.net }, 'net'),
      ], { last: many ? P.length + 1 : 1, narrow: !many })
    }
    if (part === 'types') {
      const vs = { mf: mf?.group?.index != null && mf.tot?.xirr != null && Math.abs((mf.group.xirr ?? 0) - mf.tot.xirr) < 0.003 ? mf.group.index : null, stocks: stocks?.tot?.vs?.xirr ?? null }, bw = X.typesEach ? bestWorst(r.holdings) : null
      add(part, 'Returns by type', 'What each has made so far', [col('Type', 'text', 1.9), col('Invested'), col('Profit'), col('%', 'pct', 0.66), col('XIRR', 'rate', 0.62), col('Benchmark', 'rate', 0.84), col('Value'), col('Share', 'pct0', 0.5)],
        [...r.cats.filter((c) => c.value > 0).map((c) => ({ kind: 'row', color: c.color, cells: [c.name, c.noCost ? null : c.invested || null, c.noCost ? null : c.profit || null, c.profit ? pctOf(c) : null, c.xirr ?? null, vs[c.key] ?? null, c.value, share(c.value)] })), { kind: 'net', cells: ['Total', t.invested, t.profit, t.pct, null, null, t.value, 100] }],
        { sums: true, ...(bw ? { pair: [['Best so far', bw.best], ['Weakest so far', bw.worst]].filter(([, l]) => l.length).map(([title, l]) => ({ title, cols: [col(title, 'text', 3), col('Profit', 'rs', 1), col('%', 'pct', 0.7)], rows: l.map((x) => ({ kind: 'row', color: colour[x.cat]?.color, sub: many ? who(x.who) : '', cells: [x.name, x.unr, x.gain] })) })) } : {}) })
    }
    if (part === 'details') {
      const type = f.group === 'type' && many, ends = (d) => { const n = loanMonthsLeft(d.value, d.emi, d.rate); return n > 0 && Number.isFinite(n) ? new Date(r.now.getFullYear(), r.now.getMonth() + Math.round(n), 1) : null }
      const first = new Map(r.members.map((m) => [m.id, m.first])), W = [1, 1, 0.66, 0.92, 1.02], covers = (x) => (!x.covers?.length || (x.covers.length === 1 && x.covers[0] === x.who) ? '' : `for ${x.covers.length >= 4 && x.covers.length >= r.members.length ? 'the whole family' : x.covers.map((id) => first.get(id)).filter(Boolean).join(', ')}`)
      for (const c of cardsOf(r, type ? 'type' : 'who', { ...want, ends })) {
        out.push({ key: c.key, band: true, title: c.name, color: c.color || PEOPLE[Math.max(0, r.members.findIndex((m) => m.id === c.person)) % PEOPLE.length], cols: [], rows: [], figures: [...(type || !c.owed ? [] : [['Assets', c.assets], ['Loans', c.owed, 'red']]), ['Profit', c.profit, 'sign'], [type ? (c.key === 'loans' ? 'Left to pay' : 'Value') : r.some ? 'Value' : 'Net worth', c.value, 'big']].filter(([, v]) => v) })
        for (const t of c.tables) {
          // the profit takes two columns: the rupees and the %. The name has the rest of the width, so the columns of one card are under each other
          const cols = t.cols.flatMap((x, i) => (!x ? [] : x.k === 'gain' ? [[col(x.t, 'rs', W[i]), (y) => y.cells[i]], [col('%', 'pct', 0.64), (y) => y.gain]] : [[col(x.t, x.k, W[i]), (y) => y.cells[i]]])), used = cols.reduce((s, [x]) => s + x.w, 0)
          const line = (y, kind) => ({ kind, color: kind === 'group' ? t.color : undefined, sub: join(type && y.who ? first.get(y.who) : '', y.sub, covers(y), y.till ? `till ${y.till.toLocaleString('en', { month: 'short' })} ${y.till.getFullYear()}` : ''), cells: [y.name, ...cols.map(([, get]) => get(y))] })
          out.push({ key: `${c.key}:${t.key}`, title: t.title, color: t.color, sum: t.total, bare: type, inBand: true, plainFirst: true, dashless: true, cols: [col(t.what, 'text', 9.1 - used), ...cols.map(([x]) => x)], last: cols.length, rows: t.groups.flatMap((g) => [...(g.name ? [line(g, 'group')] : []), ...g.rows.map((y) => line(y, 'row'))]) })
        }
      }
    }
    if (part === 'inv') {
      const byType = f.group !== 'who' || r.persons.length < 2, vs = mf?.group?.index != null && mf.tot?.xirr != null && Math.abs((mf.group.xirr ?? 0) - mf.tot.xirr) < 0.003 ? mf.group.index : null, groups = investGroups(r, byType ? 'type' : 'who', { mf: vs, stocks: stocks?.tot?.vs?.xirr })
      const nums = (x) => [x.noCost || x.sold ? null : x.invested || null, x.sold ? null : x.value, x.noCost || !x.profit ? null : x.profit, x.profit ? pctOf(x) : null, x.xirr ?? null, x.vs?.xirr ?? (typeof x.vs === 'number' ? x.vs : null), x.sold ? null : share(x.value)], person = many && byType
      const cols = [col('Investment', 'text', 2.9), ...(person ? [col('Person', 'text', 0.85)] : []), col('Invested', 'rs', 1.05), col('Value', 'rs', 1.05), col('Profit', 'rs', 1), col('%', 'pct', 0.66), col('XIRR', 'rate', 0.62), col('Benchmark', 'rate', 0.84), col('Share', 'pct0', 0.55)], gap = person ? [''] : []
      const fund = (x, sub) => ({ kind: 'item', color: colour[x.cat]?.color, sub, cells: [x.name, ...(person ? [who(x.who)] : []), ...nums(x)] })
      add(part, 'Investments', byType ? 'By type' : 'By person', cols, [
        ...groups.flatMap((g) => [{ kind: 'group', color: byType ? g.color : null, count: g.rows.length, cells: [g.name, ...gap, ...nums(g)] }, ...g.rows.flatMap((x) => {
          const kind = !byType && colour[x.cat]?.name
          if (flat) return (x.items || [x]).map((y) => fund(y, join(x.items ? x.name : '', plain(y), kind)))
          if (!x.items) return [fund(x, join(plain(x), kind && kind.toLowerCase() !== String(x.tag).toLowerCase() && !plain(x) ? kind : ''))]
          return [{ kind: 'row', color: colour[x.cat]?.color, sub: join(kind, x.count), cells: [x.name, ...(person ? [who(x.who)] : []), ...nums(x)] }, ...(x.items.length > 1 ? x.items.map((y) => ({ ...fund(y, plain(y)), deep: true })) : [])]
        })]),
        { kind: 'net', cells: ['Total', ...gap, t.invested, t.value, t.profit, t.pct, null, null, 100] },
      ], { pair: !X.invEach ? undefined : [['Best so far', bestWorst(r.holdings).best], ['Weakest so far', bestWorst(r.holdings).worst]].filter(([, l]) => l.length).map(([title, l]) => ({ title, cols: [col(title, 'text', 3), col('Profit', 'rs', 1), col('%', 'pct', 0.7)], rows: l.map((x) => ({ kind: 'row', color: colour[x.cat]?.color, sub: many ? who(x.who) : '', cells: [x.name, x.unr, x.gain] })) })) })
    }
    if (part === 'top') for (const cap of [false, true]) {
      const key = cap ? 'caps' : 'alloc', rows = cap ? r.caps.map((c) => ({ ...c, label: CAP[c.name][0], color: CAP[c.name][1] })) : r.classes.map((c) => ({ ...c, label: c.name === 'Real Estate' ? 'Real estate' : c.name, color: CLASS_COLOR[c.name] })), sum = rows.reduce((s, c) => s + c.value, 0), only = X[cap ? 'size' : 'cls']
      const each = flat && many ? P.filter((p) => rows.some((c) => c.by[p.id] > 0)).map((p) => [p.id, p.first]) : []   // a column for each person, where there is room for it: the Excel file
      add(key, cap ? 'Market cap' : 'Asset allocation', cap ? 'Stocks held directly and inside your funds' : 'Each fund is split by what it holds', [col(cap ? 'Company size' : 'Asset', 'text', 1.3), ...each.map(([, n]) => col(n)), col(each.length ? 'Total' : 'Value'), col('Share', 'pct', 0.6)],
        [...rows.map((c) => ({ kind: 'row', color: c.color, cells: [c.label, ...each.map(([k]) => c.by[k] || null), c.value, c.pct] })), { kind: 'net', cells: ['Total', ...each.map(([k]) => rows.reduce((s, c) => s + (c.by[k] || 0), 0)), sum, 100] }], { ring: rows.map((c) => ({ name: c.label, color: c.color, value: c.value, pct: c.pct })), sum, narrow: !each.length })
      if (X.topEach?.includes(cap ? 'cap' : 'cls')) {
        const pick = only?.length ? rows.filter((c) => only.includes(c.name)) : rows, list = (cap ? r.capEach : r.classEach).map((x) => ({ ...x, sum: pick.reduce((s, c) => s + (x.by[c.name] || 0), 0) })).filter((x) => x.sum > 0.5).sort((a, b) => b.sum - a.sum), all = list.reduce((s, x) => s + x.sum, 0)
        const what = cap ? (X.capIn?.length === 1 ? (X.capIn[0] === 'mf' ? 'Fund' : 'Stock') : 'Fund or stock') : 'Fund or type', names = pick.map((c) => c.label)
        add(`${key}Each`, only?.length && pick.length < rows.length ? `${names.join(', ')}: where it is` : cap ? `Market cap of each ${what.toLowerCase()}` : 'Assets in each fund and type', '', [col(what, 'text', 2.4), ...pick.map((c) => col(c.label)), ...(pick.length > 1 ? [col('Total')] : []), col(cap ? 'Share' : 'Share', 'pct', 0.6)],
          [...list.map((x) => ({ kind: 'row', color: colour[x.cat]?.color, cells: [x.name, ...pick.map((c) => x.by[c.name] || null), ...(pick.length > 1 ? [x.sum] : []), (x.sum / all) * 100] })), { kind: 'net', cells: ['Total', ...pick.map((c) => list.reduce((s, x) => s + (x.by[c.name] || 0), 0)), ...(pick.length > 1 ? [all] : []), 100] }])
      }
    }
    if (part === 'loans') {
      const end = (d) => { const n = loanMonthsLeft(d.value, d.emi, d.rate); return n > 0 && Number.isFinite(n) ? new Date(r.now.getFullYear(), r.now.getMonth() + Math.round(n), 1) : null }
      add(part, 'Loans', '', [col('Loan', 'text', 2.4), ...(many ? [col('Person', 'text', 0.9)] : []), col('Left to pay'), col('EMI', 'rs', 0.8), col('Rate', 'pct2', 0.7), col('Ends', 'month', 0.8)], r.loans.length ? [...r.loans.map((d) => ({ kind: 'row', color: '#fb7185', sub: d.sub, cells: [d.name, ...(many ? [who(d.who)] : []), d.value, d.emi || null, d.rate || null, end(d)] })), { kind: 'net', cells: ['Total', ...(many ? [''] : []), t.owed || r.loans.reduce((s, d) => s + d.value, 0), t.emi || null, null, null] }] : [])
    }
    if (part === 'cover') {
      add(part, 'Insurance', '', [col('Policy', 'text', 2.5), col('For', 'text', 1.25), col('Cover', 'rs', 1), col('Premium', 'rs', 0.75), col('Paid', 'text', 0.65), col('Next date', 'date', 0.85), col('Cover ends', 'date', 0.85)], r.policies.map((p) => ({ kind: 'row', color: '#22d3ee', sub: join(p.company, p.name), cells: [p.type, p.covers.length >= 4 && p.covers.length >= P.length && many ? 'Whole family' : p.covers.map(who).filter(Boolean).join(', '), p.cover, p.paidUp ? null : p.premium || null, p.paidUp ? 'all paid' : p.premium ? EVERY[p.every] || '' : '', p.due, p.end] })))
    }
    if (part === 'txns' && txns.length) {
      const { rows, label } = yearsOf(txns, f.fy), s = (g) => rows.filter(g).reduce((a, x) => a + x.amount, 0), gain = rows.reduce((a, x) => a + (x.gain || 0), 0)
      add(part, 'Transactions', label, [col('Date', 'date', 1.02), col('Type', 'text', 0.95), col('Fund or stock', 'text', 3), ...(many ? [col('Person', 'text', 0.75)] : []), col('Units', 'num', 0.8), col('Price', 'num2', 0.8), col('Amount', 'rs', 0.9), col('Profit booked', 'rs', 0.95)],
        [...rows.map((x) => ({ kind: 'row', cells: [x.d, x.what, nameParts(x.name).base, ...(many ? [who(x.who)] : []), x.units, x.price || null, x.amount, x.gain || null], out: !x.buy })), ...[['Bought', (x) => x.buy], ['Sold', (x) => !x.buy]].map(([w, g]) => [w, rows.filter(g).length, s(g)]).filter(([, n]) => n).map(([w, n, v]) => ({ kind: 'net', cells: ['', '', `${w}: ${n} ${n === 1 ? 'time' : 'times'}`, ...(many ? [''] : []), null, null, v, w === 'Sold' ? gain || null : null] }))], { plainFirst: true })
    }
  }
  return out
}
