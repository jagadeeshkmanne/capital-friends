// The parts of a report on the page (ReportsPage.jsx puts them together). The numbers are in utils/report.js.
import { Fragment, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { KindIcon as Ic } from './bits'
import { InfoTip } from '../../components/PageSummary'
import { CLASS_COLOR } from '../../utils/assetClasses'
import { bestWorst, cardsOf, yearsOf } from '../../utils/report'
import { loanMonthsLeft, rateText } from '../accounts/accountKit'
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
export function NetWorth({ r, f, title, I, phone, mv }) {
  const s = r.statement, every = !!f.sub.netEach, all = () => new Set(every ? [...s.assets, ...s.loans].map((l) => l.key) : []), amt = useAmt(phone), [open, setOpen] = useState(all), [was, setWas] = useState(every)
  if (was !== every) { setWas(every); setOpen(all()) }   // ticked or unticked in the filter
  const one = r.people.length < 2, cols = one ? [] : r.people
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
  const lost = r.everyone && cols.some((p) => !p.id) ? [...new Set([...s.assets, ...s.loans].flatMap((l) => l.items.filter((x) => !x.who && x.value > 0).map((x) => x.name)))] : []
  const T = s.totals, share = T.net.total > 0 && !one && r.people.every((p) => T.net.by[p.id] >= 0)
  if (!s.assets.length && !s.loans.length) return <Empty I={I} title={title} text="Nothing here for what is picked." />
  return (
    <>
      <Head I={I} title={r.some ? 'What you picked' : title} note={r.some ? 'Loans are left out: only some investments are picked' : one ? '' : 'What the family owns and owes'}><button type="button" className="rp-lk" onClick={() => setOpen(open.size ? new Set() : new Set([...s.assets, ...s.loans].map((l) => l.key)))}>{open.size ? 'Close all' : 'Open all'}</button></Head>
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
      {lost.length > 0 && <p className="rp-lost">No family member is set for {lost.slice(0, 6).map((n) => mv(n, 'name')).join(', ')}{lost.length > 6 ? ` and ${lost.length - 6} more` : ''}. Open each one, press Edit and choose the person. It then moves to that person’s column.</p>}
    </>
  )
}

// ── each type: what went in, what it is worth and what it made ──
export function ByType({ r, f, mf, stocks, title, I, phone, mv }) {
  const { inr } = useFmt(), amt = useAmt(phone), who = nameOf(r, mv), vs = { mf: fundIndex(mf), stocks: stocks?.tot?.vs?.xirr ?? null }, t = r.total, bw = f.sub.typesEach ? bestWorst(r.holdings) : null, colour = Object.fromEntries(r.cats.map((c) => [c.key, c.color]))
  if (!r.cats.length) return <Empty I={I} title={title} text="No investments for what is picked." />
  const line = (x, cls, icon) => <div key={x.key || 'all'} className={`rp-r ${cls}`}><span className="nm">{icon}<b>{x.name}</b></span><span className="c in2">{x.noCost || !x.invested ? '' : amt(x.invested)}</span><Gain x={x} inr={inr} /><span className="c xi">{x.xirr == null ? '' : yr(x.xirr)}</span><span className="c xi vs">{x.vs == null ? '' : yr(x.vs)}</span><span className="c"><b>{amt(x.value)}</b></span><span className="c sh">{share1(x.share)}</span></div>
  const side = (label, rows) => <div className="mf-card rp-bw n"><h3>{label}</h3>{rows.map((x) => <div key={x.id}><i className="dt" style={{ background: colour[x.cat] }} /><span><b>{x.name}</b><small>{both(who(x.who), x.sub && mv(x.sub, 'name'))}</small></span><em className={tone(x.gain)}>{pc(x.gain, 1, 1)}<small>{inr(x.unr, 1)}</small></em></div>)}</div>
  return (
    <>
      <Head I={I} title={title} note="What each has made so far" />
      <div className="mf-card rp-g rp-ty n">
        <div className="rp-r h"><span>Type</span><span className="c in2">Invested</span><span className="c">Profit</span><span className="c xi">XIRR</span><span className="c xi hi">Benchmark<InfoTip text="What the same money, on the same dates, would have made in a year: each fund in its own benchmark, stocks in a Nifty 500 index fund." /></span><span className="c">Value</span><span className="c sh">Share</span></div>
        {r.cats.filter((c) => c.value > 0).map((c) => line({ ...c, vs: vs[c.key] ?? null }, '', <Ic k={c.key} c={c.color} />))}
        {line({ name: 'Total', invested: t.invested, value: t.value, profit: t.profit, pct: t.pct, share: 100 }, 'all', null)}
      </div>
      {bw?.best.length > 0 && <div className="rp-two">{side('Best so far', bw.best)}{bw.worst.length > 0 && side('Weakest so far', bw.worst)}</div>}
    </>
  )
}
const Gain = ({ x, inr }) => <span className="c g1">{x.noCost || !x.profit ? '' : <><b className={tone(x.profit)}>{inr(x.profit, 1)}</b>{x.pct != null && <small className={tone(x.profit)}>{pc(x.pct, 1, 1)}</small>}</>}</span>

// ── the details: a card for each person, or for each type, and in it a table for each kind of thing ──
export function Details({ r, f, set, want, I, phone, mv }) {
  const { inr } = useFmt(), amt = useAmt(phone), many = r.people.length > 1, group = many ? f.group : 'who', who = nameOf({ people: r.members.concat(r.people.filter((p) => !p.id)) }, mv), type = group === 'type'
  const list = cardsOf(r, group, { ...want, ends: (d) => { const n = loanMonthsLeft(d.value, d.emi, d.rate); return n > 0 && Number.isFinite(n) ? new Date(r.now.getFullYear(), r.now.getMonth() + Math.round(n), 1) : null } })
  const title = type ? 'Each type' : many ? 'Each person' : 'The details'
  if (!list.length) return <Empty I={I} title={title} text="Nothing here for what is picked." />
  const say = (v, k) => (v == null ? '' : k === 'rs' ? amt(v) : k === 'rate' ? yr(v) : k === 'pct2' ? rateText(v) : k === 'month' ? `${MON[v.getMonth()]} ${v.getFullYear()}` : dayOf(v))
  const cells = (t, x) => t.cols.map((c, i) => (!c ? <span key={i} className="c" /> : c.k === 'gain' ? <Gain key={i} x={{ profit: x.cells[i], pct: x.gain }} inr={inr} /> : <span key={i} className={`c${i === 4 ? ' last' : ''}${i !== 3 || t.key !== 'cover' ? '' : x.late ? ' down' : x.soon ? ' amb' : ''}`}>{t.key === 'cover' && i === 1 && x.paidUp ? 'All paid' : say(x.cells[i], c.k)}</span>))
  const till = (x) => (x.till ? `till ${say(x.till, 'month')}` : '')
  const names = (x) => (x.covers?.length > 1 || (x.covers?.length && x.covers[0] !== x.who) ? `for ${x.covers.length >= 4 && x.covers.length >= r.members.length ? 'the whole family' : x.covers.map(who).filter(Boolean).join(', ')}` : '')
  // on a phone the columns that do not fit are said under the name
  const under = (t, x) => t.cols.map((c, i) => (!c || !i || i === 4 || c.k === 'gain' || x.cells[i] == null ? '' : `${c.t === 'XIRR' || c.t === 'EMI' || c.t === 'Premium' ? c.t : c.t.replace('Benchmark', 'vs').toLowerCase()} ${say(x.cells[i], c.k)}`)).filter(Boolean).join(' · ')
  const name = (t, x, own) => <span className="nm">{own}<span><b>{mv(x.name, 'name')}</b><small>{[type && x.who ? who(x.who) : '', x.sub && (t.key === 'loans' ? mv(x.sub, 'name') : x.sub), names(x), till(x), phone && under(t, x)].filter(Boolean).join(' · ')}</small></span></span>
  return (
    <>
      <Head I={I} title={title}>{many && <div className="rp-seg" role="radiogroup" aria-label="Group by">{[['who', 'By person'], ['type', 'By type']].map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={group === k} onClick={() => set({ group: k })}>{l}</button>)}</div>}</Head>
      <div className="pp-l">{list.map((p) => { const at = Math.max(0, r.members.findIndex((m) => m.id === p.person)) % 6
        return (
          <article key={p.key} className="mf-card pp n" style={{ '--c': type ? p.color : FACE[at] }} aria-label={p.name}>
            <header>{type ? <Ic k={p.cat} c={p.color} /> : <i className={`rf-av p${at}`} aria-hidden="true">{String(p.person ? mv(p.name, 'name') : p.name || '?')[0]}</i>}<h3>{p.person ? mv(p.name, 'name') : p.name}</h3>
              <dl>{[...(type || !p.owed ? [] : [['Assets', amt(p.assets)], ['Loans', amt(p.owed), 'down']]), ['Profit', p.profit && inr(p.profit, 1), tone(p.profit)]].filter(([, v]) => v).map(([l, v, c]) => <div key={l}><dt>{l}</dt><dd className={c}>{v}</dd></div>)}{p.value ? <div className="big"><dt>{type ? (p.key === 'loans' ? 'Left to pay' : 'Value') : r.some ? 'Value' : 'Net worth'}</dt><dd>{amt(p.value)}</dd></div> : null}</dl></header>
            {p.tables.map((t) => (
              <section key={t.key} className={`pp-t k-${t.key}`} style={{ '--c': t.color }} aria-label={t.title}>
                {!type && <h4><i />{t.title}<b>{t.total ? amt(t.total) : ''}</b></h4>}
                <div className="pp-r h"><span>{t.what}</span>{t.cols.map((c, i) => <span key={i} className={`c${i === 4 ? ' last' : ''}`}>{c?.t}</span>)}</div>
                {t.groups.map((g, i) => <Fragment key={g.id || i}>{g.name && <div className="pp-r gr">{name(t, g)}{cells(t, g)}</div>}{g.rows.map((x) => <div key={x.id} className={`pp-r${g.name ? ' in' : ''}`}>{name(t, x)}{cells(t, x)}</div>)}</Fragment>)}
              </section>
            ))}
          </article>
        ) })}</div>
    </>
  )
}
/** what the funds together would have made in their benchmarks, where it is worked out for the same money */
const fundIndex = (mf) => (mf?.group?.index != null && mf.tot?.xirr != null && Math.abs((mf.group.xirr ?? 0) - mf.tot.xirr) < 0.003 ? mf.group.index : null)

