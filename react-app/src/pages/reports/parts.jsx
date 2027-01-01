// The parts of a report on the page (ReportsPage.jsx puts them together). The numbers are in utils/report.js.
import { Fragment, useMemo, useState } from 'react'
import { ChevronDown, ShieldCheck } from 'lucide-react'
import { KindIcon as Ic } from './bits'
import { InfoTip } from '../../components/PageSummary'
import { CLASS_COLOR } from '../../utils/assetClasses'
import { bestWorst, yearsOf } from '../../utils/report'
import { noticeOf } from '../../utils/insurance'
import { loanMonthsLeft, monthFromNow, rateText } from '../accounts/accountKit'
import { nameParts } from '../investments/mf/model'
import { pc, tone, useFmt } from '../investments/mf/ui'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dayOf = (d) => `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`
const Head = ({ I, title, note, children }) => <header className="rp-h"><I size={17} /><h2>{title}</h2>{note && <small>{note}</small>}<span className="g" />{children}</header>
/** Ravi · Long term, but not Ravi · Ravi · Long term */
const both = (who, sub) => [who && sub && sub.toLowerCase().includes(who.toLowerCase()) ? '' : who, sub].filter(Boolean).join(' · ')
const yr = (x) => (x == null ? '—' : pc(x * 100))
const share1 = (v) => (v > 0 && v < 0.5 ? '<1%' : pc(v, 0))
/** money: whole rupees on a laptop, short on a phone */
function useAmt(phone) { const { inr, rs } = useFmt(); return phone ? inr : rs }
const nameOf = (r, mv) => { const m = new Map(r.people.map((p) => [p.id, p.id ? mv(p.first, 'name') : p.first])); return (id) => m.get(id) || '' }

