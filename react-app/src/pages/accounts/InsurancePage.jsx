// Family & accounts › Insurance: life cover, health cover and the premium for a year on top; what is due, a quick question about
// an older policy and which health cover to use first (InsuranceHelp.jsx); then one card per policy.
// Cover, who is insured, the policy number to copy and the premium; the nominee and notes under "More details".
import { useState } from 'react'
import { House, Car, Plane, HeartPulse, Shield, ShieldCheck, ShieldPlus, LifeBuoy, ChevronRight } from 'lucide-react'
import { formatINR } from '../../data/familyData'
import { useData } from '../../context/DataContext'
import { useMask } from '../../context/MaskContext'
import { useToast } from '../../context/ToastContext'
import Modal from '../../components/Modal'
import InsuranceForm from '../../components/forms/InsuranceForm'
import PageLoading from '../../components/PageLoading'
import { AccountCard, AccountsEmpty, Count, Stats, TabBar } from './AccountCard'
import { exactINR, premiumText, useEditLink, useEditor, yearlyPremium } from './accountKit'
import InsuranceEmergency from './InsuranceEmergency'
import { emergencyOf, fromOffice, isHealth, isLife } from '../../data/insuranceEmergency'
import { coversOf, deductibleOf, dueOf, healthKind, healthOrder, paidUp, payTerm, premiumsLeft, renewed, HEALTH_KINDS } from '../../utils/insurance'
import { policyRecord } from '../../utils/policyRecord'
import { DueSoon, QuickAsk, UseOrder } from './InsuranceHelp'
import { dayOf, daysSay, endField } from './insuranceWords'

// each policy type's picture and colour
const TYPES = { 'Term Life': [Shield, '#22d3ee'], 'Life Insurance': [Shield, '#22d3ee'], Health: [HeartPulse, '#f472b6'], Motor: [Car, '#fbbf24'],
  'Home Insurance': [House, '#fb923c'], Travel: [Plane, '#60a5fa'], 'Personal Accident': [ShieldPlus, '#a78bfa'] }
const LIFE = ['Term Life', 'Life Insurance']

