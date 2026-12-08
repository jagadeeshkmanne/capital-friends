import { useState } from 'react'
import { useData } from '../../context/DataContext'
import { FormField, FormInput, FormSelect } from '../Modal'
import { AlertTriangle, ChevronDown } from 'lucide-react'
import { useIsPhone } from '../native'
import { useMask } from '../../context/MaskContext'
import { useMaskText } from '../../hooks/useMaskText'

export default function MFPortfolioForm({ initial, onSave, onDelete, onCancel }) {
  const { mv } = useMask()
  const mt = useMaskText()
  const [nameFocus, setNameFocus] = useState(false)
  const { activeMembers, activeInvestmentAccounts } = useData()
  const isEdit = !!initial
  const phone = useIsPhone()

  const [form, setForm] = useState({
    portfolioName: (initial?.portfolioName || '').replace(/^PFL-/, ''),
    investmentAccountId: initial?.investmentAccountId || '',
    ownerId: initial?.ownerId || '',
    initialInvestment: initial?.initialInvestment || 0,
    sipTarget: initial?.sipTarget || '',
    lumpsumTarget: initial?.lumpsumTarget || '',
    rebalanceThreshold: initial ? (initial.rebalanceThreshold * 100) : 5,
    skipRebalance: initial?.skipRebalance || false,
  })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [showDeactivateConfirm, setShowDeactivateConfirm] = useState(false)

  function set(key, val) {
    setForm((f) => ({ ...f, [key]: val }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  function setOwner(val) {
    setForm((f) => ({ ...f, ownerId: val, investmentAccountId: '' }))
    setErrors((e) => ({ ...e, ownerId: undefined }))
  }

  // Investment accounts for selected member
  const mfAccounts = activeInvestmentAccounts
    .filter((a) => form.ownerId ? a.memberId === form.ownerId : true)
    .map((a) => ({ value: a.accountId, label: `${mv(a.accountName, 'name')} - ${a.platformBroker}` }))

  const memberOptions = activeMembers.map((m) => ({ value: m.memberId, label: `${mv(m.memberName, 'name')} (${m.relationship})` }))

  function validate() {
    const e = {}
    if (!form.portfolioName.trim()) e.portfolioName = 'Required'
    if (!form.ownerId) e.ownerId = 'Required'
    if (!form.investmentAccountId) e.investmentAccountId = 'Required'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function handleSubmit() {
    if (!validate()) return
    setSaving(true)
    try {
      // Resolve account name from ID — GAS expects investmentAccount (name), not investmentAccountId
      const selectedAccount = activeInvestmentAccounts.find((a) => a.accountId === form.investmentAccountId)
      const accountLabel = selectedAccount ? `${selectedAccount.accountName} - ${selectedAccount.platformBroker}` : form.investmentAccountId
      await onSave({
        ...form,
        investmentAccount: accountLabel,
        initialInvestment: Number(form.initialInvestment) || 0,
        sipTarget: Number(form.sipTarget) || 0,
        lumpsumTarget: Number(form.lumpsumTarget) || 0,
        rebalanceThreshold: Number(form.rebalanceThreshold),  // Send as percentage — GAS divides by 100
        skipRebalance: form.skipRebalance,
      })
    } finally { setSaving(false) }
  }

  if (phone) return (
    <PhoneForm {...{ form, set, setOwner, errors, isEdit, onDelete, saving, handleSubmit, mt, nameFocus, setNameFocus, mfAccounts, showDeactivateConfirm, setShowDeactivateConfirm }}
      members={activeMembers.map((m) => ({ id: m.memberId, name: mv(m.memberName, 'name') }))} />
  )

  return (
    <div className="space-y-5">
      <FormField label="Portfolio Name" required error={errors.portfolioName}>
        <FormInput value={nameFocus ? form.portfolioName : mt(form.portfolioName)} onFocus={() => setNameFocus(true)} onBlur={() => setNameFocus(false)} onChange={(v) => set('portfolioName', v)} placeholder="e.g., Long Term Wealth" />
      </FormField>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Owner" required error={errors.ownerId}>
          <FormSelect value={form.ownerId} onChange={setOwner} options={memberOptions} placeholder="Select member..." />
        </FormField>
        <FormField label="Investment Account" required error={errors.investmentAccountId}>
          <FormSelect value={form.investmentAccountId} onChange={(v) => set('investmentAccountId', v)} options={mfAccounts} placeholder={form.ownerId ? (mfAccounts.length ? 'Select account...' : 'No MF accounts') : 'Select owner first...'} />
        </FormField>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <FormField label="SIP Target (₹/month)">
          <FormInput type="number" value={form.sipTarget} onChange={(v) => set('sipTarget', v)} placeholder="e.g., 50000" />
        </FormField>
        <FormField label="Lumpsum Target (₹)">
          <FormInput type="number" value={form.lumpsumTarget} onChange={(v) => set('lumpsumTarget', v)} placeholder="e.g., 200000" />
        </FormField>
      </div>

      <div className="flex items-center gap-3">
        <label className="text-xs font-semibold text-[var(--text-muted)] whitespace-nowrap">Rebalance Threshold</label>
        <div className="w-20 shrink-0">
          <input
            type="number"
            value={form.rebalanceThreshold}
            onChange={(e) => set('rebalanceThreshold', e.target.value)}
            placeholder="5"
            disabled={form.skipRebalance}
            className="w-full px-3 py-2 text-sm bg-[var(--bg-input)] border border-[var(--border-input)] rounded-lg text-[var(--text-primary)] text-center focus:outline-none focus:border-[var(--sidebar-active-text)] focus:ring-1 focus:ring-[var(--sidebar-active-text)] transition-colors disabled:opacity-40"
          />
        </div>
        <span className="text-xs text-[var(--text-dim)]">%</span>
      </div>

      <label className="flex items-center gap-3 cursor-pointer select-none">
        <div
          role="switch"
          aria-checked={form.skipRebalance}
          onClick={() => set('skipRebalance', !form.skipRebalance)}
          className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${form.skipRebalance ? 'bg-amber-500' : 'bg-[var(--border-input)]'}`}
        >
          <div className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${form.skipRebalance ? 'translate-x-4' : ''}`} />
        </div>
        <div>
          <span className="text-xs font-semibold text-[var(--text-muted)]">Skip Rebalance Alerts</span>
          <p className="text-[10px] text-[var(--text-dim)] mt-0.5">Hide this portfolio from rebalance alerts on dashboard and MF page</p>
        </div>
      </label>

      {!isEdit && (
        <FormField label="Initial Investment (₹)">
          <FormInput type="number" value={form.initialInvestment} onChange={(v) => set('initialInvestment', v)} placeholder="0 if unknown" />
        </FormField>
      )}

      {isEdit && onDelete && showDeactivateConfirm && (
        <div className="flex items-center gap-3 px-3 py-2.5 bg-rose-500/10 border border-rose-500/20 rounded-lg">
          <AlertTriangle size={15} className="text-rose-400 shrink-0" />
          <p className="text-xs text-rose-300/90 flex-1">This will deactivate the portfolio and hide it from views. Are you sure?</p>
          <div className="flex gap-2 shrink-0">
            <button onClick={() => setShowDeactivateConfirm(false)} className="px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded transition-colors">
              No
            </button>
            <button onClick={onDelete} className="px-2.5 py-1 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded transition-colors">
              Yes, Deactivate
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between pt-4 mt-4 border-t border-[var(--border-light)]">
        {isEdit && onDelete ? (
          <button
            onClick={() => setShowDeactivateConfirm(true)}
            disabled={saving}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-400 border border-amber-500/30 hover:bg-amber-500/15 hover:border-amber-500/50 rounded-lg transition-colors disabled:opacity-40"
          >
            <AlertTriangle size={13} />
            Deactivate
          </button>
        ) : <div />}
        <div className="flex items-center gap-2">
          <button onClick={onCancel} disabled={saving} className="px-4 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-lg hover:bg-[var(--bg-hover)] transition-colors disabled:opacity-40">
            Cancel
          </button>
          <button onClick={handleSubmit} disabled={saving} className="px-5 py-2 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors disabled:opacity-50 flex items-center gap-1.5">
            {saving && <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
            {saving ? 'Saving...' : isEdit ? 'Update' : 'Create Portfolio'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Phones: the redesigned form (chips for the owner, one card for the rebalance settings, big button at the bottom) ──
const ACC = '#00b386', CARD = { background: '#182039', borderColor: '#242d4a' }
const Lab = ({ children, err }) => <div className="mx-0.5 mt-3.5 mb-1.5 flex justify-between text-[12px] font-semibold text-slate-400"><span>{children}</span>{err && <span className="text-rose-400">{err}</span>}</div>
const inputCls = 'h-[46px] w-full rounded-[14px] border px-3 text-[14px] text-slate-100 placeholder:text-slate-500 focus:outline-none'
function PhoneForm({ form, set, setOwner, errors, isEdit, onDelete, saving, handleSubmit, mt, nameFocus, setNameFocus, mfAccounts, showDeactivateConfirm, setShowDeactivateConfirm, members }) {
  const num = (v) => String(v ?? '').replace(/[^0-9]/g, '')
  return (
    <div className="pb-2">
      <Lab err={errors.portfolioName}>Portfolio name</Lab>
      <input value={nameFocus ? form.portfolioName : mt(form.portfolioName)} onFocus={() => setNameFocus(true)} onBlur={() => setNameFocus(false)} onChange={(e) => set('portfolioName', e.target.value)}
        placeholder="e.g., Long Term Wealth" className={inputCls} style={CARD} />
      <Lab err={errors.ownerId}>Whose is it?</Lab>
      <div className="flex flex-wrap gap-2">
        {members.map((m) => {
          const on = form.ownerId === m.id
          return (
            <button key={m.id} type="button" onClick={() => setOwner(m.id)} className="flex h-9 items-center gap-2 rounded-full border pl-1.5 pr-3.5 text-[13px] font-semibold"
              style={on ? { background: 'rgba(0,179,134,.14)', borderColor: 'rgba(0,179,134,.6)', color: '#f1f5f9' } : { background: '#141b31', borderColor: '#242d4a', color: '#aeb7c7' }}>
              <span className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold" style={{ background: on ? ACC : '#2a3352', color: '#fff' }}>{String(m.name || '?').charAt(0).toUpperCase()}</span>{m.name}
            </button>
          )
        })}
      </div>
      <Lab err={errors.investmentAccountId}>Investment account</Lab>
      <label className="relative block">
        <select value={form.investmentAccountId} onChange={(e) => set('investmentAccountId', e.target.value)} className={`${inputCls} appearance-none pr-9`} style={CARD} disabled={!form.ownerId && !mfAccounts.length}>
          <option value="">{form.ownerId ? (mfAccounts.length ? 'Select account…' : 'No account for this member') : 'Pick whose it is first'}</option>
          {mfAccounts.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
        </select>
        <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
      </label>
      <div className="grid grid-cols-2 gap-2.5">
        <div><Lab>Monthly SIP target</Lab><input inputMode="numeric" value={form.sipTarget} onChange={(e) => set('sipTarget', num(e.target.value))} placeholder="₹ e.g. 50,000" className={inputCls} style={CARD} /></div>
        <div><Lab>Lump sum target</Lab><input inputMode="numeric" value={form.lumpsumTarget} onChange={(e) => set('lumpsumTarget', num(e.target.value))} placeholder="₹ e.g. 2,00,000" className={inputCls} style={CARD} /></div>
      </div>
      {!isEdit && (<><Lab>Already invested (optional)</Lab><input inputMode="numeric" value={form.initialInvestment || ''} onChange={(e) => set('initialInvestment', num(e.target.value))} placeholder="₹ 0 if you will import later" className={inputCls} style={CARD} /></>)}
      <div className="mt-4 rounded-[14px] border px-3" style={CARD}>
        <div className={`flex items-center gap-3 py-3 ${form.skipRebalance ? 'opacity-50' : ''}`}>
          <div className="flex-1"><div className="text-[14px] font-semibold text-slate-100">Rebalance alert at</div><div className="mt-0.5 text-[11.5px] text-slate-400">Flag a fund when its share moves this far from target</div></div>
          <div className="flex items-center overflow-hidden rounded-[10px] border" style={{ borderColor: '#2a3456' }}>
            <button type="button" disabled={form.skipRebalance} onClick={() => set('rebalanceThreshold', Math.max(1, Number(form.rebalanceThreshold || 5) - 1))} className="h-8 w-7 text-slate-300">−</button>
            <span className="w-9 text-center text-[14px] font-bold tabular-nums text-slate-100">{Number(form.rebalanceThreshold || 0)}%</span>
            <button type="button" disabled={form.skipRebalance} onClick={() => set('rebalanceThreshold', Math.min(50, Number(form.rebalanceThreshold || 5) + 1))} className="h-8 w-7 text-slate-300">+</button>
          </div>
        </div>
        <button type="button" role="switch" aria-checked={form.skipRebalance} onClick={() => set('skipRebalance', !form.skipRebalance)} className="flex w-full items-center gap-3 border-t py-3 text-left" style={{ borderColor: '#222a44' }}>
          <div className="flex-1"><div className="text-[14px] font-semibold text-slate-100">Skip rebalance alerts</div><div className="mt-0.5 text-[11.5px] text-slate-400">Never flag this portfolio as drifted</div></div>
          <span className="relative h-[22px] w-10 shrink-0 rounded-full" style={{ background: form.skipRebalance ? '#f59e0b' : '#2a3456' }}><span className="absolute top-0.5 h-[18px] w-[18px] rounded-full bg-white transition-all" style={{ left: form.skipRebalance ? 20 : 2 }} /></span>
        </button>
      </div>
      {isEdit && onDelete && (
        <div className="mt-5 rounded-[14px] border px-3 py-3" style={CARD}>
          {showDeactivateConfirm ? (
            <div className="flex items-center gap-2.5">
              <AlertTriangle size={16} className="shrink-0 text-rose-400" />
              <p className="flex-1 text-[12px] text-rose-300">Deactivate this portfolio and hide it everywhere?</p>
              <button type="button" onClick={() => setShowDeactivateConfirm(false)} className="px-2 py-1 text-[12.5px] text-slate-300">No</button>
              <button type="button" onClick={onDelete} className="rounded-lg bg-rose-600 px-2.5 py-1 text-[12.5px] font-semibold text-white">Yes</button>
            </div>
          ) : (
            <button type="button" onClick={() => setShowDeactivateConfirm(true)} disabled={saving} className="w-full text-left">
              <div className="text-[13.5px] font-semibold text-rose-400">Delete portfolio</div>
              <div className="mt-0.5 text-[11.5px] text-slate-400">Hides it and its funds from the app. Asks to confirm.</div>
            </button>
          )}
        </div>
      )}
      <div className="sticky bottom-0 -mx-1 mt-5 bg-[#0d1322] px-1 pt-2 pb-1">
        <button type="button" onClick={handleSubmit} disabled={saving} className="flex h-[50px] w-full items-center justify-center gap-2 rounded-[14px] text-[15px] font-bold text-white disabled:opacity-60" style={{ background: ACC }}>
          {saving && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />}{saving ? 'Saving…' : isEdit ? 'Save changes' : 'Create portfolio'}
        </button>
      </div>
    </div>
  )
}
