// A file with a PPF's deposits: our own Excel template (for a passbook written by hand), or the account's statement from the bank's or the post
// office's site, read like any other bank statement (utils/statement). Nothing leaves this device. What is already in the app is not added twice.
import { xlsx } from '../xlsx.js'
import { dateOf, iso } from '../statement/parts.js'
import { gridsOf } from '../statement/sheets.js'
import { Locked, openStatement } from '../statement/open.js'
import { fyOf, yearEnd } from '../ppf.js'

const DAY = 864e5, two = (n) => String(n).padStart(2, '0'), todayOf = (now) => `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`, ms = (d) => Date.parse(`${d}T00:00:00Z`)
const HEAD = ['Date', 'What', 'Amount', 'Note']

// ── the template ──
/** the Excel file to fill in, as bytes: the rows on the first sheet, how to do it on the second */
export function template() {
  const h = { b: 1, color: 'FFFFFF', fill: '0F5F4E', border: 1 }, d = { fmt: 'dd-mmm-yyyy', border: 1, align: 'left' }, m = { fmt: '[>=10000000]##\\,##\\,##\\,##0;[>=100000]##\\,##\\,##0;##,##0', border: 1, align: 'right' }, t = { border: 1 }, b = { b: 1 }
  const eg = (y, k, day, what, v, note) => [{ v: new Date(y, k - 1, day), s: d }, { v: what, s: t }, { v, s: m }, { v: note, s: t }]
  return xlsx([
    { name: 'PPF deposits', cols: [16, 14, 16, 34], freeze: { r: 1 }, lists: [{ at: 'B2:B301', of: ['Deposit', 'Withdrawal', 'Interest', 'Balance'] }], rows: [HEAD.map((v) => ({ v, s: h })), ...Array.from({ length: 300 }, () => [{ v: '', s: d }, { v: '', s: t }, { v: '', s: m }, { v: '', s: t }])] },
    { name: 'How to fill', cols: [18, 14, 16, 60], rows: [
      [{ v: 'How to fill this file', s: { b: 1, sz: 14, color: '0F5F4E' } }], [],
      ...[['Date', 'The day in the passbook, like 05-Apr-2024. Check that the cell shows the right month.'], ['What', 'Deposit, Withdrawal, Interest or Balance. Empty means Deposit.'], ['Amount', 'In rupees. Always a plain number, also for a withdrawal.'], ['Note', 'For yourself. You can leave it empty.']].map(([a, x]) => [{ v: a, s: b }, { v: x, s: {} }]), [],
      [{ v: 'Interest', s: b }, { v: 'Not needed: the app works it out. Add it only if the bank’s figure is different (dated 31 March).', s: {} }],
      [{ v: 'Balance', s: b }, { v: 'Only if you do not have every old deposit: one row with the balance on a 31 March. Then add the deposits after it.', s: {} }], [],
      [{ v: 'Examples', s: { b: 1, sz: 12, color: '0F5F4E' } }], HEAD.map((v) => ({ v, s: h })),
      eg(2023, 4, 5, 'Deposit', 50000, ''), eg(2023, 10, 4, 'Deposit', 25000, 'Second part'), eg(2024, 3, 31, 'Interest', 5012, 'As in the passbook'), eg(2024, 4, 3, 'Deposit', 150000, 'Full year'), eg(2025, 1, 10, 'Withdrawal', 20000, ''), [],
      [{ v: 'Later', s: b }, { v: 'Add new rows to this same file and choose it again. Rows that are in the app already are not added twice.', s: {} }],
    ] },
  ], { title: 'PPF deposits' })
}

// ── reading ──
// a year's interest is booked on 31 March, by some on the first days of April: the year it is for, and whether a day is such a day
const atEnd = (d) => /-(03-31|04-(0\d|10))$/.test(d), ended = (d) => (/-04-(0\d|10)$/.test(d) ? fyOf(d) - 1 : fyOf(d))
const cellDate = (v) => { if (typeof v === 'number') { if (v < 15000 || v > 80000) return ''; const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * DAY); return d.toISOString().slice(0, 10) } const s = String(v ?? '').trim(), d = dateOf(s) || dateOf(s.split(/[ T]/)[0]); return d && d.y ? iso(d, d.y) : '' }
const cellMoney = (v) => { if (typeof v === 'number') return Math.abs(v); const s = String(v ?? '').replace(/(₹|rs\.?|inr|,|\s|\/-)/gi, ''), n = /^[-+(]?\d+(\.\d+)?\)?$/.test(s) ? Math.abs(parseFloat(s.replace(/[()+-]/g, ''))) : NaN; return Number.isFinite(n) ? n : 0 }
const WHAT = [['out', /withdr|taken|debit|paid out/i], ['int', /interest|\bint\b/i], ['bal', /balance|brought/i], ['in', /./]], whatOf = (s) => (s ? WHAT.find(([, re]) => re.test(s))[0] : 'in')

