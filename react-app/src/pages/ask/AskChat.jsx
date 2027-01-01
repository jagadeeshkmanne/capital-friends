// Ask AI: one chat, with Google's Gemini and the person's own free key. Without a key it shows how to get one (AskSetup.jsx). A typed question goes to
// Gemini, in codes instead of names and amounts (utils/askAI.js). A topic shows the app's own figures at once (utils/ask.js) and Gemini says what they
// mean. When the free limit of the day is used up, or Google cannot be reached, the app answers alone.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, ArrowUp, Banknote, BookOpen, CalendarClock, CandlestickChart, Check, CircleAlert, CirclePlus, CreditCard, HeartPulse, LayoutGrid, LoaderCircle, Newspaper, Percent, PieChart, ReceiptIndianRupee, ShieldCheck, Sparkles, RotateCcw, Target, TreePalm, TriangleAlert, Users } from 'lucide-react'
import '../investments/mf/mf.css'
import './ask.css'
import { useMask } from '../../context/MaskContext'
import { TOPICS, answer, money, suggest } from '../../utils/ask'
import { readReply } from '../../utils/askAI'
import AskSetup from './AskSetup'
import { askIt, code, lookKey, resting, sayIt, setSetup, useAsk } from './askStore'
import { clock } from './clock'
import useAskFacts from './useAskFacts'

const LOOK = { status: [HeartPulse, '#4fd1a1'], goals: [Target, '#f472b6'], risk: [TriangleAlert, '#fb923c'], need: [Banknote, '#fcd34d'], invest: [LayoutGrid, '#2dd4bf'], funds: [PieChart, '#9b8cf8'], stocks: [CandlestickChart, '#818cf8'], spend: [ReceiptIndianRupee, '#f97362'], cover: [ShieldCheck, '#22d3ee'], loans: [CreditCard, '#fb7185'], tax: [Percent, '#a3e635'], news: [Newspaper, '#7cb4ff'], retire: [TreePalm, '#34d399'], due: [CalendarClock, '#fbbf24'], family: [Users, '#a78bfa'], learn: [BookOpen, '#94a3b8'] }
const SIGN = { ok: Check, mid: CircleAlert, add: CirclePlus }, Q = Object.fromEntries(TOPICS.map((t) => [t.key, t.q]))
const Pic = ({ k, size }) => { const [X, c] = LOOK[k]; return <i style={{ '--c': c }}><X size={size} /></i> }

const B = {
  say: ({ t }) => <p className="aq-say">{t}</p>,
  p: ({ t }) => <p className="aq-p">{t}</p>,
  list: ({ items, go }) => <ul className="aq-list">{items.map(([k, t, d, to]) => { const X = SIGN[k] || Check, inside = <><i><X size={14} /></i><span><b>{t}</b>{d && <small>{d}</small>}</span>{to && k !== 'ok' && <ArrowRight size={15} />}</>; return <li key={t} className={k}>{to ? <button type="button" onClick={() => go(to)}>{inside}</button> : <div>{inside}</div>}</li> })}</ul>,
  flow: ({ of, items }) => <div className="aq-flow"><small>{of}</small><p>{items.map(([t, w, , c]) => <i key={t} style={{ flex: Math.max(w, 0.0001), background: c }} />)}</p><div>{items.map(([t, , v, c]) => <span key={t}><i style={{ background: c }} />{t} <b>{v}</b></span>)}</div></div>,
  bars: ({ items }) => { const top = Math.max(...items.map((x) => x[1]), 1e-9); return <div className="aq-bars">{items.map(([t, v, s, c]) => <p key={t}><span>{t}</span><i><em style={{ width: `${(v / top) * 100}%`, background: c }} /></i><b>{s}</b></p>)}</div> },
  prog: ({ items }) => <div className="aq-prog">{items.map(([t, d, pct, s]) => <div key={t} className={pct >= 0.99 ? 'ok' : ''}><p><b>{t}</b><small>{d}</small></p><i><em style={{ width: `${Math.round(pct * 100)}%` }} /></i><span>{s}</span></div>)}</div>,
  fall: ({ t, now, then, d }) => <div className="aq-fall"><small>{t}</small><p><i style={{ width: '100%' }} /><b>{now[0]}</b></p><p className="x"><i style={{ width: `${then[1] * 100}%` }} /><b>{then[0]}</b></p><span>{d}</span></div>,
  ways: ({ items }) => <div className="aq-ways">{items.map(([t, d, cost, best]) => <div key={t} className={best ? 'best' : ''}><span><b>{t}</b><small>{d}</small></span><span><b>{cost}</b>{best && <small>{best}</small>}</span></div>)}</div>,
  tbl: ({ head, rows }) => <div className="aq-tbl"><table><thead><tr>{head.map((t, i) => <th key={i}>{t}</th>)}</tr></thead><tbody>{rows.map((r, j) => <tr key={j}>{r.map((t, i) => <td key={i}>{t}</td>)}</tr>)}</tbody></table></div>,
  calc: ({ items }) => <div className="aq-calc">{items.map(([t, v]) => <p key={t}><span>{t}</span><b>{v}</b></p>)}</div>,
  words: ({ items, ask }) => <div className="aq-next in words">{items.map(([k, t]) => <button key={k} type="button" onClick={() => ask({ key: 'learn', word: k })}>{t}</button>)}</div>,
  amounts: ({ items, ask }) => <div className="aq-next in">{items.map(([v, t]) => <button key={v} type="button" onClick={() => ask({ key: 'need', amount: v })}>{t}</button>)}</div>,
}
const Topics = ({ row, on, ask }) => { const at = useRef(null); useEffect(() => { const b = at.current, x = row && b?.querySelector('.on'); if (x) b.scrollTo({ left: x.offsetLeft - b.offsetLeft - (b.clientWidth - x.offsetWidth) / 2, behavior: 'smooth' }) }, [row, on]); return <div ref={at} className={row ? 'aq-row' : 'aq-topics'}>{TOPICS.map((t) => <button key={t.key} type="button" className={t.key === on ? 'on' : ''} style={{ '--c': LOOK[t.key][1] }} onClick={() => ask({ key: t.key })}><Pic k={t.key} size={row ? 14 : 20} />{t.name}</button>)}</div> }

