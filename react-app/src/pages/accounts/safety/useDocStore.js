// The family's documents in Google Drive: one folder in the owner's Drive, named for the family ("Verma Family –
// Important Documents"), with the family's sheet in it. Inside: a folder for each person for their own papers ("Ravi":
// "Ravi - PAN card.pdf"), and Family with a folder for each kind of family paper (Family › Insurance: "HDFC Life term
// policy (Ravi).pdf"; Loans, Property, Investments, Other papers). Sharing the top folder once shares everything in it.
// What is where (each file's id, name and folder, each folder's id) is saved in Settings › SafetyPlan (docs,
// folder.sub), so the app lists the files without reading Drive each time. Only the person whose Drive holds the
// folder can add files (the app sees only the files it made there). Once a session, its owner's Documents tab puts
// everything in its place (tidy): the folder's name, the sheet in it, and each file in its folder with its name.
import { useEffect, useState } from 'react'
import { useData } from '../../../context/DataContext'
import { useToast } from '../../../context/ToastContext'
import { useConfirm } from '../../../context/ConfirmContext'
import { useAuth } from '../../../context/AuthContext'
import { readSafety, safetyValue, SAFETY_KEY, firstName, folderOf, FAMILY_FOLDERS } from '../../../utils/safetyPlan'
import { ymd } from '../../../utils/budget'
import { createFolder, folderState, restoreFolder, uploadFile, trashFile, moveFile, parentsOf, renameFile, familyFolderName, OLD_FOLDER_NAME, MAX_BYTES } from '../../../services/drive'

let tidied = ''
// a file's ending from its kind, for a photo or PDF whose name has none
const KIND_EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/heic': '.heic', 'image/heif': '.heif', 'image/webp': '.webp', 'application/pdf': '.pdf' }   // the folder put in order this session
const seen = {}   // folder id → 'ok' | 'trashed' | 'gone': looked up once a session
/** what Drive said about the folder (the Documents tab, a restore and an upload say it too) */
export const markFolder = (id, v) => { if (id) seen[id] = v }
/** the family folder as Drive has it: 'ok' | 'trashed' | 'gone', or null until it is known (only its owner can look) */
export function useFolderState(id, canLook) {
  const [st, setSt] = useState(() => (id ? seen[id] || null : null))
  useEffect(() => {
    if (!id || !canLook || seen[id]) return undefined
    let live = true
    folderState(id).then((f) => { const v = !f ? 'gone' : f.trashed ? 'trashed' : 'ok'; seen[id] = v; if (live) setSt(v) }).catch(() => {})
    return () => { live = false }
  }, [id, canLook])
  return id ? seen[id] || st : null
}

