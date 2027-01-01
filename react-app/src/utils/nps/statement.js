// The NPS site's own Transaction Statement (CRA), saved as Excel or CSV: one tier and one financial year a file. It has what the
// NSDL / CDSL statement does not: every contribution with its date. Its parts, each under a heading of its own:
//   Investment Summary                 the value, all contributions and withdrawals so far, charges
//   Investment Details                 each scheme's units, NAV and value
//   Contribution/Redemption Details    what was put in this year: date, yours, the employer's, total
//   Transaction Details                each scheme, line by line, from its opening to its closing units
// Statements of 2020-21 and before have the schemes side by side, as columns: read too.
// The files are put together here: the newest gives the units, all the years together the contributions.
import { matchScheme } from '../nps.js'
import { readPaid, packPaid, paidSum } from '../payments.js'

const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }
const two = (n) => String(n).padStart(2, '0'), r2 = (n) => Math.round(n * 100) / 100
const txt = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const cellsOf = (row) => (row || []).map(txt), filled = (row) => row.filter(Boolean).length
/** "Rs 1,23,456.78", "(12.50)", "-3.2" -> a number; null when it is not one */
export function num(s) {
  const t = txt(s).replace(/^(rs\.?|inr|₹)\s*/i, '').replace(/,/g, ''), m = /^(\()?\s*(-?\d+(?:\.\d+)?)\s*\)?$/.exec(t)
  return m ? (m[1] ? -Math.abs(Number(m[2])) : Number(m[2])) : null
}
/** the first date in a text: 05-Apr-2025, April 5, 2025, 05/04/2025, 2025-04-05, or Excel's day number; '' when there is none */
export function dayIn(s) {
  const t = txt(s), ok = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${two(m)}-${two(d)}` : '')
  let m = /(\d{1,2})[-\s/]([A-Za-z]{3,9})[-\s/,]+(\d{4})/.exec(t); if (m && MON[m[2].slice(0, 3).toLowerCase()]) return ok(m[3], MON[m[2].slice(0, 3).toLowerCase()], Number(m[1]))
  m = /([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})/.exec(t); if (m && MON[m[1].slice(0, 3).toLowerCase()]) return ok(m[3], MON[m[1].slice(0, 3).toLowerCase()], Number(m[2]))
  m = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(t); if (m) return ok(m[1], Number(m[2]), Number(m[3]))
  m = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/.exec(t); if (m) return ok(m[3], Number(m[2]), Number(m[1]))
  return /^\d{5}(\.\d+)?$/.test(t) && Number(t) > 36000 && Number(t) < 73000 ? new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(t)) * 864e5).toISOString().slice(0, 10) : ''
}
/** the financial year of a day, by its first year: 2026-03-31 -> 2025 */
export const fyOf = (d) => Number(d.slice(0, 4)) - (Number(d.slice(5, 7)) < 4 ? 1 : 0)

const PARTS = [['sum', /^investment summary/i], ['schemes', /^investment details/i], ['money', /^contribution ?\/ ?redemption/i], ['moves', /^transaction details/i]]
const tierOf = (s) => (/\btier\s*-?\s*(ii|2)\b/i.test(s) ? 2 : /\btier\s*-?\s*(i|1)\b/i.test(s) ? 1 : 0)
/** what a line of a scheme is: open, close, charge, switch (between schemes: no money in or out), out, in or other */
export function lineOf(what, amount) {
  const t = txt(what)
  if (/opening balance/i.test(t)) return 'open'
  if (/closing balance/i.test(t)) return 'close'
  if (/preference change|subscriber shifting|inter.?scheme|switch|rebalanc|change of (pfm|scheme|pension fund)/i.test(t)) return 'switch'
  if (/billing|intermediary|cra charge|service charge|towards charge/i.test(t)) return 'charge'
  if (/withdrawal|redemption|\bexit\b|annuity/i.test(t)) return 'out'
  if (/contribution|arrear|\bby\b/i.test(t) && !(amount < 0)) return 'in'
  return 'other'
}

/** One file's rows -> the statement, or null when it is not one. { tier, name, pran (its last 4), on, fy, schemes: [{ name, units, nav,
 *  value }], paid: [{ d, a, t, boss }], total: { value, put, out }, adds (every scheme's lines end at its closing units) } */
export function parseNpsStatement(raw) {
  const rows = (raw || []).map(cellsOf), at = {}
  rows.forEach((r, i) => { const head = r.find(Boolean) || ''; PARTS.forEach(([k, re]) => { if (at[k] == null && re.test(head)) at[k] = i }) })
  const starts = Object.values(at).sort((a, b) => a - b)
  if (at.schemes == null && at.moves == null) return null
  const top = rows.slice(0, starts[0]), part = (k) => (at[k] == null ? [] : rows.slice(at[k] + 1, starts.find((s) => s > at[k]) ?? rows.length))
  const label = (re) => { const r = top.find((x) => re.test(x.find(Boolean) || '')); return r ? txt(r.slice(r.findIndex(Boolean) + 1).find(Boolean) || (r.find(Boolean).split(/:\s*/)[1] || '')).replace(/^'+/, '') : '' }
  const pran = label(/^pran\b/i).replace(/\D/g, ''), tier = tierOf(top.map((r) => r.join(' ')).join(' ')) || tierOf(part('schemes').map((r) => r[0]).join(' ')) || tierOf(part('moves').map((r) => r.join(' ')).join(' '))
  if (!tier || (!pran && !top.some((r) => /\bnps\b|national pension/i.test(r.join(' '))))) return null

  // the summary: a row of headings, then a row of amounts
  const S = part('sum'), h = S.findIndex((r) => r.some((c) => /value of your holdings/i.test(c))), head = S[h] || [], vals = S.slice(h + 1).find((r) => r.filter((c) => num(c) != null).length >= 3) || []
  const of = (re) => { const i = head.findIndex((c) => re.test(c)); return i < 0 ? null : num(vals[i]) }
  const total = { value: of(/value of your holdings/i), put: of(/total contribution/i), out: Math.abs(of(/total withdrawal/i) || 0) }

  // the schemes: a row each, or (before 2021-22) a column each
  const D = part('schemes'), dh = D.findIndex((r) => /^particulars$/i.test(r[0] || '')), dHead = D[dh] || []
  let schemes, navOn = ''
  if (/^references?$/i.test(dHead[1] || '') && dHead.length > 2) {
    const row = (re) => D.find((r) => re.test(r[0] || '')) || [], nav = row(/^nav as on/i), units = row(/^total units/i), value = row(/^scheme wise value/i)
    navOn = dayIn(nav[0]); schemes = dHead.map((name, i) => ({ name, units: num(units[i]), nav: num(nav[i]), value: num(value[i]) })).slice(2)
  } else {
    const col = (re) => dHead.findIndex((c) => re.test(c)), cv = col(/scheme wise value|^value/i), cu = col(/units/i), cn = col(/nav/i)
    navOn = dayIn(dHead[cn]); schemes = D.slice(dh + 1).filter((r) => r[0] && !/^total\b/i.test(r[0])).map((r) => ({ name: r[0], units: num(r[cu]), nav: num(r[cn]), value: num(r[cv]) }))
  }
  schemes = schemes.filter((s) => s.name && s.units != null && (s.units > 0 || s.nav != null)).map((s) => ({ name: s.name, units: s.units, nav: s.nav || 0, value: s.value ?? r2(s.units * (s.nav || 0)) }))

  // each scheme's own lines
  const T = part('moves'), moves = [], ends = {}
  const add = (scheme, d, what, amount, units) => { const k = lineOf(what, amount), e = (ends[scheme] ||= { open: 0, sum: 0, close: null }); if (k === 'open') e.open = units || 0; else if (k === 'close') e.close = units; else { e.sum += units || 0; if (d) moves.push({ d, k, a: amount || 0, scheme, what: txt(what) }) } }
  const wide = T.findIndex((r) => /^date$/i.test(r[0] || '') && r.some((c) => /\b(amount|units)\b/i.test(c) && tierOf(c)))
  if (wide >= 0) {
    const cols = {}
    T[wide].forEach((c, i) => { const m = /^(.+?)\s+(amount|nav|units)\b/i.exec(c); if (m && tierOf(m[1])) (cols[m[1]] ||= {})[m[2].toLowerCase()] = i })
    T.slice(wide + 1).forEach((r) => { const d = dayIn(r[0]); if (d) Object.entries(cols).forEach(([name, c]) => { const a = num(r[c.amount]), u = num(r[c.units]); if (a != null || u != null) add(name, d, r[1], a, u) }) })
  } else {
    let scheme = '', c = null
    T.forEach((r, i) => {
      if (/^date$/i.test(r[0] || '')) { const f = (re) => r.findIndex((x) => re.test(x)); c = { what: f(/description|particulars/i), a: f(/amount/i), u: f(/units/i) }; return }
      const next = T.slice(i + 1).find((x) => filled(x)) || []
      if (filled(r) === 1 && !dayIn(r[0]) && /^date$/i.test(next[0] || '')) { scheme = r.find(Boolean); c = null; return }
      if (scheme && c && dayIn(r[0])) add(scheme, dayIn(r[0]), r[c.what], num(r[c.a]), num(r[c.u]))
    })
  }

  // what went in: the contributions part; without one, what the schemes got
  const M = part('money'), mh = M.findIndex((r) => r.some((c) => /^(transaction |contribution )?date$/i.test(c)) && filled(r) > 2), mHead = M[mh] || [], m = (re) => mHead.findIndex((c) => re.test(c))
  const mc = { d: m(/date/i), boss: m(/employer/i), own: m(/employee|subscriber|voluntary/i), all: m(/^total/i) }
  const day = {}, put = (d, a, boss = 0) => { const k = `${d}|${a < 0}`; (day[k] ||= { d, a: 0, t: tier, boss: 0 }); day[k].a = r2(day[k].a + a); day[k].boss = r2(day[k].boss + boss) }
  let listed = 0
  if (mh >= 0) M.slice(mh + 1).forEach((r) => { const d = dayIn(r[mc.d]), boss = num(r[mc.boss]) || 0, a = num(r[mc.all]) ?? (num(r[mc.own]) || 0) + boss; if (d && a > 0) { put(d, a, boss); listed++ } })
  if (!listed) moves.filter((x) => x.k === 'in' && x.a > 0).forEach((x) => put(x.d, x.a))
  moves.filter((x) => x.k === 'out' && x.a).forEach((x) => put(x.d, -Math.abs(x.a)))
  const paid = Object.values(day).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : b.a - a.a))

  const days = [...moves.map((x) => x.d), ...paid.map((x) => x.d)].sort(), on = dayIn(head.find((c) => /value of your holdings/i.test(c)) || '') || navOn || days[days.length - 1] || ''
  if (!on || (!schemes.length && !paid.length)) return null
  const shut = Object.values(ends).filter((e) => e.close != null)
  return { tier, pran: pran.slice(-4), key: pran, name: label(/^subscriber.?s? name/i) || label(/^name\b/i), on, fy: fyOf(on), schemes: schemes.filter((s) => s.units > 0), paid, total: { value: total.value ?? r2(schemes.reduce((s, x) => s + x.value, 0)), put: total.put, out: total.out }, adds: shut.length > 0 && shut.every((e) => Math.abs(e.open + e.sum - e.close) < 0.02) }
}

/** All the files of one person -> { files, name, tiers: [{ tier, on, schemes, paid, put, out, value, years, gaps: [[2023, 2024]], adds }] }.
 *  The same year twice: the later one counts, so nothing is counted twice. */
export function joinNps(list) {
  const tiers = [1, 2].map((tier) => {
    const by = {}
    list.filter((s) => s.tier === tier).forEach((s) => { if (!by[s.fy] || s.on >= by[s.fy].on) by[s.fy] = s })
    const years = Object.keys(by).map(Number).sort((a, b) => a - b)
    if (!years.length) return null
    const last = by[years[years.length - 1]], gaps = []
    years.slice(1).forEach((y, i) => { if (y > years[i] + 1) gaps.push([years[i] + 1, y - 1]) })
    return { tier, on: last.on, schemes: last.schemes, value: last.total.value, put: last.total.put, out: last.total.out, years, gaps, paid: years.flatMap((y) => by[y].paid), adds: years.every((y) => by[y].adds) }
  }).filter(Boolean)
  return { files: list.length, name: list[0]?.name || '', tiers }
}

/** Contributions the statement counts up to its date that are not in the list: the years not added yet. Rupees, 0 when all are there.
 *  sums: dynamicFields.npsSums = { 1: [on, put in, taken out], 2: … }, the last statement's own totals */
export function npsShort(sums, paid) {
  return [1, 2].reduce((s, t) => { const x = sums?.[t]; if (!Array.isArray(x) || !(x[1] > 0)) return s; const have = paid.filter((p) => (p.t || 1) === t && p.a > 0 && p.d <= x[0]).reduce((n, p) => n + p.a, 0), less = x[1] - have; return s + (less > Math.max(10, x[1] * 0.005) ? r2(less) : 0) }, 0)
}

/** The entry to save: a new one, or the one they have (had) brought up to date. What was typed for the same tier and the same years
 *  gives way to the statement; the other years and the other tier stay. rows: the price list, to know each scheme (nps.js) */
export function npsEntry(joined, { had = null, dyn = {}, owner = '', ownerName = '', rows = [] }) {
  const by = new Map(rows.map((r) => [r.id, r])), was = (Array.isArray(dyn.schemes) ? dyn.schemes : []).map((s) => ({ ...s, tier: by.get(s.id)?.tier || 1 }))
  let schemes = was, paid = readPaid(dyn), unknown = 0, value = 0, on = ''
  const sums = { ...(dyn.npsSums || {}) }
  joined.tiers.forEach((t) => {
    const older = Array.isArray(sums[t.tier]) && sums[t.tier][0] > t.on, found = t.schemes.map((s) => ({ ...s, row: matchScheme(rows, s.name, '', s.nav) }))
    unknown += found.filter((s) => !s.row).length
    if (!older) { schemes = [...schemes.filter((s) => s.tier !== t.tier), ...found.filter((s) => s.row).map((s) => ({ id: s.row.id, units: s.units, tier: t.tier }))]; if (t.put != null) sums[t.tier] = [t.on, t.put, t.out]; if (t.on > on) on = t.on }
    paid = [...paid.filter((p) => (p.t || 1) !== t.tier || !t.years.includes(fyOf(p.d)) || p.d > t.on), ...t.paid]
    value += t.value || 0
  })
  const packed = packPaid(paid), list = readPaid({ paid: packed }), short = npsShort(sums, list), other = was.filter((s) => !joined.tiers.some((t) => t.tier === s.tier)).reduce((s, x) => s + x.units * (by.get(x.id)?.nav || 0), 0)
  const invested = short ? [1, 2].reduce((s, t) => s + (sums[t] ? sums[t][1] - sums[t][2] : list.filter((p) => (p.t || 1) === t).reduce((n, p) => n + p.a, 0)), 0) : paidSum(list)
  // units only when every scheme is known: half of them would show half the value
  const priced = schemes.map((s) => s.units * (by.get(s.id)?.nav || 0)), today = !unknown && priced.length && priced.every((v) => v > 0) ? priced.reduce((s, v) => s + v, 0) : value + other
  return {
    ...(had || {}), investmentType: 'NPS', investmentCategory: had?.investmentCategory || 'Debt', investmentName: had?.investmentName || `NPS${ownerName ? ` – ${ownerName.split(' ')[0]}` : ''}`, familyMember: owner, familyMemberId: owner,
    investedAmount: r2(Math.max(0, invested)), currentValue: r2(today), status: had?.status || 'Active', notes: had?.notes || 'From the NPS statement',
    dynamicFields: { ...dyn, ...(unknown ? {} : { schemes: schemes.map(({ id, units }) => ({ id, units })), unitsOn: on || dyn.unitsOn || '' }), paid: packed, npsSums: sums },
    short, unknown,
  }
}
