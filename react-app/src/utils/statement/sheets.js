// A bank's Excel or CSV file as a statement. What a file is called says little (many banks' ".xls" is text or a web page), so its first
// bytes decide: Excel .xlsx, the old .xls, a web page with a table, or text with commas, tabs or semicolons. The columns are found by
// their names as in a PDF (parts.js) and proved by the balance (read.js chain). When the names are not known, the person picks them once.
import { amountOf, columnKind, dateOf, iso, paise } from './parts.js'
import { bankOf, isCardText, lastFour } from './banks.js'
import { chain } from './read.js'

const u16 = (b, i) => b[i] | (b[i + 1] << 8), u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0, latin = (b) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s }
const plain = (s) => s.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;|&#160;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16))).replace(/&amp;/g, '&')

// ── Excel .xlsx: a zip of small text files ──
async function inflate(b) { const r = new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))); return new Uint8Array(await r.arrayBuffer()) }
async function unzip(b, want) {
  let e = b.length - 22; while (e >= 0 && u32(b, e) !== 0x06054b50) e--; if (e < 0) throw new Error('zip')
  const out = {}; let p = u32(b, e + 16)
  for (let n = u16(b, e + 10); n > 0 && u32(b, p) === 0x02014b50; n--) { const how = u16(b, p + 10), size = u32(b, p + 20), nl = u16(b, p + 28), at = u32(b, p + 42), name = latin(b.subarray(p + 46, p + 46 + nl)); if (want.test(name)) { const d = at + 30 + u16(b, at + 26) + u16(b, at + 28), raw = b.subarray(d, d + size); out[name] = new TextDecoder().decode(how === 8 ? await inflate(raw) : raw) } p += 46 + nl + u16(b, p + 30) + u16(b, p + 32) }
  return out
}
const colNo = (ref) => [...ref.replace(/\d/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1
async function xlsx(b) {
  const f = await unzip(b, /^xl\/(worksheets\/sheet\d+|sharedStrings)\.xml$/), texts = (f['xl/sharedStrings.xml'] || '').match(/<si>[\s\S]*?<\/si>|<si\/>/g)?.map((s) => plain((s.match(/<t[ >][\s\S]*?<\/t>/g) || []).join(''))) || []
  return Object.keys(f).filter((k) => /sheet\d+\.xml$/.test(k)).sort((a, z) => Number(/\d+/.exec(a)) - Number(/\d+/.exec(z))).map((k) => (f[k].match(/<row[ >][\s\S]*?<\/row>/g) || []).map((r) => { const o = []; for (const m of r.matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) { const ref = /r="([A-Z]+\d+)"/.exec(m[1])?.[1], t = /t="(\w+)"/.exec(m[1])?.[1], v = /<v>([\s\S]*?)<\/v>/.exec(m[2] || '')?.[1]; o[ref ? colNo(ref) : o.length] = t === 's' ? texts[Number(v)] ?? '' : t === 'inlineStr' ? plain(m[2]) : t === 'str' ? plain(v || '') : v === undefined ? '' : Number(v) } return Array.from(o, (x) => x ?? '') }))
}

// ── the old .xls: files inside a file, and in the one called Workbook a list of records ──
function oldXls(b) {
  const ss = 1 << u16(b, 30), sect = (n) => b.subarray((n + 1) * ss, (n + 2) * ss), fat = [], difat = []; for (let i = 0; i < 109; i++) difat.push(u32(b, 76 + i * 4)); for (let n = u32(b, 68), g = 0; n < 0xfffffffa && g < 999; g++) { const s = sect(n); for (let i = 0; i < ss / 4 - 1; i++) difat.push(u32(s, i * 4)); n = u32(s, ss - 4) }
  for (const d of difat) if (d < 0xfffffffa) { const s = sect(d); for (let i = 0; i + 3 < s.length; i += 4) fat.push(u32(s, i)) }
  const join = (n, read, table, size) => { const o = []; let g = 0; while (n < 0xfffffffa && g++ < 200000) { o.push(read(n)); n = table[n] ?? 0xfffffffe } const t = new Uint8Array(o.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of o) { t.set(x, p); p += x.length } return size ? t.subarray(0, size) : t }
  const dir = join(u32(b, 48), sect, fat), files = []; for (let p = 0; p + 128 <= dir.length; p += 128) { const n = u16(dir, p + 64); if (n > 1) files.push({ name: latin(dir.subarray(p, p + n - 2)).replace(/\0/g, ''), type: dir[p + 66], at: u32(dir, p + 116), size: u32(dir, p + 120) }) }
  const root = files.find((f) => f.type === 5), book = files.find((f) => /^(workbook|book)$/i.test(f.name)); if (!book) throw new Error('xls')
  let w; if (book.size < u32(b, 56) && root) { const mini = join(root.at, sect, fat), mf = join(u32(b, 60), sect, fat), mt = []; for (let i = 0; i + 3 < mf.length; i += 4) mt.push(u32(mf, i)); w = join(book.at, (n) => mini.subarray(n * 64, n * 64 + 64), mt, book.size) } else w = join(book.at, sect, fat, book.size)
  const dv = new DataView(w.buffer, w.byteOffset, w.byteLength), recs = []; for (let p = 0; p + 4 <= w.length;) { const t = u16(w, p), n = u16(w, p + 2); recs.push({ t, p: p + 4, n }); p += 4 + n }
  // shared texts: one long list that may run over several records; a text cut by the end of one begins again with its "wide letters" byte
  const sst = []; const k = recs.findIndex((r) => r.t === 0xfc); if (k >= 0) { const parts = [recs[k]]; for (let i = k + 1; recs[i]?.t === 0x3c; i++) parts.push(recs[i]); let q = 0, p = parts[0].p + 8; const end = () => parts[q].p + parts[q].n, hop = () => { if (p >= end() && parts[q + 1]) { q++; p = parts[q].p; return true } return false }, byte = () => { hop(); return w[p++] }, two = () => byte() | (byte() << 8)
    for (let n = u32(w, parts[0].p + 4); n > 0; n--) { hop(); if (p >= end() && !parts[q + 1]) break; const len = two(); let flag = byte(), wide = flag & 1; const runs = flag & 8 ? two() : 0, ext = flag & 4 ? two() | (two() << 16) : 0; let s = ''; for (let i = 0; i < len; i++) { if (p >= end() && parts[q + 1]) { q++; p = parts[q].p; wide = w[p++] & 1 } s += String.fromCharCode(wide ? w[p] | (w[p + 1] << 8) : w[p]); p += wide ? 2 : 1 } sst.push(s); for (let skip = runs * 4 + ext; skip > 0; skip--) byte() } }
  const rk = (v) => { const x = v & 2 ? (v | 0) >> 2 : (() => { const d = new DataView(new ArrayBuffer(8)); d.setUint32(4, v & 0xfffffffc, true); return d.getFloat64(0, true) })(); return v & 1 ? x / 100 : x }, text = (p) => { const len = u16(w, p), wide = w[p + 2] & 1; let s = ''; for (let i = 0; i < len; i++) s += String.fromCharCode(wide ? u16(w, p + 3 + i * 2) : w[p + 3 + i]); return s }
  const sheets = []; let cur = null, last = null; const put = (r, c, v) => { if (!cur) return; (cur[r] ||= [])[c] = v }
  for (const { t, p, n } of recs) { if (t === 0x809) { if (u16(w, p + 2) === 0x10) { cur = []; sheets.push(cur) } else cur = null } else if (t === 0xfd) put(u16(w, p), u16(w, p + 2), sst[u32(w, p + 6)] ?? ''); else if (t === 0x203) put(u16(w, p), u16(w, p + 2), dv.getFloat64(p + 6, true)); else if (t === 0x27e) put(u16(w, p), u16(w, p + 2), rk(u32(w, p + 6))); else if (t === 0xbd) { const c = u16(w, p + 2); for (let i = 0; i < (n - 6) / 6; i++) put(u16(w, p), c + i, rk(u32(w, p + 6 + i * 6))) } else if (t === 0x204) put(u16(w, p), u16(w, p + 2), text(p + 6)); else if (t === 0x06) { if (u16(w, p + 12) === 0xffff) last = [u16(w, p), u16(w, p + 2)]; else put(u16(w, p), u16(w, p + 2), dv.getFloat64(p + 6, true)) } else if (t === 0x207 && last) { put(last[0], last[1], text(p)); last = null } }
  return sheets.map((s) => Array.from(s, (r) => Array.from(r || [], (x) => x ?? '')))
}

// ── text, and a web page ──
function csv(t) {
  const lines = t.split(/\r?\n/).slice(0, 60), by = ['\t', ',', ';', '|', '~'].map((d) => [d, lines.reduce((n, l) => n + Math.min(l.split(d).length - 1, 12), 0)]).sort((a, b) => b[1] - a[1])[0][0], rows = []; let row = [], cell = '', q = false
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += c } else if (c === '"' && !cell.trim()) { q = true; cell = '' } else if (c === by) { row.push(cell.trim()); cell = '' } else if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = '' } else if (c !== '\r') cell += c }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row) } return rows
}
const web = (t) => (t.match(/<tr[\s>][\s\S]*?<\/tr>/gi) || []).map((r) => [...r.matchAll(/<t[dh](?:\s[^>]*)?>([\s\S]*?)<\/t[dh]>/gi)].map((m) => plain(m[1]).replace(/\s+/g, ' ').trim()))

