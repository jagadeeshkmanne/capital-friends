// Reads EPFO Member Passbooks (one PDF a year and employer) from their text lines, and puts the years of a person together.
// A passbook has the opening balance, a line a month (wages, your share, the employer's share, the pension share), the
// year's totals, the interest once EPFO has added it, and the closing balance. Every amount is whole rupees.
import { computeXIRR } from '../mfMetrics'

const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }
const num = (s) => Number(String(s).replace(/,/g, '')) || 0
const p2 = (n) => String(n).padStart(2, '0')
const iso = (s) => { const m = /(\d{2})[-/](\d{2})[-/](\d{4})/.exec(String(s || '')); return m ? `${m[3]}-${m[2]}-${m[1]}` : '' }
const NUMS = /(?:^|\s)((?:-?\d[\d,]*\s+){2,}-?\d[\d,]*)\s*$/
/** the last n numbers of a line: [employee, employer, pension] */
const tail = (line, n = 3) => { const m = NUMS.exec(line); const a = m ? m[1].trim().split(/\s+/).map(num) : []; return a.length >= n ? a.slice(-n) : null }
const ROW = /^([A-Za-z]{3})-(\d{4})\s+(\d{2}-\d{2}-\d{4})\s+(CR|DR)\b\s*(.*)$/

export const isPassbook = (text) => /Member Passbook/i.test(text) && /EPF Passbook|Employee\s+Employer\s+Pension/i.test(text)

/** one PDF's lines → { memberId, name, uan, employer, fy (the year it starts), opening, rows, totals: { in, moved, out }, interest, closing, adds } or null */
export function parsePassbook(lines) {
  const text = lines.join('\n')
  if (!isPassbook(text)) return null
  const b = { memberId: '', name: '', uan: '', employer: '', fy: 0, opening: [0, 0, 0], openOn: '', rows: [], totals: { in: [0, 0, 0], moved: [0, 0, 0], out: [0, 0, 0] }, interest: [0, 0, 0], closing: null, closeOn: '', printed: '' }
  const after = (l) => l.replace(/^.*?ID\s*\/\s*Name\s*/i, '').trim()
  for (const raw of lines) {
    const l = String(raw || '').replace(/\u00a0/g, ' ').trim()
    let m
    if (!b.employer && /Establishment ID/i.test(l)) { const a = after(l); b.employer = a.replace(/^[A-Z0-9]+\s*\/\s*/, '').trim(); continue }
    if (!b.memberId && /Member ID/i.test(l)) { const a = after(l); m = /^([A-Z0-9]{15,})\s*\/\s*(.*)$/.exec(a); if (m) { b.memberId = m[1]; b.name = m[2].trim() } continue }
    if (!b.uan && /\bUAN\b/.test(l)) { m = /(\d{12})/.exec(l); if (m) b.uan = m[1]; continue }
    if ((m = /Financial Year\s*-\s*(\d{4})\s*-\s*(\d{2,4})/i.exec(l))) { b.fy = +m[1]; continue }
    if ((m = /Printed On\s*:?\s*(\d{2}-\d{2}-\d{4})/i.exec(l)) || (m = /\bOn\s*:\s*(\d{2}-\d{2}-\d{4})\s+\d{2}:/.exec(l))) b.printed = iso(m[1])
    if (/^OB Int\. updated/i.test(l)) { b.openOn = iso(l); b.opening = tail(l) || b.opening; continue }
    if (/^Total Contributions/i.test(l)) { b.totals.in = tail(l.replace(/\[\s*\d{4}\s*\]/, ' ')) || b.totals.in; continue }
    if (/^Total Transfer/i.test(l)) { b.totals.moved = tail(l.replace(/\[\s*\d{4}\s*\]/, ' ')) || b.totals.moved; continue }
    if (/^Total Withdrawals/i.test(l)) { b.totals.out = tail(l.replace(/\[\s*\d{4}\s*\]/, ' ')) || b.totals.out; continue }
    if (/^Int\. updated/i.test(l)) { b.interest = tail(l) || b.interest; continue }
    if (/^Closing Balance/i.test(l)) { b.closeOn = iso(l); b.closing = tail(l); continue }
    if ((m = ROW.exec(l)) && MON[m[1].toLowerCase()]) {
      const t = tail(` ${m[5]}`, 5) || tail(` ${m[5]}`, 3), what = m[5].replace(NUMS, '').trim()
      if (t) { const s = t.slice(-3); b.rows.push({ month: `${m[2]}-${p2(MON[m[1].toLowerCase()])}`, date: iso(m[3]), out: m[4] === 'DR', what, wages: t.length === 5 ? t[0] : 0, you: s[0], employer: s[1], pension: s[2] }) }
    }
  }
  if (!b.closing || !b.fy) return null
  const T = b.totals, near = (x, y) => Math.abs(x - y) <= 2
  // it must add up, both shares: opening + paid in + moved in - taken out + interest = closing
  b.adds = [0, 1].every((k) => near(b.opening[k] + T.in[k] + T.moved[k] - T.out[k] + b.interest[k], b.closing[k]))
  const paid = b.rows.filter((r) => !r.out && !/VDR|TRANSFER|INTEREST/i.test(r.what)); b.rowsAdd = [0, 1, 2].every((k) => near(paid.reduce((s, r) => s + [r.you, r.employer, r.pension][k], 0), T.in[k]))
  return b
}

