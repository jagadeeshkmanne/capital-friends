// The investment pages: all of them as tiles, and one kind (EPF, gold …) member by member. The look is Mutual Funds'
// (../mf/mf.css): one summary card on top, a table on a laptop, cards on a phone.
import { useEffect, useState } from 'react'
import { ChevronRight, Eye, EyeOff, PieChart, CandlestickChart, Plus, CalendarClock, UserRoundPlus, FileUp, CirclePlus, Users, Layers, ReceiptText, Pencil, Banknote, CalendarDays, Coins } from 'lucide-react'
import { Screen, setPhoneBar } from '../../../components/native'
import { useMask } from '../../../context/MaskContext'
import { Avatar, Tap, useFmt, tone, Hl, Strip, Tabs, ListTools, useUrlTab } from '../mf/ui'
import { useListFilter } from '../filter/ListFilter'
import { otherGroups } from '../filter/groups'
import { KIND_ICON } from '../../../components/kindIcons'
import { KINDS, kindPath } from '../../../utils/otherKinds'
import { agoText } from '../../../utils/stale'
import { addWordOf, byMember, inDays, schemesOf } from './model'
import { NpsDetail, NpsSchemeList } from './NpsAccounts'
import { EpfDetail, EpfMonths } from './EpfAccounts'
import { PpfDetail, PpfMoney } from './PpfView'
import PaidRows from './PaidRows'
import { DepositDetail, Instalments } from './DepositView'
import { kindWord } from '../../../utils/deposits'
import { epfReturn } from '../../../utils/epf/passbook'
import { paidReturn } from '../../../utils/payments'

const plural = (n, [a, b]) => `${n} ${n === 1 ? a : b}`
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dayText = (d) => `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`
const pct = (profit, on) => (on > 0 ? `${profit >= 0 ? '▲' : '▼'}${Math.abs((profit / on) * 100).toFixed(1)}%` : '')
function Icon({ c, big, ...p }) { const Pic = p.I; return <i className={`oi-ic${big ? ' big' : ''}`} style={{ '--c': c }}><Pic size={big ? 22 : 18} /></i> }
const first = (s) => String(s || '').trim().split(/\s+/)[0]
/** interest for money kept with a fund or a bank, profit for things that have a price */
const EARNS = { nps: 'Growth', epf: 'Interest', ppf: 'Interest', deposits: 'Interest', lent: 'Interest', bonds: 'Price gain' }
const earned = (key) => EARNS[key] || 'Profit'

/** the same card as Mutual Funds and Stocks: value today, big, three boxes, then a line of smaller facts: { label, value, sub, tone } */
function Sum({ value, boxes, line = [], children }) {
  const { inr, masked } = useFmt()
  const { toggleMask } = useMask()
  return (
    <div className="mf-card mf-sum">
      <div className="mf-vb"><span className="mf-lab">Current value<button type="button" onClick={toggleMask} aria-label={masked ? 'Show amounts' : 'Hide amounts'}>{masked ? <EyeOff size={14} /> : <Eye size={14} />}</button></span><div className="mf-big n">{inr(value)}</div></div>
      <div className="mf-trio n">{boxes.map((b) => <div key={b.label} className="mf-pc3"><span>{b.label}</span><b className={`${b.tone || ''}${String(b.value).length > 9 ? ' lg' : ''}`}>{b.value}</b><small className={b.subTone || 'mut'}>{b.sub || '\u00a0'}</small></div>)}</div>
      {line.length > 0 && <div className="mf-kv n">{line.map((b) => <div key={b.label}><span>{b.label}</span><b className={b.tone || ''}>{b.value}</b></div>)}</div>}
      {children}
    </div>
  )
}

