// What was said in the chat (kept while the app is open, never saved), and Gemini: is there a key, and is today's free limit used up. The key itself is on the server (gas-webapp/AskAI.js); this browser knows only its last 4 letters.
import { useSyncExternalStore } from 'react'
import { askForget, askKey, askSay, askStatus } from '../../services/api'
import { TOPICS, amountIn, understand } from '../../utils/ask'
import { askFor, coder } from '../../utils/askAI'

const HINT = 'cf-ask-key', hint = () => { try { return localStorage.getItem(HINT) || '' } catch { return '' } }, keep = (v) => { try { if (v) localStorage.setItem(HINT, v); else localStorage.removeItem(HINT) } catch { /* only a hint */ } }
let C = coder(), looked = false
// key: on is null until the server has said so; setup: the steps (or the key's own page) are open; limit: { until }; bad: Google refuses the key
let S = { talk: [], key: { on: hint() ? true : null, last4: hint() }, setup: false, limit: null, bad: '' }
const heard = new Set(), put = (x) => { S = { ...S, ...x }; heard.forEach((f) => f()) }, listen = (f) => { heard.add(f); return () => heard.delete(f) }
export const useAsk = () => useSyncExternalStore(listen, () => S), code = () => C
export const setSetup = (setup) => put({ setup })
export const clearAsk = () => { C = coder(); put({ talk: [] }) }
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
    const r = await askKey(text); if (r.ok || r.saved) { setKey({ on: true, last4: r.last4 }); put({ setup: true, bad: '', limit: r.why === 'limit' ? { until: r.until } : null }) } else if (!text && (r.why === 'key' || r.why === 'closed')) put({ bad: r.why })
    return r
  } catch { return { ok: false, why: 'net' } }
}
export async function dropKey() { try { setKey(await askForget()); put({ bad: '', limit: null, setup: false }); clearAsk(); return true } catch { return false } }

// topics Gemini adds a few words to, under the app's own answer; the other topics already say all there is
const TALKS = new Set(['status', 'goals', 'risk', 'need', 'invest', 'funds', 'stocks', 'spend', 'cover', 'loans', 'retire', 'tax', 'family']), Q = Object.fromEntries(TOPICS.map((t) => [t.key, t.q]))
/** one more question: a topic { key, amount, word, q } or a typed one { q }. It waits ('hold') until the family's data is there; then say() sends it */
export function askIt(x, F) {
  const last = S.talk[S.talk.length - 1], typed = !x.key, hit = typed ? understand(x.q, F) || ((last?.key || last?.hit?.key) === 'need' && amountIn(x.q) ? { key: 'need', amount: amountIn(x.q) } : null) : null
  const rest = resting(), ai = S.key.on && !S.bad && !rest && (typed || (TALKS.has(x.key) && (x.key !== 'need' || x.amount > 0)))
  put({ talk: [...S.talk, { ...x, id: (last?.id || 0) + 1, typed, hit, ai: ai ? 'hold' : typed ? 'no' : '', why: ai || !typed ? '' : rest ? 'limit' : S.bad || '' }].slice(-30) })
}
const turn = (id, y) => put({ talk: S.talk.map((t) => (t.id === id ? { ...t, ...y } : t)) })
/** sends a waiting question to Gemini. Only what askFor wrote leaves: codes for every name and amount, or nothing at all */
export async function sayIt(id, F) {
  const x = S.talk.find((t) => t.id === id), own = C; if (!x || (x.ai !== 'hold' && x.ai !== 'no')) return
  turn(id, { ai: 'wait', why: '' })
  let y; try {
    const m = askFor({ q: x.q || Q[x.key] || '', F, C, hit: x.typed ? x.hit : x, tapped: !x.typed, talk: S.talk.filter((t) => t.ai === 'done' && t.id < id) })
    if (m.leak.length) y = { ai: 'no', why: 'private' }
    else { const r = await askSay({ rules: m.rules, text: m.text, light: !x.typed }); y = r.ok ? { ai: 'done', raw: r.text, out: m.out, known: m.known } : { ai: 'no', why: r.why || 'busy', until: r.until } }
  } catch { y = { ai: 'no', why: 'net' } }
  if (own !== C) return   // the chat was cleared meanwhile
  turn(id, y); if (y.why === 'limit') put({ limit: { until: y.until } }); if (y.why === 'key' || y.why === 'closed') put({ bad: y.why }); if (y.why === 'none') setKey({ on: false })
}
