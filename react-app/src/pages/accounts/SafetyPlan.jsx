// Family › Safety plan (/accounts/safety): what the family does on a hard day, worked out from the app's own numbers.
//   Tabs: Action required (what the plan still needs from the other pages, as a table: components/KeepUpToDate.jsx) ·
//   Hospital · Income stops · Term cover (numbered steps the family follows) · Money · Documents
//   (pages/accounts/safety/Documents.jsx). Beside them: the people to call, and how far along the plan is.
//   Family view shows the page the way a family member reads it: the steps and the numbers, no editing.
// A plan to check with someone the family trusts, not investment advice. The numbers: pages/accounts/safety/useSafetyModel.js.
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { HeartPulse, Briefcase, ShieldCheck, Coins, FolderOpen, Eye, Phone, Landmark, CircleAlert, CirclePause, Droplet, House, Target, Wallet, Ban,
  Clock, ChevronRight, Pencil, KeyRound, Gem, PieChart, CandlestickChart, Building2, User, ShieldPlus, ShieldAlert, ListChecks, Check, HandCoins } from 'lucide-react'
import { useMaskText } from '../../hooks/useMaskText'
import { useMask } from '../../context/MaskContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import { keepScroll } from '../../utils/scrollKeep'
import PageLoading from '../../components/PageLoading'
import { FinishList, FinishRows, Ring } from '../../components/KeepUpToDate'
import { progressOf, tabOf } from '../../utils/planChecks'
import { formatINR } from '../../data/familyData'
import { telOf } from '../../data/insuranceEmergency'
import { firstName, loanName, coverable, placeAsk, readSafety, safetyValue, SAFETY_KEY } from '../../utils/safetyPlan'
import { loanNow, dueText } from '../../utils/moneyLent'
import { nameParts } from '../investments/mf/model'
import { useSafetyModel } from './safety/useSafetyModel'
import Documents from './safety/Documents'
import { Contacts, ContactsEditor } from './safety/Contacts'
import './safety/safety.css'

const L = (n) => formatINR(Math.round(n || 0))
const rs = (n) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`
const first = firstName
const fundName = (x) => (x.kind === 'mf' ? nameParts(x.name).base : x.name)
const dynOf = (d) => { if (d && typeof d === 'object') return d; try { return JSON.parse(d || '{}') || {} } catch { return {} } }
/** a portfolio's name without its owner's name in front: "Ravi · Long-term" → "Long-term" */
const portName = (name, owner) => { const f = firstName(owner); return f ? String(name).replace(new RegExp(`^${f}\\s*[·\\-–:]\\s*`, 'i'), '') : name }
const and = (list) => (list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`)
/** "under a year", "1 year", "10 years" (months, rounded to years) */
const yearsText = (months) => { const y = Math.round((months || 0) / 12); return y < 1 ? 'under a year' : `${y} year${y === 1 ? '' : 's'}` }
/** "less than a month", "1 month", "17 months" */
const monthsText = (n) => (n < 1 ? 'less than a month' : `${n} month${n === 1 ? '' : 's'}`)
const upper = (t) => t.charAt(0).toUpperCase() + t.slice(1)
// money borrowed from family or friends: paid back monthly, not an EMI
const famLoan = (d) => /^from family or friend$/i.test(String(d?.type || d?.liabilityType || '').trim())
const noMask = (v) => v
const COVER_ANS = [['yes', 'Yes, it has its own cover'], ['no', 'No'], ['unsure', 'Not sure']]
const TABS = [['act', 'Action required', ListChecks], ['hosp', 'Hospital', HeartPulse], ['inc', 'Income stops', Briefcase], ['term', 'Term cover', ShieldCheck], ['money', 'Money', Coins], ['docs', 'Documents', FolderOpen]]

/** one line of a plan: an icon, what to do and a short why, a number; tap for the details (children) */
function Row({ icon: I, tone, title, sub, value, valueSub, valueTone, tag, open, children }) {
  const body = (<>
    <span className={`sp-ic ${tone}`}><I /></span>
    <span className="sp-tx"><b>{title}</b>{sub && <small>{sub}</small>}</span>
    <span className={`sp-v${valueTone ? ` ${valueTone}` : ''}`}>{tag ? <span className={`sp-tag ${tag[0]}`}>{tag[1]}</span> : value}{valueSub && <small>{valueSub}</small>}</span>
  </>)
  if (!children) return <li className="sp-row"><div className="sp-line">{body}</div></li>
  return <li className="sp-row"><details open={open}><summary>{body}<ChevronRight className="sp-chev" /></summary><div className="sp-more">{children}</div></details></li>
}
/** where a tab's numbers come from, and what the family adds (not in Family view) */
function Src({ from, add, onEdit }) {
  return (
    <div className="sp-src">From {from.map((f) => <span key={f} className="f">{f}</span>)}
      {add && <> · you add <span className="a">{add}</span></>}
      {onEdit && <button type="button" className="ed" onClick={onEdit}><Pencil />Edit</button>}
    </div>
  )
}
function Head({ icon: I, tone, title, sub, children }) {
  return <div className="sp-sh"><span className={`sp-ic lg ${tone}`}><I /></span><span className="sp-tx"><b>{title}</b>{sub && <small>{sub}</small>}</span>{children}</div>
}

/** one numbered step the family follows: what to do, one line on how, a number or a button on the right; "Why" opens
 *  the reasons (more) */