// ── all investments ──
export function AllInvestments({ v, market, metals, mv, edit, pick, go, member }) {
  const { inr, masked } = useFmt(), { toggleMask } = useMask()
  const K = (k) => ({ key: k.key, to: kindPath(k.key), name: k.name, color: k.color, I: KIND_ICON[k.key], value: k.value, invested: k.invested, profit: k.profit, noCost: k.rows.every((r) => r.noCost), people: k.people, ...noteOf(k, inr, metals) })
  const tiles = [
    // these two are always here, as in the icon row: with nothing in them yet, the tile says so and opens the page
    { key: 'mf', to: '/investments/mutual-funds', name: 'Mutual Funds', color: '#9b8cf8', I: PieChart, ...market.mf, note: plural(market.mf.n, ['fund', 'funds']) },
    { key: 'stocks', to: '/investments/stocks', name: 'Stocks', color: '#818cf8', I: CandlestickChart, ...market.stocks, note: plural(market.stocks.n, ['stock', 'stocks']) },
    ...v.kinds.map(K),
  ], full = tiles.filter((t) => t.value > 0)
  const total = tiles.reduce((s, t) => s + t.value, 0), put = tiles.reduce((s, t) => s + t.invested, 0), made = tiles.reduce((s, t) => s + t.profit, 0)
  const split = [...full].sort((a, b) => b.value - a.value), old = v.rows.filter((r) => r.stale), share = (t) => { const p = (t.value / total) * 100; return p < 1 ? '<1%' : `${Math.round(p)}%` }
  const sub = full.length ? `${plural(full.length, ['type', 'types'])}${member ? ` · ${first(mv(member.memberName, 'name'))}` : ''}` : ''
  useEffect(() => { setPhoneBar({ subtitle: sub }); return () => setPhoneBar(null) }, [sub])
  if (!full.length) return <div className="mf-page"><div className="mf-card oi-none"><Icon I={PieChart} c="#5fe0bd" big /><b>No investments{member ? ` for ${mv(member.memberName, 'name')}` : ' yet'}</b><span>EPF, PPF, NPS, deposits, gold, property: each gets a page of its own.</span><button type="button" className="mf-btn pri" onClick={pick}><Plus size={16} />Add an investment</button></div><Past v={v} edit={edit} mv={mv} /></div>
  return (
    <div className="mf-page">
      <div className="mf-card oi-sum n">
        <div className="tot"><span>Total value<button type="button" onClick={toggleMask} aria-label={masked ? 'Show amounts' : 'Hide amounts'}>{masked ? <EyeOff size={14} /> : <Eye size={14} />}</button></span><b>{inr(total)}</b></div>
        <div><span>Invested</span><b>{inr(put)}</b></div>
        <div><span>Profit</span><b className={tone(made)}>{inr(made, 1)}<small>{pct(made, put)}</small></b></div>
        {old.length > 0 && <button type="button" className="oi-old" onClick={() => edit(old[0].i)} title="3 months old or more. Your net worth and goals use them."><CalendarClock size={14} />{old.length === 1 ? '1 old value' : `${old.length} old values`}<em>Update</em></button>}
      </div>
      <div className="oi-grid">
        {[...split, ...tiles.filter((t) => !(t.value > 0))].map((t) => (
          <Tap key={t.key} className="mf-card oi-tile" onClick={() => go(t.to)} title={t.name}>
            <Icon I={t.I} c={t.color} />
            <span className="t"><b>{t.name}</b><small className={t.noteTone || ''}>{t.value > 0 ? t.note : t.key === 'mf' ? 'Import your CAMS statement' : 'Import from your broker'}</small></span>
            {!(t.value > 0) ? <em className="go"><Plus size={14} />Add</em> : <>
              <span className="v n"><b>{inr(t.value)}</b>{!t.noCost && t.profit !== 0 && <small className={tone(t.profit)}>{inr(t.profit, 1)} {pct(t.profit, t.invested)}</small>}</span>
              <span className="s n" title={`${share(t)} of your investments`}><i><u style={{ width: `${Math.max((t.value / total) * 100, 1.5)}%`, background: t.color }} /></i>{share(t)}</span>
            </>}
          </Tap>
        ))}
        <Tap className="oi-tile add" onClick={pick}><Icon I={Plus} c="#94a3b8" /><span className="t"><b>Add an investment</b><small>EPF, NPS, bonds, gold …</small></span></Tap>
      </div>
      <Past v={v} edit={edit} mv={mv} />
    </div>
  )
}
/** the one thing to know about a kind, on its tile */
function noteOf(k, inr, metals) {
  const next = nextToMature(k.rows)
  if (next) return { note: next.days <= 0 ? 'Matured' : `Next ${dayText(next.matures)}`, noteTone: next.days <= 60 ? 'amb' : '' }
  if (k.rows.some((r) => r.stale)) return { note: 'Update its value', noteTone: 'amb' }
  if (k.key === 'gold') { const of = (re) => k.rows.filter((r) => re.test(r.type)).reduce((s, r) => s + r.grams, 0), g = of(/gold/i), v = of(/silver/i); if (g > 0) return { note: `${grams(g)}${metals?.gold24 ? ` · 24K ${perGram(metals.gold24)}` : ''}` }; if (v > 0) return { note: `${grams(v)}${metals?.silver999 ? ` · ${perGram(metals.silver999)} a gram` : ''}` } }
  const rates = [...new Set(k.rows.map((r) => r.rate).filter(Boolean))]
  if (rates.length === 1) return { note: `${rates[0]}% a year` }
  const loan = k.rows.reduce((s, r) => s + r.loan, 0)
  if (loan > 0) return { note: `Loan ${inr(loan)}` }
  return { note: plural(k.n, k.noun) }
}
const nextToMature = (rows) => rows.filter((r) => r.matures).sort((a, b) => a.days - b.days)[0] || null

/** Sold or matured: kept as history, in no total */
function Past({ v, edit, mv, kind }) {
  const list = kind ? v.past.filter((i) => kind(i)) : v.past
  if (!list.length) return null
  return (
    <details className="mf-closed oi-past">
      <summary>Sold or matured · {list.length}<span className="dim"> · not counted</span></summary>
      <div className="mf-card">{list.map((i) => <Tap key={i.investmentId} className="mf-trow" onClick={() => edit(i)}><Avatar name={i.investmentName} /><span className="mf-tn"><b>{mv(i.investmentName, 'name')}</b><small>{[i.investmentType, mv(i.familyMemberName, 'name')].filter(Boolean).join(' · ')}</small></span><span className="mut">{i.status}</span></Tap>)}</div>
    </details>
  )
}

