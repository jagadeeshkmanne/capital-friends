// Reads a bank account's or a credit card's statement (PDF) without knowing the bank beforehand: it finds the table by what its
// columns are called, each entry by its date, and then proves it. An account: the old balance less what went out plus what came in must
// be the new balance, on every line. A card: what was spent and what was paid must be the totals printed on it. Several ways of reading
// the page are tried and the one that proves best is kept; what is not proved is said (proof), never hidden.
//   pages: [{ w, h, words: [{ t, x0, x1, y, h }] }] (see parts.js wordsFrom)
//   returns { kind: 'account' | 'card', bank, short, last4, from, to, opening, closing, rows: [{ date, text, ref, amount (+ in, − out), balance }],
//             proof: { ok, how, good, of, off: [row numbers that do not add up] }, why (when nothing was found) }
import { amountOf, columnKind, dateAt, dateOf, iso, linesFrom, paise, same } from './parts.js'
import { bankOf, isCardText, lastFour } from './banks.js'

const MONEY = ['out', 'in', 'amt', 'bal'], OPEN = /opening balance|brought forward|balance b\/?f|\bb\/f\b|^b\/f|previous balance|balance forward/i, CLOSE = /closing balance|carried forward|\bc\/f\b/i
const END = /end of (the )?statement|end of transactions|statement summary|account summary|summary of account|\blegends?\b|abbreviations|this is a (computer|system)|computer generated|does not require|\bdisclaimer\b|important (information|message|notice)|^\*{3,}|grievance|registered office|^\s*note ?:|reward points? summary|contents of this statement/i
const TOTAL = /^(page |sub ?|grand |transaction )?totals?\b|\btotal ?:|^total (debit|credit|withdraw|deposit)|cumulative totals?|turn ?over/i, FOOT = /^page ?(no\.?)? ?:? ?\d+|page \d+ (of|\/) ?\d+|^\d+ ?(of|\/) ?\d+$|continued|generated on|printed on/i
const COMES = /\/cr\/|\bcr[-/ ]|^by |\bcredit|deposit|salary|interest|refund|reversal|cash ?back|dividend/i   // only for an account's first line, which has nothing before it to prove it
const CREDIT = /payment (received|recd)|payment.{0,12}thank|thank you|refund|reversal|reversed|cash ?back|repayment|credit (received|adjust)|bbps (pmt|payment)|jewels? converted|waiver|autopay.{0,20}received/i

/** cells of a heading: words close together are one */
function cells(l) { const o = []; for (const w of l.w) { const p = o[o.length - 1]; if (p && w.x0 - p.x1 < 0.75 * w.h) { p.t += ` ${w.t}`; p.x1 = w.x1 } else o.push({ t: w.t, x0: w.x0, x1: w.x1, h: w.h }) } return o }
const isRow = (l) => l.w.some((w) => dateOf(w.t)) || l.w.filter((w) => amountOf(w.t)).length > 0
/** a cell that names two columns ("Withdrawals Deposits") is cut at its words */
function cut(c) { const ws = c.t.split(' '); if (ws.length < 2 || ['amt', 'mark', 'date', 'vdate', 'text', 'bal', 'ref'].includes(columnKind(c.t))) return [c]; const k = ws.map(columnKind); if (!(k.includes('out') && (k.includes('in') || k.includes('bal')) || (k.includes('in') && k.includes('bal')))) return [c]
  const per = (c.x1 - c.x0) / c.t.length, o = []; let at = 0; for (const [i, w] of ws.entries()) { const x0 = c.x0 + at * per; if (!k[i] && o.length) { o[o.length - 1].t += ` ${w}`; o[o.length - 1].x1 = x0 + w.length * per } else o.push({ t: w, x0, x1: x0 + w.length * per, h: c.h }); at += w.length + 1 } return o }
