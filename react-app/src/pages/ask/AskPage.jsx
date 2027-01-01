// Ask AI (/ask): the whole screen on a phone, the whole right-side section on a laptop. The earlier chats open in the panel the filters use
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { History, SquarePen } from 'lucide-react'
import { Sheet, setPhoneBar, useIsPhone } from '../../components/native'
import LeftPanel from '../reports/LeftPanel'
import '../reports/reports.css'
import AskChat from './AskChat'
import ChatList from './ChatList'
import { newChat, setSetup, useAsk } from './askStore'

export default function AskPage() {
  const { key, setup, talk } = useAsk(), phone = useIsPhone(), [open, setOpen] = useState(false), box = useRef(null), btn = useRef(null), on = !!key.on && !setup, said = talk.length > 0
  const close = () => { setOpen(false); btn.current?.focus({ preventScroll: true }) }
  useEffect(() => { setPhoneBar(on ? { right: <div className="aq-bar"><button type="button" aria-label="Earlier chats" onClick={() => setOpen(true)}><History size={20} /></button><button type="button" aria-label="New chat" disabled={!said} onClick={newChat}><SquarePen size={20} /></button></div> } : null); return () => setPhoneBar(null) }, [on, said])
  useEffect(() => () => setSetup(false), [])   // back to the chat next time, not to the key
  // the chat is as high as the screen below the bars, and its messages scroll inside it
  useLayoutEffect(() => {
    const e = box.current, fit = () => { let pad = 0; for (let q = e.parentElement; q && !/^(MAIN|ION-CONTENT|BODY)$/.test(q.tagName); q = q.parentElement) pad += parseFloat(getComputedStyle(q).paddingBottom) || 0; e.style.setProperty('--aq-h', `${Math.max(360, Math.floor(window.innerHeight - e.getBoundingClientRect().top - pad))}px`) }
    fit(); window.addEventListener('resize', fit); const t = setTimeout(fit, 400); return () => { clearTimeout(t); window.removeEventListener('resize', fit) }
  }, [])
  return (
    <div className="aq-page" ref={box}>
      {on && !phone && <div className="aq-top"><button ref={btn} type="button" aria-expanded={open} onClick={() => setOpen(!open)}><History size={16} />Chats</button><button type="button" disabled={!said} onClick={newChat}><SquarePen size={16} />New chat</button></div>}
      <AskChat />
      {phone ? <Sheet open={open && on} onClose={() => setOpen(false)} title="Chats"><div className="mf-page mf-sheet"><ChatList done={() => setOpen(false)} /></div></Sheet> : open && on && <LeftPanel onClose={close} label="Earlier chats" title="Chats" note="Only on this device" icon={History}><ChatList /></LeftPanel>}
    </div>
  )
}
