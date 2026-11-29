import { useState, useMemo } from 'react'
import { lazy as lazyP, Suspense as SuspenseP } from 'react'
import { useIsPhone } from '../../components/native'
const PhoneList = lazyP(() => import('../../phone/PhoneList'))
import { Plus, Pencil, Shield, HeartPulse, ShieldCheck, ReceiptIndianRupee, FileText } from 'lucide-react'
import PageSummary from '../../components/PageSummary'
import { formatINR } from '../../data/familyData'
import { useFamily } from '../../context/FamilyContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useMask } from '../../context/MaskContext'
import Modal from '../../components/Modal'
import InsuranceForm from '../../components/forms/InsuranceForm'
import PageLoading from '../../components/PageLoading'

const typeBadge = {
  'Term Life': 'bg-rose-500/15 text-[var(--accent-rose)]',
  Health: 'bg-emerald-500/15 text-emerald-400',
  Motor: 'bg-blue-500/15 text-[var(--accent-blue)]',
  'Home Insurance': 'bg-amber-500/15 text-[var(--accent-amber)]',
  Travel: 'bg-violet-500/15 text-[var(--accent-violet)]',
  'Life Insurance': 'bg-rose-500/15 text-[var(--accent-rose)]',
  'Personal Accident': 'bg-orange-500/15 text-[var(--accent-orange)]',
}

