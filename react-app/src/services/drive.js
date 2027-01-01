// Google Drive, straight from the browser with the sign-in's own token. The app has the drive.file permission: it sees
// only the files it creates (or that you pick), never the rest of your Drive. The family documents folder and its files
// live in your own Drive; they pass through no server, and Capital Friends keeps no copy.
import { freshToken, renewToken } from './api'

const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3'
// the family's folder: "Verma Family – Important Documents" (the family's surname), named for the family, not the app
export const familyFolderName = (surname) => (surname ? `${surname} Family – Important Documents` : 'Family – Important Documents')
/** the name the folder had before (renamed once, the first time its owner opens the Safety plan) */
export const OLD_FOLDER_NAME = 'Capital Friends · Family documents'

async function call(url, { as, ...opts } = {}, again = true) {
  const token = await freshToken()
  const res = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${token}`, ...(opts.headers || {}) } })
  if (res.status === 401 && again) { await renewToken(); return call(url, { as, ...opts }, false) }
  if (!res.ok) {
    let msg = ''
    try { msg = (await res.json())?.error?.message || '' } catch { /* not JSON */ }
    const err = new Error(msg || `Google Drive answered ${res.status}`)
    err.status = res.status
    throw err
  }
  return res.status === 204 ? null : as === 'blob' ? res.blob() : res.json()
}
const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const enc = encodeURIComponent

/** a new folder in My Drive, or inside another folder (parent): { id } */
export const createFolder = (name, parent = null) => call(`${API}/files?fields=id`,
  json('POST', { name, mimeType: 'application/vnd.google-apps.folder', ...(parent ? { parents: [parent] } : {}) }))
/** the folder as Drive has it now: { id, name, trashed }, or null when it is gone (deleted, or no longer reachable) */
export async function folderState(id) {
  try { return await call(`${API}/files/${enc(id)}?fields=id,name,trashed`) } catch (e) { if (e.status === 404) return null; throw e }
}
/** give a file or folder a new name (its link stays the same) */
export const renameFile = (id, name) => call(`${API}/files/${enc(id)}?fields=id,name`, json('PATCH', { name }))
/** take the folder out of Drive's trash */
export const restoreFolder = (id) => call(`${API}/files/${enc(id)}?fields=id`, json('PATCH', { trashed: false }))
/** put one file in the folder: { id, name } */
export function uploadFile(file, name, folderId) {
  const body = new FormData()
  body.append('metadata', new Blob([JSON.stringify({ name, parents: [folderId] })], { type: 'application/json' }))
  body.append('file', file)
  return call(`${UPLOAD}/files?uploadType=multipart&fields=id,name`, { method: 'POST', body })
}
/** move a file from one folder to another (its link stays the same) */
export const moveFile = (id, to, from) => call(`${API}/files/${enc(id)}?addParents=${enc(to)}${from ? `&removeParents=${enc(from)}` : ''}&fields=id,parents`, json('PATCH', {}))
/** the folders a file is in */
export async function parentsOf(id) {
  try { return (await call(`${API}/files/${enc(id)}?fields=parents,trashed`))?.parents || [] } catch (e) { if (e.status === 404) return null; throw e }
}
/** move a file to Drive's trash (it can be restored from there for 30 days) */
export const trashFile = (id) => call(`${API}/files/${enc(id)}?fields=id`, json('PATCH', { trashed: true }))
/** who can open it: [{ id, emailAddress, role, type }] */
export async function sharedWith(id) {
  const r = await call(`${API}/files/${enc(id)}/permissions?fields=permissions(id,emailAddress,role,type)`)
  return r?.permissions || []
}
/** let one person open it (Google emails them the link) */
export const shareWith = (id, email, role = 'reader') => call(`${API}/files/${enc(id)}/permissions?sendNotificationEmail=true&fields=id`, json('POST', { role, type: 'user', emailAddress: email }))
/** stop sharing with one person */
export const unshare = (id, permissionId) => call(`${API}/files/${enc(id)}/permissions/${enc(permissionId)}`, { method: 'DELETE' })

// ── copies of the family's sheet (utils/sheetCopies.js) ──
/** the folder or file the app marked with this, if it is there: { id } or null */
export const marked = async (key, value) => (await call(`${API}/files?q=${enc(`appProperties has { key='${key}' and value='${value}' } and trashed = false`)}&pageSize=1&fields=files(id)`))?.files?.[0] || null
/** the sheets the app marked as copies, newest first: [{ id, name, createdTime, appProperties }] */
export async function sheetCopies() {
  const one = (v) => call(`${API}/files?q=${enc(`appProperties has { key='cfCopy' and value='${v}' } and trashed = false`)}&orderBy=createdTime%20desc&pageSize=50&fields=files(id,name,createdTime,modifiedTime,appProperties)`)
  const [a, b] = await Promise.all([one('1'), one('2')])
  return [...(a?.files || []), ...(b?.files || [])]
}
/** a copy of a sheet, in a folder ('root' is My Drive), with the app's own marks on it: { id, name, createdTime } */
export const copySheet = (id, name, marks, parent) => call(`${API}/files/${enc(id)}/copy?fields=id,name,createdTime`, json('POST', { name, appProperties: marks, ...(parent ? { parents: [parent] } : {}) }))
/** a name and marks for a file that is there */
export const markFile = (id, name, marks) => call(`${API}/files/${enc(id)}?fields=id`, json('PATCH', { name, appProperties: marks }))
/** a new folder with the app's mark on it, so it is found again. parent: where (My Drive when empty) */
export const markedFolder = (name, key, value, parent) => call(`${API}/files?fields=id`, json('POST', { name, mimeType: 'application/vnd.google-apps.folder', appProperties: { [key]: value }, ...(parent ? { parents: [parent] } : {}) }))
/** a Google Sheet as an Excel file (Google gives up to 10 MB this way) */
export const excelOf = (id) => call(`${API}/files/${enc(id)}/export?mimeType=${enc('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}`, { as: 'blob' })

export const sheetLink = (id) => `https://docs.google.com/spreadsheets/d/${id}/edit`
export const fileLink = (id) => `https://drive.google.com/file/d/${id}/view`
export const folderLink = (id) => `https://drive.google.com/drive/folders/${id}`
/** the size Drive takes from the browser in one go here; a phone photo or a scanned PDF is far smaller */
export const MAX_BYTES = 20 * 1024 * 1024