/** the table's heading at line i (one to three lines high): [{ kind, t, x0, x1 }], or null */
function headingAt(lines, i) {
  const l = lines[i]; if (l.w.length < 2 || dateAt(l.w, 0) || l.w.some((w) => amountOf(w.t))) return null
  let cs = cells(l).flatMap(cut); const used = []   // used: its second and third lines
  for (const d of [1, -1, 2]) { const n = lines[i + d]; if (!n || Math.abs(n.y - l.y) > (Math.abs(d) + 0.5) * 1.6 * l.h || isRow(n) || (d === 2 && !used.length)) continue
    const extra = cells(n).flatMap(cut); if (!extra.every((e) => cs.some((c) => Math.min(c.x1, e.x1) - Math.max(c.x0, e.x0) > 0) || columnKind(e.t)) || (d === -1 && extra.some((e) => e.t.includes(':')))) continue
    const next = cs.map((c) => ({ ...c })); for (const e of extra) { const c = next.find((x) => Math.min(x.x1, e.x1) - Math.max(x.x0, e.x0) > 0); if (c) { c.t = d < 0 ? `${e.t} ${c.t}` : `${c.t} ${e.t}`; c.x0 = Math.min(c.x0, e.x0); c.x1 = Math.max(c.x1, e.x1) } else next.push(e) }
    const count = (q) => new Set(q.map((c) => columnKind(c.t)).filter(Boolean)).size; if (count(next) >= count(cs)) { cs = next.sort((a, b) => a.x0 - b.x0); if (d > 0) used.push(n) } }
  const cols = cs.map((c) => ({ kind: columnKind(c.t), t: c.t, x0: c.x0, x1: c.x1 })), has = (k) => cols.some((c) => c.kind === k)
  if (!(has('date') || has('vdate')) || !(has('bal') || has('amt') || has('out') || has('in'))) return null
  if (!has('date')) cols.find((c) => c.kind === 'vdate').kind = 'date'
  for (const k of ['date', 'text', 'bal']) { const all = cols.filter((c) => c.kind === k); all.slice(1).forEach((c) => { c.kind = k === 'date' ? 'vdate' : 'ref' }) }   // the first of two is the one
  return cols.filter((c) => c.kind || c.t).length >= 3 || (has('bal') && cols.length === 2 && cols[1].x0 - cols[0].x1 > 150) ? { cols, used, n: new Set(cols.map((c) => c.kind).filter(Boolean)).size } : null
}

/** every page's lines, cut into its table's rows. mode 'mid': an entry's text is above and below its date (ICICI, AU) */
function tables(pages) {
  let head = null; const out = []
  for (const [p, lines] of pages.entries()) {
    let best = null; for (let i = 0; i < lines.length; i++) { const h = headingAt(lines, i); if (h && (!best || h.n > best.h.n)) { best = { h, i } } }
    if (best && (!head || best.h.n >= head.n - 1)) { head = best.h; out.push({ p, cols: head.cols, lines: lines.slice(best.i + 1).filter((l) => !best.h.used.includes(l)), above: lines.slice(0, best.i) }) } else if (head) out.push({ p, cols: head.cols, lines, above: [] })
  }
  return out
}

/** what the numbers on the lines of a table stand under: their right edges (or left ones) make straight columns, and those are matched
 *  with the heading from left to right. Returns every sensible way: [Map(kind → test of a word)], the nearest to the heading first */
function moneyColumns(t, rows) {
  const want = t.cols.filter((c) => MONEY.includes(c.kind)).sort((a, b) => a.x0 - b.x0), all = rows.flatMap((r) => r.nums); if (!want.length || !all.length) return []
  const group = (edge) => { const g = []; for (const w of [...all].sort((a, b) => a[edge] - b[edge])) { const c = g[g.length - 1]; if (c && w[edge] - c.hi <= 5) { c.hi = w[edge]; c.n++; c.x0 = Math.min(c.x0, w.x0); c.x1 = Math.max(c.x1, w.x1); c.ws.push(w) } else g.push({ hi: w[edge], n: 1, x0: w.x0, x1: w.x1, ws: [w] }) } return g }
  const R = group('x1'), L = group('x0'); let g = L.length < R.length ? L : R
  // edges that wander a little (centred numbers): groups that overlap are one column
  g = g.sort((a, b) => a.x0 - b.x0).reduce((o, c) => { const p = o[o.length - 1]; if (p && Math.min(p.x1, c.x1) - Math.max(p.x0, c.x0) > 0.35 * Math.min(p.x1 - p.x0, c.x1 - c.x0)) { p.ws.push(...c.ws); p.n += c.n; p.x0 = Math.min(p.x0, c.x0); p.x1 = Math.max(p.x1, c.x1) } else o.push({ ...c, ws: [...c.ws] }); return o }, [])
  if (g.length > want.length) g = g.filter((c) => c.n > 1 || g.length <= want.length).sort((a, b) => b.n - a.n).slice(0, want.length + 2).sort((a, b) => a.x0 - b.x0)
  const far = (c, h) => { const o = Math.min(c.x1, h.x1) - Math.max(c.x0, h.x0); return o > 0 ? 0 : -o }, ways = []
  const walk = (i, j, map, cost) => { if (ways.length > 400) return; if (i === g.length) { ways.push({ map: [...map], cost }); return } if (g.length - i > want.length - j || g[i].n < 2) walk(i + 1, j, map, cost + 60 * g[i].n); for (let k = j; k < want.length; k++) walk(i + 1, k + 1, [...map, [g[i], want[k].kind]], cost + far(g[i], want[k])) }
  walk(0, 0, [], 0)
  return ways.filter((w) => w.map.length).sort((a, b) => a.cost - b.cost).slice(0, 14).map((w) => { const of = new Map(); for (const [c, k] of w.map) for (const x of c.ws) of.set(x, k); return of })
}