// the chat speaks first, for someone who does not know what to ask
const Start = ({ ideas, ask }) => (
  <div className="aq-start"><small>Not sure what to ask? Start here</small>
    <button type="button" className="all" onClick={() => ask({ key: 'status', q: 'Check everything for me' })}><i><Sparkles size={17} /></i><span><b>Check everything for me</b><small>What is good, what needs work, what is missing</small></span><ArrowRight size={16} /></button>
    {ideas.map((x) => <button key={x.q} type="button" onClick={() => ask({ key: x.key, word: x.word, q: x.q })}><Pic k={x.look || x.key} size={17} /><span><b>{x.q}</b><small>{x.why}</small></span><ArrowRight size={16} /></button>)}
  </div>
)

// why Gemini did not answer, in a line; the app's own answer comes under it
const WHY = { limit: () => 'This answer is from the app itself.', minute: () => 'Google takes only a few free questions a minute. Please wait a minute.', busy: () => 'Google is busy right now.', net: () => 'Google could not be reached.', empty: () => 'Gemini gave no answer this time.', key: () => 'Google does not accept your key any more.', private: () => 'This was not sent to Google, because a name or a number could not be hidden. Please ask it without them.' }
const Thinking = () => <p className="aq-wait" role="status"><i /><i /><i /><span>Gemini is thinking</span></p>
const Blocks = ({ blocks, ...on }) => blocks.map((b, j) => { const X = B[b.k]; return X ? <X key={j} {...b} {...on} /> : null })

