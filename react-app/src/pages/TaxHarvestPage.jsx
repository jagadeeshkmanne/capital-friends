// Tax harvesting (/tax-harvesting): gain that each person can still take free of tax this financial year, and exactly what to
// sell and buy back for it (utils/taxHarvest.js). Three tabs:
//   To do     a card for each person: how much of the ₹1.25 lakh is booked, in this plan and left, the sale, why these funds and not the others
//             (the person can tick others), and how to do it.
//             When this year's gains are taxed, a loss that cuts the tax comes first
//   Booked    this year's sales with their long-term and short-term gain, and the gains booked outside the app (typed in)
//   Not used  the other holdings, each with the reason in a few words
// A plan only: nothing is sold or changed here.
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Wheat, ReceiptText, ListX, ChevronDown, ArrowRightLeft, CalendarClock, ShieldCheck, TrendingDown, Repeat2, Info, Plus, CircleCheck, TriangleAlert, FileInput, Pencil } from 'lucide-react'
import './investments/mf/mf.css'
import './tax-harvest.css'
import PageLoading from '../components/PageLoading'
import { useToast } from '../context/ToastContext'
import { useTaxHarvest } from '../hooks/useTaxHarvest'
import { FREE, chosenPlan, totalOf } from '../utils/taxHarvest'
import { Avatar, Tabs, useFmt } from './investments/mf/ui'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], my = (d) => (d ? `${MON[d.getMonth()]} ${d.getFullYear()}` : ''), dm = (d) => `${d.getDate()} ${MON[d.getMonth()]}`
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`, first = (n) => String(n || '').split(' ')[0]
// units are hidden with the amounts: with today's price they would say them
const unitsIn = (masked) => (r) => (masked ? `•••• ${r.p.kind === 'share' ? 'shares' : 'units'}` : r.p.kind === 'share' ? many(r.units, 'share') : `${r.units.toLocaleString('en-IN', { maximumFractionDigits: 3 })} units`)
const WHY = { dates: 'Added without its purchase dates', other: 'Taxed another way: the ₹1.25 lakh does not cover it', unknown: 'The app cannot tell how it is taxed', young: 'Its oldest units are held a year or less', locked: 'Locked for 3 years (ELSS)', stop: 'Takes no new lump sum: it could not be bought back', kid: 'Under 18: the gain counts with a parent’s', units: 'Its purchases here do not add up to what is held', old: 'Bought before February 2018: a part of its gain is not taxed, and the app does not know how much', before: 'Its gain is from before February 2018, which is not taxed', loss: 'No gain in it now', enough: 'Not needed: the ₹1.25 lakh is filled already' }

/** the ₹1.25 lakh of a person as a bar: booked, in this plan, left */
function Bar({ p, inr }) {
  const a = Math.min(1, p.booked.used / FREE), b = Math.min(1 - a, p.plan.gain / FREE)
  return (
    <div className="th-bar">
      <div><i className="a" style={{ width: `${a * 100}%` }} /><i className="b" style={{ width: `${b * 100}%` }} /></div>
      <p><span className="a">Booked <b>{inr(p.booked.used)}</b></span><span className="b">This plan <b>{inr(p.plan.gain)}</b></span><span className="c">Left <b>{inr(Math.max(0, FREE - p.booked.used - p.plan.gain))}</b></span></p>
    </div>
  )
}

/** what to sell, a line each: the name, the sale, the gain it books */
function Lines({ rows, loss }) {
  const { inr, rs, masked } = useFmt(), unitsOf = unitsIn(masked)
  return (
    <div className="th-t">
      <div className="h"><span>Sell, then buy back</span><span>Sell for</span><span>{loss ? 'Loss booked' : 'Gain taken'}</span><span>Bought</span></div>
      {rows.map((r) => (
        <div key={r.p.key}>
          <span className="n"><b>{r.p.name}</b><small>{r.p.where}{r.exit ? ' · may have a 1% exit load' : ''}</small></span>
          <span data-l="Sell for"><b>{rs(r.amount)}</b><small>{unitsOf(r)}{r.all ? ', all of it' : ''}</small></span>
          <span data-l={loss ? 'Loss booked' : 'Gain taken'}><b className={loss ? 'down' : 'up'}>{loss ? '−' : ''}{rs(loss ? r.loss : r.gain)}</b><small>{loss ? `cuts ${inr(r.saves)} of tax` : 'free of tax'}</small></span>
          <span data-l="Bought"><b className="q">{my(r.from)}</b><small>{my(r.from) === my(r.to) ? 'held over a year' : `to ${my(r.to)}`}</small></span>
        </div>
      ))}
    </div>
  )
}

function Steps({ rows, loss }) {
  const { rs, masked } = useFmt(), unitsOf = unitsIn(masked), fund = rows.some((r) => r.p.kind === 'fund'), share = rows.some((r) => r.p.kind === 'share')
  return (
    <ol className="th-steps">
      <li><i>1</i><div><b>Sell</b>{rows.map((r) => <p key={r.p.key}>{unitsOf(r)} of {r.p.name}, from {r.p.where}</p>)}<small>{fund ? <><b>First check that the fund takes a lump sum now.</b> If it does not, you cannot buy it back: mark it in Mutual Funds &gt; Fund house stops. Then redeem by units, before 3 pm on a working day. The oldest units go first by themselves.</> : 'Sell in the market. The oldest shares go first by themselves.'}</small></div></li>
      <li><i>2</i><div><b>Buy the same back</b><p>{rows.length > 1 ? 'Each for the same amount' : rs(rows[0].amount)}</p><small>{[fund && 'Funds: when the money arrives, in 2 to 3 working days, or the same day with other money.', share && 'Shares: on the next trading day. On the same day it does not count.'].filter(Boolean).join(' ')}</small></div></li>
      <li><i>3</i><div><b>Record both</b><p>In {share && !fund ? 'Stocks' : 'Mutual Funds'}, or import your next statement</p><small>{loss ? 'File your tax return on time: only then can a loss be used in later years too.' : 'The new units then show here with today’s cost and date.'}</small></div></li>
    </ol>
  )
}

/** how far a fund is below its all-time high, in a few words */
const highOf = (x) => (x.high == null ? '' : x.high < 0.5 ? ' · at its high' : ` · ${x.high < 10 ? x.high.toFixed(1) : Math.round(x.high)}% below its high`)

/** why these and not the others, and a list to tick others: each with the gain it can give, then those that cannot be used now and why */
function Choose({ p, inr, ticks, setTicks }) {
  const [open, setOpen] = useState(false), { plan, can } = p, n = plan.rows.length, on = ticks || plan.rows.map((r) => r.p.key), no = p.out.filter((o) => o.why !== 'enough' && !can.some((x) => x.p.key === o.p.key))
  const shares = can.every((x) => x.p.kind === 'share'), full = plan.short <= 2000, w = plan.rows[0]?.p.kind === 'share' ? 'share' : 'fund', limit = p.booked.used > 1 ? 'what is left of the ₹1.25 lakh' : 'the whole ₹1.25 lakh'
  if (can.length + no.length <= n) return null
  const flip = (k) => setTicks(on.includes(k) ? on.filter((x) => x !== k) : [...on, k])
  return (
    <div className="th-pick">
      <p>
        <span>{!n ? 'Tick at least one.' : full ? <><b>{ticks ? 'Your choice.' : n === 1 ? `Why only this ${w}?` : `Why these ${n}?`}</b> {ticks ? `${n === 1 ? 'It fills' : 'Together they fill'} ${limit}.` : n === 1 ? `It alone fills ${limit}, with the smallest sale of any single ${w}.` : plan.alone > 0 ? <>Together they fill {limit} with a sale of {inr(plan.amount)}. One {w} alone would need {inr(plan.alone)}.</> : `No single ${w} has enough profit in units held over a year. These fill ${limit} with the smallest sale.`} Profit above that is taxed at 12.5%.</> : ticks && can.length > on.length ? <><b>Your choice.</b> {inr(plan.short)} more profit could be free of tax: tick one more.</> : <><b>{n === 1 ? `Why only this ${w}?` : `Why only these ${n}?`}</b> No other one has profit that can be taken free of tax now.</>}</span>
        {ticks && <button type="button" onClick={() => setTicks(null)}>Back to the app’s choice</button>}
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close the list' : can.length > 1 ? `Choose ${shares ? 'shares' : 'funds'} yourself` : 'See the others'}<ChevronDown size={14} className={open ? 'on' : ''} /></button>
      </p>
      {open && <div>
        {can.length > 0 && <h4>Profit in units held over a year</h4>}
        {can.map(({ p: x, most }) => { const r = plan.rows.find((y) => y.p.key === x.key); return (
          <label key={x.key} className={r ? 'on' : ''}><input type="checkbox" checked={on.includes(x.key)} onChange={() => flip(x.key)} /><span>{x.name}<small>{x.where}</small></span><b>{r ? `sell ${inr(r.amount)}` : 'not needed'}</b><em>profit {inr(most)}{highOf(x)}</em></label>
        ) })}
        {no.length > 0 && <h4>Cannot be used now</h4>}
        {no.map((o) => <div key={o.p.key} className="no"><span>{o.p.name}<small>{o.p.where}</small></span><em>{o.why === 'unknown' && o.p.home != null ? `Holds only ${o.p.home}% in Indian shares` : WHY[o.why]}</em></div>)}
      </div>}
    </div>
  )
}

function Card({ p, inr, rs, ticks, setTicks }) {
  const [open, setOpen] = useState(false), { plan, loss } = p, { rows, amount, cost, gain } = plan, loose = p.booked.room - FREE   // more than ₹1.25 lakh: a loss was booked
  const cut = loss.rows.length > 0, none = !rows.length && !ticks, dates = p.out.filter((o) => o.why === 'dates').length, stops = p.out.filter((o) => o.why === 'stop' && o.p.taxed > 0.5).length
  if (p.kid) return <section className="mf-card th-c"><header><Avatar name={p.name} /><b>{p.name}</b></header><p className="th-note"><Info size={16} /><span>{first(p.name)} is under 18, so there is no ₹1.25 lakh of {first(p.name)}’s own. A child’s gain is added to the income of the parent who earns more.{Math.abs(p.booked.long) + Math.abs(p.booked.short) > 1 ? ` Booked this year: long term ${inr(p.booked.long)}, short term ${inr(p.booked.short)}. Add it for that parent under Booked this year.` : ''}</span></p></section>
  return (
    <section className="mf-card th-c">
      <header><Avatar name={p.name} /><b>{p.name}</b><Bar p={p} inr={inr} /></header>
      {cut && <>
        <p className="th-note warn"><TrendingDown size={16} /><span>This year&apos;s gains cost about <b>{inr(loss.tax)}</b> of tax. Booking this loss cuts it by <b>{inr(loss.saves)}</b>.</span></p>
        <Lines rows={loss.rows} loss /><Steps rows={loss.rows} loss />
      </>}
      {!none && <>
        {rows.length > 0 && <><Lines rows={rows} />
          <p className="th-sub">Of this {inr(amount)}, {inr(amount - gain)} is your own money. Only the gain counts for the ₹1.25 lakh.{loose > 1 ? ` A loss booked this year gives ${inr(loose)} more room.` : ''}</p></>}
        <Choose p={p} inr={inr} ticks={ticks} setTicks={setTicks} />
        {rows.length > 0 && <><footer><span><CircleCheck size={15} />No tax now</span><span>Costs about {rs(Math.max(1, cost))}</span><span>Avoids up to <b>{inr(plan.later)}</b> of tax later</span><button type="button" className={`mf-btn${open ? '' : ' pri'}`} aria-expanded={open} onClick={() => setOpen(!open)}>How to do it<ChevronDown size={15} className={open ? 'on' : ''} /></button></footer>
          {open && <Steps rows={rows} />}</>}
      </>}
      {none && !cut && <p className="th-note">{p.booked.room < 2000 ? <><CircleCheck size={16} /><span>{first(p.name)} has used the whole ₹1.25 lakh this year. A new one starts on 1 April.</span></> : <><Info size={16} /><span>{stops ? `${stops === 1 ? 'The only fund' : `All ${stops} funds`} with profit ${stops === 1 ? 'takes' : 'take'} no new lump sum now (Mutual Funds > Fund house stops). What you sell could not be bought back, so there is nothing to sell here.` : dates ? `${many(dates, 'holding')} ${dates === 1 ? 'has' : 'have'} no purchase dates, so the gain cannot be worked out.` : 'No gain in units held over a year right now.'}</span></>}</p>}
      {!none && !ticks && plan.short > 2000 && <p className="th-sub">That is all the long-term gain there is: {inr(p.booked.room - plan.gain)} of the free amount stays unused.</p>}
    </section>
  )
}

/** gains booked outside the app this year: two amounts */
function Outside({ p, save, onDone }) {
  const [l, setL] = useState(p.booked.more.long || ''), [s, setS] = useState(p.booked.more.short || ''), [busy, setBusy] = useState(false)
  const box = (label, sub, v, set) => <label><span>{label}<small>{sub}</small></span><input inputMode="numeric" placeholder="0" value={v} onChange={(e) => set(e.target.value.replace(/[^\d-]/g, ''))} /></label>
  return <form className="th-out" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await save({ long: Number(l) || 0, short: Number(s) || 0 }); onDone() } finally { setBusy(false) } }}>{box('Long-term gain', 'held over a year', l, setL)}{box('Short-term gain', 'a loss with a minus', s, setS)}<button type="submit" className="mf-btn pri" disabled={busy}>Save</button><button type="button" className="mf-btn" onClick={onDone}>Cancel</button></form>
}

function Booked({ p, inr, rs, save }) {
  const [edit, setEdit] = useState(false), b = p.booked, m = b.more, has = !!(m.long || m.short)
  return (
    <section className="mf-card th-c">
      <header><Avatar name={p.name} /><b>{p.name}</b><dl className="th-sum"><div><dt>Long term</dt><dd className={b.long < 0 ? 'down' : ''}>{inr(b.long)}</dd></div><div><dt>Short term</dt><dd className={b.short < 0 ? 'down' : ''}>{inr(b.short)}</dd></div><div><dt>Tax on it</dt><dd className={b.tax > 0 ? 'amb' : p.kid ? '' : 'up'}>{p.kid ? '—' : inr(b.tax)}</dd></div></dl></header>
      {b.rows.length > 0 && <div className="th-t bk"><div className="h"><span>Sold</span><span>For</span><span>Long term</span><span>Short term</span></div>{b.rows.map((r, i) => <div key={i}><span className="n"><b>{r.i.name}</b><small>{dm(r.d)} · {r.i.where}{r.old ? ' · from before February 2018, so taxed on less than this' : r.sure ? '' : ' · its purchase dates are not all known'}</small></span><span data-l="For"><b>{rs(r.amount)}</b></span><span data-l="Long term"><b className={r.long < 0 ? 'down' : ''}>{Math.abs(r.long) < 1 ? '—' : rs(r.long)}</b></span><span data-l="Short term"><b className={r.short < 0 ? 'down' : ''}>{Math.abs(r.short) < 1 ? '—' : rs(r.short)}</b></span></div>)}</div>}
      {!b.rows.length && !edit && <p className="th-note"><Info size={16} /><span>No equity fund or share sold this year in the app.</span></p>}
      {p.kid ? <p className="th-sub">Under 18: this counts with the parent who earns more. Add it there, under “Sold something that is not in this app?”.</p> : edit ? <Outside p={p} save={save} onDone={() => setEdit(false)} /> : <p className="th-more"><span>{has ? <>Outside the app: long term {inr(m.long || 0)}, short term {inr(m.short || 0)}</> : 'Sold something that is not in this app?'}</span><button type="button" onClick={() => setEdit(true)}>{has ? <><Pencil size={14} />Change</> : <><Plus size={14} />Add its gain</>}</button></p>}
      {b.other.length > 0 && <p className="th-sub">{many(b.other.length, 'sale')} of funds that are taxed another way {b.other.length === 1 ? 'is' : 'are'} not counted here.</p>}
    </section>
  )
}

const TIPS = [[CalendarClock, 'A new year starts', 'Units bought back are taxed at 20% if you sell them within 12 months, often with a 1% exit load. So not with money you need soon.'], [Repeat2, 'When it helps', 'When you will take out more than ₹1.25 lakh of gain in one year later, for a goal or in retirement. Each adult has their own ₹1.25 lakh, every year.'],
  [ArrowRightLeft, 'A switch is a sale too', 'So are STP and SWP. Their gains count in what is booked.'], [ShieldCheck, 'An estimate, not tax advice', 'From the sales and purchases in this app, at the prices of today. Check with your tax adviser before a large sale.']]

export default function TaxHarvestPage() {
  const { ready, year, people: found, soon, setOutside } = useTaxHarvest(), [choice, setChoice] = useState({}), { inr, rs } = useFmt(), { showToast } = useToast(), navigate = useNavigate(), [sp, setSp] = useSearchParams(), tab = ['booked', 'out'].includes(sp.get('tab')) ? sp.get('tab') : 'do'
  if (!ready) return <PageLoading />
  // what the person ticked takes the place of the app's own choice
  const people = found.map((p) => (choice[p.id] ? { ...p, own: p.plan, plan: chosenPlan(p.can.map((x) => x.p), p.booked.room, choice[p.id]) } : p)), total = totalOf(people)
  const sold = people.reduce((n, p) => n + p.booked.rows.length, 0), out = people.flatMap((p) => { const used = new Set(p.plan.rows.map((r) => r.p.key)); return [...(p.own?.rows || []).map((r) => ({ p: r.p, why: 'enough' })), ...p.out].filter((o) => !used.has(o.p.key)).map((o) => ({ ...o, who: p.name, instead: p.plan.others.find((r) => r.p.key === o.p.key) })) }), dates = out.filter((o) => o.why === 'dates' || o.why === 'units').length, save = (id) => async (v) => { try { await setOutside(id, v); showToast('Saved') } catch { showToast('That did not save. Please try again.', 'error'); throw new Error('not saved') } }
  const what = <p>Each adult can take ₹1.25 lakh of gain free of tax every year. Sell units with that much gain and buy the same back: that gain is then never taxed.</p>, tips = <div className="th-tips">{TIPS.map((x) => { const I = x[0]; return <div key={x[1]} className="mf-card"><I size={18} /><b>{x[1]}</b><p>{x[2]}</p></div> })}</div>
  if (!people.length) return <div className="mf-page th"><div className="mf-card th-top none"><i><Wheat size={24} /></i>{what}<b>Add your mutual funds or stocks, and the gain you can take free of tax shows here.</b></div>{tips}</div>
  return (
    <div className="mf-page th">
      <div className="mf-card th-top">
        <i><Wheat size={24} /></i>
        <div><small>Gain still free of tax until 31 March</small><b>{inr(total.room)}</b></div>
        <dl><div><dt>This plan takes</dt><dd className="up">{inr(total.gain)}</dd></div><div><dt>Tax it avoids later</dt><dd className="up">{total.later > 0 ? 'up to ' : ''}{inr(total.later)}</dd></div><div><dt>Year {year.name}</dt><dd className={year.days <= 30 ? 'amb' : ''}>{many(year.days, 'day')} left</dd></div></dl>
        {what}
      </div>
      <Tabs items={[['do', 'To do', null, Wheat], ['booked', 'Booked this year', sold || null, ReceiptText], ['out', 'Not used', out.length || null, ListX]]} cur={tab} onPick={(k) => setSp(k === 'do' ? {} : { tab: k }, { replace: true })} />
      <div className="mf-tabbody">
        {tab === 'do' && <>
          {soon.length > 0 && <p className="th-note warn card"><TriangleAlert size={16} /><span>{soon.map((g) => `“${g.name}” is due in ${many(g.months, 'month')}`).join(', ')}. Keep that money out of this: units bought back need another year.</span></p>}
          {people.map((p) => <Card key={p.id} p={p} inr={inr} rs={rs} ticks={choice[p.id]} setTicks={(k) => setChoice((c) => ({ ...c, [p.id]: k }))} />)}
          {tips}
        </>}
        {tab === 'booked' && people.map((p) => <Booked key={p.id} p={p} inr={inr} rs={rs} save={save(p.id)} />)}
        {tab === 'out' && <>
          {dates > 0 && <p className="th-note card"><FileInput size={16} /><span>{many(dates, 'holding')} could be used if the app knew when {dates === 1 ? 'it was' : 'they were'} bought.</span><button type="button" className="mf-btn" onClick={() => navigate('/import')}>Import statement</button></p>}
          <div className="mf-card th-l">{out.map((o) => <div key={o.p.key}><span className="n"><b>{o.p.name}</b><small>{o.p.where.startsWith(first(o.who)) ? '' : `${first(o.who)} · `}{o.p.where}</small></span><span className="w">{o.instead ? `Could be used instead: sell ${inr(o.instead.amount)}` : o.why === 'unknown' && o.p.home != null ? `Holds ${o.p.home}% in Indian shares. Taxed as equity only from 65%: check with the fund house` : WHY[o.why]}</span><span className="c"><b>{inr(o.p.units * o.p.price)}</b>{['dates', 'units'].includes(o.why) ? null : <small className={o.p.gain < 0 ? 'down' : 'up'}>{inr(o.p.gain, true)}</small>}</span></div>)}{!out.length && <p>Everything you hold is in the plan.</p>}</div>
        </>}
      </div>
    </div>
  )
}
