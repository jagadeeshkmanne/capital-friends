// Reminders: every date the family has to act on, the late first. Most come by themselves (utils/autoReminders.js): a policy's
// premium or renewal, a loan's EMI, what matures, money lent or borrowed; the family's own are added here. Three tabs: what is
// coming, the calendar (ReminderCalendar.jsx), and the dates still missing (each answered right here). Paid, Renewed or Done ends one at once;
// the bell on a row switches its emails off.
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Wheat, Bell, BellOff, CalendarDays, CalendarClock, CalendarPlus, Check, ChevronRight, CreditCard, HandCoins, Landmark, Mail, Pencil, Plus, ShieldCheck, Umbrella } from 'lucide-react'
import { useData } from '../context/DataContext'
import { useFamily } from '../context/FamilyContext'
import { useToast } from '../context/ToastContext'
import { useConfirm } from '../context/ConfirmContext'
import { useMask } from '../context/MaskContext'
import { useMaskText } from '../hooks/useMaskText'
import useReminders from '../hooks/useReminders'
import Modal, { FormDateInput, FormSelect } from '../components/Modal'
import ReminderForm from '../components/forms/ReminderForm'
import PageLoading from '../components/PageLoading'
import { Tabs, useUrlTab } from './investments/mf/ui'
import { exactINR } from './accounts/accountKit'
import { ownDone, readMail, dynOf, MAIL_KEY } from '../utils/autoReminders'
import { renewed, dueOf } from '../utils/insurance'
import { policyRecord } from '../utils/policyRecord'
import ReminderCalendar from './ReminderCalendar'
import PushCard from '../components/PushCard'
import { wasTapped } from '../utils/push'
import { tapped } from '../services/api'
import './investments/mf/mf.css'
import './reminders.css'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const KIND = { premium: [ShieldCheck, '#22d3ee'], end: [Umbrella, '#22d3ee'], emi: [CreditCard, '#fb7185'], maturity: [Landmark, '#4fd1a1'], lent: [HandCoins, '#a78bfa'], owe: [HandCoins, '#fb7185'], tax: [Wheat, '#facc15'], own: [Bell, '#fbbf24'] }
const dm = (d) => `${d.getDate()} ${MON[d.getMonth()]}`, dmy = (d) => `${dm(d)} ${d.getFullYear()}`
const rel = (n) => (n < 0 ? `${-n} day${n === -1 ? '' : 's'} late` : n === 0 ? 'today' : n === 1 ? 'tomorrow' : n < 60 ? `in ${n} days` : `in ${Math.round(n / 30.44)} months`)
const first = (s) => String(s || '').split(',').map((x) => x.trim().split(/\s+/)[0]).filter(Boolean).join(', ')
const GROUPS = [['Late', (r) => r.days < 0], ['Next 7 days', (r) => r.days >= 0 && r.days <= 7], ['Next 30 days', (r) => r.days > 7 && r.days <= 30], ['Later', (r) => r.days > 30]]

/** From a notification (?done=<the key of that date>). Its button "Yes, paid" was tapped on this device: marked at once, with an Undo.
 *  The same link from anywhere else asks first. A renewal goes straight to its form (the new dates). One marked since then says so. */
