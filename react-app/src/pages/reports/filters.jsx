// What a report is about: what to show, whose money, and which investments (a type, or only some portfolios or deposits of
// it). Beside the report on a laptop, in a sheet on a phone. What is ticked is what the report has (utils/ticks.js): everyone and every
// investment at first, and every tick changes it at once. "Only" beside a name leaves just that one, "Untick all" empties a list. A row with more inside: its
// box ticks it, its name ticks it and opens it, its arrow only opens it. f and its changes live in ReportsPage.jsx.
import { useState } from 'react'
import { ArrowLeftRight, Check, ChevronDown, CreditCard, LayoutGrid, List, Minus, PieChart, ReceiptIndianRupee, Scale, ShieldCheck, X } from 'lucide-react'
import When from '../accounts/spending/When'
import { NONE, dropTag, dropType, insideOf, isOn, keepTicked, setInside, setType, tagsFor, tapInside, tapTick, typeOn, typeTags } from '../../utils/ticks'
import { KindIcon } from './bits'

// key, name, icon, and what it can be narrowed by: [key in sub, title, 'show' for more to show (ticks that add a table)]
export const PARTS = [
  ['top', 'Net worth and allocation', PieChart, [['cls', 'Asset'], ['size', 'Company size'], ['capIn', 'Equity held in'], ['topEach', 'Also show', 'show']]], ['net', 'Net worth statement', Scale, [['netEach', 'Also show', 'show']]],
  ['types', 'Returns by type', LayoutGrid, [['typesEach', 'Also show', 'show']]], ['inv', 'Investments in detail', List, [['group', 'A card for', 'one']]],
  ['loans', 'Loans', CreditCard, [['loan', 'Loan type'], ['lender', 'Lender']]], ['cover', 'Insurance', ShieldCheck, [['cover', 'Policy type'], ['insurer', 'Company']]], ['spend', 'Spending', ReceiptIndianRupee, [['spendIn', 'When', 'range'], ['spendCat', 'What it was for'], ['spendEach', 'Also show', 'show']]], ['txns', 'Transactions', ArrowLeftRight, [['txn', 'Kind']]],
]
// ticked at first: all that is useful to read, each thing once. The rest is one tap away
const FIRST = ['top', 'net', 'inv', 'loans', 'cover'], KEEP = 'cf-report-2'
// who, src and sub are kept as utils/ticks.js says: empty is all of it.
// spendIn: the dates of the spending, { from, to } (null: the last six months there are entries of).
// src: the investments picked ({} is all); sub: finer picks { kind, type, plan, house (funds), cap, sector (stocks), 'k:gold' (types of gold),
// loan, lender, cover, insurer, txn; for the top: cls, size, capIn; and what more a part shows: topEach, netEach, typesEach, spendEach }; fy: the years of the transactions ('': the latest, 'all', or a list)
export const EMPTY = { who: [], src: {}, sub: {}, parts: FIRST, group: 'who', fy: '', spendIn: null }
/** what more a part can show, and how the investments can be grouped */
export const MORE = { topEach: [{ id: 'cls', name: 'Assets in each fund' }, { id: 'cap', name: 'Market cap of each fund' }], netEach: [{ id: 'each', name: 'Each investment' }], typesEach: [{ id: 'best', name: 'Best and weakest' }], spendEach: [{ id: 'names', name: 'Shops and people' }, { id: 'accs', name: 'Each account and card' }, { id: 'all', name: 'Every entry' }], group: [{ id: 'who', name: 'Each person' }, { id: 'type', name: 'Each type' }] }
/** the report made last time, kept in this browser */
export function savedReport() {
  try { const f = JSON.parse(localStorage.getItem(KEEP) || 'null'); return f && Array.isArray(f.parts) ? { ...EMPTY, ...f, parts: f.parts.filter((p) => PARTS.some(([k]) => k === p)) } : EMPTY } catch { return EMPTY }
}
export const keepReport = (f) => { try { localStorage.setItem(KEEP, JSON.stringify(f)) } catch { /* a private window */ } }

/** what more a part shows (ticks that add a table): on or off */
function tapMore(sub, key, id, ids) {
  const next = ids.filter((x) => (x === id) !== !!sub[key]?.includes(x)), out = { ...sub }
  if (next.length) out[key] = next; else delete out[key]
  return out
}
/** sub with this list kept ([] is all of it, and then there is nothing to keep) */
const withSub = (sub, key, l) => { const out = { ...sub }; if (l.length) out[key] = l; else delete out[key]; return out }
const without = (sub, keys) => Object.fromEntries(Object.entries(sub).filter(([k]) => !keys.includes(k)))