// ── the net worth statement: a column for each person, and the family ──
export function NetWorth({ r, title, I, phone, mv }) {
  const amt = useAmt(phone), [open, setOpen] = useState(() => new Set()), s = r.statement, one = r.people.length < 2, cols = one ? [] : r.people
  const flip = (k) => setOpen((o) => { const n = new Set(o); if (!n.delete(k)) n.add(k); return n })
  const cell = (v, k, cls = '') => <td key={k} className={`${cls}${!v ? ' nil' : ''}`}>{v ? amt(v) : '–'}</td>
  const fam = (v, cls = '') => <td className={`fam ${cls}`}>{v ? amt(v) : '–'}</td>
  const line = (l) => (
    <Fragment key={l.key}>
      <tr className="row" onClick={() => flip(l.key)} aria-expanded={open.has(l.key)}>
        <th scope="row"><button type="button"><Ic k={l.key} c={l.color} /><span>{l.name}</span><ChevronDown size={14} className={open.has(l.key) ? 'up' : ''} /></button></th>
        {phone && fam(l.total)}{cols.map((p) => cell(l.by[p.id], p.id))}{!phone && fam(l.total)}
      </tr>
      {open.has(l.key) && l.items.map((x, i) => <tr key={`${l.key}${i}`} className="in"><th scope="row"><span>{mv(x.name, 'name')}{x.sub && <small>{x.sub}</small>}</span></th>{phone && fam(x.value)}{cols.map((p) => cell(x.who === p.id ? x.value : 0, p.id))}{!phone && fam(x.value)}</tr>)}
    </Fragment>
  )
  const total = (cls, label, t) => { const all = <td className={`fam${t.total < 0 ? ' neg' : ''}`}>{amt(t.total)}</td>; return <tr className={cls}><th scope="row">{label}</th>{phone && all}{cols.map((p) => <td key={p.id} className={t.by[p.id] < 0 ? 'neg' : ''}>{t.by[p.id] ? amt(t.by[p.id]) : '–'}</td>)}{!phone && all}</tr> }
  const head = <th scope="col" className="fam">{one ? 'Value' : r.everyone ? 'Family' : 'Together'}</th>
  const mix = [...s.assets].sort((a, b) => b.total - a.total)   // the biggest first
  const T = s.totals, share = T.net.total > 0 && !one && r.people.every((p) => T.net.by[p.id] >= 0)
  if (!s.assets.length && !s.loans.length) return <Empty I={I} title={title} text="Nothing here for what is picked." />
  return (
    <>
      <Head I={I} title={r.some ? 'What you picked' : title} note={r.some ? 'Loans are left out: only some investments are picked' : `as on ${dayOf(r.now)}`}><button type="button" className="rp-lk" onClick={() => setOpen(open.size ? new Set() : new Set([...s.assets, ...s.loans].map((l) => l.key)))}>{open.size ? 'Close all' : 'Open all'}</button></Head>
      <div className="mf-card rp-top n">
        <div className="big"><span>{r.some ? 'Value' : 'Net worth'}</span><b className={T.net.total < 0 ? 'down' : ''}>{amt(T.net.total)}</b></div>{!r.some && <><div><span>Assets</span><b>{amt(T.assets.total)}</b></div><div><span>Loans</span><b className={T.loans.total ? 'down' : ''}>{T.loans.total ? amt(T.loans.total) : 'None'}</b></div></>}
        <div className="mix"><div className="oi-split">{mix.map((l) => <i key={l.key} style={{ flexGrow: l.total, background: l.color }} title={`${l.name} ${pc((l.total / T.assets.total) * 100, 0)}`} />)}</div>
          <p>{mix.slice(0, phone ? 3 : 5).map((l) => <span key={l.key}><i style={{ background: l.color }} />{l.name} <b>{pc((l.total / T.assets.total) * 100, 0)}</b></span>)}</p></div>
      </div>
      <div className="mf-card rp-scroll"><table className="rp-t n">
        <thead><tr><th scope="col">{one ? (r.people[0]?.id ? mv(r.people[0].name, 'name') : '') : ''}</th>{phone && head}{cols.map((p) => <th key={p.id} scope="col">{p.id ? mv(p.first, 'name') : p.first}</th>)}{!phone && head}</tr></thead>
        <tbody>
          <tr className="sec"><th scope="rowgroup" colSpan={cols.length + 2}>Assets</th></tr>
          {s.assets.map(line)}{!r.some && total('tot', 'Total assets', T.assets)}
          {s.loans.length > 0 && <><tr className="sec"><th scope="rowgroup" colSpan={cols.length + 2}>Loans</th></tr>{s.loans.map(line)}{total('tot', 'Total loans', T.loans)}</>}
          {total('net', r.some ? 'Total' : 'Net worth', T.net)}
          {share && <tr className="shr"><th scope="row">Share</th>{phone && <td className="fam">100%</td>}{cols.map((p) => <td key={p.id}>{share1((T.net.by[p.id] / T.net.total) * 100)}</td>)}{!phone && <td className="fam">100%</td>}</tr>}
        </tbody>
      </table></div>
    </>
  )
}

