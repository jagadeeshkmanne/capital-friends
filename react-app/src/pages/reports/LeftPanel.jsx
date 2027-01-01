// The report's filter on a laptop: a panel that floats over the left side of the page and stays until its button (or Esc)
// closes it. It starts where the report starts and sticks under the top bar as the page scrolls. On a wide screen it takes
// the empty side of the page and the report moves over, so nothing is behind it.
//   page: a ref to the report. Only this small part is drawn again as the page scrolls; the report moves with --rp-by (reports.css)
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { PanelLeftClose, SlidersHorizontal } from 'lucide-react'

const W = 312
export default function LeftPanel({ page, onClose, children }) {
  const [at, setAt] = useState(null), close = useRef(onClose)
  useEffect(() => { close.current = onClose })
  useEffect(() => { const key = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) close.current() }; document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key) }, [])
  useLayoutEffect(() => {
    const el = page.current, main = el?.closest('main'); if (!el || !main) return
    const root = document.documentElement.style; let by = 0
    const look = () => {
      const m = main.getBoundingClientRect(), r = el.getBoundingClientRect(), x = r.left - by, room = m.width - 32 >= W + 14 + r.width, left = room ? Math.min(x, m.left + 16) : x
      by = room ? Math.max(0, left + W + 14 - x) : 0; root.setProperty('--rp-by', `${by}px`)
      setAt({ left, top: Math.max(m.top + 10, Math.min(r.top + 6, m.top + 190)) })
    }
    look(); const o = new ResizeObserver(look); o.observe(el); o.observe(main); main.addEventListener('scroll', look, { passive: true })
    return () => { o.disconnect(); main.removeEventListener('scroll', look); root.removeProperty('--rp-by') }
  }, [page])
  return at && createPortal(
    <aside className="rp-pop" style={at} aria-label="What the report shows">
      <header><SlidersHorizontal size={16} /><b>Filter</b><small>Changes as you tick</small><button type="button" onClick={onClose} aria-label="Close the filter" title="Close (Esc)"><PanelLeftClose size={18} /></button></header>
      <div className="mf-page rp rp-in">{children}</div>
    </aside>, document.body)
}
