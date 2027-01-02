// The second address of the app, for people to write down, should capitalfriends.in not open one day:
// - SecondAddress: the note on every tab of Settings (pages/SettingsTabs.jsx)
// - SecondAddressCard: the same note on top of Home, until the person taps "I noted it" (kept in this browser)
// - SecondAddressLine: two small lines that are always there: at the foot of the side menu, on the phone's More page and at the end of its Home
import { useState } from 'react'
import { Check, Copy, NotebookPen } from 'lucide-react'
import { SECOND_ADDRESS } from '../services/api'
import { useToast } from '../context/ToastContext'
import './second-address.css'

const NAME = SECOND_ADDRESS.replace('https://', ''), KEY = 'cf_second_address'

export default function SecondAddress({ onNoted }) {
  const [copied, setCopied] = useState(false), { showToast } = useToast()
  const copy = async () => { try { await navigator.clipboard.writeText(SECOND_ADDRESS); setCopied(true); setTimeout(() => setCopied(false), 2500) } catch { showToast('Press the address and copy it', 'error') } }
  return (
    <aside className={onNoted ? 'sa home' : 'sa'} aria-label="A second address of the app">
      <NotebookPen size={19} />
      <p>
        <span>Please note this down: <a href={SECOND_ADDRESS} target="_blank" rel="noopener noreferrer">{NAME}</a></span>
        <small>If capitalfriends.in cannot be renewed one day, open this address. It is the same app with your same data.</small>
      </p>
      <div>
        <button type="button" onClick={copy} aria-label="Copy the address">{copied ? <Check size={15} /> : <Copy size={15} />}<i>{copied ? 'Copied' : 'Copy'}</i></button>
        {onNoted && <button type="button" className="ok" onClick={onNoted}>I noted it</button>}
      </div>
    </aside>
  )
}

/** on top of Home until it is noted; from the next visit on, whatever else has its place there (children) */
export function SecondAddressCard({ children }) {
  const [before] = useState(() => { try { return localStorage.getItem(KEY) === 'noted' } catch { return true } }), [now, setNow] = useState(false)
  if (before) return children || null
  if (now) return null
  return <SecondAddress onNoted={() => { setNow(true); try { localStorage.setItem(KEY, 'noted') } catch { /* for this visit only */ } }} />
}

export function SecondAddressLine({ className = '' }) {
  return (
    <a className={`sa-l ${className}`} href={SECOND_ADDRESS} target="_blank" rel="noopener noreferrer" title="If capitalfriends.in cannot be renewed one day, open this address: the same app with your same data">
      <small>If capitalfriends.in does not open:</small><b>{NAME}</b>
    </a>
  )
}