// ── every investment, under its type or its person ──
export function Investments({ r, f, set, full, title, I, phone, mv }) {
  const { inr } = useFmt(), amt = useAmt(phone), who = nameOf(r, mv), group = f.group, [open, setOpen] = useState(() => new Set())
  const colour = Object.fromEntries(r.cats.map((c) => [c.key, c])), shut = !full
  const groups = group === 'type' ? r.cats : r.persons.map((p) => ({ ...p, key: `p:${p.id}`, name: p.id ? mv(p.name, 'name') : p.name, person: true })), isOpen = (k) => full || open.has(k)
  const flip = (k) => setOpen((o) => { const n = new Set(o); if (!n.delete(k)) n.add(k); return n })
  if (!r.cats.length) return <Empty I={I} title={title} text="No investments for what is picked." />
  const t = r.total, prof = (x) => (x.noCost ? <span className="c dim">—</span> : <span className="c"><b className={x.profit ? tone(x.profit) : ''}>{inr(x.profit, 1)}</b><small className={x.profit ? tone(x.profit) : ''}>{x.invested > 0 && x.value > 0 ? pc((x.profit / x.invested) * 100, 1, 1) : ''}</small></span>)
  return (
    <>
      <Head I={I} title={title} note={`${r.holdings.length} in ${r.cats.length} ${r.cats.length === 1 ? 'type' : 'types'}`}>
        <div className="rp-seg" role="radiogroup" aria-label="Group by">{[['type', 'By type'], ['who', 'By person']].map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={group === k} onClick={() => { set({ group: k }); setOpen(new Set()) }}>{l}</button>)}</div>
        {shut && !phone && <button type="button" className="rp-lk" onClick={() => setOpen(open.size ? new Set() : new Set(groups.map((g) => g.key)))}>{open.size ? 'Close all' : 'Open all'}</button>}
      </Head>
      <div className="mf-card rp-g n">
        <div className="rp-r h"><span>Investment</span><span className="c">Invested</span><span className="c">Value</span><span className="c">Profit</span><span className="c">XIRR</span><span className="c">Share</span></div>
        {groups.map((g) => (
          <Fragment key={g.key}>
            <div className={`rp-r gr${full ? ' full' : ''}`} {...(shut ? { role: 'button', tabIndex: 0, 'aria-expanded': isOpen(g.key), onClick: () => flip(g.key), onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(g.key) } } } : {})}>
              <span className="nm">{g.person ? <i className="rp-ic pr">{String(g.name || '?')[0]}</i> : <Ic k={g.key} c={g.color} />}<span><b>{g.name}</b><small>{g.n} {g.n === 1 ? 'investment' : 'investments'}</small></span>{shut && <ChevronDown size={15} className={isOpen(g.key) ? 'up' : ''} />}</span>
              <span className="c in2">{g.noCost ? '—' : amt(g.invested)}</span><span className="c"><b>{amt(g.value)}</b></span>{prof(g)}<span className="c xi">{g.person ? '—' : yr(g.xirr)}</span><span className="c sh">{pc(g.share, g.share < 1 && g.share > 0 ? 1 : 0)}</span>
            </div>
            {isOpen(g.key) && g.rows.map((x) => (
              <div key={x.id} className={`rp-r it${x.sold ? ' sold' : ''}`}>
                <span className="nm"><i className="dt" style={{ background: colour[x.cat]?.color }} /><span><b>{mv(x.name, 'name')}</b><small>{[g.person ? colour[x.cat]?.name : '', both(g.person ? '' : who(x.who), x.sub && mv(x.sub, 'name')), x.tag].filter(Boolean).join(' · ')}</small></span></span>
                <span className="c in2">{x.noCost || x.sold ? '—' : amt(x.invested)}</span><span className="c"><b>{x.sold ? '—' : amt(x.value)}</b></span>{prof(x)}<span className="c xi">{yr(x.xirr)}</span><span className="c sh">{x.sold ? '' : pc(t.assets ? (x.value / t.assets) * 100 : 0, 1)}</span>
              </div>
            ))}
          </Fragment>
        ))}
        <div className="rp-r all"><span className="nm"><b>Total</b></span><span className="c in2">{amt(t.invested)}</span><span className="c"><b>{amt(t.value)}</b></span>{prof(t)}<span className="c xi" /><span className="c sh">100%</span></div>
      </div>
    </>
  )
}

