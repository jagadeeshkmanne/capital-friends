// The filter of Actual spending, in the same panel as Reports: which months (one, several, a year), what it was for, which account or card, whose,
// and how big. Every tick changes the page at once; nothing ticked means everything. f and its changes live in SpendingTab.
import { useState } from 'react'
import { ChevronLeft, ChevronRight, CreditCard, Landmark, Wallet, X } from 'lucide-react'
import { catOf, fyMonths, inRow, keeps, lastMonths, monthOf, periodName, spanOf, spentOf, thisMonth, yearMonths } from '../../../utils/spending'
import { Group, Row } from '../../reports/filters'
import { CatIcon } from './CatIcon'

export const NONE = { months: [], who: [], accs: [], cats: [], min: 0 }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], SIZES = [[0, 'Any'], [1000, '₹1,000+'], [5000, '₹5,000+'], [25000, '₹25,000+']]
const isCard = (acc, accounts) => accounts[acc]?.kind === 'card' || /\bcard\b|amex|slice|scapia/i.test(acc), tap = (l, x) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]), eq = (a, b) => a.length === b.length && a.every((x) => b.includes(x))

export default function SpendFilter({ f, set, list, accounts, people, whole, onAll, mv, inr, now = new Date() }) {
  const span = spanOf(list), cur = thisMonth(now), has = new Set(list.map((e) => monthOf(e.date))), newest = monthOf(span.last) || cur, years = []; for (let y = Number((newest > cur ? newest : cur).slice(0, 4)); y >= Number((span.first || cur).slice(0, 4)); y--) years.push(y)
  const [year, setYear] = useState(() => Number([...f.months].sort().pop()?.slice(0, 4)) || Number(newest.slice(0, 4)))
  const quick = [['Last 3 months', lastMonths(newest, 3)], ['Last 6 months', lastMonths(newest, 6)], ['Last 12 months', lastMonths(newest, 12)], ...[0, 1].map((k) => { const y = Number(cur.slice(0, 4)) - (Number(cur.slice(5)) < 4 ? 1 : 0) - k; return [`FY ${y}-${String(y + 1).slice(2)}`, fyMonths(y, now)] }).filter(([, l]) => l.some((m) => has.has(m)))]
  const inMonths = f.months.length ? list.filter((e) => f.months.includes(monthOf(e.date))) : list, size = (l) => l.reduce((s, e) => s + (Math.abs(spentOf(e)) || Math.abs(e.amount)), 0)
  // what each list offers, with the other picks in force
  const group = (key, of) => { const m = new Map(); for (const e of inMonths.filter(keeps({ ...f, [key]: [] }))) { const k = of(e), o = m.get(k) || []; o.push(e); m.set(k, o) } for (const k of f[key]) if (!m.has(k)) m.set(k, []); return [...m].map(([k, l]) => ({ k, l, v: size(l) })).sort((a, b) => b.v - a.v) }
  const cats = group('cats', (e) => e.cat), accs = group('accs', (e) => e.acc), who = new Map(group('who', (e) => e.who).map((x) => [x.k, x.v])), kinds = [['What it was for', (c) => c.is === 'out'], ['Money in', (c) => c.is === 'in'], ['Not spending', (c) => c.is === 'inv' || c.is === 'skip']]
  const rowsOf = (l) => l.map(({ k, v }) => <Row key={k} on={f.cats.includes(k)} icon={<CatIcon k={k} small />} label={catOf(k).name} side={v ? inr(v) : '—'} onClick={() => set({ cats: tap(f.cats, k) })} />)
  return (
    <div className="rf sf">
      <Group title="When" clear={f.months.length !== 1 || f.months[0] !== newest ? () => set({ months: [newest] }) : null}>
        <div className="sf-q">{quick.map(([l, m]) => <button key={l} type="button" aria-pressed={eq(f.months, m)} onClick={() => set({ months: m })}>{l}</button>)}<button type="button" aria-pressed={!f.months.length} onClick={() => { if (!whole) onAll(); set({ months: [] }) }}>Everything</button></div>
        <div className="sf-y"><button type="button" disabled={year <= years[years.length - 1] && whole} onClick={() => { if (year <= years[years.length - 1]) onAll(); setYear(year - 1) }} aria-label="The year before"><ChevronLeft size={16} /></button><button type="button" className="y" aria-pressed={eq(f.months, yearMonths(year, now))} onClick={() => set({ months: yearMonths(year, now) })} title={`All of ${year}`}>{year}</button><button type="button" disabled={year >= years[0]} onClick={() => setYear(year + 1)} aria-label="The next year"><ChevronRight size={16} /></button></div>
        <div className="sf-m">{MON.map((l, i) => { const m = `${year}-${String(i + 1).padStart(2, '0')}`; return <button key={m} type="button" aria-pressed={f.months.includes(m)} disabled={!has.has(m)} onClick={() => { const n = tap(f.months, m); set({ months: n.length ? n.sort() : [m] }) }}>{l}</button> })}</div>
        <p className="sf-p">Tap more months to add them.</p>
      </Group>
      {kinds.map(([t, is], i) => { const l = cats.filter((c) => is(catOf(c.k))); return l.length > 0 && <Group key={t} title={t} clear={!i && f.cats.length ? () => set({ cats: [] }) : null}>{rowsOf(l)}</Group> })}
      {accs.length > 1 && <Group title="Account or card" clear={f.accs.length ? () => set({ accs: [] }) : null}>{accs.map(({ k, v }) => { const I = k === 'Cash' ? Wallet : isCard(k, accounts) ? CreditCard : Landmark; return <Row key={k} on={f.accs.includes(k)} icon={<I size={15} className="rf-i" />} label={k} side={v ? inr(v) : '—'} onClick={() => set({ accs: tap(f.accs, k) })} /> })}</Group>}
      {people.length > 1 && <Group title="Family" clear={f.who.length ? () => set({ who: [] }) : null}>{people.map((p, i) => <Row key={p.id} on={f.who.includes(p.id)} icon={<i className={`rf-av p${i % 6}`}>{String(mv(p.first, 'name') || '?')[0]}</i>} label={mv(p.first, 'name')} side={who.get(p.id) ? inr(who.get(p.id)) : '—'} onClick={() => set({ who: tap(f.who, p.id) })} />)}</Group>}
      <Group title="How big"><div className="sf-q">{SIZES.map(([v, l]) => <button key={v} type="button" aria-pressed={f.min === v} onClick={() => set({ min: v })}>{l}</button>)}</div></Group>
    </div>
  )
}

