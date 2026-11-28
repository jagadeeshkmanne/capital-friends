import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useData } from '../context/DataContext'
import { openFeedback } from './FeedbackForm'
import { popupOpen } from './FoundUsDialog'

// Phones: the feedback button in the top bar is an icon, so point at it once: "Problem or idea? Tap here any time."
// Once per device, after the welcome question is answered, when nothing else is open. Hides after 9 s or on any tap.
const KEY = 'cf_feedback_tip'

export default function FeedbackTip() {
  const { settings } = useData()
  const [pos, setPos] = useState(null)   // { top, right, arrow }
  const welcomed = !!settings?.FoundUsVia

  useEffect(() => {
    if (!welcomed) return
    try { if (localStorage.getItem(KEY)) return } catch { return }
    let calm = 0, hide = 0
    const t = setInterval(() => {
      const b = document.getElementById('cf-feedback-btn')
      if (!b || document.hidden || popupOpen()) { calm = 0; return }
      calm += 1000
      if (calm < 4000) return
      clearInterval(t)
      const r = b.getBoundingClientRect()
      if (!r.width) return
      try { localStorage.setItem(KEY, '1') } catch { /* ignore */ }
      const right = Math.max(8, window.innerWidth - r.right - 4)
      setPos({ top: r.bottom + 8, right, arrow: Math.max(12, window.innerWidth - (r.left + r.width / 2) - right - 7) })
      hide = setTimeout(() => setPos(null), 9000)
    }, 1000)
    return () => { clearInterval(t); clearTimeout(hide) }
  }, [welcomed])

  useEffect(() => {
    if (!pos) return
    const off = (e) => { if (!e.target.closest?.('.cf-ftip')) setPos(null) }
    document.addEventListener('pointerdown', off, true)
    return () => document.removeEventListener('pointerdown', off, true)
  }, [pos])

  if (!pos) return null
  return createPortal(
    <button type="button" className="cf-ftip" style={{ top: pos.top, right: pos.right }} onClick={() => { setPos(null); openFeedback('issue') }}>
      <style>{CSS}</style>
      <span className="cf-ftip-arrow" style={{ right: pos.arrow }} />
      Problem or idea? Tap here any time.
    </button>,
    document.body
  )
}

const CSS = `
.cf-ftip { position:fixed; z-index:9999; max-width:230px; padding:9px 12px; border:0; border-radius:12px; background:#7c3aed; color:#fff; font-family:inherit; font-size:13px; font-weight:600; line-height:1.35; text-align:left; box-shadow:0 10px 30px rgba(0,0,0,.35); animation:cf-ftip-in .35s ease-out, cf-ftip-bob 1.8s ease-in-out .4s 3 }
.cf-ftip-arrow { position:absolute; top:-6px; width:14px; height:14px; background:#7c3aed; border-radius:3px; transform:rotate(45deg) }
@keyframes cf-ftip-in { from { opacity:0; transform:translateY(-6px) } }
@keyframes cf-ftip-bob { 50% { transform:translateY(3px) } }
@media (prefers-reduced-motion:reduce) { .cf-ftip { animation:none } }
`
