// Mutual Funds screens: home (all portfolios), one portfolio, one fund, and the fund house stops of a portfolio.
// Every screen: the summary, its own action strip, then its tabs. The open portfolio / fund lives in the URL
// (?p=…, ?p=…&f=…, ?fund=…), so the phone's Back and the app bar's arrow work as before.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileUp, FolderPlus, Scale, Target, TrendingDown, Ban, ArrowLeftRight, Pencil, Repeat, ChevronRight, MoreVertical, Trash2, PieChart, Briefcase, Layers, ChartColumn, ReceiptText, Activity } from 'lucide-react'
import { Screen, setPhoneBar, Sheet } from '../../../components/native'
import { useData } from '../../../context/DataContext'
import { MFTxns, SoldFunds } from './txns'
import { MFInsights, InsightPills } from './insights'
import { Summary, NavStat, BenchRow, Strip, Tabs, useUrlTab, ListTools, PickList, PortCard, FundCard, PortName, FundName, FName, Trio, Badge, StopSwitches, Tap, useFmt, pc, rate, sipText, TCOLS, COL, Below, SubScreen } from './ui'
import { KindButton, KindPicked, VsBars } from './kindUI'
import { pickedKind, kindParams } from './useFundExtras'
import { useMask } from '../../../context/MaskContext'
import { folioOf, maskFolio } from '../../../utils/folio'
import { sipLine } from '../../../utils/sipView'
import { splitHouse } from '../../../utils/fundLabel'
import { heldOverYear, parseD, isSell, MONTHS } from './model'

// Performance: the funds followed like one fund (a NAV that started at ₹10), against the index (navView.jsx)
const FundNav = lazy(() => import('./navView'))
const perfWait = <div className="mf-card mf-empty"><span>Working out the NAV…</span></div>
/** Open the Performance tab from the NAV in the summary card, and bring it into sight */
function openPerf(setT) {
  setT({ tab: 'perf', i: null, split: null })
  requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector('.mf-page .mf-tabbody')?.scrollIntoView({ behavior: 'smooth', block: 'start' })))
}

const fundText = (x) => `${x.name} ${x.full || ''} ${x.house || ''} ${x.cat || ''} ${x.kind ? `${x.kind.type} ${x.kind.sub}` : ''}`

/** The fund's own text for the search: name, full name, house, type */
function useFundTextOf(v) { return (x) => { const f = v.fundBy(x.code); return f ? fundText(f) : x.name } }

const PORT_TIP = 'What the same money, on the same dates, would have made with each fund\'s share in its own benchmark (the index AMFI sets for its category), added up as this portfolio is split. Funds without one, and the ones you sold, count as they are. Green: your portfolio did better. Red: the benchmarks did.'