/** the bytes of a file → its sheets as rows of cells. Throws { locked: true } for an Excel file with a password (Excel itself has to remove it) */
export async function gridsOf(bytes) {
  const b = bytes; if (b[0] === 0xd0 && b[1] === 0xcf) { const s = latin(b.subarray(0, Math.min(b.length, 200000))); if (/E\0n\0c\0r\0y\0p\0t/.test(s)) throw Object.assign(new Error('This Excel file has a password. Open it in Excel, save it without the password, and choose it again.'), { locked: true }); return oldXls(b) }
  if (b[0] === 0x50 && b[1] === 0x4b) return xlsx(b)
  const t = b[0] === 0xff && b[1] === 0xfe ? new TextDecoder('utf-16le').decode(b) : new TextDecoder().decode(b).replace(/^\uFEFF/, ''); return [/<(table|tr|html)[\s>]/i.test(t.slice(0, 4000)) ? web(t) : csv(t)]
}

/** an Excel date is a number of days; a text date may have its time beside it */
function cellDate(v) { if (typeof v === 'number') { if (v < 20000 || v > 80000) return null; const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5); return { d: d.getUTCDate(), m: d.getUTCMonth() + 1, y: d.getUTCFullYear() } } const s = String(v || '').trim(); return dateOf(s) || dateOf(s.split(/[ T]+(?=\d{1,2}:\d{2})/)[0]) || dateOf(s.replace(/\s*-\s*/g, '-')) }
function cellMoney(v) { if (typeof v === 'number') return { v: Math.abs(v), sign: v < 0 ? -1 : 0, mark: '' }; const s = String(v || '').replace(/\s+/g, '').replace(/^(inr|rs\.?|₹)/i, ''); return s && !/^[-–]+$/.test(s) ? amountOf(s, true) || amountOf(s.replace(/[^\d.,()+-]/g, ''), true) : null }