export default function InsurancePage({ list, member }) {
  const { addInsurance, updateInsurance, deleteInsurance, members, activeMembers, insurancePolicies } = useData()
  const { showToast, showBlockUI, hideBlockUI } = useToast()
  const { mv } = useMask()
  const ed = useEditor({ add: addInsurance, update: updateInsurance, remove: deleteInsurance, id: 'policyId', noun: 'insurance policy', short: 'Policy' })
  useEditLink(insurancePolicies, 'policyId', ed.edit)
  useEditLink(insurancePolicies, 'policyId', (p) => ed.edit({ ...p, dynamicFields: renewed(p) }), 'renew')   // Renewed, on the Reminders page: the new year filled in
  const rows = list || []
  // the totals: cover in force only (a Lapsed or Expired policy is listed, with its status, but pays nothing)
  const inForce = rows.filter((p) => (p.status || 'Active') === 'Active')
  const cover = (types) => inForce.filter((p) => types.includes(p.policyType)).reduce((s, p) => s + (Number(p.sumAssured) || 0), 0)
  const life = cover(LIFE), health = cover(['Health'])
  const premium = inForce.reduce((s, p) => s + yearlyPremium(p), 0)
  // the nominee is kept as a member's ID (older policies may have a name)
  const nameOf = (id) => (members || []).find((m) => m.memberId === id)?.memberName || id
  const holder = (members || []).find((m) => m.relationship === 'Self')?.memberName || ''
  const [sos, setSos] = useState(null)   // the policy whose "In an emergency" page is open
  // whom a policy covers, by name; the family (or the member picked on top) for the order of the health covers
  const covered = (p, short) => { const l = coversOf(p).map((id) => (members || []).find((m) => m.memberId === id)?.memberName).filter(Boolean); return (short && l.length > 1 ? l.map((n) => n.trim().split(/\s+/)[0]) : l).join(', ') || p.insuredMember }
  const family = activeMembers || [], people = member ? family.filter((m) => m.memberId === member.memberId) : family
  // one detail of a policy, saved with the rest as it is
  async function put(p, change, say) {
    showBlockUI('Saving...')
    try { await updateInsurance(p.policyId, policyRecord(p, change)); showToast(say) } catch (err) { showToast(err.message || 'Could not save', 'error') } finally { hideBlockUI() }
  }
  const paid = (p) => { const next = renewed(p), d = dueOf({ ...p, dynamicFields: next }); return put(p, { dynamicFields: next }, d ? `Next premium: ${dayOf(d.date)}` : 'Saved. That was the last premium') }

  return (<>
    <section id="ac-panel" className="ac-panel" role="tabpanel" aria-labelledby="ac-tab-insurance">
      {!list ? <PageLoading title="Loading insurance" /> : list.length === 0 ? (
        <AccountsEmpty kind="insurance" title={member ? `No policies for ${mv(member.memberName, 'name')}` : 'No policies yet'}
          text="Add term life and health cover, so the family knows what is covered and whom to call." addLabel="Add policy" onAdd={ed.add} />
      ) : (<>
        <Stats items={[
          { label: 'Life cover', value: life ? formatINR(life) : null, empty: 'None' },
          { label: 'Health cover', value: health ? formatINR(health) : null, empty: 'None' },
          { label: 'Premium', value: premium ? exactINR(premium) : null, unit: '/yr' },   // every policy's premium, counted for a year
        ]} />
        <p className="ac-guide">Guide: term life 10 to 15 times yearly income · health ₹50 L to ₹1 Cr for the family</p>
        <DueSoon list={list} onEdit={ed.edit} onPaid={paid} onRenewed={(p) => ed.edit({ ...p, dynamicFields: renewed(p) })} />
        <QuickAsk list={list} people={family} onSave={(p, change) => put(p, change, 'Saved')} />
        <UseOrder list={list} people={people} all={family} onAdd={ed.add} />
        <TabBar addLabel="Add policy" onAdd={ed.add}><Count n={list.length} one="policy" many="policies" /></TabBar>
        <div className="ac-grid">
          {list.map((p) => {
            const [Icon, colour] = TYPES[p.policyType] || [ShieldCheck, '#94a3b8']
            const off = p.status && p.status !== 'Active'   // expired or lapsed: say so in place of the type
            const kind = isHealth(p.policyType) ? healthKind(p) : 'base', due = off ? null : dueOf(p), life = isLife(p.policyType), who = covered(p, true), end = endField(p), term = payTerm(p), left = premiumsLeft(p)
            return (
              <AccountCard key={p.policyId} badge={{ icon: Icon, color: colour }} title={p.policyName || p.policyType} onEdit={() => ed.edit(p)}
                sub={[p.company, off && p.policyType, fromOffice(p) && 'From office'].filter(Boolean).join(' · ')}
                chip={off ? { text: p.status, color: '#fbbf24' } : p.policyType ? { text: kind === 'base' ? p.policyType : HEALTH_KINDS[kind][0], color: kind === 'base' ? colour : '#a78bfa' } : null}
                fields={[
                  { label: 'Cover', value: Number(p.sumAssured) > 0 ? formatINR(Number(p.sumAssured)) : null, tone: 'big', note: deductibleOf(p) > 0 && `above ${formatINR(deductibleOf(p)).replace('.00', '')}` },
                  (!member || coversOf(p).length > 1) && { label: 'Insured', value: mv(who, 'name') },
                  { label: 'Policy no.', value: mv(p.policyNumber, 'policy'), copy: p.policyNumber },
                  { label: 'Premium', value: premiumText(p), note: term && (paidUp(p) ? `all ${term.years} years paid` : left > 0 && `${left} left · last ${dayOf(term.last)}`) },
                  !(life && p.premiumFrequency === 'One time') && !fromOffice(p) && { label: life ? 'Next premium' : 'Valid until', value: due ? dayOf(due.date) : paidUp(p) ? 'None, all paid' : null, note: due && (due.once && due.days < 0 ? 'ended' : daysSay(due.days)), tone: due && !due.once && (due.late || due.days <= 7 ? 'bad' : due.days <= 45 ? 'amb' : undefined) },
                  life && (end || { label: /term/i.test(p.policyType) ? 'Cover ends' : 'Matures', value: null }),
                ]}
                more={[
                  { label: 'Nominee', value: p.nominee ? mv(nameOf(p.nominee), 'name') : null },
                  p.notes && { label: 'Notes', value: p.notes, wide: true },
                ]}
                foot={<SosBar p={p} onOpen={() => setSos(p)} />} />
            )
          })}
        </div>
      </>)}
    </section>
    <Modal open={!!sos} onClose={() => setSos(null)} title={sos ? `In an emergency · ${sos.policyName || sos.policyType}` : ''}>
      {sos && <InsuranceEmergency policy={sos} covered={covered(sos)} order={isHealth(sos.policyType) ? healthOrder(insurancePolicies, coversOf(sos)[0]) : null} nominee={sos.nominee ? nameOf(sos.nominee) : ''} holder={holder} onEdit={() => { const p = sos; setSos(null); ed.edit(p) }} />}
    </Modal>
    <Modal open={ed.open} onClose={ed.close} title={ed.editing ? 'Edit Insurance Policy' : 'Add Insurance Policy'} wide>
      <InsuranceForm key={ed.editing?.policyId || 'new'} initial={ed.editing || undefined} onSave={ed.save} onDelete={ed.editing ? ed.deactivate : undefined} onCancel={ed.close} />
    </Modal>
  </>)
}

/** the bar at the foot of a policy card: who to call, or a nudge to add it */
function SosBar({ p, onOpen }) {
  const { mv } = useMask()
  const e = emergencyOf(p)
  // the number always shows in full; a long name gives way
  const num = e.agentPhone ? mv(e.agentPhone, 'mobile') : e.helpline ? mv(e.helpline, 'mobile') : ''
  const nm = e.agentPhone ? (e.agentName ? mv(e.agentName, 'name') : 'Agent') : 'Helpline'
  return (
    <button type="button" className="ac-sos" onClick={onOpen}>
      <LifeBuoy /><b>In an emergency</b>
      {num ? <span className="who"><i>{nm} ·</i><em>{num}</em></span> : <span className="add">Add who to call</span>}
      <ChevronRight />
    </button>
  )
}