export default function InsurancePage() {
  const { selectedMember, member } = useFamily()
  const { insurancePolicies, addInsurance, updateInsurance, deleteInsurance } = useData()
  const phone = useIsPhone()
  const { showToast, showBlockUI, hideBlockUI } = useToast()
  const confirm = useConfirm()
  const { mv } = useMask()

  const [modal, setModal] = useState(null)

  if (insurancePolicies === null) return <PageLoading title="Loading insurance" cards={5} />

  const filtered = useMemo(() => {
    const active = insurancePolicies.filter((p) => p.status !== 'Inactive')
    return selectedMember === 'all' ? active : active.filter((p) => p.memberId === selectedMember)
  }, [insurancePolicies, selectedMember])

  const totalCover = filtered.reduce((s, p) => s + (p.sumAssured || 0), 0)
  const totalPremium = filtered.reduce((s, p) => s + (p.premium || 0), 0)
  const lifeCover = filtered.filter((p) => p.policyType === 'Term Life' || p.policyType === 'Life Insurance').reduce((s, p) => s + (p.sumAssured || 0), 0)
  const healthCover = filtered.filter((p) => p.policyType === 'Health').reduce((s, p) => s + (p.sumAssured || 0), 0)

  async function handleSave(data) {
    showBlockUI('Saving...')
    try {
      if (modal?.edit) await updateInsurance(modal.edit.policyId, data)
      else await addInsurance(data)
      showToast(modal?.edit ? 'Insurance policy updated' : 'Insurance policy added')
      setModal(null)
    } catch (err) {
      showToast(err.message || 'Failed to save insurance policy', 'error')
    } finally {
      hideBlockUI()
    }
  }

  async function handleDelete() {
    if (modal?.edit && await confirm('Deactivate this insurance policy?', { title: 'Deactivate Policy', confirmLabel: 'Deactivate' })) {
      showBlockUI('Deactivating...')
      try {
        await deleteInsurance(modal.edit.policyId)
        showToast('Insurance policy deactivated')
        setModal(null)
      } catch (err) {
        showToast(err.message || 'Failed to deactivate insurance policy', 'error')
      } finally {
        hideBlockUI()
      }
    }
  }

  return (
    <div className="space-y-4">
      {phone ? <SuspenseP fallback={null}><PhoneList summary={[{ label: 'Total cover', value: formatINR(totalCover) }, { label: 'Annual premium', value: formatINR(totalPremium) }, { label: 'Life cover', value: formatINR(lifeCover) }, { label: 'Health cover', value: formatINR(healthCover) }]}
        tabs={[{ key: 'list', label: `Policies (${filtered.length})` }, { key: 'cover', label: 'Coverage', badge: (lifeCover > 0 ? 0 : 1) + (healthCover >= 5000000 ? 0 : 1), content: <PhoneCoverage life={lifeCover} health={healthCover} premium={totalPremium} /> }]} onAdd={() => setModal('add')} addLabel="Add policy"
        empty={{ icon: Shield, title: 'No insurance policies yet', text: 'Add term life and health cover so the family knows what to claim.' }}
        groups={[{ items: filtered.map((p) => ({ key: p.policyId, title: p.policyName, sub: `${p.company}${!member ? ` · ${mv(p.insuredMember, 'name')}` : ''}`, sub2: p.policyNumber ? mv(p.policyNumber, 'policy') : null, value: formatINR(p.sumAssured), note: p.policyType, lead: /health/i.test(p.policyType || '') ? { icon: HeartPulse, color: '#22d3ee' } : { icon: Shield, color: '#a78bfa' }, onClick: () => setModal({ edit: p }) })) }]} /></SuspenseP> : (<>
      {filtered.length === 0 ? (
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] py-12 flex flex-col items-center gap-3">
          <Shield size={32} className="text-[var(--text-dim)]" />
          <p className="text-sm text-[var(--text-muted)]">No insurance policies{member ? ` for ${member.memberName}` : ''}</p>
          <button onClick={() => setModal('add')} className="text-xs font-semibold text-violet-400 hover:text-violet-300">
            Add your first policy
          </button>
        </div>
      ) : (
        <>
          {/* Stat Cards */}
          {/* the shared summary card: total cover big, the yearly premium beside it */}
          <PageSummary
            hero={{ icon: ShieldCheck, color: '#38bdf8', label: 'Total cover', sub: 'Sum assured of all your policies', value: formatINR(totalCover) }}
            side={{ icon: ReceiptIndianRupee, color: '#fbbf24', label: 'Annual premium', sub: 'What you pay a year for all policies', value: formatINR(totalPremium) }}
            items={[
              { icon: Shield, color: '#a78bfa', label: 'Life cover', value: formatINR(lifeCover) },
              { icon: HeartPulse, color: '#34d399', label: 'Health cover', value: formatINR(healthCover) },
              { icon: FileText, color: '#94a3b8', label: 'Policies', value: filtered.length },
            ]} />

          {/* Coverage Adequacy */}
          <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] p-4">
            <p className="text-[15px] font-semibold text-[var(--text-secondary)] mb-3">Coverage adequacy</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <AdequacyItem
                label="Life Insurance"
                current={lifeCover}
                recommended="10-15x annual income"
                tip="Term life cover should be 10-15x your annual income to protect dependents"
                icon="heart"
              />
              <AdequacyItem
                label="Health Insurance"
                current={healthCover}
                recommended="₹50L - ₹1Cr family floater"
                tip="Considering medical inflation, a ₹50L-1Cr family floater is recommended"
                icon="shield"
              />
            </div>
          </div>

          {/* Header with Add */}
          <div className="flex items-center justify-end px-1">
            <button onClick={() => setModal('add')} className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-violet-400 hover:text-violet-300 bg-[var(--bg-card)] border border-[var(--border)] rounded-lg transition-colors">
              <Plus size={14} /> Add Policy
            </button>
          </div>

          {/* Data Table */}
          <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] overflow-hidden">
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm min-w-[700px]">
                <thead>
                  <tr className="border-b border-[var(--border-light)] bg-[var(--bg-inset)]">
                    <th className="text-left py-2.5 px-4 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Policy</th>
                    <th className="text-left py-2.5 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Type</th>
                    <th className="text-left py-2.5 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Company</th>
                    {!member && <th className="text-left py-2.5 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Insured</th>}
                    <th className="text-right py-2.5 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Sum Assured</th>
                    <th className="w-8 py-2.5 px-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => (
                    <tr key={p.policyId} className="border-b border-[var(--border-light)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors group">
                      <td className="py-2.5 px-4">
                        <p className="text-sm font-medium text-[var(--text-primary)]">{p.policyName}</p>
                        <p className="text-xs text-[var(--text-dim)]">{mv(p.policyNumber, 'policy')}</p>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${typeBadge[p.policyType] || 'bg-slate-500/15 text-[var(--text-muted)]'}`}>
                          {p.policyType}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[var(--text-secondary)]">{p.company}</td>
                      {!member && <td className="py-2.5 px-3 text-xs text-[var(--text-secondary)]">{mv(p.insuredMember, 'name')}</td>}
                      <td className="py-2.5 px-3 text-right text-xs font-semibold text-[var(--text-primary)] tabular-nums">{formatINR(p.sumAssured)}</td>
                      <td className="py-2.5 px-2">
                        <button onClick={() => setModal({ edit: p })} className="opacity-0 group-hover:opacity-100 p-1 rounded text-[var(--text-dim)] hover:text-[var(--text-primary)] transition-all">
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
              {filtered.map((p) => (
                <div key={p.policyId} onClick={() => setModal({ edit: p })} className="px-4 py-3.5 hover:bg-[var(--bg-hover)] transition-colors cursor-pointer">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <p className="text-sm font-medium text-[var(--text-primary)] break-words min-w-0 leading-snug">{p.policyName}</p>
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full shrink-0 ${typeBadge[p.policyType] || 'bg-slate-500/15 text-[var(--text-muted)]'}`}>
                      {p.policyType}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">{p.company}{!member ? ` · ${mv(p.insuredMember, 'name')}` : ''}</p>
                  <div className="flex items-center justify-between mt-1.5">
                    <div>
                      <p className="text-xs text-[var(--text-dim)]">Cover</p>
                      <p className="text-xs font-semibold text-[var(--text-primary)] tabular-nums">{formatINR(p.sumAssured)}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      </>)}
      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.edit ? 'Edit Insurance Policy' : 'Add Insurance Policy'} wide>
        <InsuranceForm
          initial={modal?.edit || undefined}
          onSave={handleSave}
          onDelete={modal?.edit ? handleDelete : undefined}
          onCancel={() => setModal(null)}
        />
      </Modal>
    </div>
  )
}

