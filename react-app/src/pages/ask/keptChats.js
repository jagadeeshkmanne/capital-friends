// The chats with Ask AI, kept in this browser for the account that is signed in: the newest 40, and not more than about 1 MB. Signing out removes
// them (context/AuthContext). A chat: { id, at, title, talk: [the questions, each with Gemini's answer in codes], code: what the codes stand for }.
const KEY = 'cf-ask-chats', MOST = 40, ROOM = 1e6
const who = () => { try { return JSON.parse(localStorage.getItem('cf_user_profile') || 'null')?.email || '' } catch { return '' } }
export function readChats() {
  try { const k = JSON.parse(localStorage.getItem(KEY) || 'null'); return k && k.who === who() && Array.isArray(k.list) ? k.list.filter((c) => c?.id && Array.isArray(c.talk) && c.talk.length) : [] } catch { return [] }
}
/** writes them, the oldest left out when there is no room for all → the ones that are kept */
export function keepChats(list) {
  let l = list.slice(0, MOST)
  for (;;) {
    const t = JSON.stringify({ who: who(), list: l })
    if (t.length <= ROOM || l.length < 2) { try { if (l.length) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); return l } catch { if (l.length < 2) return list.slice(0, 1) } }
    l = l.slice(0, Math.max(1, Math.floor(l.length * 0.8)))
  }
}
export const dropAllChats = () => { try { localStorage.removeItem(KEY) } catch { /* nothing was kept */ } }
const DAY = 864e5, day0 = (t) => new Date(t).setHours(0, 0, 0, 0)
/** the list in parts: Today, Yesterday, Last 7 days, Earlier */
export function inParts(list, now = Date.now()) {
  const of = (at) => { const d = Math.round((day0(now) - day0(at)) / DAY); return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : d <= 7 ? 'Last 7 days' : 'Earlier' }, by = new Map()
  for (const c of [...list].sort((a, b) => b.at - a.at)) by.set(of(c.at), [...(by.get(of(c.at)) || []), c]); return [...by]
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const hour = (t) => { const d = new Date(t), h = d.getHours(); return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}` }
export const dayName = (t, now = Date.now()) => { const d = new Date(t), n = Math.round((day0(now) - day0(t)) / DAY); return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : `${d.getDate()} ${MON[d.getMonth()]}${d.getFullYear() !== new Date(now).getFullYear() ? ` ${d.getFullYear()}` : ''}` }
