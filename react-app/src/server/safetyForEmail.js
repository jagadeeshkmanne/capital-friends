// The Family safety plan for the family email's PDF: the app's own numbers (utils/safetyModel.js, as the Safety plan
// page works them out), worded the way the page's Family view shows them (pages/accounts/SafetyPlan.jsx). Bundled with
// goalsForEmail.js into gas-webapp/GoalsEngine.js, so the server can send the plan even when nobody has opened the app.
// No React, no browser: plain data in, plain sections out. The server turns them into the PDF (gas-webapp/SafetyPdf.js).
import { budgetModel } from '../utils/budgetModel'
import { safetyModel } from '../utils/safetyModel'
import { computeGoalPool, computeGoalsPlan } from '../utils/goalsCompute'
import { withGoalMembers } from '../utils/goalExtras'
import { withPortfolioOwners } from '../utils/portfolioOwners'
import { withLentToday, withFamilyLoansToday, loanNow } from '../utils/moneyLent'
import { firstName, loanName, placeAsk } from '../utils/safetyPlan'
import { coversOf, healthKind, deductibleOf } from '../utils/insurance'
import { formatINR } from '../data/familyData'

const num = (v) => Number(v) || 0
const L = (n) => formatINR(Math.round(n || 0))
// ₹1,23,456: written out here, so the server's own number formats never change it
const grouped = (n) => {
  const s = String(Math.round(Math.abs(n || 0))), last = s.slice(-3), head = s.slice(0, -3)
  return (n < 0 ? '-' : '') + (head ? head.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' : '') + last
}
const rs = (n) => `₹${grouped(n)}`
const first = firstName
const and = (list) => (list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`)
const yearsText = (months) => { const y = Math.round((months || 0) / 12); return y < 1 ? 'under a year' : `${y} year${y === 1 ? '' : 's'}` }
const monthsText = (n) => (n < 1 ? 'less than a month' : `${n} month${n === 1 ? '' : 's'}`)
const upper = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t)
const famLoan = (d) => /^from family or friend$/i.test(String(d?.type || d?.liabilityType || '').trim())
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const day = (d) => (d && !isNaN(d.getTime()) ? `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}` : '')
const dynOf = (d) => { if (d && typeof d === 'object') return d; try { return JSON.parse(d || '{}') || {} } catch { return {} } }
// a fund's name without its plan and option: "HDFC Short Term Debt Fund - Direct Plan - Growth" → "HDFC Short Term Debt Fund"
const baseName = (s) => String(s || '').replace(/\s*[-–—(|:]\s*(direct|regular|dir|reg)\b[\s\S]*$/i, '').trim() || String(s || '')
const fundName = (x) => (x.kind === 'mf' ? baseName(x.name) : x.name)
const portName = (name, owner) => { const f = firstName(owner); return f ? String(name).replace(new RegExp(`^${f}\\s*[·\\-–:]\\s*`, 'i'), '') : name }
const step = (title, text, extra) => ({ title, text: text || '', ...(extra || {}) })
// the first sentence of a note ("The e-card is in the insurer app on my phone.")
const firstSentence = (t) => { const i = String(t || '').search(/\.\s/); return i < 0 ? String(t || '') : String(t).slice(0, i + 1) }
// when money lent or borrowed is next due, in words (utils/moneyLent.js dueText, with this file's own dates)
function dueWords(s) {
  if (s.closed === 'Repaid') return 'Fully repaid'
  if (s.closed) return 'Written off'
  if (!(s.owed > 0)) return 'Nothing owed'
  const monthly = s.plan === 'monthly' && s.monthly > 0 ? `${rs(s.monthly)} a month · ` : ''
  if (!s.due) return s.plan === 'monthly' ? `${rs(s.monthly)} a month` : 'No fixed date'
  if (s.late > 0) return `${monthly}${s.missed > 1 ? `${s.missed} payments late` : `${s.late} day${s.late === 1 ? '' : 's'} late`}`
  if (s.inDays === 0) return `${monthly}due today`
  if (s.soon) return `${monthly}due in ${s.inDays} day${s.inDays === 1 ? '' : 's'}`
  return `${monthly}${s.plan === 'monthly' ? 'next' : 'due'} ${day(s.due)}`
}

/** "Liquid, debt and hybrid funds, then the FD": only what the family has, in the order Need money uses today */
function safeWords(order) {
  const has = (c) => order.some((x) => x.cls === c)
  const funds = [has('liquid') && 'liquid', has('arbitrage') && 'arbitrage', ...(has('debt') ? ['debt', 'hybrid'] : [])].filter(Boolean)
  const fds = order.filter((x) => x.cls === 'fd-due' || x.cls === 'fd-break').length
  const head = [has('cash') && 'savings', funds.length && `${funds.length > 1 ? funds.slice(0, -1).join(', ') + ' and ' + funds[funds.length - 1] : funds[0]} funds`].filter(Boolean)
  return upper(head.join(', ') + (fds ? `${head.length ? ', then ' : ''}the FD${fds > 1 ? 's' : ''}` : ''))
}

function hospital(m) {
  const p = m.health[0], others = m.health.slice(1)
  const [one, ...more] = m.order
  const efShort = m.ef ? Math.max(0, m.ef.target - m.ef.has) : 0
  const ins = p ? (p.company || p.policyName) : ''
  const pay = one && step(`If you have to pay the hospital, take it from ${fundName(one)}`,
    `${L(one.value)} is there; it reaches the bank ${one.reach}. For more, Need money in the app shows what to sell.`, { notes: [
      `For what the cover does not pay: a deposit, items it leaves out, or the whole bill before a reimbursement claim. Sell only what the bill needs, from ${fundName(one)} first${more.length > 0 ? `, then ${and(more.slice(0, 2).map((x) => `${fundName(x)} (${L(x.value)})`))}${more.length > 2 ? `, and ${more.length - 2} more` : ''}` : ''}.`,
      `This order is what Need money says today${m.market === 'good' ? ': the market is near its high, so equity in profit comes before the debt funds' : m.market === 'down' ? ': the market is down, so the safer money goes first and equity in a loss is not sold' : ''}. On the day it follows that day’s market and gives the exact units.`,
      m.equityGoals.length > 0 && `Equity funds are for ${and(m.equityGoals.slice(0, 3))}: Need money never sells them in a loss.${m.borrow.mf >= 1e5 ? ` A loan against the mutual funds gives up to ${L(m.borrow.mf)} without selling.` : ''}`,
    ].filter(Boolean) })
  const steps = p ? [
    m.covers.length > 0 && step('Use the covers in this order', 'Show the first one’s card at the hospital. When it is used up, claim the rest from the next one.', { notes: m.covers.map((c) => `${c.who}: ${c.text}.`) }),
    step(`Go to a hospital on ${ins}’s list`, `Then ${ins} pays the covered bill directly (cashless). At the insurance (TPA) desk, ask for cashless.`),
    step('Show the e-card and a photo ID', `${p.em.familyNote ? firstSentence(p.em.familyNote) : `The health card from ${ins}.`} Aadhaar, PAN or a driving licence works as the ID.`,
      { notes: [String(p.em.familyNote || '').slice(firstSentence(p.em.familyNote).length).trim(), p.em.papersAt && !/^https?:/i.test(p.em.papersAt) ? `Papers: ${p.em.papersAt}` : ''].filter(Boolean),
        link: /^https?:/i.test(p.em.papersAt || '') ? { href: p.em.papersAt, text: 'Open the policy papers' } : null }),
    step('Call the claim helpline the same day', 'Tell them about the admission, and write down the claim number.', { call: p.em.helpline || '' }),
    pay,
    step('Keep every bill', 'If cashless is not possible, claim it back after discharge: bills, receipts, test reports and the discharge summary.'),
  ] : [
    step('Go to the nearest good hospital', 'There is no health insurance in the app, so the family pays the bill.'),
    pay,
    step('Keep every bill', 'An employer’s cover may pay some of it back: bills, receipts, test reports and the discharge summary.'),
  ]
  return { key: 'hosp', icon: 'hospital', title: 'Someone is in hospital',
    sub: p ? `${ins}${p.policyName && p.company ? ` · ${p.policyName}` : ''} · ${L(p.sumAssured)} cover${others.length ? ` · also ${and(others.map((o) => `${o.company || o.policyName} ${L(o.sumAssured)}`))}` : ''}${m.healthLow ? ' · low cover' : ''}` : 'No health insurance in the app yet',
    call: p?.em.helpline || '', steps: steps.filter(Boolean),
    foot: m.ef && efShort > 1000 ? `${m.ef.has < 1 ? 'The emergency fund is empty.' : `The emergency fund is at ${Math.round((m.ef.has / m.ef.target) * 100)}%.`} Fill it, so a hospital bill comes from there first: ${L(efShort)} to add.` : '' }
}

function incomeStops(m) {
  const worst = m.earners[0], t = m.t
  const steps = [
    m.sipAll > 0 && (!worst || worst.pause > 0) && step('Pause the SIPs, don’t cancel them',
      worst ? `If ${first(worst.name)}’s income stops, ${worst.pause >= m.sipAll - 1 ? 'pause all of them' : `pausing ${rs(Math.ceil(worst.pause / 1000) * 1000)} of them is enough`}. Restart them when the income is back.` : 'Restart them when the income is back.',
      { value: worst ? rs(Math.min(m.sipAll, Math.ceil(worst.pause / 1000) * 1000)) : rs(m.sipAll), valueSub: 'a month',
        notes: m.earners.length > 1 ? m.earners.map((e) => `If ${first(e.name)}’s income stops: ${e.pause >= m.sipAll - 1 ? `pause all of them (${rs(m.sipAll)})` : e.pause > 0 ? `pausing ${rs(Math.ceil(e.pause / 1000) * 1000)} of them is enough` : 'no need to pause any'}.`) : [] }),
    m.ef && step('Pay the gap from the emergency fund',
      worst?.gap > 0 && worst.efMonths != null ? `Once full, it covers the gap for ${monthsText(worst.efMonths)}. It is filled from new money, never by selling equity in a falling market.` : 'It is kept for the months that need it.',
      { value: m.ef.has < 1 ? 'empty' : L(m.ef.has), valueSub: m.ef.has < m.ef.target - 1000 ? `${L(m.ef.target - m.ef.has)} to add` : '',
        notes: worst?.gap > 0 && worst.efMonths != null ? [`${L(m.ef.target)} ÷ ${rs(worst.gap)} a month = ${worst.efMonths < 1 ? '' : 'about '}${monthsText(worst.efMonths)}.`] : [] }),
    m.safeAfterEf > 0 && step(`Longer? ${safeWords(m.order)}`,
      `${worst?.gap > 0 ? `${upper(monthsText(Math.floor(m.safeAfterEf / worst.gap)))} more, beyond the emergency fund. ` : ''}On the day, Need money picks the order and gives the exact units. Equity is never sold in a loss.`,
      { value: L(m.safeAfterEf), notes: [`${and(m.order.filter((x) => !['equity', 'stock'].includes(x.cls)).slice(0, 4).map((x) => fundName(x)))}. Some of it may be kept for a goal; using it moves that goal later.`] }),
    m.safeAfterEf <= 0 && m.growthTotal > 0 && step('Longer? Equity funds, only in profit',
      `${worst?.gap > 0 ? `${upper(monthsText(Math.floor(m.growthTotal / worst.gap)))} more, beyond the emergency fund. ` : ''}There is no liquid or debt fund to use first; Need money sells only what is in profit.`, { value: L(m.growthTotal) }),
    t.emi + t.premium > 0 && step('Keep paying the EMIs and premiums', 'Missing them costs more than any fund earns.', { value: rs(t.emi + t.premium), valueSub: 'a month' }),
  ].filter(Boolean)
  const stats = m.earners.slice(0, 3).map((e) => ({ label: `If ${first(e.name)}’s income stops`, value: e.gap > 0 ? `−${rs(e.gap)}/mo` : 'Covered', tone: e.gap > 0 ? 'ro' : 'em' }))
  const note = m.earners.length ? '' : !m.started ? 'Income and expenses are not in the app yet, so this shows only the general steps.'
    : m.unknownWhose > 0 ? 'Some salary or business income does not say whose it is yet.'
    : 'No income from work in Income & expenses: pension, rent and interest carry on, so nothing here stops if someone cannot work.'
  return { key: 'inc', icon: 'income', title: 'An income stops for a while', sub: 'A job change, an illness, a break',
    big: m.started ? { value: rs(t.out), label: 'the home spends a month' } : null, stats, note, steps }
}

function termCover(m, x) {
  const { tp } = x
  const pays = `${and(x.companies) || 'the insurer'} ${x.companies.length > 1 ? 'pay' : 'pays'}`
  const nominee = x.nominee || (x.next ? x.next.memberName : '')
  const nomFirst = nominee ? first(nominee) : 'the nominee'
  const steps = [
    ...x.ps.map((q) => step(q.em.agentName ? `Claim: call ${q.em.agentName}, the ${q.company || ''} agent` : `Claim: call ${q.company || 'the insurer'}`,
      `${q.em.agentName && q.em.helpline ? `Or the helpline ${q.em.helpline}. ` : ''}${x.ps.length > 1 ? `${L(q.sumAssured)} cover. ` : ''}The insurer asks for the claim form, the policy, the death certificate, and ${nominee ? `${first(nominee)}’s` : 'the nominee’s'} PAN, Aadhaar and bank details. The family documents folder has copies.`,
      { call: q.em.agentPhone || q.em.helpline || '', notes: q.em.papersAt && !/^https?:/i.test(q.em.papersAt) ? [`Papers: ${q.em.papersAt}`] : [] })),
    step('Park the money in a liquid fund', `Make no big decision for 3 months. It earns while the family settles; agents and relatives can wait.${x.passes.length > 0 ? ` ${and(x.passes.map((i) => `${i.investmentType} (${L(i.currentValue)})`))} also ${x.passes.length === 1 ? 'comes' : 'come'} to ${nomFirst} and ${x.passes.length === 1 ? 'stays' : 'stay'} for retirement.` : ''}`),
    ...x.loans.map((d) => {
      const shut = tp.close.some((c) => c.id === d.id)
      const title = d.verdict === 'insurer' ? `${upper(d.name)}: its own cover pays it` : shut ? `Close the ${d.name}` : d.verdict === 'check' ? `Check the ${d.name}` : `Keep the ${d.name}`
      const line = [d.rate > 0 ? `${d.rate}%` : '', d.emi > 0 && `${famLoan(d) ? `the ${rs(d.emi)} a month` : `the EMI of ${rs(d.emi)}`} ${shut || d.verdict === 'insurer' ? 'stops' : 'carries on'}`].filter(Boolean).join(', ')
      return step(title, `${upper(line ? `${line}. ` : '')}${d.why}.`, {
        value: L(d.P), valueSub: shut && d.saving > 0 ? `saves ${L(d.saving)}` : d.verdict === 'keep' ? 'kept' : d.verdict === 'check' ? 'to check' : '',
        compare: d.keepNeeds > 0 ? { close: L(d.P), keep: L(d.keepNeeds), keepWhat: famLoan(d) ? 'monthly payments' : 'EMIs', win: shut ? 'close' : 'keep' } : null,
        notes: [
          d.months ? `${upper(yearsText(d.months))} and ${L(d.interestLeft)} of interest were still left.${d.verdict !== 'check' && d.verdict !== 'insurer' ? ' Loans are closed dearest first; one with little interest left, or a rate near 7%, is kept.' : ''}` : '',
          d.verdict === 'close' && !shut ? 'The cover is not enough to close it after the dearer loans.' : '',
        ].filter(Boolean) })
    }),
    tp.goals > 0 && step('Fill the goals', `${and(x.shortList.slice(0, 3).map((g) => `${g.name} ${L(g.short)}`))}${x.shortList.length > 3 ? ` and ${x.shortList.length - 3} more` : ''}. ${tp.goals < x.short - 1000 ? 'The rest has to come from new money, or a goal moves later.' : x.name ? `Every goal stays on plan without ${first(x.name)}’s SIPs.` : 'Every goal stays on plan.'}`, { value: L(tp.goals) }),
    tp.kept > 0 && !m.started && step('Keep the rest for the home', 'Income and expenses are not in the app yet, so how long it lasts is not worked out.', { value: L(tp.kept), valueSub: 'kept' }),
    tp.kept > 0 && m.started && (x.next && x.rest > 0
      ? step(`${first(x.next.memberName)}’s income pays the home`, `${tp.emiGone > 0 ? 'Without the EMI the home spends' : 'The home spends'} ${rs(tp.home)} a month; the family’s other income is ${rs(x.rest)}. ${tp.topUp > 0 ? `An SWP of ${rs(tp.topUp)} a month from the money kept keeps the SIPs going.` : `${rs(tp.spare)} a month is left over.`}`,
        { value: L(tp.kept), valueSub: 'kept', notes: [x.restSips > 0 ? `SIPs of ${rs(x.restSips)} carry on.` : '',
          tp.forHome > 1000 ? `${L(tp.forHome)} of it pays what the home needs beyond that income, until ${x.untilYear}, before the goals are filled.` : '',
          tp.lasts > 0 ? `If nobody earns, the ${L(tp.kept)} pays all home spending, rising 6% a year, for about ${tp.lasts} year${tp.lasts === 1 ? '' : 's'}.` : ''].filter(Boolean) })
      : step('The money kept pays the home', `${rs(tp.home)} a month, rising 6% a year. Take it as a monthly SWP from a debt or hybrid fund.`,
        { value: L(tp.kept), valueSub: 'kept', notes: [tp.lasts > 0 ? `At 8% a year it pays all home spending for about ${tp.lasts} year${tp.lasts === 1 ? '' : 's'}.` : '',
          tp.forHome > 1000 && tp.goals < x.short - 1000 ? 'The home comes first: the goals get what is left after it.' : ''].filter(Boolean) })),
    step('Say no to', 'Agents’ new policies, “guaranteed” schemes, and lending the money.'),
  ].filter(Boolean)
  const split = [['Loans closed', tp.closeTotal, 'ro'], ['Goals filled', tp.goals, 'vi'], ['Kept for the home', tp.kept, 'em']].filter(([, v]) => v > 0).map(([label, v, tone]) => ({ label, value: L(v), amount: Math.round(v), tone }))
  return { key: `term:${x.key}`, icon: 'term', title: `When ${pays} the ${x.word}`, who: x.name,
    sub: nominee ? `To ${nominee}${x.nominee ? ', the nominee' : ''} · tax-free` : 'The nominee is not on the policy in the app',
    big: { value: L(tp.cover), label: `${x.word}${x.ps.length > 1 ? `, ${x.ps.length} policies` : ''}` },
    note: tp.shortBy > 1000 ? `The cover is ${L(tp.shortBy)} short. Closing the loans worth closing,${tp.homeNeedAll > 0 ? ` paying the home until ${x.untilYear},` : ''} and keeping every goal on plan needs ${L(tp.needed)}.` : '',
    split: { label: 'Where the money goes', total: L(tp.cover), amount: Math.round(tp.cover), parts: split }, steps }
}

/** an earner with no term or life cover: what the family would need, and what it pays for */
function noCover(m, x) {
  const { tp } = x
  const nm = first(x.name) || 'this earner'
  const worth = x.loans.filter((d) => d.verdict === 'close')
  const none = tp.needed < 1000
  const yearly = x.income * 12
  const parts = [['Loans closed', tp.worthTotal, 'ro'], [`The home until ${x.untilYear}`, tp.homeNeedAll, 'em'], ['Goals kept on plan', Math.max(0, x.short), 'vi']]
    .filter(([, v]) => v > 1000).map(([label, v, tone]) => ({ label, value: L(v), amount: Math.round(v), tone }))
  const rows = [
    worth.length > 0 && { title: worth.length === 1 ? `Close the ${worth[0].name}` : `Close ${worth.length} loans`,
      sub: worth.length > 1 ? upper(and(worth.map((d) => d.name))) : [worth[0].rate > 0 && `${worth[0].rate}%`, worth[0].emi > 0 && (famLoan(worth[0]) ? `${rs(worth[0].emi)} a month stops` : `EMI ${rs(worth[0].emi)} stops`)].filter(Boolean).join(' · '), value: L(tp.worthTotal) },
    tp.homeNeedAll > 1000 && { title: `Pay the home until ${x.untilYear}`, sub: `${rs(tp.homeGapAll)} a month more than the rest of the income, rising 6% a year`, value: L(tp.homeNeedAll) },
    x.short > 1000 && { title: 'Keep every goal on plan', sub: `Without ${nm}’s SIPs`, value: L(x.short) },
    none && { title: 'The rest of the income pays the home', sub: `${rs(x.rest)} a month carries on, and every goal stays on plan`, value: '' },
    yearly > 0 && { title: 'The common guide: 10 to 15 times the yearly income', sub: `${L(yearly * 10)} to ${L(yearly * 15)} for ${nm}, who earns ${L(yearly)} a year`, value: '' },
  ].filter(Boolean)
  return { key: `term:${x.key}`, icon: 'nocover', title: `No term cover for ${nm}`, who: x.name, sub: `If ${nm} passes away, ${rs(x.income)} a month of income stops`,
    big: { value: none ? 'Nothing' : L(tp.needed), label: none ? 'more needed today' : 'cover needed', tone: none ? 'em' : 'am' },
    split: parts.length ? { label: 'What it would pay for', total: L(tp.needed), amount: Math.round(tp.needed), parts } : null, rows }
}

function money(m) {
  const { money: mo } = m
  const who = (id) => first(m.nameOf(id))
  const whose = (name, id) => { const w = id ? who(id) : ''; return w && !String(name || '').toLowerCase().includes(first(m.nameOf(id)).toLowerCase()) ? w : '' }
  const v = (i) => num(i.currentValue)
  const where = (i) => String(m.s.where?.[i.investmentId] || '').trim()
  const kept = (i) => placeAsk(i) && !/bank/i.test(placeAsk(i))
  const knows = (i) => m.s.knows?.[i.investmentId] === 'yes'
  const hint = (i) => {
    const t = String(i.investmentType || ''), d = dynOf(i.dynamicFields)
    if (/^(epf|vpf)\b/i.test(t)) return 'Through the employer · the UAN is on the payslip'
    if (/^nps\b/i.test(t)) return 'The PRAN is on the NPS statement'
    if (/fixed deposit|^fd\b/i.test(t) && d.maturityDate) { const md = new Date(d.maturityDate); return isNaN(md.getTime()) ? t : `Matures ${day(md)}` }
    if (num(d.weightGrams) > 0) return `${d.weightGrams} g${d.purity ? `, ${d.purity}` : ''}`
    return t
  }
  const other = (i) => ({ title: i.investmentName || i.investmentType, who: whose(i.investmentName, i.familyMemberId),
    sub: [kept(i) ? (knows(i) || where(i) ? 'Your family knows where it is' : '') : where(i), hint(i)].filter(Boolean).join(' · '), value: L(v(i)) })
  const sum = (l, f) => l.reduce((t, x) => t + f(x), 0)
  const group = (title, total, rows, hintText) => (rows.length ? { title, total: total > 0 ? L(total) : '', rows, hint: hintText || '' } : null)
  const groups = [
    group('Mutual funds', sum(mo.mf, (x) => x.value), mo.mf.map((a) => ({ title: a.name, who: whose(a.name, a.who),
      sub: a.ports.map((p) => `${portName(p.name, m.nameOf(a.who))} ${L(p.value)}`).join(', '), value: L(a.value) })), mo.mf.length ? 'Every fund, from any app, is on one CAMS and KFintech statement by PAN.' : ''),
    group('Shares', sum(mo.stocks, (x) => x.value), mo.stocks.map((s) => ({ title: s.name, who: who(s.who), sub: `${s.n} ${s.n === 1 ? 'company' : 'companies'} · CDSL or NSDL statement by PAN`, value: L(s.value) }))),
    group('Banks and deposits', sum(mo.deposits, v), [
      ...mo.banks.map((b) => ({ title: `${b.name}${b.branch ? `, ${b.branch}` : ''}`, who: who(b.who), sub: b.type, value: '' })),
      ...mo.deposits.map(other),
    ]),
    group('Retirement savings', sum(mo.retire, v), mo.retire.map(other)),
    group('Gold', sum(mo.gold, v), mo.gold.map(other)),
    group('Property', sum(mo.property, v), mo.property.map(other)),
    group('Other investments', sum(mo.rest, v), mo.rest.map(other)),
    group('Owed to the family', sum(mo.lent, (x) => x.s.owed), mo.lent.map(({ i, s }) => ({ title: i.investmentName || 'Money lent', who: String(s.dyn.relation || '').trim(),
      sub: [`Lent ${rs(s.given)}${s.givenOn ? ` on ${day(s.givenOn)}` : ''}`, dueWords(s), String(s.dyn.phone || '').trim()].filter(Boolean).join(' · '), value: L(s.owed) }))),
    group('The family owes', mo.owes, mo.owe.map((l) => {
      const d = m.loans.find((x) => x.id === l.liabilityId)
      const sub = famLoan(l) ? (() => { const s = loanNow(l); return [String(s.dyn.relation || '').trim(), dueWords(s), s.rate > 0 ? `${s.rate}% a year` : 'no interest', String(s.dyn.phone || '').trim()].filter(Boolean).join(' · ') })()
        : [num(l.interestRate) > 0 && `${l.interestRate}%`, num(l.emiAmount) > 0 && `EMI ${rs(l.emiAmount)}`, d?.months && (Math.round(d.months / 12) < 1 ? 'under a year left' : `about ${yearsText(d.months)} left`)].filter(Boolean).join(' · ')
      return { title: upper(loanName(l)), who: l.familyMemberId ? who(l.familyMemberId) : '', sub, value: L(l.outstandingBalance), tone: 'ro' }
    })),
  ].filter(Boolean)
  return { key: 'money', icon: 'money', title: 'Where the money is', sub: 'From Investments, Bank accounts and Loans in the app',
    stats: [{ label: 'The family has', value: L(mo.have), tone: 'em' }, { label: 'The family owes', value: mo.owes > 0 ? L(mo.owes) : 'Nothing', tone: mo.owes > 0 ? 'ro' : '' }], groups }
}

/** Documents: what is in the family folder (each with its link), and where the originals are kept */
function documents(m, folderUrl) {
  const s = m.s
  const fileOf = (person, d) => s.docs?.[person]?.[d.key] || null
  const people = m.docs.list.map((p) => {
    const docs = p.groups.flatMap((g) => g.docs.map((d) => ({ d, g })))
    const have = docs.filter(({ d }) => fileOf(p.key, d)?.id)
    const missing = docs.filter(({ d }) => d.req && !fileOf(p.key, d)?.id)
    return { name: p.family ? 'Family' : first(p.name), family: !!p.family,
      docs: have.map(({ d, g }) => ({ label: d.label, group: p.family ? g.title : '', href: `https://drive.google.com/file/d/${encodeURIComponent(fileOf(p.key, d).id)}/view` })),
      missing: missing.map(({ d }) => d.label) }
  }).filter((p) => p.docs.length || p.missing.length)
  const knows = s.knows || {}
  const places = [
    { label: 'The original Will', text: String(s.places?.will || '').trim() || (knows.will === 'yes' ? 'Your family knows' : ''), ok: !!(String(s.places?.will || '').trim() || knows.will === 'yes') },
    m.docs.list.some((p) => p.family && p.groups.some((g) => g.docs.some((d) => d.key === 'property')))
      && { label: 'The original property papers', text: String(s.places?.property || '').trim() || (knows.property === 'yes' ? 'Your family knows' : ''), ok: !!(String(s.places?.property || '').trim() || knows.property === 'yes') },
    { label: 'Phones and email', text: String(s.places?.devices || '').trim() || (knows.devices === 'yes' ? 'Your family knows how to open them' : ''), ok: !!(String(s.places?.devices || '').trim() || knows.devices === 'yes') },
  ].filter(Boolean)
  return { key: 'docs', icon: 'docs', title: 'Documents', sub: folderUrl ? 'In the family documents folder in Google Drive' : 'The family documents folder is not set up yet',
    folder: folderUrl, people, places, counts: { have: m.docs.counts.have, need: m.docs.counts.need } }
}

