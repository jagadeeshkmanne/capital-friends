// What the Insurance page adds above the policy cards, all from utils/insurance.js:
//   DueSoon      premiums and renewals that are late or due in the next 45 days, each with Paid or Renewed
//   QuickAsk     what an older policy does not say yet, one question at a time: whom it covers, and when it is due
//   UseOrder     which health cover to use first, for the people who share the same covers, and who has none
//   OrderSteps   the same list, for a policy's "In an emergency" page
import { useState } from 'react'
import { CalendarClock, Check, HeartPulse, Building2, Layers, Layers2, CircleAlert, CircleHelp, Plus } from 'lucide-react'
import { formatINR } from '../../data/familyData'
import { useMask } from '../../context/MaskContext'
import { FormDateInput } from '../../components/Modal'
import { fromOffice, isHealth, isLife } from '../../data/insuranceEmergency'
import { dueOf, dynOf, healthGroups, healthKind, deductibleOf, paidUp, premiumMonths, premiumsLeft, HEALTH_KINDS } from '../../utils/insurance'
import { dayOf, daysSay, isTerm, live, questions } from './insuranceWords'
import { exactINR } from './accountKit'
import './insurance.css'

const inr = (n) => formatINR(n).replace(/\.00(?= )/, '').replace(/(\.\d)0(?= )/, '$1')
const nameOf = (p) => p.policyName || p.policyType
const SOON = 45

export function DueSoon({ list, onPaid, onRenewed, onEdit }) {
  const { mv } = useMask()
  const rows = list.filter((p) => live(p) && !fromOffice(p)).map((p) => ({ p, due: dueOf(p), life: isLife(p.policyType) })).filter((x) => x.due && !x.due.once && x.due.days <= SOON).sort((a, b) => a.due.days - b.due.days)
  if (!rows.length) return null
  return (
    <section className="ih-card ih-due" aria-label="Due soon">
      {rows.map(({ p, due, life }) => (
        <div key={p.policyId} className={due.late ? 'late' : ''}>
          <CalendarClock />
          <span role="button" tabIndex={0} title="Open this policy" onClick={() => onEdit(p)} onKeyDown={(e) => { if (e.key === 'Enter') onEdit(p) }}><b>{mv(nameOf(p), 'name')}</b><small>{life ? <>Premium{Number(p.premium) > 0 && <> of <i className="n">{exactINR(Number(p.premium))}</i></>} due on {dayOf(due.date)}{premiumsLeft(p) === 1 && ', the last one'}</> : <>{due.late ? 'Was valid' : 'Valid'} until {dayOf(due.date)}</>}</small></span>
          <em className={due.late || due.days <= 7 ? 'bad' : 'amb'}>{daysSay(due.days)}</em>
          <button type="button" onClick={() => (life ? onPaid(p) : onRenewed(p))}><Check />{life ? 'Paid' : 'Renewed'}</button>
        </div>
      ))}
    </section>
  )
}

export function QuickAsk({ list, people, onSave }) {
  const { mv } = useMask()
  const [skip, setSkip] = useState([]), key = (q) => `${q.p.policyId}:${q.ask}`
  const all = questions(list, people), left = all.filter((q) => !skip.includes(key(q))), q = left[0]
  if (!q) return null
  return <AskOne key={key(q)} q={q} n={left.length} people={people} mv={mv} onSave={onSave} onSkip={() => setSkip((s) => [...s, key(q)])} />
}
function AskOne({ q: { p, ask }, n, people, mv, onSave, onSkip }) {
  const d = dynOf(p), life = isLife(p.policyType), once = life && (!premiumMonths(p) || paidUp(p))
  const [on, setOn] = useState([p.memberId].filter(Boolean)), [due, setDue] = useState(d.renewalDate || ''), [end, setEnd] = useState(d.maturityDate || ''), [busy, setBusy] = useState(false)
  const name = <b>{mv(nameOf(p), 'name')}</b>, flip = (id) => setOn((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]))
  const ok = ask === 'covers' ? on.length > 0 : !!(due || end)
  async function save() {
    setBusy(true)
    const who = people.filter((m) => on.includes(m.memberId))
    try { await onSave(p, ask === 'covers' ? { memberId: on.includes(p.memberId) ? p.memberId : who[0].memberId, insuredMember: who.map((m) => m.memberName).join(', '), dynamicFields: { healthKind: healthKind(p), covers: who.map((m) => m.memberId) } } : { dynamicFields: { ...(due ? { renewalDate: due } : {}), ...(end ? { maturityDate: end } : {}) } }) } finally { setBusy(false) }
  }
  return (
    <section className="ih-card ih-ask" aria-label="A quick question">
      <header><CircleHelp /><span>{ask === 'covers' ? <>Who does {name} cover?</> : life ? <>{once ? 'When does' : <>When is the next premium of {name}, and when does it</>}{once ? <> {name}</> : ''} {isTerm(p) ? 'end' : 'mature'}?</> : <>Until when is {name} valid?</>}</span>{n > 1 && <em>{n} left</em>}</header>
      <div>
        {ask === 'covers' ? <div className="ih-who" role="group" aria-label="Who does it cover?">{people.map((m) => { const x = on.includes(m.memberId); return <button key={m.memberId} type="button" aria-pressed={x} onClick={() => flip(m.memberId)}><i>{x && <Check size={13} />}</i>{mv(m.memberName, 'name')}</button> })}</div>
          : <div className="ih-dt">
            {!once && <label><span>{life ? 'Next premium due on' : 'Valid until'}</span><FormDateInput value={due} onChange={setDue} maxDate={null} /></label>}
            {life && <label><span>{isTerm(p) ? 'Cover ends on' : 'Matures on'}</span><FormDateInput value={end} onChange={setEnd} maxDate={null} /></label>}
          </div>}
        <span className="ih-go"><button type="button" className="skip" onClick={onSkip}>Skip</button><button type="button" className="ok" disabled={!ok || busy} onClick={save}>Save</button></span>
      </div>
    </section>
  )
}