/** rows of cells → the statement, as read.js gives it. pick: { date, text, out, in, amt, mark, bal } (column numbers) when the person said which is which */
export function readGrid(rows, pick, now = new Date()) {
  const str = (r) => r.map((c) => String(c ?? '')).join(' ').trim(); let head = -1, cols = null
  if (pick) { head = pick.row ?? 0; cols = { ...pick } } else for (let i = 0; i < Math.min(rows.length, 60); i++) { const k = rows[i].map((c) => (typeof c === 'number' ? '' : columnKind(c))), has = (x) => k.includes(x); if ((has('date') || has('vdate')) && (has('bal') || has('amt') || has('out') || has('in')) && new Set(k.filter(Boolean)).size > 2) { const at = (x) => { const n = k.indexOf(x); return n < 0 ? undefined : n }; head = i; cols = { date: at('date') ?? at('vdate'), text: at('text') ?? at('ref'), out: at('out'), in: at('in'), amt: at('amt'), mark: at('mark'), bal: at('bal'), ref: at('ref') }; break } }
  const top = rows.slice(0, Math.max(head, 0) || 12).map(str).join('\n'), all = rows.slice(-12).map(str).join('\n'), card = isCardText(top) && cols?.bal === undefined, bank = bankOf(top) || bankOf(all), base = { kind: card ? 'card' : 'account', bank: bank?.name || '', short: bank?.short || '', last4: lastFour(top, card), head: head > 0 ? top.slice(0, 2500) : '' }
  if (!cols) return { ...base, rows: [], proof: { ok: false }, why: rows.some((r) => r.filter((c) => c !== '').length > 2) ? 'columns' : 'empty' }
  const list = []; let open = null
  for (const r of rows.slice(head + 1)) { const d = cellDate(r[cols.date]), s = str(r); if (!d) { if (/opening balance|b\/f|brought forward/i.test(s)) { const v = cols.bal !== undefined ? cellMoney(r[cols.bal]) : null; if (v) open = v.v } else if (list.length && cols.text !== undefined && r[cols.text] && r.filter((c) => c !== '').length === 1) list[list.length - 1].text += ` ${r[cols.text]}`; continue }
    const get = (k) => (cols[k] === undefined ? null : cellMoney(r[cols[k]])), o = get('out'), i = get('in'), m = get('amt'), b = get('bal'), text = String(r[cols.text] ?? '').replace(/\s+/g, ' ').trim(), said = cols.mark === undefined ? '' : /^c|deposit|credit/i.test(String(r[cols.mark]).trim()) ? 'cr' : /^d|withdraw|debit/i.test(String(r[cols.mark]).trim()) ? 'dr' : ''
    if (/^(opening balance|b\/f|balance b\/?f|brought forward)/i.test(text) && b && !(o?.v || i?.v || m?.v)) { open = b.v * (b.mark === 'dr' || b.sign < 0 ? -1 : 1); continue } if (/^(closing balance|total|grand total|c\/f)/i.test(text)) continue
    const mark = m && (m.mark || said), x = o?.v ? (o.sign < 0 ? o.v : -o.v) : i?.v ? (i.sign < 0 ? -i.v : i.v) : m?.v ? (mark === 'cr' || m.sign > 0 ? m.v : mark === 'dr' || m.sign < 0 ? -m.v : card ? -m.v : 0) : 0
    const size = o?.v || i?.v || m?.v || 0; if (!size) continue
    list.push({ d, text, ref: String(r[cols.ref] ?? ''), amount: x, size, balance: b ? b.v * (b.mark === 'dr' || b.sign < 0 ? -1 : 1) : null, others: [] }) }
  if (!list.length) return { ...base, rows: [], proof: { ok: false }, why: pick ? 'empty' : 'columns' }
  const c = cols.bal !== undefined ? chain(list, open) : { list: list.map((e) => ({ ...e, amount: e.amount || -e.size })), good: 0, of: 0, off: [] }, y = now.getFullYear(), out = c.list.map((e) => ({ date: iso(e.d, e.d.y || (e.d.m > now.getMonth() + 1 ? y - 1 : y)), text: e.text || 'Bank entry', ref: /\d{5,}/.test(e.ref) ? e.ref : '', amount: e.amount, balance: e.balance })), bal = out.filter((e) => e.balance != null)
  const done = cols.bal === undefined ? out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)) : out
  return { ...base, from: done[0].date, to: done[done.length - 1].date, opening: open ?? (bal.length ? (paise(bal[0].balance) - paise(bal[0].amount)) / 100 : null), closing: bal.length ? bal[bal.length - 1].balance : null, rows: done, proof: cols.bal !== undefined ? { ok: c.good === c.of, how: 'balance', good: c.good, of: c.of, off: c.off, end: null } : { ok: null, how: 'none', good: 0, of: done.length, off: [] } }
}

