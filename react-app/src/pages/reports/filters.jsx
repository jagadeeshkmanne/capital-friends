// What a report is about: what to show, whose money, and which investments (a type, or only some portfolios or deposits of
// it). Beside the report on a laptop, in a sheet on a phone. Every tick changes the report at once; nothing ticked under
// Family or Investments means everything, and so does nothing ticked inside a row that is. A row with more inside: its box ticks it, its
// name ticks it and opens it, its arrow only opens it. f and its changes live in ReportsPage.jsx.
import { useState } from 'react'
import { ArrowLeftRight, Check, ChevronDown, CreditCard, Gauge, LayoutGrid, List, Minus, PieChart, ReceiptIndianRupee, Scale, ShieldCheck, TrendingUp, X } from 'lucide-react'
import When from '../accounts/spending/When'
import { KindIcon } from './bits'

// key, name, icon, and what it can be narrowed by: [key in sub, title, 'show' for more to show (ticks that add a table)]
const GROUP = [['group', 'Group by', 'one']]
export const PARTS = [
  ['net', 'Net worth statement', Scale, [['netEach', 'Also show', 'show']]], ['sum', 'Investment summary', LayoutGrid, GROUP], ['list', 'Every investment', List, GROUP],
  ['alloc', 'Asset allocation', PieChart, [['cls', 'Only'], ['clsEach', 'Also show', 'show']]], ['caps', 'Market cap', Gauge, [['size', 'Company size'], ['capIn', 'Held in'], ['capEach', 'Also show', 'show']]],
  ['perf', 'Performance', TrendingUp, [['perfEach', 'Also show', 'show']]], ['loans', 'Loans', CreditCard, [['loan', 'Loan type'], ['lender', 'Lender']]], ['cover', 'Insurance', ShieldCheck, [['cover', 'Policy type'], ['insurer', 'Company']]], ['spend', 'Spending', ReceiptIndianRupee, [['spendIn', 'When', 'range'], ['spendCat', 'What it was for'], ['spendEach', 'Also show', 'show']]], ['txns', 'Transactions', ArrowLeftRight, [['txn', 'Kind']]],
]
// ticked at first: all that is useful to read. The two long lists (every investment, the transactions) are one tap away
const FIRST = ['net', 'sum', 'alloc', 'caps', 'perf', 'loans', 'cover'], KEEP = 'cf-report', BEFORE = 'net,sum,alloc'   // before: the first ones until 1 Jan 2027, kept by those who never changed them
// spendIn: the dates of the spending, { from, to } (null: the last six months there are entries of).
// src: the investments picked ({} is all); sub: finer picks { kind, type, plan, house (funds), cap, sector (stocks), 'k:gold' (types of gold),
// loan, lender, cover, insurer, txn; for one part only: cls, size, capIn, and what more it shows: netEach, clsEach, capEach, perfEach }; fy: the years of the transactions ('': the latest, 'all', or a list)
export const EMPTY = { who: [], src: {}, sub: {}, parts: FIRST, group: 'type', fy: '', spendIn: null }
/** what more a part can show, and how the investments can be grouped */
export const MORE = { netEach: [{ id: 'each', name: 'Each investment' }], clsEach: [{ id: 'each', name: 'Each fund and type' }], capEach: [{ id: 'each', name: 'Each fund and stock' }], perfEach: [{ id: 'port', name: 'Each portfolio' }, { id: 'fund', name: 'Each fund and stock' }], spendEach: [{ id: 'names', name: 'Shops and people' }, { id: 'accs', name: 'Each account and card' }, { id: 'all', name: 'Every entry' }], group: [{ id: 'type', name: 'Type' }, { id: 'who', name: 'Person' }] }
/** the finer picks that are filters, not more to show */
export const finerOf = (sub) => Object.entries(sub || {}).filter(([k]) => !MORE[k])
/** the report made last time, kept in this browser */
export function savedReport() {
  try { const f = JSON.parse(localStorage.getItem(KEEP) || 'null'); return f && Array.isArray(f.parts) ? { ...EMPTY, ...f, parts: f.parts.join() === BEFORE ? FIRST : f.parts.filter((p) => PARTS.some(([k]) => k === p)) } : EMPTY } catch { return EMPTY }
}
export const keepReport = (f) => { try { localStorage.setItem(KEEP, JSON.stringify(f)) } catch { /* a private window */ } }