// ── what the money is in, and how big the companies are: a ring, its list, and a bar for each person ──
function Split({ rows, total, label, bars, amt }) {
  const { inr } = useFmt(), at = rows.reduce((l, c) => [...l, (l[l.length - 1] || 0) + c.pct], [])
  const ring = rows.map((c, i) => `${c.color} ${i ? at[i - 1] : 0}% ${Math.max(at[i] - 0.5, i ? at[i - 1] : 0)}%, var(--bg-card) ${Math.max(at[i] - 0.5, 0)}% ${at[i]}%`).join(', ')
  return (
    <div className="mf-card rp-al n">
      <div className="l"><div className="rp-ring" style={{ background: `conic-gradient(${ring})` }}><span><small>{label}</small><b>{inr(total)}</b></span></div>
        <ul>{rows.map((c) => <li key={c.name}><i style={{ background: c.color }} /><span>{c.label}</span><b>{pc(c.pct, c.pct < 10 ? 1 : 0)}</b><em>{inr(c.value)}</em></li>)}</ul></div>
      <div className="r">{bars.filter((b) => b.sum > 0).map((b) => (
        <div key={b.name} className="pb"><span>{b.name}</span><em>{amt(b.sum)}</em><div className="oi-split">{b.bits.filter(([, , v]) => v > 0).map(([n, c, v]) => <i key={n} style={{ flexGrow: v, background: c }} title={`${n} ${pc((v / b.sum) * 100, 0)}`} />)}</div>
          <small>{b.bits.filter(([, , v]) => v / b.sum >= 0.05).sort((x, y) => y[2] - x[2]).slice(0, 3).map(([n, , v]) => `${n} ${pc((v / b.sum) * 100, 0)}`).join(' · ')}</small></div>))}</div>
    </div>
  )
}
const barsOf = (rows, keys) => keys.map(([id, name]) => ({ name, sum: rows.reduce((s, c) => s + (c.by[id] || 0), 0), bits: rows.map((c) => [c.label, c.color, c.by[id] || 0]) }))
const people = (r, mv) => (r.people.length > 1 ? r.people.map((p) => [p.id, p.id ? mv(p.first, 'name') : p.first]) : [])
export function Allocation({ r, title, I, phone, mv }) {
  const amt = useAmt(phone), rows = r.classes.map((c) => ({ ...c, label: c.name === 'Real Estate' ? 'Real estate' : c.name, color: CLASS_COLOR[c.name] }))
  if (!rows.length) return <Empty I={I} title={title} text="No investments for what is picked." />
  const types = () => r.cats.filter((c) => c.value > 0).slice(0, 6).map((c) => ({ name: c.name, sum: c.value, bits: [[pc((c.value / r.total.assets) * 100, 0), c.color, c.value]] }))
  return <><Head I={I} title={title} note="Each fund is split by what it holds" /><Split rows={rows} total={r.total.assets} label="Assets" bars={r.people.length > 1 ? barsOf(rows, people(r, mv)) : types()} amt={amt} /></>
}
const CAP = { Large: ['Large cap', '#60a5fa'], Mid: ['Mid cap', '#a78bfa'], Small: ['Small cap', '#fbbf24'], Others: ['Not classified', '#64748b'] }
export function MarketCap({ r, title, I, phone, mv }) {
  const amt = useAmt(phone), rows = r.caps.map((c) => ({ ...c, label: CAP[c.name][0], color: CAP[c.name][1] }))
  if (!rows.length) return <Empty I={I} title={title} text="No equity funds or stocks in what is picked." />
  return <><Head I={I} title={title} note="Stocks held directly and inside your funds" /><Split rows={rows} total={rows.reduce((s, c) => s + c.value, 0)} label="In equity" bars={barsOf(rows, [[':mf', 'In mutual funds'], [':stocks', 'Stocks'], ...people(r, mv)])} amt={amt} /></>
}