const Tick = ({ on, part }) => <i className={`rf-t${on || part ? ' on' : ''}`}>{part ? <Minus size={12} strokeWidth={3.4} /> : on ? <Check size={12} strokeWidth={3.4} /> : null}</i>
const Only = ({ name, onClick }) => <button type="button" className="rf-only" onClick={onClick} aria-label={`Only ${name}`}>Only</button>
export function Row({ on, part, onClick, icon, label, side, one, only }) {
  const row = <button type="button" role={one ? 'radio' : 'checkbox'} aria-checked={part ? 'mixed' : !!on} className={`rf-r${one ? ' one' : ''}`} onClick={onClick}><Tick on={on} part={part} />{icon}<span>{label}</span>{side != null && <em className="n">{side}</em>}</button>
  return only ? <div className="rf-w">{row}<Only name={label} onClick={only} /></div> : row
}
/** all: { on, set } — is the whole list ticked, and ticking or unticking all of it */
const All = ({ all }) => <button type="button" onClick={() => all.set(!all.on)}>{all.on ? 'Untick all' : 'Tick all'}</button>
export function Group({ title, clear, all, children }) {
  return <section className="rf-g"><header><h3>{title}</h3>{all ? <All all={all} /> : clear && <button type="button" onClick={clear}>Clear</button>}</header>{children}</section>
}
const FEW = 6
/** one list of finer picks: the first few and what is special (odd: the few that are in, or out), and the rest on a tap */
export function Finer({ x, titled }) {
  const [all, setAll] = useState(false); if (x.node !== undefined) return x.node ? <div role="group" aria-label={x.title}>{x.node}</div> : null
  const n = x.items.length, odd = x.odd || x.on, few = n > FEW + 2 && !all ? x.items.filter((it, i) => i < FEW || odd(it.id)) : x.items
  return <div role="group" aria-label={x.title}>{titled && <h4><span>{x.title}</span>{x.all && n > 2 && <All all={x.all} />}</h4>}{few.map((it) => <Row key={it.id} one={x.one} on={x.on(it.id)} label={it.name} side={it.side} onClick={() => x.tap(it.id)} only={x.only && n > 2 ? () => x.only(it.id) : null} />)}{n > FEW + 2 && (all || few.length < n) && <button type="button" className="rf-all" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `${n - few.length} more`}</button>}</div>
}
/** a row that opens to finer picks. tap: its box; lists: [{ title, items: [{ id, name, side }], on(id), tap(id), one, show, all, only }] */
export function Opens({ on, part, tap, icon, name, side, lists, open, flip, only }) {
  const l = lists.filter((x) => x.node || (x.node === undefined && x.items.length > (x.show ? 0 : 1)))
  if (!l.length) return <div className="rf-p"><Row on={on} part={part} icon={icon} label={name} side={side} onClick={tap} only={only} /><span className="rf-x" /></div>
  return (
    <div className={`rf-o${open ? ' open' : ''}`}>
      <div className={`rf-c${on || part ? ' on' : ''}`}>
        <button type="button" role="checkbox" aria-checked={part ? 'mixed' : !!on} aria-label={name} className="rf-k" onClick={tap}><Tick on={on} part={part} /></button>
        <button type="button" className="rf-n" aria-expanded={open} onClick={() => { if (!on && !part) tap(); if (on || part || !open) flip() }}>{icon}<span>{name}</span>{side != null && <em className="n">{side}</em>}</button>
        {only && <Only name={name} onClick={only} />}
        <button type="button" className="rf-x" onClick={flip} aria-expanded={open} aria-label={`${open ? 'Close' : 'Open'} ${name}`}><ChevronDown size={15} /></button>
      </div>
      {open && <div className="rf-in">{l.map((x) => <Finer key={x.title} x={x} titled={l.length > 1 || x.show || x.one} />)}</div>}
    </div>
  )
}

