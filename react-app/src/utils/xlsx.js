// Writes an Excel file (.xlsx) in the browser, with no library: a zip of small XML files. Enough for the reports: several
// sheets, bold and coloured cells, borders, rupees grouped the Indian way, dates, percentages, sums as formulas, column
// widths, a heading that stays in place, and filters. Text is always text: a name that starts with "=" is never a formula.
const enc = new TextEncoder()
const esc = (s) => String(s).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** 0 -> A, 27 -> AB */
export const colName = (i) => { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s }
/** the day Excel keeps: whole days since 30 Dec 1899 */
export const serial = (d) => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 864e5)

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } return t })()
export function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
async function deflate(u8) {
  if (typeof CompressionStream === 'undefined') return null
  try { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()) } catch { return null }
}
async function zip(files, when = new Date()) {
  const parts = [], dir = []; let at = 0
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1), day = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate()
  for (const [name, data] of files) {
    const raw = typeof data === 'string' ? enc.encode(data) : data, small = await deflate(raw), body = small && small.length < raw.length ? small : raw, n = enc.encode(name), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46)), sum = crc32(raw), how = body === raw ? 0 : 8
    h.setUint32(0, 0x04034b50, true); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true)
    for (const [v, o] of [[h, 4], [c, 6]]) { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x0800, true); v.setUint16(o + 4, how, true); v.setUint16(o + 6, time, true); v.setUint16(o + 8, day, true); v.setUint32(o + 10, sum, true); v.setUint32(o + 14, body.length, true); v.setUint32(o + 18, raw.length, true); v.setUint16(o + 22, n.length, true) }
    c.setUint32(42, at, true); parts.push(new Uint8Array(h.buffer), n, body); dir.push(new Uint8Array(c.buffer), n); at += 30 + n.length + body.length
  }
  const size = dir.reduce((s, x) => s + x.length, 0), end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true)
  const all = [...parts, ...dir, new Uint8Array(end.buffer)], out = new Uint8Array(all.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of all) { out.set(x, o); o += x.length } return out
}

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
/**
 * sheets: [{ name, cols: [width in characters], rows: [[cell]], heights: { row: points }, freeze: { r, c }, filter: 'A4:F30', merges: ['A1:F1'], lists: [{ at: 'B2:B300', of: ['one', 'two'] }], land }]
 * cell: null, or { v: text | number | Date, f: a formula without "=", s: { b, i, sz, color, fill, fmt, align, border, wrap, indent } }
 * Returns the file as bytes.
 */