// ── how it has done ──
export function Performance({ r, mf, stocks, title, I, phone, mv }) {
  const { inr } = useFmt(), amt = useAmt(phone), who = nameOf(r, mv), bw = useMemo(() => bestWorst(r.holdings), [r]), cats = r.cats.filter((c) => c.value > 0 && !c.noCost)
  if (!cats.length) return <Empty I={I} title={title} text="No investments for what is picked." />
  const vs = mf?.group?.index != null && mf.tot?.xirr != null && Math.abs((mf.group.xirr ?? 0) - mf.tot.xirr) < 0.003 ? mf.group.index : null
  const side = (label, rows) => <div className="mf-card rp-bw n"><h3>{label}</h3>{rows.map((x) => <div key={x.id}><i className="dt" style={{ background: x.cat === 'mf' ? '#9b8cf8' : '#f472b6' }} /><span><b>{x.name}</b><small>{both(who(x.who), x.sub && mv(x.sub, 'name'))}</small></span><em className={tone(x.gain)}>{pc(x.gain, 1, 1)}<small>{inr(x.unr, 1)}</small></em></div>)}</div>
  return (
    <>
      <Head I={I} title={title} />
      <div className="mf-card rp-g pf n">
        <div className="rp-r h"><span>Type</span><span className="c">Value</span><span className="c">Total profit</span><span className="c">Unrealised</span><span className="c">Booked</span><span className="c">XIRR</span><span className="c hi">Benchmark<InfoTip text="What the same money, on the same dates, would have made: funds in their own benchmarks, stocks in a Nifty 500 index fund." /></span></div>
        {cats.map((c) => <div key={c.key} className="rp-r"><span className="nm"><Ic k={c.key} c={c.color} /><span><b>{c.name}</b><small>{c.n} {c.n === 1 ? 'investment' : 'investments'}</small></span></span><span className="c"><b>{amt(c.value)}</b></span><span className="c">{c.profit ? <><b className={tone(c.profit)}>{inr(c.profit, 1)}</b><small className={tone(c.profit)}>{pc(c.pct, 1, 1)}</small></> : '—'}</span><span className="c in2">{c.unr ? inr(c.unr, 1) : '—'}</span><span className="c in2">{Math.abs(c.real) >= 1 ? inr(c.real, 1) : '—'}</span><span className="c xi">{yr(c.xirr)}</span><span className="c sh">{yr(c.key === 'mf' ? vs : c.key === 'stocks' ? stocks?.tot?.vs?.xirr : null)}</span></div>)}
      </div>
      {bw.best.length > 0 && <div className="rp-two">{side('Best so far', bw.best)}{bw.worst.length > 0 && side('Weakest so far', bw.worst)}</div>}
    </>
  )
}