// ── home: every portfolio ──
export function MFHome({ v, props, open }) {
  const navigate = useNavigate()
  const [sp, setT] = useUrlTab()
  // an old link to the NAV (Insights → NAV) opens Performance, where it is now
  const tab = sp.get('tab') === 'insights' && sp.get('i') === 'nav' ? 'perf' : ['funds', 'perf', 'insights', 'txns'].includes(sp.get('tab')) ? sp.get('tab') : 'portfolios'
  const setTab = (t) => setT({ tab: t === 'portfolios' ? null : t })
  const withFunds = v.ports.filter((q) => q.pos.length)
  useEffect(() => { setPhoneBar({ subtitle: `${v.funds.length} fund${v.funds.length === 1 ? '' : 's'} · ${withFunds.length} portfolio${withFunds.length === 1 ? '' : 's'}` }); return () => setPhoneBar(null) }, [v.funds.length, withFunds.length])
  const [pick, setPick] = useState(false)
  const drift = withFunds.reduce((s, q) => s + q.off.length, 0)
  const needT = withFunds.filter((q) => Math.round(q.tsum) !== 100).length
  const below = v.funds.filter((f) => f.below >= 5).length
  const imp = props.todo?.importDue
  const splitsDue = (props.todo?.missingCount || 0) + (props.todo?.staleCount || 0)
  const fT = useFundTextOf(v)
  const allTx = useMemo(() => (props.portfolioData || []).flatMap((p) => p.txns || []), [props.portfolioData])
  const [inl, setInl] = useState(false)   // the actions sit beside the tabs (laptop) instead of in the strip
  const allFunds = useMemo(() => v.funds.map((f) => ({ ...f, sortName: f.name, kind: v.x.kind(f.code), vs: v.x.vs(f.code) })), [v])
  const kindNow = pickedKind(allFunds, sp)
  const acts = [
    { icon: FileUp, label: 'Import', short: true, dot: imp?.due ? 'blue' : null, title: imp?.due ? 'New SIPs are in your CAMS statement, not in the app yet' : 'Import your CAMS statement', onClick: () => navigate('/import') },
    { icon: FolderPlus, label: 'New portfolio', short: true, onClick: () => props.setModal('addPortfolio') },
    { icon: Scale, label: 'Drifted', n: drift || '', tone: 'amb', title: 'Funds more than their portfolio\'s limit away from target', onClick: () => open({ v: 'rebal' }) },
    { icon: Target, label: 'Targets', n: needT || '', tone: 'amb', title: 'Portfolios whose targets do not add up to 100%', onClick: () => setPick(true) },
    { icon: TrendingDown, label: 'Below high', n: below || '', title: 'Funds 5% or more below their highest NAV', onClick: () => open({ v: 'below' }) },
    splitsDue > 0 && { icon: PieChart, label: 'Fund splits', n: splitsDue, tone: 'amb', title: 'Funds the open data does not cover yet, or splits you typed in that are old', onClick: () => setT({ tab: 'insights', i: 'asset', split: '1' }) },
  ]
  return (
    <div className="mf-page">
      <Summary o={v.tot} sip={v.tot.sip} nav={<NavStat onOpen={() => openPerf(setT)} />} bench={<BenchRow onOpen={() => openPerf(setT)} />} />
      {!inl && <Strip items={acts} />}
      <Tabs items={[['portfolios', 'Portfolios', v.ports.length, Briefcase], ['funds', 'Funds', v.funds.length, Layers], ['perf', 'Performance', null, Activity], ['insights', 'Insights', null, ChartColumn], ['txns', 'Transactions', null, ReceiptText]]} cur={tab}
        onPick={setTab} sub={tab === 'insights' ? <InsightPills level="mf" /> : null} subKey={sp.get('i')} actions={acts} onInline={setInl} />
      <div className="mf-tabbody">
      {tab === 'perf' ? <Suspense fallback={perfWait}><FundNav o={v.tot} /></Suspense>
        : tab === 'insights' ? <MFInsights v={v} props={props} level="mf" txns={allTx} value={v.tot.value} />
        : tab === 'txns' ? <MFTxns raw={allTx} v={v} props={props} open={open} scope="mf" /> : tab === 'portfolios' ? (
        <>
          <ListTools key="ports" group="ports" items={v.ports.map((q) => ({ ...q, sortName: props.dn(q.name), vs: v.x.port(q) }))} sorts={['value', 'invested', 'profit', 'profitPct', 'xirr', 'cagr', 'ahead', 'name']}
            ph="Search portfolio, person or fund" noun={['portfolio', 'portfolios']}
            text={(q) => `${props.dn(q.name)} ${props.mv(q.owner, 'name')} ${q.platform} ${q.pos.map(fT).join(' ')}`}
            render={(q, terms) => <PortCard key={q.id} q={q} terms={terms} name={props.dn(q.name)} owner={props.mv(q.owner, 'name')} fundText={fT} onOpen={() => open({ p: q.id })} />}
            table={{ key: (q) => q.id, open: (q) => open({ p: q.id }), cols: [...TCOLS, COL.bench], benchTip: PORT_TIP, name: (q, terms) => <PortName q={q} terms={terms} name={props.dn(q.name)} owner={props.mv(q.owner, 'name')} fundText={fT} /> }}
            empty={<div className="mf-card mf-empty"><span>No portfolios yet. Import your CAMS statement or create one.</span><button type="button" className="mf-btn pri" onClick={() => navigate('/import')}><FileUp size={16} />Import CAMS statement</button></div>} />
          {v.closed.length > 0 && <Closed v={v} props={props} open={open} />}
        </>
      ) : (
        <>
          <ListTools key="funds" group="funds" items={allFunds} sorts={['value', 'invested', 'profit', 'profitPct', 'xirr', 'cagr', 'ahead', 'below', 'name']}
            filter={{ keep: kindNow.keep, button: <KindButton items={allFunds} cur={kindNow} onPick={(k) => setT(kindParams(k))} />, node: <KindPicked items={allFunds} cur={kindNow} group={v.x.group} onPick={(k) => setT(kindParams(k))} /> }}
            ph="Search fund, fund house or portfolio" noun={['fund', 'funds']}
            text={(f) => `${fundText(f)} ${f.pos.map((x) => `${props.dn(v.portBy(x.pid)?.name || '')} ${props.mv(v.portBy(x.pid)?.owner || '', 'name')}`).join(' ')}`}
            render={(f, terms) => <FundCard key={f.code} f={f} terms={terms} onOpen={() => (f.pos.length > 1 ? open({ fund: f.code }) : open({ p: f.pos[0].pid, f: f.pos[0].code }))} />}
            table={{ key: (f) => f.code, open: (f) => (f.pos.length > 1 ? open({ fund: f.code }) : open({ p: f.pos[0].pid, f: f.pos[0].code })), cols: [...TCOLS, COL.bench, COL.below], name: (f, terms) => <FundName f={f} terms={terms} /> }} />
          {v.funds.some((f) => f.pos.length > 1) && <p className="mf-note">A fund in more than one portfolio shows once here; open it to see each portfolio.</p>}
          <SoldFunds v={v} props={props} open={open} />
        </>
      )}
      </div>
      <PickList open={pick} onClose={() => setPick(false)} title="Set targets for" items={withFunds.map((q) => {
        const t = Math.round(q.tsum)
        return { key: q.id, icon: Target, label: props.dn(q.name), onClick: () => open({ p: q.id, v: 'targets' }),
          right: <small className={!q.tsum || t !== 100 ? 'amb' : 'up'}>{!q.tsum ? 'Not set' : t !== 100 ? `${t}% set` : '100%'}</small> }
      })} />
    </div>
  )
}

