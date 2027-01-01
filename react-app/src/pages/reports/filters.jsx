// What a report is about: what to show, whose money, and which investments (a type, or only some portfolios or deposits of
// it). Beside the report on a laptop, in a sheet on a phone. Every tick changes the report at once; nothing ticked under
// Family or Investments means everything. f and its changes live in ReportsPage.jsx.
import { useState } from 'react'
import { ArrowLeftRight, Check, ChevronDown, CreditCard, Gauge, LayoutGrid, List, Minus, PieChart, Scale, ShieldCheck, TrendingUp, X } from 'lucide-react'
import { KindIcon } from './bits'

// key, name, icon, and what it can be narrowed by
export const PARTS = [
  ['net', 'Net worth statement', Scale], ['sum', 'Investment summary', LayoutGrid], ['list', 'Every investment', List], ['alloc', 'Asset allocation', PieChart], ['caps', 'Market cap', Gauge],
  ['perf', 'Performance', TrendingUp], ['loans', 'Loans', CreditCard, [['loan', 'Loan type'], ['lender', 'Lender']]], ['cover', 'Insurance', ShieldCheck, [['cover', 'Policy type'], ['insurer', 'Company']]], ['txns', 'Transactions', ArrowLeftRight, [['txn', 'Kind']]],
]
const FIRST = ['net', 'sum', 'alloc'], KEEP = 'cf-report'
// src: the investments picked ({} is all); sub: finer picks { kind, type, plan, house (funds), cap, sector (stocks), 'k:gold' (types of gold),
// loan, lender, cover, insurer, txn }; fy: the years of the transactions ('': the latest, 'all', or a list)
export const EMPTY = { who: [], src: {}, sub: {}, parts: FIRST, group: 'type', fy: '' }
/** the report made last time, kept in this browser */
export function savedReport() {
  try { const f = JSON.parse(localStorage.getItem(KEEP) || 'null'); return f && Array.isArray(f.parts) ? { ...EMPTY, ...f, parts: f.parts.filter((p) => PARTS.some(([k]) => k === p)) } : EMPTY } catch { return EMPTY }
}
export const keepReport = (f) => { try { localStorage.setItem(KEEP, JSON.stringify(f)) } catch { /* a private window */ } }

/** tick or untick one thing inside a type: all of them ticked is the whole type */
export function tapItem(src, cat, id, ids) {
  const now = src[cat] === 1 ? ids : (src[cat] || []).filter((x) => ids.includes(x)), next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id], out = { ...src }
  if (!next.length) delete out[cat]; else out[cat] = next.length === ids.length ? 1 : next
  return out
}

/** the same for what a part or a type is made of: fund types, company sizes, policy types, kinds of transactions */
export function tapSub(sub, key, id, ids) {
  const now = sub[key] ? sub[key].filter((x) => ids.includes(x)) : [], next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id], out = { ...sub }
  if (!next.length || next.length === ids.length) delete out[key]; else out[key] = next
  return out
}

