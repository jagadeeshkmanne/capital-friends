// Add or change a bond by hand: search the company or type the ISIN, pick the bond, and its rate, payout, face value and
// maturity date are filled in (utils/bondList.js). Then whose it is, how many, what was paid and the price now.
import { useEffect, useRef, useState } from 'react'
import { Search, ChevronRight, ChevronLeft, ChevronDown, Loader2, ScrollText, Building2, X } from 'lucide-react'
import { FormField, FormInput, FormSelect, FormDateInput, FormTextarea, FormActions } from '../Modal'
import { lookupBond, isBondIsin, searchBonds, bondsOf } from '../../utils/bondList'
import { bondName } from '../../utils/cas/dematExtras'
import './bond-form.css'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const day = (iso) => { const [y, m, d] = String(iso || '').slice(0, 10).split('-').map(Number); return y && m && d ? `${d} ${MON[m - 1]} ${y}` : '' }
const rs = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: n < 1000 ? 2 : 0 })
const TIMES = { Monthly: [12, 'every month'], Quarterly: [4, 'every 3 months'], 'Half-yearly': [2, 'every 6 months'], Yearly: [1, 'once a year'], 'At maturity': [0, 'at maturity'] }
const parse = (raw) => { try { let d = raw || {}; if (typeof d === 'string') d = JSON.parse(d); if (typeof d === 'string') d = JSON.parse(d); return d && typeof d === 'object' ? d : {} } catch { return {} } }
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const words = (b) => [b.rate ? `${b.rate}% interest` : b.rate === 0 ? 'No interest' : '', b.rate && TIMES[b.payout] ? `paid ${TIMES[b.payout][1]}` : ''].filter(Boolean).join(', ')

/** what a bond is called: its company, its rate and the year it matures (Axis Bank 8.29% 2027) */
const nameOf = (b) => [bondName(b.name), b.rate ? `${b.rate}%` : '', (b.maturityDate || '').slice(0, 4)].filter(Boolean).join(' ')

/** the search: companies while typing, then the bonds of the one picked; an ISIN goes straight to its bond */
function Find({ onPick, onType, onGold }) {
  const [q, setQ] = useState(''), [co, setCo] = useState(null), [list, setList] = useState(null), [st, setSt] = useState('')
  const box = useRef(null), isin = q.trim().toUpperCase(), whole = !co && isBondIsin(isin)
  useEffect(() => {
    let on = true
    const run = async () => {
      if (!q.trim() && !co) { setList(null); setSt(''); return }
      setSt('busy')
      try {
        if (whole) { const b = await lookupBond(isin); if (on) { if (b) onPick(b); else { setList([]); setSt('none') } } return }
        const r = co ? { bonds: await bondsOf(co, today(), q), companies: [] } : await searchBonds(q, today()), found = [...r.bonds.map((b) => ({ ...b, isBond: true })), ...r.companies]
        if (on) { setList(found); setSt(found.length ? '' : 'none') }
      } catch { if (on) { setList(null); setSt('off') } }
    }
    const t = setTimeout(run, co && list ? 0 : 180)
    return () => { on = false; clearTimeout(t) }
  }, [q, co]) // eslint-disable-line react-hooks/exhaustive-deps
  const open = (c) => { setCo(c); setQ(''); setList(null); box.current?.focus() }
  return (
    <div className="bf">
      {co && <button type="button" className="bf-back" onClick={() => { setCo(null); setQ(''); setList(null) }}><ChevronLeft size={16} />{bondName(co.name)}</button>}
      <label className="bf-s"><Search size={17} /><input ref={box} value={q} onChange={(e) => setQ(e.target.value)} placeholder={co ? 'Rate or year, e.g., 8.75 or 2028' : 'Company, bond name or ISIN'} aria-label={co ? 'Narrow the bonds by rate or year' : 'Search the bond by company, name or ISIN'} autoComplete="off" autoFocus />{st === 'busy' ? <Loader2 size={16} className="animate-spin" /> : q && <button type="button" onClick={() => setQ('')} aria-label="Clear"><X size={16} /></button>}</label>
      {onGold && !co && (!q.trim() || /gold|sgb|sover/i.test(q)) && <div className="bf-l"><button type="button" onClick={onGold}><i className="g"><ScrollText size={16} /></i><span><b>Government gold bond (SGB)</b><small>Its value follows the gold price, so it is kept in Gold &amp; silver</small></span><ChevronRight size={16} /></button></div>}
      {list?.length > 0 && <div className="bf-l">{list.slice(0, 60).map((x) => (x.isBond ? (
        <button key={x.isin} type="button" onClick={() => onPick(x)}><i><ScrollText size={16} /></i><span><b>{nameOf(x)}</b><small>{[x.perpetual ? 'No maturity date' : `Matures ${day(x.maturityDate)}`, x.rate == null ? 'rate not listed' : x.rate && TIMES[x.payout] && `interest ${TIMES[x.payout][1]}`, x.faceValue && `${rs(x.faceValue)} each`].filter(Boolean).join(' · ')}</small><small className="is">{x.isin}</small></span><ChevronRight size={16} /></button>
      ) : (
        <button key={x.name} type="button" onClick={() => open(x)}><i><Building2 size={16} /></i><span><b>{bondName(x.name)}</b><small>{x.n} {x.n === 1 ? 'bond' : 'bonds'}</small></span><ChevronRight size={16} /></button>
      )))}</div>}
      <p className="bf-n">{st === 'none' ? (co ? 'No bond with that rate or year.' : whole ? 'This ISIN is not in the list of company bonds.' : 'No company with that name has bonds.') : st === 'off' ? 'The list could not be read now.' : co ? `${list ? list.length : co.n} bonds` : 'For example Muthoot Finance, or Sammaan Capital 10.03% 2030.'} <button type="button" onClick={() => onType(whole ? isin : '')}>Type the details yourself</button></p>
    </div>
  )
}