/** the rows of our template → { rows: [{ d, a, k: 'in' | 'out' | 'int' | 'bal' }], bad: [{ row, why }] }, or null when it is another file */
export function readTemplate(grid, now = new Date()) {
  const at = grid.slice(0, 15).findIndex((r) => { const l = r.map((c) => String(c ?? '').trim().toLowerCase()); return l.some((c) => /^date\b/.test(c)) && l.some((c) => /^amount/.test(c)) && !l.some((c) => /balance|debit|credit|withdraw|narration|description|particular/.test(c)) })
  if (at < 0) return null
  const l = grid[at].map((c) => String(c ?? '').trim().toLowerCase()), col = (re) => l.findIndex((c) => re.test(c)), cd = col(/^date\b/), ca = col(/^amount/), cw = col(/^(what|type)/), rows = [], bad = [], today = todayOf(now)
  grid.slice(at + 1).forEach((r, i) => {
    const said = (c) => (c < 0 ? '' : r[c]), n = at + 2 + i; if (![cd, ca].some((c) => String(said(c) ?? '').trim())) return
    const d = cellDate(said(cd)), a = cellMoney(said(ca)), k = whatOf(String(said(cw) ?? '').trim())
    if (!d) bad.push({ row: n, why: String(said(cd) ?? '').trim() ? `“${String(said(cd)).trim().slice(0, 20)}” is not a date` : 'no date' }); else if (d > today) bad.push({ row: n, why: 'a day to come' }); else if (!(a > 0)) bad.push({ row: n, why: 'no amount' }); else if (k === 'bal' && !atEnd(d)) bad.push({ row: n, why: 'a balance has to be on a 31 March' }); else rows.push({ d, a, k })
  })
  // balances of more than one 31 March: the first one is where it starts, the last one is to check the sum
  const bals = rows.filter((r) => r.k === 'bal').sort((a, b) => (a.d < b.d ? -1 : 1)), last = bals[bals.length - 1]
  return { rows, bad, closing: bals.length > 1 ? { d: yearEnd(ended(last.d)), v: last.a } : null }
}

const INTEREST = /\bint(erest|\.|\b)|\bintt?\b|int\.?(pd|paid|cr)/i
/** a bank's statement of the account → the same rows, with its balance before the first and after the last of them. mid: it begins after April, on this day */
export function fromBank(s) {
  const rows = s.rows.map((e) => ({ d: e.date, a: Math.abs(e.amount), k: e.amount < 0 ? 'out' : INTEREST.test(e.text) || (/-03-31$|-04-0[1-3]$/.test(e.date) && /\bcredit interest|capitali[sz]/i.test(e.text)) ? 'int' : 'in' })), open = Number(s.opening) || 0
  const end = s.closing != null && rows.length ? { d: rows[rows.length - 1].d, v: Number(s.closing) } : null, first = rows[0]; let mid = ''
  // what was there before it: the balance of the 31 March before its first entry. When that entry is a 31 March's interest, the balance with it
  if (open > 0 && first) { if (first.k === 'int' && atEnd(first.d)) rows.splice(0, 1, { d: yearEnd(ended(first.d)), a: Math.round((open + first.a) * 100) / 100, k: 'bal' }); else { if (first.d > `${fyOf(first.d)}-04-30`) mid = first.d; rows.unshift({ d: yearEnd(fyOf(first.d) - 1), a: open, k: 'bal' }) } }
  return { rows, bad: [], closing: end, proved: !!s.proof?.ok, mid }
}

/** reads one file → { rows, bad, closing, proved, from: 'template' | 'bank' }. Throws Locked when it needs a password, or an Error in plain words */
export async function readPpfFile(file, { passwords = [], now = new Date() } = {}) {
  const b = new Uint8Array(await file.slice(0, 1024).arrayBuffer()), pdf = String.fromCharCode(...b).includes('%PDF')
  if (!pdf) { let grids = []; try { grids = await gridsOf(new Uint8Array(await file.arrayBuffer())) } catch (e) { if (e?.locked) throw e } const t = grids.length ? readTemplate(grids[0], now) : null; if (t) { if (!t.rows.length && !t.bad.length) throw new Error('This file has no deposits yet. Fill in the first sheet, one row for each.'); return { ...t, from: 'template' } } }
  const s = await openStatement(file, { passwords, now }); if (!s.rows.length) throw new Error(s.why === 'scan' ? 'This PDF is a picture of a page, so it cannot be read. Use the template.' : 'No deposits were found in this file. Use the template, or the statement from your bank’s site.')
  if (s.kind === 'card') throw new Error('This is a credit card statement.')
  return { ...fromBank(s), from: 'bank' }
}
export { Locked }

// ── putting it together with what is there ──
/**
 * list: the deposits in the app [{ d, a }]; file: what readPpfFile gave. One that is in both is kept once: the same amount within five days is the same
 * deposit, and the file's day is the right one. → { list, added, same, moved (days corrected), bank: { 2024: 45312 } (interest as credited), base: { fy, v } or null, before }
 */
export function joinFile(list, file) {
  const out = list.map((x) => ({ ...x })), used = new Set(), bank = {}; let added = 0, same = 0, moved = 0, base = null
  const rows = [...file.rows].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0))
  for (const r of rows) {
    if (r.k === 'int') { const fy = ended(r.d); bank[fy] = Math.round(((bank[fy] || 0) + r.a) * 100) / 100; continue }
    if (r.k === 'bal') { const fy = ended(r.d); if (!base || fy < base.fy) base = { fy, v: r.a }; continue }
    const a = r.k === 'out' ? -r.a : r.a, fit = (gap) => out.reduce((best, x, i) => { const g = Math.abs(ms(x.d) - ms(r.d)) / DAY; return !used.has(i) && Math.abs(x.a - a) < 0.5 && g <= gap && (best < 0 || g < Math.abs(ms(out[best].d) - ms(r.d)) / DAY) ? i : best }, -1), i = fit(5)
    if (i >= 0) { used.add(i); same++; if (out[i].d !== r.d) { out[i] = { ...out[i], d: r.d }; moved++ } } else { used.add(out.push({ d: r.d, a, t: 0 }) - 1); added++ }
  }
  out.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0))
  return { list: out, added, same, moved, bank, base }
}
