// Family & accounts › Loans: what is still owed, the EMIs a month and the average interest on top, then one card per loan.
// Outstanding, EMI, when it ends at this EMI (counting the interest) and what it is for (the linked asset).
import { useMemo } from 'react'
import { House, Car, GraduationCap, Coins, CreditCard, Wallet, Briefcase, Building2, Landmark } from 'lucide-react'
import { formatINR } from '../../data/familyData'
import { useData } from '../../context/DataContext'
import { useMask } from '../../context/MaskContext'
import Modal from '../../components/Modal'
import LiabilityForm from '../../components/forms/LiabilityForm'
import PageLoading from '../../components/PageLoading'
import { AccountCard, AccountsEmpty, Count, Stats, TabBar } from './AccountCard'
import { exactINR, loanMonthsLeft, monthFromNow, rateText, spanText, useEditLink, useEditor } from './accountKit'

const ICONS = { 'Home Loan': House, 'Car Loan': Car, 'Education Loan': GraduationCap, 'Gold Loan': Coins, 'Credit Card': CreditCard,
  'Personal Loan': Wallet, 'Business Loan': Briefcase, 'Loan Against Property': Building2 }
const num = (v) => Number(v) || 0

export default function LiabilitiesTab({ list, member }) {
  const { addLiability, updateLiability, deleteLiability, otherInvList, liabilityList } = useData()
  const { mv } = useMask()
  const ed = useEditor({ add: addLiability, update: updateLiability, remove: deleteLiability, id: 'liabilityId', noun: 'loan', short: 'Loan' })
  useEditLink(liabilityList, 'liabilityId', ed.edit)

  // what a loan is for: the investment it is linked to (the link can be kept on either side)
  const linkedTo = useMemo(() => {
    const byId = {}, byLoan = {}
    for (const i of otherInvList || []) {
      byId[i.investmentId] = i
      String(i.linkedLiabilityId || '').split(',').map((s) => s.trim()).filter(Boolean).forEach((id) => { byLoan[id] = i })
    }
    return (l) => (l.linkedInvestmentId && byId[l.linkedInvestmentId]) || byLoan[l.liabilityId] || null
  }, [otherInvList])

  const rows = list || []
  const open = rows.filter((l) => l.status !== 'Closed')
  const closed = rows.length - open.length
  const owed = open.reduce((s, l) => s + num(l.outstandingBalance), 0)
  const emi = open.reduce((s, l) => s + num(l.emiAmount), 0)
  // average interest, weighted by what is still owed on each loan
  const rated = open.filter((l) => num(l.interestRate) > 0)
  const weight = rated.reduce((s, l) => s + num(l.outstandingBalance), 0)
  const avgRate = !rated.length ? null : weight > 0
    ? rated.reduce((s, l) => s + num(l.interestRate) * num(l.outstandingBalance), 0) / weight
    : rated.reduce((s, l) => s + num(l.interestRate), 0) / rated.length

  return (<>
    <section id="ac-panel" className="ac-panel" role="tabpanel" aria-labelledby="ac-tab-loans">
      {!list ? <PageLoading title="Loading loans" /> : list.length === 0 ? (
        <AccountsEmpty kind="loans" title={member ? `No loans for ${mv(member.memberName, 'name')}` : 'No loans added'}
          text="Add a home, car or personal loan if you have one. It is taken off your net worth." addLabel="Add loan" onAdd={ed.add} />
      ) : (<>
        <Stats items={[
          { label: 'Outstanding', value: formatINR(owed), tone: 'rose' },
          { label: 'EMI a month', value: emi ? exactINR(emi) : null },
          { label: 'Avg. interest', value: avgRate != null ? rateText(avgRate) : null },
        ]} />
        <TabBar addLabel="Add loan" onAdd={ed.add}><Count n={open.length} one="active loan" many="active loans" />{closed > 0 && <> · <Count n={closed} one="closed" many="closed" /></>}</TabBar>
        <div className="ac-grid">
          {list.map((l) => {
            const isClosed = l.status === 'Closed'
            const months = isClosed ? null : loanMonthsLeft(l.outstandingBalance, l.emiAmount, l.interestRate)
            const linked = linkedTo(l)
            // a note that only names the linked asset ("Auto-created for Real Estate: …") is already said by "For"
            const sameNote = linked && (/^auto-created for /i.test(l.notes || '') || String(l.notes || '').trim() === String(linked.investmentName || '').trim())
            return (
              <AccountCard key={l.liabilityId} badge={{ icon: ICONS[l.liabilityType] || Landmark, color: '#fb7185' }} title={l.liabilityType || 'Loan'} onEdit={() => ed.edit(l)}
                sub={[l.lenderName, !member && mv(l.familyMemberName, 'name')].filter(Boolean).join(' · ')}
                chip={isClosed ? { text: 'Closed', color: '#94a3b8' } : num(l.interestRate) > 0 ? { text: rateText(l.interestRate), color: '#fb7185' } : null}
                fields={[
                  { label: 'Outstanding', value: formatINR(num(l.outstandingBalance)), tone: isClosed ? undefined : 'rose' },
                  { label: 'EMI', value: num(l.emiAmount) > 0 ? `${exactINR(num(l.emiAmount))} a month` : null },
                  months != null && (months === Infinity
                    ? { label: 'Ends', value: 'Never at this EMI', note: 'EMI below interest' }
                    : { label: 'Ends', value: monthFromNow(months), note: `${spanText(months)} left` }),
                  { label: 'For', value: linked ? mv(linked.investmentName, 'name') : null },
                ]}
                more={[!sameNote && l.notes && { label: 'Notes', value: l.notes, wide: true }]} />
            )
          })}
        </div>
      </>)}
    </section>
    <Modal open={ed.open} onClose={ed.close} title={ed.editing ? 'Edit Loan' : 'Add Loan'}>
      <LiabilityForm key={ed.editing?.liabilityId || 'new'} initial={ed.editing || undefined} onSave={ed.save} onDelete={ed.editing ? ed.deactivate : undefined} onCancel={ed.close} />
    </Modal>
  </>)
}
