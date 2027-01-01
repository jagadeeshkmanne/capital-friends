// Add or change a PPF: when it was opened, and its money: every deposit since then, or the passbook's balance on a 31 March and
// the deposits after it. The interest, the day it matures and its extensions are worked out from these (utils/ppf.js).
import { useMemo, useState } from 'react'
import { BookOpen, ListChecks, CirclePlus, CircleSlash, ChevronDown, X } from 'lucide-react'
import { FormField, FormInput, FormDateInput, FormSelect, FormTextarea, FormActions } from '../Modal'
import Payments from './Payments'
import PpfFile from './PpfFile'
import { ppfOn, isoDay, fyOf, fyText, yearEnd, maturesOn, partFrom, rateOn, ratesOf, addRate, quarterOf } from '../../utils/ppf'
import { readPaid, packPaid, goingTo, addPaid } from '../../utils/payments'
import { joinFile } from '../../utils/ppf/file'
import './deposit-form.css'

const parse = (raw) => { try { let d = raw || {}; if (typeof d === 'string') d = JSON.parse(d); if (typeof d === 'string') d = JSON.parse(d); return d && typeof d === 'object' ? d : {} } catch { return {} } }
const rs = (n) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], day = (d) => { const [y, m, k] = d.split('-').map(Number); return `${k} ${MON[m - 1]} ${y}` }
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], month = (m) => `${MONTH[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`
/** the quarters a new rate can begin in: the next one, this one, and three years back */
const quarters = (q) => Array.from({ length: 14 }, (_, k) => { const [y, m] = q.split('-').map(Number), d = new Date(y, m - 1 + 3 - 3 * k, 1), v = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; return { value: v, label: month(v) } })