function AskDone({ done, items, act, clear, mt }) {
  const navigate = useNavigate(), r = done && items.find((x) => x.key === done), a = r && act(r), renew = a?.[0] === 'Renewed' ? r.ref.policyId : ''
  const [ask, setAsk] = useState(''), [did, setDid] = useState(null)   // ask: the one to ask about; did: what was just marked { title, next, undo }
  async function mark(x, b) {
    const next = x.kind === 'premium' ? dueOf({ ...x.ref, dynamicFields: renewed(x.ref) })?.date : ownDone(x.ref).dueDate && new Date(`${ownDone(x.ref).dueDate}T00:00:00`); clear()
    if (await b[1](true)) setDid({ title: x.title, word: x.kind === 'premium' ? 'paid' : 'done', next, undo: b[2] })
  }
  useEffect(() => {
    if (renew) { navigate(`/accounts/insurance?renew=${renew}`, { replace: true }); return }
    if (!done) return
    let on = true; wasTapped(done).then((yes) => { if (!on) return; if (yes && a) { tapped(); mark(r, a) } else setAsk(done) })
    return () => { on = false }
  }, [done, renew]) // eslint-disable-line react-hooks/exhaustive-deps
  if (renew) return null
  if (did) return <div className="rm-ask" role="status"><i style={{ '--c': '#4fd1a1' }}><Check size={18} /></i><span><b>{did.title}: marked as {did.word}</b><small>{did.next ? `The next one is on ${dmy(did.next)}.` : 'Nothing more to do for it.'}</small></span><div><button type="button" onClick={() => { did.undo(); setDid(null) }}>Undo</button><button type="button" onClick={() => setDid(null)}>OK</button></div></div>
  if (!done || ask !== done) return null
  if (!a) return <div className="rm-ask" role="status"><i style={{ '--c': '#4fd1a1' }}><Check size={18} /></i><span><b>This one is marked already</b><small>Nothing more to do for it.</small></span><div><button type="button" onClick={clear}>OK</button></div></div>
  const [Icon, colour] = KIND[r.kind] || KIND.own, paid = r.kind === 'premium', next = paid && dueOf({ ...r.ref, dynamicFields: renewed(r.ref) })
  return (
    <div className="rm-ask" role="group" aria-label={paid ? 'Is it paid?' : 'Is it done?'}><i style={{ '--c': colour }}><Icon size={18} /></i>
      <span><b>{r.title}{paid ? ' paid?' : ': done?'}</b><small>{[r.sub && mt(r.sub), `due ${dmy(r.date)}`, next && `next one ${dmy(next.date)}`].filter(Boolean).join(' · ')}</small></span>
      <div><button type="button" onClick={clear}>Not yet</button><button type="button" className="p" onClick={() => mark(r, a)}><Check size={15} />{paid ? 'Yes, paid' : 'Yes, done'}</button></div></div>
  )
}