/** Portfolios where everything is sold: kept for their history and the profit they booked */
function Closed({ v, props, open }) {
  const { inr } = useFmt()
  const { mfTransactions } = useData()
  return (
    <details className="mf-closed">
      <summary>Closed portfolios <em>{v.closed.length}</em></summary>
      <div className="mf-card mf-list">
        {v.closed.map((p) => {
          const ts = (mfTransactions || []).filter((t) => t.portfolioId === p.portfolioId).map((t) => parseD(t.date)).filter(Boolean).sort((a, b) => a - b)
          const span = ts.length ? `${MONTHS[ts[0].getMonth()]} ${ts[0].getFullYear()} – ${MONTHS[ts[ts.length - 1].getMonth()]} ${ts[ts.length - 1].getFullYear()} · ${ts.length} transactions` : 'No transactions'
          const real = Number(p.realizedPL) || 0
          return (
            <Tap key={p.portfolioId} className="mf-row" onClick={() => open({ p: p.portfolioId })}>
              <span className="nm"><b>{props.dn(p.portfolioName)}</b><small className="n">{span}</small></span>
              <span className="vl n">{ts.length ? <><b className={real >= 0 ? 'up' : 'down'}>{inr(real, 1)}</b><small className="mut">realised</small></> : <small className="dim">Empty</small>}</span>
            </Tap>
          )
        })}
      </div>
      <p className="mf-note">Closed portfolios keep their history: open one for the profit it booked and its transactions.</p>
    </details>
  )
}