/** the lines of one table as entries: { d, text, ref, nums: [words], marks, page } with the text that belongs to each */
function entries(t, mid) {
  const col = (k) => t.cols.find((c) => c.kind === k), date = col('date'), text = col('text'), cols = [...t.cols].sort((a, b) => a.x0 - b.x0), moneys = cols.filter((c) => MONEY.includes(c.kind) || c.kind === 'mark'), firstMoney = moneys.length === 1 && moneys[0].kind === 'bal' ? date.x1 + 30 : Math.min(...moneys.map((c) => c.x0))   // only "Balance" is named: the other amounts are somewhere before it
  const right = (c) => { const n = cols.find((x) => x.x0 > c.x0 + 1 && x.kind !== ''); return n ? n.x0 : 1e9 }, left = (c) => { const p = [...cols].reverse().find((x) => x.x1 < c.x0); return p ? p.x1 : -1e9 }
  const inText = (w) => { if (!text) return w.x0 > date.x1 - 2 && w.x1 < firstMoney + 4; const a = Math.min(text.x0 - 6, (text.x0 + left(text)) / 2 + 2), b = right(text); return w.x0 >= a - 1 && w.x0 < b - 2 }
  // a number is money when it has decimals or commas and stands where the amounts do; a whole number only right under an amount's heading
  const after = text && text.x0 > Math.max(...moneys.map((c) => c.x0)), under = (w) => moneys.some((c) => c.kind !== 'mark' && w.x1 > c.x0 - 12 && w.x0 < c.x1 + 12), isMoney = (w) => w.x1 > firstMoney - 30 && !(after && w.x0 > text.x0 - 5) && !!(amountOf(w.t) || (under(w) && !inText(w) && amountOf(w.t, true)))
  const out = []; let loose = [], done = false
  for (const l of t.lines) {
    if (done) break
    const s = l.t; if (FOOT.test(s)) continue
    let lead = l.w.findIndex((w, i) => w.x0 > date.x0 - 14 && w.x0 < date.x1 + 6 && !!dateAt(l.w, i)); if (lead < 0) lead = l.w.findIndex((_, i) => i < 3 && !!dateAt(l.w, i) && Math.abs(l.w[i].x0 - date.x0) < Math.max(46, (date.x1 - date.x0) * 1.4))
    const at = lead >= 0 ? dateAt(l.w, lead) : null, isDate = !!at, nums = l.w.filter((w, i) => !(at && i >= lead && i < lead + at.n) && isMoney(w))
    if (OPEN.test(s) || CLOSE.test(s)) { const a = nums.map((w) => amountOf(w.t, true)); if (a.length && !(isDate && nums.length > 1 && !/b\/f|opening|brought/i.test(s))) { out.push({ open: OPEN.test(s), close: !OPEN.test(s), v: a[a.length - 1], y: l.y }); loose = []; continue } if (!isDate) continue }
    if (END.test(s) && !isDate) { if (out.length) done = true; continue }
    if (TOTAL.test(s) && !isDate) { loose = []; continue }
    if (!isDate && new Set(cells(l).map((c) => columnKind(c.t)).filter(Boolean)).size > 2) continue   // the heading again
    if (isDate) { const used = lead + at.n, second = dateAt(l.w, used), skip = second && (col('vdate') || l.w[used].x0 < (text ? text.x0 : 1e9) - 4) ? second.n : 0, v0 = col('vdate'), vi = v0 ? l.w.findIndex((w, i) => (i < lead || i >= used + skip) && w.x0 > v0.x0 - 12 && w.x0 < v0.x1 + 4 && !!dateAt(l.w, i)) : -1, vn = vi >= 0 ? dateAt(l.w, vi).n : 0, rest = l.w.filter((_, i) => !(i >= lead && i < used + skip) && !(i >= vi && i < vi + vn))
      out.push({ d: at.d, y: l.y, h: l.h, page: t.p, nums, words: rest.filter((w) => !nums.includes(w)), lines: [], before: loose, l }); loose = []; continue }
    const last = out[out.length - 1], e = { y: l.y, w: l.w, nums, s }
    if (last?.lines && !(l.w[0].x0 < (text?.x0 ?? 0) - 14 && l.w.length > 7)) last.lines.push(e); else if (!last?.lines) loose.push(e)
  }
  const rows = out.filter((r) => r.d)
  // the lines between two dates: below (the usual), or shared out when each entry sits in the middle of its text
  if (mid) { let above = rows[0]?.before || []; for (let i = 0; i < rows.length; i++) { const r = rows[i], n = rows[i + 1], between = r.lines; let k = between.length
      if (n) { const ys = [r.y, ...between.map((x) => x.y), n.y]; let g = 0, where = -1; for (let j = 0; j < ys.length - 1; j++) if (ys[j + 1] - ys[j] > g + 0.6) { g = ys[j + 1] - ys[j]; where = j } const even = ys.slice(1).every((y, j) => Math.abs(y - ys[j] - g) < 1.2); k = even || where < 0 ? Math.min(between.length, Math.max(above.length, between.length ? Math.floor(between.length / 2) : 0) && above.length) : where } else k = Math.min(between.length, above.length + 1)
      r.up = above; above = between.slice(k); r.lines = between.slice(0, k) } } else for (const r of rows) r.up = []
  for (const r of rows) {
    if (!r.nums.length) { const x = r.lines.find((q) => q.nums.length); if (x) { r.nums = x.nums; x.used = true } else { const u = [...r.up].reverse().find((q) => q.nums.length); if (u) { r.nums = u.nums; u.used = true } } }
    const words = [...r.up.flatMap((q) => q.w.filter((w) => !q.nums.includes(w))), ...r.words, ...r.lines.flatMap((q) => q.w.filter((w) => !(q.used && q.nums.includes(w))))], tx = words.filter(inText)
    r.y2 = r.lines.map((q) => /^(20\d\d)(?: (20\d\d))?\b/.exec(q.s)?.[1]).find(Boolean)
    r.text = (tx.length ? tx : words.filter((w) => w.x0 > date.x1 && !amountOf(w.t))).map((w) => w.t).filter((t) => !/^[-–.|]$/.test(t)).join(' ').replace(/^(20\d\d )+/, '').replace(/^(\d{9,}) (?=.*\1)/, '').replace(/ (inr|rs\.?) [\d,]+\.\d\d$/i, '').replace(/\s+/g, ' ').trim(); r.ref = words.filter((w) => !inText(w) && /\d{5,}/.test(w.t)).map((w) => w.t)[0] || ''
    r.mark = (w) => { const q = [...(r.l?.w || []), ...r.lines.flatMap((z) => z.w)], i = q.indexOf(w), n = q[i + 1]; return n && /^(cr|dr|c|d)\.?$/i.test(n.t) && n.x0 - w.x1 < 40 ? (/^c/i.test(n.t) ? 'cr' : 'dr') : '' }
  }
  return { rows, opens: out.filter((r) => r.open).map((r) => r.v), closes: out.filter((r) => r.close).map((r) => r.v) }
}

