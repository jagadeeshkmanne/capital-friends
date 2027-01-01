// The report as a PDF: A4, white paper, coloured headings, borders and charts, so it prints well in colour and is still
// clear in black and white. Compact: small margins, one line a row, two small charts beside each other. The rows come from
// reportTables.js. jsPDF and the two small fonts (Inter, SIL Open Font License) load only when a PDF is asked for.
import f400 from '../assets/report/report-400.ttf?url'
import f600 from '../assets/report/report-600.ttf?url'

const INK = [22, 32, 54], GREY = [96, 108, 128], LINE = [206, 214, 226], GREEN = [0, 122, 92], SOFT = [232, 246, 241], RED = [190, 30, 60], HEAD = [15, 95, 78], STRIPE = [247, 249, 252]
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const W = 210, H = 297, M = 9, IN = W - 2 * M, FOOT = 9
const rgb = (hex) => { const h = String(hex || '#94a3b8').replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) }
const tint = (c, k = 0.1) => c.map((v) => Math.round(255 - (255 - v) * k))
const inr = (n) => Math.round(Math.abs(n)).toLocaleString('en-IN')
export const dayText = (d) => `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`

/** a cell's words: { t, neg } */
function show(v, k) {
  if (v == null || v === '' || (typeof v === 'number' && !Number.isFinite(v))) return { t: k === 'text' || v === '' ? '' : '–', dim: true }
  if (k === 'text') return { t: String(v) }
  if (k === 'date') return { t: dayText(v) }
  if (k === 'month') return { t: `${MON[v.getMonth()]} ${v.getFullYear()}` }
  const s = v < 0 ? '−' : ''
  if (k === 'pct') return { t: v === 100 ? '100%' : `${s}${Math.abs(v).toFixed(1)}%`, neg: v < 0 }
  if (k === 'pct0') return { t: v > 0 && v < 0.5 ? '<1%' : `${Math.round(v)}%` }
  if (k === 'pct2') return { t: `${v.toFixed(2).replace(/\.?0+$/, '')}%` }
  if (k === 'rate') return { t: `${s}${Math.abs(v * 100).toFixed(1)}%`, neg: v < 0 }
  if (k === 'num') return { t: v.toLocaleString('en-IN', { maximumFractionDigits: 3 }) }
  if (k === 'num2') return { t: v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
  return { t: `${s}${inr(v)}`, neg: v < 0 }
}

async function bytes(url) { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return new Uint8Array(await r.arrayBuffer()) }
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s) }
/** the fonts and the logo, as text jsPDF takes (a test hands them in) */
export async function pdfFiles(logo = `${import.meta.env.BASE_URL}logo-mark.png`) {
  const [a, b, l] = await Promise.all([bytes(f400), bytes(f600), bytes(logo).catch(() => null)])
  return { regular: b64(a), bold: b64(b), logo: l && b64(l) }
}

