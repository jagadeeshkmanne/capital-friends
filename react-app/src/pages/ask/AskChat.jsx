// Ask AI: one chat, with Google's Gemini and the person's own free key. Without a key it shows how to get one (AskSetup.jsx). Every question,
// typed or tapped, goes to Gemini, in codes instead of names and amounts (utils/askAI.js), and only its answer is shown. When the free limit of the day is
// used up, or Google cannot be reached, the app answers by itself (utils/ask.js).
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, ArrowUp, Copy as CopyIcon, Banknote, BookOpen, CalendarClock, CandlestickChart, Check, CircleAlert, CirclePlus, CreditCard, HeartPulse, LayoutGrid, LoaderCircle, Plus, X as Close, Newspaper, Percent, PieChart, ReceiptIndianRupee, ShieldCheck, Sparkles, RotateCcw, Target, TreePalm, TriangleAlert, Users } from 'lucide-react'
import '../investments/mf/mf.css'
import './ask.css'
import { useMask } from '../../context/MaskContext'
import { TOPICS, answer, money, suggest } from '../../utils/ask'
import { readReply } from '../../utils/askAI'
import AskSetup from './AskSetup'
import { askIt, code, lookKey, resting, sayIt, setSetup, useAsk } from './askStore'
import { dayName, hour } from './keptChats'
import { clock } from './clock'
import useAskFacts from './useAskFacts'

const LOOK = { status: [HeartPulse, '#4fd1a1'], goals: [Target, '#f472b6'], risk: [TriangleAlert, '#fb923c'], need: [Banknote, '#fcd34d'], invest: [LayoutGrid, '#2dd4bf'], funds: [PieChart, '#9b8cf8'], stocks: [CandlestickChart, '#818cf8'], spend: [ReceiptIndianRupee, '#f97362'], cover: [ShieldCheck, '#22d3ee'], loans: [CreditCard, '#fb7185'], tax: [Percent, '#a3e635'], news: [Newspaper, '#7cb4ff'], retire: [TreePalm, '#34d399'], due: [CalendarClock, '#fbbf24'], family: [Users, '#a78bfa'], learn: [BookOpen, '#94a3b8'] }
const SIGN = { ok: Check, mid: CircleAlert, add: CirclePlus }, Q = Object.fromEntries(TOPICS.map((t) => [t.key, t.q]))
const Pic = ({ k, size }) => { const [X, c] = LOOK[k]; return <i style={{ '--c': c }}><X size={size} /></i> }