// ── the top of the report: what the family is worth and who has it, and what the money is in ──
const Ring = ({ rows, label, value }) => { const at = rows.reduce((l, c) => [...l, (l[l.length - 1] || 0) + c.pct], []), ring = rows.map((c, i) => `${c.color} ${i ? at[i - 1] : 0}% ${Math.max(at[i] - 0.5, i ? at[i - 1] : 0)}%, var(--bg-card) ${Math.max(at[i] - 0.5, 0)}% ${at[i]}%`).join(', '); return <div className="rp-ring" style={{ background: `conic-gradient(${ring})` }}><span><small>{label}</small><b>{value}</b></span></div> }
const bar = (bits, sum) => <div className="oi-split">{bits.filter((b) => b.v > 0).map((b) => <i key={b.name} style={{ flexGrow: b.v, background: b.c }} title={`${b.name} ${pc((b.v / sum) * 100, 0)}`} />)}</div>
/** the smallest ones in one line, when the list is long */
const few = (l) => { const big = l.filter((c) => c.pct >= 2 || c.name === 'rest'), rest = l.filter((c) => !big.includes(c)); return l.length < 6 || rest.length < 2 ? l : [...big, { name: 'few', label: 'Others', color: '#64748b', value: rest.reduce((s, c) => s + c.value, 0), pct: rest.reduce((s, c) => s + c.pct, 0), tip: rest.map((c) => c.label).join(', ') }] }
const FACE = ['#60a5fa', '#f472b6', '#fbbf24', '#a78bfa', '#fb923c', '#22d3ee']
export function Summary({ r, f, phone, mv }) {
  const { inr } = useFmt(), amt = useAmt(phone), T = r.statement.totals, { cls: only, size, topEach = [] } = f.sub, net = T.net.total
  const all = r.classes.map((c) => ({ ...c, label: c.name === 'Real Estate' ? 'Real estate' : c.name, color: CLASS_COLOR[c.name] })), rows = few(fold(all, only, 'The rest'))
  const sizes = r.caps.map((c) => ({ ...c, label: CAP[c.name][0], color: CAP[c.name][1] })), caps = fold(sizes, size, 'Other sizes'), eq = caps.reduce((s, c) => s + c.value, 0)
  // whose it is; for one person, what it is in
  const people = r.people.length > 1, owns = people ? r.people.map((p, i) => ({ id: p.id, name: p.id ? mv(p.first, 'name') : p.first, c: FACE[i % 6], face: i % 6, v: T.net.by[p.id] || 0 })) : [...r.statement.assets].sort((a, b) => b.total - a.total).slice(0, 5).map((l) => ({ id: l.key, name: l.name, c: l.color, v: l.total })), whole = people ? net : T.assets.total, parts = owns.every((p) => p.v >= 0) && whole > 0
  if (!r.holdings.length && !r.loans.length) return <div className="mf-card rp-e">Nothing here for what is picked.</div>
  return (
    <>
      <div className="rp-up">
        <div className="mf-card rp-nw n">
          <div className="big"><span>{r.some ? 'Value of what you picked' : 'Net worth'} <small>as on {dayOf(r.now)}</small></span><b className={net < 0 ? 'down' : ''}>{amt(net)}</b></div>
          <div className="two">{r.some ? <div><span>Invested</span><b>{amt(r.total.invested)}</b></div> : <><div><span>Assets</span><b>{amt(T.assets.total)}</b></div><div><span>Loans</span><b className={T.loans.total ? 'down' : ''}>{T.loans.total ? amt(T.loans.total) : 'None'}</b></div></>}{r.total.profit ? <div><span>Profit{r.total.pct != null && <small className={tone(r.total.profit)}>{pc(r.total.pct, 1, 1)}</small>}</span><b className={tone(r.total.profit)}>{inr(r.total.profit, 1)}</b></div> : null}</div>
          {owns.length > 1 && <div className="own">{parts && bar(owns, whole)}<ul>{owns.map((p) => <li key={p.id}>{people ? <i className={`rf-av p${p.face}`} aria-hidden="true">{String(p.name || '?')[0]}</i> : <i className="sq" style={{ background: p.c }} />}<span>{p.name}</span><b className={p.v < 0 ? 'down' : ''}>{amt(p.v)}</b><em>{parts ? share1((p.v / whole) * 100) : ''}</em></li>)}</ul></div>}
        </div>
        {rows.length > 0 && <div className="mf-card rp-aa n">
          <h3>Asset allocation</h3>
          <div className="l"><Ring rows={rows} label="Assets" value={inr(r.total.assets)} /><ul>{rows.map((c) => <li key={c.name} title={c.tip}><i style={{ background: c.color }} /><span>{c.label}</span><b>{share1(c.pct)}</b><em>{inr(c.value)}</em></li>)}</ul></div>
          {eq > 0 && <div className="cap"><p><span>Inside equity</span><em>{inr(eq)}</em></p>{bar(caps.map((c) => ({ name: c.label, c: c.color, v: c.value })), eq)}<p className="k">{caps.map((c) => <span key={c.name}><i style={{ background: c.color }} />{c.label} <b>{share1(c.pct)}</b></span>)}</p></div>}
        </div>}
      </div>
      {topEach.includes('cls') && <Each r={r} rows={r.classEach} cols={all} only={only} what="Fund or type" phone={phone} />}
      {topEach.includes('cap') && r.capEach.length > 0 && <Each r={r} rows={r.capEach} cols={sizes} only={size} what="Fund or stock" phone={phone} />}
    </>
  )
}
const REST = '#475569'
/** only some of them: the others go together in one grey line, so the whole stays the whole */
function fold(rows, only, rest) {
  if (!only?.length || rows.every((c) => only.includes(c.name))) return rows
  const gone = rows.filter((c) => !only.includes(c.name)), by = {}; for (const c of gone) for (const [k, v] of Object.entries(c.by)) by[k] = (by[k] || 0) + v
  return [...rows.filter((c) => only.includes(c.name)), { name: 'rest', label: rest, color: REST, value: gone.reduce((s, c) => s + c.value, 0), pct: gone.reduce((s, c) => s + c.pct, 0), by }]
}
/** what each fund, share or type is made of: a bar on its line, and its share in every size or asset. Only some: how much of those it has, the most first */
function Each({ r, rows, cols, only, what, phone }) {
  const amt = useAmt(phone), [all, setAll] = useState(false), pick = only?.length ? cols.filter((c) => only.includes(c.name)) : cols, colour = Object.fromEntries(r.cats.map((c) => [c.key, c.color]))
  const list = rows.map((x) => ({ ...x, sum: pick.reduce((s, c) => s + (x.by[c.name] || 0), 0) })).filter((x) => x.sum > 0.5).sort((x, y) => y.sum - x.sum), cut = all || list.length <= 14 ? list : list.slice(0, 12)
  const part = (x, c) => ((x.by[c.name] || 0) / x.total) * 100, bits = (x) => pick.map((c) => [c, part(x, c)]).filter(([, v]) => v > 0)
  return (
    <div className="mf-card rp-g ea n" style={{ '--n': pick.length }}>
      <div className="rp-r h"><span>{what}</span>{pick.map((c) => <span key={c.name} className="c pt">{pick.length === 1 ? 'Share of it' : c.label}</span>)}<span className="c">{pick.length === cols.length ? 'Value' : pick.length === 1 ? pick[0].label : 'Together'}</span></div>
      {cut.map((x) => (
        <div key={x.key} className="rp-r"><span className="nm"><i className="dt" style={{ background: colour[x.cat] }} /><span><b>{x.name}</b><i className="bar">{bits(x).map(([c, v]) => <u key={c.name} style={{ width: `${v}%`, background: c.color }} />)}</i>{phone && <small>{bits(x).map(([c, v]) => `${c.label} ${share1(v)}`).join(' · ')}</small>}</span></span>
          {pick.map((c) => <span key={c.name} className={`c pt${x.by[c.name] > 0 ? '' : ' nil'}`}>{x.by[c.name] > 0 ? share1(part(x, c)) : '–'}</span>)}<span className="c"><b>{amt(x.sum)}</b></span></div>
      ))}
      {cut.length < list.length && <button type="button" className="rp-more" onClick={() => setAll(true)}>Show more · {list.length - cut.length} left</button>}
    </div>
  )
}
const CAP = { Large: ['Large cap', '#60a5fa'], Mid: ['Mid cap', '#a78bfa'], Small: ['Small cap', '#fbbf24'], Others: ['Not classified', '#64748b'] }

// ── the transactions ──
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