// ── one portfolio ──
export function MFPortfolio({ q, v, props, open, back, toList }) {
  const [sp, setT] = useUrlTab()
  const tab = ['perf', 'insights', 'txns'].includes(sp.get('tab')) ? sp.get('tab') : 'funds'
  const setTab = (t) => setT({ tab: t === 'funds' ? null : t })
  const name = props.dn(q.name), owner = props.mv(q.owner, 'name')
  const tset = Math.round(q.tsum), tOff = q.tsum && tset !== 100
  const stops = q.pos.filter((x) => x.sipStop || x.lsStop)
  const nBelow = q.pos.filter((x) => x.below >= 5).length
  const goals = (props.goalLinks?.[q.id] || [])
  const right = useMemo(() => (
    <button type="button" onClick={() => props.setModal({ editPortfolio: q.p })} aria-label="Edit portfolio" title="Edit portfolio"
      className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-white/5"><Pencil size={17} /></button>
  ), [q.p])   // eslint-disable-line react-hooks/exhaustive-deps
  const funds = q.pos.map((x) => ({ ...x, full: v.fundBy(x.code)?.full, house: v.fundBy(x.code)?.house, cat: v.fundBy(x.code)?.cat, kind: v.x.kind(x.code), vs: v.x.vs(x.code, q.id), sortName: x.name, gap: q.tsum ? Math.abs(x.now - x.target) : null, tsum: q.tsum, isOff: q.off.includes(x) }))
  const kindNow = pickedKind(funds, sp)
  const [plan, setPlan] = useState(null)   // a planned fund picked from the list
  const { inr: inrP } = useFmt()
  const goalChips = goals.length ? goals.map((g) => (
    <button key={g.goal.goalId} type="button" className="mf-chip" onClick={() => props.navigate(`/goals/plan/${encodeURIComponent(g.goal.goalId)}`)}><Target size={12} />{props.mt(g.goal.goalName)}{g.pct < 100 ? ` · ${Math.round(g.pct)}%` : ''}</button>
  )) : null
  const [inl, setInl] = useState(false)   // the actions sit beside the tabs (laptop) instead of in the strip
  const acts = [
    { icon: Scale, label: 'Drifted', n: q.tsum ? q.off.length || '' : '', tone: 'amb', title: q.tsum ? `${q.off.length} of ${q.pos.length} funds off target` : 'Set targets first', onClick: () => open({ p: q.id, v: 'rebal' }) },
    { icon: Target, label: 'Targets', n: q.tsum ? `${tset}%` : '', tone: tOff || !q.tsum ? 'amb' : '', title: !q.tsum ? 'Not set yet' : tOff ? `Add up to ${tset}%` : 'Add up to 100%', onClick: () => open({ p: q.id, v: 'targets' }) },
    { icon: TrendingDown, label: 'Below high', n: nBelow || '', title: 'Funds 5% or more below their highest NAV', onClick: () => open({ p: q.id, v: 'below' }) },
    { icon: Ban, label: 'Fund house stops', n: stops.length || '', tone: 'amb', title: 'Funds whose fund house has stopped new SIPs or lump sums', onClick: () => open({ p: q.id, v: 'stops' }) },
    { icon: ArrowLeftRight, label: 'Move funds', short: true, title: 'Move funds to another portfolio (nothing is sold)', onClick: () => props.setModal({ moveFunds: q.id }) },
  ]
  return (
    <Screen k={q.id} title={name} subtitle={[owner, q.platform].filter(Boolean).join(' · ')} onBack={back} right={right}>
      <div className="mf-page">
        <Summary o={q} sip={q.sip} chips={goalChips} nav={q.pos.length || q.p.txns?.length ? <NavStat pid={q.id} onOpen={() => openPerf(setT)} /> : null}
          bench={q.pos.length || q.p.txns?.length ? <BenchRow pid={q.id} onOpen={() => openPerf(setT)} /> : null} />
        {q.pos.length > 0 && !inl && <Strip items={acts} />}
        <Tabs items={[['ports', 'Portfolios', v.ports.length, Briefcase], ['funds', 'Funds', q.pos.length, Layers], ['perf', 'Performance', null, Activity], ['insights', 'Insights', null, ChartColumn], ['txns', 'Transactions', null, ReceiptText]]} cur={tab}
          onPick={(t) => (t === 'ports' ? toList() : setTab(t))} sub={tab === 'insights' ? <InsightPills level="p" /> : null} subKey={sp.get('i')} actions={q.pos.length ? acts : null} onInline={setInl} />
        <div className="mf-tabbody">
        {tab === 'perf' ? <Suspense fallback={perfWait}><FundNav pid={q.id} o={q} /></Suspense>
          : tab === 'insights' ? <MFInsights v={v} props={props} level="p" pid={q.id} txns={q.p.txns} value={q.value} />
          : tab === 'txns' ? <MFTxns raw={q.p.txns} v={v} props={props} open={open} scope="p" /> : q.pos.length ? (
          <ListTools key={'pf' + q.id + sp.get('p')} group="pfunds" items={funds} sorts={['value', 'invested', 'profit', 'profitPct', 'xirr', 'cagr', 'ahead', ...(q.tsum ? ['gap'] : []), 'below', 'name']}
            filter={{ keep: kindNow.keep, button: <KindButton items={funds} cur={kindNow} onPick={(k) => setT(kindParams(k))} />, node: <KindPicked items={funds} cur={kindNow} group={v.x.group} onPick={(k) => setT(kindParams(k))} /> }}
            ph="Search fund in this portfolio" noun={['fund', 'funds']} text={(x) => fundText(x)}
            render={(x, terms) => <FundCard key={x.key} f={v.fundBy(x.code)} x={x} terms={terms} onOpen={() => open({ p: q.id, f: x.code })} />}
            table={{ key: (x) => x.key, open: (x) => open({ p: q.id, f: x.code }), cols: [...TCOLS, COL.bench, COL.gap, COL.below], name: (x, terms) => <FundName f={v.fundBy(x.code)} terms={terms} kind={x.kind} /> }} />
        ) : (
          <div className="mf-card mf-empty"><span>No funds in this portfolio yet. They come in with your CAMS import, or move them here from another portfolio.</span>
            <button type="button" className="mf-btn pri" onClick={() => props.navigate('/import')}><FileUp size={16} />Import CAMS statement</button></div>
        )}
        {tab === 'funds' && q.planned.length > 0 && (
          <div className="mf-sec">
            <div className="mf-sech"><h3>Planned</h3><span>{q.planned.length} with a target, not bought yet</span></div>
            <div className="mf-card mf-list">
              {q.planned.map((y) => (
                <Tap key={y.key} className="mf-row" onClick={() => setPlan(y)}>
                  <span className="nm"><FName x={y} dense /><small className="n">{[splitHouse(y.h.fundName).house, y.target ? `target ${pc(y.target, 0)}${q.value > 0 ? ` = ${inrP(q.value * y.target / 100)} of this portfolio today` : ''}` : 'no target'].filter(Boolean).join(' · ')}</small></span>
                  <span className="vl"><span className="mf-chip c-violet">Planned</span></span>
                </Tap>
              ))}
            </div>
          </div>
        )}
        </div>
      </div>
      <PickList open={!!plan} onClose={() => setPlan(null)} title={plan ? `${plan.base} · planned` : ''} items={plan ? [
        { key: 't', icon: Target, label: 'Change targets', onClick: () => open({ p: q.id, v: 'targets' }) },
        { key: 'd', icon: Trash2, label: 'Take it out of this portfolio', danger: true, onClick: () => props.onDeleteFund(q.id, plan.h.schemeCode || plan.code, plan.h.fundName) },
      ] : []} />
    </Screen>
  )
}