function Talk() {
  const { talk, limit, bad } = useAsk(), F = useAskFacts(), { mv } = useMask(), navigate = useNavigate(), [text, setText] = useState(''), [, tick] = useState(0), box = useRef(null), last = useRef(null), fresh = useRef(F), n = talk.length
  const say = useMemo(() => ({ m: (v) => mv(money(v), 'amount'), n: (s) => mv(s, 'name') }), [mv]), rest = resting({ limit })
  // what the app itself says: to a topic always, to a typed question only when Gemini could not
  const answers = useMemo(() => talk.map((x) => { const k = x.typed ? (x.ai === 'no' ? x.hit : null) : x; return k?.key ? answer(k.key, F, say, k) : null }), [talk, F, say])
  const said = useMemo(() => talk.map((x) => (x.ai === 'done' ? readReply(x.raw, { C: code(), say, known: x.known }) : null)), [talk, say])
  const ideas = useMemo(() => (n ? [] : suggest(F, say)), [n, F, say])
  const go = (to) => navigate(to), ask = (x) => askIt(x, F)
  const send = () => { const q = text.trim(); if (!q) return; askIt({ q }, F); setText(''); if (box.current) box.current.style.height = '' }
  // a question waits until the family's data is there, 8 seconds at the most for its slower parts
  const held = talk.find((x) => x.ai === 'hold')?.id, ready = F.loaded && !!F.safe && (F.spend.ready || F.spend.failed)
  useEffect(() => { fresh.current = F })
  useEffect(() => { if (held == null || !F.loaded) return undefined; if (ready) { sayIt(held, fresh.current); return undefined } const t = setTimeout(() => sayIt(held, fresh.current), 8000); return () => clearTimeout(t) }, [held, ready, F.loaded])
  useEffect(() => { if (!limit) return undefined; const t = setTimeout(() => tick((v) => v + 1), Math.min(2e9, Math.max(0, new Date(limit.until) - new Date()) + 500)); return () => clearTimeout(t) }, [limit])
  // a new question comes to the top, with its answer under it
  const seen = useRef(n); useEffect(() => { if (n > seen.current) last.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); seen.current = n }, [n])
  useEffect(() => { if (window.matchMedia?.('(hover: hover)').matches) box.current?.focus({ preventScroll: true }) }, [])   // a laptop: ready to type; a phone's keyboard stays down
  return (
    <div className="mf-page aq">
      {(rest || bad) && <div className="aq-alert" role="status"><CircleAlert size={17} />{bad ? <p><b>Google does not accept your key any more.</b> <button type="button" onClick={() => setSetup(true)}>Set it up again</button></p> : <p><b>Today’s free AI limit is used up.</b> Gemini starts again {clock(limit.until)}. Until then, tap a topic: the app answers it by itself.</p>}</div>}
      <div className="aq-talk" aria-live="polite">
        {!n && <div className="aq-hi"><h2>What would you like to know?</h2><Start ideas={ideas} ask={ask} /><Topics ask={ask} /></div>}
        {talk.map((x, i) => { const a = answers[i], r = said[i], end = i === n - 1, none = x.ai === 'done' && !r.blocks.length, no = x.typed && (x.ai === 'no' || none), why = none ? 'empty' : x.why, think = x.ai === 'hold' || x.ai === 'wait'
          // what Gemini says: the whole answer to a typed question; for a topic the first words, over the app's own figures
          const words = (think || r?.blocks.length > 0) && <div className={a ? 'aq-ai' : ''}>{a && <h4><Sparkles size={13} />Gemini</h4>}{think ? <Thinking /> : <><Blocks blocks={r.blocks} go={go} ask={ask} /><footer>Written by Gemini from your data. It can be wrong.{r.odd.length > 0 && ` Not in your data: ${r.odd.slice(0, 3).join(', ')}.`}</footer></>}</div>; return (
          <section key={x.id} ref={end ? last : null} className={end ? 'end' : ''}>
            <p className="aq-q">{x.q || a?.q || Q[x.key]}</p>
            <article className="aq-a">
              {no && WHY[why] && (a || why !== 'limit') && <p className="aq-why"><CircleAlert size={15} /><span>{WHY[why]()}</span>{['minute', 'busy', 'net', 'empty'].includes(why) && !rest && <button type="button" onClick={() => sayIt(x.id, F)}><RotateCcw size={13} />Ask again</button>}</p>}
              {a && words}{a && words && <h4 className="aq-own">Your figures</h4>}
              {a && <div className={a.blocks.filter((b) => ['list', 'bars', 'fall', 'flow', 'prog'].includes(b.k)).length > 1 ? 'aq-figs two' : 'aq-figs'}><Blocks blocks={a.blocks} go={go} ask={ask} /></div>}
              {no && !a && why !== 'private' && <><p className="aq-say">The app can answer these from your data.</p><Topics ask={ask} /></>}
              {a?.more?.length > 0 && <div className="aq-more">{a.more.map(([t, to]) => <button key={t} type="button" onClick={() => go(to)}>{t}<ArrowRight size={14} /></button>)}</div>}
              {a?.from && <footer>From {a.from}</footer>}
              {!a && words}
            </article>
            {end && !think && (r?.next.length > 0 ? <div className="aq-next">{r.next.map((t) => <button key={t} type="button" onClick={() => ask({ q: t })}>{t}</button>)}</div> : a?.next?.length > 0 && <div className="aq-next">{a.next.map((k) => <button key={k} type="button" onClick={() => ask({ key: k })}>{Q[k]}</button>)}</div>)}
          </section>) })}
      </div>
      <div className="aq-foot">{n > 0 && <Topics row on={talk[n - 1].key || talk[n - 1].hit?.key} ask={ask} />}
        <form className="aq-in" onSubmit={(e) => { e.preventDefault(); send() }}>
          <textarea ref={box} rows={1} value={text} placeholder="Ask anything about your money" aria-label="Your question" enterKeyHint="send" onChange={(e) => { setText(e.target.value); e.target.style.height = ''; e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px` }} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }} />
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
