// "Action required" (the Safety plan's first tab): the goals, the emergency fund, retirement and the Safety plan read
// everything from the other pages; this table asks only for what is missing there (utils/planChecks.js), grouped by the
// hard day it is for: what is needed, why it matters, and the answer. Most answers are given right in the table and saved
// on that page's own record (a premium on its policy in Insurance); the rest open the record's form. What no page keeps (a
// loan's own cover, a PPF's branch, Google's Inactive Account Manager) is saved with the plan; what is too private to
// write down (where gold or the property papers are) is never asked: only that the family knows.
// One slim amber line at the top of each page under Family (and Other Investments) says how many are left; tapping it
// opens the tab.
import { KIND_PATHS } from '../utils/otherKinds'
import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { ChevronRight, CircleAlert, ExternalLink, HeartPulse, Briefcase, ShieldCheck, FolderOpen, Calculator, Check, Plus, Upload, Users, HandCoins, Target,
  CreditCard, Gem, ShieldPlus } from 'lucide-react'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { useMask } from '../context/MaskContext'
import { useMaskText } from '../hooks/useMaskText'
import { usePlanChecks } from '../hooks/usePlanChecks'
import { AREAS, GROUP_ORDER, progressOf } from '../utils/planChecks'
import { readSafety, safetyValue, SAFETY_KEY } from '../utils/safetyPlan'
import { policyRecord } from '../utils/policyRecord'
import { afterClose } from '../utils/backClose'
import './keep-up-to-date.css'

// the hard day each group is for, and why it matters, in a line
const GROUPS = {
  hosp: ['If someone is in hospital', 'So the family knows the cover and the number to call', HeartPulse, 'ro'],
  inc: ['If an income stops', 'So the plan can say how long the money lasts', Briefcase, 'am'],
  term: ['If someone passes away', 'So the family gets the cover money and knows what to do with it', ShieldCheck, 'em'],
  find: ['So the family can find everything', 'Where each thing is, whom to call, and the papers to claim it', FolderOpen, 'bl'],
  numbers: ['Keep the numbers right', 'So every amount in the plan is today’s', Calculator, 'vi'],
}
// the page each answer is kept on, with the side menu's icon for it
const PAGE = {
  family: ['Members & accounts', Users, '#a78bfa'], budget: ['Income & expenses', HandCoins, '#fbbf24'], goals: ['Goals', Target, '#f472b6'],
  loans: ['Loans', CreditCard, '#fb7185'], insurance: ['Insurance', ShieldCheck, '#22d3ee'], other: ['Other investments', Gem, '#2dd4bf'],
  safety: ['Safety plan', ShieldPlus, '#34d399'], docs: ['Documents', FolderOpen, '#60a5fa'],
}
const pageOf = (it) => PAGE[it.area === 'safety' && it.tab === 'docs' && !it.fix ? 'docs' : it.area] || PAGE.safety
// the button's one word: "Open goals" → Open, "Add policy" → Add, "See the plan" → Open
const word = (act) => (/^see\b/i.test(act || '') ? 'Open' : String(act || 'Open').split(' ')[0])
const FREQ = [['Annual', 'a year'], ['Monthly', 'a month'], ['Quarterly', 'a quarter'], ['Half-Yearly', 'every 6 months']]
const COVER = [['yes', 'Yes'], ['no', 'No'], ['unsure', 'Not sure']]

