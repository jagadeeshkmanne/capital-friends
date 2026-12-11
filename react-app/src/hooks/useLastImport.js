import { useEffect, useState } from 'react'
import { importStatus } from '../services/api'

const DAY = 86400000
const LAST_KEY = 'cf_last_import'   // { at: date of the last import, checked: when the server was last asked } (MFTodo: markImported)
const read = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k, v) => { try { localStorage.setItem(k, v) } catch { /* ignore */ } }
const readJSON = (k) => { try { return JSON.parse(read(k) || 'null') } catch { return null } }

/** When the last CAMS import was (null: never, or unknown). Asks the server at most once a day on each device. */
export function useLastImport(imported = true) {
  const [at, setAt] = useState(() => readJSON(LAST_KEY)?.at || null)
  useEffect(() => {
    if (!imported) return undefined
    const cached = readJSON(LAST_KEY)
    if (cached && Date.now() - (Number(cached.checked) || 0) < DAY) { setAt(cached.at || null); return undefined }
    let on = true
    importStatus().then((s) => {
      // 'yyyy-MM-dd HH:mm:ss' (the sheet's time zone): the newest import that is in the data now
      const last = (s?.history || []).filter((h) => h.status === 'DONE').map((h) => String(h.started || '').trim().replace(' ', 'T')).filter(Boolean).sort().pop() || null
      write(LAST_KEY, JSON.stringify({ at: last, checked: Date.now() }))
      if (on) setAt(last)
    }).catch(() => { /* the server could not say: no reminder */ })
    return () => { on = false }
  }, [imported])
  const d = at ? new Date(at) : null
  return d && !Number.isNaN(d.getTime()) ? d : null
}