/** tables: reportTables(); head: { title, who, what }; top: [[label, rupees, tone]] and mix: [{ name, color, value }] for the first lines */
export async function reportPdf({ tables, head, top = [], mix = [], now = new Date(), files }) {
  const { jsPDF } = await import('jspdf'), F = files || await pdfFiles(), doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  doc.addFileToVFS('r.ttf', F.regular); doc.addFont('r.ttf', 'Inter', 'normal'); doc.addFileToVFS('b.ttf', F.bold); doc.addFont('b.ttf', 'Inter', 'bold')
  doc.setProperties({ title: `${head.title} · ${dayText(now)}`, creator: 'Capital Friends' }); doc.setLineWidth(0.15)
  let y = M
  const font = (size, bold, c = INK) => { doc.setFont('Inter', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...c) }
  const width = (t) => doc.getTextWidth(t)
  const fit = (t, w) => { if (width(t) <= w) return t; let a = 0, b = t.length; while (a < b) { const m = (a + b + 1) >> 1; if (width(`${t.slice(0, m).trimEnd()}…`) <= w) a = m; else b = m - 1 } return a ? `${t.slice(0, a).trimEnd()}…` : '' }
  const text = (t, x, yy, align = 'left') => doc.text(t, x, yy, { align, baseline: 'middle' })
  const box = (x, yy, w, h, c) => { doc.setFillColor(...c); doc.rect(x, yy, w, h, 'F') }
  const line = (x1, y1, x2, y2, c = LINE, w = 0.15) => { doc.setDrawColor(...c); doc.setLineWidth(w); doc.line(x1, y1, x2, y2) }
  const page = () => { doc.addPage(); y = M }, room = (h) => { if (y + h > H - FOOT - 2) { page(); return true } return false }

  // ── the heading: the logo, what this is and for whom ──
  if (F.logo) doc.addImage(F.logo, 'PNG', M, y, 14.7, 7)
  font(11, true, GREEN); text('Capital Friends', M + 17, y + 2.3); font(7.4, false, GREY); text('capitalfriends.in', M + 17, y + 6)
  font(12.5, true); text(head.title, W - M, y + 2.2, 'right'); font(7.8, false, GREY); text(fit([head.who, head.what, dayText(now)].filter(Boolean).join('  ·  '), 128), W - M, y + 6.3, 'right')
  y += 9; box(M, y, IN, 0.7, GREEN); y += 3
  if (top.length) {
    const w = top.length > 3 ? 33.5 : 38, h = 11.5
    top.forEach(([l, v, tone], i) => { const x = M + i * (w + 2); box(x, y, w, h, i ? STRIPE : SOFT); box(x, y, 0.9, h, tone === 'red' ? RED : i ? [96, 130, 200] : GREEN); font(7.2, false, GREY); text(l, x + 3, y + 3.3); font(i ? 10 : 11.5, true, tone === 'red' || v < 0 ? RED : i && tone !== 'sign' ? INK : GREEN); text(`${v < 0 ? '−' : tone === 'sign' ? '+' : ''}₹${inr(v)}`, x + 3, y + 8) })
    const x0 = M + top.length * (w + 2) + 1, bw = W - M - x0, all = mix.reduce((s, m) => s + m.value, 0)
    if (all > 0 && bw > 40) {
      let x = x0; mix.forEach((m) => { const ww = (m.value / all) * bw; box(x, y + 0.6, Math.max(ww - 0.25, 0.15), 3.6, rgb(m.color)); x += ww })
      x = x0; let ly = y + 7; font(7, false); for (const m of mix) { const s = `${m.name} ${Math.round((m.value / all) * 100)}%`, ww = width(s) + 6; if (x + ww > W - M + 2) { x = x0; ly += 3.6; if (ly > y + 11.2) break } box(x, ly - 0.95, 1.9, 1.9, rgb(m.color)); font(7, false); text(s, x + 2.8, ly); x += ww }
    }
    y += h + 3
  }

  // ── a table: its heading again on the next page, a border round every cell ──
  const table = (t, x = M, w = IN, at = null) => {
    if (at != null) y = at
    const all = t.cols.reduce((s, c) => s + c.w, 0), cw = t.cols.map((c) => (c.w / all) * w), cx = cw.map((_, i) => x + cw.slice(0, i).reduce((a, b) => a + b, 0)), big = t.cols.length > 8 ? 7.1 : 7.7, R = 5
    let from = y
    const frame = () => { doc.setDrawColor(...LINE); doc.setLineWidth(0.15); doc.rect(x, from, w, y - from); cx.slice(1).forEach((v) => line(v, from, v, y)) }
    const heads = () => { from = y; box(x, y, w, R + 0.3, HEAD); font(big - 0.2, true, [255, 255, 255]); t.cols.forEach((c, i) => { const left = c.k === 'text' || (c.k === 'date' && i === 0), s = fit(c.k === 'rs' && !/₹/.test(c.t) ? c.t : c.t, cw[i] - 2.2); text(s, left ? cx[i] + 1.4 : cx[i] + cw[i] - 1.4, y + (R + 0.3) / 2, left ? 'left' : 'right') }); y += R + 0.3 }
    heads()
    t.rows.forEach((row, n) => {
      const h = row.kind === 'net' ? R + 0.9 : row.kind === 'group' ? R + 0.4 : row.kind === 'item' ? R - 0.35 : R
      const next = row.kind === 'group' || (t.rows[n + 1]?.kind === 'net' && row.kind !== 'item') ? h + R : h   // a group is not left alone at the foot of a page
      if (y + next > H - FOOT - 2) { frame(); page(); heads() }
      const strong = row.kind === 'net' || row.kind === 'total' || row.kind === 'group', c = rgb(row.color)
      if (row.kind === 'net') box(x, y, w, h, SOFT); else if (row.kind === 'total') box(x, y, w, h, [238, 242, 248]); else if (row.kind === 'group') box(x, y, w, h, tint(row.color ? c : [96, 130, 200], 0.14)); else if (row.kind === 'head') box(x, y, w, h, [250, 232, 236]); else if (n % 2) box(x, y, w, h, STRIPE)
      if (row.kind === 'net') line(x, y, x + w, y, GREEN, 0.45); else line(x, y, x + w, y)
      if (row.kind === 'head') { font(big, true, RED); text(row.cells[0], x + 1.4, y + h / 2); y += h; return }
      row.cells.forEach((v, i) => {
        const k = t.cols[i].k, s = v == null && (t.dashless || (strong && row.kind !== 'group')) ? { t: '' } : show(v, k), left = k === 'text' || (k === 'date' && i === 0), pad = i === 0 && row.kind === 'item' ? 3.6 : 1.4; let lx = cx[i] + pad
        const last = t.last === i, sz = row.kind === 'item' ? big - 0.25 : row.kind === 'net' ? big + 0.4 : big
        if (i === 0 && row.color && k === 'text') { const d = row.kind === 'item' ? 1.2 : 1.9; box(lx, y + (h - d) / 2, d, d, c); lx += d + 1.2 }
        const sign = (k === 'rs' && /profit|unrealised|booked/i.test(t.cols[i].t)) || k === 'pct' && t.cols[i].t === '%'
        font(sz, strong || last || (i === 0 && row.kind === 'row' && !t.plainFirst), s.dim ? [150, 160, 175] : s.neg ? RED : sign && v > 0 ? GREEN : row.kind === 'net' && last ? GREEN : INK)
        const space = cx[i] + cw[i] - lx - 1.2, str = left ? fit(s.t, space) : s.t
        if (!left && width(str) > cw[i] - 1.8) doc.setFontSize(sz * ((cw[i] - 1.8) / width(str)))
        text(str, left ? lx : cx[i] + cw[i] - 1.4, y + h / 2 + 0.1, left ? 'left' : 'right')
        if (i === 0 && row.sub && left) { const used = width(str) + 1.6; if (space - used > 8) { font(sz - 0.7, false, GREY); text(fit(row.sub, space - used), lx + used, y + h / 2 + 0.15) } }
      })
      y += h
    })
    frame()
  }
  const cut = (r) => r.filter((c) => c.pct >= 0.3)
  // the band over a person's (or a type's) tables: the name in large, its figures at the right, all in its own colour
  const band = (t) => {
    const c = rgb(t.color), h = 10.5; box(M, y, IN, h, tint(c, 0.15)); box(M, y, 1.8, h, c); font(13, true); text(fit(t.title, 62), M + 5, y + h / 2 + 0.1); let x = W - M - 3
    for (const [l, v, tone] of [...t.figures].reverse()) { const big = tone === 'big', s = `${v < 0 ? '−' : tone === 'sign' ? '+' : ''}₹${inr(v)}`; font(big ? 11.5 : 9, true, tone === 'red' || v < 0 ? RED : tone === 'sign' ? GREEN : INK); const ww = width(s); text(s, x, y + 7.1, 'right'); font(6.9, false, GREY); text(l, x, y + 2.9, 'right'); x -= Math.max(ww, width(l)) + 6 }
    y += h + 2.6
  }
  const title = (t, x = M, w = IN) => { if (t.inBand) { if (t.bare) return; font(9.2, true); box(x, y + 1, 2, 2, rgb(t.color)); text(t.title, x + 3.6, y + 2.2); if (t.sum) text(`₹${inr(t.sum)}`, x + w - 1.4, y + 2.2, 'right'); y += 5; return } font(10, true); box(x, y + 0.5, 1.1, 4, GREEN); text(t.title, x + 2.8, y + 2.6); const ww = width(t.title); if (t.note) { font(7.4, false, GREY); text(fit(t.note, w - ww - 8), x + 2.8 + ww + 2.6, y + 2.8) } y += 6.2 }
  // a ring in wedges of small steps; the table beside it says what each colour is
  const ring = (t, x, yy) => {
    const R1 = 11.5, R0 = 6.9, cx = x + R1 + 0.5, cy = yy + R1 + 0.5, all = t.sum || 1; let a = -Math.PI / 2
    for (const c of cut(t.ring)) { const to = a + (c.value / all) * 2 * Math.PI, n = Math.max(2, Math.ceil((to - a) / 0.09)), pts = []; for (let i = 0; i <= n; i++) { const q = a + ((to - a) * i) / n; pts.push([cx + R1 * Math.cos(q), cy + R1 * Math.sin(q)]) } for (let i = n; i >= 0; i--) { const q = a + ((to - a) * i) / n; pts.push([cx + R0 * Math.cos(q), cy + R0 * Math.sin(q)]) }
      doc.setFillColor(...rgb(c.color)); doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.3); doc.lines(pts.slice(1).map((p, i) => [p[0] - pts[i][0], p[1] - pts[i][1]]), pts[0][0], pts[0][1], [1, 1], 'FD', true); a = to }
    return 2 * R1 + 2.5
  }

  // a table with a ring: the ring, and the table beside it
  const beside = (t, x, w) => { const at = y, g = t.ring ? 27 : 0; if (g) ring(t, x, at); table(t, x + g, w - g, at); y = Math.max(y, g ? at + 24.5 : 0) }
  // narrow parts (one person's statement, allocation, market cap) go beside each other; the others take the whole width
  const left = [...tables], tall = (z) => 6.2 + Math.max(z.rows.length * 5 + 7, z.ring ? 25 : 0)
  while (left.length) {
    const t = left.shift(), k = t.narrow ? left.findIndex((z) => z.narrow) : -1
    if (t.band) { const n = left.findIndex((z) => !z.inBand), own = left.slice(0, n < 0 ? left.length : n).reduce((s, z) => s + tall(z) + 3, 15); room(own < 110 ? own : 60); band(t); continue }   // a small card is kept whole; a large one starts with room for its first lines
    if (k >= 0) {
      const u = left.splice(k, 1)[0], w = (IN - 5) / 2, ends = []; room(Math.max(tall(t), tall(u))); const at = y
      ;[t, u].forEach((z, n) => { const x = M + n * (w + 5); y = at; title({ ...z, note: '' }, x, w); beside(z, x, w); ends.push(y) }); y = Math.max(...ends) + 5; continue
    }
    room(tall(t) <= 45 ? tall(t) : 34); title(t); if (t.ring) beside(t, M, IN); else table(t)
    if (t.pair?.length) { y += 2.5; const w = (IN - 4) / 2; room(8 + Math.max(...t.pair.map((p) => p.rows.length)) * 5); const at = y, ends = t.pair.map((p, n) => { table(p, M + (t.pair.length > 1 ? n * (w + 4) : 0), t.pair.length > 1 ? w : IN, at); return y }); y = Math.max(...ends) }
    y += t.inBand ? (left[0]?.inBand ? 3 : 7) : 5
  }
  // ── a line at the foot of every page ──
  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) { doc.setPage(p); line(M, H - FOOT, W - M, H - FOOT); font(6.8, false, GREY); text('All amounts in ₹, from the details this family added. Not a statement from a bank or a fund house.', M, H - FOOT + 3.2)
    const no = `${p} of ${pages}`, by = 'Jagadeesh Manne', yy = H - FOOT + 3.2; text(no, W - M, yy, 'right'); let x = W - M - width(no) - 5; font(6.8, true); text(by, x, yy, 'right'); x -= width(by) + 0.9; font(6.8, false, GREY); text('Capital Friends, developed by', x, yy, 'right') }
  return doc
}
