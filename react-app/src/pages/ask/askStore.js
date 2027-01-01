// The chats, and Gemini: is there a key, and is today's free limit used up. The key itself is on the server (gas-webapp/AskAI.js); this browser
// knows only its last 4 letters. The chats are kept in this browser only (keptChats.js), so nobody the family's sheet is shared with can read them.
import { useSyncExternalStore } from 'react'
import { askForget, askKey, askSay, askStatus } from '../../services/api'
import { TOPICS, amountIn, answer, money, understand } from '../../utils/ask'
import { askFor, coder, lookUp } from '../../utils/askAI'
import { keepChats, readChats } from './keptChats'

const HINT = 'cf-ask-key', hint = () => { try { return localStorage.getItem(HINT) || '' } catch { return '' } }, keep = (v) => { try { if (v) localStorage.setItem(HINT, v); else localStorage.removeItem(HINT) } catch { /* only a hint */ } }
let C = coder(), looked = false, kept = readChats(), made = 0
const Q = Object.fromEntries(TOPICS.map((t) => [t.key, t.q])), newId = () => `${Date.now()}-${++made}`, short = (l) => l.map(({ id, at, title }) => ({ id, at, title }))
// key: on is null until the server has said so; setup: the steps (or the key's own page) are open; limit: { until }; bad: Google refuses the key
let S = { id: newId(), talk: [], chats: short(kept), key: { on: hint() ? true : null, last4: hint() }, setup: false, limit: null, bad: '' }
const heard = new Set(), put = (x) => { S = { ...S, ...x }; heard.forEach((f) => f()) }, listen = (f) => { heard.add(f); return () => heard.delete(f) }
export const useAsk = () => useSyncExternalStore(listen, () => S), code = () => C
export const setSetup = (setup) => put({ setup })
// ── the chats ──
/** keeps the open chat with the others. A question still on its way is kept as one to ask again */
function remember() {
  if (!S.talk.length) return
  const one = { id: S.id, at: Date.now(), title: String(S.talk[0].q || Q[S.talk[0].key] || 'Chat').slice(0, 90), talk: S.talk.map((t) => (t.ai === 'hold' || t.ai === 'wait' ? { ...t, ai: 'no', why: 'net' } : t)), code: C.save() }
  kept = keepChats([one, ...kept.filter((c) => c.id !== one.id)]); put({ chats: short(kept) })
}
export const newChat = () => { C = coder(); put({ id: newId(), talk: [], setup: false }) }
export function openChat(id) { const c = kept.find((x) => x.id === id); if (!c) return; C = coder(c.code); put({ id, talk: c.talk, setup: false }) }
export function dropChat(id) { kept = keepChats(kept.filter((c) => c.id !== id)); put({ chats: short(kept) }); if (id === S.id) newChat() }
export function dropChats() { kept = keepChats([]); put({ chats: [] }); newChat() }
/** the first question of the last few other chats and how its answer began, so that a new chat knows what was talked about */
const past = () => kept.filter((c) => c.id !== S.id).slice(0, 5).map((c) => { const t = c.talk.find((x) => x.ai === 'done' && x.out); return t && { at: c.at, out: t.out, raw: t.raw, code: coder(c.code) } }).filter(Boolean)
/** today's free limit is used up, and has not started again yet */
export const resting = (s = S) => !!s.limit && new Date(s.limit.until) > new Date()

const setKey = (r) => { keep(r.on ? r.last4 : ''); put({ key: { on: !!r.on, last4: r.last4 || '' } }) }
/** is there a key? Asked once, when the chat opens */
export async function lookKey() {
  if (looked) return; looked = true
  try { setKey(await askStatus()) } catch { looked = false; if (S.key.on == null) put({ key: { on: false, last4: '' } }) }
}
/** save and test a new key, or test the saved one (no text) → { ok } or { ok: false, why, until } */
export async function saveKey(text) {
  try {
    const r = await askKey(text); if (r.ok || r.saved) { setKey({ on: true, last4: r.last4 }); put({ setup: true, bad: '', limit: r.why === 'limit' ? { until: r.until } : null }) } else if (!text && ['key', 'closed', 'billing'].includes(r.why)) put({ bad: r.why })
    return r
  } catch { return { ok: false, why: 'net' } }
}
export async function dropKey() { try { setKey(await askForget()); put({ bad: '', limit: null }); newChat(); return true } catch { return false } }