/**
 * The Family safety plan as plain sections, from the lists the app loads (in the app's names, as forEmail takes them)
 * plus insurancePolicies, liabilityList and banks.
 * @returns null when there is not enough to make a plan (no members or settings), else
 *   { family, month, contacts, folder, sections: [hosp, inc, term..., money, docs], foot, sig } — sig: a short text of
 *   what the plan says, to see when it changed enough to send it again.
 */
export function safety(raw, nowMs, ownerEmail) {
  const now = nowMs ? new Date(nowMs) : new Date()
  const d = {
    ...raw,
    mfHoldings: (raw.mfHoldings || []).map((h) => (h.schemeCode ? h : { ...h, schemeCode: h.fundCode })),
    goalList: withGoalMembers(raw.goalList || [], raw.members || []),
    mfPortfolios: withPortfolioOwners(raw.mfPortfolios || [], raw.investmentAccounts, raw.members),
    otherInvList: withLentToday(raw.otherInvList || [], now),
    liabilityList: withFamilyLoansToday(raw.liabilityList || [], now),
  }
  if (!d.settings || !(d.members || []).length) return null
  const pool = computeGoalPool(d)
  const plan = computeGoalsPlan(d, pool)?.plan || null
  const budget = budgetModel({ settings: d.settings, liabilityList: d.liabilityList, insurancePolicies: d.insurancePolicies, mfTransactions: d.mfTransactions,
    mfHoldings: d.mfHoldings, mfPortfolios: d.mfPortfolios, otherInvList: d.otherInvList, goalList: d.goalList, members: d.members, now })
  const m = safetyModel({ ...d, user: { email: ownerEmail || '' }, budget, plan, pool, checks: { items: [], done: [] }, now })
  if (!m) return null
  const folderUrl = m.s.folder?.id ? `https://drive.google.com/drive/folders/${encodeURIComponent(m.s.folder.id)}` : ''
  const self = (d.members || []).find((x) => /^self$/i.test(x.relationship || '')) || (d.members || [])[0]
  const surname = String(self?.memberName || '').trim().split(/\s+/).slice(1).pop() || ''
  const sections = [hospital(m), incomeStops(m), ...m.terms.map((x) => (x.none ? noCover(m, x) : termCover(m, x))), money(m), documents(m, folderUrl)]
  const out = {
    family: surname ? `${surname} family` : 'Your family', month: `${MONTHS[now.getMonth()]} ${now.getFullYear()}`,
    contacts: m.s.contacts.map((c) => ({ name: String(c.name || '').trim(), who: String(c.who || '').trim(), phone: String(c.phone || '').trim() })),
    folder: folderUrl ? { url: folderUrl, opensFor: m.docs.sharedNames.map(first) } : null,
    sections,
    foot: 'From your own numbers: 7% for debt, 8% for a mix, 6% inflation. A plan to check with someone you trust, not investment advice.',
  }
  // what the plan says, without today's values (they move every day): the people, the policies and their numbers, the
  // loans, the places and the documents. A change here is worth a new copy before the next three months are up.
  out.sig = JSON.stringify([out.contacts, m.health.concat(m.term).map((p) => [p.policyId, p.company, p.policyNumber, p.nominee, num(p.sumAssured), p.em.helpline, p.em.agentPhone, p.em.papersAt,
    ...(healthKind(p) !== 'base' || coversOf(p).length > 1 ? [healthKind(p), deductibleOf(p), coversOf(p)] : [])]),
    (d.liabilityList || []).filter((l) => l.status !== 'Closed' && l.status !== 'Inactive').map((l) => [l.liabilityId, l.liabilityType, l.lenderName]),
    m.s.places, m.s.folder?.id || '', Object.keys(m.s.docs || {}).map((k) => [k, Object.keys(m.s.docs[k] || {}).sort()]),
    (d.members || []).filter((x) => x.status !== 'Inactive').map((x) => x.memberId)])
  return out
}
