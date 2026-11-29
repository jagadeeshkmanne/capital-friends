import { useState, useMemo } from 'react'
import { lazy as lazyP, Suspense as SuspenseP } from 'react'
import { useIsPhone } from '../../components/native'
const PhoneList = lazyP(() => import('../../phone/PhoneList'))
import { Plus, Pencil, CreditCard, CalendarClock, Landmark, Percent } from 'lucide-react'
import PageSummary from '../../components/PageSummary'
import { formatINR } from '../../data/familyData'
import { useFamily } from '../../context/FamilyContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useMask } from '../../context/MaskContext'
import Modal from '../../components/Modal'
import LiabilityForm from '../../components/forms/LiabilityForm'
import PageLoading from '../../components/PageLoading'

const typeBadge = {
  'Home Loan': 'bg-blue-500/15 text-[var(--accent-blue)]',
  'Car Loan': 'bg-amber-500/15 text-[var(--accent-amber)]',
  'Gold Loan': 'bg-orange-500/15 text-[var(--accent-orange)]',
  'Personal Loan': 'bg-violet-500/15 text-[var(--accent-violet)]',
  'Education Loan': 'bg-emerald-500/15 text-emerald-400',
  'Credit Card': 'bg-rose-500/15 text-[var(--accent-rose)]',
}