/** has: the parts this family has something for */
export function Filters({ f, set, people, facets, subs, years, has, mv, inr, spendWhen = null }) {
  // what has finer picks is open when the filter opens, so they can be seen
  const [open, setOpen] = useState(() => new Set([...Object.entries(f.src).filter(([, v]) => Array.isArray(v)).map(([k]) => k), ...facets.filter((c) => c.subs.some(([k]) => f.sub[k]?.length)).map((c) => c.key), ...PARTS.filter(([, , , finer = []]) => finer.some(([k]) => f.sub[k]?.length)).map(([k]) => k)]))
  const flip = (k) => setOpen((o) => { const n = new Set(o); if (!n.delete(k)) n.add(k); return n })
  const short = new Set(people.map((p) => p.first)).size === people.length   // first names, unless two are the same
  const offered = PARTS.filter(([k]) => has(k)), every = offered.every(([k]) => f.parts.includes(k)), inOrder = (l) => PARTS.map(([k]) => k).filter((k) => l.includes(k)), cats = facets.map((c) => c.key), pids = people.map((p) => p.id)
  // finer picks of a part or a type. live: the part or the type is ticked itself; more: what ticks it along with its first finer pick
  const list = (key, title, live, more, how) => {
    if (key === 'spendIn') return { title, show: true, items: [], node: spendWhen && <When {...spendWhen} onPick={(r) => set({ spendIn: r, ...more })} /> }
    const items = MORE[key] || subs[key] || [], ids = items.map((x) => x.id), v = f.sub[key], rows = items.map((x) => ({ ...x, side: x.value != null ? inr(x.value) : x.n }))
    if (how === 'one') return { title, show: true, one: true, items, on: (id) => f[key] === id, tap: (id) => set({ [key]: id, ...more }) }
    if (how === 'show') return { title, show: true, items: rows, on: (id) => !!v?.includes(id), tap: (id) => set({ sub: tapMore(f.sub, key, id, ids), ...more }) }
    // a company size or an asset is picked to see where it is: the table of each fund comes with it
    const along = { size: 'cap', cls: 'cls' }[key], put = (l) => { const sub = withSub(f.sub, key, l); set({ sub: along && l.length && !v ? { ...sub, topEach: [...new Set([...(sub.topEach || []), along])] } : sub, ...more }) }
    return { title, items: rows, on: (id) => live && isOn(v, id), odd: (id) => live && !!tagsFor(v, ids)?.some((t) => t.id === id), tap: (id) => put(live ? tapTick(v, id, ids) : keepTicked([id], ids)), only: (id) => put(keepTicked([id], ids)), all: { on: live && !tagsFor(v, ids), set: (yes) => put(yes ? [] : [NONE]) } }
  }
  const partly = (c) => Array.isArray(f.src[c.key]) || c.subs.some(([k]) => f.sub[k]?.length), finerKeys = facets.flatMap((c) => c.subs.map(([k]) => k))
  const tapCat = (c) => { const on = typeOn(f.src, c.key); set({ src: setType(f.src, c.key, on && !partly(c) ? 0 : 1, cats), sub: without(f.sub, c.subs.map(([k]) => k)) }) }
  const fy = f.fy === 'all' ? years : Array.isArray(f.fy) ? years.filter((y) => f.fy.includes(y)) : years.slice(0, 1)
  const yearList = { title: 'Financial year', items: years.map((y) => ({ id: y, name: `Apr ${y.slice(0, 4)} – Mar ${Number(y.slice(0, 4)) + 1}` })), on: (y) => f.parts.includes('txns') && fy.includes(y), tap: (y) => { const next = years.filter((v) => (v === y ? !fy.includes(v) || !f.parts.includes('txns') : fy.includes(v))); set({ fy: !next.length ? '' : next.length === years.length ? 'all' : next, ...(f.parts.includes('txns') ? {} : { parts: inOrder([...f.parts, 'txns']) }) }) } }
  return (
    <div className="rf">
      <Group title="Include" all={{ on: every, set: (yes) => set({ parts: yes ? offered.map(([k]) => k) : [] }) }}>
        {offered.map(([k, l, I, finer = []]) => { const on = f.parts.includes(k), own = finer.map(([s]) => s).filter((s) => !MORE[s]), part = on && own.some((s) => f.sub[s]?.length)
          return <Opens key={k} name={l} open={open.has(k)} flip={() => flip(k)} lists={[...finer.map(([s, what, how]) => list(s, what, on, on ? {} : { parts: inOrder([...f.parts, k]) }, how)), ...(k === 'txns' ? [yearList] : [])]} only={() => set({ parts: [k] })}
            on={on} part={part} icon={<I size={15} className="rf-i" />} tap={() => set({ parts: on && !part ? f.parts.filter((x) => x !== k) : inOrder([...f.parts, k]), sub: without(f.sub, part ? own : finer.map(([s]) => s)) })} /> })}
      </Group>
      {people.length > 1 && <Group title="Family" all={{ on: !tagsFor(f.who, pids), set: (yes) => set({ who: yes ? [] : [NONE] }) }}>
        {people.map((p, i) => <div key={p.id} className="rf-p"><Row on={isOn(f.who, p.id)} icon={<i className={`rf-av p${i % 6}`} aria-hidden="true">{String(mv(p.name, 'name') || '?')[0]}</i>} label={mv(short ? p.first : p.name, 'name')} side={p.value ? inr(p.value) : '—'} onClick={() => set({ who: tapTick(f.who, p.id, pids) })} only={() => set({ who: [p.id] })} /><span className="rf-x" /></div>)}
      </Group>}
      {facets.length > 0 && <Group title="Investments" all={{ on: !Object.keys(f.src).length && !facets.some(partly), set: (yes) => set({ src: yes ? {} : { [NONE]: 1 }, sub: without(f.sub, finerKeys) }) }}>
        {facets.map((c) => { const v = typeOn(f.src, c.key), ids = c.items.map((x) => x.id), inside = insideOf(f.src, c.key, ids), put = (l) => set({ src: setInside(f.src, c.key, l, ids, cats) })
          return <Opens key={c.key} name={c.name} open={open.has(c.key)} flip={() => flip(c.key)} only={() => set({ src: setType({ [NONE]: 1 }, c.key, 1, cats), sub: without(f.sub, finerKeys) })}
            lists={[{ title: c.key === 'mf' || c.key === 'stocks' ? 'Portfolio' : 'Each one', items: c.items.map((x) => ({ id: x.id, name: mv(x.name, 'name'), side: inr(x.value) })), on: (id) => inside.includes(id), odd: (id) => !!v && !!tagsFor(v === 1 ? [] : v, ids)?.some((t) => t.id === id), tap: (id) => set({ src: tapInside(f.src, c.key, id, ids, cats) }), only: (id) => set({ src: setInside({ [NONE]: 1 }, c.key, [id], ids, cats), sub: without(f.sub, finerKeys) }), all: { on: v === 1, set: (yes) => put(yes ? ids : []) } },
              ...c.subs.map(([k, what]) => list(k, what, !!v, v ? {} : { src: setType(f.src, c.key, 1, cats) }))]}
            on={!!v} part={!!v && partly(c)} icon={<KindIcon k={c.key} c={c.color} />} side={inr(c.value)} tap={() => tapCat(c)} /> })}
      </Group>}
    </div>
  )
}