const signed = (a, mark) => (a.mark === 'dr' || mark === 'dr' ? -a.v : a.v)
/** an account: each entry's amount and balance under one way of naming the columns, and how many lines of it add up */
function prove(rows, of, opening, card) {
  const list = rows.map((r) => { const g = (k) => r.nums.filter((w) => of.get(w) === k), val = (w) => amountOf(w.t, true), one = (k) => g(k).map((w) => ({ a: val(w), w })).find((x) => x.a && x.a.v > 0), b = g('bal').map((w) => ({ a: val(w), w }))[0], o = one('out'), i = one('in'), m = one('amt')
    const mark = m && (m.a.mark || r.mark(m.w)), x = o && !i ? -o.a.v : i && !o ? i.a.v : m ? (mark === 'cr' || m.a.sign > 0 ? m.a.v : mark === 'dr' || m.a.sign < 0 ? -m.a.v : 0) : 0
    return { r, text: r.text, amount: x, size: o && !i ? o.a.v : i && !o ? i.a.v : m ? m.a.v : 0, balance: b ? signed(b.a, r.mark(b.w)) * (b.a.sign < 0 ? -1 : 1) : null, others: r.nums.map(val).filter((a) => a && a.v > 0).map((a) => a.v) } })
  return card ? { list, good: 0, of: 0, off: [] } : chain(list, opening)
}
/** each balance must be the one before it with the entry's amount; it also says which way an amount went when the columns do not. list:
 *  [{ amount, size, balance, others, text }]. A list with the newest entry first is turned. off: the ones that do not add up */