/** the ring: how much of the plan is in (small: the one in the bar on every page) */
export function Ring({ pct, small = false }) {
  const r = 22, c = 2 * Math.PI * r
  return (
    <span className={`fl-ring${small ? ' sm' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 52 52"><circle cx="26" cy="26" r={r} className="t" /><circle cx="26" cy="26" r={r} className="v" strokeDasharray={`${(c * pct) / 100} ${c}`} /></svg>
      <b>{pct}%</b>
    </span>
  )
}

/** The open items by group, as a table, each answered here or opened where it is changed. onTab(tab, item): a Safety
 *  plan tab (else that page opens). onDone: called when an item opens something else (the list closes). */
/** where an item's button goes: a Safety plan tab (onTab), a page, or a site */
function useGo(onTab, onDone) {
  const navigate = useNavigate()
  return (it, target = it) => {
    if (target.href) { window.open(target.href, '_blank', 'noopener'); return }
    onDone?.()
    // after the list's dialog has closed (on a phone it holds a Back step of its own), so one Back returns here
    if (target.tab && onTab) { afterClose(() => onTab(target.tab, it)); return }
    const to = target.tab ? `/accounts/safety?tab=${target.tab}${it.who ? `&who=${encodeURIComponent(it.who)}` : ''}` : target.to || AREAS[it.area]?.to || '/dashboard'
    // on its own page already: the same page with the record's form open, no second history step
    const here = to.split('?')[0] === window.location.pathname
    afterClose(() => navigate(to, { replace: here }))
  }
}

/** A Safety plan tab's own items (Hospital, Income stops, Term cover, Money, Documents), on top of it: the same rows as
 *  Action required, answered right there or opened where they are changed. */
export function FinishRows({ items, onTab }) {
  const go = useGo(onTab)
  const mt = useMaskText()
  if (!items?.length) return null
  return (
    <div className="fl fl-here">
      <div className="fl-t" role="table" aria-label="To add here">
        <div className="fl-gh" role="row"><span className="fl-gi am"><CircleAlert /></span><b>To add here</b><em>{items.length} to add</em></div>
        {items.map((it) => <Item key={it.key} it={it} mt={mt} go={go} />)}
      </div>
    </div>
  )
}

export function FinishList({ items, done = [], onTab, onDone }) {
  const go = useGo(onTab, onDone)
  const mt = useMaskText()
  const { pct, labels } = progressOf(items, done)
  const groups = GROUP_ORDER.map((g) => [g, items.filter((it) => (it.group || 'numbers') === g)]).filter(([, l]) => l.length)
  return (
    <div className="fl">
      <div className={`fl-top${items.length ? '' : ' ok'}`}>
        <Ring pct={pct} />
        <div className="fl-tt">
          <b>{items.length ? `Your family is ${pct}% protected` : 'Your family is fully protected'}</b>
          <small>{items.length ? `${items.length} ${items.length === 1 ? 'thing' : 'things'} only you can add, so they never have to search or guess.`
            : 'Every step is written down for them. The app asks again when something changes, and every 6 months for your income and expenses.'}</small>
        </div>
      </div>
      {groups.length > 0 && (
        <div className="fl-t" role="table" aria-label="Action required">
          <div className="fl-th" role="row"><span role="columnheader">What’s needed</span><span role="columnheader">Saved in</span><span /></div>
          {groups.map(([g, list]) => {
            const [title, sub, Icon, tone] = GROUPS[g]
            return (
              <div key={g} className="fl-g" role="rowgroup">
                <div className="fl-gh" role="row" title={sub}><span className={`fl-gi ${tone}`}><Icon /></span><b>{title}</b><em>{list.length} to add</em></div>
                {list.map((it) => <Item key={it.key} it={it} mt={mt} go={go} />)}
              </div>
            )
          })}
        </div>
      )}
      {labels.length > 0 && <p className="fl-done"><Check />Already in: {labels.join(', ')}.</p>}
      <p className="fl-ft">What you add here goes into your own Google Sheet. Your family sees only the steps.</p>
    </div>
  )
}

/** one item: what is missing, why, and the answer (or the button that opens where it is changed) */
function Item({ it, mt, go }) {
  const { settings, updateSettings, insurancePolicies, updateInsurance, activeMembers } = useData()
  const { showToast, showBlockUI, hideBlockUI } = useToast()
  const { mv } = useMask()
  const [v, setV] = useState('')
  const [freq, setFreq] = useState('Annual')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const people = (activeMembers || []).filter((x) => x && x.status !== 'Inactive')

  async function run(fn) {
    setBusy(true); showBlockUI('Saving...')
    try { await fn(); showToast('Saved') } catch (err) { showToast(err.message || 'Could not save', 'error') } finally { hideBlockUI(); setBusy(false) }
  }
  // what no page keeps: saved with the plan (Settings › SafetyPlan)
  const plan = (change) => run(async () => { const s = readSafety(settings); change(s); await updateSettings({ [SAFETY_KEY]: safetyValue(s) }) })
  // a policy's detail: saved on the policy in Insurance, the rest of it as it is
  const policy = (change) => run(async () => {
    const p = (insurancePolicies || []).find((x) => x.policyId === it.id)
    if (!p) throw new Error('That policy is no longer in Insurance')
    await updateInsurance(it.id, policyRecord(p, change))
  })

  // like the Documents tab: one button per row. What is answered right here opens under the row (the choices, or a box
  // and Save); everything else opens the page where it is kept.
  const btn = (label, onClick, cls = 'pri', key) => <button key={key} type="button" className={`fl-b${cls ? ` ${cls}` : ''}`} disabled={busy} onClick={onClick}>{label}</button>
  const save = (ok, onClick) => <button type="button" className="fl-b pri" disabled={busy || !ok} onClick={onClick}>Save</button>
  const toggle = (label) => btn(open ? 'Close' : label, () => { setOpen(!open); setV('') }, open ? '' : 'pri')
  const knows = () => plan((s) => { s.knows = { ...s.knows, [it.id]: 'yes' } })
  const where = () => plan((s) => { s.where = { ...s.where, [it.id]: v.trim() } })
  let main, panel = null
  if (it.fix === 'cover') {
    main = toggle('Answer')
    panel = <span className="fl-seg" role="group" aria-label={mt(it.title)}>{COVER.map(([k, l]) => btn(l, () => plan((s) => { s.loans = { ...s.loans, [it.id]: { ...(s.loans[it.id] || {}), cover: k } } }), '', k))}</span>
  } else if (it.fix === 'knows') {
    main = btn(<><Check />They know</>, knows)
  } else if (it.fix === 'iam') {
    main = toggle('Set up')
    panel = <>{btn(<>Open Google’s page<ExternalLink /></>, () => go(it), '')}{btn('I have set it up', () => plan((s) => { s.iam = 'yes' }))}</>
  } else if (it.fix === 'where') {
    const bank = /bank/i.test(it.ask || '')
    main = toggle(<><Plus />Add</>)
    panel = <><input className="kd-in" value={v} onChange={(e) => setV(e.target.value)} aria-label={mt(it.title)} autoFocus
      placeholder={bank ? 'e.g., SBI, Kondapur branch' : 'e.g., Bank locker, SBI Kondapur'}
      onKeyDown={(e) => { if (e.key === 'Enter' && v.trim()) where() }} />
      {save(v.trim(), where)}{btn('My family knows', knows, '')}</>
  } else if (it.fix === 'premium') {
    main = toggle(<><Plus />Add</>)
    panel = <><span className="fl-amt"><i>₹</i><input className="kd-in" inputMode="numeric" value={v} onChange={(e) => setV(e.target.value.replace(/[^\d]/g, ''))} aria-label="Premium" placeholder="amount" autoFocus /></span>
      <select className="kd-in fl-sel" value={freq} onChange={(e) => setFreq(e.target.value)} aria-label="How often">{FREQ.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      {save(Number(v) > 0, () => policy({ premium: Number(v), premiumFrequency: freq }))}
      {btn('No premium to pay', () => plan((s) => { s.pol = { ...s.pol, [it.id]: { ...(s.pol?.[it.id] || {}), free: 'yes' } } }), '')}</>
  } else if (it.fix === 'helpline') {
    main = toggle(<><Plus />Add</>)
    panel = <><input className="kd-in" type="tel" value={v} onChange={(e) => setV(e.target.value)} aria-label="Claim helpline" placeholder="e.g., 1800 266 9777" autoFocus />
      {save(v.trim().replace(/\D/g, '').length >= 6, () => policy({ dynamicFields: { helpline: v.trim() } }))}</>
  } else if (it.fix === 'nominee' || it.fix === 'whose') {
    main = toggle(<><Plus />Add</>)
    panel = <><select className="kd-in fl-sel" value={v} onChange={(e) => setV(e.target.value)} aria-label={mt(it.title)} autoFocus>
      <option value="">{it.fix === 'nominee' ? 'Pick the nominee' : 'Pick the person'}</option>{people.map((x) => <option key={x.memberId} value={x.memberId}>{mv(x.memberName, 'name')}</option>)}</select>
      {save(!!v, () => policy(it.fix === 'nominee' ? { nominee: v } : { memberId: v, insuredMember: people.find((x) => x.memberId === v)?.memberName || '' }))}</>
  } else if (it.fix === 'zero') {
    main = toggle(<><Plus />Add</>)
    panel = <>{btn(<>Add the rate<ChevronRight /></>, () => go(it))}
      {btn('It has no interest (0%)', () => plan((s) => { s.loans = { ...s.loans, [it.id]: { ...(s.loans[it.id] || {}), zero: 'yes' } } }), '')}</>
  } else {
    const w = word(it.act)
    main = btn(<>{w === 'Upload' ? <Upload /> : w === 'Add' ? <Plus /> : null}{w}</>, () => go(it))
  }
  const [page, PageIcon, color] = pageOf(it)
  return (
    <div className={`fl-it${open && panel ? ' open' : ''}`} role="row">
      <div className="fl-tx" role="cell"><b>{mt(it.title)}</b>{it.detail && <small>{mt(it.detail)}.</small>}</div>
      <div className="fl-pg" role="cell"><span className="fl-pl"><PageIcon style={{ color }} />{page}</span></div>
      <div className="fl-act" role="cell">{main}</div>
      {open && panel && <div className="fl-pn" role="cell">{panel}</div>}
    </div>
  )
}

// the page each part of the app is on, to say how many items are on the page open now
const AREA_AT = [['/accounts/family', 'family'], ['/accounts/bank', 'family'], ['/accounts/investment', 'family'], ['/accounts/budget', 'budget'],
  ['/accounts/loans', 'loans'], ['/accounts/insurance', 'insurance'], ['/investments/all', 'other'], ['/investments/other', 'other'], ...KIND_PATHS.map((p) => [p, 'other']), ['/goals', 'goals']]

/** the slim line on top of every page (not on the Safety plan, which holds the list itself) */
export default function KeepUpToDate() {
  const { items, done, ready } = usePlanChecks()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // the Safety plan page has its own list, and Home its Safety plan tile; a report is for reading
  if (!ready || !items.length || pathname.startsWith('/accounts/safety') || pathname === '/dashboard' || pathname.startsWith('/reports') || pathname === '/ask' || pathname === '/accounts/import-statement') return null
  const here = AREA_AT.find(([p]) => pathname === p || pathname.startsWith(`${p}/`))?.[1]
  const mine = here ? items.filter((it) => it.area === here).length : 0
  const { pct } = progressOf(items, done)
  return (<>
    <button type="button" className="kd" onClick={() => navigate('/accounts/safety?tab=act')}>
      <Ring pct={pct} small />
      <span className="kd-t"><b>Your family is {pct}% protected</b>
        <small><em>{items.length} {items.length === 1 ? 'thing' : 'things'} only you can add</em><span className="kd-more">, so they never have to search or guess</span>{mine ? ` · ${mine} on this page` : ''}</small></span>
      <span className="kd-see"><span className="kd-see-t">Protect them</span><ChevronRight /></span>
    </button>
  </>)
}
