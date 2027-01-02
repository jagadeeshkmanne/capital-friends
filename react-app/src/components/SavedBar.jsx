import { useState } from 'react'
import { History, RefreshCw } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import './saved-bar.css'

// The app is open with the copy of the data kept on this device (utils/savedCopy.js): one line says from when, and one tap brings the latest.
const DAY = 864e5, midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
/** "today, 10:05 am" · "yesterday, 9:10 pm" · "28 Dec, 9:10 pm" */
function when(at, now = new Date()) {
  const d = new Date(at), n = Math.round((midnight(now) - midnight(d)) / DAY)
  return `${n === 0 ? 'today' : n === 1 ? 'yesterday' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase()}`
}
const why = (e) => { const m = String(e?.message || ''); return m === 'popup_failed_to_open' ? 'Your browser blocked Google’s window. Allow pop-ups for this site, then tap Update again.' : m === 'popup_closed' ? '' : /not initialized|failed to fetch|load failed|network/i.test(m) ? 'Could not reach Google. Check your internet, then tap Update again.' : /^[a-z_]+$/.test(m) ? 'Could not sign in. Tap Update to try again.' : `Could not update: ${m || 'try again'}` }

export default function SavedBar() {
  const { savedAt } = useAuth(), { refreshData } = useData(), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  if (!savedAt && !busy) return null
  async function update() { setBusy(true); setErr(''); try { await refreshData(true, { rethrow: true }) } catch (e) { setErr(why(e)) } setBusy(false) }
  return (
    <div className="svd" role="status">
      <History size={17} />
      <p>{busy && !savedAt ? 'Getting your latest data…' : <><span>You are seeing the </span>data saved {when(savedAt)}</>}{err && <small>{err}</small>}</p>
      <button type="button" disabled={busy} onClick={update}><RefreshCw size={14} className={busy ? 'go' : ''} />{busy ? 'Updating…' : 'Update'}</button>
    </div>
  )
}
