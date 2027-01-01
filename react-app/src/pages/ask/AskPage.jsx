// Ask AI on its own page (/ask): a phone's whole screen. On a laptop the same chat is a panel over any page (AskPanel.jsx).
import { useEffect } from 'react'
import { Eraser } from 'lucide-react'
import { setPhoneBar } from '../../components/native'
import AskChat from './AskChat'
import { clearAsk, useAsk } from './askStore'
export default function AskPage() {
  const said = useAsk().talk.length > 0
  useEffect(() => { setPhoneBar(said ? { right: <button type="button" className="aq-clear" onClick={clearAsk}><Eraser size={15} />Clear</button> } : null); return () => setPhoneBar(null) }, [said])
  return <div className="aq-page">{said && <button type="button" className="aq-clear wide" onClick={clearAsk}><Eraser size={15} />Clear</button>}<AskChat /></div>
}