// ── one fund (in one portfolio, or across all of them) ──
export function MFFund({ f, pid, v, props, open, swap = open, toPortfolio = (p) => open({ p }), back }) {
  const { inr } = useFmt()
  const { mfTransactions } = useData()
  const [sp, setT] = useUrlTab()
  const tab = sp.get('tab') === 'txns' ? 'txns' : 'insights'
  const setTab = (t) => setT({ tab: t === 'insights' ? null : t })
  const [stopOpen, setStopOpen] = useState(false)
  const [pick, setPick] = useState(null)
  const pos = pid ? f.pos.filter((x) => x.pid === pid) : f.pos
  const one = pos.length === 1 ? pos[0] : null
  const o = one ? { ...one, why: one.why } : f
  const sS = f.pos.some((x) => x.sipStop), sL = f.pos.some((x) => x.lsStop)
  const txns = useMemo(() => (mfTransactions || []).filter((t) => String(t.fundCode) === f.code && pos.some((x) => x.pid === t.portfolioId))
    .map((t) => ({ ...t, d: parseD(t.date) })).sort((a, b) => (b.d || 0) - (a.d || 0)), [mfTransactions, f.code, pid])   // eslint-disable-line react-hooks/exhaustive-deps
  const units = pos.reduce((s, x) => s + x.units, 0), cost = pos.reduce((s, x) => s + x.cost, 0), value = pos.reduce((s, x) => s + x.value, 0)
  const avgNav = units > 0 ? cost / units : 0, nav = f.nav, high = f.ath || (f.below < 100 ? nav / (1 - f.below / 100) : nav)
  const held = useMemo(() => heldOverYear(txns), [txns])
  const pname = (id) => props.dn(v.portBy(id)?.name || '')
  const since = f.since ? new Date(f.since) : null
  const sipPos = pos.find((x) => x.sip?.running)
  const lastSip = sipPos ? txns.find((t) => t.portfolioId === sipPos.pid && !isSell(t) && /SIP/i.test(String(t.transactionType || ''))) : null
  const toggle = (kind) => { const h = (pos[0] || f.pos[0]).h; if (kind === 'sip') props.onToggleSip(h); else props.onToggleLump(h) }
  const { masked } = useMask()
  const kind = v.x.kind(f.code), vs = v.x.vs(f.code, pid || (one ? one.pid : null))   // its type, and the same money in its index
  const folio = one ? folioOf(txns) : null
  const sip = sipLine(v.sips, pos.map((x) => `${x.pid}::${x.code}`))
  // ⋯ in the app bar: delete the fund from this portfolio (it asks first)
  const right = useMemo(() => (one ? (
    <button type="button" onClick={() => setPick('more')} aria-label="More" title="More"
      className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-white/5"><MoreVertical size={18} /></button>
  ) : null), [one?.key])   // eslint-disable-line react-hooks/exhaustive-deps
  const head = (
    <div className="mf-card mf-fh">
      {/* the fund's name is the page's title already: here only what kind of fund it is and since when */}
      <div className="mf-fht" title={f.name}><Badge house={f.house} name={f.full} /><span style={{ minWidth: 0 }}>
        <small>{[kind.known ? kind.type : '', kind.sub || (kind.type === f.cat ? '' : f.cat), f.tag, since ? `held since ${MONTHS[since.getMonth()]} ${since.getFullYear()}` : ''].filter(Boolean).join(' · ')}</small></span></div>
      {(f.source === 'api' || f.pos.length > 1) && (
        <div className="mf-chips">
          {f.source === 'api' && f.asOf && <span className="mf-chip c-up" title="From the fund house's monthly portfolio disclosure">● Portfolio as of {MONTHS[(+f.asOf.slice(5, 7) || 1) - 1]} {f.asOf.slice(0, 4)}{f.house ? ` · ${f.house}` : ''}</span>}
          {f.pos.length > 1 && (
            <>
              <button type="button" className={`mf-chip${pid ? '' : ' c-up'}`} onClick={() => swap({ fund: f.code })}>All {f.pos.length} portfolios · {inr(f.value)}</button>
              {f.pos.map((x) => <button key={x.pid} type="button" className={`mf-chip${x.pid === pid ? ' c-up' : ''}`} onClick={() => swap({ p: x.pid, f: x.code })}>{pname(x.pid)} · {inr(x.value)}</button>)}
            </>
          )}
        </div>
      )}
    </div>
  )
  // off target the way the portfolio counts it (Drifted): further from the target than its limit, or held at a 0% target
  const tsumOf = (x) => v.portBy(x.pid)?.tsum || 0
  const tOffOf = (x) => !!v.portBy(x.pid)?.off.some((y) => y.key === x.key)
  const gain = avgNav > 0 ? ((nav - avgNav) / avgNav) * 100 : 0
  const lo = Math.min(avgNav || nav, nav) * 0.9, hi = Math.max(high, nav) * 1.02, X = (val) => (hi > lo ? ((val - lo) / (hi - lo)) * 100 : 50)
  const navDate = parseD(one?.navDate || pos[0]?.navDate)
  const [today] = useState(() => Date.now())
  const navOld = !!navDate && (today - navDate.getTime()) / 864e5 > 4   // weekends and holidays have no new NAV
  const [inl, setInl] = useState(false)   // the actions sit beside the tabs (laptop) instead of in the strip
  const stopped = [sS && 'SIPs', sL && 'lump sums'].filter(Boolean).join(' & ')
  const acts = [
    one ? { icon: Target, label: `Target · now ${pc(one.now, 0)}`, n: tsumOf(one) ? pc(one.target || 0, 0) : 'Set', tone: tOffOf(one) || !tsumOf(one) ? 'amb' : '',
      inline: tsumOf(one) ? `Target ${pc(one.target || 0, 0)} · now ${pc(one.now, 0)}` : `Set a target · now ${pc(one.now, 0)}`, onClick: () => open({ p: one.pid, f: one.code, v: 'targets' }) }
      : { icon: Target, label: 'Targets', n: pos.filter(tOffOf).length || '', tone: 'amb', onClick: () => setPick('tgt') },
    { icon: Ban, label: stopped ? `Fund house stopped ${stopped}` : 'Fund house stops', inline: stopped ? `Stopped ${stopped}` : null, dot: stopped ? 'amb' : null, onClick: () => setStopOpen(true) },
    { icon: ArrowLeftRight, label: 'Move to portfolio', short: true, onClick: () => (one ? props.setModal({ moveFunds: one.pid }) : setPick('move')) },
  ]
  return (
    <Screen k={'f' + f.code + (pid || '')} title={f.base} subtitle={pid ? `In ${pname(pid)}` : `In ${f.pos.length > 1 ? `all ${f.pos.length} portfolios` : pname(f.pos[0]?.pid)}`} onBack={back} right={right}>
      <div className="mf-page">
        {head}
        <div className="mf-fgrid">
        <div className="mf-fcol">
        <Summary o={{ ...o, value, cost, moneyIn: pos.reduce((s, x) => s + x.moneyIn, 0), realised: pos.reduce((s, x) => s + x.realised, 0) }} sip={sip} bench={vs && o.xirr != null ? <VsBars vs={vs} own={o.xirr} /> : kind.why ? <div className="mf-vsb"><p>{kind.why}</p></div> : null} />
        {!inl && <Strip items={acts} />}
        </div>
        <div className="mf-card mf-navc">
          <div className="mf-sech" style={{ margin: '0 0 12px' }}><h3>Units and NAV</h3><span className="n">{units.toLocaleString('en-IN', { maximumFractionDigits: 3 })} units</span></div>
          <div className="mf-nbar">
            <i style={{ left: `${Math.min(X(avgNav), X(nav))}%`, width: `${Math.abs(X(nav) - X(avgNav))}%`, background: gain >= 0 ? 'var(--mf-up)' : 'var(--mf-down)' }} />
            <u style={{ left: `${X(avgNav)}%`, background: 'var(--mf-violet)' }} /><u style={{ left: `${X(high)}%`, background: 'var(--text-primary)' }} />
            <u className="now" style={{ left: `${X(nav)}%`, background: gain >= 0 ? 'var(--mf-up)' : 'var(--mf-down)' }} />
          </div>
          <div className="mf-nlab n">
            <div><span><i style={{ background: 'var(--mf-violet)' }} />Your avg cost</span><b>₹{avgNav.toFixed(2)}</b></div>
            <div><span><i style={{ background: gain >= 0 ? 'var(--mf-up)' : 'var(--mf-down)' }} />NAV</span><b className={gain >= 0 ? 'up' : 'down'}>₹{nav.toFixed(4)}</b>
              <small className={navOld ? 'amb' : 'mut'} title={navOld ? 'Not updated for a few days: Settings → Refresh Market Data' : 'The date of this NAV'}>{navDate ? `on ${navDate.getDate()} ${MONTHS[navDate.getMonth()]} ${navDate.getFullYear()}` : 'date not known'}</small></div>
            <div><span><i style={{ background: 'var(--text-primary)' }} />All-time high</span><b>₹{high.toFixed(2)}</b><small className={f.below >= 5 ? 'amb' : 'dim'}>{f.below < 0.5 ? 'At its high' : `${pc(f.below)} below`}</small></div>
          </div>
          {(held || folio) && (
            <div className="mf-held n">
              {held && <span title="Counted first in, first out. Equity funds held over a year are taxed as long term when sold.">Held over a year <b>{inr(held.share * value)}</b></span>}
              {held && <span>Under a year <b>{inr((1 - held.share) * value)}</b></span>}
              {folio && <span>Folio <b>{masked ? maskFolio(folio) : folio}</b></span>}
            </div>
          )}
        </div>
        </div>
        {!one && (
          <div className="mf-sec">
            <div className="mf-sech"><h3>In your portfolios</h3></div>
            <div className="mf-card mf-list">
              {pos.map((x) => (
                <Tap key={x.pid} className="mf-cr" onClick={() => toPortfolio(x.pid)}>
                  <span style={{ minWidth: 0 }}><b>{pname(x.pid)}</b><small className="n">{inr(x.value)} · XIRR {rate(x.xirr) == null ? 'too new' : pc(rate(x.xirr))} · {tsumOf(x) ? `${pc(x.now, 0)} now · target ${pc(x.target || 0, 0)}` : `${pc(x.now, 0)} of portfolio · no targets set`}{x.sip?.running ? ` · ${sipText(x.sip, inr)}` : ''}</small></span>
                  <ChevronRight size={16} />
                  <div style={{ gridColumn: '1 / -1' }}><Trio o={x} sm /></div>
                </Tap>
              ))}
            </div>
          </div>
        )}
        <Tabs items={[['insights', 'Insights', null, ChartColumn], ['txns', 'Transactions', txns.length, ReceiptText]]} cur={tab}
          onPick={setTab} sub={tab === 'insights' ? <InsightPills level="f" /> : null} subKey={sp.get('i')} actions={acts} onInline={setInl} />
        <div className="mf-tabbody">{tab === 'txns' ? <MFTxns raw={txns} v={v} props={props} open={open} scope="f" /> : <MFInsights v={v} props={props} level="f" code={f.code} pid={pid} txns={txns} value={value} />}</div>
      </div>
      <Sheet open={stopOpen} onClose={() => setStopOpen(false)} title="Stopped by fund house">
        <div className="mf-page mf-sheet">
          <p className="mf-note" style={{ margin: '0 2px 4px' }}>Mark it only when {f.house || 'the fund house'} stops taking new money in {f.base}. Plans then skip it.{f.pos.length > 1 ? ` Applies in all ${f.pos.length} portfolios.` : ''}</p>
          <StopSwitches sipStop={sS} lsStop={sL} onSip={() => toggle('sip')} onLump={() => toggle('ls')} />
          {sipPos && <p className={`mf-cams${sS ? ' amb' : ''}`} style={{ marginTop: 4 }}><Repeat size={14} /><span>CAMS: your {sipText(sipPos.sip, inr)} is still going in{lastSip?.d ? `, last on ${lastSip.d.getDate()} ${MONTHS[lastSip.d.getMonth()]}` : ''}.{sS ? ' Often only new SIPs are stopped and running ones carry on.' : ''}</span></p>}
        </div>
      </Sheet>
      <PickList open={pick === 'more'} onClose={() => setPick(null)} title={f.base} items={one ? [
        { key: 'del', icon: Trash2, label: `Delete it from ${pname(one.pid)}`, danger: true, onClick: () => props.onDeleteFund(one.pid, one.h.schemeCode || one.code, one.h.fundName) },
      ] : []} />
      <PickList open={!!pick && pick !== 'more'} onClose={() => setPick(null)} title={pick === 'move' ? 'Move from which portfolio?' : `Targets for ${f.base}`}
        items={pos.map((x) => ({ key: x.pid, icon: pick === 'move' ? ArrowLeftRight : Target, label: pname(x.pid),
          onClick: () => (pick === 'move' ? props.setModal({ moveFunds: x.pid }) : open(pid ? { p: x.pid, f: x.code, v: 'targets' } : { fund: f.code, p: x.pid, v: 'targets' })),
          right: pick === 'move' ? <small className="mut">{inr(x.value)}</small> : tsumOf(x) ? <small className={tOffOf(x) ? 'amb' : 'up'}>{pc(x.now, 0)} → {pc(x.target || 0, 0)}</small> : <small className="amb">Not set</small> }))} />
    </Screen>
  )
}