const TITLES = Object.fromEntries(PARTS.flatMap(([, , , finer = []]) => finer.map(([k, l]) => [k, l])))
/** what is picked, in the fewest words: [{ key, text, c (its colour), who (is it a person), off() }]. Nothing when it is everything */
export function tagsOf({ f, set = () => {}, people, facets, subs, mv = (t) => t }) {
  const out = [], pids = people.map((p) => p.id), cats = facets.map((c) => c.key), idsOf = (k) => facets.find((c) => c.key === k).items.map((x) => x.id), not = (o, t) => `${o ? 'Without ' : ''}${t}`, nameOf = (l, id) => l.find((x) => x.id === id)
  const who = tagsFor(f.who, pids); if (who) out.push(...(who.length ? who.map((t) => ({ key: `w${t.id}`, who: true, text: not(t.out, mv(nameOf(people, t.id).first, 'name')), off: () => set({ who: dropTag(f.who, t, pids) }) })) : [{ key: 'w', who: true, text: 'No one in the family', off: () => set({ who: [] }) }]))
  if (f.src[NONE]) out.push({ key: 't', text: 'No investments', off: () => set({ src: {} }) })
  else for (const t of typeTags(f.src, cats, idsOf)) { const c = nameOf(facets.map((x) => ({ ...x, id: x.key })), t.type), one = t.id === undefined ? c.name : mv(nameOf(c.items, t.id).name, 'name'); out.push({ key: `${t.type}${t.id || ''}`, c: c.color, text: t.id === undefined || t.out || t.alone ? not(t.out, one) : `${c.name}: ${one}`, off: () => set({ src: dropType(f.src, t, cats, idsOf) }) }) }
  const titles = { ...TITLES, ...Object.fromEntries(facets.flatMap((c) => c.subs)) }
  for (const [k, l] of Object.entries(subs)) {
    if (!f.sub[k] || MORE[k]) continue
    const ids = l.map((x) => x.id), some = tagsFor(f.sub[k], ids); if (!some) continue
    out.push(...(some.length ? some.map((t) => ({ key: `s${k}${t.id}`, text: not(t.out, nameOf(l, t.id).name), off: () => set({ sub: withSub(f.sub, k, dropTag(f.sub[k], t, ids)) }) })) : ids.length ? [{ key: `s${k}`, text: `${titles[k] || 'Picks'}: none`, off: () => set({ sub: withSub(f.sub, k, []) }) }] : []))
  }
  return out
}
/** the tags over the report: a tap takes one away */
export function Tags({ tags, set }) {
  if (!tags.length) return <div className="rf-tags"><span className="all">Everyone · all investments</span></div>
  return <div className="rf-tags">{tags.map((t) => <button key={t.key} type="button" onClick={t.off} aria-label={`Remove ${t.text}`}>{t.c && <i className="dt" style={{ background: t.c }} />}{t.text}<X size={13} /></button>)}{tags.length > 1 && <button type="button" className="clr" onClick={() => set({ who: [], src: {}, sub: {} })}>Clear all</button>}</div>
}
