// Family & accounts › Loans: what is still owed, the EMIs a month and the average interest on top, then one card per loan.
// Outstanding, EMI, when it ends at this EMI (counting the interest) and what it is for (the linked asset).
// Money borrowed from family or friends: what is owed today (worked out every day), the interest, when it is paid back,
// and "Paid some back" to add a payment.
import { useMemo, useState } from 'react'
import { House, Car, GraduationCap, Coins, CreditCard, Wallet, Briefcase, Building2, Landmark, HandCoins, ChevronRight } from 'lucide-react'
import { formatINR } from '../../data/familyData'
import { useData } from '../../context/DataContext'
import { useMask } from '../../context/MaskContext'
import { useToast } from '../../context/ToastContext'
import Modal from '../../components/Modal'
import LiabilityForm from '../../components/forms/LiabilityForm'
import { LentReceivedForm } from '../../components/forms/MoneyLentForm'
import { isFamilyLoan, loanNow, afterPaying, dueText, dateText, rupees } from '../../utils/moneyLent'
import PageLoading from '../../components/PageLoading'
import { AccountCard, AccountsEmpty, Count, Stats, TabBar } from './AccountCard'
import { exactINR, loanMonthsLeft, monthFromNow, rateText, spanText, useEditLink, useEditor } from './accountKit'

const ICONS = { 'Home Loan': House, 'Car Loan': Car, 'Education Loan': GraduationCap, 'Gold Loan': Coins, 'Credit Card': CreditCard,
  'Personal Loan': Wallet, 'Business Loan': Briefcase, 'Loan Against Property': Building2 }
const num = (v) => Number(v) || 0
const TONE = { late: '#fb7185', soon: '#fbbf24' }

export default function LiabilitiesTab({ list, member }) {
  const { addLiability, updateLiability, deleteLiability, otherInvList, liabilityList } = useData()
  const { mv } = useMask()
  const { showToast, showBlockUI, hideBlockUI } = useToast()
  const ed = useEditor({ add: addLiability, update: updateLiability, remove: deleteLiability, id: 'liabilityId', noun: 'loan', short: 'Loan' })
  useEditLink(liabilityList, 'liabilityId', ed.edit)
  const [paying, setPaying] = useState(null)   // money borrowed from family or friends: a payment made

  async function savePay({ date, amount }) {
    const l = paying
    showBlockUI('Saving...')
    try {
      const { owed, ...next } = afterPaying(l, { date, amount })
      await updateLiability(l.liabilityId, { ...l, familyMember: l.familyMemberId, ...next })
      showToast(owed <= 0 ? `Paid back in full. ${l.lenderName || 'The loan'} is moved to Closed.` : `${rupees(amount)} paid. ${rupees(owed)} is still owed.`)
      setPaying(null)
    } catch (e) { showToast(e.message || 'Could not save', 'error') } finally { hideBlockUI() }
  }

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
  // a card with "Paid some back" has one more row: the others get an empty one, so the cards in a row end level
  const pad = rows.some((l) => isFamilyLoan(l) && l.status !== 'Closed' && num(l.outstandingBalance) > 0) ? <span className="ac-pad" aria-hidden="true" /> : undefined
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
            if (isFamilyLoan(l)) return <FamilyLoanCard key={l.liabilityId} l={l} member={member} mv={mv} onEdit={() => ed.edit(l)} onPay={() => setPaying(l)} pad={pad} />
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
                more={[!sameNote && l.notes && { label: 'Notes', value: l.notes, wide: true }]} foot={pad} />
            )
          })}
        </div>
      </>)}
    </section>
    <Modal open={!!paying} onClose={() => setPaying(null)} title="Paid some back">
      {paying && <LentReceivedForm kind="borrowed" inv={{ investmentName: paying.lenderName, investedAmount: num(loanNow(paying).given), status: 'Active', dynamicFields: loanNow(paying).dyn }}
        onSave={savePay} onCancel={() => setPaying(null)} />}
    </Modal>
    <Modal open={ed.open} onClose={ed.close} title={ed.editing ? 'Edit Loan' : 'Add Loan'}>
      <LiabilityForm key={ed.editing?.liabilityId || 'new'} initial={ed.editing || undefined} onSave={ed.save} onDelete={ed.editing ? ed.deactivate : undefined} onCancel={ed.close} />
    </Modal>
  </>)
}

/** when it is paid back: "₹15,000 a month" (next 1 Jan 2027), "25 Dec 2026" or "No fixed date" */
function payBack(s, quiet) {
  if (s.plan === 'monthly' && s.monthly > 0) return { value: `${rupees(s.monthly)} a month`, note: !quiet && s.due ? `next ${dateText(s.due)}` : undefined }
  if (s.plan === 'once' && s.due) return { value: dateText(s.due) }
  return { value: 'No fixed date' }
}

/** Money borrowed from family or friends: what is owed today, what was borrowed and when, the interest, when it is paid back */
function FamilyLoanCard({ l, member, mv, onEdit, onPay, pad }) {
  const s = loanNow(l), due = dueText(s), isClosed = l.status === 'Closed' || !(s.owed > 0)
  const late = !isClosed && (due.tone === 'late' || due.tone === 'soon')
  const rate = s.rate > 0 ? `${s.rate}% a year` : 'no interest'
  return (
    <AccountCard badge={{ icon: HandCoins, color: '#fb7185' }} title={`Borrowed from ${mv(l.lenderName || 'family', 'name')}`} onEdit={onEdit}
      sub={[s.dyn.relation, !member && mv(l.familyMemberName, 'name')].filter(Boolean).join(' · ') || 'Family or friend'}
      chip={isClosed ? { text: 'Paid back', color: '#94a3b8' } : late ? { text: due.text.replace(/^.* · /, ''), color: TONE[due.tone] } : s.rate > 0 ? { text: `${s.rate}%`, color: '#fb7185' } : { text: 'No interest', color: '#94a3b8' }}
      fields={[
        { label: 'You owe today', value: rupees(isClosed ? 0 : s.owed), tone: isClosed ? undefined : 'rose', note: !isClosed && s.interestDue > 0 ? `incl. ${rupees(s.interestDue)} interest` : undefined },
        // the rate goes here when the chip is busy saying it is late
        { label: 'Borrowed', value: rupees(s.given), note: [s.givenOn && dateText(s.givenOn), late && rate].filter(Boolean).join(' · ') || undefined },
        !isClosed && { label: 'Pays back', ...payBack(s, late) },
        { label: 'Paid so far', value: rupees(s.received) },
      ]}
      more={[l.notes && { label: 'Notes', value: l.notes, wide: true }]}
      foot={isClosed ? pad : (
        <button type="button" className="ac-sos ac-pay" onClick={onPay}>
          <HandCoins /><b>Paid some back</b><span>{s.plan === 'monthly' && s.monthly > 0 ? `${rupees(Math.min(s.monthly, s.owed))} a month` : 'Add a payment'}</span><ChevronRight />
        </button>
      )} />
  )
}