export default function PpfForm({ initial, member, memberOptions, onSave, onDelete, onCancel }) {
  const d0 = parse(initial?.dynamicFields), edit = !!initial?.investmentId, now = today(), ended = fyOf(now) - 1, typed = edit && !d0.base && !(d0.paid || []).length && !d0.going   // typed: only its balance is known so far
  const [f, setF] = useState({
    name: initial?.investmentName || '', member: member || initial?.familyMemberId || '', opened: isoDay(d0.openedOn), from: !d0.base && ((d0.paid || []).length || d0.going) ? 'all' : 'base',   // '': only today's balance is known
    fy: String(d0.base?.fy ?? ended), bal: d0.base?.v || (typed ? initial.currentValue || '' : ''), put: d0.base?.put || (typed && Number(initial.investedAmount) > 0 ? initial.investedAmount : ''),
    extended: d0.extended || '', bank: { ...(d0.bankInterest || {}) }, value: initial?.currentValue || '', cost: initial?.investedAmount || '', status: initial?.status || 'Active', notes: initial?.notes || '',
  })
  // a deposit that goes on by itself: the ones of its days until today are in the list, to be seen and taken out if one was missed
  const [paid, setPaid] = useState(() => addPaid(readPaid(d0), goingTo(d0.going).paid.filter((x) => !d0.openedOn || d0.extended === 'with' || x.d < maturesOn(isoDay(d0.openedOn))))), [going, setGoing] = useState(() => goingTo(d0.going).going), [more, setMore] = useState(Object.keys(d0.bankInterest || {}).length > 0), [err, setErr] = useState({}), [saving, setSaving] = useState(false)
  // the rate: the government's, filled in. A different one is typed with the month it begins in, and the months before keep theirs
  const [rate, setRate] = useState(() => ({ v: String(rateOn(now.slice(0, 7), ratesOf(d0.rates))), from: quarterOf(now), own: ratesOf(d0.rates) }))
  const newRate = Number(rate.v) > 0 && Number(rate.v) <= 20 && Number(rate.v) !== rateOn(rate.from, rate.own), rates = JSON.stringify(newRate ? addRate(rate.own, rate.from, Number(rate.v)) : rate.own)
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErr((e) => ({ ...e, [k]: undefined })) }
  const newer = !!f.opened && fyOf(f.opened) > ended, from = newer ? 'all' : f.from, after = from === 'base' ? yearEnd(Number(f.fy)) : ''   // opened this year: there is no 31 March yet
  const matured = !!f.opened && maturesOn(f.opened) <= now
  const dyn = useMemo(() => ({
    openedOn: f.opened, base: from === 'base' && Number(f.bal) > 0 ? { fy: Number(f.fy), v: Number(f.bal), put: Number(f.put) || 0 } : undefined, paid: packPaid(paid.filter((x) => x.d > after)),
    bankInterest: Object.fromEntries(Object.entries(f.bank).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Number(v)])), extended: matured ? f.extended : '', going: going || undefined, rates: rates === '[]' ? undefined : JSON.parse(rates), monthlyContribution: d0.monthlyContribution,
  }), [f, from, after, paid, matured, going, rates]) // eslint-disable-line react-hooks/exhaustive-deps
  const p = ppfOn({ investmentType: 'PPF', dynamicFields: dyn }), done = p.ok ? p.years.filter((y) => !y.now).reverse() : []
  // a file: its deposits joined with the ones here, the interest the bank gave, and a balance to start from when it does not go back to the first deposit
  const [read, setRead] = useState(null)
  const take = (r) => {
    const j = joinFile(paid, r), none = !paid.length && (typed || !(Number(f.bal) > 0)), started = !none && from === 'base' && Number(f.bal) > 0, use = j.base && (none || (started && j.base.fy < Number(f.fy))) ? j.base : null, all = !use && !started, cut = use ? yearEnd(use.fy) : started ? yearEnd(Number(f.fy)) : '', first = j.list[0]?.d || ''
    const deal = (x) => x.k === 'in' || x.k === 'out', mine = r.rows.filter((x) => deal(x) && x.d > cut), seen = joinFile(paid.filter((x) => x.d > cut), { rows: mine }), old = r.rows.filter((x) => deal(x) && x.d <= cut).length, bank = Object.fromEntries(Object.entries(j.bank).filter(([fy]) => Number(fy) <= ended && (!cut || `${Number(fy) + 1}-03-31` > cut))), guess = all && !f.opened && first ? first : ''
    setPaid(j.list); setErr({}); if (Object.keys(bank).length) setMore(true)
    setF((x) => ({ ...x, ...(use ? { from: 'base', fy: String(use.fy), bal: use.v, put: '' } : all ? { from: 'all' } : {}), ...(guess ? { opened: guess } : {}), bank: { ...x.bank, ...bank } }))
    setRead({ r, ins: mine.filter((x) => x.k === 'in').length, outs: mine.filter((x) => x.k === 'out').length, added: seen.added, same: seen.same, old, interest: Object.keys(bank).length, guess, started: use })
  }
  const years = Array.from({ length: 12 }, (_, k) => ended - k).filter((y) => !f.opened || y >= fyOf(f.opened)).map((y) => ({ value: String(y), label: `31 March ${y + 1}` }))
  // what the file said, and whether its last balance is the one worked out here
  const said = read && (() => {
    const { r, ins, outs, added, same, old, interest, guess, started } = read, many = (k, w) => `${k} ${k === 1 ? w : `${w}s`}`, end = r.closing, t = end && p.ok ? ppfOn({ investmentType: 'PPF', dynamicFields: dyn }, new Date(Date.parse(`${end.d}T00:00:00`) + 36 * 36e5)) : null, off = t?.ok ? t.book - end.v : null
    return { text: ins + outs ? `${[ins && many(ins, 'deposit'), outs && many(outs, 'withdrawal')].filter(Boolean).join(' and ')} read: ${added ? `${added} added` : 'nothing new'}${same ? `, ${same} ${same === 1 ? 'was' : 'were'} here already` : ''}.` : 'It has no new deposits.', bad: r.bad,
      note: [started && `It starts from the balance of ${rs(started.v)} on ${day(yearEnd(started.fy))}.`, old > 0 && `${many(old, 'older one')} ${old === 1 ? 'is' : 'are'} in your starting balance. To see ${old === 1 ? 'it' : 'them'}, tap Every deposit.`, started && r.mid && `If you put money in between 1 April and ${day(r.mid)}, take a statement that begins on 1 April.`, interest > 0 && `The interest of ${many(interest, 'year')} is taken from the file.`, guess && `Opened on is set to the first deposit, ${day(guess)}. Correct it if the passbook says another day.`, off != null && Math.abs(off) <= 2 && `The balance on ${day(end.d)} is the same as in the file: ${rs(end.v)}.`].filter(Boolean).join(' '),
      warn: off != null && Math.abs(off) > 2 ? `The file says ${rs(end.v)} on ${day(end.d)}, and with what is here it would be ${rs(t.book)}. Check the opening date, and that no year is missing.` : r.from === 'bank' && !r.proved ? 'Some balances in this statement do not add up. Please check the deposits below.' : '' }
  })()
  async function save() {
    const e = {}
    if (!f.name.trim()) e.name = 'Required'
    if (!f.member) e.member = 'Pick whose it is'
    if (f.opened && f.opened > now) e.opened = 'A day that has passed'
    if (rate.v !== '' && !(Number(rate.v) > 0 && Number(rate.v) <= 20)) e.rate = 'A rate like 7.1'
    if (from === 'base' && !(Number(f.bal) > 0)) e.bal = 'The balance in the passbook'
    if (from === 'base' && Number(f.put) > Number(f.bal)) e.put = 'Not more than the balance'
    if (from === 'all' && !paid.length && !going) e.paid = 'Add its deposits here: fill in the boxes, then tap Add'
    if (from === 'all' && (paid.length || going) && !f.opened) e.opened = 'Its interest is worked out from this day'
    if (!from && !(Number(f.value) > 0)) e.value = 'The balance today'
    setErr(e); if (Object.keys(e).length) return
    setSaving(true)
    try {
      await onSave({ ...(initial || {}), investmentType: 'PPF', investmentCategory: initial?.investmentCategory || 'Debt', investmentName: f.name.trim(), familyMember: f.member, familyMemberId: f.member, linkedLiabilityId: initial?.linkedLiabilityId || '', status: f.status, notes: f.notes,
        investedAmount: p.ok ? Math.round(p.put || 0) : Number(f.put) || Number(f.cost) || 0, currentValue: p.ok ? Math.round(p.value) : Number(f.bal) || Number(f.value) || 0,
        // what goes in a month counts like a SIP for the goals: from last year's deposits
        dynamicFields: { ...d0, ...dyn, ...(p.ok ? { maturityDate: p.next, ...(paid.length || going ? { monthlyContribution: Math.round(p.ahead.each / 12) } : {}) } : {}) } })
    } finally { setSaving(false) }
  }
  return (
    <div className="space-y-4 dep">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormField label="Bank or name" required error={err.name}><FormInput sensitive value={f.name} onChange={(v) => set('name', v)} placeholder="e.g., SBI PPF" /></FormField>
        <FormField label="Family Member" required error={err.member}><FormSelect value={f.member} onChange={(v) => set('member', v)} options={memberOptions} placeholder="Whose is it?" /></FormField>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
       <div>
        <FormField label="Opened on" error={err.opened}><FormDateInput value={f.opened} onChange={(v) => set('opened', v)} /></FormField>
        <p className="ppf-h">{f.opened && f.opened <= now ? <>{matured ? 'Matured' : 'Matures'} on <b>{day(maturesOn(f.opened))}</b>{!matured && <> · part of it can be taken out {partFrom(f.opened) <= now ? 'since' : 'from'} <b>{day(partFrom(f.opened))}</b></>}</> : 'It is on the first page of the passbook. The day it matures comes from it.'}</p>
       </div>
       <div>
        <FormField label="Interest rate (% a year)" error={err.rate}><FormInput type="number" inputMode="decimal" value={rate.v} onChange={(v) => { setRate((r) => ({ ...r, v })); setErr((e) => ({ ...e, rate: undefined })) }} placeholder="7.1" /></FormField>
        {newRate ? <><div className="ppf-r"><span>Starts from</span><FormSelect value={rate.from} onChange={(v) => setRate((r) => ({ ...r, from: v }))} options={quarters(quarterOf(now))} /></div><p className="ppf-h">The months before it keep their own rates.</p></>
          : <p className="ppf-h">{rate.own.length ? 'Type a new one when it changes.' : 'The government’s rate today, filled in for you. Each old year uses its own rate.'}</p>}
        {!newRate && rate.own.length > 0 && <div className="ppf-rs">{rate.own.map(([m, r]) => <span key={m}><b>{r}%</b> from {month(m)}<button type="button" aria-label={`Take out ${r}% from ${month(m)}`} onClick={() => setRate((x) => { const own = x.own.filter((q) => q[0] !== m); return { ...x, own, v: String(rateOn(now.slice(0, 7), own)) } })}><X size={13} /></button></span>)}</div>}
       </div>
      </div>
      {matured && <div>
        <p className="dep-q">What did you do when it matured?</p>
        <div className="dep-to" role="radiogroup" aria-label="What did you do when it matured?">
          <button type="button" role="radio" aria-checked={f.extended === 'with'} onClick={() => set('extended', 'with')}><CirclePlus size={18} /><span><b>Extended, with deposits</b><small>You gave the form and still put money in</small></span></button>
          <button type="button" role="radio" aria-checked={f.extended === 'without'} onClick={() => set('extended', 'without')}><CircleSlash size={18} /><span><b>Extended, no more deposits</b><small>It goes on by itself and earns interest</small></span></button>
        </div>
      </div>}
      {!newer && <div>
        <p className="dep-q">How do you want to add its money?</p>
        <div className="dep-to" role="radiogroup" aria-label="How do you want to add its money?">
          <button type="button" role="radio" aria-checked={from === 'base'} onClick={() => set('from', 'base')}><BookOpen size={18} /><span><b>Start from a balance</b><small>Quick: the passbook’s balance on a 31 March</small></span></button>
          <button type="button" role="radio" aria-checked={from === 'all'} onClick={() => set('from', 'all')}><ListChecks size={18} /><span><b>Every deposit</b><small>Since it was opened: all its years</small></span></button>
        </div>
        {from && !p.ok && !paid.length && !going && !(Number(f.bal) > 0) && <button type="button" className="ppf-l" onClick={() => set('from', '')}>I only know today’s balance</button>}
      </div>}
      <PpfFile onRead={take} said={said} />
      {from === 'base' && <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <FormField label="Balance on"><FormSelect value={f.fy} onChange={(v) => set('fy', v)} options={years} /></FormField>
        <FormField label="Balance (₹)" required error={err.bal}><FormInput type="number" inputMode="decimal" value={f.bal} onChange={(v) => set('bal', v)} placeholder="with that day’s interest" /></FormField>
        <FormField label="Of it, you put in (₹)" error={err.put}><FormInput type="number" inputMode="decimal" value={f.put} onChange={(v) => set('put', v)} placeholder="optional" /></FormField>
      </div>}
      {from && <Payments value={paid.filter((x) => x.d > after)} onChange={setPaid} after={after} going={going} onGoing={setGoing} until={f.opened && !(matured && f.extended === 'with') ? 'until it matures' : ''} word="deposit" title={from === 'base' ? `Deposits after 31 March ${Number(f.fy) + 1}` : 'Its deposits'} hint={from === 'base' ? 'Every month, once a year or one by one' : 'All in one step, or one by one'} />}
      {from && err.paid && <p className="ppf-e">{err.paid}</p>}
      {p.ok ? (
        <div className="dep-w" aria-live="polite">
          <p>Balance today<b>{rs(p.value)}</b><span>{p.soFar >= 1 ? `with ${rs(Math.round(p.value) - p.book)} interest of this year` : 'as in the passbook'}</span></p>
          <p>{p.matured ? '5 years end on' : 'Matures on'}<b>{day(p.next)}</b><span>{p.ahead.each > 0 ? `about ${rs(p.ahead.atEnd)} at ${rs(p.ahead.each)} a year` : `about ${rs(p.ahead.atEnd)}`}</span></p>
          <p>This year<b>{rs(p.thisYear.put)}</b><span>{p.thisYear.closed ? 'no deposits any more' : p.thisYear.left > 0 ? `${rs(p.thisYear.left)} of ₹1.5 lakh left` : '₹1.5 lakh, the most allowed'}</span></p>
        </div>
      ) : from && (Number(f.bal) > 0 || paid.length > 0 || f.opened) && <p className="dep-n">Fill in {[p.missing.includes('opened') && 'the day it was opened', p.missing.includes('money') && (from === 'base' ? 'the balance' : 'a deposit')].filter(Boolean).join(' and ')}, and its interest is added by itself.</p>}
      {!from && <div className="grid grid-cols-2 gap-3">
        <FormField label="You put in so far (₹)"><FormInput type="number" inputMode="decimal" value={f.cost} onChange={(v) => set('cost', v)} placeholder="optional" /></FormField>
        <FormField label="Balance today (₹)" required error={err.value}><FormInput type="number" inputMode="decimal" value={f.value} onChange={(v) => set('value', v)} placeholder="From the passbook" /></FormField>
      </div>}
      {done.length > 0 && <div className="bf-d"><button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more}>The bank’s interest is different?<ChevronDown size={16} style={{ transform: more ? 'rotate(180deg)' : 'none' }} /></button>
        {more && <div className="ppf-i"><p>Type what the passbook says for a year. Leave the others.</p>{done.map((y) => <label key={y.fy}><span>{fyText(y.fy)}</span><FormInput type="number" inputMode="decimal" value={f.bank[y.fy] ?? ''} onChange={(v) => set('bank', { ...f.bank, [y.fy]: v })} placeholder={`${y.worked} worked out`} /></label>)}</div>}
      </div>}
      {edit && <div className="grid grid-cols-2 gap-3"><FormField label="Status"><FormSelect value={f.status} onChange={(v) => set('status', v)} options={[{ value: 'Active', label: 'Running' }, { value: 'Matured', label: 'Matured, paid out' }, { value: 'Inactive', label: 'Closed early' }]} /></FormField></div>}
      <FormField label="Notes"><FormTextarea value={f.notes} onChange={(v) => set('notes', v)} placeholder="Branch, nominee…" rows={2} /></FormField>
      <FormActions onCancel={onCancel} onSubmit={save} loading={saving} submitLabel={edit ? 'Save' : 'Add'} onDelete={edit ? onDelete : undefined} deleteLabel="Remove" />
      {edit && onDelete && <button type="button" className="bf-rm" onClick={onDelete}>Remove this PPF</button>}
    </div>
  )
}