const Tick = ({ on, part }) => <i className={`rf-t${on || part ? ' on' : ''}`}>{part ? <Minus size={12} strokeWidth={3.4} /> : on ? <Check size={12} strokeWidth={3.4} /> : null}</i>
const Row = ({ on, part, onClick, icon, label, side }) => (
  <button type="button" role="checkbox" aria-checked={part ? 'mixed' : !!on} className="rf-r" onClick={onClick}><Tick on={on} part={part} />{icon}<span>{label}</span>{side != null && <em className="n">{side}</em>}</button>
)
function Group({ title, clear, children }) {
  return <section className="rf-g"><header><h3>{title}</h3>{clear && <button type="button" onClick={clear}>Clear</button>}</header>{children}</section>
}
const FEW = 6
/** one list of finer picks: the first few, and the rest on a tap */
function Finer({ x, titled }) {
  const [all, setAll] = useState(false), n = x.items.length, few = n > FEW + 2 && !all ? x.items.filter((it, i) => i < FEW || x.on(it.id)) : x.items
  return <div role="group" aria-label={x.title}>{titled && <h4>{x.title}</h4>}{few.map((it) => <Row key={it.id} on={x.on(it.id)} label={it.name} side={it.side} onClick={() => x.tap(it.id)} />)}{n > FEW + 2 && (all || few.length < n) && <button type="button" className="rf-all" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `${n - few.length} more`}</button>}</div>
}
/** a row that opens to finer picks: lists: [{ title, items: [{ id, name, side }], on(id), tap(id) }] */
function Opens({ row, name, lists, open, flip }) {
  const l = lists.filter((x) => x.items.length > 1)
  return (
    <div className={`rf-o${open && l.length ? ' open' : ''}`}>
      <div className="rf-c">{row}{l.length ? <button type="button" className="rf-x" onClick={flip} aria-expanded={open} aria-label={`${open ? 'Close' : 'Open'} ${name}`}><ChevronDown size={15} /></button> : <span className="rf-x" />}</div>
      {open && l.length > 0 && <div className="rf-in">{l.map((x) => <Finer key={x.title} x={x} titled={l.length > 1} />)}</div>}
    </div>
  )
}

export function Filters({ f, set, people, facets, subs, years, mv, inr }) {
  const [open, setOpen] = useState(() => new Set(Object.entries(f.src).filter(([, v]) => Array.isArray(v)).map(([k]) => k)))
  const flip = (k) => setOpen((o) => { const n = new Set(o); if (!n.delete(k)) n.add(k); return n })
  const short = new Set(people.map((p) => p.first)).size === people.length   // first names, unless two are the same
  const every = f.parts.length === PARTS.length, inOrder = (l) => PARTS.map(([k]) => k).filter((k) => l.includes(k))
  // finer picks of a part or a type; ticking one also ticks the part or the type itself
  const list = (key, title, more) => { const items = subs[key] || [], ids = items.map((x) => x.id), v = f.sub[key]; return { title, items: items.map((x) => ({ ...x, side: x.value != null ? inr(x.value) : x.n })), on: (id) => !!v?.includes(id), tap: (id) => set({ sub: tapSub(f.sub, key, id, ids), ...more }) } }
  const tapCat = (c) => { const src = { ...f.src }, sub = { ...f.sub }; if (src[c.key]) { delete src[c.key]; c.subs.forEach(([k]) => delete sub[k]) } else src[c.key] = 1; set({ src, sub }) }
  const fy = f.fy === 'all' ? years : Array.isArray(f.fy) ? years.filter((y) => f.fy.includes(y)) : years.slice(0, 1)
  const yearList = { title: 'Financial year', items: years.map((y) => ({ id: y, name: `Apr ${y.slice(0, 4)} – Mar ${Number(y.slice(0, 4)) + 1}` })), on: (y) => f.parts.includes('txns') && fy.includes(y), tap: (y) => { const next = years.filter((v) => (v === y ? !fy.includes(v) || !f.parts.includes('txns') : fy.includes(v))); set({ fy: !next.length ? '' : next.length === years.length ? 'all' : next, ...(f.parts.includes('txns') ? {} : { parts: inOrder([...f.parts, 'txns']) }) }) } }
  return (
    <div className="rf">
      <Group title="Include">
        {PARTS.map(([k, l, I, finer = []]) => { const on = f.parts.includes(k), part = on && finer.some(([s]) => f.sub[s]?.length)
          return <Opens key={k} name={l} open={open.has(k)} flip={() => flip(k)} lists={[...finer.map(([s, what]) => list(s, what, on ? {} : { parts: inOrder([...f.parts, k]) })), ...(k === 'txns' ? [yearList] : [])]}
            row={<Row on={on} part={part} icon={<I size={15} className="rf-i" />} label={l} onClick={() => { const s2 = { ...f.sub }; if (on) finer.forEach(([s]) => delete s2[s]); set({ parts: on ? f.parts.filter((x) => x !== k) : inOrder([...f.parts, k]), sub: s2 }) }} />} /> })}
        <button type="button" className="rf-more" onClick={() => set({ parts: every ? FIRST : PARTS.map(([k]) => k) })}>{every ? 'Only the main ones' : 'Tick everything'}</button>
      </Group>
      {people.length > 1 && <Group title="Family" clear={f.who.length ? () => set({ who: [] }) : null}>
        {people.map((p, i) => <div key={p.id} className="rf-c"><Row on={f.who.includes(p.id)} icon={<i className={`rf-av p${i % 6}`}>{String(mv(p.name, 'name') || '?')[0]}</i>} label={mv(short ? p.first : p.name, 'name')} side={p.value ? inr(p.value) : '—'} onClick={() => set({ who: f.who.includes(p.id) ? f.who.filter((x) => x !== p.id) : people.map((x) => x.id).filter((x) => f.who.includes(x) || x === p.id) })} /><span className="rf-x" /></div>)}
      </Group>}
      {facets.length > 0 && <Group title="Investments" clear={Object.keys(f.src).length ? () => set({ src: {}, sub: Object.fromEntries(Object.entries(f.sub).filter(([k]) => !facets.some((c) => c.subs.some(([x]) => x === k)))) }) : null}>
        {facets.map((c) => { const v = f.src[c.key], ids = c.items.map((x) => x.id), part = Array.isArray(v) || (v === 1 && c.subs.some(([k]) => f.sub[k]?.length))
          return <Opens key={c.key} name={c.name} open={open.has(c.key)} flip={() => flip(c.key)}
            lists={[{ title: c.key === 'mf' || c.key === 'stocks' ? 'Portfolio' : 'Each one', items: c.items.map((x) => ({ id: x.id, name: mv(x.name, 'name'), side: inr(x.value) })), on: (id) => v === 1 || (Array.isArray(v) && v.includes(id)), tap: (id) => set({ src: tapItem(f.src, c.key, id, ids) }) }, ...c.subs.map(([k, what]) => list(k, what, v ? {} : { src: { ...f.src, [c.key]: 1 } }))]}
            row={<Row on={v === 1} part={part} icon={<KindIcon k={c.key} c={c.color} />} label={c.name} side={inr(c.value)} onClick={() => tapCat(c)} />} /> })}
      </Group>}
    </div>
  )
}