export default function RemindersPage() {
  const { member } = useFamily(), data = useData(), { ready, items, everyone, missing } = useReminders()
  const { addReminder, updateReminder, deleteReminder, updateInsurance, updateLiability, updateOtherInvestment, settings, updateSettings } = data
  const { showToast, showBlockUI, hideBlockUI } = useToast(), confirm = useConfirm(), navigate = useNavigate(), { mv } = useMask(), mt = useMaskText()
  const [sp, setSp] = useUrlTab(), tab = ['calendar', 'dates'].includes(sp.get('tab')) ? sp.get('tab') : 'main'
  const [modal, setModal] = useState(null), [all, setAll] = useState(false)
  if (!ready) return <PageLoading title="Loading reminders" />

  async function run(fn, say) {
    showBlockUI('Saving...')
    try { await fn(); if (say) showToast(typeof say === 'function' ? say() : say); return true } catch (err) { showToast(err.message || 'Could not save', 'error'); return false } finally { hideBlockUI() }
  }
  const money = (n) => mv(exactINR(n), 'amount')
  // what its button does: [word, action (quiet: the caller says it), its undo]; an EMI has none (the bank takes it)
  function act(r) {
    if (r.kind === 'premium' && r.life) {
      const next = renewed(r.ref), d = dueOf({ ...r.ref, dynamicFields: next })
      const put = (dynamicFields, say) => run(() => updateInsurance(r.ref.policyId, policyRecord(r.ref, { dynamicFields })), say)
      return ['Paid', (quiet) => put(next, quiet ? '' : d ? `Next premium: ${dmy(d.date)}` : 'Saved. That was the last premium'), () => put(dynOf(r.ref), 'Put back. It is not marked as paid')]
    }
    if (r.kind === 'premium' && !r.rolls) return ['Renewed', () => navigate(`/accounts/insurance?renew=${r.ref.policyId}`)]
    if (r.kind === 'own') { const next = ownDone(r.ref), put = (x, say) => run(() => updateReminder(r.ref.reminderId, { ...r.ref, ...x }), say); return ['Done', (quiet) => put(next, quiet ? '' : next.dueDate ? `Next: ${dmy(new Date(`${next.dueDate}T00:00:00`))}` : 'Done'), () => put({}, 'Put back. It is not marked as done')] }
    return null
  }
  const mail = (r) => run(() => updateSettings({ [MAIL_KEY]: JSON.stringify({ ...readMail(settings), [r.id]: r.mail ? 0 : 1 }) }), r.mail ? 'No emails about this one' : 'Emails are on for this one')
  const open = (r) => (r.kind === 'own' ? setModal({ edit: r.ref }) : navigate(r.to))
  async function save(d) { await run(async () => { if (modal?.edit) await updateReminder(modal.edit.reminderId, d); else await addReminder(d); setModal(null) }, modal?.edit ? 'Reminder updated' : 'Reminder added') }
  async function remove() { if (modal?.edit && await confirm('Delete this reminder?', { title: 'Delete Reminder', confirmLabel: 'Delete' })) await run(async () => { await deleteReminder(modal.edit.reminderId); setModal(null) }, 'Reminder deleted') }

  const late = items.filter((r) => r.days < 0), month = items.filter((r) => r.days >= 0 && r.days <= 30), sum = (l, f) => l.filter((r) => r.flow === f).reduce((s, r) => s + r.amount, 0)
  const pay = sum(late.concat(month), 'out'), get = sum(late.concat(month), 'in')
  const facts = [late.length > 0 && { k: 'Late', v: late.length, tone: 'down' }, { k: 'Next 30 days', v: month.length }, pay > 0 && { k: 'To pay', v: money(pay) }, get > 0 && { k: 'Coming in', v: money(get), tone: 'up' }].filter(Boolean)
  const tabs = [['main', 'Coming up', items.length || null, CalendarClock], ['calendar', 'Calendar', null, CalendarDays], missing.length > 0 && ['dates', 'Dates to add', missing.length, CalendarPlus]].filter(Boolean), cur = tab === 'dates' && !missing.length ? 'main' : tab

  return (
    <div className="mf-page rm">
      <AskDone done={sp.get('done')} items={everyone} act={act} clear={() => setSp({ done: null })} mt={mt} />
      {items.length > 0 && <div className="mf-card rm-sum n">{facts.map((f) => <p key={f.k}>{f.k}<b className={f.tone || ''}>{f.v}</b></p>)}</div>}
      {missing.length > 0 && cur !== 'dates' && <button type="button" className="rm-miss" onClick={() => setSp({ tab: 'dates' })}><CalendarPlus /><span><b>{missing.length} date{missing.length === 1 ? ' is' : 's are'} missing.</b> Add {missing.length === 1 ? 'it' : 'them'} once, and the reminder comes by itself.</span><ChevronRight /></button>}
      {items.length > 0 && <PushCard slim />}
      <Tabs items={tabs} cur={cur} onPick={(k) => setSp({ tab: k === 'main' ? null : k })} actions={[{ icon: Plus, label: 'Add reminder', onClick: () => setModal({ add: '' }) }]} />
      <div className="mf-tabbody">
        {cur === 'main' && (items.length === 0 ? (
          <div className="mf-card rm-none"><Bell /><b>No dates yet{member ? ` for ${mv(member.memberName, 'name')}` : ''}</b><span>Policies, loans and deposits bring their dates here by themselves. You can also add your own.</span><button type="button" onClick={() => setModal({ add: '' })}><Plus />Add reminder</button></div>
        ) : GROUPS.map(([title, f]) => {
          const list = items.filter(f), shown = title === 'Later' && !all ? list.slice(0, 8) : list
          return list.length > 0 && (
            <section key={title} className="rm-g"><h3 className={title === 'Late' ? 'down' : ''}>{title}<em>{list.length}</em></h3>
              <div className="mf-card rm-l">{shown.map((r) => <Row key={r.id} r={r} act={act(r)} mail={() => mail(r)} open={() => open(r)} mv={mv} mt={mt} money={money} />)}
                {shown.length < list.length && <button type="button" className="rm-more" onClick={() => setAll(true)}>Show {list.length - shown.length} more</button>}</div>
            </section>
          )
        }))}
        {cur === 'main' && items.length > 0 && <p className="rm-how"><Mail /><span><b>Emails and notifications:</b> when its notice starts (30 days before a yearly date), 7 days before, the day before and on the day. Not marked as paid or done: it asks 4 more times, up to 24 days late. Then it stays here only. An EMI or a monthly premium: once, 3 days before.</span></p>}
        {cur === 'calendar' && <ReminderCalendar items={items} colorOf={(r) => (KIND[r.kind] || KIND.own)[1]} mt={mt} money={money} open={open} onAdd={(d) => setModal({ add: d })} />}
        {cur === 'dates' && <div className="mf-card rm-l">{missing.map((m) => <Ask key={m.id} m={m} mv={mv} mt={mt} save={(v) => run(() => putDate(m, v, { updateInsurance, updateLiability, updateOtherInvestment }), 'Saved. The reminder is on')} />)}</div>}
      </div>
      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.edit ? 'Edit Reminder' : 'Add Reminder'}>
        <ReminderForm key={modal?.edit?.reminderId || modal?.add || 'new'} initial={modal?.edit} on={modal?.add} onSave={save} onDelete={modal?.edit ? remove : undefined} onCancel={() => setModal(null)} />
      </Modal>
    </div>
  )
}