export default function BondForm({ initial, member, memberOptions, onSave, onDelete, onCancel, onGold }) {
  const d0 = parse(initial?.dynamicFields), edit = !!initial?.investmentId
  const [f, setF] = useState({
    isin: d0.isin || '', name: initial?.investmentName || '', rate: d0.interestRate ? String(d0.interestRate) : '', payout: d0.payout || '', face: d0.faceValue || '', matures: String(d0.maturityDate || '').slice(0, 10),
    member: member || '', units: d0.units || '', price: d0.price || '', paid: Number(initial?.investedAmount) > 0 ? initial.investedAmount : '', value: initial?.currentValue || '', status: initial?.status || 'Active', notes: initial?.notes || '',
  })
  const [picked, setPicked] = useState(edit ? true : null)     // the bond is known: found in the list, typed, or the one being changed
  const [more, setMore] = useState(edit && !d0.isin)           // the details are open
  const [err, setErr] = useState({}), [saving, setSaving] = useState(false)
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErr((e) => ({ ...e, [k]: undefined })) }
  const pick = (b) => {
    setF((x) => ({ ...x, isin: b.isin, name: nameOf(b), rate: b.rate ? String(b.rate) : '', payout: b.payout, face: b.faceValue || '', matures: b.maturityDate }))
    setPicked(true); setErr({}); setMore(b.rate == null || (!b.maturityDate && !b.perpetual))
  }
  const typeIt = (isin) => { set('isin', isin); setPicked(true); setMore(true) }

  const n = Number(f.units) || 0, face = Number(f.face) || 0, each = Number(f.price) || face, now = n > 0 && each > 0 ? Math.round(n * each * 100) / 100 : 0
  const back = n * face, year = Number(f.rate) > 0 && back > 0 ? (back * Number(f.rate)) / 100 : 0, [times, when] = TIMES[f.payout] || [0, '']
  async function save() {
    const e = {}
    if (!f.name.trim()) e.name = 'Required'
    if (!f.member) e.member = 'Pick whose it is'
    if (!now && !(Number(f.value) > 0)) { if (n > 0) e.price = 'Its price, or its face value below'; else e.units = 'How many, or the value today' }
    if (f.rate !== '' && !(Number(f.rate) >= 0 && Number(f.rate) <= 30)) e.rate = 'A yearly rate, e.g., 8.75'
    setErr(e); if (e.name || e.rate) setMore(true)
    if (Object.keys(e).length) return
    setSaving(true)
    try {
      await onSave({
        ...(initial || {}), investmentType: initial?.investmentType || 'Bonds', investmentCategory: initial?.investmentCategory || 'Debt', investmentName: f.name.trim(), familyMember: f.member, familyMemberId: f.member,
        investedAmount: Number(f.paid) || 0, currentValue: now || Number(f.value) || 0, linkedLiabilityId: initial?.linkedLiabilityId || '', status: f.status, notes: f.notes,
        dynamicFields: { ...d0, isin: f.isin.trim().toUpperCase(), units: n, faceValue: face, price: Number(f.price) || 0, payout: f.payout, interestRate: Number(f.rate) || 0, maturityDate: f.matures || '' },
      })
    } finally { setSaving(false) }
  }

  if (!picked) return <div><Find onPick={pick} onType={typeIt} onGold={onGold} /><FormActions onCancel={onCancel} onSubmit={() => {}} submitLabel="Add" disabled /></div>
  const line = words({ rate: f.rate === '' ? null : Number(f.rate), payout: f.payout })
  return (
    <div className="space-y-4">
      <div className="bf-c"><i><ScrollText size={20} /></i><div><b>{f.name || 'Your bond'}</b><p>{[line, f.matures && `matures ${day(f.matures)}`, face > 0 && `${rs(face)} each`].filter(Boolean).join(' · ') || 'Type its details below'}</p>{f.isin && <small>{f.isin}</small>}</div>{!edit && <button type="button" onClick={() => { setPicked(null); setMore(false) }}>Change</button>}</div>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2"><FormField label="Family Member" required error={err.member}><FormSelect value={f.member} onChange={(v) => set('member', v)} options={memberOptions} placeholder="Whose is it?" /></FormField></div>
        <FormField label="How many bonds" error={err.units}><FormInput type="number" value={f.units} onChange={(v) => set('units', v)} placeholder="e.g., 50" /></FormField>
        <FormField label="You paid in total (₹)"><FormInput type="number" inputMode="decimal" value={f.paid} onChange={(v) => set('paid', v)} placeholder="e.g., 50000" /></FormField>
        <FormField label="Price of one today (₹)" error={err.price}><FormInput type="number" inputMode="decimal" value={f.price} onChange={(v) => set('price', v)} placeholder={face ? `${face} (face value)` : 'e.g., 1012.50'} /></FormField>
        <FormField label="Value today (₹)">{now > 0 ? <div className="flex h-[38px] items-center rounded-lg border border-[var(--border)] bg-[var(--bg-inset)] px-3 text-sm tabular-nums text-[var(--text-primary)]">{rs(now)}</div> : <FormInput type="number" inputMode="decimal" value={f.value} onChange={(v) => set('value', v)} placeholder="Worked out" />}</FormField>
      </div>
      {back > 0 && <div className="bf-w"><p>Interest<b>{year ? `${rs(Math.round(year))} a year` : '—'}</b><span>{year > 0 && times > 1 ? `${rs(Math.round(year / times))} ${when}` : when ? `paid ${when}` : ''}</span></p><p>You get back<b>{rs(back)}</b><span>{f.matures ? `on ${day(f.matures)}` : 'at maturity'}</span></p></div>}
      <div className="bf-d"><button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more}>Details of the bond<ChevronDown size={16} style={{ transform: more ? 'rotate(180deg)' : 'none' }} /></button>
        {more && <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><FormField label="Name" required error={err.name}><FormInput sensitive value={f.name} onChange={(v) => set('name', v)} placeholder="e.g., 7.18% Government Stock 2033" /></FormField></div>
          <FormField label="Interest rate (% a year)" error={err.rate}><FormInput type="number" inputMode="decimal" value={f.rate} onChange={(v) => set('rate', v)} placeholder="e.g., 8.75" /></FormField>
          <FormField label="Interest comes"><FormSelect value={f.payout} onChange={(v) => set('payout', v)} options={Object.keys(TIMES).map((x) => ({ value: x, label: x }))} placeholder="How often?" /></FormField>
          <FormField label="Face value of one (₹)"><FormInput type="number" inputMode="decimal" value={f.face} onChange={(v) => set('face', v)} placeholder="e.g., 1000" /></FormField>
          <FormField label="Maturity date"><FormDateInput value={f.matures} onChange={(v) => set('matures', v)} maxDate={null} /></FormField>
          <FormField label="ISIN"><FormInput value={f.isin} onChange={(v) => set('isin', v.toUpperCase())} placeholder="e.g., IN0020230085" /></FormField>
          {edit && <FormField label="Status"><FormSelect value={f.status} onChange={(v) => set('status', v)} options={[{ value: 'Active', label: 'I have it' }, { value: 'Sold', label: 'Sold' }, { value: 'Matured', label: 'Matured' }]} /></FormField>}
          <div className="col-span-2"><FormField label="Notes"><FormTextarea value={f.notes} onChange={(v) => set('notes', v)} placeholder="Optional" /></FormField></div>
        </div>}
      </div>
      <FormActions onCancel={onCancel} onSubmit={save} loading={saving} submitLabel={edit ? 'Save' : 'Add'} onDelete={edit ? onDelete : undefined} deleteLabel="Remove" />
      {edit && onDelete && <button type="button" className="bf-rm" onClick={onDelete}>Remove this bond</button>}
    </div>
  )
}
