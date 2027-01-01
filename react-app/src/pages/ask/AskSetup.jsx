// Ask AI before it can talk: three steps to a free Google key, and "Save and test". With a key: which one it is, test it again, remove it.
import { useRef, useState } from 'react'
import { ArrowRight, Check, CircleAlert, ClipboardPaste, ExternalLink, KeyRound, LoaderCircle, Lock, Sparkles, X } from 'lucide-react'
import '../investments/mf/mf.css'
import './ask.css'
import { dropKey, saveKey, setSetup, useAsk } from './askStore'
import { clock } from './clock'

const SAYS = {
  shape: 'That is not a whole Google key. Copy it again at Google and paste it here.', key: 'Google does not accept this key. Copy it again, or create a new one at Google.', closed: 'Google does not let this key be used. Create a new key at Google and try that one.',
  billing: 'This key is from a Google project with billing, and that project has no credit. Create a new project, check that it says “Free tier”, and create the key in that one.',
  none: 'There is no key yet.', net: 'The test could not run. Check your internet and try again.', busy: 'Google is busy right now. Please try again in a minute.', empty: 'Gemini did not answer this time. Please try again.', minute: 'Google is busy right now. Please try again in a minute.',
}
const GETS = ['Your question', 'Names of your funds, stocks and goals', 'Percentages, returns and dates'], NEVER = ['Names of your family', 'Any rupee amount', 'PAN, account, folio and policy numbers', 'Shops and people you paid']

export default function AskSetup() {
  const { key } = useAsk(), [text, setText] = useState(''), [busy, setBusy] = useState(false), [said, setSaid] = useState(null), [steps, setSteps] = useState(!key.on), [sure, setSure] = useState(false), box = useRef(null)
  const test = async (k) => { if (busy) return; setBusy(true); setSaid(null); const r = await saveKey(k); setBusy(false); setSaid(r); if (r.ok || r.saved) { setText(''); setSteps(false) } }
  const paste = async () => { try { const t = (await navigator.clipboard.readText()).trim(); if (t) { setText(t); setSaid(null); return } } catch { /* not allowed: paste by hand */ } box.current?.focus() }
  const good = said && (said.ok || said.saved), note = said && <p className={`aq-said ${said.ok ? 'ok' : 'mid'}`} role="status">{said.ok ? <Check size={16} /> : <CircleAlert size={16} />}<span>{said.ok ? 'Your key works. Gemini answered the test.' : said.saved ? `Your key is right, and it is saved. Its free questions for today are used up. Gemini starts again ${clock(said.until)}.` : SAYS[said.why] || SAYS.busy}{said.why === 'billing' && <> <a href="https://aistudio.google.com/projects" target="_blank" rel="noopener noreferrer">Open Projects</a></>}{['busy', 'closed', 'empty'].includes(said.why) && said.code ? <small>Google’s answer: {said.code}{said.said ? `, ${said.said}` : ''}</small> : null}</span></p>
  if (!steps) return (
    <div className="mf-page aq"><div className="aq-set">
      <header><i className="aq-big"><KeyRound size={22} /></i><div><h2>{good && said.ok ? 'Ask AI is ready' : 'Google key'}</h2><p>Your key ends in <b>{key.last4}</b>. Gemini answers with it, free of charge.</p></div></header>
      {note}
      <div className="aq-two"><button type="button" className="mf-btn pri" onClick={() => setSetup(false)}>{good ? 'Start asking' : 'Back to the chat'}<ArrowRight size={16} /></button>{!(said && said.ok) && <button type="button" className="mf-btn" disabled={busy} onClick={() => test('')}>{busy ? <LoaderCircle size={16} className="aq-spin" /> : <Sparkles size={16} />}Test again</button>}</div>
      {!good && <div className="aq-rows"><button type="button" onClick={() => { setSteps(true); setSaid(null) }}>Use another key<ArrowRight size={15} /></button><a href="https://aistudio.google.com/rate-limit" target="_blank" rel="noopener noreferrer">See your free limit at Google<ExternalLink size={15} /></a>
        {sure ? <p><span>Remove the key? The chat then asks for a key again.</span><button type="button" className="x" disabled={busy} onClick={async () => { setBusy(true); const done = await dropKey(); setBusy(false); setSure(false); if (done) setSteps(true); else setSaid({ why: 'net' }) }}>Remove</button><button type="button" onClick={() => setSure(false)}>Keep</button></p> : <button type="button" className="x" onClick={() => setSure(true)}>Remove the key<X size={15} /></button>}</div>}
    </div></div>)
  return (
    <div className="mf-page aq"><div className="aq-set">
      <header><i className="aq-big"><Sparkles size={22} /></i><div><h2>Ask AI about your money</h2><p>Google’s Gemini answers from your own data. It needs a free key from Google, once. It takes about 2 minutes.</p></div></header>
      <ol>
        <li><i>1</i><div><b>Open Google’s Projects page</b><p>Sign in with your Google account and accept its terms. You must be 18 or older.</p><a className="mf-btn pri" href="https://aistudio.google.com/projects" target="_blank" rel="noopener noreferrer">Open Projects page<ExternalLink size={15} /></a></div></li>
        <li><i>2</i><div><b>Create a free project and its key</b>
          <ul><li>Press <b>Create a new project</b>. Any name is fine, for example Ask AI.</li><li>In its row, check that it says <b>Free tier</b>.</li><li>In the same row, press <b>Create API key</b>. Then copy the key.</li></ul>
          <div className="aq-pic" aria-hidden="true"><span>Ask AI</span><i>Free tier</i><em>Create API key</em></div></div></li>
        <li><i>3</i><div><b>Paste it here</b>
          <form className="aq-key" onSubmit={(e) => { e.preventDefault(); if (text.trim()) test(text.trim()) }}><input ref={box} value={text} onChange={(e) => { setText(e.target.value); setSaid(null) }} placeholder="Your Google key" aria-label="Your Google key" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} name="gemini-key" /><button type="button" className="aq-paste" onClick={paste}><ClipboardPaste size={15} />Paste</button></form>
          {note}<button type="button" className="mf-btn pri wide" disabled={busy || !text.trim()} onClick={() => test(text.trim())}>{busy ? <><LoaderCircle size={16} className="aq-spin" />Testing with Gemini…</> : 'Save and test'}</button></div></li>
      </ol>
      <p className="aq-free"><Check size={15} /><span><b>Free, and no card.</b> Do not press “Set up billing” or “Buy credits” at Google, and it can never cost you anything.</span></p>
      <div className="aq-safe"><section className="ok"><h3>Google gets</h3><ul>{GETS.map((t) => <li key={t}><Check size={14} />{t}</li>)}</ul></section><section><h3>Google never gets</h3><ul>{NEVER.map((t) => <li key={t}><X size={14} />{t}</li>)}</ul></section></div>
      <p className="aq-lock"><Lock size={14} /><span>On the free plan, Google says its people may read what is sent, and use it to improve its products. So the app takes out names and amounts first, and puts them back on your screen. Your key is kept in your own Google account. You can remove it any time.</span></p>
      {key.on && <button type="button" className="aq-backto" onClick={() => { setSteps(false); setSaid(null) }}>Keep the key I have</button>}
    </div></div>)
}
