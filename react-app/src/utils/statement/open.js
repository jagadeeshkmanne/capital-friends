// A bank's file → what is in it (read.js, sheets.js). PDF, Excel, CSV or a web page saved as ".xls": its first bytes say which, not its name.
// All of it on this device. Throws a Locked error when a password is needed, and says in plain words what else went wrong.
import { loadPdfJs } from '../cas/casPdf'
import { wordsFrom } from './parts.js'
import { readStatement } from './read.js'
import { gridsOf, readGrid } from './sheets.js'

export class Locked extends Error { constructor(wrong) { super(wrong ? 'That password does not open it.' : 'This file has a password.'); this.locked = true; this.wrong = wrong } }
const starts = (b, s, within = 1) => { for (let i = 0; i < within; i++) if ([...s].every((c, k) => b[i + k] === c.charCodeAt(0))) return true; return false }

async function pdfPages(bytes, typed, guessed) {
  const pdfjs = await loadPdfJs(), all = [...typed, ...guessed]; let at = 0, asked = false
  const task = pdfjs.getDocument({ data: bytes, isEvalSupported: false, verbosity: 0 })
  task.onPassword = (answer) => { asked = true; answer(at < all.length ? all[at++] : new Error('no more')) }
  let doc; try { doc = await task.promise } catch { try { await task.destroy() } catch { /* it is closed */ } throw asked ? new Locked(typed.length > 0) : new Error('This PDF could not be opened. Download it from your bank again.') }
  try {
    const pages = []
    for (let i = 1; i <= Math.min(doc.numPages, 200); i++) { const p = await doc.getPage(i), v = p.getViewport({ scale: 1 }), tc = await p.getTextContent(); pages.push({ w: v.width, h: v.height, words: wordsFrom(tc.items.map((it) => { const m = pdfjs.Util.transform(v.transform, it.transform); return { str: it.str, x: m[4], y: m[5], w: it.width, h: Math.hypot(m[2], m[3]) } })) }) }
    return { pages, password: asked ? all[at - 1] : '' }
  } finally { try { await doc.destroy() } catch { /* it is closed */ } }
}

/**
 * → { kind, bank, short, last4, from, to, opening, closing, rows, proof, why, head, password, grid }. passwords: typed by the person; tries: worth
 * trying first (passwords.js); pick: the columns the person showed (an Excel or CSV file whose columns have unknown names: why is 'columns', and grid has its rows).
 */
export async function openStatement(file, { passwords = [], tries = [], pick = null, now = new Date() } = {}) {
  if (file.size > 30e6) throw new Error('This file is too big for a statement.'); if (!file.size) throw new Error('This file is empty.')
  const b = new Uint8Array(await file.arrayBuffer())
  if (starts(b, '%PDF', 1024)) { const { pages, password } = await pdfPages(b, passwords, tries); return { ...readStatement(pages), password } }
  if (starts(b, '\x89PNG') || (b[0] === 0xff && b[1] === 0xd8) || starts(b, 'RIFF') || starts(b, 'GIF8')) throw new Error('This is a picture. Choose the PDF, Excel or CSV file from your bank.')
  let grids; try { grids = await gridsOf(b) } catch (e) { throw e?.locked ? new Error(e.message) : new Error('This file could not be read. Choose the PDF, Excel or CSV file from your bank.') }
  const all = grids.filter((g) => g.length).map((g) => ({ g, r: readGrid(g, pick, now) })).sort((x, y) => y.r.rows.length - x.r.rows.length || y.g.length - x.g.length)
  if (!all.length) throw new Error('There is nothing in this file.')
  return { ...all[0].r, password: '', ...(all[0].r.why === 'columns' ? { grid: all[0].g } : {}) }
}