// ── below high: each fund's NAV against the highest NAV it has had (information, not a buy or sell call) ──
export function MFBelow({ q, v, props, open, back }) {
  // each fund once: every fund at home, the portfolio's own funds in a portfolio
  const rows = (q ? q.pos.map((x) => ({ key: x.key, x, f: v.fundBy(x.code), nav: x.nav, ath: x.ath, below: x.below, go: () => open({ p: q.id, f: x.code }) }))
    : v.funds.map((f) => ({ key: f.code, x: f, f, nav: f.nav, ath: f.ath, below: f.below, go: () => (f.pos.length > 1 ? open({ fund: f.code }) : open({ p: f.pos[0].pid, f: f.pos[0].code })) })))
    .filter((r) => r.ath > 0 && r.nav > 0).sort((a, b) => b.below - a.below)
  const far = rows.filter((r) => r.below >= 5), near = rows.filter((r) => r.below < 5)
  const nav = (n) => `₹${Number(n).toFixed(2)}`
  const nf = (n) => `${n} fund${n === 1 ? '' : 's'}`
  const row = (r) => (
    <Tap key={r.key} className="mf-bhr" onClick={r.go} title={r.x.name}>
      <span className="nm"><Badge house={r.f?.house} name={r.f?.full} /><span className="t"><FName x={r.x} dense /><small className="n">NAV {nav(r.nav)} · high {nav(r.ath)}</small></span></span>
      <span className="c n">{nav(r.nav)}</span><span className="c n">{nav(r.ath)}</span>
      <span className="b n"><Below v={r.below} /></span>
    </Tap>
  )
  const group = (title, rs) => rs.length > 0 && <div className="mf-bhg"><b>{title}</b><span className="n">{nf(rs.length)}</span></div>
  // one list, the funds furthest below first: on a laptop a table across the page (fund, NAV, all-time high, how far below)
  return (
    <SubScreen width={900} title="Below high" subtitle={q ? props.dn(q.name) : `${nf(far.length)} 5% or more below`} onBack={back}>
      <div className="mf-page">
        {rows.length ? (
          <div className="mf-card mf-list mf-bht" style={{ marginTop: 4 }}>
            <div className="mf-bhr h" aria-hidden="true"><span>Fund</span><span>NAV</span><span>All-time high</span><span>Below high</span></div>
            {group('5% or more below', far)}{far.map(row)}
            {group('Near the high', near)}{near.map(row)}
          </div>
        ) : <div className="mf-card mf-msg" style={{ marginTop: 4 }}><TrendingDown size={20} /><span>No NAV highs yet. They come with the next NAV update.</span></div>}
        <p className="mf-note">How far each fund's NAV is under the highest NAV it has had. 10% or more below is a big dip. This is information, not a buy or sell call.</p>
      </div>
    </SubScreen>
  )
}