// ── one kind, member by member ──
const FACTS = {
  epf: [['xirr', 'XIRR'], ['rate', 'Rate'], ['monthly', 'Every month']], ppf: [['year', 'This year'], ['rate', 'Rate'], ['matures', 'Matures'], ['xirr', 'XIRR']], nps: [['xirr', 'XIRR'], ['monthly', 'Every month']],
  deposits: [['yearly', 'Yearly return'], ['rate', 'Rate'], ['matures', 'Matures'], ['atEnd', 'At maturity']], bonds: [['income', 'Interest'], ['matures', 'Matures'], ['back', 'You get back']], gold: [['grams', 'Weight'], ['price', 'Price today'], ['matures', 'Matures']], property: [['loan', 'Loan left'], ['yours', 'Yours after it']],
}
const PAID = { Monthly: 'paid monthly', Quarterly: 'paid every 3 months', 'Half-yearly': 'paid every 6 months', Yearly: 'paid yearly', 'At maturity': 'paid at maturity' }
/** one fact of an investment: { v, s (under it), tone } or null */
function fact(key, r, inr) {
  if (key === 'rate') return r.rate > 0 ? { v: `${r.rate}%`, s: r.dep?.ok ? kindWord(r.dep.t) : r.rateOfficial ? 'official' : 'a year' } : null
  if (key === 'year') return !r.ppf ? null : !r.ppf.ok ? { v: 'Add dates', tone: 'amb' } : r.ppf.thisYear.closed ? { v: '—', s: 'no deposits' } : { v: inr(r.ppf.thisYear.put), s: 'of ₹1.5 L' }
  if (key === 'yearly') return !r.dep ? null : r.dep.ok ? { v: `${(r.dep.yearly * 100).toFixed(2)}%`, tone: 'up' } : { v: 'Add terms', tone: 'amb' }
  if (key === 'atEnd') return r.dep?.ok ? { v: inr(r.dep.atEnd), s: r.dep.t.paidOut ? 'and its interest' : '' } : null
  if (key === 'xirr') return r.xirr != null ? { v: `${(r.xirr * 100).toFixed(1)}%`, s: 'a year', tone: tone(r.xirr) } : null
  if (key === 'income') return r.rate > 0 ? { v: `${r.rate}%`, s: `${inr(r.income)} a year`, s2: PAID[r.payout] || '' } : null
  if (key === 'back') return r.back > 0 ? { v: inr(r.back), s: 'at maturity' } : null
  if (key === 'monthly') return r.monthly > 0 ? { v: inr(r.monthly) } : null
  if (key === 'matures') return r.matures ? { v: dayText(r.matures), short: `${MON[r.matures.getMonth()]} ${r.matures.getFullYear()}`, s: inDays(r.days), tone: r.days <= 60 ? 'amb' : '' } : null
  if (key === 'grams') return r.grams > 0 ? { v: `${r.grams} g`, s: r.purity } : null
  if (key === 'price') return r.live && r.grams > 0 ? { v: perGram(r.value / r.grams), s: 'a gram' } : null
  if (key === 'loan') return r.loan > 0 ? { v: inr(r.loan), s: r.loans.map((l) => l.liabilityType).join(', ') } : null
  if (key === 'yours') return r.loan > 0 ? { v: inr(r.value - r.loan) } : null
  // worked out every day: gold has its price beside it, NPS the day of its price
  if (r.live) return r.nps?.on ? { v: `${Number(r.nps.on.slice(8))} ${MON[Number(r.nps.on.slice(5, 7)) - 1]}`, s: 'its price' } : null
  return r.months == null ? null : { v: r.months < 1 ? 'This month' : agoText(r.months), tone: r.stale ? 'amb' : '' }
}
// gold and silver: their prices of today, a gram
const perGram = (n) => `₹${n >= 1000 ? Math.round(n).toLocaleString('en-IN') : (+n.toFixed(2)).toLocaleString('en-IN')}`
const grams = (n) => (n >= 1000 ? `${+(n / 1000).toFixed(3)} kg` : `${+n.toFixed(1)} g`)
function goldTop(d, m) {
  const of = (re) => d.rows.filter((r) => re.test(r.type)).reduce((s, r) => s + r.grams, 0), gold = of(/gold/i), silver = of(/silver/i), at = m?.asOf ? new Date(m.asOf) : null, on = at && !Number.isNaN(at.getTime()) ? `${at.getDate()} ${MON[at.getMonth()]}` : ''
  const G = m?.gold24 > 0 && { label: 'Gold today, 24K', value: perGram(m.gold24), sub: `a gram${on ? ` · ${on}` : ''}` }, S = m?.silver999 > 0 && { label: 'Silver today', value: perGram(m.silver999), sub: `a gram${on ? ` · ${on}` : ''}` }
  const W = gold + silver > 0 && { label: 'Weight', value: grams(gold || silver), sub: gold && silver ? `and ${grams(silver)} silver` : gold ? 'of gold' : 'of silver' }
  return silver && !gold ? [W, S, G && { ...G, label: 'Gold 24K a gram' }] : [W, G, m?.gold24 > 0 && { label: '22K a gram', value: perGram(m.gold24 * 0.9166) }, S && { ...S, label: 'Silver a gram' }]
}
/** the top card of a kind: three boxes and a line under them */
function topOf(k, d, inr, metals, nps) {
  const withPaid = d.rows.filter((r) => r.paid.length), paidRet = withPaid.length && !withPaid.some((r) => r.short) ? paidReturn(withPaid.flatMap((r) => r.paid), withPaid.reduce((s, r) => s + r.value, 0)) : null
  const books = d.rows.map((r) => r.epf).filter(Boolean), epf = books.length ? { you: books.reduce((s, a) => s + a.you, 0), employer: books.reduce((s, a) => s + a.employerShare, 0) } : null, ret = books.length ? epfReturn(books) : null
  const deps = d.rows.filter((r) => r.dep?.ok && r.value > 0), add = (key) => d.rows.reduce((s, r) => s + (r[key] || 0), 0), next = nextToMature(d.rows), rates = [...new Set(d.rows.map((r) => r.rate).filter(Boolean))], noCost = d.rows.every((r) => r.noCost)
  const ppfs = d.rows.map((r) => r.ppf).filter((p) => p?.ok), going = ppfs.filter((p) => !p.thisYear.closed), soFar = ppfs.reduce((s, p) => s + p.soFar, 0), one = ppfs.length === 1 && d.n === 1 ? ppfs[0] : null
  const month = add('monthly'), loan = add('loan'), income = add('income'), back = add('back')
  const gain = { label: earned(k.key), value: noCost ? '—' : inr(d.profit, 1), tone: noCost ? 'dim' : tone(d.profit), sub: noCost ? 'add what you put in' : pct(d.profit, d.invested), subTone: noCost ? 'mut' : tone(d.profit) }
  const mature = next && { label: 'Next to mature', value: dayText(next.matures), short: `${MON[next.matures.getMonth()]} ${next.matures.getFullYear()}`, sub: inDays(next.days), subTone: next.days <= 60 ? 'amb' : 'mut' }, monthly = month > 0 && { label: 'Every month', value: inr(month), sub: 'goes in' }
  const held = d.rows.filter((r) => r.rate > 0 && r.value > 0), avg = held.length ? held.reduce((s, r) => s + r.rate * r.value, 0) / held.reduce((s, r) => s + r.value, 0) : 0
  const rate = avg > 0 && { label: rates.length > 1 ? 'Average rate' : 'Rate', value: `${+avg.toFixed(2)}%`, sub: 'a year' }, count = { label: k.noun[1][0].toUpperCase() + k.noun[1].slice(1), value: String(d.n), sub: '' }
  const extra = {
    bonds: [income > 0 && { label: 'Interest a year', value: inr(income), sub: `${inr(income / 12)} a month` }, back > 0 && { label: 'You get back', value: inr(back), sub: 'at maturity' }, mature, rate],
    nps: [paidRet != null && { label: 'XIRR', value: `${(paidRet * 100).toFixed(1)}%`, sub: 'a year', tone: tone(paidRet) }, monthly, nps?.t1 > 0 && { label: 'Tier 1', value: inr(nps.t1), sub: 'for retirement' }, nps?.t2 > 0 && { label: 'Tier 2', value: inr(nps.t2), sub: 'any time' }],
    epf: [ret && { label: 'Return a year', value: `${(ret.rate * 100).toFixed(1)}%`, sub: `XIRR to Mar ${ret.to}` }, monthly, epf?.you > 0 && { label: 'Your share', value: inr(epf.you), sub: `${Math.round((epf.you / (epf.you + epf.employer)) * 100)}% of it` }, epf?.employer > 0 && { label: 'Employer’s', value: inr(epf.employer) }, rate], ppf: [going.length > 0 && { label: 'This year', value: inr(going.reduce((s, p) => s + p.thisYear.put, 0)), sub: going.length === 1 ? 'of ₹1.5 L' : 'put in, in all' }, mature && { ...mature, label: one?.matured ? '5 years end' : d.n === 1 ? 'Matures' : mature.label }, soFar >= 1 && { label: 'Year’s interest', value: inr(soFar), sub: 'so far' }, one?.xirr != null && { label: 'XIRR', value: `${(one.xirr * 100).toFixed(1)}%` }, rate, !ppfs.length && monthly], deposits: [deps.length > 0 && { label: 'Yearly return', value: `${(deps.reduce((s, r) => s + r.dep.yearly * r.value, 0) / deps.reduce((s, r) => s + r.value, 0) * 100).toFixed(2)}%`, sub: deps.length > 1 ? 'on average' : 'a year', tone: 'up' }, mature && { ...mature, label: d.n === 1 ? 'Matures' : mature.label }, deps.length === d.rows.length && { label: 'At maturity', value: inr(deps.reduce((s, r) => s + r.dep.atEnd, 0)) }, monthly, rate],
    gold: goldTop(d, metals, inr),
    property: [loan > 0 && { label: 'Loans left', value: inr(loan), sub: '' }, loan > 0 && { label: 'Yours after loans', value: inr(d.value - loan), sub: '' }],
  }[k.key] || []
  const more = [...extra.filter(Boolean), count]
  return { boxes: [gain, ...more.slice(0, 2)], line: [{ label: 'Invested', value: noCost ? '—' : inr(d.invested) }, ...more.slice(2).filter((x) => x !== count || more.length > 3).map((x) => ({ label: x.label === 'Next to mature' ? 'Next matures' : x.label, value: x.short || x.value }))].slice(0, 4) }
}

