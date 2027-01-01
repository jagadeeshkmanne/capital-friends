import { useEffect, useRef, useState } from 'react'
import { FileSpreadsheet, FolderOpen, FilePlus2, Loader2 } from 'lucide-react'
import * as api from '../services/api'
import { pickSpreadsheet } from '../services/picker'
import { goOnWith, inside, stamp } from '../utils/sheetCopies'
import { reloadFresh } from '../utils/reloadFresh'
import { CopiesToUse } from './SheetBackup'

/**
 * One-time "open your sheet" step (drive.file permission).
 * - Family member: pick the owner's shared sheet once in the Google Picker.
 * - Owner whose sheet the app can't open: pick it once, go on with a copy of it
 *   (the app's own, or one made by hand), or start a new, empty sheet.
 * The backend answers NEEDS_FILE_PICKER until this is done; every API call that
 * hits it waits on this dialog, then retries.
 */
export default function FilePickerGate() {
  const [info, setInfo] = useState(null)
  const [picking, setPicking] = useState(false)    // Google Picker is open
  const [creating, setCreating] = useState(false)  // new sheet is being created
  const [confirmNew, setConfirmNew] = useState(false)
  const [error, setError] = useState('')
  const [other, setOther] = useState(null)   // another sheet than the one the app knows: { id, at, x: what is in it }
  const [making, setMaking] = useState(false)   // the new sheet is being made from a copy
  const pending = useRef(null) // { promise, resolve }

  useEffect(() => {
    api.setFilePickerHandler((details) => {
      if (pending.current) return pending.current.promise
      let resolve
      const promise = new Promise((r) => { resolve = r })
      pending.current = { promise, resolve }
      setError('')
      setConfirmNew(false)
      setInfo(details)
      return promise
    })
    return () => api.setFilePickerHandler(null)
  }, [])

  // If the Picker is closed without telling us (X button, Esc), unlock the buttons
  // as soon as the user is back on the page.
  useEffect(() => {
    if (!picking) return
    const onFocus = () => setTimeout(() => setPicking(false), 800)
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [picking])

  function finish(ok) {
    const p = pending.current
    pending.current = null
    setInfo(null)
    setPicking(false)
    setCreating(false)
    setConfirmNew(false)
    setOther(null)
    if (p) p.resolve(ok)
  }

  async function openPicker() {
    setPicking(true)
    setError('')
    try {
      const token = api.getStoredToken()
      const id = await pickSpreadsheet({ token, title: info.sheetTitle })
      setPicking(false)
      if (!id) return
      if (id !== info.spreadsheetId) {
        // the owner can go on with a copy made by hand; for a family member it is just the wrong file
        if (info.isOwner) { await lookInto({ id }); return }
        setError('That is a different file. Please pick the sheet named "' + info.sheetTitle + '".')
        return
      }
      finish(true)
    } catch (e) {
      setError(e.message || 'Could not open Google Picker')
      setPicking(false)
    }
  }

  async function lookInto(c) {
    setPicking(true)
    setError('')
    try { setOther({ ...c, x: await api.sheetCheck(c.id) }) } catch (e) { setError(e.message || 'This sheet could not be opened') } finally { setPicking(false) }
  }
  async function useOther() {
    setMaking(true)
    setError('')
    try { await goOnWith(other.id, { title: info.sheetTitle, tell: api.sheetUse }); await reloadFresh() } catch (e) { setError(e.message || 'Nothing was changed. Please try again.'); setMaking(false) }
  }

  async function createNewSheet() {
    setCreating(true)
    setError('')
    try {
      await api.callAPI('auth:recreate-sheet', {}, true, true)
      reloadFresh()
    } catch (e) {
      // The sheet may still have been created (slow network / long setup):
      // check a few times before showing an error.
      for (let i = 0; i < 12; i++) {
        await new Promise((r) => setTimeout(r, 10000))
        try {
          const me = await api.callAPI('auth:me', {}, true, true)
          if (me) { reloadFresh(); return }
        } catch { /* still not ready */ }
      }
      setError((e && e.message) || 'Could not create a new sheet. Please reload the page and try again.')
      setCreating(false)
    }
  }

  if (!info) return null

  const busy = picking || creating || making

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center px-4">
      <div className="fixed inset-0 bg-black/60" />
      <div className="relative w-full max-w-md bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl shadow-2xl p-6 animate-fade-in">
        <div className="flex items-center gap-3 mb-3">
          <div className="p-2 rounded-xl bg-[var(--bg-inset)]">
            <FileSpreadsheet size={20} className="text-emerald-500" />
          </div>
          <h2 className="text-base font-bold text-[var(--text-primary)]">{info.isOwner ? 'Open your sheet' : 'Open your family sheet'}</h2>
        </div>

        {creating || making ? (
          <div className="py-6 text-center">
            <Loader2 size={28} className="mx-auto animate-spin text-emerald-500" />
            <p className="text-sm font-semibold text-[var(--text-primary)] mt-3">{making ? 'Opening your backup…' : 'Creating your new sheet…'}</p>
            <p className="text-xs text-[var(--text-dim)] mt-1">{making ? 'This takes about 20 seconds.' : 'This takes about 1–2 minutes.'} The app will open by itself.</p>
          </div>
        ) : other ? (
          <>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              {other.at ? <>This backup is from <span className="font-semibold text-[var(--text-primary)]">{stamp(other.at)}</span></> : 'This is another Capital Friends sheet'}{inside(other.x) ? <>, with {inside(other.x)}</> : null}. The app makes a new sheet from it and uses that from now on. {other.at ? 'The backup' : 'This one'} stays as it is.
            </p>
            {error && <p className="text-xs text-rose-500 mt-3">{error}</p>}
            <div className="flex gap-2 mt-5">
              <button onClick={useOther} className="flex-1 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold">Use {other.at ? 'this backup' : 'it'}</button>
              <button onClick={() => { setOther(null); setError('') }} className="px-4 py-2.5 rounded-lg border border-[var(--border)] text-sm text-[var(--text-muted)]">Back</button>
            </div>
          </>
        ) : (
          <>
            {info.isOwner ? (
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                The app cannot open your Capital Friends sheet. If it was deleted, go on with a backup, or look in Google Drive’s Trash: it stays there for 30 days.
                If it is still in your Drive, choose it once.
              </p>
            ) : (
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                {info.ownerEmail ? <><span className="font-semibold text-[var(--text-primary)]">{info.ownerEmail}</span> shared</> : 'Your family shared'} their
                Capital Friends sheet with you. Google asks you to open it once, so the app can show it to you.
              </p>
            )}
            {info.isOwner && <CopiesToUse onUse={lookInto} disabled={busy} />}
            {!info.isOwner && <p className="text-xs text-[var(--text-dim)] mt-2">
              In the next window, select <span className="font-semibold">{info.sheetTitle}</span> and click Select. You only do this once.
            </p>}

            {error && <p className="text-xs text-rose-500 mt-3">{error}</p>}

            <div className="flex flex-col gap-2 mt-5">
              <button
                onClick={openPicker}
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold disabled:opacity-60"
              >
                <FolderOpen size={16} />
                {picking ? 'Picker is open…' : (info.isOwner ? 'Choose my sheet' : 'Choose the sheet')}
              </button>

              {info.canRecreate && !confirmNew && (
                <button
                  onClick={() => { setError(''); setConfirmNew(true) }}
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[var(--border-light,var(--border))] text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
                >
                  <FilePlus2 size={16} />
                  My sheet is deleted – start a new one
                </button>
              )}

              {info.canRecreate && confirmNew && (
                <div className="p-3 rounded-lg border border-rose-500/50 bg-rose-500/5">
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    This creates a <span className="font-semibold text-[var(--text-primary)]">new, empty</span> Capital Friends sheet.
                    Only do this if your old sheet is really gone. Look in Google Drive’s Trash first: a deleted sheet stays there for 30 days.
                  </p>
                  <div className="flex gap-2 mt-3">
                    <button onClick={createNewSheet} className="flex-1 px-3 py-2 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold">
                      Yes, create a new sheet
                    </button>
                    <button onClick={() => setConfirmNew(false)} className="px-3 py-2 rounded-md border border-[var(--border)] text-xs text-[var(--text-muted)]">
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <button
                onClick={() => finish(false)}
                disabled={creating}
                className="w-full px-4 py-2 rounded-lg text-xs text-[var(--text-dim)] hover:bg-[var(--bg-hover)]"
              >
                Later
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