/** what the columns of an unknown file seem to be, from what is in them: { first (the first row with a date), kinds: ['date', 'text', …] } */
export function guessColumns(rows) {
  const w = Math.min(14, rows.reduce((n, r) => Math.max(n, r.length), 0)), some = rows.slice(0, 200), isDate = (v) => !!cellDate(v), hits = (f) => Array.from({ length: w }, (_, i) => some.filter((r) => r[i] !== '' && r[i] != null && f(r[i])).length)
  const dates = hits(isDate), d = dates.indexOf(Math.max(...dates)), first = Math.max(0, rows.findIndex((r) => isDate(r[d]))), body = some.slice(first).filter((r) => isDate(r[d])), kinds = Array(w).fill('')
  if (!Math.max(...dates, 0)) return { first: 0, kinds }; kinds[d] = 'date'
  const money = Array.from({ length: w }, (_, i) => (i !== d && body.some((r) => cellMoney(r[i])?.v) && body.every((r) => r[i] === '' || r[i] == null || !!cellMoney(r[i]) || /^[-–\s]*$/.test(String(r[i])))) ? i : -1).filter((i) => i >= 0), long = Array.from({ length: w }, (_, i) => (i === d || money.includes(i) ? 0 : body.reduce((n, r) => n + String(r[i] ?? '').length, 0))), t = long.indexOf(Math.max(...long)); if (long[t] > 0) kinds[t] = 'text'
  const mark = Array.from({ length: w }, (_, i) => i).find((i) => !kinds[i] && body.length > 0 && body.every((r) => /^(dr|cr|d|c|debit|credit)\.?$/i.test(String(r[i] ?? '').trim()))); if (mark !== undefined) kinds[mark] = 'mark'
  const use = money.slice(-3); if (use.length === 3) { kinds[use[0]] = 'out'; kinds[use[1]] = 'in'; kinds[use[2]] = 'bal' } else if (use.length === 2) { const both = body.some((r) => cellMoney(r[use[0]])?.v && cellMoney(r[use[1]])?.v); kinds[use[0]] = both ? 'amt' : 'out'; kinds[use[1]] = both ? 'bal' : 'in' } else if (use.length) kinds[use[0]] = 'amt'
  return { first, kinds }
}