/** what is picked in the filter, taken together */
function Picked({ rows, all, earned }) {
  const { inr } = useFmt(), value = rows.reduce((s, r) => s + r.value, 0), paid = rows.filter((r) => !r.noCost), put = paid.reduce((s, r) => s + r.invested, 0), profit = paid.reduce((s, r) => s + r.profit, 0)
  if (!rows.length) return null
  return (
    <div className="mf-card mf-ks n">
      <div><small>Value</small><b>{inr(value)}</b></div>
      <div><small>Share</small><b>{all > 0 ? `${Math.round((value / all) * 100)}%` : '—'}</b></div>
      <div><small>Invested</small><b>{put > 0 ? inr(put) : '—'}</b></div>
      <div><small>{earned}</small><b className={put > 0 ? tone(profit) : 'dim'}>{put > 0 ? inr(profit, 1) : '—'}</b><small className={tone(profit)}>{put > 0 ? pct(profit, put) : ''}</small></div>
    </div>
  )
}

export function KindPage({ k, v, metals, mv, member, everyone, phone, canReceive, onReceive, edit, add, go, open, lentList }) {
  const { inr } = useFmt()
  const [sp, setT] = useUrlTab(), [inl, setInl] = useState(false)
  const d = v.kind(k.key), I = KIND_ICON[k.key], n = d?.n || 0
  const filter = useListFilter({ items: d?.rows || [], groups: otherGroups(k.key, d?.rows || [], { mv }), sp, setT, noun: k.noun })
  const sub = n ? `${plural(n, k.noun)}${member ? ` · ${first(mv(member.memberName, 'name'))}` : ''}` : k.full
  useEffect(() => { setPhoneBar({ subtitle: sub }); return () => setPhoneBar(null) }, [sub])
  const addNew = () => add(k.types[0])
  // bonds, NPS and gold bonds are in the NSDL / CDSL statement, EPF in EPFO's passbook
  const isEpf = k.key === 'epf', isPpf = k.key === 'ppf', imports = isEpf || ['bonds', 'nps', 'gold'].includes(k.key), goImport = () => go(isEpf ? '/investments/import-epf' : k.key === 'nps' ? '/investments/import-nps' : `/investments/import-statement?from=${k.key}`)
  const addWord = addWordOf(k.key)
  // the page's actions, where Mutual Funds and Stocks have theirs: beside the tabs on a laptop, a strip on a phone
  const acts = [imports && { icon: FileUp, label: 'Import', title: isEpf ? 'Import your EPF passbook' : k.key === 'nps' ? 'Import your NPS statement' : 'Import the NSDL or CDSL statement', onClick: goImport }, { icon: CirclePlus, label: imports ? 'Add by hand' : addWord, title: addWord, onClick: addNew }].filter(Boolean)
  if (!d) return (
    <div className="mf-page"><div className="mf-card oi-none"><Icon I={I} c={k.color} big /><b>No {k.key === 'more' ? 'other investments' : ['epf', 'ppf', 'nps'].includes(k.key) ? k.name : k.name.toLowerCase()}{member ? ` for ${mv(member.memberName, 'name')}` : ' yet'}</b><span>{isEpf ? 'Your EPF passbook brings in every year: your share, your employer’s and the interest.' : isPpf ? 'Add the day it was opened and its deposits. Its interest, the day it matures and its extensions are worked out for you.' : k.key === 'nps' ? 'Your NPS statement brings in every contribution, the units and both tiers. Or add them by hand.' : imports ? 'Your NSDL or CDSL statement brings them in. Or add them by hand.' : k.full}</span><span className="oi-acts">{imports && <button type="button" className="mf-btn pri" onClick={goImport}><FileUp size={16} />{isEpf ? 'Import passbook' : 'Import statement'}</button>}<button type="button" className={`mf-btn${imports ? '' : ' pri'}`} onClick={addNew}><Plus size={16} />{imports ? 'Add by hand' : addWord}</button></span></div>
      {k.key === 'lent' && lentList}<Past v={v} edit={edit} mv={mv} kind={(i) => k.types.includes(i.investmentType)} /></div>
  )
  const cols = [...(FACTS[k.key] || []), ['upd', 'Updated']].filter(([key]) => d.rows.some((r) => fact(key, r, inr)))
  const groups = everyone ? byMember(d.rows) : [{ who: 'one', rows: d.rows, solo: true }], many = groups.length > 1
  const under = (r) => (k.key === 'bonds' ? [r.units > 0 && `${r.units} ${r.units === 1 ? 'bond' : 'bonds'}`, r.isin].filter(Boolean).join(' · ') || r.type : r.type && r.type.toLowerCase() !== k.name.toLowerCase() ? r.type : '')
  const receive = (r) => canReceive(r.i) && <button type="button" className="oi-rec" title={`${r.type} has paid out: move its money to a savings account`} onClick={(e) => { e.stopPropagation(); onReceive(r.i) }}>Paid out?</button>
  const isNps = k.key === 'nps', own = isNps || isEpf || isPpf, all = isNps ? 'schemes' : isEpf || isPpf ? 'months' : 'all', nPaid = d && !isPpf ? d.rows.reduce((s, r) => s + r.paid.length, 0) : 0, tab = sp.get('tab') === 'paid' && nPaid ? 'paid' : own ? (sp.get('tab') === all ? all : 'people') : many && sp.get('tab') !== 'all' ? 'people' : 'all', npsRows = isNps ? schemesOf(d.rows) : []
  const setTab = (t) => setT({ tab: t === (own || many ? 'people' : 'all') ? null : t })
  const tierSum = (t) => npsRows.filter((x) => x.tier === t).reduce((s, x) => s + x.value, 0)
  const top = topOf(k, d, inr, metals, isNps ? { t1: tierSum(1), t2: tierSum(2) } : null), months = isEpf ? d.rows.reduce((s, r) => s + (r.epf?.rows || []).filter((x) => x.you || x.employer).length, 0) : isPpf ? d.rows.filter((r) => r.ppf?.ok).length : 0
  const Head = ({ g }) => (g.who
    ? <div className="oi-mh"><Avatar name={mv(first(g.name), 'name')} /><b>{mv(g.name, 'name')}</b><span>{plural(g.rows.length, k.noun)}</span><em className="n">{inr(g.value)}</em></div>
    : <div className="oi-mh amb"><i className="mf-av"><UserRoundPlus size={17} /></i><b>Whose is it?</b><span>Open it and pick the family member</span><em className="n">{inr(g.value)}</em></div>)
  const Fact = ({ c, r }) => { const f = fact(c, r, inr); return f ? <><span className={f.tone || ''}>{f.v}</span>{f.s && <small className="mut">{f.s}</small>}{f.s2 && <small className="mut">{f.s2}</small>}</> : <span className="dim">—</span> }
  const Gain = ({ r }) => <><b className={r.noCost ? 'dim' : tone(r.profit)}>{r.noCost ? '—' : inr(r.profit, 1)}</b>{!r.noCost && <small className={tone(r.profit)}>{pct(r.profit, r.invested)}</small>}</>
  const Val = ({ r }) => <><b>{inr(r.value)}</b><small className="mut">{r.noCost ? '—' : inr(r.invested)}</small></>
  const Name = ({ r, terms = [], who }) => <div className="mf-tn2 nm"><Icon I={I} c={k.color} /><span className="t"><b><Hl text={mv(r.name, 'name')} terms={terms} /></b>{(who || under(r)) && <small className="mut">{[who, under(r)].filter(Boolean).join(' · ')}</small>}</span></div>
  const person = (r) => (everyone && r.whoName ? mv(first(r.whoName), 'name') : ''), openRow = (r) => (k.key === 'deposits' && r.dep ? open({ p: r.id }) : edit(r.i))
  // EPF and NPS: one row an account, as Mutual Funds has its portfolios; it opens the account's own page
  const accounts = () => (phone ? <div className="mf-grid">{d.rows.map((r) => (
    <Tap key={r.id} className="mf-card mf-pc" onClick={() => open({ p: r.id })}>
      <div className="mf-pch"><Avatar name={mv(first(r.whoName || r.name), 'name')} /><span className="t"><b>{accName(r, everyone, mv)}</b><small>{accSub(r, everyone, mv)}</small></span><ChevronRight size={16} /></div>
      <div className="mf-pcv n"><b>{inr(r.value)}</b><span>{r.noCost ? '' : `invested ${inr(r.invested)}`}</span></div>
      <div className={`mf-kp n${cols.length > 2 ? ' k4' : ''}`}><div><small>{earned(k.key)}</small><b className={r.noCost ? 'dim' : tone(r.profit)}>{r.noCost ? '—' : inr(r.profit, 1)}</b></div>{cols.slice(0, 3).map(([key, label]) => { const f = fact(key, r, inr); return <div key={key}><small>{label}</small><b className={f?.tone || ''}>{f ? f.short || f.v : '—'}</b></div> })}</div>
    </Tap>
  ))}</div> : (
    <div className="mf-card mf-tbl oi-tbl acc" style={{ '--cols': `${w('value')} ${w('gain')} ${cols.map(([key]) => w(key)).join(' ')}` }} role="table" aria-label={`${k.name} accounts`}>
      <div className="mf-tr h" role="row"><span>Account</span><span className="c">Value / invested</span><span className="c">{earned(k.key)}</span>{cols.map(([key, label]) => <span key={key} className="c">{label}</span>)}<span /></div>
      {d.rows.map((r) => (
        <Tap key={r.id} className="mf-tr" onClick={() => open({ p: r.id })}>
          <div className="mf-tn2 nm"><Avatar name={mv(first(r.whoName || r.name), 'name')} /><span className="t"><b>{accName(r, everyone, mv)}</b><small className="mut">{accSub(r, everyone, mv)}</small></span></div>
          <span className="c n"><Val r={r} /></span><span className="c n"><Gain r={r} /></span>{cols.map(([key]) => <span key={key} className="c n"><Fact c={key} r={r} /></span>)}<ChevronRight size={16} className="chev" />
        </Tap>
      ))}
    </div>
  ))
  const Card = ({ r, terms = [], who }) => (
    <Tap className="mf-card mf-pc" onClick={() => openRow(r)}>
      <div className="mf-pch"><Icon I={I} c={k.color} /><span className="t"><b><Hl text={mv(r.name, 'name')} terms={terms} /></b>{(who || under(r)) && <small>{[who, under(r)].filter(Boolean).join(' · ')}</small>}</span>{receive(r)}<ChevronRight size={16} /></div>
      <div className="mf-pcv n"><b>{inr(r.value)}</b><span>{r.noCost ? '' : `invested ${inr(r.invested)}`}</span></div>
      <div className={`mf-kp n${cols.length > 2 ? ' k4' : ''}`}>
        <div><small>{earned(k.key)}</small><b className={r.noCost ? 'dim' : tone(r.profit)}>{r.noCost ? '—' : inr(r.profit, 1)}</b></div>
        {cols.slice(0, 3).map(([key, label]) => { const f = fact(key, r, inr); return <div key={key}><small>{label}</small><b className={f?.tone || ''}>{f ? f.short || f.v : '—'}</b></div> })}
      </div>
    </Tap>
  )
  const widths = { value: 'minmax(96px, 1fr)', gain: 'minmax(96px, 1fr)', income: 'minmax(136px, 1.4fr)', matures: 'minmax(96px, 1fr)' }, w = (key) => widths[key] || 'minmax(84px, 1fr)'
  const list = () => (
    <ListTools key={k.key} group={`oi-${k.key}`} items={d.rows.map((r) => ({ ...r, r, sortName: r.name, moneyIn: r.invested, gain: r.profit, matureAt: r.matures ? r.matures.getTime() : null, yours: r.loan > 0 ? r.value - r.loan : null, age: r.live ? 0 : r.months }))}
      filter={{ ...filter, node: filter.n > 0 && <Picked rows={d.rows.filter(filter.keep)} all={d.value} earned={earned(k.key)} /> }}
      sorts={['value', 'invested', 'gain', ...cols.map(([key]) => key), 'name']} ph={`Search ${k.noun[0]} or person`} noun={k.noun} text={(x) => `${x.name} ${x.type} ${x.isin} ${mv(x.whoName, 'name')}`}
      render={(x, terms) => <Card key={x.id} r={x.r} terms={terms} who={person(x)} />}
      table={{ key: (x) => x.id, open: (x) => openRow(x.r), cols: [['value', 'Value / invested'], ['gain', earned(k.key)], ...cols], widths: Object.fromEntries(['value', 'gain', ...cols.map(([key]) => key)].map((key) => [key, w(key)])), name: (x, terms) => <Name r={x.r} terms={terms} who={person(x)} />, cell: (key, x) => (key === 'value' ? <Val r={x.r} /> : key === 'gain' ? <Gain r={x.r} /> : <Fact c={key} r={x.r} />) }} />
  )
  const people = () => (phone ? groups.map((g) => (
    <section key={g.who || 'none'} className="oi-sec">{!g.solo && <Head g={g} />}<div className="mf-grid">{g.rows.map((r) => <Card key={r.id} r={r} />)}</div></section>
  )) : (
    <div className="mf-card mf-tbl oi-tbl" style={{ '--cols': `${w('value')} ${w('gain')} ${cols.map(([key]) => w(key)).join(' ')} 74px` }} role="table" aria-label={k.name}>
      <div className="mf-tr h" role="row"><span>{k.name}</span><span className="c">Value / invested</span><span className="c">{earned(k.key)}</span>{cols.map(([key, label]) => <span key={key} className="c">{label}</span>)}<span /><span /></div>
      {groups.map((g) => [
        !g.solo && <Head key={`h${g.who}`} g={g} />,
        ...g.rows.map((r) => (
          <Tap key={r.id} className="mf-tr" onClick={() => openRow(r)}>
            <Name r={r} /><span className="c n"><Val r={r} /></span><span className="c n"><Gain r={r} /></span>{cols.map(([key]) => <span key={key} className="c n"><Fact c={key} r={r} /></span>)}
            <span className="c">{receive(r)}</span><ChevronRight size={16} className="chev" />
          </Tap>
        )),
      ])}
    </div>
  ))
  const tabs = [(own || many) && ['people', own ? 'Accounts' : 'By person', own ? n : groups.length, own ? I : Users], isNps ? npsRows.length > 0 && [all, 'Schemes', npsRows.length, Layers] : isEpf || isPpf ? months > 0 && [all, 'Transactions', null, ReceiptText] : [all, k.name, n, I], nPaid > 0 && ['paid', 'Transactions', nPaid, ReceiptText]].filter(Boolean)
  return (
    <div className="mf-page">
      <Sum value={d.value} boxes={top.boxes} line={top.line} />
      {!inl && <Strip items={acts} />}
      <Tabs items={tabs} cur={tab} onPick={setTab} actions={acts} onInline={setInl} />
      <div className="mf-tabbody">
        {k.key === 'lent' ? lentList : tab === 'paid' ? <PaidRows rows={d.rows} everyone={everyone} mv={mv} edit={edit} /> : own && tab === 'people' ? accounts() : isNps ? <NpsSchemeList schemes={npsRows} everyone={everyone} mv={mv} open={open} /> : isEpf ? <EpfMonths rows={d.rows} everyone={everyone} mv={mv} /> : isPpf ? <PpfMoney rows={d.rows} everyone={everyone} mv={mv} edit={edit} /> : tab === 'people' ? people() : list()}
        {k.key === 'bonds' && <GoldNote v={v} go={go} />}
        <Past v={v} edit={edit} mv={mv} kind={(i) => k.types.includes(i.investmentType)} />
      </div>
    </div>
  )
}
/** gold bonds are counted once, in Gold & silver: their value follows the gold price */
function GoldNote({ v, go }) {
  const { inr } = useFmt(), list = (v.kind('gold')?.rows || []).filter((r) => /gold bond/i.test(r.type))
  if (!list.length) return null
  return <button type="button" className="oi-note" onClick={() => go(kindPath('gold'))}><Coins size={15} /><span>{list.length === 1 ? 'Your gold bond' : `Your ${list.length} gold bonds`} ({inr(list.reduce((s, r) => s + r.value, 0))}) {list.length === 1 ? 'is' : 'are'} in <b>Gold &amp; silver</b>, not counted here: the value follows the gold price.</span><ChevronRight size={15} /></button>
}