/** tick or untick one thing inside a type: none ticked is the whole type again */
export function tapItem(src, cat, id, ids) {
  const now = Array.isArray(src[cat]) ? src[cat].filter((x) => ids.includes(x)) : [], next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id]
  return { ...src, [cat]: next.length ? next : 1 }
}

/** the same for what a part or a type is made of: fund types, company sizes, policy types, kinds of transactions */
export function tapSub(sub, key, id, ids) {
  const now = sub[key] ? sub[key].filter((x) => ids.includes(x)) : [], next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id], out = { ...sub }
  if (!next.length) delete out[key]; else out[key] = next
  return out
}

const Tick = ({ on, part }) => <i className={`rf-t${on || part ? ' on' : ''}`}>{part ? <Minus size={12} strokeWidth={3.4} /> : on ? <Check size={12} strokeWidth={3.4} /> : null}</i>
export const Row = ({ on, part, onClick, icon, label, side, one }) => (
  <button type="button" role={one ? 'radio' : 'checkbox'} aria-checked={part ? 'mixed' : !!on} className={`rf-r${one ? ' one' : ''}`} onClick={onClick}><Tick on={on} part={part} />{icon}<span>{label}</span>{side != null && <em className="n">{side}</em>}</button>
)
export function Group({ title, clear, children }) {
  return <section className="rf-g"><header><h3>{title}</h3>{clear && <button type="button" onClick={clear}>Clear</button>}</header>{children}</section>
}
const FEW = 6
/** one list of finer picks: the first few, and the rest on a tap */
function Finer({ x, titled }) {
  const [all, setAll] = useState(false); if (x.node !== undefined) return x.node ? <div role="group" aria-label={x.title}>{x.node}</div> : null
  const n = x.items.length, few = n > FEW + 2 && !all ? x.items.filter((it, i) => i < FEW || x.on(it.id)) : x.items
  return <div role="group" aria-label={x.title}>{titled && <h4>{x.title}</h4>}{few.map((it) => <Row key={it.id} one={x.one} on={x.on(it.id)} label={it.name} side={it.side} onClick={() => x.tap(it.id)} />)}{n > FEW + 2 && (all || few.length < n) && <button type="button" className="rf-all" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `${n - few.length} more`}</button>}</div>
}
/** a row that opens to finer picks. tap: its box; lists: [{ title, items: [{ id, name, side }], on(id), tap(id), one, show }] */
function Opens({ on, part, tap, icon, name, side, lists, open, flip }) {
  const l = lists.filter((x) => x.node || (x.node === undefined && x.items.length > (x.show ? 0 : 1))), box = () => { if (on && open) flip(); tap() }
  if (!l.length) return <Row on={on} part={part} icon={icon} label={name} side={side} onClick={tap} />
  return (
    <div className={`rf-o${open ? ' open' : ''}`}>
      <div className={`rf-c${on || part ? ' on' : ''}`}>
        <button type="button" role="checkbox" aria-checked={part ? 'mixed' : !!on} aria-label={name} className="rf-k" onClick={box}><Tick on={on} part={part} /></button>
        <button type="button" className="rf-n" aria-expanded={open} onClick={() => { if (!on) tap(); if (on || !open) flip() }}>{icon}<span>{name}</span>{side != null && <em className="n">{side}</em>}</button>
        <button type="button" className="rf-x" onClick={flip} aria-expanded={open} aria-label={`${open ? 'Close' : 'Open'} ${name}`}><ChevronDown size={15} /></button>
      </div>
      {open && <div className="rf-in">{l.map((x) => <Finer key={x.title} x={x} titled={l.length > 1 || x.show || x.one} />)}</div>}
    </div>
  )
}