export function chain(list, opening) {
  const walk = (l, start) => { let prev = start, good = 0, sum = 0, off = []; const out = []
    for (const [i, e] of l.entries()) { let { amount, size } = e
      if (e.balance == null) { sum += amount; out.push({ ...e, amount }); continue }
      if (prev != null) { const d = e.balance - prev - sum, hit = [size, ...e.others].find((v) => v && same(v, Math.abs(d))); if (hit != null) { amount = d > 0 ? hit : -hit; good++ } else if (same(d, 0) && !size) good++; else if (amount && same(e.balance - amount, prev + sum)) good++; else off.push(i) } else if (!amount) { const v = size || e.others.filter((x) => !same(x, Math.abs(e.balance))).pop() || 0; amount = COMES.test(e.text) ? v : -v }
      prev = e.balance; sum = 0; out.push({ ...e, amount }) }
    return { out, good, off, first: l[0] } }
  const asc = walk(list, opening), down = walk([...list].reverse(), null), best = down.good > asc.good + 1 ? down : asc
  // the first line has nothing before it: without an opening balance it is taken by its column
  return { list: best.out, good: best.good, of: best.out.filter((e) => e.balance != null).length - (best === asc && opening != null ? 0 : 1), off: best.off, turned: best === down }
}

const allDates = (pages) => pages.flatMap((ls) => ls.flatMap((l) => l.w.map((_, i) => dateAt(l.w, i)).filter((x) => x?.d.y).map((x) => x.d)))
/** the year of a date printed without one: the last time that day came, up to the statement's own newest date */
function yearFor(d, newest) { if (!newest) { const t = new Date(); newest = { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() } } return d.m > newest.m || (d.m === newest.m && d.d > newest.d) ? newest.y - 1 : newest.y }

/** numbers beside or under a label: "Opening Balance 1,000.00", or a row of labels with their numbers on the next line */
function labelled(pages, re) {
  for (const ls of pages) for (let i = 0; i < ls.length; i++) { const m = re.exec(ls[i].t); if (!m) continue
    const at = ls[i].t.slice(0, m.index).split(' ').length - 1, w = ls[i].w, x = w[Math.max(0, at)]?.x0 ?? 0, x1 = w[Math.min(w.length - 1, at + m[0].split(' ').length - 1)]?.x1 ?? x, near = w.slice(at).map((q, k) => ({ q, a: amountOf(q.t), k })).find((q) => q.a && q.k < 9); if (near) return near.a.v * (near.a.sign < 0 || near.a.mark === 'dr' ? -1 : 1)
    for (const n of ls.slice(i + 1, i + 4)) { const c = n.w.map((q) => ({ q, a: amountOf(q.t) })).filter((q) => q.a).map((q) => ({ ...q, far: Math.min(Math.abs(q.q.x0 - x), Math.abs(q.q.x1 - x1), Math.abs((q.q.x0 + q.q.x1) / 2 - (x + x1) / 2)) })).sort((a, b) => a.far - b.far)[0]; if (c && c.far < 40) return c.a.v * (c.a.sign < 0 || c.a.mark === 'dr' ? -1 : 1) } }
  return null
}