function Step({ n, title, text, value, valueSub, valueTone, action, more, tone }) {
  const hasV = value != null && value !== ''
  return (
    <li className="sp-st">
      <span className={`sp-n${tone ? ` ${tone}` : ''}`}>{n}</span>
      <div className="sp-stx"><b>{title}</b>{text && <p>{text}</p>}
        {more && <details className="sp-why"><summary>Why<ChevronRight /></summary><div>{more}</div></details>}</div>
      {(hasV || action) && <div className="sp-sv">{hasV && <span className={`sp-v${valueTone ? ` ${valueTone}` : ''}`}>{value}{valueSub && <small>{valueSub}</small>}</span>}{action}</div>}
    </li>
  )
}
/** the steps, numbered in the order given (a step left out as false is skipped) */
const Steps = ({ list }) => <ol className="sp-steps">{list.filter(Boolean).map((x, i) => <Step key={x.k} n={i + 1} {...x} />)}</ol>
/** a call button: the number is the label, so it reads the same on a phone */
const CallB = ({ num, label }) => <a className="sp-cb" href={telOf(num)}><Phone />{label || num}</a>

export function Hospital({ m, family, go, mt }) {
  const p = m.health[0], others = m.health.slice(1)
  const [one, ...more] = m.order
  const efShort = m.ef ? Math.max(0, m.ef.target - m.ef.has) : 0
  const ins = p ? (p.company || p.policyName) : ''
  const pay = one && { k: 'pay', title: `If you have to pay the hospital, take it from ${fundName(one)}`,
    text: <><b>{L(one.value)}</b> is there; it reaches the bank {one.reach}. {family ? 'For more, Need money in the app shows what to sell.' : 'For more, Need money shows what to sell for any amount.'}</>,
    action: !family && <button type="button" className="sp-ob" onClick={() => go('/need-money')}>Need money</button>,
    more: <>
      <p>For what the cover does not pay: a deposit, items it leaves out, or the whole bill before a reimbursement claim. Sell only what the bill needs, from {fundName(one)} first{more.length > 0 ? <>, then {and(more.slice(0, 2).map((x) => `${fundName(x)} (${L(x.value)})`))}{more.length > 2 ? `, and ${more.length - 2} more` : ''}</> : ''}.</p>
      <p>This order is what Need money says today{m.market === 'good' ? ': the market is near its high, so equity in profit comes before the debt funds' : m.market === 'down' ? ': the market is down, so the safer money goes first and equity in a loss is not sold' : ''}. On the day it follows that day’s market and gives the exact units.</p>
      {m.equityGoals.length > 0 && <p>Equity funds are for {and(m.equityGoals.slice(0, 3).map(mt))}: Need money never sells them in a loss.{m.borrow.mf >= 1e5 ? ` A loan against the mutual funds gives up to ${L(m.borrow.mf)} without selling.` : ''}</p>}
    </> }
  const steps = p ? [
    m.covers.length > 0 && { k: 'order', title: 'Use the covers in this order', text: <>{m.covers.map((c) => <span key={c.who} className="sp-cov"><i>{mt(c.who)}</i>{mt(c.text)}</span>)}Show the first one’s card at the hospital. When it is used up, claim the rest from the next one.</> },
    { k: 'go', title: `Go to a hospital on ${ins}’s list`, text: `Then ${ins} pays the covered bill directly (cashless). At the insurance (TPA) desk, ask for cashless.` },
    { k: 'card', title: 'Show the e-card and a photo ID', text: <>{p.em.familyNote ? mt(p.em.familyNote.split(/(?<=\.)\s/)[0]) : `The health card from ${ins}.`} Aadhaar, PAN or a driving licence works as the ID.</>,
      more: (p.em.familyNote || p.em.papersAt) && <>{p.em.familyNote && <p>{mt(p.em.familyNote)}</p>}
        {p.em.papersAt && <p>Papers: {/^https?:/i.test(p.em.papersAt) ? <a href={p.em.papersAt} target="_blank" rel="noopener noreferrer">open the link</a> : mt(p.em.papersAt)}</p>}</> },
    { k: 'call', title: 'Call the claim helpline the same day', text: <>Tell them about the admission, and write down the <b>claim number</b>.</>,
      action: p.em.helpline ? <CallB num={p.em.helpline} label="Call" /> : !family && <button type="button" className="sp-ob" onClick={() => go(`/accounts/insurance?edit=${p.policyId}`)}>Add the number</button> },
    pay,
    { k: 'bills', title: 'Keep every bill', text: 'If cashless is not possible, claim it back after discharge: bills, receipts, test reports and the discharge summary.' },
  ] : [
    { k: 'go', title: 'Go to the nearest good hospital', text: 'There is no health insurance in the app, so the family pays the bill.' },
    pay,
    { k: 'bills', title: 'Keep every bill', text: 'An employer’s cover may pay some of it back: bills, receipts, test reports and the discharge summary.' },
  ]
  return (
    <section className="sp-card">
      <Head icon={HeartPulse} tone="ro" title="Someone is in hospital" sub={p ? <>{ins}{p.policyName && p.company ? ` · ${p.policyName}` : ''} · {L(p.sumAssured)} cover{others.length > 0 && ` · also ${and(others.map((o) => `${o.company || o.policyName} ${L(o.sumAssured)}`))}`}{m.healthLow && <span className="sp-tag am sp-low">low cover</span>}</> : 'No health insurance in the app yet'}>
        {p?.em.helpline ? <CallB num={p.em.helpline} />
          : !family && !p && <button type="button" className="sp-call ghost" onClick={() => go('/accounts/insurance')}>Add policy</button>}
      </Head>
      <Steps list={steps} />
      {m.ef && efShort > 1000 && <div className="sp-foot"><CircleAlert /><span><b>{m.ef.has < 1 ? 'The emergency fund is empty.' : `The emergency fund is at ${Math.round((m.ef.has / m.ef.target) * 100)}%.`}</b> Fill it, so a hospital bill comes from there first.</span>
        {family ? <em>{L(efShort)} to add</em> : <button type="button" onClick={() => go('/goals')}>{L(efShort)} to add</button>}</div>}
    </section>
  )
}