const B = {
  say: ({ t }) => <p className="aq-say">{t}</p>,
  p: ({ t }) => <p className="aq-p">{t}</p>,
  // from Gemini (head): the reason, the risk or the step in bold, and the rest in the same line; the app's own lists have the detail under it
  list: ({ items, go, head }) => <>{head && <h4>{head}</h4>}<ul className={head ? `aq-pts ${items[0][0]}` : 'aq-list'}>{items.map(([k, t, d, to], n) => { const X = SIGN[k] || Check; return head
    ? <li key={t + n}><i>{k === 'do' ? `${n + 1}.` : k === 'why' ? null : <X size={15} />}</i><span><b>{t}{d && !/[.:?!]$/.test(t) ? ':' : ''}</b>{d && ` ${d}`}</span></li>
    : <li key={t + n} className={k}>{((inside) => (to ? <button type="button" onClick={() => go(to)}>{inside}</button> : <div>{inside}</div>))(<><i><X size={14} /></i><span><b>{t}</b>{d && <small>{d}</small>}</span>{to && k !== 'ok' && <ArrowRight size={15} />}</>)}</li> })}</ul></>,
  flow: ({ of, items }) => <div className="aq-flow"><small>{of}</small><p>{items.map(([t, w, , c]) => <i key={t} style={{ flex: Math.max(w, 0.0001), background: c }} />)}</p><div>{items.map(([t, , v, c]) => <span key={t}><i style={{ background: c }} />{t} <b>{v}</b></span>)}</div></div>,
  bars: ({ items }) => { const top = Math.max(...items.map((x) => x[1]), 1e-9); return <div className="aq-bars">{items.map(([t, v, s, c]) => <p key={t}><span>{t}</span><i><em style={{ width: `${(v / top) * 100}%`, background: c }} /></i><b>{s}</b></p>)}</div> },
  prog: ({ items }) => <div className="aq-prog">{items.map(([t, d, pct, s]) => <div key={t} className={pct >= 0.99 ? 'ok' : ''}><p><b>{t}</b><small>{d}</small></p><i><em style={{ width: `${Math.round(pct * 100)}%` }} /></i><span>{s}</span></div>)}</div>,
  fall: ({ t, now, then, d }) => <div className="aq-fall"><small>{t}</small><p><i style={{ width: '100%' }} /><b>{now[0]}</b></p><p className="x"><i style={{ width: `${then[1] * 100}%` }} /><b>{then[0]}</b></p><span>{d}</span></div>,
  ways: ({ items }) => <div className="aq-ways">{items.map(([t, d, cost, best]) => <div key={t} className={best ? 'best' : ''}><span><b>{t}</b><small>{d}</small></span><span><b>{cost}</b>{best && <small>{best}</small>}</span></div>)}</div>,
  tbl: ({ head, rows, top }) => <>{top && <h4>{top}</h4>}<div className="aq-tbl"><table><thead><tr>{head.map((t, i) => <th key={i}>{t}</th>)}</tr></thead><tbody>{rows.map((r, j) => <tr key={j}>{r.map((t, i) => <td key={i}>{t}</td>)}</tr>)}</tbody></table></div></>,
  calc: ({ items, head }) => <>{head && <h4>{head}</h4>}<div className="aq-calc">{items.map(([t, v]) => <p key={t}><span>{t}</span><b>{v}</b></p>)}</div></>,
  words: ({ items, ask }) => <div className="aq-next in words">{items.map(([k, t]) => <button key={k} type="button" onClick={() => ask({ key: 'learn', word: k })}>{t}</button>)}</div>,
  amounts: ({ items, ask }) => <div className="aq-next in">{items.map(([v, t]) => <button key={v} type="button" onClick={() => ask({ key: 'need', amount: v })}>{t}</button>)}</div>,
}
const Topics = ({ on, ask }) => <div className="aq-topics">{TOPICS.map((t) => <button key={t.key} type="button" className={t.key === on ? 'on' : ''} onClick={() => ask({ key: t.key })}><Pic k={t.key} size={15} />{t.name}</button>)}</div>

// the chat speaks first, for someone who does not know what to ask: questions from their own figures, then every topic
const Start = ({ ideas, ask, name }) => (
  <div className="aq-start">
    <h2><i className="aq-me"><Sparkles size={18} /></i>{name ? `Hello ${name}` : 'Hello'}</h2>
    <p>Ask me anything about your money. I answer from your own figures, as they are today.</p>
    <small>Not sure what to ask? Start here</small>
    <ul><li><button type="button" onClick={() => ask({ key: 'status', q: 'Check everything for me' })}><Pic k="status" size={16} /><b>Check everything for me</b><span>What is good, what needs work, what is missing</span></button></li>
      {ideas.map((x) => <li key={x.q}><button type="button" onClick={() => ask({ key: x.key, word: x.word, q: x.q })}><Pic k={x.look || x.key} size={16} /><b>{x.q}</b><span>{x.why}</span></button></li>)}</ul>
    <small>Or pick a topic</small><Topics ask={ask} />
  </div>
)

