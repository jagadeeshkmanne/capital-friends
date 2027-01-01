// Ask AI on a laptop: a panel from the right, over whatever page is open, until its button or Esc closes it
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { Eraser, Sparkles, X } from 'lucide-react'
import AskChat from './AskChat'
import { clearAsk, closeAsk, useAsk } from './askStore'
export default function AskPanel() {
  const { open, talk } = useAsk(), { pathname } = useLocation(), on = open && pathname !== '/ask'
  useEffect(() => { if (!on) return undefined; const key = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) closeAsk() }; document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key) }, [on])
  if (!on) return null
  return createPortal(<aside className="aq-pop" aria-label="Ask AI"><header><i><Sparkles size={15} /></i><b>Ask AI</b>{talk.length > 0 && <button type="button" onClick={clearAsk} aria-label="Clear the chat" title="Clear the chat"><Eraser size={18} /></button>}<button type="button" onClick={closeAsk} aria-label="Close Ask AI" title="Close (Esc)"><X size={19} /></button></header><AskChat onGo={closeAsk} focus /></aside>, document.body)
}
