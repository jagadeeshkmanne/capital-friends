// Income & expenses › Actual spending: what really came in and went out. One month at first; the filter (the same panel as Reports) takes several
// months or a year, kinds, accounts, people. Everything on the page follows it: the totals, where it went, month by month and the entries. A tap on
// a kind shows its shops. The figures come from utils/spending.js; the entries from hooks/useSpending.js.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownWideNarrow, CalendarRange, ChevronLeft, ChevronRight, CircleCheck, CreditCard, FileUp, Plus, Repeat, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react'
import { Sheet } from '../../../components/native'
import PageLoading from '../../../components/PageLoading'
import { addMonth, byMonth, catOf, inOf, inRow, lastMonths, monthOf, periodName, periodView, planVsReal, spanOf, spentIn, spentOf, stepPeriod, thisMonth, withCardBills } from '../../../utils/spending'
import { pc, useFmt } from '../../investments/mf/ui'
import LeftPanel from '../../reports/LeftPanel'
import { CatIcon } from './CatIcon'
import SpendFilter, { NONE, SpendTags, periodWords } from './SpendFilter'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], mon = (m) => MON[Number(m.slice(5, 7)) - 1]

export default function SpendingTab({ S, member = 'all', people = [], plan = [], planTotal = 0, phone, mv, added, onUndo, onSeen, onImport, onAdd, onEdit, onSort, onPlan }) {
  if (S.error) return <div className="mf-card sp-empty"><b>{S.error}</b><div><button type="button" className="mf-btn" onClick={S.again}>Try again</button></div></div>
  if (!S.ready) return <PageLoading title="Loading your spending" cards={3} />
  if (!S.list.length) return <Empty onImport={onImport} onAdd={onAdd} />
  return <Spending {...{ S, member, people, plan, planTotal, phone, mv, added, onUndo, onSeen, onImport, onEdit, onSort, onPlan }} />
}

