// From a statement that was read to the entries the app keeps: whose account it is, a name and a category for each, and which are new.
import { matchMemberName } from '../nameMatch.js'
import { firstName } from '../safetyPlan.js'
import { newOnes } from '../spendStore.js'
import { nameKey, oneOffs, ruleKey, tidy } from './tidy.js'

const digits = (s) => String(s ?? '').replace(/\D/g, '')
/** "HDFC ••5678", "HDFC card ••4321": the account's name in the list; '' when the file says neither the bank nor the number */
export const accountName = (r) => (r.short || r.last4 ? `${r.short || 'Account'}${r.kind === 'card' && !/card|amex|slice|scapia/i.test(r.short) ? ' card' : ''}${r.last4 ? ` ••${r.last4}` : ''}` : '')

/** the accounts a statement can be of: the ones imported before, then the family's bank accounts: [{ name, who, kind }] */
export function accountsFor(saved = {}, banks = []) {
  const out = new Map(Object.entries(saved).filter(([n]) => n !== 'Cash').map(([name, a]) => [name, { name, who: a?.who || '', kind: a?.kind || 'account' }]))
  for (const b of banks) { if (b.status && b.status !== 'Active') continue; const l = digits(b.accountNumber).slice(-4), name = l.length === 4 ? `${shortBank(b.bankName)} ••${l}` : b.accountName || b.bankName; if (name && !out.has(name) && !(l && [...out.keys()].some((n) => n.endsWith(`••${l}`)))) out.set(name, { name, who: b.memberId || '', kind: 'account' }) }
  return [...out.values()]
}
const shortBank = (n) => String(n || 'Account').replace(/^state bank of india$/i, 'SBI').replace(/\s*(bank|ltd\.?|limited)\b/gi, '').trim() || 'Account'

/** the member whose name is printed over the table ("MR RAVI K VERMA", "Name : Verma Ravi") */
export function holderOf(people, head) {
  for (const l of String(head || '').split('\n').slice(0, 40)) { const t = l.replace(/\b(customer|account|a\/c|card ?holder|card ?member|primary|holder|name|mr|mrs|ms|dr|shri|smt|branch)\b[.:]?/gi, ' ').replace(/[^A-Za-z. ]+/g, ' ').replace(/\s+/g, ' ').trim(); if (t.length < 4 || t.split(' ').length > 9 || /\b(nagar|road|street|colony|layout|cross|lane|marg|bank|statement)\b/i.test(t)) continue; const m = matchMemberName(people, t); if (m) return m }
  return null
}

/** which account this is, and whose: the one imported before with the same last digits, else what the statement says, and its holder's name */
export function accountOf(r, { saved = {}, banks = [], people = [] } = {}) {
  const own = accountName(r), known = accountsFor(saved, banks), same = r.last4 && known.find((a) => a.name.endsWith(`••${r.last4}`) && (a.kind === 'card') === (r.kind === 'card')), name = same?.name || own
  const holder = holderOf(people, r.head), bank = banks.filter((b) => r.bank && String(b.bankName || '').toLowerCase().includes(String(r.short || r.bank).toLowerCase().split(' ')[0]))
  return { name, who: same?.who || holder?.memberId || (bank.length === 1 ? bank[0].memberId : '') || (people.length === 1 ? people[0].memberId : ''), known }
}

/** the statement's rows as entries of this account. learned: { ruleKey: category }; list: what is there already (names seen in other months) */
export function toEntries(r, { acc, who, learned = {}, people = [], list = [] }) {
  const names = people.map((p) => p.memberName).filter((n) => String(n || '').trim().length > 2), rows = r.rows.map((x) => { const t = tidy({ text: x.text, amount: x.amount, card: r.kind === 'card' }, { learned, people: names }); return { date: x.date, name: t.name, text: x.text, amount: x.amount, cat: t.cat, sure: t.sure, acc, who, bal: x.balance ?? null, by: 'statement' } })
  return oneOffs(rows, list)
}

/** several statements together: the same account's entries that are in two of the files, or saved before, are left out. files: [{ acc, entries }].
 *  Returns the files with { fresh, there }, in the order of their dates */
export function onlyNew(files, list = []) {
  let seen = list; const order = [...files].sort((a, b) => ((a.entries[0]?.date || '') < (b.entries[0]?.date || '') ? -1 : 1)), got = new Map()
  for (const f of order) { const r = newOnes(f.entries, seen.filter((e) => e.acc === f.acc)); got.set(f, r); seen = [...seen, ...r.fresh] }
  return files.map((f) => ({ ...f, ...got.get(f) }))
}

/** the names nobody has sorted yet, the biggest sums first: [{ key, name, n, total, into (money came in), texts }] */
export function unknownNames(entries) {
  const m = new Map()
  for (const e of entries) { if (e.sure !== false && e.cat !== 'other') continue; if (e.cat !== 'other' && e.cat !== 'income') continue; const k = `${nameKey(e.name) || e.name}|${e.amount > 0 ? 1 : 0}`, o = m.get(k) || { key: ruleKey(e.name, e.amount > 0) || e.name, id: k, name: e.name, n: 0, total: 0, into: e.amount > 0, texts: [], ids: [] }; o.n++; o.total += Math.abs(e.amount); if (e.id) o.ids.push(e.id); if (o.texts.length < 3) o.texts.push(e.text); m.set(k, o) }
  return [...m.values()].sort((a, b) => b.total - a.total)
}
export const whoFirst = (people, id) => firstName(people.find((p) => p.memberId === id)?.memberName)
