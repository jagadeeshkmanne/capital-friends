// Income & expenses: two tabs. Monthly plan is a usual month (BudgetTab: the emergency fund, retirement and Need money use
// it). Actual spending is what really happened, from statements and cash added by hand (spending/SpendingTab). One never
// changes the other by itself.
import { useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ClipboardList, FileUp, History, Plus, ReceiptIndianRupee } from 'lucide-react'
import '../investments/mf/mf.css'
import '../reports/reports.css'
import './spending/spending.css'
import './spending/when.css'
import Modal, { FormActions } from '../../components/Modal'
import { useIsPhone } from '../../components/native'
import { useConfirm } from '../../context/ConfirmContext'
import { useFamily } from '../../context/FamilyContext'
import { useMask } from '../../context/MaskContext'
import { useToast } from '../../context/ToastContext'
import { useBudget } from '../../hooks/useBudget'
import useSpending from '../../hooks/useSpending'
import { perMonth } from '../../utils/budget'
import { unknownNames } from '../../utils/statement/entries'
import { Strip, Tabs, useFmt } from '../investments/mf/ui'
import BudgetTab from './BudgetTab'
import EntryForm from './spending/EntryForm'
import Imported from './spending/Imported'
import SortNames from './spending/SortNames'
import SpendingTab from './spending/SpendingTab'

export default function IncomeExpenses() {
  const [sp, setSp] = useSearchParams(), tab = sp.get('tab') === 'spending' ? 'spending' : 'plan', phone = useIsPhone(), navigate = useNavigate(), loc = useLocation(), { selectedMember, familyMembers } = useFamily(), { mv } = useMask(), { rs } = useFmt(), { showToast } = useToast(), confirm = useConfirm(), { b, t, live } = useBudget()
  const S = useSpending(tab === 'spending'), [inline, setInline] = useState(false), [box, setBox] = useState(null), [busy, setBusy] = useState(false), [picks, setPicks] = useState({}), [added, setAdded] = useState(loc.state?.added || null)   // box: 'add' | 'sort' | 'imported' | an entry
  const people = familyMembers.map((m) => ({ id: m.memberId, name: m.memberName, first: String(m.memberName || '').trim().split(/\s+/)[0] || 'Member' })), full = S.ready && S.list.length > 0, toImport = () => navigate('/accounts/import-statement'), acts = tab === 'spending' && full ? [{ label: 'Import statements', icon: FileUp, onClick: toImport }, { label: 'Cash spend', icon: Plus, onClick: () => setBox('add') }, { label: 'Imported', icon: History, onClick: () => setBox('imported') }] : []
  const run = async (job, say, stay) => { setBusy(true); try { await job(); if (!stay) setBox(null); if (say) showToast(say) } catch (e) { showToast(e.message || 'Could not save. Please try again.', 'error') } finally { setBusy(false) } }
  const names = box === 'sort' ? unknownNames(S.list) : [], sorted = names.filter((x) => picks[x.id])
  const saveSorted = () => { const ids = new Map(); for (const x of sorted) ids.set(picks[x.id], [...(ids.get(picks[x.id]) || []), ...x.ids]); return run(() => S.edit([...ids].map(([cat, l]) => ({ ids: l, set: { cat } })), Object.fromEntries(sorted.map((x) => [x.key, picks[x.id]]))), `${sorted.length} ${sorted.length === 1 ? 'name' : 'names'} sorted`) }
  const drop = async () => { const e = box; if (await confirm(`Delete ${mv(e.name, 'name')}, ${rs(Math.abs(e.amount))}?`, { title: 'Delete this entry', confirmLabel: 'Delete' })) run(() => S.remove({ ids: [e.id] }), 'Deleted') }
  const take = async (what, say, last) => { if (await confirm(say, { title: 'Delete', confirmLabel: 'Delete' })) { setAdded(null); run(() => S.remove(what), 'Deleted', !last) } }
  const undo = async () => { if (await confirm(`Take out the ${added.n} entries of the last import?`, { title: 'Undo the import', confirmLabel: 'Take out' })) run(async () => { await S.remove({ imps: added.imps }); setAdded(null) }, 'The import is undone') }
  return (<>
    <div className="mf-page">
      {phone && acts.length > 0 && <Strip items={acts} />}
      <Tabs items={[['plan', 'Monthly plan', null, ClipboardList], ['spending', 'Actual spending', null, ReceiptIndianRupee]]} cur={tab} onPick={(k) => { const n = new URLSearchParams(sp); if (k === 'plan') n.delete('tab'); else n.set('tab', k); setSp(n, { replace: true }) }} actions={acts} onInline={setInline} />
      {!phone && !inline && acts.length > 0 && <Strip items={acts} />}
    </div>
    {tab === 'plan' ? <BudgetTab /> : <div className="mf-page"><SpendingTab S={S} member={selectedMember} people={people} phone={phone} mv={mv} added={added} onUndo={undo} onSeen={() => setAdded(null)} onImport={toImport} onAdd={() => setBox('add')} onEdit={setBox} onSort={() => { setPicks({}); setBox('sort') }} onPlan={(x) => navigate('/accounts/budget', { state: { plan: x.income ? { income: true, kinds: [x.kind], who: x.who, name: x.name, amount: x.real } : { kinds: x.kinds, amount: x.real } } })} planTotal={t?.out || 0} plan={(b?.expenses || []).filter(live).map((r) => ({ kind: r.kind, month: perMonth(r) }))} income={(b?.income || []).filter(live).map((r) => ({ kind: r.kind, member: r.member, month: perMonth(r) }))} /></div>}
    <Modal open={!!box && box !== 'sort' && box !== 'imported'} onClose={() => setBox(null)} title={box === 'add' ? 'Add a cash spend' : box ? mv(box.name, 'name') : ''}>
      {box && box !== 'sort' && box !== 'imported' && <EntryForm key={box.id || 'add'} e={box === 'add' ? null : box} list={S.list} people={people} who={selectedMember === 'all' ? '' : selectedMember} accounts={Object.keys(S.accounts)} busy={busy} rs={rs} mv={mv} onSave={(changes, rules) => run(() => S.edit(changes, rules), changes.length > 1 ? `Saved for all ${changes.reduce((n, c) => n + c.ids.length, 0)}` : 'Saved')} onAdd={(e) => run(() => S.add({ entries: [e] }), 'Added')} onDelete={drop} onCancel={() => setBox(null)} />}
    </Modal>
    <Modal open={box === 'imported'} onClose={() => setBox(null)} title="Imported statements">
      {box === 'imported' && <Imported S={S} people={people} busy={busy} mv={mv} onDelete={take} onWho={(a, who) => run(() => S.edit([{ ids: S.list.filter((e) => e.acc === a.acc).map((e) => e.id), set: { who } }]), 'Saved', true)} />}
    </Modal>
    <Modal open={box === 'sort'} onClose={() => setBox(null)} title="What were these for?">
      {box === 'sort' && <><SortNames names={names} value={picks} onPick={(x, k) => setPicks((p) => ({ ...p, [x.id]: k }))} rs={rs} mv={mv} few={10} /><div className="ef-b"><FormActions bar onCancel={() => setBox(null)} onSubmit={saveSorted} submitLabel={sorted.length ? `Save ${sorted.length}` : 'Save'} disabled={!sorted.length} loading={busy} /></div></>}
    </Modal>
  </>)
}
