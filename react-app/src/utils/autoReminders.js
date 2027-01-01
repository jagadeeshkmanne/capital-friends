// The dates the app already knows, as reminders nobody has to type: each loan's EMI, each policy's premium or renewal,
// the day a deposit, a bond, a PPF or a policy matures, the SIPs, and money lent or borrowed. They are worked out fresh
// from the loan, the policy or the deposit itself: change the date there and its reminder changes; close it and its
// reminder is gone. The family's own (typed) reminders are listed with them, in the same shape.
// How often: mailStage below. Nobody gets more than 8 emails about one date, and nothing is dropped unseen: what is not
// marked as paid or done stays in the app as late.
// Plain JS (no React): the server's "Action required" email runs the same code (server/reminders.js).
import { isLent, lentNow, isFamilyLoan, loanNow, loanLabel, toDay, dayText, addMonths } from './moneyLent.js'
import { dueOf, endOf, noticeOf, paidUp, payTerm, premiumMonths, premiumsLeft } from './insurance.js'
import { fromOffice } from '../data/insuranceEmergency.js'

const DAY = 864e5
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0)
const txt = (v) => String(v ?? '').trim()
/** the extra details of a loan, a policy or an investment (an object, JSON, or JSON inside JSON on older rows) */
export function dynOf(x) {
  let d = x?.dynamicFields
  try { if (typeof d === 'string') d = JSON.parse(d || '{}'); if (typeof d === 'string') d = JSON.parse(d) } catch { d = {} }
  return d && typeof d === 'object' ? d : {}
}
const live = (x) => !x?.status || x.status === 'Active'

/** the 5th of every month: the next one from a day on (a 31st is the last day of a shorter month) */
function nextMonthly(day, today) {
  const at = (y, m) => new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()))
  const t = at(today.getFullYear(), today.getMonth())
  return t >= today ? t : at(today.getFullYear(), today.getMonth() + 1)
}
export const isPPF = (i) => /^ppf\b|public provident/i.test(txt(i?.investmentType))
/** what has a day it matures: deposits, bonds and the post office's schemes */
export const hasMaturity = (type) => /fixed deposit|^fd\b|recurring|^rd\b|bond|debenture|\bncd\b|^sgb\b|^nsc\b|^kvp\b|kisan vikas|national savings|time deposit|post office|^scss\b|senior citizen|sukanya|^ssy\b/i.test(txt(type))
/** A PPF matures 15 financial years after the year it was opened in: opened in June 2012, on 1 April 2028. */
export function ppfMaturity(openedOn) {
  const d = toDay(openedOn)
  return d ? new Date(d.getFullYear() + (d.getMonth() >= 3 ? 1 : 0) + 15, 3, 1) : null
}
/** the day an investment matures: { date, block } (block: a PPF past its 15 years, at the end of a 5-year block), or null */
export function maturityOf(i, today = toDay(new Date())) {
  const d = dynOf(i)
  if (isPPF(i)) {
    let at = toDay(d.maturityDate) || ppfMaturity(d.openedOn), block = false
    if (!at) return null
    while (at < today) { at = addMonths(at, 60); block = true }
    return { date: at, block }
  }
  const at = hasMaturity(i?.investmentType) ? toDay(d.maturityDate) : null
  return at && { date: at, block: false }
}

