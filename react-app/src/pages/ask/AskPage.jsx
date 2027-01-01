// Ask AI (/ask): the whole screen on a phone, the whole right-side section on a laptop, as the other pages
import { useEffect } from 'react'
import { Eraser } from 'lucide-react'
import { setPhoneBar } from '../../components/native'
import AskChat from './AskChat'
import { clearAsk, setSetup, useAsk } from './askStore'
export default function AskPage() {
  const said = useAsk().talk.length > 0
  useEffect(() => { setPhoneBar(said ? { right: <button type="button" className="aq-clear" onClick={clearAsk}><Eraser size={15} />Clear</button> } : null); return () => setPhoneBar(null) }, [said])
  useEffect(() => () => setSetup(false), [])   // back to the chat next time, not to the key
  return <div className="aq-page">{said && <button type="button" className="aq-clear wide" onClick={clearAsk}><Eraser size={15} />Clear</button>}<AskChat /></div>
}
