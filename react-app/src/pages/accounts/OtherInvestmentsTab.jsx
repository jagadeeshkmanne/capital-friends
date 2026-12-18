import { useState, useMemo } from 'react'
import { lazy as lazyP, Suspense as SuspenseP } from 'react'
import { useIsPhone } from '../../components/native'
const PhoneList = lazyP(() => import('../../phone/PhoneList'))
import { Plus, Pencil, Package, ArrowDownToLine, Wallet, TrendingUp, TrendingDown, PiggyBank, CreditCard, HandCoins } from 'lucide-react'
import PageSummary, { toneOf } from '../../components/PageSummary'
import ReceivedForm from '../../components/forms/ReceivedForm'
import { otherKind } from '../../utils/goalPool'
import { formatINR } from '../../data/familyData'
import { useFamily } from '../../context/FamilyContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useMask } from '../../context/MaskContext'
import Modal from '../../components/Modal'
import OtherInvestmentForm from '../../components/forms/OtherInvestmentForm'
import { useMetalPrices, metalLiveValue } from '../../utils/metals'
import PageLoading from '../../components/PageLoading'
import { isHeld, isPast } from '../../utils/held'
import { useEditLink } from './accountKit'
import { isLent, afterReceiving, rupees } from '../../utils/moneyLent'
import MoneyLentList, { lentPhoneGroups, lentRows, lentTotals } from './MoneyLentList'
import { LentReceivedForm } from '../../components/forms/MoneyLentForm'

const catBadge = {
  Debt: 'bg-blue-500/15 text-[var(--accent-blue)]',
  Gold: 'bg-amber-500/15 text-[var(--accent-amber)]',
  Property: 'bg-orange-500/15 text-[var(--accent-orange)]',
  Equity: 'bg-emerald-500/15 text-emerald-400',
  Alternative: 'bg-violet-500/15 text-[var(--accent-violet)]',
}

import { isStale, monthsOld, agoText } from '../../utils/stale'

/** an investment's extra fields (kept as JSON text in the sheet, sometimes twice over) */
const dynOf = (i) => { try { let d = i.dynamicFields || {}; if (typeof d === 'string') d = JSON.parse(d); if (typeof d === 'string') d = JSON.parse(d); return d || {} } catch { return {} } }

