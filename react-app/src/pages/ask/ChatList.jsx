// The earlier chats: a tap opens one, the bin deletes it. They are kept in this browser only (keptChats.js)
import { useState } from 'react'
import { SquarePen, Trash2 } from 'lucide-react'
import { dropChat, dropChats, newChat, openChat, useAsk } from './askStore'
import { dayName, hour, inParts } from './keptChats'

export default function ChatList({ done = () => {} }) {
  const { chats, id } = useAsk(), [sure, setSure] = useState('')
  return (
    <div className="aq-list-of">
      <button type="button" className="new" onClick={() => { newChat(); done() }}><SquarePen size={16} />New chat</button>
      {inParts(chats).map(([part, l]) => <section key={part}><h3>{part}</h3>{l.map((c) => (
        <div key={c.id} className={c.id === id ? 'on' : ''}>
          {sure === c.id ? <p><span>Delete this chat?</span><button type="button" className="x" onClick={() => { setSure(''); dropChat(c.id) }}>Delete</button><button type="button" onClick={() => setSure('')}>Keep</button></p>
            : <><button type="button" onClick={() => { openChat(c.id); done() }}><span>{c.title}</span><small>{part === 'Today' || part === 'Yesterday' ? hour(c.at) : dayName(c.at)}</small></button><button type="button" className="bin" aria-label={`Delete ${c.title}`} onClick={() => setSure(c.id)}><Trash2 size={15} /></button></>}
        </div>))}</section>)}
      {!chats.length && <p className="none">Your chats will be listed here.</p>}
      <footer>Kept only on this device, and removed when you sign out.{chats.length > 1 && (sure === 'all' ? <span>Delete all {chats.length}? <button type="button" className="x" onClick={() => { setSure(''); dropChats(); done() }}>Delete all</button> <button type="button" onClick={() => setSure('')}>Keep</button></span> : <button type="button" onClick={() => setSure('all')}>Delete all chats</button>)}</footer>
    </div>
  )
}