function Spending({ S, member, people, plan, planTotal, phone, mv, added, onUndo, onSeen, onImport, onEdit, onSort, onPlan }) {
  const [now] = useState(() => new Date()), { inr, rs } = useFmt(), amt = phone ? inr : rs, { list: kept, accounts } = S, list = useMemo(() => withCardBills(kept, accounts), [kept, accounts]), span = useMemo(() => spanOf(list), [list])
  const [f, setF] = useState(() => ({ ...NONE, months: [monthOf(span.last) || thisMonth(now)], who: member === 'all' ? [] : [member] })), [open, setOpen] = useState(false), [by, setBy] = useState('cat'), [more, setMore] = useState(false), [kind, setKind] = useState('all'), [q, setQ] = useState(''), [big, setBig] = useState(false), [n, setN] = useState(14), btn = useRef(null), entries = useRef(null)
  const set = (x) => { setF((o) => ({ ...o, ...x })); setN(14) }, seen = useRef(member)
  useEffect(() => { if (seen.current !== member) { seen.current = member; setF((o) => ({ ...o, who: member === 'all' ? [] : [member] })) } }, [member])   // the person picked in the top bar
  const v = useMemo(() => periodView(list, f, now), [list, f, now]), one = f.months.length === 1, last = [...f.months].sort().pop() || monthOf(span.last), narrow = f.cats.length > 0 || f.min > 0 || f.accs.length > 0, row = f.months.length > 0 && inRow([...f.months].sort())
  const shownMonths = useMemo(() => { if (f.months.length === 1) return lastMonths(f.months[0], 6); const l = f.months.length ? [...f.months].sort() : lastMonths(monthOf(span.last), 24).filter((m) => m >= monthOf(span.first)); return l.slice(-24) }, [f.months, span]), bars = useMemo(() => byMonth(list, shownMonths, f), [list, shownMonths, f])
  const planOf = f.who.length === 1 ? f.who[0] : 'all', vs = one && !narrow ? planVsReal(list, plan, now, planOf) : []
  const line = one && !narrow && !f.who.length ? planTotal : 0, top = Math.max(1, line, ...bars.map((m) => m.spent)), change = v.last > 0 ? ((v.spent - v.last) / v.last) * 100 : null, go = (k) => set({ months: stepPeriod(f.months, k, now) }), canNext = row && last < monthOf(span.last), canBack = row && [...f.months].sort()[0] > monthOf(span.first), cat1 = f.cats.length === 1 ? catOf(f.cats[0]) : null, shops = by === 'shop' || !!cat1, parts = shops ? v.names.slice(0, 40) : v.cats
  const find = q.trim().toLowerCase(), rows = v.rows.filter((e) => (kind === 'all' || (kind === 'one' ? e.one && spentOf(e) : kind === 'sort' ? e.cat === 'other' : !e.one && spentOf(e))) && (!find || `${e.name} ${e.text} ${e.note} ${catOf(e.cat).name} ${Math.abs(e.amount)}`.toLowerCase().includes(find))), shown = big ? [...rows].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)) : rows
  const sum = spentIn(rows), came = rows.reduce((s, e) => s + inOf(e), 0), ones = v.rows.filter((e) => e.one && spentOf(e)).length, picks = f.cats.length + f.accs.length + f.who.length + (f.min ? 1 : 0), months = Math.max(1, bars.filter((m) => m.any).length), cardBills = v.cats.find((c) => c.key === 'cardbill'), many = f.months.length !== 1
  const than = !v.upTo || !one ? (one ? `on ${mon(addMonth(f.months[0], -1))}` : `on the ${f.months.length} months before`) : `on 1 to ${v.upTo} ${mon(addMonth(f.months[0], -1))}`
  const stats = [...(v.moneyIn || !narrow ? [['Money in', amt(v.moneyIn), 'up']] : []), ...(v.invested || !narrow ? [[v.invested < 0 ? 'Back from investments' : 'Invested', amt(Math.abs(v.invested))]] : []), ...(narrow ? [] : [[v.left < 0 ? 'Short' : 'Left', amt(Math.abs(v.left)), v.left < 0 ? 'down' : '']]), ...(many && months > 1 ? [['A month', amt(v.spent / months)]] : []), ...(narrow ? [['Entries', v.rows.length]] : [])]
  const close = () => { setOpen(false); btn.current?.focus() }, panel = <SpendFilter f={f} set={set} list={list} accounts={accounts} people={people} whole={S.whole} onAll={S.all} mv={mv} inr={inr} now={now} />
  const Head = ({ m }) => { const l = rows.filter((e) => monthOf(e.date) === m); return <div className="sp-h n"><b>{periodName([m])}</b><span>{rs(spentIn(l))}</span></div> }
  return (
    <div className="sp">
      <div className="rp-stick sp-stick"><div className="mf-card rp-bar">
        <button ref={btn} type="button" className="mf-btn rp-fb" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}><SlidersHorizontal size={16} />Filter{picks > 0 && <em>{picks}</em>}</button>
        <div className="sp-mo"><button type="button" onClick={() => go(-1)} disabled={!canBack} aria-label="The months before"><ChevronLeft size={18} /></button><button type="button" className="p" onClick={() => setOpen(true)} title={periodWords(f.months) || 'Pick other months'}>{periodName(f.months, phone)}</button><button type="button" onClick={() => go(1)} disabled={!canNext} aria-label="The next months"><ChevronRight size={18} /></button></div>
        <SpendTags f={f} set={set} people={people} mv={mv} />
      </div></div>
      {added && <div className="sp-added" role="status"><CircleCheck size={17} /><span><b>{added.n} {added.n === 1 ? 'entry' : 'entries'} added</b>{added.there > 0 && ` · ${added.there} were here already`}</span>{added.imps?.length > 0 && <button type="button" onClick={onUndo}>Undo</button>}<button type="button" onClick={onSeen} aria-label="Close"><X size={16} /></button></div>}
      <div className="mf-card sp-top n">
        <div className="big"><span>{cat1 ? cat1.name : 'Spent'}{change != null && Math.abs(change) >= 1 && <em className={change > 0 ? 'down' : 'up'}>{change > 0 ? '▲' : '▼'} {pc(Math.abs(change), 0)} {than}</em>}</span><b>{amt(v.spent)}</b><small>{v.oneOff > 0 ? `${inr(v.regular)} regular · ${inr(v.oneOff)} one-off` : 'all regular'}</small></div>
        {stats.map(([l, x, c]) => <div key={l}><span>{l}</span><b className={c || ''}>{x}</b></div>)}
      </div>
      {v.unsorted > 0 && <button type="button" className="sp-ask" onClick={onSort}><Sparkles size={16} /><span><b>{v.unsorted} {v.unsorted === 1 ? 'entry needs' : 'entries need'} a category.</b> Pick it once, and the next ones from the same shop are sorted by themselves.</span><ChevronRight size={16} /></button>}
      {cardBills && !cat1 && <button type="button" className="sp-ask card" onClick={onImport}><CreditCard size={16} /><span><b>{rs(cardBills.total)} went to card bills.</b> Import the card&apos;s statement to see what it was for.</span><ChevronRight size={16} /></button>}
      <div className="sp-two">
        <section className="mf-card sp-c"><div className="sp-hd"><h3>{cat1 ? <><button type="button" className="sp-back" onClick={() => set({ cats: [] })} aria-label="All kinds"><ChevronLeft size={17} /></button>{cat1.name}</> : 'Where it went'}</h3>{!cat1 && <div className="sp-f mini" role="group" aria-label="Show by">{[['cat', 'Category'], ['shop', 'Shop']].map(([k, l]) => <button key={k} type="button" aria-pressed={by === k} onClick={() => { setBy(k); setMore(false) }}>{l}</button>)}</div>}</div>
          {(more ? parts : parts.slice(0, parts.length > 9 ? 8 : 9)).map((c) => { const key = c.key || c.name; return <button key={key} type="button" className="sp-r" aria-pressed={shops ? q === c.name : false} onClick={() => { if (shops) { setQ(q === c.name ? '' : c.name); if (q !== c.name) entries.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) } else set({ cats: [c.key] }) }}><CatIcon k={c.key || c.cat} /><span className="t"><b>{shops ? mv(c.name, 'name') : c.name}</b><i><u style={{ width: `${Math.max(2, (c.total / parts[0].total) * 100)}%`, background: catOf(c.key || c.cat).color }} /></i></span><span className="v n"><b>{amt(c.total)}</b>{shops ? <small>{c.n > 1 ? `${c.n} times` : 'once'}</small> : c.last != null && <small className={c.last > 0 && c.total > c.last * 1.1 ? 'down' : c.last > 0 && c.total < c.last * 0.9 ? 'up' : ''}>{c.last > 0 ? (Math.abs(c.total / c.last - 1) < 0.1 ? 'as before' : `${c.total > c.last ? '▲' : '▼'} ${inr(Math.abs(c.total - c.last))}`) : 'new'}</small>}</span></button> })}
          {parts.length > 9 && <button type="button" className="sp-all" onClick={() => setMore(!more)}>{more ? 'Show fewer' : `Show all ${parts.length}`}</button>}
          {!v.cats.length && <p className="sp-no">Nothing was spent here.</p>}
        </section>
        <div className="sp-col">
          <section className="mf-card sp-c"><h3>{one ? 'Six months' : 'Month by month'}<span className="sp-key"><i className="a" />Regular<i className="b" />One-off{line > 0 && <><i className="l" />Your plan</>}</span></h3>
            <div className={`sp-bars${bars.length > 7 ? ' many' : ''}`} style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }}>{line > 0 && <em style={{ bottom: `calc(20px + (100% - 36px) * ${line / top})` }} title={`Your monthly plan: ${rs(line)}`} />}{bars.map((m) => <button key={m.month} type="button" className={one ? (m.month === f.months[0] ? 'on' : '') : 'on'} disabled={!m.any} onClick={() => set({ months: [m.month] })} title={`${periodName([m.month])}: ${rs(m.spent)}`}><span className="b"><s className="n">{m.any ? inr(m.spent) : ''}</s><i className="o" style={{ height: `${(Math.max(0, m.oneOff) / top) * 100}%` }} /><i className="g" style={{ height: `${(Math.max(0, m.regular) / top) * 100}%` }} /></span><small>{mon(m.month)}{bars.length > 12 && m.month.endsWith('-01') ? ` ${m.month.slice(2, 4)}` : ''}</small></button>)}</div>
          </section>
          {vs.length > 0 && <section className="mf-card sp-c"><h3>Your monthly plan and what you spend</h3>
            {vs.slice(0, 4).map((x) => { const near = Math.abs(x.diff) <= Math.max(500, x.plan * 0.1); return <div key={x.key} className="sp-p n"><CatIcon k={x.key} /><span className="t"><b>{x.name}</b><small>{x.plan > 0 ? `Plan ${rs(x.plan)}` : 'Not in your plan'} · you spend about {rs(x.real)}</small></span>{near ? <em className="ok">On plan</em> : <button type="button" onClick={() => onPlan(x)}>{x.plan > 0 ? 'Update plan' : 'Add to plan'}</button>}</div> })}
            <p>The average of your last full months, one-off spends left out. Your plan changes only when you tap.</p></section>}
        </div>
      </div>
      <section className="mf-card sp-l" ref={entries}>
        <header><h3>{cat1 ? cat1.name : 'Entries'}<small className="n">{rows.length}{sum > 0 ? ` · ${inr(sum)} spent` : ''}{came > 0 && !sum ? ` · ${inr(came)} in` : ''}</small></h3><div className="sp-f" role="group" aria-label="Show">{[['all', 'All', null], ['usual', 'Regular', null], ['one', 'One-off', ones], ...(v.unsorted ? [['sort', 'To sort', v.unsorted]] : [])].map(([k, l, c]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setN(14) }}>{l}{c ? <em>{c}</em> : null}</button>)}</div>
          <button type="button" className="sp-s" aria-pressed={big} onClick={() => setBig(!big)} title="Order"><ArrowDownWideNarrow size={15} />{big ? 'Biggest' : 'Newest'}</button>
          <label className="sp-q"><Search size={15} /><input type="search" value={q} onChange={(e) => { setQ(e.target.value); setN(14) }} placeholder="Shop, name or amount" aria-label="Search" />{q && <button type="button" onClick={() => setQ('')} aria-label="Clear"><X size={14} /></button>}</label></header>
        {shown.slice(0, n).map((e, i) => { const c = catOf(e.cat), m = monthOf(e.date), raw = e.cat === 'cardbill' ? { ...e, cat: 'card' } : e, p = people.find((x) => x.id === e.who); return [many && !big && (!i || monthOf(shown[i - 1].date) !== m) && <Head key={`h${m}`} m={m} />, <button key={e.id} type="button" className="sp-e" onClick={() => onEdit(raw)}><span className="d n"><b>{Number(e.date.slice(8))}</b>{mon(m)}</span><CatIcon k={e.cat} /><span className="t"><b>{mv(e.name, 'name')}</b><small>{[c.name, e.acc, people.length > 1 && p && mv(p.first, 'name'), e.note && mv(e.note, 'name')].filter(Boolean).join(' · ')}</small></span>{e.one && <span className="one">One-off</span>}{c.is === 'skip' && <span className="one skip">Not counted</span>}{c.is === 'inv' && <span className="one inv">Invested</span>}<span className={`v n${c.is === 'in' ? ' up' : c.is === 'skip' || c.is === 'inv' ? ' dim' : ''}`}>{e.amount < 0 ? '' : '+'}{rs(Math.abs(e.amount))}</span></button>] })}
        {!shown.length && <p className="sp-no">{find ? `Nothing for “${q}” in ${many ? 'these months' : periodName(f.months)}.` : 'Nothing here for these months.'}</p>}
        {shown.length > n && <button type="button" className="rp-more" onClick={() => setN(n + 50)}>Show more · {shown.length - n} left</button>}
      </section>
      {!phone && open && <LeftPanel onClose={close} label="What the page shows">{panel}</LeftPanel>}
      {phone && <Sheet open={open} onClose={() => setOpen(false)} title="Filter" footer={<div className="mf-page mf-sheet rp" style={{ paddingBottom: 0 }}><button type="button" className="mf-btn pri w-full justify-center" style={{ height: 46 }} onClick={() => setOpen(false)}>Show {v.rows.length} {v.rows.length === 1 ? 'entry' : 'entries'}</button></div>}><div className="mf-page mf-sheet rp">{panel}</div></Sheet>}
    </div>
  )
}
function Empty({ onImport, onAdd }) {
  return (
    <div className="mf-card sp-empty">
      <b>See where the money really goes</b>
      <ul><li><FileUp size={18} /><span><b>Import your bank and card statements</b>PDF, Excel or CSV. They are read on this device; the files are not uploaded anywhere.</span></li><li><Repeat size={18} /><span><b>Sorted for you</b>Groceries, fuel, bills, school … Regular spends and one-offs are kept apart.</span></li><li><CalendarRange size={18} /><span><b>Your monthly plan stays yours</b>It shows where the plan and real life differ. You decide what to change.</span></li></ul>
      <div><button type="button" className="mf-btn pri" onClick={onImport}><FileUp size={16} />Import statements</button><button type="button" className="mf-btn" onClick={onAdd}><Plus size={16} />Add a cash spend</button></div>
    </div>
  )
}