export function useDocStore() {
  const { settings, updateSettings, members } = useData()
  const { user } = useAuth() || {}
  const { showToast, showBlockUI, hideBlockUI } = useToast()
  const confirm = useConfirm()
  const me = String(user?.email || '').toLowerCase()
  const s = readSafety(settings)
  const holder = String(s.folder?.owner || '').toLowerCase()
  const canUpload = !s.folder?.id || !holder || !me || holder === me
  const nameOf = (person) => (person === 'family' ? 'Family' : firstName((members || []).find((x) => x.memberId === person)?.memberName) || 'Member')
  const fileOf = (person, key) => s.docs?.[person]?.[key] || null
  const save = (next) => updateSettings({ [SAFETY_KEY]: safetyValue(next) })
  // the folder's name: the family's surname (the account holder's, or the first member's)
  const head = (members || []).find((x) => /^self$/i.test(String(x.relationship || '').trim())) || (members || [])[0]
  const words = String(head?.memberName || '').trim().split(/\s+/)
  const topName = familyFolderName(words.length > 1 ? words[words.length - 1] : '')
  /** where a paper goes, in words: "Ravi’s folder", "Family › Insurance" */
  const placeOf = (folder) => (FAMILY_FOLDERS[folder] ? `Family › ${FAMILY_FOLDERS[folder]}` : folder === 'family' ? 'the Family folder' : `${nameOf(folder)}’s folder`)
  /** a file's name: a person's own "Ravi - PAN card.pdf"; the family's "HDFC Life term policy (Ravi).pdf" (no "(copy)") */
  const fileName = (person, label, ext) => { const base = String(label || 'Document').replace(/\s*\((soft )?copy\)$/i, ''); return person === 'family' ? `${base}${ext}` : `${nameOf(person)} - ${base}${ext}` }
  // the family's sheet sits in the main folder, next to the papers: moved once (its link stays the same). Only its
  // owner can move it; otherwise it stays where it is.
  async function putSheet(next, top) {
    const id = user?.sheetId
    if (!id || next.folder?.sheet === id) return false
    try {
      const parents = await parentsOf(id)
      if (parents == null) return false
      if (!parents.includes(top)) await moveFile(id, top, parents.join(','))
      next.folder = { ...next.folder, sheet: id }
      return true
    } catch { return false }
  }

  // the top folder, there and out of the trash; a new one when it was deleted (its files went with it)
  async function topFolder(next) {
    let id = next.folder?.id
    if (id) {
      const f = await folderState(id)
      if (!f) id = null
      else if (f.trashed) await restoreFolder(id)
    }
    if (!id) {
      id = (await createFolder(topName)).id
      next.folder = { id, owner: me, shared: [], sub: {} }
      next.docs = {}
      await putSheet(next, id)
    }
    return id
  }
  // a folder inside it: a person's ("Ravi"), Family, or a kind of paper inside Family ("Insurance"). One deleted for
  // good took its files with it.
  async function folderFor(next, top, folder) {
    let id = next.folder?.sub?.[folder]
    if (id) {
      const f = await folderState(id)
      if (!f) {
        const docs = {}
        for (const [p, list] of Object.entries(next.docs || {})) docs[p] = Object.fromEntries(Object.entries(list || {}).filter(([, x]) => x?.in !== id))
        next.docs = docs
        id = null
      } else if (f.trashed) await restoreFolder(id)
    }
    if (!id) {
      const kind = FAMILY_FOLDERS[folder]
      const parent = kind ? await folderFor(next, top, 'family') : top
      id = (await createFolder(kind || nameOf(folder), parent)).id
      next.folder = { ...next.folder, sub: { ...(next.folder?.sub || {}), [folder]: id } }
    }
    return id
  }

  /** put a file in its folder (the person's, or its kind's inside Family; a new file replaces the one before). doc: { key, label };
   *  extra: a document the family names (added to their list in the same save). Answers whether it was saved. */
  async function upload(person, doc, file, extra = false) {
    if (!file) return false
    if (file.size > MAX_BYTES) { showToast('That file is over 20 MB. A phone photo or a scanned PDF is far smaller.', 'error'); return false }
    showBlockUI('Saving it in your Google Drive...')
    try {
      const next = readSafety(settings)
      const top = await topFolder(next)
      const folder = folderOf(person, doc.key)
      const sub = await folderFor(next, top, folder)
      const ext = (/\.[a-z0-9]{1,5}$/i.exec(file.name) || [''])[0] || KIND_EXT[file.type] || ''   // a camera photo can come with no ending in its name
      const f = await uploadFile(file, fileName(person, doc.label, ext), sub)
      const old = next.docs?.[person]?.[doc.key]
      next.docs = { ...next.docs, [person]: { ...(next.docs?.[person] || {}), [doc.key]: { id: f.id, name: f.name, at: ymd(), in: sub } } }
      if (extra) next.extra = { ...next.extra, [person]: [...(next.extra?.[person] || []).filter((d) => d.key !== doc.key), { key: doc.key, label: doc.label }] }
      await save(next)
      markFolder(top, 'ok')
      showToast(`${doc.label} is in ${placeOf(folder)}`)
      if (old?.id && old.id !== f.id) trashFile(old.id).catch(() => {})   // the file it replaces goes to Drive's trash
      return true
    } catch (err) {
      showToast(err.message || 'Could not save it in Google Drive', 'error')
      return false
    } finally { hideBlockUI() }
  }

  /** take a document's file out (to Drive's trash for 30 days); one the family named comes off their list too */
  async function remove(person, doc, own = false) {
    const msg = own ? `Take ${doc.label} off the list? Its file goes to your Google Drive's trash, where it stays for 30 days.`
      : `Take ${doc.label} out of the folder? It goes to your Google Drive's trash, where it stays for 30 days.`
    if (!(await confirm(msg, { title: own ? 'Take it off the list' : 'Remove the file', confirmLabel: own ? 'Take it off' : 'Remove' }))) return
    showBlockUI('Removing...')
    try {
      const next = readSafety(settings)
      const f = next.docs?.[person]?.[doc.key]
      if (f?.id) await trashFile(f.id).catch((e) => { if (e.status !== 404) throw e })
      const mine = { ...(next.docs?.[person] || {}) }
      delete mine[doc.key]
      next.docs = { ...next.docs, [person]: mine }
      if (own) next.extra = { ...next.extra, [person]: (next.extra?.[person] || []).filter((d) => d.key !== doc.key) }
      await save(next)
      showToast(own ? 'Taken off the list' : 'Removed')
    } catch (err) { showToast(err.message || 'Could not remove it', 'error') } finally { hideBlockUI() }
  }

  /** Once a session, by the folder's owner: everything in its place (a file's link stays the same). The folder takes the
   *  family's name, the sheet goes in it, and each file goes in its folder (a person's own in theirs, the family's in
   *  its kind's inside Family) with its name. labels: key → the paper's name now, from the Documents list. */
  async function tidy(labels = {}) {
    const top = s.folder?.id
    if (!top || !canUpload || tidied === top) return
    tidied = top
    try {
      const f = await folderState(top)
      if (!f || f.trashed) return
      if (f.name === OLD_FOLDER_NAME) await renameFile(top, topName)
      const next = readSafety(settings)
      let changed = await putSheet(next, top)
      for (const [person, list] of Object.entries(next.docs || {})) {
        for (const [key, file] of Object.entries(list || {})) {
          if (!file?.id) continue
          const folder = folderOf(person, key)
          const ext = (/\.[a-z0-9]{1,5}$/i.exec(file.name || '') || [''])[0]
          const name = labels[`${person}:${key}`] ? fileName(person, labels[`${person}:${key}`], ext) : file.name
          if (file.in && file.in === next.folder?.sub?.[folder] && name === file.name) continue
          const parents = await parentsOf(file.id)
          if (parents == null) continue                                     // gone from Drive: shown as it is
          const sub = await folderFor(next, top, folder)
          if (!parents.includes(sub)) await moveFile(file.id, sub, parents.join(','))
          if (name && name !== file.name) await renameFile(file.id, name)
          next.docs[person] = { ...next.docs[person], [key]: { ...file, name, in: sub } }
          changed = true
        }
      }
      if (changed) await save(next)
    } catch { /* tried again next session */ tidied = '' }
  }

  /** a needed paper the person does not have (a child with no PAN yet): not asked for; on again, asked again */
  async function skipDoc(person, key, on) {
    try {
      const next = readSafety(settings)
      const now = next.skip?.[person] || []
      next.skip = { ...next.skip, [person]: on ? [...new Set([...now, key])] : now.filter((k) => k !== key) }
      await save(next)
      showToast(on ? 'Not asked for any more' : 'Asked for again')
    } catch (err) { showToast(err.message || 'Could not save', 'error') }
  }

  return { s, canUpload, nameOf, placeOf, topName, fileOf, upload, remove, tidy, skipDoc }
}