export default function LiabilitiesTab() {
  const { selectedMember, member } = useFamily()
  const { liabilityList, otherInvList, addLiability, updateLiability, deleteLiability } = useData()
  const phone = useIsPhone()
  const { showToast, showBlockUI, hideBlockUI } = useToast()
  const confirm = useConfirm()
  const { mv } = useMask()

  const [modal, setModal] = useState(null)

  if (liabilityList === null) return <PageLoading title="Loading liabilities" cards={4} />

  const filtered = useMemo(() => {
    const active = liabilityList.filter((l) => l.status !== 'Inactive')
    return selectedMember === 'all' ? active : active.filter((l) => l.familyMemberId === selectedMember)
  }, [liabilityList, selectedMember])

  const totalOutstanding = filtered.reduce((s, l) => s + (l.outstandingBalance || 0), 0)
  const totalEMI = filtered.reduce((s, l) => s + (l.emiAmount || 0), 0)
  const activeCount = filtered.filter((l) => l.status === 'Active').length

  // Map investmentId → investment for direct linkedInvestmentId lookup
  const investmentMap = useMemo(() => {
    const map = {}
    if (otherInvList) otherInvList.forEach(i => { map[i.investmentId] = i })
    return map
  }, [otherInvList])

  // Reverse map: liabilityId → investment (for when link is stored on the investment side)
  const reverseLinkedMap = useMemo(() => {
    const map = {}
    if (otherInvList) {
      otherInvList.forEach(i => {
        if (i.linkedLiabilityId) {
          i.linkedLiabilityId.split(',').map(s => s.trim()).filter(Boolean).forEach(lid => {
            map[lid] = i
          })
        }
      })
    }
    return map
  }, [otherInvList])

  async function handleSave(data) {
    showBlockUI('Saving...')
    try {
      if (modal?.edit) await updateLiability(modal.edit.liabilityId, data)
      else await addLiability(data)
      showToast(modal?.edit ? 'Liability updated' : 'Liability added')
      setModal(null)
    } catch (err) {
      showToast(err.message || 'Failed to save liability', 'error')
    } finally {
      hideBlockUI()
    }
  }

  async function handleDelete() {
    if (modal?.edit && await confirm('Deactivate this liability?', { title: 'Deactivate Liability', confirmLabel: 'Deactivate' })) {
      showBlockUI('Deactivating...')
      try {
        await deleteLiability(modal.edit.liabilityId)
        showToast('Liability deactivated')
        setModal(null)
      } catch (err) {
        showToast(err.message || 'Failed to deactivate liability', 'error')
      } finally {
        hideBlockUI()
      }
    }
  }

  return (
    <div className="space-y-4">
      {phone ? <SuspenseP fallback={null}><PhoneList summary={[{ label: 'Outstanding', value: formatINR(filtered.reduce((t, l) => t + (Number(l.outstandingBalance) || 0), 0)), tone: 'text-rose-400' }, { label: 'Monthly EMI', value: formatINR(totalEMI) }, { label: 'Active loans', value: activeCount }, { label: 'Avg. interest', value: filtered.length > 0 ? `${(filtered.reduce((s, l) => s + (l.interestRate || 0), 0) / filtered.length).toFixed(1)}%` : '—' }]} onAdd={() => setModal('add')} addLabel="Add loan"
        empty={{ icon: CreditCard, title: 'No loans', text: 'Home, car or personal loans go here.' }}
        groups={[{ items: filtered.map((l) => { const linked = (l.linkedInvestmentId && investmentMap[l.linkedInvestmentId]) || reverseLinkedMap[l.liabilityId]; return ({ key: l.liabilityId, title: l.lenderName, sub: `${l.liabilityType} · ${mv(l.familyMemberName, 'name')}`, sub2: [l.interestRate ? `${l.interestRate}% interest` : null, l.notes].filter(Boolean).join(' · ') || null, chips: linked ? [{ text: `Linked: ${mv(linked.investmentName, 'name')} (${linked.investmentType})`, color: '#60a5fa' }] : [], value: formatINR(l.outstandingBalance), note: l.emiAmount > 0 ? `EMI ${formatINR(l.emiAmount)}${l.outstandingBalance > 0 ? ` · ${Math.ceil(l.outstandingBalance / l.emiAmount)} mo` : ''}` : null, lead: { icon: CreditCard, color: '#fb7185' }, onClick: () => setModal({ edit: l }) }) }) }]} /></SuspenseP> : (<>
      {filtered.length === 0 ? (
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] py-12 flex flex-col items-center gap-3">
          <CreditCard size={32} className="text-[var(--text-dim)]" />
          <p className="text-sm text-[var(--text-muted)]">No liabilities{member ? ` for ${member.memberName}` : ''}</p>
          <button onClick={() => setModal('add')} className="text-xs font-semibold text-violet-400 hover:text-violet-300">
            Add a liability
          </button>
        </div>
      ) : (
        <>
          {/* Stat Cards */}
          {/* the shared summary card: what you still owe big, the monthly EMI beside it */}
          <PageSummary
            hero={{ icon: CreditCard, color: '#fb7185', label: 'Outstanding', sub: 'What you still owe on all loans', value: formatINR(totalOutstanding), tone: 'down' }}
            side={{ icon: CalendarClock, color: '#fb7185', label: 'Monthly EMI', sub: 'Paid every month for all loans', value: formatINR(totalEMI), tone: 'down' }}
            items={[
              { icon: Landmark, color: '#94a3b8', label: 'Active loans', value: activeCount },
              { icon: Percent, color: '#fbbf24', label: 'Avg. interest', value: filtered.length > 0 ? `${(filtered.reduce((s, l) => s + (l.interestRate || 0), 0) / filtered.length).toFixed(1)}%` : '—' },
            ]} />

          {/* Header with Add */}
          <div className="flex items-center justify-end px-1">
            <button onClick={() => setModal('add')} className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-violet-400 hover:text-violet-300 bg-[var(--bg-card)] border border-[var(--border)] rounded-lg transition-colors">
              <Plus size={14} /> Add Liability
            </button>
          </div>

          {/* Data Table */}
          <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] overflow-hidden">
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm min-w-[640px]">
                <thead>
                  <tr className="border-b border-[var(--border-light)] bg-[var(--bg-inset)]">
                    <th className="text-left py-2.5 px-4 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Type</th>
                    <th className="text-left py-2.5 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Lender</th>
                    {!member && <th className="text-left py-2.5 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Member</th>}
                    <th className="text-right py-2.5 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Outstanding</th>
                    <th className="text-right py-2.5 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">EMI</th>
                    <th className="text-right py-2.5 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Interest</th>
                    <th className="text-right py-2.5 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Remaining</th>
                    <th className="text-right py-2.5 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Linked Asset</th>
                    <th className="w-8 py-2.5 px-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((l) => (
                    <tr key={l.liabilityId} className="border-b border-[var(--border-light)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors group">
                      <td className="py-2.5 px-4">
                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${typeBadge[l.liabilityType] || 'bg-slate-500/15 text-[var(--text-muted)]'}`}>
                          {l.liabilityType}
                        </span>
                        {l.notes && <p className="text-xs text-[var(--text-dim)] mt-1">{l.notes}</p>}
                      </td>
                      <td className="py-2.5 px-3 text-sm font-medium text-[var(--text-primary)]">{l.lenderName}</td>
                      {!member && <td className="py-2.5 px-3 text-xs text-[var(--text-secondary)]">{mv(l.familyMemberName, 'name')}</td>}
                      <td className="py-2.5 px-3 text-right text-xs font-semibold text-[var(--accent-rose)] tabular-nums">{formatINR(l.outstandingBalance)}</td>
                      <td className="py-2.5 px-3 text-right text-xs text-[var(--text-muted)] tabular-nums">{l.emiAmount ? `${formatINR(l.emiAmount)}/mo` : '—'}</td>
                      <td className="py-2.5 px-3 text-right text-xs text-[var(--text-muted)] tabular-nums">{l.interestRate ? `${l.interestRate}%` : '—'}</td>
                      <td className="py-2.5 px-3 text-right text-xs text-[var(--text-muted)] tabular-nums">
                        {l.emiAmount > 0 && l.outstandingBalance > 0
                          ? `${Math.ceil(l.outstandingBalance / l.emiAmount)} mo`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {(() => {
                          const linked = (l.linkedInvestmentId && investmentMap[l.linkedInvestmentId]) || reverseLinkedMap[l.liabilityId]
                          if (!linked) return <span className="text-xs text-[var(--text-dim)]">—</span>
                          return (
                            <div>
                              <p className="text-xs text-[var(--text-primary)]">{mv(linked.investmentName, 'name')}</p>
                              <p className="text-xs text-[var(--text-dim)]">{linked.investmentType}</p>
                            </div>
                          )
                        })()}
                      </td>
                      <td className="py-2.5 px-2">
                        <button onClick={() => setModal({ edit: l })} className="opacity-0 group-hover:opacity-100 p-1 rounded text-[var(--text-dim)] hover:text-[var(--text-primary)] transition-all">
                          <Pencil size={12} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile card list */}
            <div className="sm:hidden divide-y divide-[var(--row-divider)]">
              {filtered.map((l) => (
                <div key={l.liabilityId} onClick={() => setModal({ edit: l })} className="px-4 py-3.5 hover:bg-[var(--bg-hover)] transition-colors cursor-pointer">
                  <div className="flex items-center justify-between mb-1">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${typeBadge[l.liabilityType] || 'bg-slate-500/15 text-[var(--text-muted)]'}`}>
                      {l.liabilityType}
                    </span>
                    <p className="text-xs font-semibold text-[var(--accent-rose)] tabular-nums">{formatINR(l.outstandingBalance)}</p>
                  </div>
                  <p className="text-sm font-medium text-[var(--text-primary)]">{l.lenderName}</p>
                  <div className="flex items-center justify-between mt-1">
                    <p className="text-xs text-[var(--text-muted)]">{mv(l.familyMemberName, 'name')}{l.notes ? ` · ${l.notes}` : ''}</p>
                    <div className="text-right">
                      {l.emiAmount > 0 && <p className="text-xs text-[var(--text-dim)] tabular-nums">EMI: {formatINR(l.emiAmount)}/mo</p>}
                      {l.emiAmount > 0 && l.outstandingBalance > 0 && (
                        <p className="text-xs text-[var(--text-dim)] tabular-nums">{Math.ceil(l.outstandingBalance / l.emiAmount)} months left</p>
                      )}
                    </div>
                  </div>
                  {(() => {
                    const linked = (l.linkedInvestmentId && investmentMap[l.linkedInvestmentId]) || reverseLinkedMap[l.liabilityId]
                    if (!linked) return null
                    return (
                      <div className="mt-1.5 flex items-center justify-between bg-blue-500/5 rounded px-2 py-1">
                        <span className="text-xs text-[var(--text-dim)]">Linked</span>
                        <span className="text-xs text-[var(--text-secondary)]">{mv(linked.investmentName, 'name')}</span>
                      </div>
                    )
                  })()}
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      </>)}
      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.edit ? 'Edit Liability' : 'Add Liability'}>
        <LiabilityForm
          initial={modal?.edit || undefined}
          onSave={handleSave}
          onDelete={modal?.edit ? handleDelete : undefined}
          onCancel={() => setModal(null)}
        />
      </Modal>
    </div>
  )
}

