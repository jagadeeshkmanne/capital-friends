// Family & accounts › Insurance: life cover, health cover and the premium for a year on top, then one card per policy.
// Cover, who is insured, the policy number to copy and the premium; the nominee and notes under "More details".
import { useState } from 'react'
import { House, Car, Plane, HeartPulse, Shield, ShieldCheck, ShieldPlus, LifeBuoy, ChevronRight } from 'lucide-react'
import { formatINR } from '../../data/familyData'
import { useData } from '../../context/DataContext'
import { useMask } from '../../context/MaskContext'
import Modal from '../../components/Modal'
import InsuranceForm from '../../components/forms/InsuranceForm'
import PageLoading from '../../components/PageLoading'
import { AccountCard, AccountsEmpty, Count, Stats, TabBar } from './AccountCard'
import { exactINR, premiumText, useEditLink, useEditor, yearlyPremium } from './accountKit'
import InsuranceEmergency from './InsuranceEmergency'
import { emergencyOf, fromOffice } from '../../data/insuranceEmergency'

// each policy type's picture and colour
const TYPES = { 'Term Life': [Shield, '#22d3ee'], 'Life Insurance': [Shield, '#22d3ee'], Health: [HeartPulse, '#f472b6'], Motor: [Car, '#fbbf24'],
  'Home Insurance': [House, '#fb923c'], Travel: [Plane, '#60a5fa'], 'Personal Accident': [ShieldPlus, '#a78bfa'] }
const LIFE = ['Term Life', 'Life Insurance']

export default function InsurancePage({ list, member }) {
  const { addInsurance, updateInsurance, deleteInsurance, members, insurancePolicies } = useData()
  const { mv } = useMask()
  const ed = useEditor({ add: addInsurance, update: updateInsurance, remove: deleteInsurance, id: 'policyId', noun: 'insurance policy', short: 'Policy' })
  useEditLink(insurancePolicies, 'policyId', ed.edit)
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
        <TabBar addLabel="Add policy" onAdd={ed.add}><Count n={list.length} one="policy" many="policies" /></TabBar>
        <div className="ac-grid">
          {list.map((p) => {
            const [Icon, colour] = TYPES[p.policyType] || [ShieldCheck, '#94a3b8']
            const off = p.status && p.status !== 'Active'   // expired or lapsed: say so in place of the type
            return (
              <AccountCard key={p.policyId} badge={{ icon: Icon, color: colour }} title={p.policyName || p.policyType} onEdit={() => ed.edit(p)}
                sub={[p.company, off && p.policyType, fromOffice(p) && 'From office'].filter(Boolean).join(' · ')}
                chip={off ? { text: p.status, color: '#fbbf24' } : p.policyType ? { text: p.policyType, color: colour } : null}
                fields={[
                  { label: 'Cover', value: Number(p.sumAssured) > 0 ? formatINR(Number(p.sumAssured)) : null, tone: 'big' },
                  !member && { label: 'Insured', value: mv(p.insuredMember, 'name') },
                  { label: 'Policy no.', value: mv(p.policyNumber, 'policy'), copy: p.policyNumber },
                  { label: 'Premium', value: premiumText(p) },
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
      {sos && <InsuranceEmergency policy={sos} nominee={sos.nominee ? nameOf(sos.nominee) : ''} holder={holder} onEdit={() => { const p = sos; setSos(null); ed.edit(p) }} />}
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
