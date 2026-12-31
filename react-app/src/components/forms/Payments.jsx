// The money put into an investment, with its dates: the same amount for every month at once, or one payment. Under it the
// years, each opening to its payments. What was put in and the yearly return (XIRR) come from these.
import { useState } from 'react'
import { Plus, X, ChevronDown, CalendarPlus, Repeat } from 'lucide-react'
import './payments.css'
import { FormInput, FormDateInput, FormSelect } from '../Modal'
import { everyMonth, addPaid, paidSum } from '../../utils/payments'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const rs = (v) => `₹${Math.round(v).toLocaleString('en-IN')}`
const say = (d) => { const [y, m, k] = d.split('-').map(Number); return `${k} ${MON[m - 1]} ${y}` }
const ym = (d) => String(d || '').slice(0, 7), today = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}` }
const EVERY = [{ value: '1', label: 'Every month' }, { value: '3', label: 'Every 3 months' }, { value: '12', label: 'Every year' }]

// after: only dates after that day count (a starting balance has the ones before it)
export default function Payments({ value, onChange, tiers = false, monthly = '', title = 'Money you put in', hint = 'With the dates, you see your yearly return (XIRR)', after = '' }) {
  const [how, setHow] = useState('many'), [open, setOpen] = useState('')
  const [f, setF] = useState({ amount: monthly || '', from: '', to: today(), every: '1', tier: '1', date: '', one: '', out: false })
  const set = (k, v) => setF((x) => ({ ...x, [k]: v })), tier = tiers ? Number(f.tier) : 0
  const fill = everyMonth({ amount: f.amount, from: ym(f.from), to: ym(f.to), day: Number(String(f.from).slice(8, 10)) || 5, every: Number(f.every), tier }).filter((x) => x.d > after), fresh = addPaid(value, fill).length - value.length
  const years = [...new Set(value.map((x) => x.d.slice(0, 4)))].sort().reverse(), none = !value.length
  const addOne = () => { onChange(addPaid(value, [{ d: f.date, a: (f.out ? -1 : 1) * Number(f.one), t: tier }])); setOpen(f.date.slice(0, 4)); set('one', '') }
  const Tier = tiers && <label><span>Tier</span><FormSelect value={f.tier} onChange={(v) => set('tier', v)} options={[{ value: '1', label: 'Tier 1' }, { value: '2', label: 'Tier 2' }]} /></label>
  return (
    <div className="pay">
      <div className="pay-h"><b>{title}</b>{none ? <span>{hint}</span> : <span className="n">{value.length} {value.length === 1 ? 'payment' : 'payments'} · <b>{rs(paidSum(value))}</b></span>}</div>
      <div className="pay-t" role="tablist">
        <button type="button" role="tab" aria-selected={how === 'many'} onClick={() => setHow('many')}><Repeat size={14} />Same amount</button>
        <button type="button" role="tab" aria-selected={how === 'one'} onClick={() => setHow('one')}><CalendarPlus size={14} />One payment</button>
      </div>
      {how === 'many' ? (
        <div className="pay-f">
          <label><span>Amount</span><FormInput type="number" inputMode="decimal" value={f.amount} onChange={(v) => set('amount', v)} placeholder="e.g., 5000" /></label>
          <label><span>How often</span><FormSelect value={f.every} onChange={(v) => set('every', v)} options={EVERY} /></label>
          <label><span>First payment</span><FormDateInput value={f.from} onChange={(v) => set('from', v)} /></label>
          <label><span>Last payment</span><FormDateInput value={f.to} onChange={(v) => set('to', v)} /></label>
          {Tier}
          <button type="button" className="pay-b" disabled={!fresh} onClick={() => { onChange(addPaid(value, fill)); setOpen('') }}><Plus size={15} />{fresh ? `Add ${fresh} ${fresh === 1 ? 'payment' : 'payments'}` : fill.length ? 'All added' : 'Add payments'}</button>
        </div>
      ) : (
        <div className="pay-f">
          <label><span>Amount</span><FormInput type="number" inputMode="decimal" value={f.one} onChange={(v) => set('one', v)} placeholder="e.g., 50000" /></label>
          <label><span>Date</span><FormDateInput value={f.date} onChange={(v) => set('date', v)} /></label>
          <label><span>What</span><FormSelect value={f.out ? 'out' : 'in'} onChange={(v) => set('out', v === 'out')} options={[{ value: 'in', label: 'Put in' }, { value: 'out', label: 'Taken out' }]} /></label>
          {Tier}
          <button type="button" className="pay-b" disabled={!(Number(f.one) > 0) || !f.date || f.date <= after} onClick={addOne}><Plus size={15} />Add payment</button>
        </div>
      )}
      {years.length > 0 && <div className="pay-y n">{years.map((y) => {
        const list = value.filter((x) => x.d.startsWith(y)).reverse(), on = open === y
        return (
          <div key={y}>
            <button type="button" aria-expanded={on} onClick={() => setOpen(on ? '' : y)}><b>{y}</b><span>{list.length} {list.length === 1 ? 'payment' : 'payments'}</span><strong>{rs(paidSum(list))}</strong><ChevronDown size={15} /></button>
            {on && list.map((x) => <p key={`${x.d}${x.t}${x.a}`}><span>{say(x.d)}{x.t ? ` · Tier ${x.t}` : ''}{x.a < 0 ? ' · taken out' : ''}</span><b className={x.a < 0 ? 'down' : ''}>{x.a < 0 ? '−' : ''}{rs(Math.abs(x.a))}</b><button type="button" aria-label={`Take out ${say(x.d)}`} onClick={() => onChange(value.filter((q) => q !== x))}><X size={14} /></button></p>)}
          </div>
        )
      })}</div>}
    </div>
  )
}