// why Gemini did not answer, in a line; the app's own answer comes under it
const WHY = { limit: () => 'This answer is from the app itself.', minute: () => 'Google takes only a few free questions a minute. Please wait a minute.', busy: () => 'Google is busy right now.', net: () => 'Google could not be reached.', empty: () => 'Gemini gave no answer this time.', key: () => 'Google does not accept your key any more.', billing: () => 'Your Google project has billing on and no credit left.', private: () => 'This was not sent to Google, because a name or a number could not be hidden. Please ask it without them.' }
function Thinking() { const [long, setLong] = useState(false); useEffect(() => { const t = setTimeout(() => setLong(true), 12000); return () => clearTimeout(t) }, []); return <p className="aq-wait" role="status"><i /><i /><i /><span>{long ? 'Still working. A full answer can take up to a minute' : 'Gemini is thinking'}</span></p> }
// the answer as plain text, to paste in a message or a mail
function Copy() {
  const [done, setDone] = useState(false)
  const copy = async (e) => { const t = [...e.currentTarget.closest('.aq-a').children].filter((x) => !x.matches('footer, .aq-more')).map((x) => (x.matches('.aq-tbl') ? [...x.querySelectorAll('tr')].map((r) => [...r.children].map((c) => c.innerText).join(' | ')).join('\n') : x.innerText.replace(/\n+/g, '\n'))).join('\n\n'); try { await navigator.clipboard.writeText(t); setDone(true); setTimeout(() => setDone(false), 1800) } catch { /* the browser said no */ } }
  return <button type="button" onClick={copy} aria-label="Copy the answer">{done ? <><Check size={13} />Copied</> : <><CopyIcon size={13} />Copy</>}</button>
}
const Blocks = ({ blocks, ...on }) => blocks.map((b, j) => { const X = B[b.k]; return X ? <X key={j} {...b} {...on} /> : null })

