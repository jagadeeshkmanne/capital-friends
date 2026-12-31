// Investments: all of them together (/investments/all), and a page for each kind besides mutual funds and stocks: EPF, PPF,
// NPS, deposits, bonds, gold, real estate and the rest (/investments/<kind>, utils/otherKinds.js). This file has the data
// and the dialogs (add, edit, paid out, money received back); screens.jsx draws the pages, model.js adds them up.
import { lazy, Suspense, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import '../mf/mf.css'
import './others.css'
import { formatINR } from '../../../data/familyData'
import { useFamily } from '../../../context/FamilyContext'
import { useData } from '../../../context/DataContext'
import { useToast } from '../../../context/ToastContext'
import { useConfirm } from '../../../context/ConfirmContext'
import { useMask } from '../../../context/MaskContext'
import { useIsPhone } from '../../../components/native'
import Modal from '../../../components/Modal'
import PageLoading from '../../../components/PageLoading'
import OtherInvestmentForm from '../../../components/forms/OtherInvestmentForm'
import ReceivedForm from '../../../components/forms/ReceivedForm'
import { LentReceivedForm } from '../../../components/forms/MoneyLentForm'
import MoneyLentList, { lentPhoneGroups } from '../../accounts/MoneyLentList'
import { useEditLink } from '../../accounts/accountKit'
import { otherKind } from '../../../utils/goalPool'
import { useMetalPrices } from '../../../utils/metals'
import { useNps } from '../../../hooks/useNps'
import { isHeld } from '../../../utils/held'
import { isLent, afterReceiving, rupees } from '../../../utils/moneyLent'
import { kindByKey, kindOf, kindPath } from '../../../utils/otherKinds'
import { ppfOn } from '../../../utils/ppf'
import { buildOthers, marketTotals, dynOf, dateOf, daysTo } from './model'
import { AllInvestments, KindPage, AccountPage, AddPicker } from './screens'
import { addWordOf } from './model'
const PhoneList = lazy(() => import('../../../phone/PhoneList'))

export default function OtherInvestments() {
  const { kind: slug } = useParams()
  const [sp, setSp] = useSearchParams()
  const navigate = useNavigate(), location = useLocation()
  const phone = useIsPhone()
  const { selectedMember, member } = useFamily()
  const data = useData()
  const { otherInvList, liabilityList, addOtherInvestment, updateOtherInvestment, deleteOtherInvestment } = data
  const { showToast, showBlockUI, hideBlockUI } = useToast()
  const confirm = useConfirm()
  const { mv } = useMask()
  const [modal, setModal] = useState(null)       // { add: type } or { edit: investment }
  const [received, setReceived] = useState(null) // the EPF, PPF, NPS or matured deposit being marked as paid out
  const [gotBack, setGotBack] = useState(null)   // money lent: money received back
  useEditLink(otherInvList, 'investmentId', (i) => setModal({ edit: i }))
  const metals = useMetalPrices()                // live gold and silver rate
  const { rows: npsRows } = useNps(slug === 'nps')
  const v = useMemo(() => buildOthers({ list: otherInvList, member: selectedMember, metals, liabilities: liabilityList, npsRows }), [otherInvList, selectedMember, metals, liabilityList, npsRows])
  const { mfPortfolios, mfHoldings, stockPortfolios, stockHoldings } = data
  const market = useMemo(() => marketTotals({ mfPortfolios, mfHoldings, stockPortfolios, stockHoldings, member: selectedMember }), [mfPortfolios, mfHoldings, stockPortfolios, stockHoldings, selectedMember])
  if (otherInvList === null) return <PageLoading title="Loading investments" cards={5} />

  // an EPF, PPF or NPS paying out, or a deposit that has matured: "Received" moves its money to a savings entry
  const matured = (i) => { const d = dateOf(dynOf(i).maturityDate); return kindOf(i) === 'deposits' && !!d && daysTo(d) <= 0 }
  const canReceive = (i) => (otherKind(i) === 'retirement' || matured(i)) && (Number(i.currentValue) || 0) > 0
  const cashList = otherInvList.filter((x) => isHeld(x) && kindOf(x) === 'cash')
  const run = async (work, done, failed) => {
    showBlockUI('Saving...')
    try { done(await work()) } catch (e) { showToast(e.message || failed, 'error') } finally { hideBlockUI() }
  }
  const saveReceived = ({ amount, dest, newName }) => run(async () => {
    const i = received, rest = Math.max(0, (Number(i.currentValue) || 0) - amount)
    const note = `Received ${formatINR(amount)} on ${new Date().toLocaleDateString('en-IN')}`
    // the cash is added first: if that fails, the EPF or PPF is still there (no money disappears)
    if (dest === 'new') await addOtherInvestment({ investmentType: 'Cash / Savings', investmentCategory: 'Cash', investmentName: newName, familyMemberId: i.familyMemberId, familyMemberName: i.familyMemberName, familyMember: i.familyMemberId, investedAmount: amount, currentValue: amount, notes: `From ${i.investmentName}` })
    else if (dest !== 'none') {
      const c = cashList.find((x) => x.investmentId === dest)
      if (c) await updateOtherInvestment(c.investmentId, { ...c, familyMember: c.familyMemberId, investedAmount: (Number(c.investedAmount) || 0) + amount, currentValue: (Number(c.currentValue) || 0) + amount })
    }
    // part of a PPF taken out: one more line in its transactions, so its balance and its interest follow
    const d = dynOf(i), day = new Date(), out = kindOf(i) === 'ppf' && rest > 0 && ppfOn(i).ok ? { dynamicFields: { ...d, paid: [...(d.paid || []), [`${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`, -amount]] } } : {}
    await updateOtherInvestment(i.investmentId, { ...i, ...out, familyMember: i.familyMemberId, currentValue: rest, status: rest > 0 ? 'Active' : matured(i) ? 'Matured' : 'Inactive', notes: [i.notes, note].filter(Boolean).join(' · ') })
    return i
  }, (i) => { showToast(`${i.investmentType} marked received. Your goals plan now counts it as cash.`); setReceived(null) }, 'Could not save')
  const saveGotBack = ({ date, amount }) => run(async () => {
    const i = gotBack, next = afterReceiving(i, { date, amount })
    await updateOtherInvestment(i.investmentId, { ...i, familyMember: i.familyMemberId, dynamicFields: next.dynamicFields, currentValue: next.currentValue, status: next.status })
    return { i, next }
  }, ({ i, next }) => { showToast(next.status === 'Repaid' ? `${i.investmentName} has paid it all back` : `${rupees(amount)} received. ${rupees(next.owed)} is still owed.`); setGotBack(null) }, 'Could not save')
  const handleSave = (d) => run(() => (modal?.edit ? updateOtherInvestment(modal.edit.investmentId, d) : addOtherInvestment(d)), () => {
    showToast(modal?.edit ? 'Investment updated' : 'Investment added')
    // a new one opens the page of its kind
    if (!modal?.edit && !modal?.stay) navigate(kindPath(kindOf(d)))
    setModal(null)
  }, 'Could not save the investment')
  const handleDelete = async () => {
    if (!modal?.edit || !(await confirm('Take this investment off your list?', { title: 'Remove investment', confirmLabel: 'Remove' }))) return
    await run(() => deleteOtherInvestment(modal.edit.investmentId), () => { showToast('Investment removed'); setModal(null) }, 'Could not remove the investment')
  }

  const k = kindByKey(slug), picking = sp.get('add') === '1'
  const shutPicker = () => { const n = new URLSearchParams(sp); n.delete('add'); setSp(n, { replace: true }) }
  const props = { v, market, metals, member, mv, everyone: selectedMember === 'all', phone, canReceive, onReceive: setReceived, edit: (i) => setModal({ edit: i }), add: (type) => setModal({ add: type }), pick: () => setSp({ add: '1' }, { replace: true }), go: navigate }
  // an EPF, PPF or NPS account, or a deposit, has its own page (?p=…), opened from the list and going back to it, as a portfolio does
  const one = k && ['epf', 'ppf', 'nps', 'deposits'].includes(k.key) && sp.get('p') ? v.kind(k.key)?.rows.find((r) => r.id === sp.get('p')) : null
  const open = (q) => setSp(q, { state: { cfFrom: sp.toString() } }), back = () => (location.state?.cfFrom != null ? navigate(-1) : setSp({}, { replace: true }))
  const toList = () => (location.state?.cfFrom === '' ? navigate(-1) : setSp({}, { replace: true }))
  const lentProps = { active: v.lent, closed: v.lentClosed, member, mv, onEdit: (i) => setModal({ edit: i }), onGot: setGotBack, onAdd: () => setModal({ add: 'Money lent' }) }
  const lentList = phone ? <Suspense fallback={null}><PhoneList summary={[]} groups={lentPhoneGroups(lentProps)} /></Suspense> : <MoneyLentList {...lentProps} />
  const form = modal?.edit || modal?.add
  return (
    <>
      {one ? <AccountPage key={one.id} k={k} r={one} {...props} back={back} toList={toList} /> : k ? <KindPage key={k.key} k={k} {...props} open={open} lentList={lentList} /> : <AllInvestments {...props} />}
      <Modal open={picking && !form} onClose={shutPicker} title="Add an investment">{picking && <AddPicker onPick={(type, to) => { if (to) navigate(to); else { shutPicker(); setModal({ add: type }) } }} />}</Modal>
      <Modal open={!!received} onClose={() => setReceived(null)} title={`${received?.investmentType || ''} received`}>
        {received && <ReceivedForm inv={received} cashList={cashList} onSave={saveReceived} onCancel={() => setReceived(null)} />}
      </Modal>
      <Modal open={!!gotBack} onClose={() => setGotBack(null)} title="Got money back">
        {gotBack && <LentReceivedForm inv={gotBack} onSave={saveGotBack} onCancel={() => setGotBack(null)} />}
      </Modal>
      <Modal open={!!form} onClose={() => setModal(null)} title={isLent(modal?.edit) || modal?.add === 'Money lent' ? (modal?.edit ? 'Money lent' : 'Add money lent') : modal?.edit ? addWordOf(kindOf(modal.edit)).replace(/^Add (an? )?/, 'Edit ') : modal?.add ? addWordOf(kindOf({ investmentType: modal.add })) : ''} wide>
        <OtherInvestmentForm key={modal?.edit?.investmentId || modal?.add || 'add'} presetType={modal?.add || ''} initial={modal?.edit || undefined} onSave={handleSave} onDelete={modal?.edit ? handleDelete : undefined} onCancel={() => setModal(null)} />
      </Modal>
    </>
  )
}
