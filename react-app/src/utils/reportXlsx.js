// The report as an Excel file: a sheet for each part, with the same rows as the PDF (reportTables.js). Totals are
// formulas, rupees are grouped in lakhs and crores, headings stay in place, and the long lists have filters.
import { colName, xlsx } from './xlsx'

// 12,34,56,789 the Indian way. A negative number needs its own form: Excel allows only two conditions in one.
const POS = '[>=10000000]##\\,##\\,##\\,##0;[>=100000]##\\,##\\,##0;##,##0', NEG = (v) => (v <= -1e7 ? '##\\,##\\,##\\,##0' : v <= -1e5 ? '##\\,##\\,##0' : '##,##0')
const FMT = { pct: '0.0"%"', pct0: '0.0"%"', pct2: '0.0#"%"', rate: '0.0%', num: '#,##0.###', num2: '#,##0.00', date: 'dd mmm yyyy', month: 'mmm yyyy' }
const WIDTH = { text: 16, rs: 14, pct: 9, pct0: 8, pct2: 9, rate: 9, num: 12, num2: 12, date: 13, month: 11 }
const tint = (hex, k) => { const h = String(hex || '#6082c8').replace('#', ''); return [0, 2, 4].map((i) => Math.round(255 - (255 - parseInt(h.slice(i, i + 2), 16)) * k).toString(16).padStart(2, '0')).join('').toUpperCase() }
const NAMES = { net: 'Net worth', sum: 'Summary', list: 'Every investment', alloc: 'Asset allocation', caps: 'Market cap', perf: 'Performance', loans: 'Loans', cover: 'Insurance', txns: 'Transactions' }
const HEAD = { b: true, color: 'FFFFFF', fill: '0F5F4E', border: true }

