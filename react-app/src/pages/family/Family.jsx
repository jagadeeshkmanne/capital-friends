// Family & accounts › Family: one card per person. PAN, Aadhaar, mobile and email to copy, date of birth, and under
// "More details" the email reports setting and any extra details added in the form.
import { useData } from '../../context/DataContext'
import { useMask } from '../../context/MaskContext'
import Modal from '../../components/Modal'
import MemberForm from '../../components/forms/MemberForm'
import PageLoading from '../../components/PageLoading'
import { AccountCard, AccountsEmpty, Count, Email, TabBar } from '../accounts/AccountCard'
import { dateText, personColour, useEditLink, useEditor } from '../accounts/accountKit'

// the member form keeps the date of birth among the extra details under one of these names
const DOB_KEYS = ['dob', 'date of birth', 'dateofbirth', 'birthday', 'birth date', 'date_of_birth']
const isDob = (key) => DOB_KEYS.includes(String(key).toLowerCase().trim())

// Aadhaar in groups of four (1234 5678 9012); copied without the spaces
const aadhaarText = (a) => { const d = String(a || '').replace(/\s+/g, ''); return /^\d{12}$/.test(d) ? `${d.slice(0, 4)} ${d.slice(4, 8)} ${d.slice(8)}` : a }
const aadhaarCopy = (a) => (/^[\d\s]+$/.test(a || '') ? String(a).replace(/\s+/g, '') : a)
// the sheet keeps the email reports choice as Yes / No (the form as true / false)
const emailOn = (v) => v === true || /^(yes|true)$/i.test(String(v ?? '').trim())

export default function Family({ list }) {
  const { addMember, updateMember, deleteMember, members } = useData()
  const { mv, masked } = useMask()
  const ed = useEditor({
    add: addMember, update: updateMember, remove: deleteMember, id: 'memberId', noun: 'member', short: 'Member',
    addedToast: (res) => (res?.inviteWarning ? [`Member added. The sheet was not shared with this email: ${res.inviteWarning}`, 'warning', 6000] : null),
  })
  useEditLink(members, 'memberId', ed.edit)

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
    </section>
    <Modal open={ed.open} onClose={ed.close} title={ed.editing ? 'Edit Member' : 'Add Family Member'} wide>
      <MemberForm key={ed.editing?.memberId || 'new'} initial={ed.editing || undefined} onSave={ed.save} onDelete={ed.editing ? ed.deactivate : undefined} onCancel={ed.close} />
    </Modal>
  </>)
}
