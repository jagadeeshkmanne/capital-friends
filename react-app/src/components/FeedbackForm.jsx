import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { CircleAlert, Lightbulb, MessageCircle, Paperclip, X, FileText, Frown, Annoyed, Meh, Smile, Laugh, Youtube, Instagram, Share2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import * as api from '../services/api'
import Mascot from './Mascot'
import { YOUTUBE_URL, INSTAGRAM_URL } from './FollowCard'

// Feedback from anywhere in the app: openFeedback('rate' | 'issue' | 'feature', opts). One screen for everything:
// the five faces on top (one tap is enough), then an optional message marked as a problem, an idea or a comment,
// with screenshots. One <FeedbackHost /> (in Layout) shows it: a bottom sheet on phones, a dialog on the web.
// Faces: rating:save (gas-webapp/AppFeedback.js). Problems and ideas: sent to the developer with the user's own Gmail
// (sendFeedback_ in gas-webapp/FoundUs.js), with attachments. A comment is saved with the rating.
// opts: ask (asked by itself, see FeedbackAsk: shows "Not now"), text (pre-filled message, e.g. an error toast's Report),
// onSent(), onClose(sent).

export const DEV_EMAIL = 'capital.friends.dev@gmail.com'
const MAX_FILES = 5
const MAX_BYTES = 7 * 1024 * 1024   // all files together; they travel inside one request to Apps Script
const ACCEPT = 'image/*,video/*,.pdf,.csv,.xls,.xlsx,.txt'
const OK_TYPE = /^(image\/|video\/|application\/pdf|text\/(csv|plain)|application\/vnd\.ms-excel|application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet)/
const EXT_TYPE = { pdf: 'application/pdf', csv: 'text/csv', txt: 'text/plain', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }

// the five faces (score 1-5)
export const FACES = [
  { s: 1, label: 'Not good', Icon: Frown, c: '#f87171' },
  { s: 2, label: 'Could be better', Icon: Annoyed, c: '#fb923c' },
  { s: 3, label: 'Okay', Icon: Meh, c: '#fbbf24' },
  { s: 4, label: 'Good', Icon: Smile, c: '#34d399' },
  { s: 5, label: 'Love it', Icon: Laugh, c: '#a78bfa' },
]
// what the message is about: a problem and an idea are emailed to the developer; a comment goes with the rating
const TOPICS = [
  { k: 'issue', label: 'A problem', Icon: CircleAlert },
  { k: 'feature', label: 'An idea', Icon: Lightbulb },
  { k: 'comment', label: 'A comment', Icon: MessageCircle },
]
const APP_URL = 'https://capitalfriends.in'

export function openFeedback(kind = 'rate', opts = {}) {
  window.dispatchEvent(new CustomEvent('cf:feedback', { detail: { kind: kind === 'issue' || kind === 'feature' ? kind : 'rate', ...opts } }))
}

export default function FeedbackHost() {
  const [req, setReq] = useState(null)   // { kind, ask, text, onSent, onClose, n }
  useEffect(() => {
    const on = (e) => setReq((r) => ({ ...e.detail, n: (r?.n || 0) + 1 }))
    window.addEventListener('cf:feedback', on)
    window.cfFeedbackReady = true   // error toasts show a Report button only where this form can open
    return () => { window.removeEventListener('cf:feedback', on); window.cfFeedbackReady = false }
  }, [])
  if (!req) return null
  return createPortal(<FeedbackSheet key={req.n} req={req} onClose={(sent) => { req.onClose?.(sent); setReq(null) }} />, document.body)
}

const kb = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1).replace(/\.0$/, '') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB')
const extOf = (n) => (String(n).split('.').pop() || '').toLowerCase()
const pageName = (p) => {
  if (!p || p === '/' || p === '/dashboard') return 'Dashboard'
  const last = p.split('/').filter(Boolean).pop() || ''
  const t = last.replace(/-/g, ' ')
  return t.charAt(0).toUpperCase() + t.slice(1)
}
const deviceName = () => {
  const ua = navigator.userAgent
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iPhone' : /Mac OS X/i.test(ua) ? 'Mac' : /Windows/i.test(ua) ? 'Windows' : /Linux/i.test(ua) ? 'Linux' : 'Device'
  const br = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser'
  return `${os} · ${br}`
}
const appVersion = () => document.querySelector('script[type="module"][src*="/assets/"]')?.getAttribute('src')?.split('/').pop()?.replace(/\.js$/, '') || ''

