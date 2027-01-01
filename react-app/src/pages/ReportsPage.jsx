// Reports: one report of what the family has, each thing once: net worth and allocation at the top, the net worth statement, the
// investments, loans, insurance, and, when ticked, the spending and the transactions. At first it is everyone and every investment; the
// filter narrows it. PDF and Excel give the same report as a file. The filter is a panel that floats over the left side (from the bottom on a phone) and stays until it is closed, so the
// report has the whole width; the bar with its button stays in view while the page scrolls. The figures come from utils/report.js; the filters and the parts are in reports/.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FileSpreadsheet, FileText, LayoutGrid, SlidersHorizontal, Users } from 'lucide-react'
import './investments/mf/mf.css'
import './investments/others/others.css'
import './reports/reports.css'
import './accounts/spending/when.css'
import { useData } from '../context/DataContext'
import { useFamily } from '../context/FamilyContext'
import { useMask } from '../context/MaskContext'
import { setPhoneBar, Sheet, useIsPhone } from '../components/native'
import PageLoading from '../components/PageLoading'
import { isClosedPortfolio } from '../utils/mfClosed'
import { splitsOf } from '../utils/assetClasses'
import { cleanStock, loadStockCaps } from '../utils/fundStocks'
import { loanLabel } from '../utils/moneyLent'
import { coversPerson } from '../utils/insurance'
import { accountOf } from '../utils/portfolioOwners'
import { buildReport, buildTxns, facetsOf, picked } from '../utils/report'
import { reportTables } from '../utils/reportTables'
import { useToast } from '../context/ToastContext'
import { useIndexes } from '../utils/benchmarks'
import { parseD, useMFView } from './investments/mf/model'
import { useFmt } from './investments/mf/ui'
import { useFundExtras } from './investments/mf/useFundExtras'
import { BENCH_IDS, buildStocks } from './investments/stocks/model'
import { buildOthers } from './investments/others/model'
import { EMPTY, Filters, MORE, PARTS, Tags, keepReport, savedReport, tagsOf } from './reports/filters'
import { NONE } from '../utils/ticks'
import LeftPanel from './reports/LeftPanel'
import { ByType, Details, NetWorth, Summary, Transactions } from './reports/parts'
import { Spending } from './reports/SpendPart'
import useSpending from '../hooks/useSpending'
import { reportFile } from '../utils/reportFile'
import { catOf, quickRanges, rangeName, spanOf, withCardBills } from '../utils/spending'
import { MOST, spendHead, spendTables } from '../utils/spendTables'

const DETAIL = ['inv', 'loans', 'cover'], VIEW = { top: Summary, net: NetWorth, types: ByType, details: Details, spend: Spending, txns: Transactions }
const first = (n) => String(n || '').trim().split(/\s+/)[0] || 'Member'
const NO = [], ALONE = ['loans', 'cover', 'spend'], planOf = (p) => (/^direct/i.test(p.tag) ? 'Direct' : 'Regular')

