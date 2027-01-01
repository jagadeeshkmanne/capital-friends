// The words of a phone notification about dates, from the day's Action required email (gas-webapp/ActionEmail.js). One date: what and
// when, what to do, and a button to mark it. After its date, if nobody marked it, it asks "Did you pay the LIC premium?". Several: how
// many, and a small list (drawn by public/sw.js where the browser shows pictures, else one line each); but one that has to be paid by
// tomorrow, or was not marked, is never hidden in a list: it is said in full, with its button, and the others in one line. Never an amount: it shows on a
// locked screen. The news of the funds is a notification of its own (fundNews.js).
// The words are plain facts, never "Pay now": Chrome on Android reads each website's message and hides what sounds like spam.
//   due: [{ key, title, days, date, kind, life, flow, by (the company or bank), ask: 'paid' | 'renewed' | 'done' | '' }] the nearest first
//   count: everything to do · first: the email's first other thing
//   add: last month's statements are to be imported { month: 'December', cas: mutual funds, spend: bank and cards }, or null
// Returns { title, body, url, kind: its picture (public/n), act: [[button, page or '' (only close it)]], list: [[kind, name, when]] }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const day = (d) => { const x = d instanceof Date ? d : new Date(d); return d && !isNaN(x.getTime()) ? `${x.getDate()} ${MON[x.getMonth()]}` : '' }
const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1), some = (n) => `${Math.abs(n)} day${Math.abs(n) === 1 ? '' : 's'}`
/** "Life Insurance Corporation of India" → LIC, "Star Health and Allied Insurance Co Ltd" → Star Health */
function company(by) {
  const s = String(by || '').trim(); if (/life insurance corporation|^lic\b/i.test(s)) return 'LIC'
  const c = s.replace(/\s+(and allied )?(general )?insurance\b.*$/i, '').replace(/\s+(co|company|ltd|limited|pvt)\b.*$/i, '').trim(); return c.length <= 22 ? c : ''
}
/** what it is called: "LIC premium", "Health insurance renewal", "SBI FD matures", "Kids college goal" */
const nameOf = (x) => (x.kind === 'premium' && x.life && company(x.by) ? `${company(x.by)} premium` : String(x.title || 'A date').replace(/: its date$/, ' goal'))
const thing = (x) => (x.life ? nameOf(x) : String(x.title).replace(/\s+renewal$/i, '').toLowerCase())
const past = (t) => t.replace(/matures$/, 'matured').replace(/ends$/, 'ended')
/** "LIC premium in 7 days" · "SBI FD matures tomorrow" · "LIC premium is due today" · "LIC premium: 3 days late" · "SBI FD matured 3 days ago" */
export function dueLine(x) {
  const t = nameOf(x), runs = /\b(matures|ends)$/.test(t)
  if (x.days < 0) return runs ? `${past(t)} ${some(x.days)} ago` : `${t}: ${some(x.days)} late`
  return `${t} ${x.days === 0 ? (runs || !/premium|emi/.test(x.kind || '') ? 'today' : 'is due today') : x.days === 1 ? (x.kind === 'premium' ? 'is due tomorrow' : 'tomorrow') : `in ${some(x.days)}`}`
}
function toDo({ kind, life, flow, days, date, by }) {
  const on = day(date), late = days < 0, now = days === 0
  if (kind === 'premium') return late ? (life ? `It was due ${some(days)} ago${on ? `, on ${on}` : ''}` : `It ended ${some(days)} ago. No cover until it is renewed`) : days === 1 ? (life ? `On ${on}. A payment can take a day to arrive` : `On ${on}. The cover goes on once it is renewed`) : now ? `The cover goes on once it is ${life ? 'paid' : 'renewed'}` : `By ${on}, so that the cover goes on`
  if (kind === 'maturity') return late ? 'Say in the app where the money went' : `${now ? 'Renew it or take it out' : `On ${on} · renew it or take it out`}`
  if (kind === 'end') return late ? 'Close the policy in the app' : [`On ${on}`, flow === 'in' && 'ask the insurer for the money'].filter(Boolean).join(' · ')
  if (kind === 'emi') return [by, `on ${on}`, 'keep it in the bank'].filter(Boolean).join(' · ')
  if (kind === 'lent') return late ? 'Got it back? Add it in the app' : `On ${on} · ask for it back`
  if (kind === 'tax') return `Until ${on} · see what to sell and buy back`
  if (kind === 'owe') return late ? 'Paid already? Add it in the app' : `On ${on} · pay it back`
  return late ? `It was ${some(days)} ago${on ? `, on ${on}` : ''}` : on ? `${now ? 'Today' : 'On'}${now ? ',' : ''} ${on}` : 'Tap to open it'
}
const PICTURE = { premium: 'shield', end: 'shield', maturity: 'bank' }
const picture = (x) => (x.kind === 'premium' && x.days < 0 ? 'late' : x.kind === 'emi' ? (/home/i.test(x.title) ? 'home' : 'card') : PICTURE[x.kind] || 'bell')
const WORD = { paid: ['Yes, paid', 'Paid', 'Paid already'], renewed: ['Yes, renewed', 'Renewed', 'Renewed already'], done: ['Done', 'Done', 'Done already'] }
/** the buttons that mark it: after its date also "Not yet", which only closes it */
const buttons = (x) => { const w = WORD[x.ask], page = `/reminders?done=${encodeURIComponent(x.key || '')}`; return !w || !x.key ? [] : x.days < 0 ? [[w[0], page], ['Not yet', '']] : [[w[x.days === 0 ? 1 : 2], page]] }
const ask = (x) => (x.days < 0 && x.ask === 'paid' ? `Did you pay the ${thing(x)}?` : x.days < 0 && x.ask === 'renewed' ? `Did you renew the ${thing(x)}?` : x.days < 0 && x.ask === 'done' ? `${nameOf(x)}: done?` : '')
const MOST = 4
const FUNDS = '/import', BANKS = '/accounts/import-statement'
/** last month's statements, once a month: one button for each kind the family imports */
const statements = ({ month, cas, spend }, more) => ({ title: `${month} statements can be added`, body: (cas && spend ? 'Mutual funds, and bank and cards' : cas ? 'The CAMS statement of your mutual funds' : 'Your bank and card statements') + (more > 0 ? `\nAlso: ${more} more thing${more === 1 ? '' : 's'} to do` : ''), url: cas ? FUNDS : BANKS, kind: 'file', ...(cas && spend ? { act: [['Mutual funds', FUNDS], ['Bank and cards', BANKS]] } : {}) })