export default function OtherInvestmentsTab() {
  const { selectedMember, member } = useFamily()
  const { otherInvList, liabilityList, addOtherInvestment, updateOtherInvestment, deleteOtherInvestment } = useData()
  const phone = useIsPhone()
  const { showToast, showBlockUI, hideBlockUI } = useToast()
  const confirm = useConfirm()
  const { mv } = useMask()

  const [modal, setModal] = useState(null)
  const [received, setReceived] = useState(null) // the EPF / PPF / NPS being marked as paid out
  const [gotBack, setGotBack] = useState(null)   // money lent: money received back
  useEditLink(otherInvList, 'investmentId', (i) => setModal({ edit: i }))
  const cashList = (otherInvList || []).filter((x) => isHeld(x) && /cash|saving/i.test(x.investmentType || ''))
  // an EPF / PPF / NPS paying out, or an FD or RD that has matured: "Received" moves its money to a savings entry
  const matured = (i) => { const d = dynOf(i).maturityDate; return /fixed deposit|^fd$|recurring|^rd$/i.test(i.investmentType || '') && !!d && new Date(d) <= new Date() }
  const canReceive = (i) => (otherKind(i) === 'retirement' || matured(i)) && (Number(i.currentValue) || 0) > 0
  async function saveReceived({ amount, dest, newName }) {
    const i = received
    showBlockUI('Saving...')
    try {
      const rest = Math.max(0, (Number(i.currentValue) || 0) - amount)
      const note = `Received ${formatINR(amount)} on ${new Date().toLocaleDateString('en-IN')}`
      // the cash is added first: if that fails, the EPF / PPF is still there (no money disappears)
      if (dest === 'new') {
        await addOtherInvestment({ investmentType: 'Cash / Savings', investmentCategory: 'Cash', investmentName: newName, familyMemberId: i.familyMemberId, familyMemberName: i.familyMemberName, familyMember: i.familyMemberId, investedAmount: amount, currentValue: amount, status: 'Active', notes: `From ${i.investmentType}` })
      } else if (dest !== 'none') {
        const c = cashList.find((x) => x.investmentId === dest)
        if (c) await updateOtherInvestment(c.investmentId, { ...c, familyMember: c.familyMemberId, investedAmount: (Number(c.investedAmount) || 0) + amount, currentValue: (Number(c.currentValue) || 0) + amount })
      }
      await updateOtherInvestment(i.investmentId, { ...i, familyMember: i.familyMemberId, currentValue: rest, status: rest > 0 ? 'Active' : matured(i) ? 'Matured' : 'Inactive', notes: [i.notes, note].filter(Boolean).join(' · ') })
      showToast(`${i.investmentType} marked received. Your goals plan now counts it as cash.`)
      setReceived(null)
    } catch (e) { showToast(e.message || 'Could not save', 'error') } finally { hideBlockUI() }
  }
  const metalPrices = useMetalPrices() // live gold / silver rate

  const { filtered, past, lentActive, lentClosed } = useMemo(() => {
    if (!otherInvList) return { filtered: [], past: [], lentActive: [], lentClosed: [] }
    const mine = (i) => selectedMember === 'all' || i.familyMemberId === selectedMember
    // money lent: its own table (still owed), and a list of the repaid or written off
    const lent = otherInvList.filter((i) => isLent(i) && mine(i))
    // still held: in the totals. Sold or matured: listed apart, not counted (as net worth, goals and buckets do)
    const active = otherInvList.filter((i) => isHeld(i) && mine(i) && !isLent(i)).map((i) => {
      // gold / silver held by weight: today's value at the live rate
      const df = dynOf(i)
      const live = metalLiveValue(i.investmentType, df, metalPrices)
      return live > 0 ? { ...i, currentValue: live, _live: true } : i
    })
    return { filtered: active, past: otherInvList.filter((i) => isPast(i) && mine(i) && !isLent(i)), lentActive: lent.filter(isHeld), lentClosed: lent.filter((i) => !isHeld(i) && i.status !== 'Inactive') }
  }, [otherInvList, selectedMember, metalPrices])
  const hasMetal = filtered.some((i) => i._live)


  const lent = lentTotals(lentRows(lentActive))
  const totalInvested = filtered.reduce((s, i) => s + (Number(i.investedAmount) > 1 ? Number(i.investedAmount) : Number(i.currentValue) || 0), 0) + lent.given
  const totalCurrent = filtered.reduce((s, i) => s + (Number(i.currentValue) || 0), 0) + lent.owed

  // Lookup linked liabilities
  const liabilityMap = useMemo(() => {
    const map = {}
    ;(liabilityList || []).forEach((l) => { map[l.liabilityId] = l })
    return map
  }, [liabilityList])
  if (otherInvList === null) return <PageLoading title="Loading investments" cards={5} />
  const linkedLoanTotal = filtered.reduce((s, i) => {
    if (!i.linkedLiabilityId) return s
    const ids = i.linkedLiabilityId.split(',').map(x => x.trim()).filter(Boolean)
    return s + ids.reduce((sum, id) => sum + (liabilityMap[id]?.outstandingBalance || 0), 0)
  }, 0)

  async function saveGotBack({ date, amount }) {
    const i = gotBack
    showBlockUI('Saving...')
    try {
      const next = afterReceiving(i, { date, amount })
      await updateOtherInvestment(i.investmentId, { ...i, familyMember: i.familyMemberId, dynamicFields: next.dynamicFields, currentValue: next.currentValue, status: next.status })
      showToast(next.status === 'Repaid' ? `${i.investmentName} has paid it all back` : `${rupees(amount)} received. ${rupees(next.owed)} is still owed.`)
      setGotBack(null)
    } catch (e) { showToast(e.message || 'Could not save', 'error') } finally { hideBlockUI() }
  }
  const lentProps = { active: lentActive, closed: lentClosed, member, mv, onEdit: (i) => setModal({ edit: i }), onGot: (i) => setGotBack(i), onAdd: () => setModal({ add: 'Money lent' }) }

  async function handleSave(data) {
    showBlockUI('Saving...')
    try {
      if (modal?.edit) { await updateOtherInvestment(modal.edit.investmentId, data) }
      else await addOtherInvestment(data)
      showToast(modal?.edit ? 'Investment updated' : 'Investment added')
      setModal(null)
    } catch (err) {
      showToast(err.message || 'Failed to save investment', 'error')
    } finally {
      hideBlockUI()
    }
  }

  async function handleDelete() {
    if (modal?.edit && await confirm('Deactivate this investment?', { title: 'Deactivate Investment', confirmLabel: 'Deactivate' })) {
      showBlockUI('Deactivating...')
      try {
        await deleteOtherInvestment(modal.edit.investmentId)
        showToast('Investment deactivated')
        setModal(null)
      } catch (err) {
        showToast(err.message || 'Failed to deactivate investment', 'error')
      } finally {
        hideBlockUI()
      }
    }
  }

  // values not updated for 3 months: net worth, goals and Need money use them
  const staleN = filtered.filter((i) => isStale(i)).length
  const staleNote = staleN > 0 ? (
    <p className={`${phone ? 'mx-4 mt-3 ' : ''}rounded-xl border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-[12.5px] leading-relaxed text-[var(--text-secondary)]`}>
      <b className="font-semibold text-amber-400">{staleN === 1 ? '1 value is' : `${staleN} values are`} 3 months old or more.</b> Your net worth, goals and Need money use these values, so keep them close to today's: tap one to update it.
    </p>
  ) : null
  return (
    <div className="space-y-4">
      {phone ? <SuspenseP fallback={null}><PhoneList
        top={<>{staleNote}{hasMetal && metalPrices?.gold24 > 0 ? (
          // live gold / silver rates, as on the laptop page
          <div className="mx-4 mt-3 rounded-xl border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-[12.5px] leading-relaxed">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span className="flex items-center gap-1.5 font-semibold text-amber-400"><span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" /> Live rates</span>
              <span>Gold 24K <b className="tabular-nums">₹{Math.round(metalPrices.gold24).toLocaleString('en-IN')}</b>/g</span>
              <span>22K <b className="tabular-nums">₹{Math.round(metalPrices.gold24 * 0.9166).toLocaleString('en-IN')}</b>/g</span>
              {metalPrices.silver999 > 0 && <span>Silver <b className="tabular-nums">₹{Math.round(metalPrices.silver999).toLocaleString('en-IN')}</b>/g</span>}
            </div>
            <div className="mt-0.5 text-[var(--ion-color-medium)]">Gold & silver entered by weight are valued at today&apos;s rate{metalPrices.stale ? ' (last known rate)' : ''}</div>
          </div>
        ) : null}</>}
        summary={[
          { label: 'Current value', value: formatINR(totalCurrent) },
          { label: 'Invested', value: formatINR(totalInvested) },
          { label: 'Returns', value: `${totalCurrent - totalInvested >= 0 ? '+' : ''}${formatINR(totalCurrent - totalInvested)}`, sub: totalInvested > 0 ? `${totalCurrent - totalInvested >= 0 ? '+' : ''}${(((totalCurrent - totalInvested) / totalInvested) * 100).toFixed(1)}%` : null, tone: totalCurrent - totalInvested >= 0 ? 'text-emerald-400' : 'text-rose-400' },
          linkedLoanTotal > 0 && { label: 'Linked loans', value: formatINR(linkedLoanTotal), tone: 'text-rose-400' },
          lent.owed > 0 && { label: 'Money lent', value: formatINR(lent.owed), sub: 'owed to you' },
          { label: 'Holdings', value: filtered.length },
        ].filter(Boolean)}
        onAdd={() => setModal('add')} addLabel="Add investment"
        empty={{ icon: Package, title: `No other investments${member ? ` for ${member.memberName}` : ' yet'}`, text: 'FD, EPF, PPF, NPS, gold, property.' }}
        groups={Object.entries(filtered.reduce((g, i) => { (g[i.investmentCategory || 'Other'] = g[i.investmentCategory || 'Other'] || []).push(i); return g }, {})).map(([cat, list]) => ({ title: cat, items: list.map((i) => {
          const pl = (i.currentValue || 0) - (i.investedAmount || 0)
          const loans = String(i.linkedLiabilityId || '').split(',').map((x) => liabilityMap[x.trim()]).filter(Boolean)
          return { key: i.investmentId, title: mv(i.investmentName, 'name'), sub: `${i.investmentType} · ${mv(i.familyMemberName, 'name')}`, sub2: `Invested ${formatINR(i.investedAmount)}`,
            chips: [...loans.map((l) => ({ text: `${l.liabilityType} ${formatINR(l.outstandingBalance)}`, color: '#fb7185' })), ...(isStale(i) ? [{ text: `Updated ${agoText(monthsOld(i))}`, color: '#fbbf24' }] : [])],
            value: formatINR(i.currentValue), note: i.investedAmount > 0 ? `${pl >= 0 ? '+' : ''}${formatINR(pl)}` : null, noteTone: pl >= 0 ? 'text-emerald-400' : 'text-rose-400', lead: { text: i.investmentType },
            ...(canReceive(i) ? { menu: [{ text: 'Edit', handler: () => setModal({ edit: i }) }, { text: 'Mark as received', handler: () => setReceived(i) }] } : { onClick: () => setModal({ edit: i }) }) }
        }) })).concat(past.length ? [{ title: 'Sold or matured · not counted', items: past.map((i) => ({ key: i.investmentId, title: mv(i.investmentName, 'name'),
          sub: `${i.investmentType} · ${mv(i.familyMemberName, 'name')}`, chips: [{ text: i.status, color: '#94a3b8' }], lead: { text: i.investmentType, color: '#94a3b8' },
          onClick: () => setModal({ edit: i }) })) }] : []).concat(lentPhoneGroups(lentProps))} /></SuspenseP> : (<>
      {filtered.length === 0 && lentActive.length === 0 ? (
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] py-12 flex flex-col items-center gap-3">
          <Package size={32} className="text-[var(--text-dim)]" />
          <p className="text-sm text-[var(--text-muted)]">No other investments{member ? ` for ${member.memberName}` : ''}</p>
          <button onClick={() => setModal('add')} className="text-xs font-semibold text-violet-400 hover:text-violet-300">
            Add an investment
          </button>
        </div>
      ) : (
        <>
          {hasMetal && metalPrices?.gold24 > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-amber-400"><span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> Live rates</span>
              <span className="text-[var(--text-primary)]">Gold 24K <b className="tabular-nums">₹{Math.round(metalPrices.gold24).toLocaleString('en-IN')}</b>/g</span>
              <span className="text-[var(--text-primary)]">22K <b className="tabular-nums">₹{Math.round(metalPrices.gold24 * 0.9166).toLocaleString('en-IN')}</b>/g</span>
              {metalPrices.silver999 > 0 && <span className="text-[var(--text-primary)]">Silver <b className="tabular-nums">₹{Math.round(metalPrices.silver999).toLocaleString('en-IN')}</b>/g</span>}
              <span className="text-[var(--text-dim)]">Gold & silver entered by weight are valued at today&apos;s rate{metalPrices.stale ? ' (last known rate)' : ''}</span>
            </div>
          )}

          {staleNote}
          {/* the shared summary card: value today big, returns (value minus invested) beside it */}
          <PageSummary
            hero={{ icon: Wallet, color: '#a78bfa', label: 'Current value', sub: 'What these investments are worth today', value: formatINR(totalCurrent) }}
            side={{ icon: totalCurrent >= totalInvested ? TrendingUp : TrendingDown, color: totalCurrent >= totalInvested ? '#34d399' : '#fb7185', label: 'Returns',
              sub: 'Current value minus invested', value: `${totalCurrent - totalInvested >= 0 ? '+' : ''}${formatINR(totalCurrent - totalInvested)}`,
              tone: toneOf(totalCurrent - totalInvested), pct: totalInvested > 0 ? ((totalCurrent - totalInvested) / totalInvested) * 100 : null }}
            items={[
              { icon: PiggyBank, color: '#38bdf8', label: 'Invested', value: formatINR(totalInvested) },
              linkedLoanTotal > 0 && { icon: CreditCard, color: '#fb7185', label: 'Linked loans', sub: 'Loans taken against these investments', value: formatINR(linkedLoanTotal), tone: 'down' },
              lent.owed > 0 && { icon: HandCoins, color: '#a3e635', label: 'Money lent', sub: 'Owed to you today, with interest', value: formatINR(lent.owed) },
              { icon: Package, color: '#94a3b8', label: 'Holdings', value: filtered.length },
            ]} />

          {/* Header with Add */}
          <div className="flex items-center justify-end px-1">
            <button onClick={() => setModal('add')} className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-violet-400 hover:text-violet-300 bg-[var(--bg-card)] border border-[var(--border)] rounded-lg transition-colors">
              <Plus size={14} /> Add Investment
            </button>
          </div>

          {/* Data Table (money lent has its own, below) */}
          {filtered.length > 0 && <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] overflow-hidden">
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm min-w-[720px]">
                <thead>
                  <tr className="border-b border-[var(--border-light)] bg-[var(--bg-inset)]">
                    <th className="text-left py-2.5 px-4 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Investment</th>
                    <th className="text-left py-2.5 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Category</th>
                    {!member && <th className="text-left py-2.5 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Member</th>}
                    <th className="text-right py-2.5 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Invested</th>
                    <th className="text-right py-2.5 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Current</th>
                    <th className="text-right py-2.5 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">P&L</th>
                    <th className="text-right py-2.5 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Linked Loan</th>
                    <th className="w-8 py-2.5 px-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((i) => {
                    const pl = (i.currentValue || 0) - (i.investedAmount || 0)
                    const up = pl >= 0
                    return (
                      <tr key={i.investmentId} className="border-b border-[var(--border-light)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors group">
                        <td className="py-2.5 px-4">
                          <p className="text-sm font-medium text-[var(--text-primary)]">{mv(i.investmentName, 'name')}</p>
                          <p className="text-xs text-[var(--text-dim)]">{i.investmentType}{isStale(i) && <span className="text-amber-400"> · updated {agoText(monthsOld(i))}</span>}</p>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${catBadge[i.investmentCategory] || 'bg-slate-500/15 text-[var(--text-muted)]'}`}>
                            {i.investmentCategory}
                          </span>
                        </td>
                        {!member && <td className="py-2.5 px-3 text-xs text-[var(--text-secondary)]">{mv(i.familyMemberName, 'name')}</td>}
                        <td className="py-2.5 px-3 text-right text-xs text-[var(--text-muted)] tabular-nums">{formatINR(i.investedAmount)}</td>
                        <td className="py-2.5 px-3 text-right text-xs font-semibold text-[var(--text-primary)] tabular-nums">{formatINR(i.currentValue)}</td>
                        <td className="py-2.5 px-3 text-right">
                          {i.investedAmount > 0 ? (
                            <span className={`text-xs font-semibold tabular-nums ${up ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>
                              {up ? '+' : ''}{formatINR(pl)}
                            </span>
                          ) : (
                            <span className="text-xs text-[var(--text-dim)]">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {(() => {
                            const ids = i.linkedLiabilityId ? i.linkedLiabilityId.split(',').map(x => x.trim()).filter(Boolean) : []
                            const loans = ids.map(id => liabilityMap[id]).filter(Boolean)
                            if (loans.length === 0) return <span className="text-xs text-[var(--text-dim)]">—</span>
                            return (
                              <div className="space-y-0.5">
                                {loans.map(loan => (
                                  <div key={loan.liabilityId}>
                                    <p className="text-xs font-semibold text-[var(--accent-rose)] tabular-nums">{formatINR(loan.outstandingBalance)}</p>
                                    <p className="text-xs text-[var(--text-dim)]">{loan.liabilityType}</p>
                                  </div>
                                ))}
                              </div>
                            )
                          })()}
                        </td>
                        <td className="py-2.5 px-2">
                          <span className="inline-flex items-center gap-1">
                          {canReceive(i) && <button onClick={() => setReceived(i)} title="It paid out: mark it received" className="flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded border border-[var(--border-light)] text-violet-400 hover:bg-violet-500/10"><ArrowDownToLine size={11} /> Received</button>}
                          <button onClick={() => setModal({ edit: i })} className="opacity-0 group-hover:opacity-100 p-1 rounded text-[var(--text-dim)] hover:text-[var(--text-primary)] transition-all">
                            <Pencil size={12} />
                          </button>
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile card list */}
            <div className="sm:hidden divide-y divide-[var(--row-divider)]">
              {filtered.map((i) => {
                const pl = (i.currentValue || 0) - (i.investedAmount || 0)
                const up = pl >= 0
                return (
                  <div key={i.investmentId} onClick={() => setModal({ edit: i })} className="px-4 py-3.5 hover:bg-[var(--bg-hover)] transition-colors cursor-pointer">
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <p className="text-sm font-medium text-[var(--text-primary)] break-words min-w-0 leading-snug">{mv(i.investmentName, 'name')}</p>
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full shrink-0 ${catBadge[i.investmentCategory] || 'bg-slate-500/15 text-[var(--text-muted)]'}`}>
                        {i.investmentCategory}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">{mv(i.familyMemberName, 'name')} · {i.investmentType}
                      {canReceive(i) && <button onClick={(e) => { e.stopPropagation(); setReceived(i) }} className="ml-2 px-2 py-0.5 text-[11px] font-semibold rounded border border-[var(--border-light)] text-violet-400">Received</button>}</p>
                    <div className="flex items-center justify-between mt-2.5">
                      <div>
                        <p className="text-xs text-[var(--text-dim)]">Invested</p>
                        <p className="text-sm text-[var(--text-muted)] tabular-nums mt-0.5">{formatINR(i.investedAmount)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-[var(--text-dim)]">Current</p>
                        <p className="text-sm font-semibold text-[var(--text-primary)] tabular-nums mt-0.5">{formatINR(i.currentValue)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-[var(--text-dim)]">P&L</p>
                        {i.investedAmount > 0 ? (
                          <p className={`text-sm font-semibold tabular-nums mt-0.5 ${up ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>
                            {up ? '+' : ''}{formatINR(pl)}
                          </p>
                        ) : (
                          <p className="text-xs text-[var(--text-dim)]">—</p>
                        )}
                      </div>
                    </div>
                    {(() => {
                      const ids = i.linkedLiabilityId ? i.linkedLiabilityId.split(',').map(x => x.trim()).filter(Boolean) : []
                      const loans = ids.map(id => liabilityMap[id]).filter(Boolean)
                      if (loans.length === 0) return null
                      return loans.map(loan => (
                        <div key={loan.liabilityId} className="mt-1.5 flex items-center justify-between bg-rose-500/5 rounded px-2 py-1">
                          <span className="text-xs text-[var(--text-dim)]">{loan.liabilityType}</span>
                          <span className="text-xs font-semibold text-[var(--accent-rose)] tabular-nums">{formatINR(loan.outstandingBalance)}</span>
                        </div>
                      ))
                    })()}
                  </div>
                )
              })}
            </div>
          </div>}
        </>
      )}
      {!phone && <MoneyLentList {...lentProps} />}
      {past.length > 0 && (
        <details className="oi-past rounded-xl border border-[var(--border)] bg-[var(--bg-card)]">
          <summary className="flex cursor-pointer select-none items-center gap-2 px-4 py-2.5 text-xs text-[var(--text-muted)]">
            <b className="font-semibold text-[var(--text-secondary)]">Sold or matured · {past.length}</b><span>not counted in the totals, net worth or goals</span>
          </summary>
          <div className="divide-y divide-[var(--border-light)] border-t border-[var(--border-light)]">
            {past.map((i) => (
              <button key={i.investmentId} type="button" onClick={() => setModal({ edit: i })} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-[var(--bg-hover)]">
                <span className="min-w-0 flex-1"><span className="block truncate text-sm text-[var(--text-secondary)]">{mv(i.investmentName, 'name')}</span>
                  <span className="block truncate text-xs text-[var(--text-dim)]">{i.investmentType}{!member ? ` · ${mv(i.familyMemberName, 'name')}` : ''}</span></span>
                <span className="shrink-0 rounded-full bg-slate-500/15 px-2 py-0.5 text-xs font-semibold text-[var(--text-muted)]">{i.status}</span>
                <Pencil size={12} className="shrink-0 text-[var(--text-dim)]" />
              </button>
            ))}
          </div>
        </details>
      )}

      </>)}
      <Modal open={!!received} onClose={() => setReceived(null)} title={`${received?.investmentType || ''} received`}>
        {received && <ReceivedForm inv={received} cashList={cashList} onSave={saveReceived} onCancel={() => setReceived(null)} />}
      </Modal>
      <Modal open={!!gotBack} onClose={() => setGotBack(null)} title="Got money back">
        {gotBack && <LentReceivedForm inv={gotBack} onSave={saveGotBack} onCancel={() => setGotBack(null)} />}
      </Modal>
      <Modal open={!!modal} onClose={() => setModal(null)} title={isLent(modal?.edit) || modal?.add === 'Money lent' ? (modal?.edit ? 'Money lent' : 'Add money lent') : modal?.edit ? 'Edit Investment' : 'Add Investment'} wide>
        <OtherInvestmentForm
          key={modal?.edit?.investmentId || modal?.add || 'add'}
          presetType={modal?.add && modal.add !== true ? modal.add : ''}
          initial={modal?.edit || undefined}
          onSave={handleSave}
          onDelete={modal?.edit ? handleDelete : undefined}
          onCancel={() => setModal(null)}
        />
      </Modal>
    </div>
  )
}

