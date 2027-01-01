import { describe, it, expect } from 'vitest'
import { colName, crc32, serial, xlsx } from './xlsx'
import { inflateRawSync } from 'node:zlib'

// reads the zip back: name -> text
function unzip(u8) {
  const v = new DataView(u8.buffer, u8.byteOffset), out = {}; let o = 0
  while (v.getUint32(o, true) === 0x04034b50) { const how = v.getUint16(o + 8, true), crc = v.getUint32(o + 14, true), size = v.getUint32(o + 18, true), full = v.getUint32(o + 22, true), n = v.getUint16(o + 26, true), name = new TextDecoder().decode(u8.subarray(o + 30, o + 30 + n)), body = u8.subarray(o + 30 + n, o + 30 + n + size), raw = how === 8 ? new Uint8Array(inflateRawSync(body)) : body; if (raw.length !== full || crc32(raw) !== crc) throw new Error(`${name} is damaged`); out[name] = new TextDecoder().decode(raw); o += 30 + n + size }
  return out
}
describe('an Excel file', () => {
  it('columns and days', () => { expect([colName(0), colName(25), colName(26), colName(701), colName(702)]).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA']); expect([serial(new Date(1900, 2, 1)), serial(new Date(2027, 0, 1))]).toEqual([61, 46388]); expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926) })
  it('text stays text, sums are formulas, names are safe', async () => {
    const f = unzip(await xlsx([{ name: 'A/B: long name that is more than thirty one letters', cols: [10, 12], rows: [[{ v: '=1+1' }, { v: 'R & D <x>' }], [{ v: 5, s: { b: true, fmt: '#,##0' } }, { v: 5, f: 'SUM(A2:A2)' }], [null, { v: new Date(2027, 0, 1), s: { fmt: 'dd mmm yyyy' } }]], freeze: { r: 1, c: 1 }, filter: 'A1:B2' }, { name: 'A/B: long name that is more than thirty one letters', rows: [[{ v: 'x' }]] }], { title: 'T', now: new Date(2027, 0, 1) })), s = f['xl/worksheets/sheet1.xml']
    expect(s).toContain('t="inlineStr"><is><t xml:space="preserve">=1+1</t>'); expect(s).toContain('R &amp; D &lt;x&gt;'); expect(s).toContain('<f>SUM(A2:A2)</f><v>5</v>'); expect(s).toContain('<v>46388</v>'); expect(s).toContain('topLeftCell="B2"'); expect(s).toContain('<autoFilter ref="A1:B2"/>')
    const names = [...f['xl/workbook.xml'].matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1]); expect(new Set(names).size).toBe(2); expect(names.every((n) => n.length <= 31 && !/[/:]/.test(n))).toBe(true); expect(Object.keys(f)).toContain('[Content_Types].xml')
  })
})