export default function ReportsPage() {
  const d = useData(), { selectedMember, familyMembers } = useFamily(), { mv, masked } = useMask(), { inr } = useFmt(), phone = useIsPhone(), { showToast } = useToast()
  const { mfPortfolios, mfHoldings, mfTransactions, stockPortfolios, stockHoldings, stockTransactions, otherInvList, liabilityList, insurancePolicies, investmentAccounts, assetAllocations } = d
  const [sp] = useSearchParams(), show = sp.get('show')   // ?show=net: opened for one part (the statement, from Home)
  const [f, setF] = useState(() => { const s = savedReport(); return { ...s, ...(PARTS.some(([k]) => k === show) ? { ...EMPTY, parts: [show] } : {}), ...(selectedMember !== 'all' ? { who: [selectedMember] } : {}) } })
  const [sheet, setSheet] = useState(false), [busy, setBusy] = useState(''), btn = useRef(null)
  const set = (patch) => setF((o) => { const n = { ...o, ...patch }; keepReport(n); return n })
  // the person picked in the top bar is who the report is about
  const seen = useRef(selectedMember)
  useEffect(() => { if (seen.current !== selectedMember) { seen.current = selectedMember; setF((o) => ({ ...o, who: selectedMember === 'all' ? [] : [selectedMember] })) } }, [selectedMember])

  const ids = familyMembers.map((m) => m.memberId), noWho = f.who[0] === NONE, noSrc = !!f.src[NONE], known = f.who.filter((x) => ids.includes(x)), whoKey = known.length === ids.length ? '' : known.sort().join(',')
  const pick = useMemo(() => (whoKey ? whoKey.split(',') : null), [whoKey]), want = useMemo(() => (id) => !pick || pick.includes(id), [pick])
  const rows = useMemo(() => buildOthers({ list: otherInvList, liabilities: liabilityList }).rows, [otherInvList, liabilityList])
  const mfP = mfPortfolios || NO, mfH = mfHoldings || NO, stP = stockPortfolios || NO, stH = stockHoldings || NO
  const facets = useMemo(() => facetsOf({ mfPortfolios: mfP, mfHoldings: mfH, stockPortfolios: stP, stockHoldings: stH, rows, want }), [mfP, mfH, stP, stH, rows, want])
  const src = useMemo(() => (f.src[NONE] ? { [NONE]: 1 } : Object.fromEntries(Object.entries(f.src).map(([k, v]) => { const c = facets.find((x) => x.key === k); return [k, !c ? null : v === 1 ? 1 : v.filter((id) => c.items.some((x) => x.id === id))] }).filter(([, v]) => v === 1 || v?.length))), [f.src, facets])
  const people = useMemo(() => { const has = facetsOf({ mfPortfolios: mfP, mfHoldings: mfH, stockPortfolios: stP, stockHoldings: stH, rows }).flatMap((c) => c.items); return familyMembers.map((m) => ({ id: m.memberId, name: m.memberName, first: first(m.memberName), value: has.filter((x) => x.who === m.memberId).reduce((s, x) => s + x.value, 0) })) }, [familyMembers, mfP, mfH, stP, stH, rows])

  // these people's portfolios, worked out as their own pages do it
  const acc = useMemo(() => ({ get: (p) => accountOf(p, investmentAccounts)?.platformBroker || '' }), [investmentAccounts])
  const mfData = useMemo(() => mfP.filter((p) => p.status !== 'Inactive' && want(p.ownerId) && picked(src, 'mf', p.portfolioId)).map((p) => ({ ...p, platform: acc.get(p) || '', holdings: mfH.filter((h) => h.portfolioId === p.portfolioId), closed: isClosedPortfolio(p, mfH, mfTransactions || []) })), [mfP, mfH, mfTransactions, acc, want, src])
  const mf0 = useMFView({ portfolioData: mfData }), x = useFundExtras(mf0, mfTransactions)
  const sub = f.sub, typeOf = useMemo(() => (code) => { const k = x.kind(code); return k?.sub || k?.type || 'Other' }, [x]), broadOf = useMemo(() => (code) => x.kind(code)?.type || 'Other', [x])
  const houseOf = useMemo(() => { const m = new Map(mf0.funds.map((q) => [q.code, String(q.house || 'Other').replace(/\s+(mutual fund|mf)$/i, '')])); return (code) => m.get(code) || 'Other' }, [mf0]), someFunds = !!(sub.kind || sub.type || sub.plan || sub.house)
  const mf = useMemo(() => {
    const own = (p) => ({ ...p, vs: x.vs(p.code, p.pid) })
    if (!someFunds) return { ...mf0, ports: mf0.ports.map((q) => ({ ...q, pos: q.pos.map(own), vs: x.port(q) })), group: x.group(mf0.funds.map((q) => ({ code: q.code, value: q.value, xirr: q.xirr, why: q.why }))) }
    // only some types of funds: each portfolio with just those, and their return worked out together
    const ports = mf0.ports.map((q) => { const pos = q.pos.filter((p) => (!sub.kind || sub.kind.includes(broadOf(p.code))) && (!sub.type || sub.type.includes(typeOf(p.code))) && (!sub.plan || sub.plan.includes(planOf(p))) && (!sub.house || sub.house.includes(houseOf(p.code)))).map(own), s = (k) => pos.reduce((t, p) => t + p[k], 0); return { ...q, pos, value: s('value'), cost: s('cost'), moneyIn: s('moneyIn'), realised: s('realised'), xirr: x.group(pos.map((p) => ({ code: p.code, pid: p.pid, value: p.value, xirr: p.xirr, why: p.why }))).xirr } }).filter((q) => q.pos.length)
    const group = x.group(ports.flatMap((q) => q.pos.map((p) => ({ code: p.code, pid: p.pid, value: p.value, xirr: p.xirr, why: p.why })))); return { ...mf0, ports, group, tot: { xirr: group.xirr, cagr: null } }
  }, [mf0, x, someFunds, sub.kind, sub.type, sub.plan, sub.house, typeOf, broadOf, houseOf])
  const bench = useIndexes(BENCH_IDS)
  const [stockCaps, setStockCaps] = useState(null), hasStocks = stH.length > 0
  useEffect(() => { let on = true; if (hasStocks) loadStockCaps().then((m) => { if (on) setStockCaps(m) }).catch(() => { /* they stay "not classified" */ }); return () => { on = false } }, [hasStocks])
  const capOf = useMemo(() => (name) => stockCaps?.get(cleanStock(name).toLowerCase()) || 'Others', [stockCaps]), sectorOf = useMemo(() => { const m = new Map(stH.map((h) => [h.symbol, h.sector || 'Other'])); return (t) => m.get(t.symbol) || 'Other' }, [stH])
  const size = useMemo(() => (t) => (!sub.cap || sub.cap.includes(capOf(t.companyName || t.symbol))) && (!sub.sector || sub.sector.includes(sectorOf(t))), [sub.cap, sub.sector, capOf, sectorOf])
  const stocks = useMemo(() => buildStocks({ bench, portfolioData: stP.filter((p) => p.status !== 'Inactive' && want(p.ownerId) && picked(src, 'stocks', p.portfolioId)).map((p) => ({ ...p, platform: acc.get(p) || '', holdings: stH.filter((h) => h.portfolioId === p.portfolioId && size(h)), txns: (stockTransactions || []).filter((t) => t.portfolioId === p.portfolioId && size(t)) })) }), [stP, stH, stockTransactions, acc, want, bench, src, size])
  const r = useMemo(() => buildReport({ members: familyMembers, pick, src, sub, mf, closed: someFunds ? NO : mfData.filter((p) => p.closed), stocks, others: rows, loans: liabilityList || [], policies: insurancePolicies || [], splits: splitsOf(assetAllocations), capSplits: Object.fromEntries((assetAllocations || []).filter((a) => a.equityAllocation).map((a) => [a.fundCode, a.equityAllocation])), capOf }), [familyMembers, pick, src, sub, someFunds, mf, mfData, stocks, rows, liabilityList, insurancePolicies, assetAllocations, capOf])
  const allTxns = useMemo(() => {
    const known = new Set(familyMembers.map((m) => m.memberId)), codes = someFunds ? new Set(mf.ports.flatMap((q) => q.pos.map((p) => p.code))) : null
    return buildTxns({ mfTransactions: (mfTransactions || []).filter((t) => !codes || codes.has(String(t.fundCode))), stockTransactions: (stockTransactions || []).filter(size), ports: mfData.map((p) => ({ id: p.portfolioId, name: p.portfolioName, p })), sports: stocks.ports, parse: parseD, known: (id) => (known.has(id) ? id : '') })
  }, [mfTransactions, stockTransactions, mfData, mf, stocks, familyMembers, someFunds, size])
  const txns = useMemo(() => (sub.txn ? allTxns.filter((t) => sub.txn.includes(t.what)) : allTxns), [allTxns, sub.txn])
  // what the finer picks offer: only what these people have
  const subs = useMemo(() => {
    const group = (l, key, val) => { const m = new Map(); for (const i of l) { const k = key(i), o = m.get(k) || { id: k, name: k, value: 0, n: 0 }; o.value += val(i); o.n++; m.set(k, o) } return [...m.values()].sort((a, b) => b.value - a.value || b.n - a.n) }, count = (l) => l.map(({ id, name, n: many }) => ({ id, name, n: many }))
    const inStocks = new Set(stP.filter((p) => p.status !== 'Inactive' && want(p.ownerId) && picked(src, 'stocks', p.portfolioId)).map((p) => p.portfolioId)), SIZE = { Large: 'Large cap', Mid: 'Mid cap', Small: 'Small cap', Others: 'Not classified' }
    const funds = mf0.ports.flatMap((q) => q.pos), held = stH.filter((h) => inStocks.has(h.portfolioId) && Number(h.quantity) > 0), owed = (liabilityList || []).filter((l) => l.status === 'Active' && want(l.familyMemberId)), cover = (insurancePolicies || []).filter((p) => (p.status || 'Active') === 'Active' && (!pick || pick.some((id) => coversPerson(p, id))))
    return {
      kind: group(funds, (p) => broadOf(p.code), (p) => p.value), type: group(funds, (p) => typeOf(p.code), (p) => p.value), plan: group(funds, planOf, (p) => p.value), house: group(funds, (p) => houseOf(p.code), (p) => p.value),
      sector: group(held, sectorOf, (h) => Number(h.currentValue) || 0), cap: stockCaps ? group(held, (h) => capOf(h.companyName || h.symbol), (h) => Number(h.currentValue) || 0).map((c) => ({ ...c, name: SIZE[c.id] })) : NO,
      ...Object.fromEntries(facets.filter((c) => c.key !== 'mf' && c.key !== 'stocks').map((c) => [`k:${c.key}`, group(rows.filter((i) => i.kind === c.key && want(i.who)), (i) => i.type, (i) => i.value)])),
      loan: group(owed, loanLabel, (l) => Number(l.outstandingBalance) || 0), lender: group(owed, (l) => l.lenderName || 'Other', (l) => Number(l.outstandingBalance) || 0), cover: count(group(cover, (p) => p.policyType || 'Policy', () => 0)), insurer: count(group(cover, (p) => p.company || 'Other', () => 0)), txn: count(group(allTxns, (t) => t.what, () => 0)),
    }
  }, [mf0, typeOf, broadOf, houseOf, stP, stH, want, src, stockCaps, capOf, sectorOf, facets, rows, liabilityList, insurancePolicies, pick, allTxns]), years = useMemo(() => [...new Set(allTxns.map((t) => t.fy))], [allTxns])

  // the spending, only when it is ticked: the same tables as its own page makes
  // (the list is asked for anyway: without one there is no Spending to tick)
  const spendOn = f.parts.includes('spend'), SP = useSpending(), { list: spendRaw, accounts: spendAcc, ready: spendReady } = SP, [now] = useState(() => new Date())
  const spend = useMemo(() => {
    if (!spendOn || !spendReady || !spendRaw.length) return null
    const list = withCardBills(spendRaw, spendAcc), quick = quickRanges(list, now), r0 = f.spendIn?.from !== undefined ? f.spendIn : quick.find((q) => q.key === 'm6'), dates = { from: r0.from, to: r0.to }, who = pick || [], sf = { ...dates, who, cats: sub.spendCat || [], accs: [], min: 0 }, each = sub.spendEach || []
    const r2 = spendTables({ list, f: sf, people, now, want: ['cats', 'months', 'in', ...(each.includes('names') ? ['names'] : []), 'who', ...(each.includes('accs') ? ['accs'] : []), ...(each.includes('all') ? ['all'] : [])] }), sums = new Map(); for (const e of list) if ((!dates.from || e.date >= dates.from) && (!dates.to || e.date <= dates.to) && (!who.length || who.includes(e.who)) && catOf(e.cat).is === 'out') sums.set(e.cat, (sums.get(e.cat) || 0) - e.amount)
    return { list, top: spendHead({ v: r2.v, f: sf, people, list }).top, ...r2, f: sf, name: rangeName(dates), when: { ...dates, quick, last: spanOf(list).last }, cats: [...sums].map(([id, value]) => ({ id, name: catOf(id).name, value })).sort((a, b) => b.value - a.value) }
  }, [spendOn, spendReady, spendRaw, spendAcc, f.spendIn, sub.spendCat, sub.spendEach, pick, people, now])

  const names = pick ? people.filter((p) => pick.includes(p.id)).map((p) => mv(p.first, 'name')).join(', ') : 'Everyone'
  useEffect(() => { setPhoneBar({ subtitle: names }); return () => setPhoneBar(null) }, [names])
  if (!mfHoldings || !stockHoldings || otherInvList === null) return <PageLoading title="Loading reports" cards={5} />
  const has = (k) => ({ loans: (liabilityList || NO).some((l) => l.status === 'Active'), cover: (insurancePolicies || NO).some((p) => (p.status || 'Active') === 'Active'), spend: spendRaw.length > 0 || (spendOn && !spendReady), txns: (mfTransactions || NO).length + (stockTransactions || NO).length > 0 })[k] ?? true
  const ticked = PARTS.filter(([k]) => f.parts.includes(k) && has(k)), shown = noWho ? NO : noSrc ? ticked.filter(([k]) => ALONE.includes(k)) : ticked, finer = { ...subs, ...r.picks, spendCat: spend?.cats || NO }
  const f2 = { ...f, src, who: noWho ? [NONE] : pick || [] }, tags = tagsOf({ f: f2, set, people, facets, subs: finer, mv }), n = tags.length
  // the same report as a file: what is ticked, for the people and investments picked
  const make = async (kind) => {
    if (busy) return
    setBusy(kind)
    try {
      const has2 = (k) => shown.some(([x]) => x === k), want = Object.fromEntries(DETAIL.map((k) => [k, has2(k)])), pdf = kind === 'pdf', order = pdf ? [...new Set(shown.map(([k]) => (DETAIL.includes(k) ? 'details' : k)))] : shown.map(([k]) => k), tables = order.flatMap((k) => (k === 'spend' ? (spend?.tables || NO).filter((t) => kind === 'xlsx' || t.key !== 'sp-all' || t.rows.length <= MOST) : reportTables({ r, parts: [k], f, mf, stocks, txns, want, flat: !pdf }))), T = r.statement.totals
      const of = people.filter((p) => pick?.includes(p.id)).map((p) => p.first), some = tagsOf({ f: f2, people, facets, subs: finer }).filter((t) => !t.who).map((t) => t.text)
      const only = order.length === 1 && order[0] === 'spend' && spend, day = `${now.getDate()} ${now.toLocaleString('en', { month: 'short' })} ${now.getFullYear()}`
      const about = only ? spendHead({ v: spend.v, f: spend.f, people, list: spend.list }) : {
        head: { title: order.length === 1 ? tables[0]?.title || shown[0][1] : pick?.length === 1 ? `${people.find((p) => p.id === pick[0])?.name || ''}: financial report` : 'Family financial report', who: of.length ? of.join(', ') : 'Everyone', what: some.length ? some.join(', ') : 'All investments' },
        top: [...(r.some ? [['Value', T.assets.total], ['Invested', r.total.invested]] : [['Net worth', T.net.total], ...(T.loans.total ? [['Assets', T.assets.total], ['Loans', T.loans.total, 'red']] : [])]), ...(r.total.profit ? [[`Profit${r.total.pct == null ? '' : ` ${r.total.pct < 0 ? '−' : '+'}${Math.abs(r.total.pct).toFixed(1)}%`}`, r.total.profit, 'sign']] : [])], mix: [...r.statement.assets].sort((a, b) => b.total - a.total).map((l) => ({ name: l.name, color: l.color, value: l.total })),
        file: `Capital Friends ${order.length === 1 ? shown[0][1] : 'report'}${of.length ? ` ${of.join(' ')}` : ''} ${day}`,
      }
      const say = await reportFile(kind, { ...about, tables, real: masked, now }); if (say) showToast(say)
    } catch (e) { if (e?.name !== 'AbortError') showToast(`The ${kind === 'pdf' ? 'PDF' : 'Excel file'} could not be made. Please try again.`, 'error') } finally { setBusy('') }
  }
  const close = () => { setSheet(false); btn.current?.focus() }, panel = <Filters f={f2} set={set} people={people} facets={facets} subs={finer} years={years} has={has} mv={mv} inr={inr} spendWhen={spend?.when} />
  return (
    <div className="mf-page rp">
      <div>
        <div className="rp-main">
          <div className="rp-stick">
          <div className="mf-card rp-bar">
            <button ref={btn} type="button" className="mf-btn rp-fb" aria-expanded={sheet} aria-haspopup="dialog" onClick={() => setSheet(!sheet)}><SlidersHorizontal size={16} />Filter{n > 0 && <em>{n}</em>}</button>
            <Tags tags={tags} set={set} />
            <div className="rp-dl"><button type="button" className="mf-btn pri" disabled={!shown.length || !!busy} onClick={() => make('pdf')}><FileText size={16} />{busy === 'pdf' ? 'Making…' : 'PDF'}</button><button type="button" className="mf-btn" disabled={!shown.length || !!busy} onClick={() => make('xlsx')}><FileSpreadsheet size={16} />{busy === 'xlsx' ? 'Making…' : 'Excel'}</button></div>
          </div>
          </div>
          {(noWho || !ticked.length || (noSrc && shown.length < ticked.length)) && <div className="mf-card oi-none"><LayoutGrid size={30} />{noWho ? <><b>No one is ticked</b><span>Tick at least one person under Family.</span></> : !ticked.length ? <><b>Tick what the report should show</b><span>Under Include: the net worth statement, investments, loans and more.</span></> : <><b>No investment is ticked</b><span>Tick at least one under Investments.</span></>}</div>}
          {[...new Map(shown.map((x) => (DETAIL.includes(x[0]) ? ['details', ['details', 'The details', Users]] : [x[0], x]))).values()].map(([k, l, I]) => { const Part = VIEW[k]; return <section key={k} className="rp-sec" aria-label={l}><Part r={r} f={f} set={set} mf={mf} stocks={stocks} txns={txns} S={SP} spend={spend} want={Object.fromEntries(DETAIL.map((x) => [x, shown.some(([y]) => y === x)]))} title={l} I={I} phone={phone} mv={mv} /></section> })}
        </div>
      </div>
      {!phone && sheet && <LeftPanel onClose={close}>{panel}</LeftPanel>}
      {phone && <Sheet open={sheet} onClose={() => setSheet(false)} title="What the report shows" footer={<div className="mf-page mf-sheet rp" style={{ paddingBottom: 0 }}><button type="button" className="mf-btn pri w-full justify-center" style={{ height: 46 }} onClick={() => setSheet(false)}>Show the report</button></div>}><div className="mf-page mf-sheet rp">{panel}</div></Sheet>}
    </div>
  )
}
