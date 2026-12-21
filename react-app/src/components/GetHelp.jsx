import { useEffect, useState } from 'react'
import { Instagram, X, ChevronRight, CircleAlert, Youtube } from 'lucide-react'
import { YOUTUBE_URL } from './FollowCard'
import { openFeedback } from './FeedbackForm'
import { useIsPhone } from './native'
import { INSTAGRAM_HANDLE, INSTAGRAM_URL, INSTAGRAM_DM, CARD_UNTIL, CARD_KEY, todayIso, helpIsNew, openGetHelp } from './getHelpLinks'
import './get-help.css'

// Get help: people reach Jagadeesh on the Capital Friends Instagram (it replaces the old Donate). Introduced 21 Dec 2026.
// - GetHelpHost: the panel (a drop-down under the top bar on a laptop, a sheet from the bottom on a phone); openGetHelp() opens it
// - GetHelpPill: the button in the laptop top bar; GetHelpRow: the first row on the phone's More page
// - GetHelpNewCard: a one-time "New" card on Home, gone for good after any tap (and after 31 Jan 2027)
export default function GetHelpHost() {
  const [open, setOpen] = useState(false)
  const phone = useIsPhone()
  useEffect(() => {
    const on = () => setOpen(true)
    window.addEventListener('cf:gethelp', on)
    return () => window.removeEventListener('cf:gethelp', on)
  }, [])
  useEffect(() => {
    if (!open) return undefined
    const key = (e) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open])
  if (!open) return null
  const close = () => setOpen(false)
  return (
    <div className={`gh-layer${phone ? ' phone' : ''}`} onClick={close}>
      <div className="gh-panel" role="dialog" aria-modal="true" aria-label="Get help" onClick={(e) => e.stopPropagation()}>
        {phone && <div className="gh-grab" aria-hidden="true" />}
        <div className="gh-head">
          <img src={`${import.meta.env.BASE_URL}logo-mark.png`} alt="" className="gh-logo" />
          <div className="gh-tx"><b>Talk to us directly</b><span>I read and reply to every message – Jagadeesh</span></div>
          <button type="button" className="gh-x" aria-label="Close" onClick={close}><X size={16} /></button>
        </div>
        <a className="gh-row main" href={INSTAGRAM_DM} target="_blank" rel="noopener noreferrer" onClick={close}>
          <span className="gh-ic ig"><Instagram size={18} /></span>
          <span className="gh-tx"><b>Message on Instagram</b><span>A question, a problem or an idea</span></span>
          <ChevronRight size={16} className="gh-chev" />
        </a>
        <button type="button" className="gh-row" onClick={() => { close(); openFeedback('issue') }}>
          <span className="gh-ic form"><CircleAlert size={18} /></span>
          <span className="gh-tx"><b>Report a problem</b><span>Send it from the app</span></span>
          <ChevronRight size={16} className="gh-chev" />
        </button>
        <a className="gh-row" href={YOUTUBE_URL} target="_blank" rel="noopener noreferrer" onClick={close}>
          <span className="gh-ic yt"><Youtube size={18} /></span>
          <span className="gh-tx"><b>How-to videos</b><span>Short videos on using the app</span></span>
          <ChevronRight size={16} className="gh-chev" />
        </a>
        <div className="gh-foot">
          <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" onClick={close}><Instagram size={13} />Follow @{INSTAGRAM_HANDLE} on Instagram</a>
        </div>
      </div>
    </div>
  )
}

export function GetHelpPill() {
  return (
    <button type="button" className="gh-pill" onClick={openGetHelp} title="Get help: message us on Instagram">
      <span className="gh-pill-ic"><Instagram size={14} /></span>Get help
      {helpIsNew() && <i className="gh-newdot" aria-hidden="true" />}
    </button>
  )
}

export function GetHelpRow() {
  return (
    <button type="button" className="gh-mrow" onClick={openGetHelp}>
      <span className="gh-ic ig pulse"><Instagram size={18} /></span>
      <span className="gh-tx"><b>Get help{helpIsNew() && <i className="gh-new">New</i>}</b><span>Message us on Instagram – I reply to every message</span></span>
      <ChevronRight size={16} className="gh-chev" />
    </button>
  )
}

export function GetHelpNewCard() {
  const [shown, setShown] = useState(() => {
    try { return todayIso() <= CARD_UNTIL && localStorage.getItem(CARD_KEY) !== 'done' } catch { return false }
  })
  if (!shown) return null
  const done = () => { setShown(false); try { localStorage.setItem(CARD_KEY, 'done') } catch { /* kept for this visit only */ } }
  return (
    <div className="gh-card">
      <div className="gh-ring" aria-hidden="true"><i /><span><Instagram size={22} /></span><em><b /><b /><b /></em></div>
      <div className="gh-ctx">
        <div className="gh-tag"><span>New</span>21 Dec</div>
        <div className="gh-ct">Talk to us directly</div>
        <p>A question, a problem or an idea? Message Capital Friends on Instagram. I read and reply to every message. <b>– Jagadeesh</b></p>
      </div>
      <a className="gh-btn" href={INSTAGRAM_DM} target="_blank" rel="noopener noreferrer" onClick={done}><Instagram size={16} />Message on Instagram</a>
      <button type="button" className="gh-cx" aria-label="Close" onClick={done}><X size={16} /></button>
    </div>
  )
}