const ICONS = { base: HeartPulse, topup: Layers2, super: Layers }
/** the covers in the order to use them, with the part of a bill each one pays */
export function OrderSteps({ order, here }) {
  const { mv } = useMask(), { steps, gaps } = order
  return (
    <ol className="ih-st">
      {steps.map((s, k) => {
        const Icon = s.office ? Building2 : ICONS[s.kind], gap = gaps.find((g) => g.to === s.from), top = s.kind !== 'base'
        return [
          gap && <li key={`g${k}`} className="gap"><CircleAlert /><span>{gap.from ? <><b>{inr(gap.from)} to {inr(gap.to)}:</b> no policy pays this part.</> : <><b>The first {inr(gap.to)}:</b> no policy pays this part.</>}</span></li>,
          <li key={s.p.policyId} className={here === s.p.policyId ? 'here' : ''}>
            <i>{k + 1}</i><Icon />
            <span><b>{mv(nameOf(s.p), 'name')}</b><small>{[s.p.company, s.office ? 'From office' : HEALTH_KINDS[s.kind][0]].filter(Boolean).join(' · ')}{top && deductibleOf(s.p) > 0 && ` · deductible ${inr(deductibleOf(s.p))}`}</small></span>
            <strong>{k === 0 && !s.from ? `first ${inr(s.to)}` : top ? `above ${inr(s.from)}` : `next ${inr(s.to - s.from)}`}{(k > 0 || s.from > 0) && <small>up to {inr(s.to)}</small>}</strong>
          </li>,
        ]
      })}
    </ol>
  )
}

export function UseOrder({ list, people, all, onAdd }) {
  const { mv } = useMask()
  const policies = list.filter((p) => live(p) && isHealth(p.policyType)), first = (m) => mv(String(m.memberName || '').split(' ')[0], 'name')
  const { groups, bare } = healthGroups(policies, people.map((m) => m.memberId))
  // an older policy that does not say whom it covers: nobody is called uncovered until it does
  const known = all.length < 2 || policies.every((p) => Array.isArray(dynOf(p).covers)), none = known ? people.filter((m) => bare.includes(m.memberId)) : []
  const shown = groups.filter((g) => g.steps.length > 1 || g.gaps.length > 0)
  if (!policies.length || (!shown.length && !none.length)) return null
  const names = (ids) => people.filter((m) => ids.includes(m.memberId)).map(first).join(', '), topup = shown.some((g) => g.steps.some((s) => s.kind !== 'base'))
  return (
    <section className="ih-card ih-use" aria-label="Which health cover to use first">
      {shown.length > 0 && <h3>Which health cover to use first</h3>}
      {shown.length > 0 && <div className="ih-gs">{shown.map((g) => (
        <div key={g.people.join()} className="ih-g">
          <header><b>{names(g.people)}</b><span>{inr(g.total)} in all</span></header>
          <div className="ih-bar" aria-hidden="true">{g.steps.map((s) => <i key={s.p.policyId} className={s.office ? 'office' : s.kind} style={{ flexGrow: Math.max(1, Math.sqrt((s.to - s.from) / 1e5)) }}>{inr(s.to - s.from)}</i>)}</div>
          <OrderSteps order={g} />
        </div>
      ))}</div>}
      {shown.length > 0 && <p>At the hospital, show the card of policy 1. When it is used up, claim the rest from the next one.{topup && ' A top-up counts each hospital bill on its own; a super top-up adds up all the bills of the year.'}</p>}
      {none.length > 0 && <div className="ih-none"><CircleAlert /><span><b>No health cover:</b> {none.map(first).join(', ')}</span><button type="button" onClick={onAdd}><Plus />Add policy</button></div>}
    </section>
  )
}