function sheet(t, head) {
  const names = t.key === 'list', cols = [...t.cols]; if (names) cols.splice(1, 0, { t: 'Portfolio / plan', k: 'text' })
  if (['loans', 'cover'].includes(t.key)) cols.splice(1, 0, { t: 'With', k: 'text' })
  const extra = cols.length > t.cols.length, last = colName(cols.length - 1)
  const rows = [[{ v: t.title, s: { b: true, sz: 14, color: '007A5C' } }], [{ v: [head.who, head.what, `as on ${head.day}`, t.note].filter(Boolean).join(' · '), s: { color: '60708A' } }], [], cols.map((c, i) => ({ v: c.k === 'rs' ? `${c.t} (₹)` : c.t, s: { ...HEAD, align: c.k === 'text' || (c.k === 'date' && !i) ? 'left' : 'right' } }))]
  const first = rows.length; let group = null; const at = { rows: [], groups: [], assets: null, loans: null }
  t.rows.forEach((r) => {
    const n = rows.length, cells = extra ? [r.cells[0], r.sub || '', ...r.cells.slice(1)] : r.cells, strong = ['group', 'total', 'net'].includes(r.kind)
    const fill = r.kind === 'net' ? 'D9F2E8' : r.kind === 'total' ? 'EAEFF7' : r.kind === 'group' ? tint(r.color, 0.16) : r.kind === 'head' ? 'FBE6EA' : null
    if (r.kind === 'group') { group = { n, from: n + 1, to: n + (t.rows.slice(t.rows.indexOf(r) + 1).findIndex((x) => x.kind !== 'item') + 1 || 1) - 1, r }; at.groups.push(group) } else if (r.kind === 'row') at.rows.push(n)
    rows.push(cols.map((c, i) => {
      const v = cells[i] ?? null, neg = typeof v === 'number' && v < 0, s = { border: true, ...(strong || i === 0 && r.kind !== 'item' ? { b: true } : {}), ...(fill ? { fill } : {}), ...(neg ? { color: 'BE1E3C' } : {}), align: c.k === 'text' || (c.k === 'date' && !i) ? 'left' : 'right', ...(r.kind === 'item' && !i ? { indent: 1 } : {}), ...(c.k === 'text' ? {} : { fmt: c.k === 'rs' ? (neg ? NEG(v) : POS) : FMT[c.k] }) }
      return { v, s }
    }))
    // totals as sums, so a changed cell carries through
    if (t.key === 'net' && r.kind === 'total') { const from = at.assets == null ? first : at.loansAt, key = at.assets == null ? 'assets' : 'loans'; at[key] = n; for (let i = 1; i < cols.length; i++) if (cols[i].k === 'rs') { rows[n][i].v ??= 0; rows[n][i].f = `SUM(${colName(i)}${from + 1}:${colName(i)}${n})` } }
    if (t.key === 'net' && r.kind === 'head') at.loansAt = n + 1
    if (r.kind === 'net') cols.forEach((c, i) => {
      if (c.k !== 'rs' || cells[i] == null) return
      const C = colName(i)
      if (t.key === 'net') rows[n][i].f = at.assets == null ? `SUM(${C}${first + 1}:${C}${n})` : `${C}${at.assets + 1}${at.loans == null ? '' : `-${C}${at.loans + 1}`}`
      else if (t.sums || ['sum', 'alloc', 'caps', 'loans'].includes(t.key)) rows[n][i].f = `SUM(${C}${first + 1}:${C}${n})`
      else if (t.key === 'list' && at.groups.length < 60) rows[n][i].f = at.groups.map((g) => `${C}${g.n + 1}`).join('+')
    })
  })
  // the page rounds nothing: a sum is written only where its rows really add up to it
  const val = (r, i) => (typeof rows[r]?.[i]?.v === 'number' ? rows[r][i].v : 0), same = (a, b) => Math.abs(a - b) < 1
  for (const g of at.groups) cols.forEach((c, i) => { if (c.k !== 'rs' || typeof rows[g.n][i].v !== 'number') return; let s = 0; for (let k = g.from; k <= g.to; k++) s += val(k, i); if (same(s, rows[g.n][i].v) && g.to >= g.from) rows[g.n][i].f = `SUM(${colName(i)}${g.from + 1}:${colName(i)}${g.to + 1})` })
  if (t.sums || ['sum', 'loans', 'alloc', 'caps'].includes(t.key)) { const n = rows.length - 1; cols.forEach((c, i) => { const x = rows[n]?.[i]; if (x?.f && !same(at.rows.reduce((s, k) => s + val(k, i), 0), x.v)) delete x.f }) }
  if (t.key === 'list') { const n = rows.length - 1; cols.forEach((c, i) => { const x = rows[n]?.[i]; if (x?.f && !same(at.groups.reduce((s, g) => s + val(g.n, i), 0), x.v)) delete x.f }) }
  for (const p of t.pair || []) { rows.push([], p.cols.map((c, i) => ({ v: c.k === 'rs' ? `${c.t} (₹)` : c.t, s: { ...HEAD, align: i ? 'right' : 'left' } }))); p.rows.forEach((r) => rows.push(p.cols.map((c, i) => { const v = r.cells[i], neg = typeof v === 'number' && v < 0; return { v, s: { border: true, ...(neg ? { color: 'BE1E3C' } : {}), align: i ? 'right' : 'left', ...(c.k === 'text' ? {} : { fmt: c.k === 'rs' ? (neg ? NEG(v) : POS) : FMT[c.k] }) } } }))) }
  rows.push([], [{ v: 'Made with Capital Friends (capitalfriends.in), developed by Jagadeesh Manne. From the details this family added; not a statement from a bank or a fund house.', s: { color: '60708A', sz: 9 } }])
  const wide = cols.map((c, i) => Math.min(i === 0 || /fund or stock/i.test(c.t) ? 46 : 34, Math.max(WIDTH[c.k] || 12, ...rows.slice(3, -1).map((r) => (c.k === 'text' && r[i]?.v ? String(r[i].v).length + 3 : 0)))))
  return { name: NAMES[t.key] || t.title, cols: wide, rows, freeze: { r: first, c: t.key === 'txns' || t.long ? 0 : 1 }, heights: { 0: 22, [first - 1]: 19 }, land: cols.length > 7, ...((t.key === 'txns' || t.long) && t.rows.length > 3 ? { filter: `A${first}:${last}${first + t.rows.filter((r) => r.kind === 'row').length}` } : {}) }
}

/** head: { title, who, what, day } */
export async function reportXlsx({ tables, head, now = new Date() }) {
  return xlsx(tables.map((t) => sheet(t, head)), { title: `${head.title} · ${head.day}`, now })
}