export function pushText({ due = [], count = 0, first = '', add = null } = {}) {
  if (!due.length && add) return statements(add, count - 1)
  if (!due.length) return { title: count === 1 ? '1 thing to do' : `${count || 'A few'} things to do`, body: cap(first || 'Open Capital Friends to see them'), url: '/action-items', kind: 'bell' }
  const now = due.filter((x) => x.ask && x.days <= 1), a = now.length === 1 ? now[0] : due[0], kind = picture(a), rest = due.filter((x) => x !== a), url = a.kind === 'tax' && !rest.length ? '/tax-harvesting' : '/reminders'
  if (!rest.length || now.length === 1) return { title: ask(a) || dueLine(a), body: cap(toDo(a)) + (rest.length ? `\nAlso: ${dueLine(rest[0])}${rest.length > 1 ? `, and ${rest.length - 1} more` : ''}` : '') + (add ? `\nAlso: ${add.month} statements can be added` : ''), url, kind, act: buttons(a) }
  const late = due.filter((x) => x.days < 0).length, come = due.length - late, most = MOST - (add ? 1 : 0), shown = due.length > most ? due.slice(0, most - 1) : due, left = due.length - shown.length
  const when = (x) => (x.days < 0 ? `${some(x.days)} ${/\b(matures|ends)$/.test(nameOf(x)) ? 'ago' : 'late'}` : x.days === 0 ? 'Today' : x.days === 1 ? 'Tomorrow' : some(x.days))
  return { title: late && come ? `${late} late, ${come} coming up` : late ? `${late} dates are late` : `${come} dates are coming up`, body: `${late ? 'First' : 'The nearest'}: ${dueLine(a)}`, url, kind,
    list: [...shown.map((x) => [picture(x), x.days < 0 ? past(nameOf(x)) : nameOf(x), when(x)]), ...(left > 0 ? [['bell', `and ${left} more`, '']] : []), ...(add ? [['file', `${add.month} statements`, 'To add']] : [])] }
}
