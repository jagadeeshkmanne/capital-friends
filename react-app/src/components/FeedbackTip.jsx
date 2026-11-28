import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useData } from '../context/DataContext'
import { openFeedback } from './FeedbackForm'
import { popupOpen } from './FoundUsDialog'

// Points at the Feedback button (phone: top bar, computer: side menu): "Problem or idea? Tap here any time."
// Shown each time the app is opened, up to 5 times a day on each device, every day (after the welcome question, when
// nothing else is open), for 15 seconds. Never again once the person taps "Got it" or sends feedback; opening the form
// only hides it for this visit.
const KEY = 'cf_feedback_tip_v2'   // 'count|day' (times shown on that day), or 'done'
const MAX_SHOWS = 5                // a day
let shownThisLoad = false

const read = () => { try { return localStorage.getItem(KEY) || '0' } catch { return 'done' } }
const write = (v) => { try { localStorage.setItem(KEY, v) } catch { /* ignore */ } }
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }
const shownToday = () => { const [n, day] = read().split('|'); return day === today() ? Number(n) || 0 : 0 }   // an older plain count: a new day

function place() {
  const r = document.getElementById('cf-feedback-btn')?.getBoundingClientRect()
  if (!r || !r.width) return null
  if (r.left < window.innerWidth / 3) return { side: 'right', left: r.right + 12, top: Math.max(8, r.top + r.height / 2 - 19) }   // web side menu
  const right = Math.max(8, window.innerWidth - r.right - 4)
  return { side: 'below', top: r.bottom + 8, right, arrow: Math.max(12, window.innerWidth - (r.left + r.width / 2) - right - 7) }   // phone top bar
}

export default function FeedbackTip() {
  const { settings } = useData()
  const [pos, setPos] = useState(null)
  const welcomed = !!settings?.FoundUsVia
  const touch = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches

  // the feedback form opened: hide for now; feedback sent: they know where it is, never point at it again
  useEffect(() => {
    const opened = () => setPos(null)
    const sent = () => { write('done'); setPos(null) }
    window.addEventListener('cf:feedback', opened)
    window.addEventListener('cf:feedback-sent', sent)
    return () => { window.removeEventListener('cf:feedback', opened); window.removeEventListener('cf:feedback-sent', sent) }
  }, [])

  useEffect(() => {
    if (!welcomed || shownThisLoad) return
    if (read() === 'done' || shownToday() >= MAX_SHOWS) return
    let calm = 0, hide = 0
    const t = setInterval(() => {
      if (document.hidden || popupOpen() || !document.getElementById('cf-feedback-btn')) { calm = 0; return }
      calm += 1000
      if (calm < 3000) return
      clearInterval(t)
      const p = place()
      if (!p) return
      shownThisLoad = true
      write(`${shownToday() + 1}|${today()}`)
      setPos(p)
      hide = setTimeout(() => setPos(null), 15000)
    }, 1000)
    const onResize = () => setPos((cur) => (cur ? place() || cur : cur))
    window.addEventListener('resize', onResize)
    return () => { clearInterval(t); clearTimeout(hide); window.removeEventListener('resize', onResize) }
  }, [welcomed])

  if (!pos) return null
  return createPortal(
    <div className="cf-ftip" role="status" style={pos.side === 'right' ? { top: pos.top, left: pos.left } : { top: pos.top, right: pos.right }}>
      <style>{CSS}</style>
      <span className={`cf-ftip-arrow${pos.side === 'right' ? ' l' : ''}`} style={pos.side === 'right' ? undefined : { right: pos.arrow }} />
      <button type="button" className="cf-ftip-go" onClick={() => openFeedback('rate')}>Problem or idea? {touch ? 'Tap' : 'Click'} here any time.</button>
      <button type="button" className="cf-ftip-x" aria-label="Got it" title="Got it" onClick={() => { write('done'); setPos(null) }}><X size={14} /></button>
    </div>,
    document.body
  )
}

const CSS = `
.cf-ftip { position:fixed; z-index:9999; display:flex; align-items:center; gap:6px; max-width:280px; padding:4px 4px 4px 12px; border-radius:12px; background:#7c3aed; color:#fff; box-shadow:0 10px 30px rgba(0,0,0,.35); animation:cf-ftip-in .35s ease-out, cf-ftip-bob 1.8s ease-in-out .4s 3 }
.cf-ftip-arrow { position:absolute; top:-6px; width:14px; height:14px; background:#7c3aed; border-radius:3px; transform:rotate(45deg) }
.cf-ftip-arrow.l { top:12px; left:-6px }
.cf-ftip-go { padding:5px 0; border:0; background:transparent; color:#fff; font-family:inherit; font-size:13px; font-weight:600; line-height:1.35; text-align:left; cursor:pointer }
.cf-ftip-x { flex:none; width:28px; height:28px; border:0; border-radius:8px; background:rgba(255,255,255,.15); color:#fff; display:grid; place-items:center; cursor:pointer }
.cf-ftip-x:hover { background:rgba(255,255,255,.25) }
@keyframes cf-ftip-in { from { opacity:0; transform:translateY(-6px) } }
@keyframes cf-ftip-bob { 50% { transform:translateY(3px) } }
@media (prefers-reduced-motion:reduce) { .cf-ftip { animation:none } }
`