// the app asks first: which word, how much. Everything else goes to Gemini
const first = (x) => (x.key === 'learn' && !x.word) || (x.key === 'need' && !(x.amount > 0)), OPEN = { m: money, n: (s) => s }
/** one more question: a topic { key, amount, word, q } or a typed one { q }. It waits ('hold') until the family's data is there; then say() sends it */
export function askIt(x, F) {
  const last = S.talk[S.talk.length - 1], typed = !x.key, hit = typed ? understand(x.q, F) || ((last?.key || last?.hit?.key) === 'need' && amountIn(x.q) ? { key: 'need', amount: amountIn(x.q) } : null) : null
  const rest = resting(), ai = S.key.on && !S.bad && !rest && (typed || !first(x))
  put({ talk: [...S.talk, { ...x, id: (last?.id || 0) + 1, at: Date.now(), typed, hit, ai: ai ? 'hold' : typed ? 'no' : '', why: ai || !typed ? '' : rest ? 'limit' : S.bad || '' }].slice(-30) }); remember()
}
/** an answer that came after another chat was opened: kept with its own question, unless that chat was deleted */
function late(chat, id, y) { const c = kept.find((k) => k.id === chat); if (!c) return; c.talk = c.talk.map((t) => (t.id === id ? { ...t, ...y, said: Date.now() } : t)); kept = keepChats(kept); if (S.id === chat) put({ talk: c.talk }) }
const turn = (id, y) => put({ talk: S.talk.map((t) => (t.id === id ? { ...t, ...y } : t)) })
/** Google's better model can take a minute or more when many people ask. After 25 seconds its quicker one is asked as well, and the first good answer counts */
const SLOW = 25000
export function quick(m, ask = askSay, wait = SLOW) {
  return new Promise((done, fail) => {
    let open = 1, last = null, over = false; const back = (p) => p.then((r) => { open--; if (r.ok && !over) { over = true; clearTimeout(t); done(r) } else end(r) }, (e) => { open--; end(null, e) })
    const end = (r, e) => { if (r) last = r; if (over || open) return; over = true; clearTimeout(t); if (last) done(last); else fail(e) }
    const t = setTimeout(() => { if (over) return; open++; back(ask({ ...m, light: true })) }, wait)
    back(ask(m))
  })
}
/** sends a waiting question to Gemini. Only what askFor wrote leaves: codes for every name and amount, or nothing at all */
export async function sayIt(id, F) {
  const x = S.talk.find((t) => t.id === id), own = C, was = S.id; if (!x || (x.ai !== 'hold' && x.ai !== 'no')) return
  turn(id, { ai: 'wait', why: '' })
  let y; try {
    const q = x.q || (x.key === 'need' ? `I need ${money(x.amount)}. Where can it come from?` : answer(x.key, F, OPEN, x).q) || Q[x.key], talk = S.talk.filter((t) => t.ai === 'done' && t.id < id), make = (extra) => askFor({ q, F, C: own, hit: x.typed ? x.hit : x, talk, past: past(), extra }), send = (k) => (k.leak.length ? null : quick({ rules: k.rules, text: k.text }))
    let m = make(), r = await send(m); const more = r?.ok ? lookUp(r.text, F, own) : ''
    if (more) { m = make(more); r = await send(m) }   // Gemini asked the app for more of the records: once
    y = !r ? { ai: 'no', why: 'private' } : r.ok ? { ai: 'done', raw: r.text, out: m.out, known: m.known } : { ai: 'no', why: r.why || 'busy', until: r.until }
  } catch { y = { ai: 'no', why: 'net' } }
  if (own !== C) return late(was, id, y)   // another chat is open by now: the answer goes to its own
  turn(id, { ...y, said: Date.now() }); remember(); if (y.why === 'limit') put({ limit: { until: y.until } }); if (['key', 'closed', 'billing'].includes(y.why)) put({ bad: y.why }); if (y.why === 'none') setKey({ on: false })
}
