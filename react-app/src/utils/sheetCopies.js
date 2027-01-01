// Backups of the family's Google Sheet, in the family's own Google Drive: by hand in Settings, and one a month by itself. They are copies, in a folder
// next to the sheet (so inside the folder of the family's papers, when there is one). When the sheet is lost, or to go back to an older day, the app goes
// on with a new sheet made from a backup; the backup itself stays as it is, and the sheet used until then becomes one.
// The marks are the app's own and not seen in Drive. cfCopy: 1 a backup, 2 a sheet used until then, 0 neither; cfAuto: 1 the monthly one.
import { copySheet, marked, markFile, markedFolder, moveFile, parentsOf, sheetCopies, trashFile } from '../services/drive'

export const KEEP = 3, EVERY = 30   // how many of the monthly ones stay, and the days between two
const FOLDER = 'Capital Friends - Backups', MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "1 Jan 2027, 8:45 pm" */
export const stamp = (d) => { const t = new Date(d), h = t.getHours(); return `${t.getDate()} ${MON[t.getMonth()]} ${t.getFullYear()}, ${h % 12 || 12}:${String(t.getMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}` }
/** the sheet's own name, without what was added to it before: "Capital Friends - Ravi Verma" */
export const titleOf = (name) => `Capital Friends - ${String(name || '').trim() || 'My family'}`

/** newest first: [{ id, name, at, kind: 'hand' | 'month' | 'before' }]. 'before': the sheet used until that time */
export async function listCopies() {
  const l = (await sheetCopies()).map((f) => { const p = f.appProperties || {}, before = p.cfCopy === '2'; return { id: f.id, name: f.name, at: (before && p.cfAt) || f.createdTime, kind: before ? 'before' : p.cfAuto === '1' ? 'month' : 'hand' } })
  return l.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}
const homeOf = async (id) => (await parentsOf(id))?.[0] || ''
/** the folder of the backups: next to the sheet, and it moves along when the sheet was moved */
async function folderFor(sheetId) {
  const home = await homeOf(sheetId), f = await marked('cfFolder', 'copies'); if (!f) return (await markedFolder(FOLDER, 'cfFolder', 'copies', home)).id
  const at = (await parentsOf(f.id)) || []; if (home && !at.includes(home)) try { await moveFile(f.id, home, at.join(',')) } catch { /* it stays where it is */ }
  return f.id
}
/** makes one now. auto: the monthly one; then the oldest of those go to Drive's trash */
export async function makeCopy(sheetId, title, { auto = false, now = new Date() } = {}) {
  const c = await copySheet(sheetId, `${title} (backup, ${stamp(now)})`, { cfCopy: '1', cfAuto: auto ? '1' : '0' }, await folderFor(sheetId))
  if (auto) try { for (const x of (await listCopies()).filter((q) => q.kind === 'month').slice(KEEP)) await trashFile(x.id) } catch { /* next month */ }
  return { id: c.id, name: c.name, at: c.createdTime || now.toISOString(), kind: auto ? 'month' : 'hand' }
}
/** is the monthly one due? One made by hand counts too */
export const due = (copies, now = new Date()) => !copies.some((c) => now - Date.parse(c.at) < EVERY * 864e5)

/**
 * Goes on with a backup. tell: tells the server the id of the new sheet; when it refuses, the new sheet goes to the trash and nothing has changed.
 * sheetId: the one used until now, when it is still there: it gets a name that says so, and is among the backups from then on. The new one is made where
 * that one is; when it is lost, next to the folder of the backups.
 */
export async function goOnWith(copyId, { title, sheetId = '', tell, now = new Date() }) {
  let home = '', said; try { const f = sheetId ? null : await marked('cfFolder', 'copies'); home = await homeOf(sheetId || f?.id || copyId) } catch { /* My Drive then */ }
  const fresh = await copySheet(copyId, title, { cfCopy: '0', cfAuto: '0' }, home || 'root')
  try { said = await tell(fresh.id) } catch (e) { trashFile(fresh.id).catch(() => {}); throw e }
  if (sheetId) try { await markFile(sheetId, `${title} (used until ${stamp(now)})`, { cfCopy: '2', cfAuto: '0', cfAt: now.toISOString() }) } catch { /* it is gone */ }
  return { ...said, id: fresh.id }
}

/** what is in a backup, in words: "4 people, 9 fund portfolios, 12 other investments, 4 policies" */
export function inside(x) {
  const n = (k, one, many = `${one}s`) => (k > 0 ? `${k} ${k === 1 ? one : many}` : '')
  return [n(x?.people, 'person', 'people'), n(x?.funds, 'fund portfolio'), n(x?.stocks, 'stock portfolio'), n(x?.others, 'other investment'), n(x?.policies, 'insurance policy', 'insurance policies'), n(x?.loans, 'loan')].filter(Boolean).join(', ')
}
