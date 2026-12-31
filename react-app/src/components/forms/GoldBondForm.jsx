// Add or change a government gold bond (Sovereign Gold Bond): pick its series (utils/goldBonds.js), whose it is and the grams.
// Its interest and maturity date come with the series; its value is the grams at today's gold price.
import { useState } from 'react'
import { Search, ScrollText, ChevronRight, X } from 'lucide-react'
import { FormField, FormInput, FormSelect, FormTextarea, FormActions } from '../Modal'
import { findGoldBonds, goldBondOf } from '../../utils/goldBonds'
import { metalLiveValue, useMetalPrices } from '../../utils/metals'
import './bond-form.css'

const TYPE = 'Sovereign Gold Bond', MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const day = (iso) => { const [y, m, d] = String(iso || '').slice(0, 10).split('-').map(Number); return y && m && d ? `${d} ${MON[m - 1]} ${y}` : '' }
const rs = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN')
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const parse = (raw) => { try { let d = raw || {}; if (typeof d === 'string') d = JSON.parse(d); if (typeof d === 'string') d = JSON.parse(d); return d && typeof d === 'object' ? d : {} } catch { return {} } }

export default function GoldBondForm({ initial, member, memberOptions, onSave, onDelete, onCancel }) {
  const d0 = parse(initial?.dynamicFields), edit = !!initial?.investmentId, metals = useMetalPrices()
  const [b, setB] = useState(() => goldBondOf(d0.isin)), [pick, setPick] = useState(false), [q, setQ] = useState('')
  const [f, setF] = useState({ member: member || initial?.familyMemberId || '', grams: d0.weightGrams || d0.units || '', paid: Number(initial?.investedAmount) > 0 ? initial.investedAmount : '', status: initial?.status || 'Active', notes: initial?.notes || '' })
  const [err, setErr] = useState({}), [saving, setSaving] = useState(false)
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErr((e) => ({ ...e, [k]: undefined })) }
  const g = Number(f.grams) || 0, now = metalLiveValue(TYPE, { weightGrams: g }, metals), put = Number(f.paid) || (b && g ? Math.round(b.price * g) : 0), year = b && g ? (b.price * g * b.rate) / 100 : 0
  const known = b || (edit && { name: initial.investmentName, isin: d0.isin || '', matures: String(d0.maturityDate || '').slice(0, 10), rate: Number(d0.interestRate) || 2.5 })
  async function save() {
    const e = {}; if (!f.member) e.member = 'Pick whose it is'; if (!(g > 0)) e.grams = 'How many grams'
    setErr(e); if (Object.keys(e).length) return
    setSaving(true)
    try {
      await onSave({ ...(initial || {}), investmentType: TYPE, investmentCategory: 'Gold', investmentName: edit && (!b || goldBondOf(d0.isin)) ? initial.investmentName : b.name, familyMember: f.member, familyMemberId: f.member, investedAmount: put, currentValue: now || Number(initial?.currentValue) || put, linkedLiabilityId: initial?.linkedLiabilityId || '', status: f.status, notes: f.notes,
        dynamicFields: { ...d0, weightGrams: g, units: g, purity: '', ...(b ? { isin: b.isin, interestRate: b.rate, payout: 'Half-yearly', startDate: b.issued, maturityDate: b.matures, issuePrice: b.price } : {}) } })
    } finally { setSaving(false) }
  }
  if (!known || pick) {
    const list = findGoldBonds(q, today())
    return (
      <div className="bf">
        <label className="bf-s"><Search size={17} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Year or series, e.g., 2023-24 IV" aria-label="Search the gold bond by year, series or ISIN" autoComplete="off" autoFocus />{q && <button type="button" onClick={() => setQ('')} aria-label="Clear"><X size={16} /></button>}</label>
        {list.length > 0 && <div className="bf-l">{list.map((x) => (
          <button key={x.isin} type="button" onClick={() => { setB(x); setPick(false) }}><i className="g"><ScrollText size={16} /></i><span><b>{x.name}</b><small>Issued {day(x.issued)} at ₹{x.price.toLocaleString('en-IN')} a gram · matures {day(x.matures)}</small></span><ChevronRight size={16} /></button>
        ))}</div>}
        <p className="bf-n">{list.length ? `${list.length} government gold bonds are running. The series is on your certificate and in your demat account.` : 'No running gold bond matches that. Try the year, for example 2020-21.'}</p>
        <FormActions onCancel={onCancel} onSubmit={() => {}} submitLabel="Add" disabled />
      </div>
    )
  }
  return (
    <div className="space-y-4">
      <div className="bf-c"><i className="g"><ScrollText size={20} /></i><div><b>{known.name}</b><p>{[`${known.rate}% interest, paid every 6 months`, known.matures && `matures ${day(known.matures)}`].filter(Boolean).join(' · ')}</p>{known.isin && <small>{known.isin}</small>}</div>{(!edit || !b) && <button type="button" onClick={() => setPick(true)}>{edit ? 'Pick its series' : 'Change'}</button>}</div>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2"><FormField label="Family Member" required error={err.member}><FormSelect value={f.member} onChange={(v) => set('member', v)} options={memberOptions} placeholder="Whose is it?" /></FormField></div>
        <FormField label="Grams (1 unit = 1 gram)" required error={err.grams}><FormInput type="number" inputMode="decimal" value={f.grams} onChange={(v) => set('grams', v)} placeholder="e.g., 10" /></FormField>
        <FormField label="You paid in total (₹)"><FormInput type="number" inputMode="decimal" value={f.paid} onChange={(v) => set('paid', v)} placeholder={b && g ? `${Math.round(b.price * g)} (issue price)` : 'e.g., 62630'} /></FormField>
      </div>
      {g > 0 && <div className="bf-w"><p>Value today<b>{now > 0 ? rs(now) : '—'}</b><span>{now > 0 ? 'at today’s gold price' : 'the gold price is loading'}</span></p><p>Interest<b>{year > 0 ? `${rs(year)} a year` : '—'}</b><span>{year > 0 ? `${rs(year / 2)} every 6 months` : ''}</span></p></div>}
      <p className="bf-n">At maturity you get {g > 0 ? `${g} ${g === 1 ? 'gram' : 'grams'}` : 'your grams'} at the gold price of that time{known.matures ? `, on ${day(known.matures)}` : ''}.</p>
      {edit && <div className="grid grid-cols-2 gap-3"><FormField label="Status"><FormSelect value={f.status} onChange={(v) => set('status', v)} options={[{ value: 'Active', label: 'I have it' }, { value: 'Sold', label: 'Sold' }, { value: 'Matured', label: 'Matured' }]} /></FormField></div>}
      <FormField label="Notes"><FormTextarea value={f.notes} onChange={(v) => set('notes', v)} placeholder="Optional" rows={2} /></FormField>
      <FormActions onCancel={onCancel} onSubmit={save} loading={saving} submitLabel={edit ? 'Save' : 'Add'} onDelete={edit ? onDelete : undefined} deleteLabel="Remove" />
      {edit && onDelete && <button type="button" className="bf-rm" onClick={onDelete}>Remove this bond</button>}
    </div>
  )
}