/** what is picked, as tags over the report: a tap takes one away */
export function Tags({ f, set, people, facets, subs, mv }) {
  const tags = [
    ...people.filter((p) => f.who.includes(p.id)).map((p) => ({ key: `w${p.id}`, text: mv(p.first, 'name'), off: () => set({ who: f.who.filter((x) => x !== p.id) }) })),
    ...facets.flatMap((c) => { const v = f.src[c.key], ids = c.items.map((x) => x.id); return v === 1 ? [{ key: c.key, text: c.name, c: c.color, off: () => { const src = { ...f.src }; delete src[c.key]; set({ src }) } }]
      : Array.isArray(v) ? c.items.filter((x) => v.includes(x.id)).map((x) => ({ key: `${c.key}${x.id}`, text: mv(x.name, 'name'), c: c.color, off: () => set({ src: tapItem(f.src, c.key, x.id, ids) }) })) : [] }),
  ]
  for (const [k, l] of Object.entries(subs)) if (f.sub[k]) tags.push(...l.filter((x) => f.sub[k].includes(x.id)).map((x) => ({ key: `s${k}${x.id}`, text: x.name, off: () => set({ sub: tapSub(f.sub, k, x.id, l.map((y) => y.id)) }) })))
  if (!tags.length) return <div className="rf-tags"><span className="all">Everyone · all investments</span></div>
  return <div className="rf-tags">{tags.map((t) => <button key={t.key} type="button" onClick={t.off} aria-label={`Remove ${t.text}`}>{t.c && <i className="dt" style={{ background: t.c }} />}{t.text}<X size={13} /></button>)}{tags.length > 1 && <button type="button" className="clr" onClick={() => set({ who: [], src: {}, sub: {} })}>Clear all</button>}</div>
}