/** a statement with no heading we know, or a card's: each line that starts with a date and has an amount. under: the date is below its shop (slice, OneCard) */
function plainLines(pages, under) {
  const rows = []; let side = 0, stop = false
  for (const [p, ls] of pages.entries()) for (let i = 0; i < ls.length; i++) {
    const l = ls[i]; if (stop && /^(date|txn|transaction)/i.test(l.t)) stop = false
    if (END.test(l.t) && rows.length) stop = true
    const lead = l.w.findIndex((w, k) => k < 3 && !!dateAt(l.w, k)), at = lead >= 0 && l.w.slice(0, lead).every((w) => /^[#\d.)]{1,5}$/.test(w.t)) ? dateAt(l.w, lead) : null, money = (q) => q.w.map((w, k) => ({ w, k, a: amountOf(w.t) || (/^(rs\.?|₹|inr|c|r|`)$/i.test(q.w[k - 1]?.t || '') || /^(rs\.?|₹|inr)/i.test(w.t) ? amountOf(w.t, true) : null) })).filter((x) => x.a)
    if (!at) { if (l.t.length > 48 || /balance|\bdue\b/i.test(l.t)) continue; if (/payments?,? (& |and )?(other )?(credits|refunds)|credits? (& |and )?(payments|refunds)|^refunds|^cashback$|^repayments?$/i.test(l.t) && !money(l).length) side = 1; else if (/purchases|other debits|^spends$|^emis?$|cash advance|fees (& |and )charges/i.test(l.t) && !money(l).length) side = -1; continue }
    if (stop) continue
    let m = money(l).filter((x) => x.k >= lead + at.n), text = l, extra = []
    if (!m.length && under) for (let k = i - 1; k >= Math.max(0, i - 3); k--) { const q = money(ls[k]); if (q.length && !dateAt(ls[k].w, 0)) { m = q; text = ls[k]; break } }
    if (!m.length) { const n = ls[i + 1], q = n && !dateAt(n.w, 0) && n.y - l.y < 2.2 * l.h ? money(n) : []; if (q.length && !under) { m = q; extra = n.w.slice(0, q[0].k) } }
    if (!m.length) continue
    const pick = m.length > 1 && /cashback/i.test(ls.slice(0, i).map((q) => q.t).join(' ')) && m[m.length - 1].a.v < m[0].a.v ? m[m.length - 2] : m[m.length - 1], after = text.w[pick.k + 1]?.t || '', before = text.w[pick.k - 1]?.t || '', line = text.w.slice(text === l ? lead + at.n : 0, pick.k).filter((w) => !/^(rs\.?|₹|inr|`|\||\+|-)$/i.test(w.t))
    const words = [...line, ...extra].map((w) => w.t).filter((t, k, o) => !(k === o.length - 1 && /^(c|r)$/i.test(t)) && !(k === 0 && /^\d{1,2}:\d{2}(:\d{2})?$/.test(t))), tx = words.join(' ').replace(/^\|? ?\d{1,2}:\d{2} ?(am|pm)? /i, '').replace(/ \+ ?\d*$/, '').trim()
    const low = ls[i + 1], below = text === l && low && low.y - l.y < 2 * l.h && low.w.length < 3 && /^cr\.?$/i.test(low.w[low.w.length - 1].t) ? 'cr' : '', mark = pick.a.mark || (/^(cr|dr|c|d)\.?$/i.test(after) ? (/^c/i.test(after) ? 'cr' : 'dr') : below), plus = pick.a.sign > 0 || before === '+' || (/^(c|r|₹|rs\.?)$/i.test(before) && text.w[pick.k - 2]?.t === '+'), minus = pick.a.sign < 0 || before === '-'
    rows.push({ d: at.d, text: tx, page: p, size: pick.a.v, sure: mark === 'cr' || plus ? 1 : mark === 'dr' ? -1 : minus ? 2 : 0, side, others: m.map((x) => x.a.v) })
  }
  // a minus on a card means money back when the others have none
  return rows.filter((r) => r.size > 0 && r.text && !OPEN.test(r.text) && !/total (amount|payment) due|minimum/i.test(r.text)).map((r) => ({ ...r, amount: r.size * (r.sure === 2 ? 1 : r.sure || r.side || (CREDIT.test(r.text) ? 1 : -1)) }))
}

/** a card's totals: what was spent and what was paid (or came back) are printed on it, alone or as last bill + spent − paid = this bill */
function proveCard(rows, pages) {
  const out = paise(rows.filter((r) => r.amount < 0).reduce((s, r) => s - r.amount, 0)), back = paise(rows.filter((r) => r.amount > 0).reduce((s, r) => s + r.amount, 0)), own = new Map(); for (const r of rows) own.set(paise(Math.abs(r.amount)), (own.get(paise(Math.abs(r.amount))) || 0) + 1)
  const all = []; for (const ls of pages) for (const l of ls) for (const [k, w] of l.w.entries()) { const a = amountOf(w.t) || (/^(rs\.?|₹|inr)$/i.test(l.w[k - 1]?.t || '') ? amountOf(w.t, true) : null); if (a) all.push(paise(a.v)) }
  const left = new Map(); for (const v of all) left.set(v, (left.get(v) || 0) + 1); for (const [v, n] of own) left.set(v, (left.get(v) || 0) - n); const printed = [...left].filter(([v, n]) => n > 0 && v > 0).map(([v]) => v), has = (v) => printed.some((x) => Math.abs(x - v) <= 1), pair = (v) => has(v) || printed.some((x) => x < v && has(v - x))
  const due = [/total (amount|payment) due|total dues?|net outstanding/i].map((re) => labelled(pages, re)).find((v) => v != null), prev = [/previous (balance|statement dues)|opening balance|last (statement|bill)( balance)?|previous dues/i].map((re) => labelled(pages, re)).find((v) => v != null)
  if (due != null && prev != null && Math.abs(paise(prev) + out - back - paise(due)) <= 100) return { ok: true, how: 'bill' }
  // one of the two has to be printed as it is; the other may be two printed numbers (purchases, and fees). Nothing paid: then what was spent has to be there itself
  const a = has(out), b = has(back); return { ok: rows.length > 0 && ((a && (back === 0 || b || pair(back))) || (b && back > 0 && pair(out))), how: 'totals', spent: a, paid: b }
}

export function readStatement(raw) {
  const pages = raw.map((p) => linesFrom(p.words)), text = pages.map((ls) => ls.map((l) => l.t).join('\n')).join('\n'), ts = tables(pages)
  const top = (ts[0] && ts[0].above.length > 1 ? ts[0].above.map((l) => l.t).join('\n') : pages[0]?.slice(0, 24).map((l) => l.t).join('\n') || ''), foot = pages.map((ls) => ls.slice(-4).map((l) => l.t).join('\n')).join('\n'), card = isCardText(`${top}\n${text.slice(0, 3000)}`), bank = bankOf(top) || bankOf(foot) || bankOf(text)
  const base = { kind: card ? 'card' : 'account', bank: bank?.name || '', short: bank?.short || '', last4: lastFour(`${top}\n${text.slice(0, 4000)}`, card), head: top.slice(0, 2500) }, found = allDates(pages).sort((a, b) => a.y - b.y || a.m - b.m || a.d - b.d)
  if (!text.trim()) return { ...base, rows: [], proof: { ok: false }, why: 'scan' }

  const tries = []
  if (ts.length) for (const mid of [false, true]) {
    const parts = ts.map((t) => ({ t, ...entries(t, mid) })), rows = parts.flatMap((p) => p.rows).filter((r) => r.nums.length); if (!rows.length) continue
    const has = (k) => ts[0].cols.some((c) => c.kind === k), opening = parts.flatMap((p) => p.opens)[0], start = opening ? signed(opening) : labelled(pages, /opening balance|balance b\/?f|brought forward/i), isCard = card && !has('bal')
    let ways = moneyColumns(ts[0], rows); if (!has('bal') && !isCard && !has('out')) ways = [...ways]
    for (const of of ways) for (const o of start != null && !isCard ? [start, null] : [null]) { const r = prove(rows, of, o, isCard); tries.push({ ...r, mid, rowsN: rows.length, opening: o, isCard, loose: rows.reduce((n, x) => n + (x.text ? 0 : 1), 0) }) }
    // the numbers alone: the last one on a line is the balance, whatever the heading says (SBI YONO prints only "Balance")
    if (!isCard) { const of = new Map(); for (const r of rows) { const w = [...r.nums].sort((a, b) => a.x0 - b.x0); w.forEach((x, i) => of.set(x, i === w.length - 1 ? 'bal' : 'amt')) } tries.push({ ...prove(rows, of, start, false), mid, rowsN: rows.length, opening: start, blind: true, loose: 0 }) }
  }
  const acct = tries.filter((t) => !t.isCard && t.of > 0).sort((a, b) => b.good / Math.max(1, b.of) * b.rowsN - a.good / Math.max(1, a.of) * a.rowsN || a.loose - b.loose || (a.blind ? 1 : 0) - (b.blind ? 1 : 0))[0], mids = acct && tries.filter((t) => !t.isCard && t.mid && t.good === acct.good && t.rowsN === acct.rowsN && !t.blind)[0]
  const newest = found[found.length - 1], make = (r, amount, balance) => { const d = r.d, y = d.y || Number(r.y2) || yearFor(d, newest); return { date: iso(d, y), text: r.text, ref: r.ref || '', amount, balance } }

  if (!card || (acct && acct.good >= 3 && acct.good >= 0.8 * acct.of)) {
    if (acct && acct.good > 0) {
      const pick = mids && above(ts) ? mids : acct, rows = pick.list.filter((e) => e.amount).map((e) => make(e.r, e.amount, e.balance)), bal = rows.filter((r) => r.balance != null), off = pick.off.map((i) => pick.list[i]).filter((e) => e.amount).map((e) => rows.findIndex((r) => r.balance === e.balance && r.text === e.r.text)).filter((i) => i >= 0), b0 = bal[0]
      const opening = pick.opening ?? (b0 ? (paise(b0.balance) - paise(b0.amount)) / 100 : null), closing = bal.length ? bal[bal.length - 1].balance : null, said = labelled(pages, /closing balance|balance c\/?f|carried forward/i)
      return { ...base, kind: 'account', from: rows[0]?.date, to: rows[rows.length - 1]?.date, opening, closing, rows, proof: { ok: pick.good === pick.of, how: 'balance', good: pick.good, of: pick.of, off, end: said == null || closing == null ? null : same(Math.abs(said), Math.abs(closing)) } }
    }
  }
  // a card, or a table without a balance
  const ways = [...tries.filter((t) => t.isCard).slice(0, 2).map((t) => t.list.filter((e) => e.size).map((e) => ({ ...e.r, size: e.size, amount: e.amount || (CREDIT.test(e.r.text) ? e.size : -e.size) }))), plainLines(pages, false), plainLines(pages, true)].filter((l) => l.length).map((l) => ({ l, p: proveCard(l, pages) })).sort((a, b) => (b.p.ok ? 1 : 0) - (a.p.ok ? 1 : 0) || b.l.length - a.l.length || a.l.filter((r) => !r.text).length - b.l.filter((r) => !r.text).length)
  if (!ways.length) return { ...base, rows: [], proof: { ok: false }, why: 'table' }
  const rows = ways[0].l.map((r) => make(r, r.amount, null)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  return { ...base, from: rows[0].date, to: rows[rows.length - 1].date, opening: null, closing: null, rows, proof: { ...ways[0].p, good: ways[0].p.ok ? rows.length : 0, of: rows.length, off: [] } }
}
/** is there text between a table's heading and its first date? Then entries sit in the middle of their text */
function above(ts) { let yes = 0, n = 0; for (const t of ts) { const date = t.cols.find((c) => c.kind === 'date'), i = t.lines.findIndex((l) => !OPEN.test(l.t) && l.w.slice(0, 3).some((_, k) => { const d = dateAt(l.w, k); return d && Math.abs(l.w[k].x0 - date.x0) < 60 })); if (i < 0) continue; n++; const b = t.lines.slice(0, i).filter((l) => !OPEN.test(l.t) && !FOOT.test(l.t) && new Set(cells(l).map((c) => columnKind(c.t)).filter(Boolean)).size < 2); if (b.length) yes++ } return n > 0 && yes / n >= 0.5 }