// "Liquid, debt and hybrid funds, then the FD": only what the family has, in the order Need money uses today
function safeWords(order) {
  const has = (c) => order.some((x) => x.cls === c)
  const funds = [has('liquid') && 'liquid', has('arbitrage') && 'arbitrage', ...(has('debt') ? ['debt', 'hybrid'] : [])].filter(Boolean)
  const fds = order.filter((x) => x.cls === 'fd-due' || x.cls === 'fd-break').length
  const head = [has('cash') && 'savings', funds.length && `${funds.length > 1 ? funds.slice(0, -1).join(', ') + ' and ' + funds.at(-1) : funds[0]} funds`].filter(Boolean)
  const out = head.join(', ') + (fds ? `${head.length ? ', then ' : ''}the FD${fds > 1 ? 's' : ''}` : '')
  return out.charAt(0).toUpperCase() + out.slice(1)
}

export function IncomeStops({ m, family, go, mt }) {
  const worst = m.earners[0]
  const t = m.t
  const steps = [
    m.sipAll > 0 && (!worst || worst.pause > 0) && { k: 'sip', title: 'Pause the SIPs, don’t cancel them', tone: 'vi',
      text: worst ? `If ${mt(first(worst.name))}’s income stops, ${worst.pause >= m.sipAll - 1 ? 'pause all of them' : `pausing ${rs(Math.ceil(worst.pause / 1000) * 1000)} of them is enough`}. Restart them when the income is back.` : 'Restart them when the income is back.',
      value: worst ? rs(Math.min(m.sipAll, Math.ceil(worst.pause / 1000) * 1000)) : rs(m.sipAll), valueSub: 'a month',
      more: m.earners.length > 1 && m.earners.map((e) => <p key={e.id}>If {mt(first(e.name))}’s income stops: {e.pause >= m.sipAll - 1 ? `pause all of them (${rs(m.sipAll)})` : e.pause > 0 ? `pausing ${rs(Math.ceil(e.pause / 1000) * 1000)} of them is enough` : 'no need to pause any'}.</p>) },
    m.ef && { k: 'ef', title: 'Pay the gap from the emergency fund',
      text: worst?.gap > 0 && worst.efMonths != null ? `Once full, it covers the gap for ${monthsText(worst.efMonths)}. It is filled from new money, never by selling equity in a falling market.` : 'It is kept for the months that need it.',
      value: m.ef.has < 1 ? 'empty' : L(m.ef.has), valueTone: m.ef.has < m.ef.target - 1000 ? 'am' : '', valueSub: m.ef.has < m.ef.target - 1000 ? `${L(m.ef.target - m.ef.has)} to add` : '',
      more: worst?.gap > 0 && worst.efMonths != null && <p>{L(m.ef.target)} ÷ {rs(worst.gap)} a month = {worst.efMonths < 1 ? '' : 'about '}{monthsText(worst.efMonths)}.</p> },
    m.safeAfterEf > 0 && { k: 'safe', title: `Longer? ${safeWords(m.order)}`, tone: 'bl',
      text: `${worst?.gap > 0 ? `${upper(monthsText(Math.floor(m.safeAfterEf / worst.gap)))} more, beyond the emergency fund. ` : ''}On the day, Need money picks the order and gives the exact units. Equity is never sold in a loss.`,
      value: L(m.safeAfterEf),
      more: <p>{and(m.order.filter((x) => !['equity', 'stock'].includes(x.cls)).slice(0, 4).map((x) => fundName(x)))}. Some of it may be kept for a goal; using it moves that goal later.</p> },
    m.safeAfterEf <= 0 && m.growthTotal > 0 && { k: 'eq', title: 'Longer? Equity funds, only in profit', tone: 'bl',
      text: `${worst?.gap > 0 ? `${upper(monthsText(Math.floor(m.growthTotal / worst.gap)))} more, beyond the emergency fund. ` : ''}There is no liquid or debt fund to use first; Need money sells only what is in profit.`,
      value: L(m.growthTotal) },
    t.emi + t.premium > 0 && { k: 'emi', title: 'Keep paying the EMIs and premiums', tone: 'ro', text: 'Missing them costs more than any fund earns.', value: rs(t.emi + t.premium), valueSub: 'a month' },
  ]
  return (
    <section className="sp-card">
      <Head icon={Briefcase} tone="am" title="An income stops for a while" sub="A job change, an illness, a break">
        {m.started && <span className="sp-big"><b>{rs(t.out)}</b><small>the home spends a month</small></span>}
      </Head>
      {m.earners.length > 0 ? (
        <div className={`sp-stats n${Math.min(3, m.earners.length)}`}>
          {m.earners.slice(0, 3).map((e) => <div key={e.id}><small>If {mt(first(e.name))}’s income stops</small>
            <b className={e.gap > 0 ? 'ro' : 'em'}>{e.gap > 0 ? `−${rs(e.gap)}/mo` : 'Covered'}</b></div>)}
        </div>
      ) : !m.started ? (
        <div className="sp-note"><CircleAlert /><span>Add your income and expenses: then this shows what the home spends, and what changes if an income stops.</span>
          {!family && <button type="button" onClick={() => go('/accounts/budget')}>Add</button>}</div>
      ) : m.unknownWhose > 0 ? (
        <div className="sp-note"><CircleAlert /><span>Say whose each salary or business income is, and this shows what changes if it stops.</span>
          {!family && <button type="button" onClick={() => go('/accounts/budget?check=1')}>Check</button>}</div>
      ) : (
        <div className="sp-note"><CircleAlert /><span>No income from work in Income &amp; expenses: pension, rent and interest carry on, so nothing here stops if someone cannot work.</span></div>
      )}
      <Steps list={steps} />
    </section>
  )
}

