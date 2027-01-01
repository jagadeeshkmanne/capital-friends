// The filter of Actual spending, in the same panel as Reports: from which day to which (When.jsx), what it was for, which account or card, whose,
// and how big. What is ticked is what is shown, all of it at first (utils/ticks.js); every tick changes the page at once. f and its changes
// live in SpendingTab.
import { CreditCard, Landmark, Wallet, X } from 'lucide-react'
import { catOf, keeps, quickRanges, spanOf, spentOf } from '../../../utils/spending'
import { Group, Row } from '../../reports/filters'
import { NONE as NOTHING, dropTag, isOn, keepTicked, tagsFor, tapTick, ticked } from '../../../utils/ticks'
import { CatIcon } from './CatIcon'
import When from './When'

export const NONE = { from: '', to: '', who: [], accs: [], cats: [], min: 0 }
const SIZES = [[0, 'Any'], [1000, '₹1,000+'], [5000, '₹5,000+'], [25000, '₹25,000+']]
const isCard = (acc, accounts) => accounts[acc]?.kind === 'card' || /\bcard\b|amex|slice|scapia/i.test(acc)
/** everything the lists can have: the categories and the accounts of the entries, the people of the family */
export const spendIds = (list, people) => ({ cats: [...new Set(list.map((e) => e.cat))], accs: [...new Set(list.map((e) => e.acc))], who: people.map((p) => p.id) })

export default function SpendFilter({ f, set, list, accounts, people, whole, loaded, onAll, mv, inr, now = new Date() }) {
  const last = spanOf(list).last, quick = quickRanges(list, now), inRange = (e) => (!f.from || e.date >= f.from) && (!f.to || e.date <= f.to), now2 = list.filter(inRange), size = (l) => l.reduce((s, e) => s + (Math.abs(spentOf(e)) || Math.abs(e.amount)), 0)
  const ids = spendIds(list, people), tap = (key, id) => set({ [key]: tapTick(f[key], id, ids[key]) }), all = (key) => ({ on: !tagsFor(f[key], ids[key]), set: (yes) => set({ [key]: yes ? [] : [NOTHING] }) })
  // what each list offers, with the other picks in force
  const group = (key, of) => { const m = new Map(); for (const e of now2.filter(keeps({ ...f, [key]: [] }))) { const k = of(e), o = m.get(k) || []; o.push(e); m.set(k, o) } for (const t of tagsFor(f[key], ids[key]) || []) if (!m.has(t.id)) m.set(t.id, []); return [...m].map(([k, l]) => ({ k, l, v: size(l) })).sort((a, b) => b.v - a.v) }
  const cats = group('cats', (e) => e.cat), accs = group('accs', (e) => e.acc), who = new Map(group('who', (e) => e.who).map((x) => [x.k, x.v])), kinds = [['What it was for', (c) => c.is === 'out'], ['Money in', (c) => c.is === 'in'], ['Not spending', (c) => c.is === 'inv' || c.is === 'skip']]
  const rowsOf = (l) => l.map(({ k, v }) => <Row key={k} on={isOn(f.cats, k)} icon={<CatIcon k={k} small />} label={catOf(k).name} side={v ? inr(v) : '—'} onClick={() => tap('cats', k)} only={() => set({ cats: [k] })} />)
  // one of the three lists of categories: all of it on or off, the others as they are
  const some = (is) => { const own = ids.cats.filter((c) => is(catOf(c))), on = ticked(f.cats, ids.cats); return { on: own.every((c) => on.includes(c)), set: (yes) => set({ cats: keepTicked([...on.filter((c) => !own.includes(c)), ...(yes ? own : [])], ids.cats) }) } }
  return (
    <div className="rf sf">
      <Group title="When"><When from={f.from} to={f.to} quick={quick} last={last} now={now} onPick={(r) => { if (!whole && (!r.from || r.from < loaded)) onAll(); set(r) }} /></Group>
      {kinds.map(([t, is]) => { const l = cats.filter((c) => is(catOf(c.k))); return l.length > 0 && <Group key={t} title={t} all={some(is)}>{rowsOf(l)}</Group> })}
      {accs.length > 1 && <Group title="Account or card" all={all('accs')}>{accs.map(({ k, v }) => { const I = k === 'Cash' ? Wallet : isCard(k, accounts) ? CreditCard : Landmark; return <Row key={k} on={isOn(f.accs, k)} icon={<I size={15} className="rf-i" />} label={k} side={v ? inr(v) : '—'} onClick={() => tap('accs', k)} only={() => set({ accs: [k] })} /> })}</Group>}
      {people.length > 1 && <Group title="Family" all={all('who')}>{people.map((p, i) => <Row key={p.id} on={isOn(f.who, p.id)} icon={<i className={`rf-av p${i % 6}`} aria-hidden="true">{String(mv(p.first, 'name') || '?')[0]}</i>} label={mv(p.first, 'name')} side={who.get(p.id) ? inr(who.get(p.id)) : '—'} onClick={() => tap('who', p.id)} only={() => set({ who: [p.id] })} />)}</Group>}
      <Group title="How big"><div className="sf-q">{SIZES.map(([v, l]) => <button key={v} type="button" aria-pressed={f.min === v} onClick={() => set({ min: v })}>{l}</button>)}</div></Group>
    </div>
  )
}

/** what is picked besides the dates, in the fewest words: [{ k, t, c, off }] */
export function spendTags({ f, set = () => {}, list, people, mv = (t) => t }) {
  const ids = spendIds(list, people), of = (key, name, none, c = () => undefined) => { const l = tagsFor(f[key], ids[key]); return !l ? [] : l.length ? l.map((t) => ({ k: `${key}${t.id}`, t: `${t.out ? 'Without ' : ''}${name(t.id)}`, c: c(t.id), off: () => set({ [key]: dropTag(f[key], t, ids[key]) }) })) : [{ k: key, t: none, off: () => set({ [key]: [] }) }] }
  return [...of('who', (id) => mv(people.find((p) => p.id === id).first, 'name'), 'No one in the family'), ...of('cats', (c) => catOf(c).name, 'No category', (c) => catOf(c).color), ...of('accs', (a) => a, 'No account'), ...(f.min ? [{ k: 'min', t: SIZES.find(([v]) => v === f.min)?.[1] || '', off: () => set({ min: 0 }) }] : [])]
}
/** … as tags: a tap takes one away */
export function SpendTags({ tags, set }) {
  if (!tags.length) return null
  return <div className="rf-tags">{tags.map((t) => <button key={t.k} type="button" onClick={t.off} aria-label={`Remove ${t.t}`}>{t.c && <i className="dt" style={{ background: t.c }} />}{t.t}<X size={13} /></button>)}{tags.length > 1 && <button type="button" className="clr" onClick={() => set({ who: [], cats: [], accs: [], min: 0 })}>Clear all</button>}</div>
}