export function Filters({ f, set, people, facets, subs, years, mv, inr, spendWhen = null }) {
  // what has finer picks is open when the filter opens, so they can be seen
  const [open, setOpen] = useState(() => new Set([...Object.entries(f.src).filter(([, v]) => Array.isArray(v)).map(([k]) => k), ...facets.filter((c) => c.subs.some(([k]) => f.sub[k]?.length)).map((c) => c.key), ...PARTS.filter(([, , , finer = []]) => finer.some(([k]) => f.sub[k]?.length)).map(([k]) => k)]))
  const flip = (k) => setOpen((o) => { const n = new Set(o); if (!n.delete(k)) n.add(k); return n })
  const short = new Set(people.map((p) => p.first)).size === people.length   // first names, unless two are the same
  const every = f.parts.length === PARTS.length, inOrder = (l) => PARTS.map(([k]) => k).filter((k) => l.includes(k))
  // finer picks of a part or a type; ticking one also ticks the part or the type itself
  const list = (key, title, more, how) => {
    if (key === 'spendIn') return { title, show: true, items: [], node: spendWhen && <When {...spendWhen} onPick={(r) => set({ spendIn: r, ...more })} /> }
    const items = MORE[key] || subs[key] || [], ids = items.map((x) => x.id), v = f.sub[key], show = how === 'show'
    if (how === 'one') return { title, show: true, one: true, items, on: (id) => f[key] === id, tap: (id) => set({ [key]: id, ...more }) }
    // a company size or an asset is picked to see where it is: the table of each fund comes with it
    const along = { size: 'capEach', cls: 'clsEach' }[key]
    return { title, show, items: items.map((x) => ({ ...x, side: x.value != null ? inr(x.value) : x.n })), on: (id) => !!v?.includes(id), tap: (id) => { const sub = tapSub(f.sub, key, id, ids); set({ sub: along && sub[key] && !v ? { ...sub, [along]: ['each'] } : sub, ...more }) } }
  }
  const tapCat = (c) => { const src = { ...f.src }, sub = { ...f.sub }; if (src[c.key]) { delete src[c.key]; c.subs.forEach(([k]) => delete sub[k]) } else src[c.key] = 1; set({ src, sub }) }
  const fy = f.fy === 'all' ? years : Array.isArray(f.fy) ? years.filter((y) => f.fy.includes(y)) : years.slice(0, 1)
  const yearList = { title: 'Financial year', items: years.map((y) => ({ id: y, name: `Apr ${y.slice(0, 4)} – Mar ${Number(y.slice(0, 4)) + 1}` })), on: (y) => f.parts.includes('txns') && fy.includes(y), tap: (y) => { const next = years.filter((v) => (v === y ? !fy.includes(v) || !f.parts.includes('txns') : fy.includes(v))); set({ fy: !next.length ? '' : next.length === years.length ? 'all' : next, ...(f.parts.includes('txns') ? {} : { parts: inOrder([...f.parts, 'txns']) }) }) } }
  return (
    <div className="rf">
      <Group title="Include">
        {PARTS.map(([k, l, I, finer = []]) => { const on = f.parts.includes(k), part = on && finer.some(([s]) => !MORE[s] && f.sub[s]?.length)
          return <Opens key={k} name={l} open={open.has(k)} flip={() => flip(k)} lists={[...finer.map(([s, what, how]) => list(s, what, on ? {} : { parts: inOrder([...f.parts, k]) }, how)), ...(k === 'txns' ? [yearList] : [])]}
            on={on} part={part} icon={<I size={15} className="rf-i" />} tap={() => { const s2 = { ...f.sub }; if (on) finer.forEach(([s]) => delete s2[s]); set({ parts: on ? f.parts.filter((x) => x !== k) : inOrder([...f.parts, k]), sub: s2 }) }} /> })}
        <button type="button" className="rf-more" onClick={() => set({ parts: every ? FIRST : PARTS.map(([k]) => k) })}>{every ? 'Only the main ones' : 'Tick everything'}</button>
      </Group>
      {people.length > 1 && <Group title="Family" clear={f.who.length ? () => set({ who: [] }) : null}>
        {people.map((p, i) => <div key={p.id} className="rf-p"><Row on={f.who.includes(p.id)} icon={<i className={`rf-av p${i % 6}`}>{String(mv(p.name, 'name') || '?')[0]}</i>} label={mv(short ? p.first : p.name, 'name')} side={p.value ? inr(p.value) : '—'} onClick={() => set({ who: f.who.includes(p.id) ? f.who.filter((x) => x !== p.id) : people.map((x) => x.id).filter((x) => f.who.includes(x) || x === p.id) })} /><span className="rf-x" /></div>)}
      </Group>}
      {facets.length > 0 && <Group title="Investments" clear={Object.keys(f.src).length ? () => set({ src: {}, sub: Object.fromEntries(Object.entries(f.sub).filter(([k]) => !facets.some((c) => c.subs.some(([x]) => x === k)))) }) : null}>
        {facets.map((c) => { const v = f.src[c.key], ids = c.items.map((x) => x.id), part = (Array.isArray(v) && v.length < ids.length) || (!!v && c.subs.some(([k]) => f.sub[k]?.length))
          return <Opens key={c.key} name={c.name} open={open.has(c.key)} flip={() => flip(c.key)}
            lists={[{ title: c.key === 'mf' || c.key === 'stocks' ? 'Portfolio' : 'Each one', items: c.items.map((x) => ({ id: x.id, name: mv(x.name, 'name'), side: inr(x.value) })), on: (id) => Array.isArray(v) && v.includes(id), tap: (id) => set({ src: tapItem(f.src, c.key, id, ids) }) }, ...c.subs.map(([k, what]) => list(k, what, v ? {} : { src: { ...f.src, [c.key]: 1 } }))]}
            on={!!v} part={part} icon={<KindIcon k={c.key} c={c.color} />} side={inr(c.value)} tap={() => tapCat(c)} /> })}
      </Group>}
    </div>
  )
}