/** what is picked besides the months, as tags: a tap takes one away */
export function SpendTags({ f, set, people, mv }) {
  const tags = [...people.filter((p) => f.who.includes(p.id)).map((p) => ({ k: `w${p.id}`, t: mv(p.first, 'name'), off: () => set({ who: f.who.filter((x) => x !== p.id) }) })), ...f.cats.map((c) => ({ k: `c${c}`, t: catOf(c).name, c: catOf(c).color, off: () => set({ cats: f.cats.filter((x) => x !== c) }) })), ...f.accs.map((a) => ({ k: `a${a}`, t: a, off: () => set({ accs: f.accs.filter((x) => x !== a) }) })), ...(f.min ? [{ k: 'min', t: SIZES.find(([v]) => v === f.min)?.[1] || '', off: () => set({ min: 0 }) }] : [])]
  if (!tags.length) return null
  return <div className="rf-tags">{tags.map((t) => <button key={t.k} type="button" onClick={t.off} aria-label={`Remove ${t.t}`}>{t.c && <i className="dt" style={{ background: t.c }} />}{t.t}<X size={13} /></button>)}{tags.length > 1 && <button type="button" className="clr" onClick={() => set({ who: [], cats: [], accs: [], min: 0 })}>Clear all</button>}</div>
}
export const periodWords = (months) => (months.length && !inRow([...months].sort()) ? [...months].sort().map((m) => periodName([m], true)).join(', ') : '')
