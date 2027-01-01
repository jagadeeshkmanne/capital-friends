// The filter on a laptop (Reports, Actual spending): a panel over the side menu, from the top of the screen to its bottom, that stays
// until its button or Esc closes it. It is a little wider than the menu, so the page moves over by the rest (--side-over, used by
// components/Layout) and nothing is ever behind it. On a narrow window it lies over the page instead.
import { useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { PanelLeftClose, SlidersHorizontal } from 'lucide-react'

const W = 312
export default function LeftPanel({ onClose, label = 'What the report shows', children }) {
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })
  useEffect(() => { const key = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) close.current() }; document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key) }, [])
  useLayoutEffect(() => {
    const root = document.documentElement.style
    const fit = () => root.setProperty('--side-over', window.innerWidth - W >= 600 ? `${Math.max(0, W - (document.querySelector('.cf-app > .sm')?.offsetWidth || 0))}px` : '0px')
    fit(); window.addEventListener('resize', fit); return () => { window.removeEventListener('resize', fit); root.removeProperty('--side-over') }
  }, [])
  return createPortal(
    <aside className="rp-pop" aria-label={label}>
      <header><SlidersHorizontal size={17} /><b>Filter</b><small>Changes as you tick</small><button type="button" onClick={onClose} aria-label="Close the filter" title="Close (Esc)"><PanelLeftClose size={19} /></button></header>
      <div className="mf-page rp rp-in">{children}</div>
    </aside>, document.body)
}