export async function xlsx(sheets, { title = '', now = new Date() } = {}) {
  const fonts = ['<font><sz val="10"/><color rgb="FF16203A"/><name val="Calibri"/><family val="2"/></font>'], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'], borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'], fmts = [], xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'], seen = new Map()
  const idx = (list, xml) => { const i = list.indexOf(xml); return i >= 0 ? i : list.push(xml) - 1 }
  const style = (s) => {
    if (!s) return 0
    const key = JSON.stringify(s); if (seen.has(key)) return seen.get(key)
    const font = idx(fonts, `<font>${s.b ? '<b/>' : ''}${s.i ? '<i/>' : ''}<sz val="${s.sz || 10}"/><color rgb="FF${(s.color || '16203A').replace('#', '')}"/><name val="Calibri"/><family val="2"/></font>`)
    const fill = s.fill ? idx(fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${s.fill.replace('#', '')}"/><bgColor indexed="64"/></patternFill></fill>`) : 0
    const side = (n) => `<${n} style="thin"><color rgb="FFCDD6E3"/></${n}>`, border = s.border ? idx(borders, `<border>${['left', 'right', 'top', 'bottom'].map(side).join('')}<diagonal/></border>`) : 0
    const fmt = s.fmt ? 164 + idx(fmts, s.fmt) : 0, al = s.align || s.wrap || s.indent
    const xf = `<xf numFmtId="${fmt}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyFont="1"${fmt ? ' applyNumberFormat="1"' : ''}${fill ? ' applyFill="1"' : ''}${border ? ' applyBorder="1"' : ''}${al ? ' applyAlignment="1"' : ''}>${al ? `<alignment vertical="center"${s.align ? ` horizontal="${s.align}"` : ''}${s.indent ? ` indent="${s.indent}"` : ''}${s.wrap ? ' wrapText="1"' : ''}/>` : '<alignment vertical="center"/>'}</xf>`.replace(/(<xf[^>]*?)(>)<alignment vertical="center"\/>/, '$1 applyAlignment="1"$2<alignment vertical="center"/>')
    const i = xfs.push(xf) - 1; seen.set(key, i); return i
  }
  const names = new Set(), named = sheets.map((sh) => { const n = String(sh.name).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Sheet'; let m = n; for (let k = 2; names.has(m.toLowerCase()); k++) m = `${n.slice(0, 28)} ${k}`; names.add(m.toLowerCase()); return m })
  const cell = (c, r, i) => {
    if (c == null) return ''
    const ref = `${colName(i)}${r + 1}`, s = style(c.s), a = s ? ` s="${s}"` : '', v = c.v instanceof Date ? serial(c.v) : c.v
    if (c.f) return `<c r="${ref}"${a}><f>${esc(c.f)}</f>${typeof v === 'number' && Number.isFinite(v) ? `<v>${v}</v>` : ''}</c>`
    if (typeof v === 'number') return Number.isFinite(v) ? `<c r="${ref}"${a}><v>${v}</v></c>` : `<c r="${ref}"${a}/>`
    return v == null || v === '' ? `<c r="${ref}"${a}/>` : `<c r="${ref}"${a} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`
  }
  const body = sheets.map((sh, k) => {
    const n = Math.max(1, ...sh.rows.map((r) => r.length)), fr = sh.freeze, tl = fr && `${colName(fr.c || 0)}${(fr.r || 0) + 1}`, pane = fr ? `<pane${fr.c ? ` xSplit="${fr.c}"` : ''}${fr.r ? ` ySplit="${fr.r}"` : ''} topLeftCell="${tl}" activePane="${fr.c && fr.r ? 'bottomRight' : fr.r ? 'bottomLeft' : 'topRight'}" state="frozen"/>` : ''
    return `${X}<worksheet ${NS}><sheetPr><tabColor rgb="FF0F5F4E"/><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${colName(n - 1)}${Math.max(1, sh.rows.length)}"/><sheetViews><sheetView showGridLines="0"${k ? '' : ' tabSelected="1"'} workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="16"/>${sh.cols?.length ? `<cols>${sh.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : ''}<sheetData>${sh.rows.map((r, i) => { const h = sh.heights?.[i]; return `<row r="${i + 1}"${h ? ` ht="${h}" customHeight="1"` : ''}>${r.map((c, j) => cell(c, i, j)).join('')}</row>` }).join('')}</sheetData>${sh.filter ? `<autoFilter ref="${sh.filter}"/>` : ''}${sh.merges?.length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}${sh.lists?.length ? `<dataValidations count="${sh.lists.length}">${sh.lists.map((l) => `<dataValidation type="list" allowBlank="1" showErrorMessage="0" sqref="${l.at}"><formula1>"${esc(l.of.join(','))}"</formula1></dataValidation>`).join('')}</dataValidations>` : ''}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${sh.land ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/></worksheet>`
  })
  const filters = sheets.map((sh, i) => (sh.filter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${esc(named[i]).replace(/'/g, "''")}'!${sh.filter.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}</definedName>` : '')).join('')
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PR = 'http://schemas.openxmlformats.org/package/2006/relationships', CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml'
  return zip([
    ['[Content_Types].xml', `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${CT}.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="${CT}.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${PR}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
    ['docProps/core.xml', `${X}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dc:creator>Capital Friends</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now.toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`],
    ['xl/workbook.xml', `${X}<workbook ${NS} xmlns:r="${R}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${named.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${filters ? `<definedNames>${filters}</definedNames>` : ''}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${PR}">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${X}<styleSheet ${NS}>${fmts.length ? `<numFmts count="${fmts.length}">${fmts.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(f)}"/>`).join('')}</numFmts>` : ''}<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...body.map((b, i) => [`xl/worksheets/sheet${i + 1}.xml`, b]),
  ], now)
}