// ── loans, insurance, transactions ──
export function Loans({ r, title, I, phone, mv }) {
  const amt = useAmt(phone), who = nameOf(r, mv)
  if (!r.loans.length) return <Empty I={I} title={title} text="No loans for the people picked." good />
  const ends = (d) => { const n = loanMonthsLeft(d.value, d.emi, d.rate); return n > 0 && Number.isFinite(n) ? monthFromNow(n) : '—' }
  return (
    <><Head I={I} title={title} note={`${r.loans.length} open`} />
      <div className="mf-card rp-g ln n"><div className="rp-r h"><span>Loan</span><span className="c">Left to pay</span><span className="c">EMI</span><span className="c">Rate</span><span className="c">Ends</span></div>
        {r.loans.map((d) => <div key={d.id} className="rp-r"><span className="nm"><Ic k="loan" c="#fb7185" /><span><b>{d.name}</b><small>{[who(d.who), mv(d.sub, 'name')].filter(Boolean).join(' · ')}</small></span></span><span className="c"><b>{amt(d.value)}</b></span><span className="c">{d.emi ? amt(d.emi) : '—'}</span><span className="c in2">{d.rate ? rateText(d.rate) : '—'}</span><span className="c">{ends(d)}</span></div>)}
        <div className="rp-r all"><span className="nm"><b>Total</b></span><span className="c"><b>{amt(r.total.owed)}</b></span><span className="c"><b>{r.total.emi ? amt(r.total.emi) : '—'}</b></span><span className="c in2" /><span className="c" /></div></div></>
  )
}
export function Insurance({ r, title, I, mv }) {
  const { inr } = useFmt(), who = nameOf(r, mv)
  if (!r.policies.length) return <Empty I={I} title={title} text="No policies for the people picked." />
  const names = (p) => { const l = p.covers.map(who).filter(Boolean); return l.length ? l.join(', ') : '' }
  return (
    <><Head I={I} title={title} note={`${r.policies.length} ${r.policies.length === 1 ? 'policy' : 'policies'}`} />
      <div className="mf-card rp-g cv n"><div className="rp-r h"><span>Policy</span><span className="c">Cover</span><span className="c">Premium</span><span className="c">Next date</span><span className="c">Cover ends</span></div>
        {r.policies.map((p) => <div key={p.id} className="rp-r"><span className="nm"><i className="rp-ic" style={{ '--c': '#22d3ee' }}><ShieldCheck size={14} /></i><span><b>{p.type}</b><small>{[names(p), p.company, p.name].filter(Boolean).join(' · ')}</small></span></span><span className="c"><b>{inr(p.cover)}</b></span><span className="c">{p.paidUp ? 'All paid' : p.premium ? <>{inr(p.premium)}<small>{({ Yearly: 'a year', Annual: 'a year', Monthly: 'a month', Quarterly: 'every 3 months', 'Half-Yearly': 'every 6 months', 'One time': 'once' })[p.every] || ''}</small></> : '—'}</span><span className={`c${p.late ? ' down' : p.due && (p.due - r.now) / 864e5 <= noticeOf(p.p) ? ' amb' : ''}`}>{p.due ? dayOf(p.due) : '—'}</span><span className="c in2">{p.end ? dayOf(p.end) : '—'}</span></div>)}</div></>
  )
}
export function Transactions({ r, txns, f, set, title, I, phone, mv }) {
  const { inr } = useFmt(), amt = useAmt(phone), who = nameOf(r, mv), { all: years, cur, rows, label } = yearsOf(txns, f.fy), [n, setN] = useState(25)
  if (!txns.length) return <Empty I={I} title={title} text="No fund or stock transactions for the people picked." />
  const s = (f) => rows.filter(f).reduce((x, t) => x + t.amount, 0), gain = rows.reduce((x, t) => x + (t.gain || 0), 0)
  return (
    <><Head I={I} title={title} note={`${rows.length} · ${label}`}><label className="rp-sel"><select value={cur.length === years.length && years.length > 1 ? 'all' : cur.length > 1 ? 'some' : cur[0]} onChange={(e) => { set({ fy: e.target.value === 'all' ? 'all' : [e.target.value] }); setN(25) }} aria-label="Financial year">{years.map((y) => <option key={y} value={y}>FY {y}</option>)}{cur.length > 1 && cur.length < years.length && <option value="some">{cur.length} years</option>}{years.length > 1 && <option value="all">All years</option>}</select><ChevronDown size={14} /></label></Head>
      <div className="mf-card rp-g tx n"><div className="rp-sumr"><span>Bought <b>{inr(s((t) => t.buy))}</b></span><span>Sold <b>{inr(s((t) => !t.buy))}</b></span>{gain !== 0 && <span>Profit booked <b className={tone(gain)}>{inr(gain, 1)}</b></span>}</div>
        <div className="rp-r h"><span>Date</span><span>Fund or stock</span><span className="c">Units</span><span className="c">Price</span><span className="c">Amount</span></div>
        {rows.slice(0, n).map((t) => <div key={t.id} className="rp-r"><span className="dtc">{dayOf(t.d).replace(/ \d{4}$/, '')}<small>{t.d.getFullYear()}</small></span><span className="nm"><span><b>{nameParts(t.name).base}</b><small><u className={t.buy ? 'b' : 's'}>{t.what}</u>{both(who(t.who), mv(t.sub, 'name'))}</small></span></span><span className="c in2">{t.units.toLocaleString('en-IN', { maximumFractionDigits: 3 })}</span><span className="c in2">{t.price ? `₹${t.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '—'}</span><span className="c"><b>{amt(t.amount)}</b>{t.gain ? <small className={tone(t.gain)}>{inr(t.gain, 1)}</small> : null}</span></div>)}
        {rows.length > n && <button type="button" className="rp-more" onClick={() => setN(n + 100)}>Show more · {rows.length - n} left</button>}</div></>
  )
}
const Empty = ({ I, title, text, good }) => <><Head I={I} title={title} /><div className={`mf-card rp-e${good ? ' ok' : ''}`}>{text}</div></>