function Talk() {
  const { talk, limit, bad } = useAsk(), F = useAskFacts(), { mv } = useMask(), navigate = useNavigate(), [text, setText] = useState(''), [, tick] = useState(0), box = useRef(null), last = useRef(null), fresh = useRef(F), n = talk.length, [topics, setTopics] = useState(false)
  const say = useMemo(() => ({ m: (v) => mv(money(v), 'amount'), n: (s) => mv(s, 'name') }), [mv]), rest = resting({ limit })
  const said = useMemo(() => talk.map((x) => (x.ai === 'done' ? readReply(x.raw, { C: code(), say, known: x.known }) : null)), [talk, say])
  // the app's own answer: shown only when Gemini gave none; of the others only its question and its links are used
  const own = useMemo(() => talk.map((x) => { const k = x.typed ? x.hit : x; return k?.key ? answer(k.key, F, say, k) : null }), [talk, F, say])
  const ideas = useMemo(() => suggest(F, say), [F, say]), fresher = ideas.filter((x) => !talk.some((t) => (t.q || Q[t.key]) === x.q))
  const go = (to) => navigate(to), ask = (x) => { setTopics(false); askIt(x, F) }, me = F.people?.find((x) => /self/i.test(x.rel || ''))?.name?.trim().split(/\s+/)[0]
  const send = () => { const q = text.trim(); if (!q) return; ask({ q }); setText(''); if (box.current) box.current.style.height = '' }
  // a question waits until the family's data is there, 8 seconds at the most for its slower parts
  const held = talk.find((x) => x.ai === 'hold')?.id, ready = F.loaded && !!F.safe && (F.spend.ready || F.spend.failed)
  useEffect(() => { fresh.current = F })
  useEffect(() => { if (held == null || !F.loaded) return undefined; if (ready) { sayIt(held, fresh.current); return undefined } const t = setTimeout(() => sayIt(held, fresh.current), 8000); return () => clearTimeout(t) }, [held, ready, F.loaded])
  useEffect(() => { if (!limit) return undefined; const t = setTimeout(() => tick((v) => v + 1), Math.min(2e9, Math.max(0, new Date(limit.until) - new Date()) + 500)); return () => clearTimeout(t) }, [limit])
  // a new question comes to the top, with its answer under it
  const seen = useRef(n); useEffect(() => { if (n > seen.current) last.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); seen.current = n }, [n])
  useEffect(() => { if (window.matchMedia?.('(hover: hover)').matches) box.current?.focus({ preventScroll: true }) }, [])   // a laptop: ready to type; a phone's keyboard stays down
  const day = (i) => { const t = talk[i].at; return t && (i === 0 || dayName(t) !== dayName(talk[i - 1].at || t)) && dayName(t) !== 'Today' ? dayName(t) : '' }
  return (
    <div className="mf-page aq">
      {(rest || bad) && <div className="aq-alert" role="status"><CircleAlert size={17} />{bad ? <p><b>{bad === 'billing' ? 'Your key is from a Google project with no credit left.' : 'Google does not accept your key any more.'}</b> {bad === 'billing' && 'Use a key from a free project. '}<button type="button" onClick={() => setSetup(true)}>Set it up again</button></p> : <p><b>Today’s free AI limit is used up.</b> Gemini starts again {clock(limit.until)}. Until then, tap a topic: the app answers it by itself.</p>}</div>}
      <div className="aq-talk" aria-live="polite">{!n && <Start ideas={ideas} ask={ask} name={me ? say.n(me) : ''} />}
        {talk.map((x, i) => { const r = said[i], o = own[i], end = i === n - 1, think = x.ai === 'hold' || x.ai === 'wait', none = x.ai === 'done' && !r.blocks.length, no = x.ai === 'no' || none, why = none ? 'empty' : x.why, a = think || (r && !none) ? null : o; return (
          <section key={x.id} ref={end ? last : null} className={end ? 'end' : ''}>
            {day(i) && <p className="aq-day">{day(i)}</p>}
            <p className="aq-q">{x.q || o?.q || Q[x.key]}</p>
            <div className="aq-row"><i className="aq-me"><Sparkles size={14} /></i>
              <article className="aq-a">
                {think && <Thinking />}
                {r && !none && <Blocks blocks={r.blocks} go={go} ask={ask} />}
                {no && WHY[why] && (a || why !== 'limit') && <p className="aq-why"><CircleAlert size={15} /><span>{WHY[why]()}</span>{['minute', 'busy', 'net', 'empty'].includes(why) && !rest && <button type="button" onClick={() => sayIt(x.id, F)}><RotateCcw size={13} />Ask again</button>}</p>}
                {a && <Blocks blocks={a.blocks} go={go} ask={ask} />}
                {no && !a && why !== 'private' && <><p className="aq-say">The app can answer these from your data.</p><Topics ask={ask} /></>}
                {!think && o?.more?.length > 0 && <div className="aq-more">{o.more.map(([t, to]) => <button key={t} type="button" onClick={() => go(to)}>{t}<ArrowRight size={14} /></button>)}</div>}
                {!think && <footer>{r && !none ? <>Gemini{x.said ? `, ${hour(x.said)}` : ''}. It can be wrong.{r.odd.length > 0 && ` Its own figures: ${r.odd.slice(0, 4).join(', ')}.`}<Copy /></> : a?.from ? `From ${a.from}` : null}</footer>}
                {end && !think && (r?.next.length > 0 ? <div className="aq-next">{r.next.map((t) => <button key={t} type="button" onClick={() => ask({ q: t })}>{t}</button>)}</div> : o?.next?.length > 0 ? <div className="aq-next">{o.next.map((k) => <button key={k} type="button" onClick={() => ask({ key: k })}>{Q[k]}</button>)}</div> : fresher.length > 0 && <div className="aq-next">{fresher.slice(0, 3).map((x) => <button key={x.q} type="button" onClick={() => ask({ key: x.key, word: x.word, q: x.q })}>{x.q}</button>)}</div>)}
              </article></div>
          </section>) })}
      </div>
      <div className="aq-foot">{topics && n > 0 && <Topics on={talk[n - 1].key || talk[n - 1].hit?.key} ask={ask} />}
        <form className="aq-in" onSubmit={(e) => { e.preventDefault(); send() }}>
          {n > 0 && <button type="button" className="t" aria-expanded={topics} aria-label="Topics" title="Topics" onClick={() => setTopics(!topics)}>{topics ? <Close size={18} /> : <Plus size={19} />}</button>}
          <textarea ref={box} rows={1} value={text} placeholder={n ? 'Ask a follow-up' : 'Ask anything about your money'} aria-label="Your question" enterKeyHint="send" onChange={(e) => { setText(e.target.value); e.target.style.height = ''; e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px` }} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }} />
          <button type="submit" aria-label="Ask" disabled={!text.trim()}><ArrowUp size={18} /></button>
        </form>
        <small>Gemini, from your data. Not investment advice. <button type="button" onClick={() => setSetup(true)}>Your key</button></small></div>
    </div>
  )
}

export default function AskChat() {
  const { key, setup } = useAsk(); useEffect(() => { lookKey() }, [])
  if (setup || key.on === false) return <AskSetup />
  return key.on == null ? <div className="mf-page aq"><p className="aq-look" role="status"><LoaderCircle size={20} className="aq-spin" />One moment</p></div> : <Talk />
}