const ORD = (n) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`
const EVERY = { 0: 'once', 1: 'every month', 3: 'every 3 months', 6: 'every 6 months', 12: 'every year' }
export const dayOfMonth = (n) => `${ORD(n)} of every month`

// a policy in words: what its date means
const POLICY = { Health: 'Health insurance renewal', Motor: 'Motor insurance renewal', 'Home Insurance': 'Home insurance renewal', Travel: 'Travel insurance ends',
  'Personal Accident': 'Accident cover renewal', 'Term Life': 'Term insurance premium', 'Life Insurance': 'Life insurance premium' }
const isLife = (p) => /life/i.test(txt(p?.policyType)), isTerm = (p) => /term/i.test(txt(p?.policyType))

/** the day of the month a fund's SIP goes out: its most common day in the last year (a holiday moves a few to the next days) */
function sipDay(txns, today) {
  const from = addMonths(today, -13), n = {}
  for (const t of txns) { const d = toDay(t.date); if (d && d >= from && d <= today) n[d.getDate()] = (n[d.getDate()] || 0) + 1 }
  const best = Object.entries(n).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]
  return best ? Number(best[0]) : 0
}
const cleanFund = (s) => txt(s).replace(/\s*[-–(].*$/, '').replace(/\s+(direct|regular)\b.*$/i, '')

// which automatic reminder an own (typed) one already says
const SAME = { 'Loan EMI': 'emi', 'Insurance Renewal': 'premium', 'FD Maturity': 'maturity', 'SIP Due Date': 'sip' }

// ── how often it is said ──
/** the days after its date a late one is mailed again; after the last, it stays in the app only */
export const LATE_DAYS = [3, 10, 17, 24]
const ALL = ['n', 'w', 'e', 'd', 'l1', 'l2', 'l3', 'l4'], QUARTER = ALL.slice(0, 6)
/** once a month is often enough to be said less: its notice, the day before, and once when it is late */
const MONTH = ['n', 'e', 'l1']
/** Which email a reminder is due for today, or '': n when its notice starts, w a week before, e the day before (the last day to pay
 *  in time, so every kind that waits for somebody has it), d on its day, l1 to l4 when it is 3, 10, 17 and 24 days late. Each is sent
 *  once for a date, so 8 at most; Paid, Renewed or Done ends it at once. One that goes on by itself every month (an EMI, a monthly
 *  premium) has only the first. stages: the ones this kind has. */
export function mailStage({ days, notice = 7, stages = ALL }) {
  const late = LATE_DAYS.filter((n) => -days >= n).length
  const now = days > notice ? '' : days === 1 && stages.includes('e') ? 'e' : days > 7 ? 'n' : days > 0 ? (notice > 7 ? 'w' : 'n') : !late ? 'd' : -days < LATE_DAYS[LATE_DAYS.length - 1] + 7 ? `l${late}` : ''
  return stages.includes(now) ? now : ''
}
/** The email it would get in the next 3 days: when one goes out today for something else, this is said in it too, and not again
 *  on its own (two dates in one week: one email). Not the day before, its day itself, or the first one after it: those keep their day. */
export function nextStage(r) {
  const now = mailStage(r)
  for (let k = 1; k <= 3; k++) { const s = mailStage({ ...r, days: r.days - k }); if (s && s !== now) return ['e', 'd', 'l1'].includes(s) ? '' : s }
  return ''
}
/** is it said in an email that goes out today, even when it is not the reason for it */
export const inMail = (r) => r.mail && r.days <= r.notice + 3 && r.days > -31 && (r.days >= 0 || !r.rolls)

/**
 * @param d    { liabilityList, insurancePolicies, otherInvList, mfPortfolios, mfHoldings, mfTransactions, reminderList, settings }
 * @returns    every date still to come (and deposits or loans whose date has passed), soonest first:
 *   { id, kind: 'emi'|'premium'|'end'|'maturity'|'sip'|'lent'|'owe'|'tax', title, sub, who (member id), whoName, date (Date), days (to it; below 0: late),
 *     every (months between two; 0: once), when ('5th of every month'), amount, flow: 'out'|'in', notice (days before it is said),
 *     stages (its emails), rolls (goes on by itself, never late), ref (the loan, policy, deposit or typed reminder itself),
 *     mail (an email is sent for it), to (the page it is changed on), key (the email's) }
 */
export function autoReminders(d, now = new Date()) {
  const today = toDay(now), out = []
  const mailOf = readMail(d.settings)
  const add = (r) => out.push({ sub: '', who: '', whoName: '', amount: 0, every: 0, flow: 'out', when: EVERY[r.every || 0], stages: r.rolls ? ['n'] : r.every === 1 ? MONTH : ALL, ...r,
    days: Math.round((r.date - today) / DAY), mail: mailOf[r.id] != null ? !!mailOf[r.id] : r.kind !== 'sip' })

  // one record that cannot be read never stops the others
  const each = (list, fn) => { for (const x of list || []) { try { fn(x) } catch { /* left out */ } } }

  each(d.liabilityList, (l) => {
    if (!live(l) || !(num(l.outstandingBalance) > 0)) return
    const who = { ref: l, who: txt(l.familyMemberId), whoName: txt(l.familyMemberName), to: `/accounts/loans?edit=${l.liabilityId}` }
    if (isFamilyLoan(l)) {
      const s = loanNow(l, today)
      if (s.due && s.owed > 0) add({ id: `owe:${l.liabilityId}`, kind: 'owe', title: `Pay ${txt(l.lenderName) || 'family'} back`, sub: txt(s.dyn.relation), date: s.due,
        amount: Math.round(s.plan === 'monthly' && s.monthly > 0 ? Math.min(s.monthly, s.owed) : s.owed), every: s.plan === 'monthly' ? 1 : 0, notice: 7, own: true, key: `flend:${l.liabilityId}:${dayText(s.due)}`, ...who })
      return
    }
    const day = Math.round(num(dynOf(l).emiDay))
    if (!(num(l.emiAmount) > 0) || !(day >= 1 && day <= 31)) return
    const date = nextMonthly(day, today)
    add({ id: `emi:${l.liabilityId}`, kind: 'emi', title: `${loanLabel(l)} EMI`, sub: txt(l.lenderName), date, amount: num(l.emiAmount), every: 1, when: dayOfMonth(day), day, notice: 3, rolls: true, ...who })
  })

  each(d.insurancePolicies, (p) => {
    if (!live(p) || fromOffice(p)) return   // the office renews its own cover
    const due = dueOf(p, now), end = endOf(p, now), life = isLife(p)
    const who = { ref: p, who: txt(p.memberId), whoName: txt(p.insuredMember), sub: [txt(p.company), txt(p.policyName), due && premiumsLeft(p, now) === 1 && 'the last premium'].filter(Boolean).join(' · '), to: `/accounts/insurance?edit=${p.policyId}` }
    if (due && !(due.once && due.days < 0)) add({ id: `prem:${p.policyId}`, kind: 'premium', life, title: POLICY[p.policyType] || 'Insurance renewal', date: due.date, amount: num(p.premium), every: due.once ? 0 : due.months,
      notice: noticeOf(p), rolls: due.rolls, until: payTerm(p)?.over || end?.date, key: `ins:${p.policyId}:${dayText(due.date)}`, ...(due.once ? { stages: ['w', 'e'] } : due.months === 3 ? { stages: QUARTER } : {}), ...who })
    if (end) add({ id: `end:${p.policyId}`, kind: 'end', title: isTerm(p) ? 'Term cover ends' : 'Life policy matures', date: end.date, flow: isTerm(p) ? '' : 'in', amount: isTerm(p) ? 0 : num(p.sumAssured), notice: 30, ...who })
  })

  each(d.otherInvList, (i) => {
    if (!live(i)) return
    const who = { ref: i, who: txt(i.familyMemberId), whoName: txt(i.familyMemberName), to: `/investments/${isLent(i) ? 'lent' : isPPF(i) ? 'ppf' : /bond|debenture|\bncd\b/i.test(txt(i.investmentType)) ? 'bonds' : /fixed deposit|^fd\b|recurring|^rd\b/i.test(txt(i.investmentType)) ? 'deposits' : 'more'}?p=${i.investmentId}` }
    if (isLent(i)) {
      const s = lentNow(i, today)
      if (s.due && s.owed > 0) add({ id: `lent:${i.investmentId}`, kind: 'lent', title: `${txt(i.investmentName) || 'Money lent'} to pay back`, sub: txt(s.dyn.relation), date: s.due, flow: 'in',
        amount: Math.round(s.plan === 'monthly' && s.monthly > 0 ? Math.min(s.monthly, s.owed) : s.owed), every: s.plan === 'monthly' ? 1 : 0, notice: 7, own: true, ...who })
      return
    }
    const m = maturityOf(i, today)
    if (!m) return
    const name = txt(i.investmentName) || txt(i.investmentType)
    add({ id: `mat:${i.investmentId}`, kind: 'maturity', title: m.block ? `${name}: 5-year block ends` : `${name} matures`, sub: name.toLowerCase().includes(txt(i.investmentType).toLowerCase()) ? '' : txt(i.investmentType),
      date: m.date, flow: 'in', amount: num(i.currentValue), notice: 30, key: `mat:${i.investmentId}:${dayText(m.date)}`, ...who })
  })

  // the gain that is free of tax this financial year: what is left is worked out while the app is open (hooks/useTaxLeft.js)
  const tax = readTax(d.settings)
  if (tax.gain >= 20000 && tax.to && toDay(tax.to) >= today) add({ id: 'tax', kind: 'tax', title: 'This year’s tax-free gain ends', sub: 'sell by then and buy the same back', date: toDay(tax.to), when: 'every year', notice: 21, stages: ['n', 'w'], rolls: true, flow: '', key: `tax:${tax.to}`, to: '/tax-harvesting' })

  // SIPs: one reminder a person for each day of the month they go out
  const owner = Object.fromEntries((d.mfPortfolios || []).map((p) => [p.portfolioId, p])), byKey = {}
  for (const h of d.mfHoldings || []) if (num(h.ongoingSIP) > 0) byKey[`${h.portfolioId}|${h.schemeCode || h.fundCode}`] = { h, t: [] }
  for (const t of d.mfTransactions || []) {
    const g = byKey[`${t.portfolioId}|${t.schemeCode || t.fundCode}`]
    if (g && /SIP/i.test(txt(t.transactionType)) && txt(t.type).toUpperCase() !== 'SELL') g.t.push(t)
  }
  const sips = {}
  for (const { h, t } of Object.values(byKey)) {
    const day = sipDay(t, today), p = owner[h.portfolioId]
    if (!day || (p && p.status === 'Inactive')) continue
    const k = `${txt(p?.ownerId)}:${day}`, g = sips[k] || (sips[k] = { day, p, amount: 0, names: new Set() })
    g.amount += num(h.ongoingSIP); g.names.add(cleanFund(h.schemeName || h.fundName))
  }
  for (const [k, g] of Object.entries(sips)) {
    const names = [...g.names]
    add({ id: `sip:${k}`, kind: 'sip', title: names.length === 1 ? `SIP: ${names[0]}` : `${names.length} SIPs`, sub: names.length > 1 ? `${names[0]} and ${names.length - 1} more` : '', who: txt(g.p?.ownerId), whoName: txt(g.p?.ownerName),
      date: nextMonthly(g.day, today), amount: Math.round(g.amount), every: 1, when: dayOfMonth(g.day), day: g.day, notice: 2, rolls: true, to: '/investments/mutual-funds?tab=funds' })
  }

  // one the family typed for the same thing on the same day is enough
  const typed = (d.reminderList || []).filter((r) => SAME[r.reminderType] && r.isActive !== false && r.status !== 'Completed').map((r) => `${SAME[r.reminderType]}|${dayText(ownDay(r, now))}`)
  return out.filter((r) => !typed.includes(`${r.kind}|${dayText(r.date)}`)).map((r) => ({ key: `${r.id}:${dayText(r.date)}`, ...r })).sort((a, b) => a.date - b.date || b.amount - a.amount)
}

const FREQ = { Monthly: 1, Quarterly: 3, 'Half-Yearly': 6, Yearly: 12 }, STEP = { Daily: 1, Weekly: 7 }
const ownNotice = (r) => (r.advanceNoticeDays === 0 || r.advanceNoticeDays === '0' ? 0 : num(r.advanceNoticeDays) || 7)
/** the k-th date of a typed reminder, from the one typed (so the 31st stays the 31st) */
const ownAt = (r, k) => { const d = toDay(r.dueDate), n = STEP[r.frequency]; return n ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + k * n) : addMonths(d, k * FREQ[r.frequency]) }
/** The day a typed reminder is for now. One that comes back waits for Done, and is late, until the next one's notice begins; a
 *  daily or weekly one moves on the day after. null: it has no date, or its last one is over. */
export function ownDay(r, now = new Date()) {
  const first = toDay(r?.dueDate), today = toDay(now), end = toDay(r?.recurrenceEndDate); if (!first) return null
  if (!FREQ[r.frequency] && !STEP[r.frequency]) return first
  let date = first
  for (let k = 1; ; k++) {
    const next = ownAt(r, k)
    if (STEP[r.frequency] ? date >= today : Math.round((next - today) / DAY) > ownNotice(r)) break
    if (end && next > end) return STEP[r.frequency] ? null : date
    date = next
  }
  return date
}
/** what "Done" saves on a typed reminder: its next date, or Completed */
export function ownDone(r, now = new Date()) {
  const at = ownDay(r, now), end = toDay(r?.recurrenceEndDate)
  if (!at || (!FREQ[r.frequency] && !STEP[r.frequency])) return { status: 'Completed' }
  let k = 1; while (ownAt(r, k) <= at) k++
  const next = ownAt(r, k)
  return end && next > end ? { status: 'Completed' } : { dueDate: dayText(next), status: 'Pending' }
}
const OWN_STAGES = { Daily: [], Weekly: ['d'], Monthly: MONTH, Quarterly: QUARTER }
/** the family's own reminders in the same shape (kind 'own'; ref: the reminder itself) */
export function ownReminders(list, now = new Date(), settings) {
  const today = toDay(now), mailOf = readMail(settings), out = []
  for (const r of list || []) {
    try {
      const date = r.isActive !== false && !['Completed', 'Cancelled'].includes(r.status) ? ownDay(r, now) : null; if (!date) continue
      const every = FREQ[r.frequency] || 0, id = `own:${r.reminderId}`
      out.push({ id, kind: 'own', title: txt(r.title), sub: txt(r.description) || (r.reminderType === 'Custom' ? '' : txt(r.reminderType)), who: txt(r.familyMemberId), whoName: txt(r.familyMemberName || r.familyMember), date, days: Math.round((date - today) / DAY),
        every, when: STEP[r.frequency] ? `every ${STEP[r.frequency] === 1 ? 'day' : 'week'}` : EVERY[every], amount: 0, flow: '', notice: ownNotice(r), stages: r.frequency === 'Monthly' && !ownNotice(r) ? ['d', 'l1'] : OWN_STAGES[r.frequency] || ALL, mail: mailOf[id] != null ? !!mailOf[id] : true, to: '/reminders', key: `rem:${r.reminderId}:${dayText(date)}`, ref: r })
    } catch { /* one that cannot be read never stops the others */ }
  }
  return out
}

/** both together, soonest first */
export const allReminders = (d, now = new Date()) => [...autoReminders(d, now), ...ownReminders(d.reminderList, now, d.settings)].sort((a, b) => a.date - b.date || b.amount - a.amount)
/** for today's email: every date in its notice or up to 30 days late, each with the email it is due for (stage), or due for in
 *  the next 3 days (next) */
export const forMail = (d, now = new Date()) => allReminders(d, now).filter(inMail).map((r) => ({ ...r, stage: mailStage(r), next: nextStage(r) })).filter((r) => r.days <= r.notice || r.next)

/** The next 12 months, month by month: [{ key: '2027-01', y, m, items, out, in }]. A date that comes back is in each of its months. */
export function yearAhead(items, now = new Date(), months = 12) {
  const today = toDay(now), end = new Date(today.getFullYear(), today.getMonth() + months, 0)
  const by = Array.from({ length: months }, (_, i) => { const t = new Date(today.getFullYear(), today.getMonth() + i, 1); return { key: dayText(t).slice(0, 7), y: t.getFullYear(), m: t.getMonth(), items: [], out: 0, in: 0 } })
  for (const r of items) {
    // an EMI on the 31st is on the 30th or 28th of a shorter month, and back on the 31st after it
    const at = (k) => (r.day ? new Date(r.date.getFullYear(), r.date.getMonth() + k, Math.min(r.day, new Date(r.date.getFullYear(), r.date.getMonth() + k + 1, 0).getDate())) : addMonths(r.date, k * r.every))
    for (let k = 0; k === 0 || r.every > 0; k += 1) {
      const t = at(k)
      if (t > end || (r.until && t >= r.until)) break
      if (t < today) continue   // a late one: only its next ones
      const b = by[(t.getFullYear() - today.getFullYear()) * 12 + t.getMonth() - today.getMonth()]
      b.items.push({ ...r, date: t, days: Math.round((t - today) / DAY) })
      if (r.flow === 'out') b.out += r.amount
      else if (r.flow === 'in') b.in += r.amount
    }
  }
  for (const b of by) b.items.sort((a, c) => a.date - c.date || c.amount - a.amount)
  return by
}

/** Dates not in the app yet, so nothing can be said before them: [{ id, kind: 'emi'|'premium'|'maturity'|'ppf', ref (the loan, policy or investment), title, sub, ask }] */
export function missingDates(d) {
  const out = []
  for (const l of d.liabilityList || []) {
    if (!live(l) || isFamilyLoan(l) || !(num(l.outstandingBalance) > 0) || !(num(l.emiAmount) > 0) || num(dynOf(l).emiDay) > 0) continue
    out.push({ id: `emi:${l.liabilityId}`, kind: 'emi', ref: l, who: txt(l.familyMemberId), title: `${loanLabel(l)} EMI`, sub: txt(l.lenderName), ask: 'Which day of the month?' })
  }
  for (const p of d.insurancePolicies || []) {
    if (!live(p) || (isLife(p) && (premiumMonths(p) === 0 || paidUp(p))) || toDay(dynOf(p).renewalDate) || fromOffice(p)) continue
    out.push({ id: `prem:${p.policyId}`, kind: 'premium', ref: p, who: txt(p.memberId), title: (POLICY[p.policyType] || 'Insurance renewal'), sub: [txt(p.company), txt(p.policyName)].filter(Boolean).join(' · '), ask: isLife(p) ? 'Next premium on' : 'Renews on' })
  }
  for (const i of d.otherInvList || []) {
    if (!live(i) || isLent(i)) continue
    const x = dynOf(i), name = txt(i.investmentName) || txt(i.investmentType)
    if (isPPF(i)) { if (!toDay(x.maturityDate) && !toDay(x.openedOn)) out.push({ id: `mat:${i.investmentId}`, kind: 'ppf', ref: i, who: txt(i.familyMemberId), title: name, sub: 'PPF: its maturity is worked out from this', ask: 'Opened on' }) }
    else if (hasMaturity(i.investmentType) && !toDay(x.maturityDate)) out.push({ id: `mat:${i.investmentId}`, kind: 'maturity', ref: i, who: txt(i.familyMemberId), title: name, sub: name.toLowerCase().includes(txt(i.investmentType).toLowerCase()) ? '' : txt(i.investmentType), ask: 'Matures on' })
  }
  return out
}

// what each year's tax-free gain still has room for: Settings › TaxLeft, { gain, to: '2027-03-31' } (hooks/useTaxLeft.js)
export const TAX_KEY = 'TaxLeft'
export function readTax(settings) { try { const t = JSON.parse(settings?.[TAX_KEY] || '{}'); return t && typeof t === 'object' ? t : {} } catch { return {} } }

// which ones send an email, where a person changed it: Settings › ReminderMail, { id: 0 | 1 }
export const MAIL_KEY = 'ReminderMail'
export function readMail(settings) { try { const m = JSON.parse(settings?.[MAIL_KEY] || '{}'); return m && typeof m === 'object' ? m : {} } catch { return {} } }
