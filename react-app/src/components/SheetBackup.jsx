// Settings > Data & sync: backups of the family's sheet in its own Google Drive, the whole sheet as an Excel file, and switching to a backup
// (utils/sheetCopies.js). SheetCare, in the frame of every page: the monthly backup, and a bar when the sheet is in Drive's trash.
import { useCallback, useEffect, useState } from 'react'
import { CalendarClock, Check, Copy, DatabaseBackup, Download, FileSpreadsheet, Link2, Trash2 } from 'lucide-react'
import * as api from '../services/api'
import { excelOf, folderState, restoreFolder, sheetLink, trashFile } from '../services/drive'
import { pickSpreadsheet } from '../services/picker'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useConfirm } from '../context/ConfirmContext'
import { useToast } from '../context/ToastContext'
import { due, goOnWith, inside, listCopies, makeCopy, stamp, titleOf } from '../utils/sheetCopies'
import { reloadFresh } from '../utils/reloadFresh'
import { saveFile } from '../utils/saveFile'
import './sheet-backup.css'

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', KIND = { hand: 'made by you', month: 'automatic, once a month', before: 'the sheet used until then' }
// the Excel file is hidden until such a file can also be used again as a backup
const EXCEL = false
const mine = (user) => !!user?.sheetId && user.role !== 'member'