export function TermCover({ m, family, go, mt, mv = noMask, answer, who }) {
  // whose plan is shown: the first, or the person an item in the list was about ("Ananya has no term cover")
  const [pick, setPick] = useState(who || null)
  const [whoSeen, setWhoSeen] = useState(who)
  if (who !== whoSeen) { setWhoSeen(who); setPick(who) }
  if (!m.terms.length) return (
    <section className="sp-card">
      <Head icon={ShieldCheck} tone="em" title="No term life cover in the app" sub="It pays the family if an earner passes away" />
      {!family && <div className="sp-note"><CircleAlert /><span>Add the term policy, with its nominee and claim helpline, and this tab shows where its money goes.</span>
        <button type="button" onClick={() => go('/accounts/insurance')}>Add policy</button></div>}
    </section>
  )
  const x = m.terms.find((t) => t.key === pick) || m.terms[0]
  // one tab per earning grown-up (and anyone else with life cover): "Ravi's cover", "Ananya · no cover"
  const picker = m.terms.length > 1 && <div className="sp-pick" role="tablist">{m.terms.map((t) => <button key={t.key} type="button" role="tab" aria-selected={t === x}
    className={t === x ? 'on' : ''} onClick={() => setPick(t.key)}>{t.none ? `${mt(first(t.name))} · no cover` : t.name ? `${mt(first(t.name))}’s cover` : t.p.company}</button>)}</div>
  if (x.none) return <section className="sp-card">{picker}<NoCover x={x} family={family} go={go} mt={mt} /></section>
  const { tp } = x
  const pays = `${and(x.companies) || 'the insurer'} ${x.companies.length > 1 ? 'pay' : 'pays'}`
  const parts = [['Loans', tp.closeTotal, '#fb7185'], ['Goals', tp.goals, '#a78bfa'], ['Kept', tp.kept, '#34d399']].filter(([, v]) => v > 0)
  const total = Math.max(1, tp.cover)
  const nominee = x.nominee || (x.next ? x.next.memberName : '')
  const nomFirst = nominee ? mt(first(nominee)) : 'the nominee'
  const steps = [
    ...x.ps.map((q) => {
      const num = q.em.agentPhone || q.em.helpline
      return { k: `claim:${q.policyId}`, title: q.em.agentName ? `Claim: call ${mv(q.em.agentName, 'name')}, the ${q.company || ''} agent` : `Claim: call ${q.company || 'the insurer'}`, tone: 'bl',
        text: <>{q.em.agentName && q.em.helpline ? `Or the helpline ${q.em.helpline}. ` : ''}{x.ps.length > 1 ? `${L(q.sumAssured)} cover. ` : ''}The insurer asks for the claim form, the policy, the death certificate, and {nominee ? `${mt(first(nominee))}’s` : 'the nominee’s'} PAN, Aadhaar and bank details. The Documents tab has copies.</>,
        action: num ? <CallB num={num} label={q.em.agentPhone ? mv(q.em.agentPhone, 'mobile') : q.em.helpline} /> : !family && <button type="button" className="sp-ob" onClick={() => go(`/accounts/insurance?edit=${q.policyId}`)}>Add the number</button>,
        more: q.em.papersAt && !/^https?:/i.test(q.em.papersAt) && <p>Papers: {mt(q.em.papersAt)}</p> }
    }),
    { k: 'park', title: 'Park the money in a liquid fund', tone: 'cy', text: <>Make no big decision for 3 months. It earns while the family settles; agents and relatives can wait.{x.passes.length > 0 && <> {and(x.passes.map((i) => `${i.investmentType} (${L(i.currentValue)})`))} also {x.passes.length === 1 ? 'comes' : 'come'} to {nomFirst} and {x.passes.length === 1 ? 'stays' : 'stay'} for retirement.</>}</> },
    ...x.loans.map((d) => {
      const shut = tp.close.some((c) => c.id === d.id)
      const cover = m.s.loans?.[d.id]?.cover || ''
      const title = d.verdict === 'insurer' ? `${upper(d.name)}: its own cover pays it` : shut ? `Close the ${d.name}` : d.verdict === 'check' ? `Check the ${d.name}` : `Keep the ${d.name}`
      const line = [d.rate > 0 ? `${d.rate}%` : '', d.emi > 0 && `${famLoan(d) ? `the ${rs(d.emi)} a month` : `the EMI of ${rs(d.emi)}`} ${shut || d.verdict === 'insurer' ? 'stops' : 'carries on'}`].filter(Boolean).join(', ')
      return { k: `loan:${d.id}`, title, tone: shut ? 'ro' : d.verdict === 'check' ? 'am' : 'mu',
        text: `${upper(line ? `${line}. ` : '')}${d.why}.`, value: L(d.P), valueSub: shut && d.saving > 0 ? `saves ${L(d.saving)}` : d.verdict === 'keep' ? 'kept' : d.verdict === 'check' ? 'to check' : '',
        more: (d.keepNeeds > 0 || d.months || (!family && coverable(d.type))) && <>
          {d.keepNeeds > 0 && <div className="sp-cmp"><div className={shut ? 'win' : ''}><b>Close: {L(d.P)}</b>once, no risk</div><div className={shut ? '' : 'win'}><b>Keep: {L(d.keepNeeds)}</b>set aside at 7% to pay the {famLoan(d) ? 'monthly payments' : 'EMIs'}</div></div>}
          {d.months ? <p>{upper(yearsText(d.months))} and {L(d.interestLeft)} of interest were still left.{d.verdict !== 'check' && d.verdict !== 'insurer' ? ' Loans are closed dearest first; one with little interest left, or a rate near 7%, is kept.' : ''}</p> : null}
          {d.verdict === 'close' && !shut && <p>The cover is not enough to close it after the dearer loans.</p>}
          {!family && coverable(d.type) && !cover && <p className="am">Does it have its own loan cover? Answer it in Action required: if it does, that insurer pays it off.</p>}
          {!family && answer && coverable(d.type) && cover && <label className="sp-ans">Its own loan cover:
            <select className="kd-in" value={cover} onChange={(e) => answer('cover', d.id, e.target.value)}>{COVER_ANS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>}
        </> }
    }),
    tp.goals > 0 && { k: 'goals', title: 'Fill the goals', tone: 'vi', value: L(tp.goals),
      text: <>{and(x.shortList.slice(0, 3).map((g) => `${mt(g.name)} ${L(g.short)}`))}{x.shortList.length > 3 ? ` and ${x.shortList.length - 3} more` : ''}. {tp.goals < x.short - 1000 ? 'The rest has to come from new money, or a goal moves later.' : x.name ? `Every goal stays on plan without ${mt(first(x.name))}’s SIPs.` : 'Every goal stays on plan.'}</> },
    tp.kept > 0 && !m.started && { k: 'home', title: 'Keep the rest for the home', tone: 'em', text: 'Add your income and expenses to see how long it lasts.', value: L(tp.kept), valueSub: 'kept' },
    tp.kept > 0 && m.started && (x.next && x.rest > 0
      ? { k: 'home', title: `${mt(first(x.next.memberName))}’s income pays the home`, tone: 'em', value: L(tp.kept), valueSub: 'kept',
          text: `${tp.emiGone > 0 ? 'Without the EMI the home spends' : 'The home spends'} ${rs(tp.home)} a month; the family’s other income is ${rs(x.rest)}. ${tp.topUp > 0 ? `An SWP of ${rs(tp.topUp)} a month from the money kept keeps the SIPs going.` : `${rs(tp.spare)} a month is left over.`}`,
          more: <>{x.restSips > 0 && <p>SIPs of {rs(x.restSips)} carry on.</p>}
            {tp.forHome > 1000 && <p>{L(tp.forHome)} of it pays what the home needs beyond that income, until {x.untilYear}, before the goals are filled.</p>}
            {tp.lasts > 0 && <p>If nobody earns, the {L(tp.kept)} pays all home spending, rising 6% a year, for about {tp.lasts} year{tp.lasts === 1 ? '' : 's'}.</p>}</> }
      : { k: 'home', title: 'The money kept pays the home', tone: 'em', value: L(tp.kept), valueSub: 'kept',
          text: `${rs(tp.home)} a month, rising 6% a year. Take it as a monthly SWP from a debt or hybrid fund.`,
          more: <>{tp.lasts > 0 && <p>At 8% a year it pays all home spending for about {tp.lasts} year{tp.lasts === 1 ? '' : 's'}.</p>}
            {tp.forHome > 1000 && tp.goals < x.short - 1000 && <p>The home comes first: the goals get what is left after it.</p>}</> }),
    { k: 'no', title: 'Say no to', tone: 'am', text: 'Agents’ new policies, “guaranteed” schemes, and lending the money.' },
  ]
  return (
    <section className="sp-card">
      {picker}
      <Head icon={ShieldCheck} tone="em" title={`When ${pays} the ${x.word}`} sub={nominee ? `To ${mt(nominee)}${x.nominee ? ', the nominee' : ''} · tax-free` : 'Add the nominee on the policy'}>
        <span className="sp-big"><b className="em">{L(tp.cover)}</b><small>{x.word}{x.ps.length > 1 ? `, ${x.ps.length} policies` : ''}</small></span>
      </Head>
      {!family && !m.started && <div className="sp-note"><CircleAlert /><span>Add your income and expenses: then this shows what the home needs, and how long the money kept lasts.</span>
        <button type="button" onClick={() => go('/accounts/budget')}>Add</button></div>}
      {!family && tp.shortBy > 1000 && <div className="sp-note"><CircleAlert /><span>The cover is <b>{L(tp.shortBy)}</b> short. Closing the loans worth closing,{tp.homeNeedAll > 0 ? ` paying the home until ${x.untilYear},` : ''} and keeping every goal on plan needs {L(tp.needed)}. A bigger term cover is cheap while you are young and healthy.</span></div>}
      <div className="sp-split">
        <div className="lab"><span>Where the money goes</span><span>{L(tp.cover)}</span></div>
        <div className="bar">{parts.map(([k, v, c]) => <i key={k} style={{ width: `${(v / total) * 100}%`, background: c }} />)}</div>
        <div className="leg">{parts.map(([k, v, c]) => <span key={k}><i style={{ background: c }} />{k === 'Kept' ? 'Kept for the home' : k === 'Loans' ? 'Loans closed' : 'Goals filled'} <b>{L(v)}</b></span>)}</div>
      </div>
      <Steps list={steps} />
    </section>
  )
}

/** an earner with no term or life cover in the app: what the family would need if they passed away, and what it pays for */
function NoCover({ x, family, go, mt }) {
  const { tp } = x
  const nm = mt(first(x.name)) || 'this earner'
  const worth = x.loans.filter((d) => d.verdict === 'close')
  const parts = [['Loans', tp.worthTotal, '#fb7185'], ['Home', tp.homeNeedAll, '#34d399'], ['Goals', Math.max(0, x.short), '#a78bfa']].filter(([, v]) => v > 1000)
  const total = Math.max(1, parts.reduce((t, [, v]) => t + v, 0))
  const none = tp.needed < 1000
  const yearly = x.income * 12
  return (<>
    <Head icon={ShieldAlert} tone={none ? 'em' : 'am'} title={`No term cover for ${nm}`} sub={`If ${nm} passes away, ${rs(x.income)} a month of income stops`}>
      <span className="sp-big"><b className={none ? 'em' : 'am'}>{none ? 'Nothing' : L(tp.needed)}</b><small>{none ? 'more needed today' : 'cover needed'}</small></span>
    </Head>
    {parts.length > 0 && <div className="sp-split">
      <div className="lab"><span>What it would pay for</span><span>{L(tp.needed)}</span></div>
      <div className="bar">{parts.map(([k, v, c]) => <i key={k} style={{ width: `${(v / total) * 100}%`, background: c }} />)}</div>
      <div className="leg">{parts.map(([k, v, c]) => <span key={k}><i style={{ background: c }} />{k === 'Loans' ? 'Loans closed' : k === 'Home' ? `The home until ${x.untilYear}` : 'Goals kept on plan'} <b>{L(v)}</b></span>)}</div>
    </div>}
    <ul className="sp-rows">
      {worth.length > 0 && <Row icon={House} tone="ro" title={worth.length === 1 ? `Close the ${worth[0].name}` : `Close ${worth.length} loans`}
        sub={worth.length > 1 ? upper(and(worth.map((d) => d.name))) : [worth[0].rate > 0 && `${worth[0].rate}%`, worth[0].emi > 0 && (famLoan(worth[0]) ? `${rs(worth[0].emi)} a month stops` : `EMI ${rs(worth[0].emi)} stops`)].filter(Boolean).join(' · ')} value={L(tp.worthTotal)} />}
      {tp.homeNeedAll > 1000 && <Row icon={Wallet} tone="em" title={`Pay the home until ${x.untilYear}`} sub={`${rs(tp.homeGapAll)} a month more than the rest of the income, rising 6% a year`} value={L(tp.homeNeedAll)} />}
      {x.short > 1000 && <Row icon={Target} tone="vi" title="Keep every goal on plan" sub={`Without ${nm}’s SIPs`} value={L(x.short)} />}
      {none && <Row icon={Wallet} tone="em" title="The rest of the income pays the home" sub={`${rs(x.rest)} a month carries on, and every goal stays on plan`} />}
      {yearly > 0 && <Row icon={ShieldCheck} tone="bl" title="The common guide: 10 to 15 times the yearly income" sub={`${L(yearly * 10)} to ${L(yearly * 15)} for ${nm}, who earns ${L(yearly)} a year`} />}
    </ul>
    {!family && <div className="sp-note"><CircleAlert /><span>Does {nm} have a term policy? Add it with its nominee and claim helpline, and this shows where its money goes.</span>
      <button type="button" onClick={() => go('/accounts/insurance')}>Add policy</button></div>}
  </>)
}

/** one place money is: what, whose, a detail (or what the plan still needs to know, in amber), the value; extra: an edit */
function Line({ icon: I, tone, title, sub, value, warn, extra }) {
  return (
    <li className="sp-row"><div className="sp-line"><span className={`sp-ic ${tone}`}><I /></span>
      <span className="sp-tx"><b>{title}</b>{(sub || warn) && <small>{warn && <span className="am">{warn}</span>}{warn && sub ? ' · ' : ''}{sub}</small>}{extra}</span>
      <span className="sp-v">{value}</span></div></li>
  )
}
/** where an investment is kept: shown, and changed right here (what was answered in Keep your details up to date) */
function WhereEdit({ value, ask, onSave }) {
  const [v, setV] = useState(null)   // null: not being changed
  const save = () => { onSave(v); setV(null) }
  if (v == null) return <button type="button" className="sp-wh" onClick={() => setV(value || '')}><Pencil />{value ? 'Change where' : ask}</button>
  return (
    <span className="sp-whe"><input className="kd-in" autoFocus value={v} onChange={(e) => setV(e.target.value)} aria-label={ask}
      placeholder={/bank/i.test(ask) ? 'e.g., SBI, Kondapur branch' : 'e.g., Bank locker, SBI Kondapur'} onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setV(null) }} />
      <button type="button" className="ac-add" onClick={save}>Save</button><button type="button" className="sp-ds-x mu" onClick={() => setV(null)}>Cancel</button></span>
  )
}