function AdequacyItem({ label, current, recommended, tip }) {
  const isLow = current === 0
  return (
    <div className={`rounded-lg border px-3 py-2.5 ${isLow ? 'border-rose-500/30 bg-rose-500/5' : 'border-[var(--border)] bg-[var(--bg-inset)]'}`}>
      <div className="flex items-center justify-between mb-1">
        <p className="text-xs font-semibold text-[var(--text-primary)]">{label}</p>
        {isLow ? (
          <span className="text-xs font-bold text-[var(--accent-rose)]">Not covered</span>
        ) : (
          <span className="text-xs font-semibold text-emerald-400">{formatINR(current)}</span>
        )}
      </div>
      <p className="text-xs text-[var(--text-dim)]">Recommended: {recommended}</p>
      <p className="text-xs text-[var(--text-dim)] mt-0.5 italic">{tip}</p>
    </div>
  )
}

/** Phones: is the family's cover enough? Life cover against 10–15× yearly income, health against a ₹50 L–1 Cr floater. */
function PhoneCoverage({ life, health, premium }) {
  const Card = ({ title, have, ok, okText, needText, rec }) => (
    <div className="mt-3 rounded-2xl border border-[var(--ion-border-color)] bg-[var(--ion-item-background)] px-4 py-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[16px] font-semibold text-[var(--ion-text-color)]">{title}</span>
        <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${ok ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'}`}>{ok ? okText : needText}</span>
      </div>
      <div className="mt-2 text-[26px] font-bold tabular-nums text-[var(--ion-text-color)]">{formatINR(have)}</div>
      <div className="mt-1 text-[13.5px] leading-snug text-[var(--ion-color-medium)]">Recommended: {rec}</div>
    </div>
  )
  return (
    <div className="pb-4">
      <Card title="Life (term) cover" have={life} ok={life > 0} okText="Has cover" needText="No term cover" rec="10–15 × your yearly income, so the family can live on it if the earner is gone. Check it against your income." />
      <Card title="Health cover" have={health} ok={health >= 5000000} okText="Good" needText={health > 0 ? 'Low' : 'No health cover'} rec="a ₹50 L – ₹1 Cr family floater: hospital costs rise about 12% a year." />
      <p className="mt-3 px-1 text-[13px] text-[var(--ion-color-medium)]">You pay about {formatINR(premium)} a year for all policies.</p>
    </div>
  )
}