// ── the funds of a portfolio whose fund house has stopped new SIPs or lump sums ──
export function MFStops({ q, v, props, back }) {
  const { inr } = useFmt()
  const { mfTransactions } = useData()
  const pname = (id) => props.dn(v.portBy(id)?.name || '')
  return (
    <SubScreen width={760} title="Stopped by fund house" subtitle={props.dn(q.name)} onBack={back}>
      <div className="mf-page mf-narrow">
        <div className="mf-card mf-info"><b>Only for limits the fund house sets</b>
          <p>Sometimes a fund house stops taking new SIPs or lump sums in a fund, mostly funds that invest abroad. It says so on its website. Mark it here and the rebalance, SIP and goal plans skip that fund. Clear it when the fund house opens it again.</p></div>
        <div className="mf-card mf-list" style={{ marginTop: 12 }}>
          {q.pos.map((x) => {
            const f = v.fundBy(x.code), others = (f?.pos || []).filter((y) => y.pid !== q.id)
            const last = x.sip?.running ? (mfTransactions || []).filter((t) => t.portfolioId === q.id && String(t.fundCode) === x.code && !isSell(t) && /SIP/i.test(String(t.transactionType || '')))
              .map((t) => parseD(t.date)).filter(Boolean).sort((a, b) => b - a)[0] : null
            return (
              <div key={x.key} className="mf-srow">
                <Badge house={f?.house} name={f?.full} />
                <span className="mf-tn"><FName x={x} dense /><small>{[f?.cat, inr(x.value)].filter(Boolean).join(' · ')}</small></span>
                <div className="mf-stg"><span>Fund house has stopped</span>
                  <button type="button" className={`mf-tchip${x.sipStop ? ' on' : ''}`} aria-pressed={x.sipStop} onClick={() => props.onToggleSip(x.h)}>✓ New SIPs</button>
                  <button type="button" className={`mf-tchip${x.lsStop ? ' on' : ''}`} aria-pressed={x.lsStop} onClick={() => props.onToggleLump(x.h)}>✓ Lump sums</button>
                </div>
                {x.sip?.running && <p className={`mf-cams${x.sipStop ? ' amb' : ''}`}><Repeat size={14} /><span>CAMS: your {sipText(x.sip, inr)} is still going in{last ? `, last on ${last.getDate()} ${MONTHS[last.getMonth()]}` : ''}.{x.sipStop ? ' Often only new SIPs are stopped and running ones carry on.' : ''}</span></p>}
                {others.length > 0 && <p className="mf-also">Also marks it in {others.map((y) => pname(y.pid)).join(', ')}.</p>}
              </div>
            )
          })}
        </div>
        <p className="mf-note">This doesn't start or stop anything at the fund house or CAMS. To stop your own SIP, cancel it with the fund house, MF Central or your broker.</p>
      </div>
    </SubScreen>
  )
}