function FeedbackSheet({ req, onClose }) {
  const { pathname } = useLocation()
  const { user } = useAuth()
  const entry = req.kind                       // rate | issue | feature: how it was opened
  const [score, setScore] = useState(0)        // 0 = no face picked
  const [topic, setTopic] = useState(entry === 'rate' ? '' : entry)   // '' = not chosen yet
  const [text, setText] = useState(req.text || '')
  const [files, setFiles] = useState([])       // { id, name, type, size, data, url }
  const [err, setErr] = useState('')
  const [state, setState] = useState('')       // '' | reading | sending | sent
  const [done, setDone] = useState(null)       // what was sent: { message, kind }
  const [copied, setCopied] = useState(false)
  const [shared, setShared] = useState(false)
  const [shown, setShown] = useState(false)
  const m = useRef(null), mOk = useRef(null), sentRef = useRef(false), ratedRef = useRef(false), drop = useRef(null)
  const msg = text.trim()
  // what the message is: picked by the person, else a guess from the face (a happy face writes a comment)
  const kind = topic || (score >= 4 ? 'comment' : score ? 'issue' : msg ? 'issue' : '')
  const mailed = msg.length >= 5 && (kind === 'issue' || kind === 'feature')   // goes to the developer by email
  const withFiles = kind !== 'comment'
  const canSend = score > 0 || mailed
  const total = files.reduce((s, f) => s + f.size, 0)
  const mood = !score ? (entry === 'issue' ? 'sad' : entry === 'feature' ? 'think' : 'curious') : score <= 2 ? 'sad' : score === 3 ? 'think' : 'happy'
  const title = req.ask ? 'How is Capital Friends working for you?' : entry === 'issue' ? 'Report an issue' : entry === 'feature' ? 'Request a feature' : 'How do you like Capital Friends?'
  const sub = entry === 'rate' ? 'Pick a face. Add a problem or an idea if you have one.' : 'We read every message and reply by email.'

  const replay = (el, cls) => { if (!el) return; el.classList.remove(cls); void el.getBoundingClientRect(); el.classList.add(cls) }
  useEffect(() => { requestAnimationFrame(() => setShown(true)) }, [])
  useEffect(() => { const t = setTimeout(() => m.current?.classList.remove('wave'), 1600); return () => clearTimeout(t) }, [])
  useEffect(() => { if (score) replay(m.current, 'hop') }, [score])
  useEffect(() => () => files.forEach((f) => f.url && URL.revokeObjectURL(f.url)), []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = o } }, [])
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape' && state !== 'sending') close() }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  })

  function close() { if (state === 'sending') return; setShown(false); setTimeout(() => onClose(sentRef.current), 220) }

  function addFiles(list) {
    setErr('')
    const picked = Array.from(list || [])
    let n = files.length, bytes = total
    const keep = []
    for (const f of picked) {
      const type = f.type || EXT_TYPE[extOf(f.name)] || ''
      if (n >= MAX_FILES) { setErr(`You can attach up to ${MAX_FILES} files.`); break }
      if (!OK_TYPE.test(type)) { setErr(`${f.name}: please attach images, videos, PDF, CSV or Excel files.`); continue }
      if (bytes + f.size > MAX_BYTES) { setErr(`${f.name} is too big. All files together must be under ${kb(MAX_BYTES)}.`); continue }
      n++; bytes += f.size; keep.push({ f, type })
    }
    if (!keep.length) return
    setState('reading')
    Promise.all(keep.map(({ f, type }) => new Promise((res) => {
      const r = new FileReader()
      r.onload = () => res({ id: Math.random().toString(36).slice(2), name: f.name, type, size: f.size, data: String(r.result).split(',')[1] || '', url: /^image\//.test(type) ? URL.createObjectURL(f) : '' })
      r.onerror = () => res(null)
      r.readAsDataURL(f)
    }))).then((out) => { setFiles((cur) => [...cur, ...out.filter(Boolean)]); setState('') })
  }
  function removeFile(id) {
    setFiles((cur) => { const x = cur.find((f) => f.id === id); if (x?.url) URL.revokeObjectURL(x.url); return cur.filter((f) => f.id !== id) })
  }

  async function send() {
    if (!canSend || state) return
    setState('sending'); setErr('')
    try {
      if (mailed) {
        await api.sendFeedback({
          kind, message: msg, page: pathname, device: navigator.userAgent, deviceShort: deviceName(), version: appVersion(),
          attachments: files.map((f) => ({ name: f.name, type: f.type, data: f.data })),
        })
      }
      if (score && !ratedRef.current) {
        try {
          await api.saveRating({ score, note: mailed ? '' : msg.slice(0, 500), page: pathname, device: deviceName(), version: appVersion() })
          ratedRef.current = true
        } catch (e) { if (!mailed) throw e }   // the email already went: don't ask them to send it again
      }
      sentRef.current = true
      window.dispatchEvent(new CustomEvent('cf:feedback-sent'))   // FeedbackTip: they have used it, stop pointing at it
      setDone({ message: mailed, kind })
      setState('sent'); req.onSent?.()
      setTimeout(() => replay(mOk.current, 'leap'), 30)
    } catch (e) {
      setState('')
      setErr((e && e.message) || `Could not send. Please email ${DEV_EMAIL}.`)
    }
  }
  function share() {
    const ok = () => { setShared(true); setTimeout(() => setShared(false), 1800) }
    if (navigator.share) { navigator.share({ title: 'Capital Friends', text: 'A free family portfolio tracker. Your data stays in your own Google Sheet.', url: APP_URL }).catch(() => {}); return }
    try { navigator.clipboard.writeText(APP_URL).then(ok, ok) } catch { ok() }
  }
  function copy() {
    const ok = () => { setCopied(true); setTimeout(() => setCopied(false), 1500) }
    try { navigator.clipboard.writeText(DEV_EMAIL).then(ok, ok) } catch { ok() }
  }

  const label = kind === 'issue' ? 'What went wrong?' : kind === 'feature' ? 'What would you like?' : kind === 'comment' ? 'Your comment' : 'Anything to tell us?'
  const optional = !kind || kind === 'comment'
  const hint = kind === 'issue' ? 'What did you do, what happened, and what did you expect?' : kind === 'feature' ? 'Describe the idea. How would it help your family?'
    : kind === 'comment' ? (score >= 4 ? 'What do you like most?' : 'What was hard, confusing or missing?') : 'A problem, an idea, or anything else'

  return (
    <div className={`cff-ov${shown ? ' show' : ''}`} role="dialog" aria-modal="true" aria-labelledby="cff-title" onClick={(e) => { if (e.target === e.currentTarget) close() }}>
      <style>{CSS}</style>
      <div className="cff-f">
        <div className="cff-grab" />
        {state === 'sent' ? (
          <div className="cff-ok">
            <Mascot refEl={mOk} mood={score && score <= 2 ? 'happy' : 'cheer'} wave={false} className="cff-m-big" />
            <h3>{done?.message ? 'Sent. Thank you!' : 'Thank you!'}</h3>
            {done?.message ? (
              <p>{done.kind === 'issue' ? "We'll look into it and reply to you by email." : "We'll think about it and reply to you by email."}{user?.email ? <><br /><span className="cff-dim">Replies go to {user.email}</span></> : null}</p>
            ) : score >= 4 ? (
              <p>Glad it helps your family. New features and money tips come out on YouTube and Instagram first.</p>
            ) : (
              <p>Thanks for telling us. We read every answer and work on what people find hard.{msg && user?.email ? <><br /><span className="cff-dim">We may email {user.email} to understand more.</span></> : null}</p>
            )}
            {score >= 4 && (<>
              <div className="cff-follow">
                <a href={YOUTUBE_URL} target="_blank" rel="noopener noreferrer" className="yt"><Youtube size={16} />YouTube</a>
                <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="ig"><Instagram size={16} />Instagram</a>
              </div>
              <button type="button" className="cff-link" onClick={share}><Share2 size={14} />{shared ? 'Link copied' : 'Share Capital Friends with a friend'}</button>
            </>)}
            {!done?.message && score > 0 && score <= 3 && (
              <button type="button" className="cff-link" onClick={() => { setTopic('issue'); setDone(null); setState('') }}><CircleAlert size={14} />Something broken? Report it with screenshots</button>
            )}
            <button type="button" className="cff-send" onClick={close}>Done</button>
          </div>
        ) : (<>
          <div className="cff-h">
            <Mascot refEl={m} mood={mood} className="cff-m" />
            <div className="cff-ht">
              <h3 id="cff-title">{title}</h3>
              <p>{sub}</p>
            </div>
            <button type="button" className="cff-x" onClick={close} aria-label="Close"><X size={16} /></button>
          </div>
          <div className="cff-b">
            <div>
              {entry !== 'rate' && <p className="cff-q">How do you like the app overall? <span>(optional)</span></p>}
              <div className="cff-faces" role="radiogroup" aria-label="How do you like Capital Friends?">
                {FACES.map(({ s, label: fl, Icon, c }) => (
                  <button key={s} type="button" role="radio" aria-checked={score === s} className={score === s ? 'on' : ''} style={{ '--c': c }} onClick={() => setScore(score === s ? 0 : s)}>
                    <Icon size={30} strokeWidth={1.8} /><span>{fl}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="cff-msg">
              <label className="cff-l" htmlFor="cff-text"><span>{label}{optional && <em>(optional)</em>}</span><span className="cff-cnt">{text.length} / 4000</span></label>
              {!kind && <p className="cff-msub">Report a problem, share an idea, or leave a comment.</p>}
              <div className="cff-topics" role="radiogroup" aria-label="What is it about?">
                {TOPICS.map(({ k, label: tl, Icon }) => (
                  <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''}
                    disabled={k === 'comment' && !score} title={k === 'comment' && !score ? 'Pick a face first' : undefined} onClick={() => setTopic(k)}>
                    <Icon size={13} />{tl}
                  </button>
                ))}
              </div>
              <textarea id="cff-text" value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} placeholder={hint} />
            </div>
            {withFiles && files.length < MAX_FILES && (
              <label ref={drop} className="cff-drop"
                onDragOver={(e) => { e.preventDefault(); drop.current?.classList.add('drag') }}
                onDragLeave={() => drop.current?.classList.remove('drag')}
                onDrop={(e) => { e.preventDefault(); drop.current?.classList.remove('drag'); addFiles(e.dataTransfer.files) }}>
                <span className="cff-di"><Paperclip size={18} /></span>
                <span><b>{state === 'reading' ? 'Adding…' : 'Add screenshots or files (optional)'}</b>
                  <span>Images, video, PDF, CSV, Excel · up to {MAX_FILES} files, {kb(MAX_BYTES)}</span></span>
                <input type="file" multiple accept={ACCEPT} onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
              </label>
            )}
            {withFiles && files.length > 0 && (
              <div className="cff-files">
                {files.map((f) => (
                  <div key={f.id} className="cff-file">
                    <span className="cff-th">{f.url ? <img src={f.url} alt="" /> : <><FileText size={14} /><small>{extOf(f.name).toUpperCase().slice(0, 4)}</small></>}</span>
                    <span className="cff-nm"><span>{f.name}</span><small>{kb(f.size)}</small></span>
                    <button type="button" onClick={() => removeFile(f.id)} aria-label={`Remove ${f.name}`}><X size={15} /></button>
                  </div>
                ))}
                <div className="cff-meter"><span>{files.length} of {MAX_FILES} files</span><span>{kb(total)} of {kb(MAX_BYTES)}</span></div>
              </div>
            )}
            {err && <p className="cff-err">{err}</p>}
            {mailed && (
              <div className="cff-ctx" title="Added to your message so we can find the problem faster">
                <span>Page: {pageName(pathname)}</span><span>{deviceName()}</span>{appVersion() && <span>App {appVersion().replace(/^index-/, '')}</span>}
              </div>
            )}
            <button type="button" className="cff-send" disabled={!canSend || !!state} onClick={send}>
              {state === 'sending' ? <><span className="cff-spin" />Sending…</> : 'Send'}
            </button>
            <p className="cff-foot">
              {req.ask && <><button type="button" className="cff-later" onClick={close}>Not now</button><br /></>}
              {mailed ? 'Sent from your Gmail, so we can reply to you. Files go only to the Capital Friends developer.' : 'Sent with your name and email, so we can follow up.'}<br />
              Or write to <span className="select-all">{DEV_EMAIL}</span> <button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
            </p>
          </div>
        </>)}
      </div>
    </div>
  )
}

const CSS = `
.cff-ov { --cff-line:rgba(148,163,184,.24); position:fixed; inset:0; z-index:100001; display:flex; align-items:center; justify-content:center; padding:16px; background:rgba(4,7,18,.62); backdrop-filter:blur(3px); opacity:0; transition:opacity .2s }
.cff-ov.show { opacity:1 }
.cff-ov *, .cff-ov *::before, .cff-ov *::after { box-sizing:border-box }
.cff-f { width:100%; max-width:480px; max-height:calc(100dvh - 32px); overflow:auto; background:var(--bg-card); border:1px solid var(--cff-line); border-radius:18px; box-shadow:0 24px 60px rgba(0,0,0,.35); color:var(--text-primary); transform:translateY(20px); transition:transform .3s cubic-bezier(.2,.8,.2,1) }
.cff-ov.show .cff-f { transform:none }
.cff-grab { display:none }
@media (max-width:1023.98px) {
  .cff-ov { align-items:flex-end; padding:0 }
  .cff-f { max-width:none; border-radius:24px 24px 0 0; max-height:94dvh; transform:translateY(100%); padding-bottom:env(safe-area-inset-bottom) }
  .cff-grab { display:block; width:36px; height:4px; border-radius:4px; background:var(--cff-line); margin:8px auto 0 }
}
.cff-h { position:relative; display:flex; align-items:center; gap:10px; padding:14px 18px 12px; background:linear-gradient(180deg,rgba(139,92,246,.16),rgba(139,92,246,.02)) }
.cff-h .cfq-m.cff-m { width:70px; height:72px }
.cff-ht { min-width:0; padding-right:30px }
.cff-ht h3 { margin:0; font-size:18px; font-weight:700; letter-spacing:-.01em; color:var(--text-primary) }
.cff-ht p { margin:2px 0 0; font-size:12.5px; color:var(--text-dim) }
.cff-x { position:absolute; top:12px; right:12px; width:30px; height:30px; border-radius:50%; border:0; background:var(--bg-inset); color:var(--text-dim); display:grid; place-items:center; cursor:pointer }
.cff-b { padding:14px 18px 18px; display:flex; flex-direction:column; gap:12px }
.cff-l { display:flex; justify-content:space-between; font-size:12.5px; font-weight:600; color:var(--text-muted) }
.cff-cnt { font-weight:400; color:var(--text-dim) }
.cff-b textarea { display:block; width:100%; min-height:104px; resize:vertical; margin-top:6px; padding:11px 12px; border-radius:10px; border:1px solid var(--cff-line); background:var(--bg-inset); color:var(--text-primary); font:inherit; font-size:14px; line-height:1.45; outline:none }
.cff-b textarea:focus { border-color:#8b5cf6 }
.cff-drop { display:flex; align-items:center; gap:12px; padding:12px; border-radius:12px; border:1.5px dashed var(--cff-line); cursor:pointer; transition:border-color .15s, background .15s }
.cff-drop:hover, .cff-drop.drag { border-color:#8b5cf6; background:rgba(139,92,246,.08) }
.cff-drop input { display:none }
.cff-di { width:38px; height:38px; border-radius:10px; background:rgba(139,92,246,.14); color:#a78bfa; display:grid; place-items:center; flex:none }
.cff-drop b { display:block; font-size:13.5px; color:var(--text-primary) }
.cff-drop span span { font-size:12px; color:var(--text-dim) }
.cff-files { display:flex; flex-direction:column; gap:6px }
.cff-file { display:flex; align-items:center; gap:10px; padding:7px 8px; border-radius:10px; background:var(--bg-inset); animation:cff-pop .25s ease-out }
.cff-th { width:36px; height:36px; border-radius:7px; flex:none; overflow:hidden; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:1px; background:var(--bg-card); color:var(--text-dim) }
.cff-th small { font-size:8.5px; font-weight:700 }
.cff-th img { width:100%; height:100%; object-fit:cover }
.cff-nm { min-width:0; flex:1; display:flex; flex-direction:column }
.cff-nm span { font-size:13px; font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--text-primary) }
.cff-nm small { font-size:11.5px; color:var(--text-dim) }
.cff-file button { width:30px; height:30px; flex:none; border:0; border-radius:8px; background:transparent; color:var(--text-dim); display:grid; place-items:center; cursor:pointer }
.cff-file button:hover { color:#f87171 }
.cff-meter { display:flex; justify-content:space-between; font-size:11.5px; color:var(--text-dim) }
.cff-err { margin:0; font-size:12.5px; color:#f87171 }
.cff-ctx { display:flex; flex-wrap:wrap; gap:6px; font-size:11.5px; color:var(--text-dim) }
.cff-ctx span { padding:3px 8px; border-radius:20px; background:var(--bg-inset) }
.cff-send { width:100%; padding:13px; border:0; border-radius:11px; background:#7c3aed; color:#fff; font-size:14.5px; font-weight:600; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:8px }
.cff-send:hover:not(:disabled) { background:#8b5cf6 } .cff-send:disabled { opacity:.4; cursor:not-allowed }
.cff-spin { width:15px; height:15px; border-radius:50%; border:2px solid rgba(255,255,255,.4); border-top-color:#fff; animation:cff-spin .7s linear infinite }
.cff-foot { margin:-2px 0 0; text-align:center; font-size:11.5px; color:var(--text-dim); line-height:1.6 }
.cff-foot .select-all { font-weight:600; color:var(--text-muted) }
.cff-foot button { margin-left:4px; padding:1px 8px; border-radius:6px; border:1px solid var(--cff-line); background:transparent; color:var(--text-muted); font-size:11px; font-weight:600; cursor:pointer }
.cff-ok { padding:26px 22px 24px; text-align:center; animation:cff-pop .35s ease-out }
.cff-ok .cfq-m.cff-m-big { width:96px; height:100px; margin:0 auto; display:block }
.cff-ok h3 { margin:6px 0 4px; font-size:19px; font-weight:700; color:var(--text-primary) }
.cff-ok p { margin:0 0 18px; font-size:13px; color:var(--text-dim); line-height:1.5 }
.cff-dim { font-size:12px; opacity:.85 }
.cff-faces { display:grid; grid-template-columns:repeat(5,1fr); gap:6px }
.cff-faces button { display:flex; flex-direction:column; align-items:center; gap:5px; padding:10px 2px 8px; border-radius:12px; border:1.5px solid var(--cff-line); background:transparent; color:var(--text-dim); cursor:pointer; transition:transform .15s, border-color .15s, background .15s, color .15s }
.cff-faces button span { font-size:11px; font-weight:600; line-height:1.2; text-align:center }
.cff-faces button:hover { color:var(--c); border-color:var(--c) }
.cff-faces button.on { color:var(--c); border-color:var(--c); background:color-mix(in srgb, var(--c) 14%, transparent); transform:scale(1.06) }
.cff-link { display:flex; align-items:center; justify-content:center; gap:6px; margin:0 auto; padding:6px 10px; border:0; border-radius:8px; background:transparent; color:#a78bfa; font-size:13px; font-weight:600; cursor:pointer }
.cff-link:hover { background:rgba(139,92,246,.1) }
.cff-follow { display:flex; gap:8px; margin:0 0 10px }
.cff-follow a { flex:1; display:flex; align-items:center; justify-content:center; gap:6px; padding:10px; border-radius:10px; color:#fff; font-size:13.5px; font-weight:600; text-decoration:none }
.cff-follow a.yt { background:#dc2626 }
.cff-follow a.ig { background:linear-gradient(45deg,#f59e0b,#ec4899,#8b5cf6) }
.cff-foot .cff-later { margin:0 0 4px; padding:4px 10px; border:0; background:transparent; color:var(--text-muted); font-size:13px; font-weight:600; text-decoration:underline }
.cff-ico { display:inline; vertical-align:-2px }
.cff-ok .cff-link { margin-bottom:4px }
.cff-ok .cff-send { margin-top:10px }
.cff-msg { padding:12px; border-radius:14px; border:1.5px solid rgba(139,92,246,.45); background:rgba(139,92,246,.07) }
.cff-msg .cff-l > span:first-child { font-size:14px; font-weight:700; color:var(--text-primary) }
.cff-l em { margin-left:5px; font-style:normal; font-weight:400; color:var(--text-dim) }
.cff-msub { margin:2px 0 0; font-size:12.5px; color:var(--text-muted) }
.cff-msg textarea { background:var(--bg-card) }
.cff-q { margin:0 0 7px; font-size:12.5px; font-weight:600; color:var(--text-muted) }
.cff-q span { font-weight:400; color:var(--text-dim) }
.cff-topics { display:flex; flex-wrap:wrap; gap:6px; margin:7px 0 0 }
.cff-topics button { display:flex; align-items:center; gap:5px; padding:5px 10px; border-radius:999px; border:1px solid var(--cff-line); background:transparent; color:var(--text-dim); font-size:12.5px; font-weight:600; cursor:pointer; transition:border-color .15s, background .15s, color .15s }
.cff-topics button.on { border-color:#8b5cf6; background:rgba(139,92,246,.14); color:var(--text-primary) }
.cff-topics button:disabled { opacity:.45; cursor:not-allowed }
@keyframes cff-pop { from { transform:scale(.94); opacity:0 } }
@keyframes cff-spin { to { transform:rotate(360deg) } }
`