/** Add: what is it? Mutual funds and stocks go to their import, the rest to their form */
export function AddPicker({ onPick }) {
  const item = (key, name, full, color, I, go) => <button key={key} type="button" onClick={go}><Icon I={I} c={color} /><span><b>{name}</b><small>{full}</small></span></button>
  return (
    <div className="mf-page oi-pick">
      <button type="button" className="wide" onClick={() => onPick(null, '/investments/import-statement')}><Icon I={FileUp} c="#5fe0bd" /><span><b>Import a statement</b><small>NSDL or CDSL: shares, bonds, gold bonds and NPS together</small></span><ChevronRight size={16} /></button>
      {item('mf', 'Mutual Funds', 'Your CAMS statement', '#9b8cf8', PieChart, () => onPick(null, '/import'))}
      {item('st', 'Stocks', 'Your tradebook or statement', '#818cf8', CandlestickChart, () => onPick(null, '/investments/stocks/import-trades'))}
      {KINDS.map((k) => item(k.key, k.name, k.full, k.color, KIND_ICON[k.key], () => onPick(k.types[0])))}
    </div>
  )
}

// ── one EPF, PPF or NPS account ──
const accName = (r, everyone, mv) => mv(everyone && r.whoName && !r.dep ? r.whoName : r.name, 'name')
const accSub = (r, everyone, mv) => (r.dep ? [everyone && r.whoName && mv(r.whoName, 'name'), r.type, r.dep.t.paidOut && 'non-cumulative', r.dep.t.added && !r.dep.t.rd && 'cumulative'] : [everyone && r.whoName && mv(r.name, 'name'), r.ppf?.ok && (r.ppf.matured ? 'extended' : `opened ${MON[Number(r.ppf.opened.slice(5, 7)) - 1]} ${r.ppf.opened.slice(0, 4)}`), r.epf?.upto && `up to ${MON[Number(r.epf.upto.slice(5)) - 1]} ${r.epf.upto.slice(0, 4)}`, (r.nps?.list || []).find((s) => s.row)?.row.house]).filter(Boolean).join(' · ')
export function AccountPage({ k, r, v, mv, everyone, canReceive, onReceive, edit, go, back, toList }) {
  const { inr } = useFmt()
  const [sp, setT] = useUrlTab(), [inl, setInl] = useState(false)
  const isEpf = k.key === 'epf', isPpf = k.key === 'ppf', dep = r.dep, byYear = isEpf || isPpf || !!dep, schemes = byYear ? [] : schemesOf([r]), tierSum = (t) => schemes.filter((x) => x.tier === t).reduce((s, x) => s + x.value, 0)
  const money = isEpf ? (r.epf?.rows || []).filter((x) => x.you || x.employer).length : dep ? (dep.ok && dep.t.rd ? dep.nPaid || dep.n : 0) : isPpf ? (r.ppf?.ok ? r.paid.length || 1 : 0) : r.paid.length, tab = sp.get('tab') === 'txns' && money ? 'txns' : 'main'
  const goImport = () => go('/investments/import-epf'), n = v.kind(k.key)?.n || 1
  const top = topOf(k, { rows: [r], value: r.value, invested: r.invested, profit: r.profit, n: 1 }, inr, null, byYear ? null : { t1: tierSum(1), t2: tierSum(2) })
  const acts = [isEpf && { icon: FileUp, label: 'Import', title: 'Import a newer passbook: it updates this one', onClick: goImport }, { icon: Pencil, label: isEpf || dep ? 'Edit' : isPpf ? 'Edit or add deposits' : 'Edit or add payments', title: dep ? 'Change this deposit' : 'Change this account', onClick: () => edit(r.i) }, canReceive(r.i) && { icon: Banknote, label: 'Paid out?', title: `${r.type} has paid out: move its money to a savings account`, onClick: () => onReceive(r.i) }].filter(Boolean)
  return (
    <Screen k={r.id} title={accName(r, everyone, mv)} subtitle={accSub(r, everyone, mv) || k.full} onBack={back}>
      <div className="mf-page">
        <Sum value={r.value} boxes={top.boxes} line={top.line.map((x) => (dep && x.label === 'Invested' ? { ...x, label: 'Put in' } : x)).filter((x) => x.label !== k.noun[1][0].toUpperCase() + k.noun[1].slice(1))} />
        {!inl && <Strip items={acts} />}
        <Tabs items={[['list', dep ? 'Deposits' : 'Accounts', n, KIND_ICON[k.key]], ['main', byYear ? 'Year by year' : 'Schemes', byYear ? null : schemes.length || null, byYear ? CalendarDays : Layers], money > 0 && ['txns', dep ? 'Instalments' : 'Transactions', isPpf ? null : money, ReceiptText]].filter(Boolean)} cur={tab} onPick={(t) => (t === 'list' ? toList() : setT({ tab: t === 'main' ? null : t }))} actions={acts} onInline={setInl} />
        <div className="mf-tabbody">{dep ? (tab === 'txns' ? <Instalments r={r} /> : <DepositDetail r={r} edit={edit} onPaidOut={onReceive} />) : isPpf ? (tab === 'txns' ? <PpfMoney rows={[r]} mv={mv} edit={edit} /> : <PpfDetail r={r} edit={edit} onPaidOut={onReceive} />) : tab === 'txns' ? (isEpf ? <EpfMonths rows={[r]} mv={mv} /> : <PaidRows rows={[r]} mv={mv} edit={edit} />) : isEpf ? <EpfDetail r={r} mv={mv} edit={edit} onImport={goImport} /> : <NpsDetail r={r} mv={mv} edit={edit} />}</div>
      </div>
    </Screen>
  )
}
