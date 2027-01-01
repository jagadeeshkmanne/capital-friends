// Actual spending as it is kept in the family's own sheet (tab 'Spending', gas-webapp/Spending.js), and how an entry is recognised, so the
// same statement, or two that overlap, never adds one twice. Plain JS: the server runs the same code (src/server/spend.js).
import { SPEND_CATS } from './spending.js'

const num = (v) => Number(v) || 0, two = (v) => Math.round(num(v) * 100), NAME = Object.fromEntries(SPEND_CATS.map((c) => [c.key, c.name])), KEY = Object.fromEntries(SPEND_CATS.map((c) => [c.name.toLowerCase(), c.key]))
/** the columns of the tab. The category is written by its name, so the sheet can be read (and changed) by hand */
export const COLUMNS = ['Date', 'Name', 'Amount', 'Category', 'One-off', 'Account', 'Person', 'Statement text', 'Balance', 'From', 'Note', 'Entry ID', 'Member ID', 'Import']
/** nothing that a sheet would take for a formula */
const words = (s, n = 200) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').replace(/^[\s=+@'"-]+/, '').slice(0, n)
export const toRow = (e, person = '') => [e.date, words(e.name, 80) || 'Entry', num(e.amount), NAME[e.cat] || NAME.other, e.one ? 'Yes' : '', words(e.acc, 60), words(person, 60), words(e.text, 300), e.bal === null || e.bal === undefined || e.bal === '' ? '' : num(e.bal), e.by === 'hand' ? 'By hand' : 'Statement', words(e.note, 200), e.id, e.who || '', e.imp || '']
export const fromRow = (r) => ({ date: String(r[0]).slice(0, 10), name: String(r[1] || ''), amount: num(r[2]), cat: KEY[String(r[3]).trim().toLowerCase()] || 'other', one: /^y/i.test(String(r[4])), acc: String(r[5] || ''), text: String(r[7] || ''), bal: r[8] === '' || r[8] == null ? null : num(r[8]), by: /hand/i.test(String(r[9])) ? 'hand' : 'statement', note: String(r[10] || ''), id: String(r[11] || ''), who: String(r[12] || ''), imp: String(r[13] || '') })

/**
 * Which of these entries are not there yet. An entry is the same when its account, day and amount are the same, and its balance too when
 * both have one (the same shop twice on a day has two balances); without a balance they are counted: two are there, two more are the same two.
 * rows, existing: [{ acc, date, amount, bal }]. Returns { fresh, there }.
 */
export function newOnes(rows, existing) {
  const at = new Map(), key = (e) => `${e.acc}|${e.date}|${two(e.amount)}`; for (const e of existing || []) { if (e.by === 'hand') continue; const k = key(e), l = at.get(k); if (l) l.push(e.bal ?? null); else at.set(k, [e.bal ?? null]) }
  const fresh = [], there = []
  for (const e of rows) { const l = at.get(key(e)); let i = -1; if (l?.length) { if (e.bal == null) i = l.length - 1; else { i = l.findIndex((b) => b != null && two(b) === two(e.bal)); if (i < 0) i = l.findIndex((b) => b == null) } } if (i >= 0) { l.splice(i, 1); there.push(e) } else fresh.push(e) }
  return { fresh, there }
}

/** an import's own id: when, which of the files, and a number that is not used twice ("I20270101103015-2-481") */
export const importId = (n, now = new Date(), salt = '000') => `I${[now.getFullYear(), now.getMonth() + 1, now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds()].map((x) => String(x).padStart(2, '0')).join('')}-${n}-${salt}`
/** what was imported: each account with its statements, the newest first: [{ acc, who, n, from, to, hand, imps: [{ imp, n, from, to, at: '2027-01-01' }] }] */
export function importsOf(list) {
  const m = new Map(), grow = (o, e) => { o.n++; if (!o.from || e.date < o.from) o.from = e.date; if (!o.to || e.date > o.to) o.to = e.date; return o }
  for (const e of list || []) { const a = m.get(e.acc) || { acc: e.acc, who: e.who, n: 0, from: '', to: '', hand: 0, imps: new Map() }; grow(a, e); if (e.by === 'hand') a.hand++; if (e.imp) a.imps.set(e.imp, grow(a.imps.get(e.imp) || { imp: e.imp, n: 0, from: '', to: '', at: e.imp.replace(/^I(\d{4})(\d{2})(\d{2}).*$/, '$1-$2-$3') }, e)); m.set(e.acc, a) }
  return [...m.values()].map((a) => ({ ...a, imps: [...a.imps.values()].sort((x, y) => (x.to < y.to ? 1 : x.to > y.to ? -1 : 0)) })).sort((a, b) => (a.acc === 'Cash' ? 1 : 0) - (b.acc === 'Cash' ? 1 : 0) || b.n - a.n)
}

/** last month's statements that are not in yet: the accounts whose newest import was before this month began (and not four months ago: those were given
 *  up). The same rule as the monthly reminder, gas-webapp/ActionEmail.js banksDue_. { month: 'December', accs: [names] } or null */
export function notInYet(list, now = new Date()) {
  const key = (back) => { const d = new Date(now.getFullYear(), now.getMonth() - back, 1); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}01` }, last = {}
  for (const e of list || []) { const at = /^I(\d{8})/.exec(e.imp || '')?.[1]; if (at && !(last[e.acc] > at)) last[e.acc] = at }
  const accs = Object.keys(last).filter((a) => last[a] < key(0) && last[a] >= key(4)).sort()
  return accs.length ? { month: new Date(now.getFullYear(), now.getMonth() - 1, 1).toLocaleString('en', { month: 'long' }), accs } : null
}

/** money moved between two accounts of the family: it goes out of one and comes into another, the same amount, within three days. Only
 *  entries nobody has sorted are taken (a transfer is never guessed over a picked category). Returns the changed entries' new category */
export function ownMoves(list) {
  const open = (e) => ['other', 'income'].includes(e.cat) && Math.abs(e.amount) >= 500 && e.by !== 'hand', day = (d) => new Date(`${d}T00:00:00`).getTime() / 864e5, outs = list.filter((e) => e.amount < 0 && open(e)), ins = list.filter((e) => e.amount > 0 && open(e)), used = new Set(), out = []
  for (const o of outs) { const m = ins.filter((i) => !used.has(i) && i.acc !== o.acc && two(i.amount) === -two(o.amount) && Math.abs(day(i.date) - day(o.date)) <= 3); if (m.length === 1) { used.add(m[0]); out.push(o, m[0]) } }
  return out
}
