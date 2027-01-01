// The small parts of reading a bank or card statement: words with their place on the page, dates, amounts, and what a column is
// called. Our own code; the layouts it has to cope with were learned from open source readers (see banks.js for the credits).

/** how wide a character is, more or less: a run of text is split into words whose places are only estimated */
const wide = (c) => (c === ' ' ? 0.3 : /[.,:;'|!ilj()/\\-]/.test(c) ? 0.3 : /[A-Z@%&₹MWmw]/.test(c) ? 0.68 : 0.55)
/** pdf.js text runs → words { t, x0, x1, y (from the top), h }. Runs that touch are one word ("1,2" "34.00"), a run with spaces is several */
export function wordsFrom(items) {
  const runs = items.filter((i) => i.str && i.str.trim()).map((i) => ({ s: i.str, x: i.x, y: i.y, w: i.w, h: i.h || 8 })).sort((a, b) => a.y - b.y || a.x - b.x), out = []
  for (const r of runs) {
    const total = [...r.s].reduce((n, c) => n + wide(c), 0) || 1, k = r.w / total; let x = r.x, t = '', x0 = x
    for (const c of `${r.s} `) { if (/\s/.test(c)) { if (t) out.push({ t, x0, x1: x, y: r.y, h: r.h }); t = '' } else { if (!t) x0 = x; t += c } x += wide(c) * k }
  }
  return out
}
/** words → lines from the top: [{ y, h, w: [words, left to right] }] */
export function linesFrom(words) {
  const lines = []
  for (const w of [...words].sort((a, b) => a.y - b.y || a.x0 - b.x0)) {
    let l = null; for (let i = lines.length - 1; i >= 0 && i > lines.length - 6; i--) if (Math.abs(lines[i].y - w.y) <= Math.max(2, 0.34 * Math.min(w.h, lines[i].h))) { l = lines[i]; break }
    if (l) l.w.push(w); else lines.push({ y: w.y, h: w.h, w: [w] })
  }
  for (const l of lines) {
    l.w.sort((a, b) => a.x0 - b.x0); const o = []
    for (const w of l.w) { const p = o[o.length - 1]; if (p && w.x0 - p.x1 < 0.09 * w.h && w.x0 - p.x1 > -0.5 * w.h && !/[|:]$/.test(p.t) && (/[\d.,₹-]$/.test(p.t) && /^[\d.,]/.test(w.t))) { p.t += w.t; p.x1 = w.x1 } else o.push({ ...w }) }
    l.w = o; l.h = Math.max(...o.map((w) => w.h)); l.t = o.map((w) => w.t).join(' ')
  }
  return lines.sort((a, b) => a.y - b.y)
}

const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }, MM = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}'
const SHAPES = [
  [/^(\d{1,2})[/.-](\d{1,2})[/.-]('?\d{4}|'?\d{2})$/, (m) => [m[1], m[2], m[3]]], [/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/, (m) => [m[3], m[2], m[1]]],
  [new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)?[ /.-]?${MM}[ /.,-]*('?\\d{4}|'?\\d{2})?$`, 'i'), (m) => [m[1], MON[m[2].toLowerCase()], m[3]]], [new RegExp(`^${MM}[ .]?(\\d{1,2})(?:st|nd|rd|th)?,?(?: ?('?\\d{4}))?$`, 'i'), (m) => [m[2], MON[m[1].toLowerCase()], m[3]]],
  [/^(\d{1,2})[/](\d{1,2})$/, (m) => [m[1], m[2], '']],
]
/** "01/04/2026", "1 Apr 26", "01-APR-2026", "27FEB", "Apr 01, 2026", "01 Mar '26" → { d, m, y (0 when it is not said) } or null */
export function dateOf(text) {
  const s = String(text || '').trim().replace(/^[([]/, '').replace(/[)\]|,;:]+$/, '').replace(/\s+/g, ' '); if (!/^['\da-z]/i.test(s) || s.length > 18) return null
  for (const [re, f] of SHAPES) {
    const m = re.exec(s); if (!m) continue
    const [d, mo, y] = f(m).map((v) => Number(String(v ?? '').replace("'", '')) || 0), yy = y && y < 100 ? y + 2000 : y
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12 && (!yy || (yy > 1999 && yy < 2100))) return { d, m: mo, y: yy }
  }
  return null
}
export const iso = (d, year) => `${d.y || year}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`
/** a date at the i-th word of a line, whatever number of words it takes: { d, n: words used, x1 } or null. The longest one wins ("1 Apr" + "2026") */
export function dateAt(w, i = 0) {
  let best = null
  for (let n = 1, t = ''; n <= 3 && i + n <= w.length; n++) { const a = w[i + n - 1]; if (n > 1 && a.x0 - w[i + n - 2].x1 > 1.3 * a.h) break; t = t ? `${t} ${a.t}` : a.t; const d = dateOf(t); if (d && (!best || d.y || !best.d.y)) best = { d, n, x1: a.x1 } }
  return best
}

const NUM = String.raw`\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+\.\d{1,2}`
const AMOUNT = new RegExp(String.raw`^([+-]?)(?:₹|rs\.?|inr|\u0060|r|c)?([+-]?)\(?(${NUM})\)?(-)?\(?(cr|dr|c|d)?\)?\.?$`, 'i'), WHOLE = /^(?:₹|rs\.?|inr)?(\d{1,9})\(?(cr|dr)?\)?\.?$/i
/** "1,234.50", "₹1,234.50Cr", "-₹500.00", "(500.00)" → { v, sign: -1 | 1 | 0 (not said), mark: 'cr' | 'dr' | '' } or null. whole: "500" too (only where a column says it is money) */
export function amountOf(t, whole) {
  const s = String(t || '').trim(), m = AMOUNT.exec(s)
  if (m) { const mark = (m[5] || '').toLowerCase(), minus = m[1] === '-' || m[2] === '-' || m[4] === '-' || /^\([^()]*\)$/.test(s); return { v: Number(m[3].replace(/,/g, '')), sign: minus ? -1 : m[1] === '+' || m[2] === '+' ? 1 : 0, mark: mark[0] === 'c' ? 'cr' : mark[0] === 'd' ? 'dr' : '' } }
  const n = whole && WHOLE.exec(s); return n ? { v: Number(n[1]), sign: 0, mark: (n[2] || '').toLowerCase() } : null
}
export const paise = (v) => Math.round(v * 100)
export const same = (a, b) => Math.abs(paise(a) - paise(b)) <= 1

// ── what a column is called, in any bank's words ──
const clean = (t) => String(t || '').toLowerCase().replace(/[₹*#]/g, ' ').replace(/\b(inr|rs|in rs|in inr|amt in)\b\.?/g, ' ').replace(/[()[\]]/g, ' ').replace(/\s+/g, ' ').trim()
const OUT = /withdraw|\bdebits?\b|\bdr\b|paid out|money out|^spends?$|\bout$/, IN = /deposit|\bcredits?\b|\bcr\b|paid in|money in|\bin$/
/** 'date' | 'vdate' | 'text' | 'ref' | 'out' | 'in' | 'amt' | 'mark' (Dr / Cr beside it) | 'bal' | '' */
export function columnKind(text) {
  const t = clean(text); if (!t || t.length > 60) return ''
  if (/^val(ue)?\.?( ?(dt|date))?$|^value d/.test(t)) return 'vdate'
  if (/\bbalance\b|^bal\b|\bbal$/.test(t) && !/opening|type/.test(t)) return 'bal'
  if (/^(txn|tran|trans|transaction|post|posting|posted|entry|book|booking)?\.? ?(date|dt)\.?( ?(&|and|\/) ?time)?( of txn| of transaction)?$|^(date|dt)\b.{0,12}$/.test(t)) return 'date'
  if (OUT.test(t) && IN.test(t)) return /withdraw|deposit|amount|amt/.test(t) ? 'amt' : 'mark'
  if (/^(txn |tran |transaction )?type$|^d ?\/ ?c$|^cr ?\/ ?dr$/.test(t)) return 'mark'
  if (/narrat|particular|descri|detail|remark|merchant|^transactions?$|transaction ref|payee/.test(t) && !/\bno\b|number|category/.test(t)) return 'text'
  if (OUT.test(t)) return 'out'
  if (IN.test(t)) return 'in'
  if (/\bamount\b|\bamt\b/.test(t) && !/intl|foreign|international|cashback/.test(t)) return 'amt'
  if (/ch(e)?q|\bref\b|\breference|instrument|utr|serial|^s ?\.? ?no|^sr|^sl|^si$|^no\.?$|branch|init|code|point|reward|category|cashback|intl|mode/.test(t)) return 'ref'
  return ''
}
