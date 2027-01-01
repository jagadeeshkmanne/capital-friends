// The dates to remind of, for the Apps Script web app: scripts/build-gas.mjs makes gas-webapp/ReminderRules.js from this, so the
// daily "Action required" email says the same dates, as many times, as the app's Reminders page (utils/autoReminders.js).
import { forMail as list, mailStage } from '../utils/autoReminders.js'

// what to do once it is late, in the family's words
const LATE = {
  premium: (r) => (r.life ? 'A late premium can end the cover. Paid already? Tap Paid in Reminders.' : 'Without a renewal there is no cover. Renewed already? Tap Renewed in Reminders.'),
  maturity: () => 'Where did the money go? Say it in the app, so your net worth stays right.',
  end: (r) => (r.flow === 'in' ? 'Ask the insurer for the money, then close the policy in the app.' : 'Close the policy in the app, or add the new one.'),
  lent: () => 'Money received? Add it in the app.', owe: () => 'Paid already? Add the payment in the app.', own: () => 'Done already? Tap Done in Reminders.',
}
/** every date in its notice or up to 30 days late: { title, sub, member, date, days, amount, key, stage (the email it is due for today, or ''), next (the one
 *  in the next 3 days: said today if an email goes anyway), say, last (the stage of its last email),
 *  kind, life, flow, by (the company or bank), ask (what marks it: 'paid', 'renewed', 'done', or ''): for a phone notification } */
export const forMail = (d, now) => list(d, now).map((r) => ({
  title: r.title, sub: r.kind === 'own' ? 'your reminder' : [r.sub, r.kind === 'emi' ? 'keep it in the bank account' : ''].filter(Boolean).join(' · '), member: r.whoName, date: r.date, days: r.days, amount: r.amount, key: r.key, stage: r.stage, next: r.next,
  say: r.days < 0 ? LATE[r.kind]?.(r) || '' : '', last: r.rolls ? '' : [...r.stages].pop() || '',
  kind: r.kind, life: !!r.life, flow: r.flow || '', ask: r.rolls ? '' : r.kind === 'premium' ? (r.life ? 'paid' : 'renewed') : r.kind === 'own' ? 'done' : '', by: String((r.kind === 'premium' ? r.ref?.company : r.kind === 'emi' ? r.ref?.lenderName : '') || '').trim(),
}))
export { mailStage }
