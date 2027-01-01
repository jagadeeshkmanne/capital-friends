// Ask AI: one chat. A topic asks its ready question, the box takes a typed one. The app answers from the family's own data
// (utils/ask.js), so an answer changes by itself when the data does. Used by the panel over a page (laptop) and the full page (phone).
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, ArrowUp, Banknote, BookOpen, CalendarClock, CandlestickChart, Check, CircleAlert, CirclePlus, CreditCard, HeartPulse, LayoutGrid, Newspaper, Percent, PieChart, ReceiptIndianRupee, ShieldCheck, Sparkles, Target, TreePalm, TriangleAlert, Users } from 'lucide-react'
import '../investments/mf/mf.css'
import './ask.css'
import { useMask } from '../../context/MaskContext'
import { TOPICS, amountIn, answer, money, suggest, understand } from '../../utils/ask'
import { askIt, useAsk } from './askStore'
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

export default function AskChat({ onGo, focus = false }) {
  const { talk } = useAsk(), F = useAskFacts(), { mv } = useMask(), navigate = useNavigate(), [text, setText] = useState(''), box = useRef(null), last = useRef(null), n = talk.length
  const say = useMemo(() => ({ m: (v) => mv(money(v), 'amount'), n: (s) => mv(s, 'name') }), [mv])
  const answers = useMemo(() => talk.map((x) => (x.key ? answer(x.key, F, say, x) : null)), [talk, F, say])
  const ideas = useMemo(() => (n ? [] : suggest(F, say)), [n, F, say])
  const go = (to) => { onGo?.(); navigate(to) }, ask = (x) => askIt(x)
  const send = () => {
    const q = text.trim(); if (!q) return
    const hit = understand(q, F) || (talk[n - 1]?.key === 'need' && amountIn(q) ? { key: 'need', amount: amountIn(q) } : null)
    askIt({ q, ...(hit || { key: '' }) }); setText(''); if (box.current) box.current.style.height = ''
  }
  // a new question comes to the top, with its answer under it
  const seen = useRef(n); useEffect(() => { if (n > seen.current) last.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); seen.current = n }, [n])
  useEffect(() => { if (focus) box.current?.focus({ preventScroll: true }) }, [focus])
  return (
    <div className="mf-page aq">
      <div className="aq-talk" aria-live="polite">
        {!n && <div className="aq-hi"><h2>What would you like to know?</h2><Start ideas={ideas} ask={ask} /><Topics ask={ask} /></div>}
        {talk.map((x, i) => { const a = answers[i], end = i === n - 1; return (
          <section key={x.id} ref={end ? last : null} className={end ? 'end' : ''}>
            <p className="aq-q">{x.q || a?.q || Q[x.key]}</p>
            <article className="aq-a">
              {a ? a.blocks.map((b, j) => { const X = B[b.k]; return <X key={j} {...b} go={go} ask={ask} /> }) : <><p className="aq-say">I can answer these topics from your data.</p><Topics ask={ask} /></>}
              {a?.more?.length > 0 && <div className="aq-more">{a.more.map(([t, to]) => <button key={t} type="button" onClick={() => go(to)}>{t}<ArrowRight size={14} /></button>)}</div>}
              {a?.from && <footer>From {a.from}</footer>}
            </article>
            {end && a?.next?.length > 0 && <div className="aq-next">{a.next.map((k) => <button key={k} type="button" onClick={() => ask({ key: k })}>{Q[k]}</button>)}</div>}
          </section>) })}
      </div>
      <div className="aq-foot">{n > 0 && <Topics row on={talk[n - 1].key} ask={ask} />}
        <form className="aq-in" onSubmit={(e) => { e.preventDefault(); send() }}>
          <textarea ref={box} rows={1} value={text} placeholder="Ask about your money" aria-label="Your question" enterKeyHint="send" onChange={(e) => { setText(e.target.value); e.target.style.height = ''; e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px` }} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }} />
          <button type="submit" aria-label="Ask" disabled={!text.trim()}><ArrowUp size={18} /></button>
        </form>
        <small>From your own data in the app. Not investment advice.</small></div>
    </div>
  )
}