/** the passbooks of one person (any order, any number of employers) → the account: what it is worth, who put in what, year by year */
export function joinPassbooks(books) {
  const by = new Map()   // one book an employer and year: the one printed last wins
  for (const b of books) { const k = `${b.memberId}|${b.fy}`, had = by.get(k); if (!had || (b.printed || b.closeOn) >= (had.printed || had.closeOn)) by.set(k, b) }
  const all = [...by.values()].sort((a, b) => a.fy - b.fy || (a.memberId < b.memberId ? -1 : 1)), ids = [...new Set(all.map((b) => b.memberId))]
  const two = (a) => a[0] + a[1], years = [], gaps = []
  for (const fy of [...new Set(all.map((b) => b.fy))]) {
    const Y = all.filter((b) => b.fy === fy), s = (f) => Y.reduce((t, b) => t + f(b), 0)
    years.push({ fy, you: s((b) => b.totals.in[0]), employer: s((b) => b.totals.in[1]), pension: s((b) => b.totals.in[2]), interest: s((b) => two(b.interest)), moved: s((b) => two(b.totals.moved)), out: s((b) => two(b.totals.out)), close: s((b) => two(b.closing)) })
    // the PF was with the company's own trust: EPFO then has the pension alone, and the passbook 0 for the rest
    const y = years[years.length - 1]; if (y.pension > 0 && !(y.you || y.employer || y.interest || y.moved || y.out || y.close)) y.eps = true
  }
  let start = 0
  const last = [0, 0, 0]
  for (const id of ids) {
    const L = all.filter((b) => b.memberId === id)
    start += two(L[0].opening)
    for (let i = 1; i < L.length; i++) if (L[i].fy !== L[i - 1].fy + 1) gaps.push({ from: L[i - 1].fy + 1, to: L[i].fy - 1 }); else if (Math.abs(two(L[i].opening) - two(L[i - 1].closing)) > 2) gaps.push({ late: L[i - 1].fy })   // its interest was added after it was printed
    L[L.length - 1].closing.forEach((v, k) => { last[k] += v })
  }
  const rows = all.flatMap((b) => b.rows.filter((r) => r.you || r.employer || r.pension)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  const paid = rows.filter((r) => !r.out && !/VDR|TRANSFER|INTEREST/i.test(r.what)), end = paid[paid.length - 1]
  const newest = all[all.length - 1], interest = years.reduce((s, y) => s + y.interest, 0), moved = years.reduce((s, y) => s + y.moved, 0)
  // money moved in: from an employer whose passbooks are here too it is already counted; the rest came from a trust or an account not here
  const outs = rows.filter((r) => r.out).map((r) => r.you + r.employer)
  const inside = rows.filter((r) => !r.out && /VDR|TRANSFER/i.test(r.what)).reduce((s, r) => { const v = r.you + r.employer, k = outs.findIndex((o) => Math.abs(o - v) <= v * 0.02); if (v <= 0 || k < 0) return s; outs.splice(k, 1); return s + v }, 0)
  return {
    name: newest.name, uan: newest.uan, employers: ids.length, employer: newest.employer, from: all[0].fy, years, gaps, rows, start,
    you: last[0], employerShare: last[1], pension: last[2], value: last[0] + last[1], interest,
    paidIn: years.reduce((s, y) => s + y.you + y.employer, 0), out: years.reduce((s, y) => s + y.out, 0), moved, foreign: Math.max(0, moved - inside), gain: moved - inside > 0 ? null : interest,
    monthly: end ? end.you + end.employer : 0, upto: end ? end.month : '', asOf: newest.printed || newest.closeOn, adds: all.every((b) => b.adds), books: all.length,
  }
}

// ── what is kept in the sheet: each passbook in one short line (an employer's year), so next year's is simply added ──
const n3 = (a) => a.map((x) => Math.round(x))
export const packBook = (b) => [b.memberId.slice(-7), b.fy, n3(b.opening), n3(b.totals.in), n3(b.totals.moved), n3(b.totals.out), n3(b.interest), n3(b.closing), b.printed || b.closeOn, b.rows.filter((r) => r.you || r.employer || r.pension).map((r) => [r.month, r.date, r.you, r.employer, r.pension, r.out ? 'out' : /VDR|TRANSFER/i.test(r.what) ? 'moved' : /INTEREST/i.test(r.what) ? 'int' : ''])]
export function unpackBook(p) {
  try {
    const [memberId, fy, opening, tin, moved, out, interest, closing, printed, rows] = p
    return { memberId, fy, opening, totals: { in: tin, moved, out }, interest, closing, printed, closeOn: '', name: '', uan: '', employer: '', adds: true,
      rows: (rows || []).map(([month, date, you, employer, pension, k]) => ({ month, date, you, employer, pension, out: k === 'out', what: k === 'moved' ? 'TRANSFER' : k === 'int' ? 'INTEREST' : '' })) }
  } catch { return null }
}
/** the passbooks saved with an EPF entry, put together (null when it has none) */
export function savedEpf(dyn) {
  const books = (Array.isArray(dyn?.epfBooks) ? dyn.epfBooks : []).map(unpackBook).filter(Boolean)
  return books.length ? withPut(joinPassbooks(books), dyn.movedPut) : null
}
/** how much of the money moved in was put in, when the family says so: the rest of it is interest (gain: null while it is not known) */
export function withPut(a, put) {
  const p = Number(put) || 0
  return a?.foreign > 0 && p > 0 && p <= a.foreign ? { ...a, movedPut: p, gain: a.interest + a.foreign - p } : a
}
/** what an import saves: the entry the person has (its name, notes and older years stay) or a new one, with these passbooks in it */
export function epfEntry(books, { had = null, dyn = {}, owner = '', ownerName = '', employer = '', movedPut = Number(dyn.movedPut) || 0 }) {
  const old = (Array.isArray(dyn.epfBooks) ? dyn.epfBooks : []).map(unpackBook).filter(Boolean), short = books.map((b) => unpackBook(packBook(b)))
  const all = [...old.filter((o) => !short.some((b) => b.memberId === o.memberId && b.fy === o.fy && b.printed >= o.printed)), ...short.filter((b) => !old.some((o) => o.memberId === b.memberId && o.fy === b.fy && o.printed > b.printed))]
  const typed = Number(had?.investedAmount) > 1 ? Number(had.investedAmount) : 0, prev = old.length ? joinPassbooks(old) : null
  // what was put in was typed on the entry itself, after an earlier import: the part of it that was in the money moved in
  const was = !movedPut && typed && prev?.foreign > 0 ? Math.round(typed - (prev.value - prev.interest - prev.foreign)) : 0
  const a = withPut(joinPassbooks(all), movedPut || (was <= (prev?.foreign || 0) ? was : 0))
  return { ...(had || {}), investmentType: had?.investmentType || 'EPF', investmentCategory: had?.investmentCategory || 'Debt', investmentName: had?.investmentName || `EPF${ownerName ? ` – ${ownerName.split(' ')[0]}` : ''}`, familyMember: owner, familyMemberId: owner,
    investedAmount: a.gain == null ? (typed < a.value ? typed : 0) : Math.max(0, a.value - a.gain), currentValue: a.value, notes: had?.notes || (employer ? `From the EPF passbook · ${employer}` : 'From the EPF passbook'),
    dynamicFields: { ...dyn, monthlyContribution: a.monthly || Number(dyn.monthlyContribution) || 0, ...(a.movedPut ? { movedPut: a.movedPut } : { movedPut: undefined }), epfBooks: all.sort((x, y) => x.fy - y.fy).map(packBook) } }
}

/** the yearly return of these accounts (XIRR): every month's money in, what was taken out, and the balance on the 31 March of the last
 *  year whose interest EPFO has added (the running year has none yet, and would make it look lower). { rate, to } or null */
export function epfReturn(accounts) {
  const flows = []
  let to = 0
  for (const a of accounts) {
    const y = [...a.years].reverse().find((x) => x.interest > 0)
    if (!y) continue
    const end = `${y.fy + 1}-03-31`, d = (iso) => new Date(`${iso}T00:00:00`)
    if (a.start > 0) flows.push({ date: d(`${a.from}-04-01`), amount: -a.start })   // what was there before the first passbook
    for (const r of a.rows) if (r.date <= end && r.what !== 'INTEREST') flows.push({ date: d(r.date), amount: (r.out ? 1 : -1) * (r.you + r.employer) })
    flows.push({ date: d(end), amount: y.close }); to = Math.max(to, y.fy + 1)
  }
  if (!to) return null
  const rate = computeXIRR(flows.sort((a, b) => a.date - b.date))
  return rate != null && Number.isFinite(rate) && rate > -0.5 && rate < 0.5 ? { rate, to } : null
}