export default function SheetBackup() {
  const { user } = useAuth(), { settings, updateSettings } = useData(), confirm = useConfirm(), { showToast, showBlockUI, hideBlockUI } = useToast()
  const id = user?.sheetId, owner = mine(user), title = titleOf(user?.name), monthly = settings?.MonthlyCopy !== 'FALSE', door = api.scriptLink()
  const [copies, setCopies] = useState(null), [busy, setBusy] = useState(''), [err, setErr] = useState(null), [all, setAll] = useState(false), [copied, setCopied] = useState(false)
  const look = useCallback(() => listCopies().then(setCopies).catch(() => setCopies([])), [])
  useEffect(() => { if (owner) look() }, [owner, look])
  if (!id) return null

  async function backUp() {
    setBusy('copy'); setErr(null); showBlockUI('Making a backup in your Google Drive...')
    try { await makeCopy(id, title); await look(); showToast('The backup is in your Google Drive') } catch { setErr({ at: 'copy', text: 'Google did not make the backup.', link: sheetLink(id), say: 'Open the sheet and choose File > Make a copy' }) } finally { setBusy(''); hideBlockUI() }
  }
  async function excel() {
    setBusy('xlsx'); setErr(null)
    try { const b = await excelOf(id); await saveFile(new Blob([b], { type: XLSX }), `${title} ${new Date().toLocaleDateString('en-CA')}.xlsx`) } catch { setErr({ at: 'xlsx', text: 'The file did not come.', link: `https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx${user.email ? `&authuser=${encodeURIComponent(user.email)}` : ''}`, say: 'Download it from Google Sheets' }) } finally { setBusy('') }
  }
  const month = async () => { try { await updateSettings({ MonthlyCopy: monthly ? 'FALSE' : 'TRUE' }) } catch (e) { showToast(e.message || 'Could not save', 'error') } }
  async function take(c) {
    showBlockUI('Looking into the backup...'); let x
    try { x = await api.sheetCheck(c.id) } catch (e) { showToast(e.message || 'This backup could not be opened', 'error'); return } finally { hideBlockUI() }
    const what = inside(x), ok = await confirm(`${c.at ? `The app will show your data as it was on ${stamp(c.at)}` : 'The app will show the data of this sheet'}${what ? `: ${what}` : ''}. Anything you added after that is not in it. Today’s sheet is kept as a backup, so you can switch back. Family members who use the app are asked once to open the new sheet.`, { title: 'Use this backup?', confirmLabel: 'Use this backup', destructive: false })
    if (!ok) return
    showBlockUI('Opening your backup. This takes about 20 seconds...')
    try { await goOnWith(c.id, { title, sheetId: id, tell: api.sheetUse }); await reloadFresh() } catch (e) { hideBlockUI(); showToast(e.message || 'Nothing was changed. Please try again.', 'error') }
  }
  async function drop(c) {
    if (!(await confirm(`The backup of ${stamp(c.at)} goes to your Google Drive’s Trash. You can bring it back from there for 30 days. Your sheet and the other backups stay as they are.`, { title: 'Delete this backup?', confirmLabel: 'Delete' }))) return
    showBlockUI('Deleting the backup...')
    try { await trashFile(c.id); await look(); showToast('The backup is in Google Drive’s Trash') } catch { showToast('Google Drive did not delete it. Please try again.', 'error') } finally { hideBlockUI() }
  }
  async function other() { try { const pick = await pickSpreadsheet({ token: await api.freshToken(), title: 'Capital Friends' }); if (pick && pick !== id) await take({ id: pick }); else if (pick) showToast('The app uses this sheet already') } catch (e) { showToast(e.message || 'Google’s window did not open', 'error') } }
  const keep = async () => { try { await navigator.clipboard.writeText(door); setCopied(true); setTimeout(() => setCopied(false), 2500) } catch { showToast('Press the link and copy it', 'error') } }
  const wrong = (at) => err?.at === at && <p className="w">{err.text} <a href={err.link} target="_blank" rel="noopener noreferrer">{err.say}</a></p>

  return (
    <section className="sb">
      <h3><DatabaseBackup size={16} />Backup</h3>
      {owner && <div className="r"><Copy size={17} /><p><b>A backup in your Google Drive</b><small>{copies === null ? 'Looking in your Drive…' : copies.length ? `Last one: ${stamp(copies[0].at)}` : 'None yet. It is kept next to your sheet.'}</small></p><button type="button" className="g" disabled={!!busy} onClick={backUp}>{busy === 'copy' ? 'Backing up…' : 'Back up now'}</button></div>}
      {wrong('copy')}
      {EXCEL && <div className="r"><Download size={17} /><p><b>An Excel file on this device</b><small>All your data, to keep or to open in Excel</small></p><button type="button" disabled={!!busy} onClick={excel}>{busy === 'xlsx' ? 'Getting it…' : 'Download'}</button></div>}
      {wrong('xlsx')}
      {owner && <div className="r"><CalendarClock size={17} /><p><b>One every month, by itself</b><small>The newest three stay in your Drive</small></p><button type="button" role="switch" aria-checked={monthly} aria-label="A backup every month" className="sw" onClick={month}><i /></button></div>}
      {owner && copies?.length > 0 && <div className="l"><h4>Your backups</h4>{(all ? copies : copies.slice(0, 3)).map((c) => <div key={c.id}><p><b>{stamp(c.at)}</b>{' '}<small>{KIND[c.kind]}</small></p><a href={sheetLink(c.id)} target="_blank" rel="noopener noreferrer">Open</a><button type="button" onClick={() => take(c)}>Use this one</button><button type="button" className="x" aria-label={`Delete the backup of ${stamp(c.at)}`} title="Delete" onClick={() => drop(c)}><Trash2 size={15} /></button></div>)}{copies.length > 3 && <button type="button" className="m" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${copies.length}`}</button>}</div>}
      {owner && <p className="n">Made a copy yourself in Google Sheets? <button type="button" onClick={other}>Use that one</button></p>}
      <p className="n">Something changed by mistake? Google keeps every earlier version too: <a href={sheetLink(id)} target="_blank" rel="noopener noreferrer">open the sheet</a>, then File &gt; Version history.</p>
      {door && <div className="r d"><Link2 size={17} /><p><b>A second way in</b><small>The same app on a Google link, with the same data. It also works if capitalfriends.in does not open one day. Keep the link.</small></p><button type="button" onClick={keep}>{copied ? <><Check size={14} />Copied</> : 'Copy link'}</button><a href={door} target="_blank" rel="noopener noreferrer">Open</a></div>}
    </section>
  )
}

/** once a day on a device, for the owner of the sheet */
export function SheetCare() {
  const { user } = useAuth(), { settings, members } = useData(), { showToast } = useToast(), [gone, setGone] = useState(false), [busy, setBusy] = useState(false)
  const id = mine(user) && settings && members?.length ? user.sheetId : '', off = settings?.MonthlyCopy === 'FALSE', name = user?.name
  useEffect(() => {
    if (!id) return undefined
    const key = 'cf-sheet-care', day = `${new Date().toLocaleDateString('en-CA')} ${id}`
    try { if (localStorage.getItem(key) === day) return undefined } catch { /* no storage: look again */ }
    const t = setTimeout(async () => {
      try {
        if ((await folderState(id))?.trashed) { setGone(true); return }
        if (!off && due(await listCopies())) await makeCopy(id, titleOf(name), { auto: true })
        localStorage.setItem(key, day)
      } catch { /* the next time the app opens */ }
    }, 9000)
    return () => clearTimeout(t)
  }, [id, off, name])
  if (!gone) return null
  const back = async () => { setBusy(true); try { await restoreFolder(id); setGone(false); showToast('Your sheet is back in your Google Drive') } catch { showToast('Open Google Drive’s Trash and restore the sheet there', 'error') } finally { setBusy(false) } }
  return <div className="sb-gone" role="alert"><Trash2 size={18} /><p><b>Your Capital Friends sheet is in Google Drive’s Trash</b><small>Google deletes it for good after 30 days, and all your data is in it.</small></p><button type="button" disabled={busy} onClick={back}>{busy ? 'Putting it back…' : 'Put it back'}</button></div>
}

/** in the window that comes when the sheet cannot be opened (FilePickerGate): the backups to go on with. onUse(copy) */
export function CopiesToUse({ onUse, disabled }) {
  const [l, setL] = useState([])
  useEffect(() => { let on = true; listCopies().then((x) => { if (on) setL(x) }).catch(() => {}); return () => { on = false } }, [])
  if (!l.length) return null
  return <div className="sb sb-g"><div className="l"><h4><FileSpreadsheet size={14} />Your backups</h4>{l.slice(0, 3).map((c) => <div key={c.id}><p><b>{stamp(c.at)}</b>{' '}<small>{KIND[c.kind]}</small></p><button type="button" disabled={disabled} onClick={() => onUse(c)}>Use this one</button></div>)}</div></div>
}