/** Money: every place the family's money is, and what it owes, by kind */
export function Money({ m, family, go, mt, answer }) {
  const { money } = m
  const { mv } = useMask()
  // how to reach someone the family lent to, or borrowed from: shown in full to the family (hidden only when masked)
  const phone = (d) => (String(d.phone || '').trim() ? mv(String(d.phone).trim(), 'mobile') : '')
  const who = (id) => mt(first(m.nameOf(id)))
  const group = (title, total, rows) => rows.length > 0 && (<div key={title}>
    <div className="sp-mg"><span>{title}</span>{total > 0 && <b>{L(total)}</b>}</div><ul className="sp-rows">{rows}</ul></div>)
  const sum = (l, f) => l.reduce((t, x) => t + f(x), 0)
  const v = (i) => Number(i.currentValue) || 0
  const where = (i) => m.s.where?.[i.investmentId]
  // "· Ravi" after a name, unless the name already says whose it is ("EPF – Ravi")
  const whose = (name, id) => { const w = id ? who(id) : ''; return w && !String(name || '').toLowerCase().includes(first(m.nameOf(id)).toLowerCase()) ? <span className="wh"> · {w}</span> : null }
  // what the family needs to find it: where it is kept, or the number that opens it
  const hint = (i) => {
    const t = String(i.investmentType || ''), d = dynOf(i.dynamicFields)
    if (/^(epf|vpf)\b/i.test(t)) return 'Through the employer · the UAN is on the payslip'
    if (/^nps\b/i.test(t)) return 'The PRAN is on the NPS statement'
    if (/fixed deposit|^fd\b/i.test(t) && d.maturityDate) return `Matures ${new Date(d.maturityDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`
    if (Number(d.weightGrams) > 0) return `${d.weightGrams} g${d.purity ? `, ${d.purity}` : ''}`
    return i.investmentType
  }
  // which bank holds a PPF is shown and changed here; where gold is kept is never written down: only that the family knows
  const kept = (i) => placeAsk(i) && !/bank/i.test(placeAsk(i))
  const knows = (i) => m.s.knows?.[i.investmentId] === 'yes'
  const other = (i, I, tone) => <Line key={i.investmentId} icon={I} tone={tone} title={<>{mt(i.investmentName || i.investmentType)}{whose(i.investmentName, i.familyMemberId)}</>}
    sub={[kept(i) ? (knows(i) || where(i) ? 'Your family knows where it is' : '') : where(i) && mt(where(i)), hint(i)].filter(Boolean).join(' · ')}
    warn={!family && !answer ? money.ask(i) : ''} value={L(v(i))}
    extra={!family && answer && placeAsk(i) ? (kept(i)
      ? !(knows(i) || where(i)) && <button type="button" className="sp-wh" onClick={() => answer('knows', i.investmentId, 'yes')}><Check />My family knows where it is</button>
      : <WhereEdit value={where(i)} ask={placeAsk(i)} onSave={(val) => answer('where', i.investmentId, val)} />) : null} />
  return (
    <section className="sp-card">
      <Head icon={Coins} tone="em" title="Where the money is" sub="From Investments, Bank accounts and Loans in the app" />
      <div className="sp-stats n2"><div><small>The family has</small><b className="em">{L(money.have)}</b></div><div><small>The family owes</small><b className={money.owes > 0 ? 'ro' : ''}>{money.owes > 0 ? L(money.owes) : 'Nothing'}</b></div></div>
      {!family && <Src from={['Investments', 'Bank accounts', 'Loans']} add="where things are kept" />}
      {group('Mutual funds', sum(money.mf, (x) => x.value), money.mf.map((a) => <Line key={a.key} icon={PieChart} tone="vi" title={<>{mt(a.name)}{whose(a.name, a.who)}</>}
        sub={a.ports.map((p) => `${mt(portName(p.name, m.nameOf(a.who)))} ${L(p.value)}`).join(', ')} value={L(a.value)} />))}
      {money.mf.length > 0 && <div className="sp-hint"><KeyRound />Every fund, from any app, is on one CAMS and KFintech statement by PAN.</div>}
      {group('Shares', sum(money.stocks, (x) => x.value), money.stocks.map((s) => <Line key={s.key} icon={CandlestickChart} tone="bl" title={<>{mt(s.name)}<span className="wh"> · {who(s.who)}</span></>}
        sub={`${s.n} ${s.n === 1 ? 'company' : 'companies'} · CDSL or NSDL statement by PAN`} value={L(s.value)} />))}
      {group('Banks and deposits', sum(money.deposits, v), [
        ...money.banks.map((b) => <Line key={b.key} icon={Landmark} tone="em" title={<>{mt(b.name)}{b.branch && `, ${mt(b.branch)}`}<span className="wh"> · {who(b.who)}</span></>} sub={b.type} value="" />),
        ...money.deposits.map((i) => other(i, Landmark, 'bl')),
      ])}
      {group('Retirement savings', sum(money.retire, v), money.retire.map((i) => other(i, Wallet, 'am')))}
      {group('Gold', sum(money.gold, v), money.gold.map((i) => other(i, Gem, 'am')))}
      {group('Property', sum(money.property, v), money.property.map((i) => other(i, Building2, 'cy')))}
      {group('Other investments', sum(money.rest, v), money.rest.map((i) => other(i, Coins, 'cy')))}
      {group('Owed to the family', sum(money.lent, (x) => x.s.owed), money.lent.map(({ i, s }) => (
        <Line key={i.investmentId} icon={HandCoins} tone="em" title={<>{mt(i.investmentName || 'Money lent')}{s.dyn.relation && <span className="wh"> · {mt(s.dyn.relation)}</span>}</>}
          sub={[`Lent ${rs(s.given)}${s.givenOn ? ` on ${s.givenOn.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}`, dueText(s).text, phone(s.dyn)].filter(Boolean).join(' · ')}
          value={L(s.owed)} />
      )))}
      {group('The family owes', money.owes, money.owe.map((l) => {
        const d = m.loans.find((x) => x.id === l.liabilityId)
        return <Line key={l.liabilityId} icon={famLoan(l) ? HandCoins : House} tone="ro" title={<>{mt(upper(loanName(l)))}{l.familyMemberId && <span className="wh"> · {who(l.familyMemberId)}</span>}</>}
          sub={famLoan(l) ? (() => { const s = loanNow(l); return [s.dyn.relation && mt(s.dyn.relation), dueText(s).text, s.rate > 0 ? `${s.rate}% a year` : 'no interest', phone(s.dyn)].filter(Boolean).join(' · ') })() : [Number(l.interestRate) > 0 && `${l.interestRate}%`, Number(l.emiAmount) > 0 && `EMI ${rs(l.emiAmount)}`, d?.months && (Math.round(d.months / 12) < 1 ? 'under a year left' : `about ${yearsText(d.months)} left`)].filter(Boolean).join(' · ')}
          value={L(l.outstandingBalance)} />
      }))}
      {!family && !money.lent.length && !money.owe.some(famLoan) && <div className="sp-hint"><User />Lent money to someone, or borrowed from family? Add it, so your family knows.
        <span className="sp-hb"><button type="button" onClick={() => go('/investments/other')}>Money lent</button><button type="button" onClick={() => go('/accounts/loans')}>Loans</button></span></div>}
    </section>
  )
}

export default function SafetyPlan() {
  const m = useSafetyModel()
  const navigate = useNavigate()
  const mt = useMaskText()
  const { mv } = useMask()
  const [params, setParams] = useSearchParams()
  const want = params.get('tab')
  // the tab picked (null: Action required while anything is open, else Hospital)
  const [tab, setTab] = useState(() => (TABS.some(([k]) => k === want) ? want : params.get('finish') === '1' ? 'act' : null))
  const [who, setWho] = useState(() => params.get('who'))   // Term cover: whose plan to show first
  const [family, setFamily] = useState(false)
  const [editing, setEditing] = useState(() => want === 'contacts')
  const { settings, updateSettings, insurancePolicies } = useData()
  const { showToast } = useToast()
  // a phone's tab row slides: the open tab in view (opened at ?tab=docs, it would sit off to the right)
  const loaded = !!m
  useEffect(() => {
    const nav = document.querySelector('.sp-seg'), b = nav?.querySelector('button.on')
    if (nav && b && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, b.offsetLeft - (nav.clientWidth - b.offsetWidth) / 2)
  }, [tab, loaded, family])
  if (!m) return <PageLoading title="Loading the safety plan" />
  const open = m.checks.length
  // each tab's own items: its count, and the rows on top of it (Action required lists them all)
  const kindOf = (id) => (insurancePolicies || []).find((p) => p.policyId === id)?.policyType || ''
  const here = {}
  for (const it of m.checks) { const t = tabOf(it, kindOf); (here[t] ||= []).push(it) }
  // Family view reads the plan only: no Action required
  const cur = family ? (tab === 'act' || !tab ? 'hosp' : tab) : tab || (open ? 'act' : 'hosp')
  const tabs = family ? TABS.filter(([k]) => k !== 'act') : TABS
  const go = (to) => navigate(to)
  // it: the up-to-date item that asked for this tab (its person, for Term cover)
  const pickTab = (k, it) => {
    if (k === 'contacts') { setEditing(true); return }
    setTab(k)
    const next = new URLSearchParams(params); next.set('tab', k)
    if (it?.who) { setWho(it.who); next.set('who', it.who) }
    // a tab is not a new page: the page stays where it is scrolled to. From the list on a phone or tablet (it sits above
    // the tabs), the tab then comes into view.
    keepScroll(`${window.location.pathname}?${next.toString()}`); setParams(next, { replace: true })
    if (it && window.matchMedia('(max-width: 900.98px)').matches) setTimeout(() => document.querySelector('.sp-seg')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150)
  }
  // an answer changed on a tab (a loan's own cover, where something is kept, the Inactive Account Manager)
  const answer = async (fix, id, value) => {
    const s = readSafety(settings)
    if (fix === 'cover') s.loans = { ...s.loans, [id]: { ...(s.loans[id] || {}), cover: value } }
    if (fix === 'where') s.where = { ...s.where, [id]: String(value || '').trim() }
    if (fix === 'iam') s.iam = value === 'yes' ? 'yes' : ''
    if (fix === 'knows') s.knows = { ...s.knows, [id]: value === 'yes' ? 'yes' : '' }
    try { await updateSettings({ [SAFETY_KEY]: safetyValue(s) }); showToast('Saved') } catch (err) { showToast(err.message || 'Could not save', 'error') }
  }
  const spouse = m.spouse ? mt(first(m.spouse.memberName)) : 'your family'
  const { pct } = progressOf(m.checks, m.checksDone)
  return (
    <div className={`sp${family ? ' fam' : ''}`}>
      <header className="sp-hd">
        <div className="sp-tt"><span className="sp-bd"><ShieldPlus /></span><div><h1>Family safety plan</h1><p>Steps for a hard day, worked out from your own numbers</p></div></div>
        <div className="sp-hr">
          {!family && open > 0 && cur !== 'act' && <button type="button" className="sp-pill" onClick={() => pickTab('act')}><CircleAlert />{open} to add</button>}
          <button type="button" className={`sp-btn${family ? ' on' : ''}`} onClick={() => setFamily((f) => !f)} aria-pressed={family}><Eye />Family view</button>
        </div>
      </header>
      {family && <div className="sp-ban"><Eye /><span>Family view: what <b>{spouse}</b> reads, here and in the monthly email. Nothing can be changed.</span></div>}

      <div className="sp-grid">
        <main>
          <nav className="sp-seg" role="tablist" aria-label="Safety plan">
            {tabs.map(([k, label, I]) => <button key={k} type="button" role="tab" aria-selected={cur === k} className={`${cur === k ? 'on' : ''}${k === 'act' ? ' act' : ''}`} onClick={() => pickTab(k)}>
              <I />{label}{!family && (k === 'act' ? open : here[k]?.length || 0) > 0 && <i className="sp-cnt">{k === 'act' ? open : here[k].length}</i>}</button>)}
          </nav>
          {!family && cur !== 'act' && <FinishRows items={here[cur]} onTab={pickTab} />}
          <div className="sp-pane">
            {cur === 'act' && <FinishList items={m.checks} done={m.checksDone} onTab={pickTab} />}
            {cur === 'hosp' && <Hospital m={m} family={family} go={go} mt={mt} />}
            {cur === 'inc' && <IncomeStops m={m} family={family} go={go} mt={mt} />}
            {cur === 'term' && <TermCover m={m} family={family} go={go} mt={mt} mv={mv} answer={answer} who={who} />}
            {cur === 'money' && <Money m={m} family={family} go={go} mt={mt} answer={answer} />}
            {cur === 'docs' && <Documents m={m} family={family} mt={mt} answer={answer} />}
          </div>
          <p className="sp-ft">From your own numbers: 7% for debt, 8% for a mix, 6% inflation. A plan to check with someone you trust, not investment advice.</p>
        </main>
        <aside className="sp-side">
          <Contacts m={m} family={family} mt={mt} mv={mv} onEdit={() => setEditing(true)} />
          {!family && cur !== 'act' && (
            <button type="button" className={`sp-fc${open ? '' : ' ok'}`} onClick={() => pickTab('act')}>
              <Ring pct={pct} />
              <span className="sp-fct"><b>{open ? `Your family is ${pct}% protected` : 'Your family is fully protected'}</b>
                <small>{open ? <>{open} {open === 1 ? 'thing' : 'things'} only you can add<span className="x">, so they never have to search or guess</span></> : <>Every step is written down for them<span className="x">. The app asks again when something changes</span></>}</small></span>
              <span className="sp-fcb">{open ? 'Protect them' : 'See'}<ChevronRight /></span>
            </button>
          )}
        </aside>
      </div>
      <ContactsEditor open={editing} onClose={() => setEditing(false)} m={m} />
    </div>
  )
}
