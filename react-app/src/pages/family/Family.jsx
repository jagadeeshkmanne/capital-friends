// Family & accounts › Family: one card per person. PAN, Aadhaar, mobile and email to copy, date of birth, and under
// "More details" the email reports setting and any extra details added in the form. Removing someone who still has
// money asks what happens to it (move it to another member, or keep it under Former members).
import { useState } from 'react'
import { UserRoundX } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useMask } from '../../context/MaskContext'
import Modal from '../../components/Modal'
import MemberForm from '../../components/forms/MemberForm'
import PageLoading from '../../components/PageLoading'
import { AccountCard, AccountsEmpty, Count, Email, TabBar } from '../accounts/AccountCard'
import { dateText, personColour, useEditLink, useEditor } from '../accounts/accountKit'
import RemoveMemberDialog from '../../components/RemoveMemberDialog'
import { memberHoldings } from '../../utils/memberHoldings'
import { formatINR } from '../../data/familyData'

// the member form keeps the date of birth among the extra details under one of these names
const DOB_KEYS = ['dob', 'date of birth', 'dateofbirth', 'birthday', 'birth date', 'date_of_birth']
const isDob = (key) => DOB_KEYS.includes(String(key).toLowerCase().trim())

// Aadhaar in groups of four (1234 5678 9012); copied without the spaces
const aadhaarText = (a) => { const d = String(a || '').replace(/\s+/g, ''); return /^\d{12}$/.test(d) ? `${d.slice(0, 4)} ${d.slice(4, 8)} ${d.slice(8)}` : a }
const aadhaarCopy = (a) => (/^[\d\s]+$/.test(a || '') ? String(a).replace(/\s+/g, '') : a)
// the sheet keeps the email reports choice as Yes / No (the form as true / false)
const emailOn = (v) => v === true || /^(yes|true)$/i.test(String(v ?? '').trim())

export default function Family({ list }) {
  const data = useData()
  const { addMember, updateMember, deleteMember, members } = data
  const [removing, setRemoving] = useState(null)   // { member, moveOnly }: what happens to their money
  const { mv, masked } = useMask()
  const ed = useEditor({
    add: addMember, update: updateMember, remove: deleteMember, id: 'memberId', noun: 'member', short: 'Member',
    addedToast: (res) => (res?.inviteWarning ? [`Member added. The sheet was not shared with this email: ${res.inviteWarning}`, 'warning', 6000] : null),
  })
  useEditLink(members, 'memberId', ed.edit)
  // removing someone: with nothing in the app, the usual question; with money, policies or goals, what happens to them
  const remove = () => {
    const m = ed.editing
    if (!memberHoldings(m.memberId, data).groups.length) return ed.deactivate()
    ed.close()
    setRemoving({ member: m })
  }
  // former members whose money is still in the app (kept as theirs): moved from here when the family wants
  const former = (members || []).filter((m) => m.status === 'Inactive').map((m) => ({ m, h: memberHoldings(m.memberId, data) })).filter((x) => x.h.count > 0)

  return (<>
    <section id="ac-panel" className="ac-panel" role="tabpanel" aria-labelledby="ac-tab-family">
      {!list ? <PageLoading title="Loading family" /> : list.length === 0 ? (
        <AccountsEmpty kind="family" title="No family members yet" text="Add yourself first, then your spouse, kids or parents." addLabel="Add member" onAdd={ed.add} />
      ) : (<>
        <TabBar addLabel="Add member" onAdd={ed.add}><Count n={list.length} one="member" many="members" /></TabBar>
        <div className="ac-grid">
          {list.map((m, i) => {
            const extra = Object.entries(m.dynamicFields || {})
            const dob = extra.find(([k]) => isDob(k))?.[1]
            const pan = m.pan ? String(m.pan).toUpperCase() : ''
            return (
              <AccountCard key={m.memberId} badge={{ text: String(m.memberName || '?').charAt(0).toUpperCase(), color: personColour(i) }}
                title={mv(m.memberName, 'name')} sub={m.relationship} onEdit={() => ed.edit(m)}
                fields={[
                  { label: 'PAN', value: mv(pan, 'pan'), copy: pan },
                  { label: 'Aadhaar', value: mv(aadhaarText(m.aadhar), 'aadhaar'), copy: aadhaarCopy(m.aadhar) },
                  { label: 'Mobile', value: mv(m.mobile, 'mobile'), copy: m.mobile },
                  { label: 'Date of birth', value: dob ? (masked ? '•• ••• ••••' : dateText(dob)) : null },
                  { label: 'Email', value: m.email ? <Email text={mv(m.email, 'email')} /> : null, copy: m.email, wide: true },
                ]}
                more={[
                  { label: 'Email reports', value: emailOn(m.includeInEmailReports) ? 'Included' : 'Not included' },
                  ...extra.filter(([k]) => !isDob(k)).map(([k, v]) => ({ label: k, value: String(v ?? ''), wide: String(v ?? '').length > 22 })),
                ]} />
            )
          })}
        </div>
      </>)}
      {former.length > 0 && (
        <details className="rm-former">
          <summary><UserRoundX aria-hidden="true" /><b>Former members · {former.length}</b><span>their money still counts in your net worth</span></summary>
          {former.map(({ m, h }) => (
            <div key={m.memberId} className="rm-fr">
              <span><b>{mv(m.memberName, 'name')}</b><small>{m.relationship} · {h.count} {h.count === 1 ? 'item' : 'items'}{h.value ? ` · ${h.value < 0 ? '−' : ''}${formatINR(Math.abs(h.value))}` : ''}</small></span>
              <button type="button" className="rm-mv" onClick={() => setRemoving({ member: m, moveOnly: true })}>Move their money</button>
            </div>
          ))}
        </details>
      )}
    </section>
    <Modal open={ed.open} onClose={ed.close} title={ed.editing ? 'Edit Member' : 'Add Family Member'} wide>
      <MemberForm key={ed.editing?.memberId || 'new'} initial={ed.editing || undefined} onSave={ed.save} onDelete={ed.editing ? remove : undefined} onCancel={ed.close} />
    </Modal>
    <Modal open={!!removing} onClose={() => setRemoving(null)} title={removing?.moveOnly ? `Move ${mv(String(removing?.member?.memberName || '').split(' ')[0], 'name')}'s money` : `Remove ${mv(String(removing?.member?.memberName || '').split(' ')[0], 'name')}`}>
      {removing && <RemoveMemberDialog member={removing.member} moveOnly={removing.moveOnly} onDone={() => setRemoving(null)} onCancel={() => setRemoving(null)} />}
    </Modal>
  </>)
}