/** a missing date, saved where it belongs: the loan, the policy or the investment, the rest of it as it is */
function putDate({ kind, ref }, v, d) {
  if (kind === 'emi') return d.updateLiability(ref.liabilityId, { ...ref, familyMember: ref.familyMemberId, dynamicFields: { ...dynOf(ref), emiDay: Number(v) } })
  if (kind === 'premium') return d.updateInsurance(ref.policyId, policyRecord(ref, { dynamicFields: { renewalDate: v } }))
  return d.updateOtherInvestment(ref.investmentId, { ...ref, familyMember: ref.familyMemberId, dynamicFields: { ...dynOf(ref), [kind === 'ppf' ? 'openedOn' : 'maturityDate']: v } })
}

function Row({ r, act, mail, open, mv, mt, money }) {
  const [I, color] = KIND[r.kind] || KIND.own, near = r.days <= Math.max(7, r.notice)
  const sub = [r.whoName && mv(first(r.whoName), 'name'), r.sub && mt(r.sub), r.every > 0 && r.when].filter(Boolean).join(' · ')
  return (
    <div className={`rm-r${r.days < 0 ? ' late' : ''}`}>
      <i style={{ '--c': color }}><I /></i>
      <div className="rm-t" role="button" tabIndex={0} title={r.kind === 'own' ? 'Change it' : 'Open it'} onClick={open} onKeyDown={(e) => { if (e.key === 'Enter') open() }}><b>{mt(r.title)}</b>{sub && <small>{sub}</small>}</div>
      <div className="rm-d n"><b>{r.days > 300 || r.date.getFullYear() !== new Date().getFullYear() ? dmy(r.date) : dm(r.date)}</b><small className={r.days < 0 ? 'down' : r.days <= 7 ? 'amb' : ''}>{rel(r.days)}</small></div>
      <div className={`rm-a n${r.flow === 'in' ? ' up' : ''}`}>{r.amount > 0 ? money(r.amount) : ''}</div>
      <div className="rm-b">
        {act && near ? <button type="button" className="ok" onClick={act[1]}><Check />{act[0]}</button> : <button type="button" className="go" onClick={open}>{r.kind === 'own' ? <><Pencil />Edit</> : <>Open<ChevronRight /></>}</button>}
        <button type="button" className={`ml${r.mail ? ' on' : ''}`} aria-pressed={r.mail} onClick={mail} title={r.mail ? 'Emails are on. Tap to switch them off' : 'Emails are off. Tap to switch them on'} aria-label={r.mail ? 'Emails on' : 'Emails off'}>{r.mail ? <Bell /> : <BellOff />}</button>
      </div>
    </div>
  )
}

const DAYS = Array.from({ length: 31 }, (_, k) => ({ value: String(k + 1), label: String(k + 1) }))
function Ask({ m, mt, save }) {
  const [v, setV] = useState(''), [I, color] = KIND[m.kind === 'ppf' ? 'maturity' : m.kind] || KIND.own
  return (
    <div className="rm-r ask">
      <i style={{ '--c': color }}><I /></i>
      <div className="rm-t"><b>{mt(m.title)}</b>{m.sub && <small>{mt(m.sub)}</small>}</div>
      <label><span>{m.ask}</span>{m.kind === 'emi' ? <FormSelect value={v} onChange={setV} options={DAYS} placeholder="Day" /> : <FormDateInput value={v} onChange={setV} maxDate={m.kind === 'ppf' ? undefined : null} />}</label>
      <button type="button" className="ok" disabled={!v} onClick={() => save(v)}>Save</button>
    </div>
  )
}