/** what is picked, as tags over the report: a tap takes one away */
export function Tags({ f, set, people, facets, subs, mv }) {
  const tags = [
    ...people.filter((p) => f.who.includes(p.id)).map((p) => ({ key: `w${p.id}`, text: mv(p.first, 'name'), off: () => set({ who: f.who.filter((x) => x !== p.id) }) })),
    ...facets.flatMap((c) => { const v = f.src[c.key], ids = c.items.map((x) => x.id); return v === 1 ? [{ key: c.key, text: c.name, c: c.color, off: () => { const src = { ...f.src }; delete src[c.key]; set({ src }) } }]
      : Array.isArray(v) ? c.items.filter((x) => v.includes(x.id)).map((x) => ({ key: `${c.key}${x.id}`, text: mv(x.name, 'name'), c: c.color, off: () => { const src = tapItem(f.src, c.key, x.id, ids); if (src[c.key] === 1) delete src[c.key]; set({ src }) } })) : [] }),
  ]
  for (const [k, l] of Object.entries(subs)) if (f.sub[k] && !MORE[k]) tags.push(...l.filter((x) => f.sub[k].includes(x.id)).map((x) => ({ key: `s${k}${x.id}`, text: x.name, off: () => set({ sub: tapSub(f.sub, k, x.id, l.map((y) => y.id)) }) })))
  if (!tags.length) return <div className="rf-tags"><span className="all">Everyone · all investments</span></div>
  return <div className="rf-tags">{tags.map((t) => <button key={t.key} type="button" onClick={t.off} aria-label={`Remove ${t.text}`}>{t.c && <i className="dt" style={{ background: t.c }} />}{t.text}<X size={13} /></button>)}{tags.length > 1 && <button type="button" className="clr" onClick={() => set({ who: [], src: {}, sub: {} })}>Clear all</button>}</div>
}
