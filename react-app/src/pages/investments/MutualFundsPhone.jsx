// Mutual Funds on phones, built with Ionic components (Material look, Capital Friends colours, Groww-style layout).
// Same data and the same dialogs as the desktop page (MutualFundsPage passes everything in); only the layout differs.
// The open portfolio / fund lives in the URL (?p=…&f=…), so the phone's Back button and swipe-back work.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams, useNavigate, useLocation } from 'react-router-dom'
import {
  IonCard, IonCardContent, IonLabel, IonSegment, IonSegmentButton, IonList, IonItem, IonButton,
  IonActionSheet, IonPopover, IonContent, IonModal, IonListHeader, IonToggle, IonRippleEffect,
} from '@ionic/react'
import { useMask } from '../../context/MaskContext'
import '../../phone/ionic-setup'
import { FolderPlus, ReceiptText, ArrowLeftRight, Pencil, Layers, Briefcase } from 'lucide-react'
import { TxnRow, SummaryCard, ActionStrip, ImportBanner, SectionTitle, PortfolioCard, FundCard, Card, Tile, C, pct1, rateTxt, LaptopTable, RateTd, MoneyPl, ValuePct, FundTile } from './mfPhoneUI'
import { ChevronDown } from 'lucide-react'
import { FileUp, Plus, MoreVertical, Repeat2, TrendingDown, Scale, Target, ChevronRight, ArrowDownLeft, ArrowUpRight, Lock, Trash2, X, List as ListIcon, Eye, EyeOff, LineChart, PieChart } from 'lucide-react'
import { formatINR, splitFundName } from '../../data/familyData'
import { useData } from '../../context/DataContext'
import { buildFundsModel } from '../../utils/fundsDashboard'
import { isBuyOpportunity } from '../../utils/buyOpportunities'
import FundSearchInput from '../../components/forms/FundSearchInput'
import { useToast } from '../../context/ToastContext'
import { planSIP, planLumpsum, planBuySell } from '../../utils/rebalancePlan'
import { detectSips } from '../../utils/sipDetect'

/** XIRR / CAGR of each holding (one fund in one portfolio), from its own transactions: { 'PFL::code': position } */
function usePositionReturns(funds) {
  const { mfPortfolios, mfTransactions } = useData()
  return useMemo(() => {
    const out = {}
    try {
      const m = buildFundsModel({ portfolios: mfPortfolios || [], holdings: funds || [], transactions: mfTransactions || [], withBreakdown: false })
      for (const f of m.funds || []) for (const p of f.positions || []) out[`${p.portfolioId}::${f.schemeCode}`] = p
    } catch { /* returns are extra: the list works without them */ }
    return out
  }, [funds, mfPortfolios, mfTransactions])
}
/** SIPs read from the imported statement (amount, how often, per month), keyed like posKey. */
function useSips() {
  const { mfTransactions } = useData()
  return useMemo(() => detectSips(mfTransactions || []), [mfTransactions])
}
import { sipLine, fundSipLine, posKey } from '../../utils/sipView'
import { folioOf, maskFolio } from '../../utils/folio'
import JourneyChartLW from '../../components/JourneyChart'
import { Screen, FadeIn, setPhoneBar, useIsPhone } from '../../components/native'
import { Lead, FundLead } from '../../phone/LeadIcon'
import { FundBreakdownPanel } from '../../components/MFTodo'
import { MFPhoneTabs } from '../../components/MFTabs'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export default function MutualFundsPhone(props) {
  const { portfolioData, enrichedHoldings, setSelectedPortfolioId, selectedPortfolioId } = props
  const [sp, setSp] = useSearchParams()
  const navigate = useNavigate()
  const pid = sp.get('p'), fkey = sp.get('f')
  useEffect(() => { setSelectedPortfolioId(pid || 'all') }, [pid, setSelectedPortfolioId])
  const location = useLocation()
  // Back goes one level up: fund (or its chart) → its portfolio → all portfolios. When we opened the screen
  // ourselves the previous page is that parent, so the phone's own Back and this arrow do the same thing.
  const back = () => {
    if (location.state?.cfFrom != null) return navigate(-1)
    const v = sp.get('v')
    const up = v && fkey ? { p: pid, f: fkey } : (fkey || v) && pid ? { p: pid } : {}
    setSp(up, { replace: true })
  }
  const open = (q) => setSp(q, { state: { cfFrom: sp.toString() } })
  const portfolio = pid ? portfolioData.find((p) => p.portfolioId === pid) : null
  const ready = (pid || 'all') === selectedPortfolioId
  const fund = fkey && ready ? enrichedHoldings.find((h) => h._key === fkey) : null
  const view = sp.get('v')
  if (view === 'growth' && ready) {
    if (fkey && fund) { const tx = props.allFilteredTxns.filter((t) => String(t.fundCode) === String(fund.schemeCode || fund.fundCode) && t.portfolioId === fund.portfolioId); const jj = props.journeyOf(tx, fund.currentValue); return <GrowthScreen title={splitFundName(fund.fundName).main} back={back} data={jj.data} txns={jj.vt} stats={{ current: fund.currentValue, totalPL: fund.pl, totalPLPct: fund.plPct }} /> }
    if (!fkey) return <GrowthScreen title={portfolio ? props.dn(portfolio.portfolioName) : 'All mutual funds'} back={back} data={props.insights?.timeline} txns={props.insights?.valueTxns} breakdown={props.breakdown} stats={props.stats} fundsForDetails={portfolio ? props.pfFunds : props.bdFunds} />
  }
  if (fkey && fund && view !== 'growth') return <FundScreen key={fkey} {...props} open={open} h={fund} portfolio={portfolio} back={back} openGrowth={() => open({ p: fund.portfolioId, f: fkey, v: 'growth' })} />
  if (pid && portfolio && ready && !fkey && !view) return <PortfolioScreen key={pid} {...props} p={portfolio} back={back} open={open} />
  if (view === 'targets' && ready && !fkey && portfolio) return <TargetsScreen p={portfolio} back={back} dn={props.dn} />
  if (view === 'rebal' && ready && !fkey) return portfolio ? <RebalancePortfolioScreen p={portfolio} back={back} dn={props.dn} open={open} /> : <RebalanceListScreen back={back} open={open} dn={props.dn} />
  if (view === 'below' && ready && !fkey) return <BelowHighScreen {...props} back={back} open={open} portfolio={portfolio} />
  if (view === 'history' && ready && !fkey) return <HistoryScreen back={back} sub={portfolio ? props.dn(portfolio.portfolioName) : 'All mutual funds'} txns={props.allFilteredTxns} onDeleteTxn={props.onDeleteTxn} enrichedHoldings={props.enrichedHoldings}
    pfName={portfolio ? null : (id) => props.dn(portfolioData.find((p) => p.portfolioId === id)?.portfolioName || '')} />
  if (pid || fkey || view) return null
  return <RootScreen {...props} open={open} />
}

// ── shared pieces ──
/** A fund's own split (equity / debt / gold..., market cap, India / global) as plain numbers, with Edit — the same
 *  data the laptop's Fund Breakdown tab saves (no charts on the phone). */
function FundSplitCard({ alloc, onEdit }) {
  const part = (o) => Object.entries(o || {}).map(([k, v]) => [k, Number(v) || 0]).filter(([, v]) => v > 0.05).sort((a, b) => b[1] - a[1])
  const rows = [['Asset class', part(alloc?.assetAllocation)], ['Market cap', part(alloc?.equityAllocation)], ['Where', part(alloc?.geoAllocation)]].filter(([, l]) => l.length)
  return (
    <div className="mt-2.5 rounded-2xl border px-3 py-3" style={{ background: '#182039', borderColor: '#242d4a' }}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[14px] font-medium text-slate-100">Fund details</span>
        <button type="button" onClick={onEdit} className="rounded-full border border-[var(--ion-border-color)] px-3 py-1 text-[13px] font-medium text-emerald-400">{rows.length ? 'Edit' : 'Add'}</button>
      </div>
      {rows.length ? rows.map(([t, l]) => (
        <div key={t} className="mt-2.5">
          <div className="text-[12.5px] text-[var(--ion-color-medium)]">{t}</div>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[14px] tabular-nums text-[var(--ion-text-color)]">{l.map(([k, v]) => <span key={k}>{k} <b className="font-semibold font-medium">{v.toFixed(v < 10 ? 1 : 0)}%</b></span>)}</div>
        </div>
      )) : <p className="mt-1.5 text-[13.5px] leading-snug text-[var(--ion-color-medium)]">Not set yet. Add how much is in equity, debt, gold..., which market caps and India / abroad (from the fund's page on morningstar.in → Portfolio). Until then the app guesses from the fund's category.</p>}
    </div>
  )
}

/** Tap a transaction. Imported rows (from a statement) are view only: a wrong one is fixed by importing again.
 *  Rows typed in by hand (older entries) can be deleted; the next import replaces them anyway. */
const isImported = (t) => /folio|^(CAMS|KFin|NSDL|CDSL|demat)/i.test(String(t?.notes || ''))
function TxnSheet({ t, onClose, onDeleteTxn }) {
  const imp = isImported(t)
  const d = t ? parseD(t.date) : null
  const folio = t ? folioOf([t]) : null
  const { masked } = useMask()
  const kv = (k, v, first) => <div className="flex justify-between py-2.5 text-[13px]" style={first ? undefined : { borderTop: `1px solid ${C.line}` }}><span style={{ color: C.label }}>{k}</span><b className="font-semibold font-medium tabular-nums text-slate-100">{v}</b></div>
  return (
    <IonModal isOpen={!!t} onDidDismiss={onClose} breakpoints={[0, 1]} initialBreakpoint={1} handle className="cf-sheet cf-auto-sheet">
      {t && (
        <div className="cf-auto-body px-2 pb-6" style={{ background: '#141b31' }}>
          <div className="flex items-center justify-between gap-3 px-1">
            <div className="min-w-0"><div className="text-[17px] font-semibold text-slate-100">{label(t)} · {formatINR(t.totalAmount)}</div><div className="mt-0.5 truncate text-[11.5px]" style={{ color: C.label }}>{splitFundName(t.fundName).main}</div></div>
            {imp ? <span className="flex shrink-0 items-center gap-1 rounded-md px-2 text-[11px] font-semibold leading-[22px]" style={{ background: '#34d3991c', color: C.up }}><Lock size={12} />From statement</span>
              : <span className="shrink-0 rounded-md px-2 text-[11px] font-semibold leading-[22px]" style={{ background: '#a78bfa24', color: '#c4b5fd' }}>Added by hand</span>}
          </div>
          <Card className="mt-2.5 px-3">
            {kv('Date', d ? `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` : t.date, true)}
            {kv('Units', Number(t.units || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 }))}
            {kv('NAV', `₹${Number(t.price || 0).toFixed(2)}`)}
            {folio && kv('Folio', masked ? maskFolio(folio) : folio)}
          </Card>
          <p className="mx-1 mt-2.5 text-[11.5px] leading-snug" style={{ color: C.label }}>{imp ? 'From your statement, so it can’t be edited. If it looks wrong, check it in CAMS and import again.' : 'Added by hand. Your next import replaces it with the real entry.'}</p>
          <div className="mt-3 flex gap-2.5">
            {!imp && onDeleteTxn && <button type="button" onClick={() => { onClose(); onDeleteTxn(t.transactionId) }} className="h-12 flex-1 rounded-xl border text-[14px] font-medium text-rose-400" style={{ borderColor: '#fb718555' }}>Delete</button>}
            <button type="button" onClick={onClose} className="h-12 flex-1 rounded-xl border text-[14px] font-medium text-slate-200" style={{ background: C.hero, borderColor: '#2a3456' }}>Close</button>
          </div>
        </div>
      )}
    </IonModal>
  )
}
const label = (t) => {
  const tt = String(t.transactionType || '').toUpperCase()
  if (String(t.type).toUpperCase() === 'SELL') return tt === 'SWITCH' ? 'Switch out' : tt === 'SWP' ? 'SWP' : 'Redeemed'
  return tt === 'SIP' ? 'SIP' : tt === 'SWITCH' ? 'Switch in' : 'Lump sum'
}
function parseD(s) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(s || '').trim())
  const d = m ? new Date(+m[3], +m[2] - 1, +m[1]) : new Date(s)
  return isNaN(d) ? null : d
}

/** Every transaction (all funds, or one portfolio): filter by fund and type, grouped by month. */
const TYPES = [['all', 'All types'], ['SIP', 'SIP'], ['Lump sum', 'Lump sum'], ['Redeemed', 'Redeemed'], ['Switch', 'Switch'], ['other', 'Other']]
function HistoryScreen({ back, sub = 'All mutual funds', txns, onDeleteTxn, enrichedHoldings = [], pfName }) {
  const [txn, setTxn] = useState(null)
  const [fund, setFund] = useState('all')
  const [type, setType] = useState('all')
  const [n, setN] = useState(60)
  const wide = !useIsPhone()   // laptop: a table
  const nav = useMemo(() => Object.fromEntries(enrichedHoldings.map((h) => [String(h.schemeCode || h.fundCode), Number(h.currentNav) || 0])), [enrichedHoldings])
  const names = useMemo(() => [...new Set(txns.map((t) => t.fundName).filter(Boolean))].sort(), [txns])
  const typeOf = (t) => { const l = label(t); return l === 'SIP' || l === 'Lump sum' || l === 'Redeemed' ? l : /Switch/.test(l) ? 'Switch' : 'other' }
  const list = useMemo(() => txns.filter((t) => (fund === 'all' || t.fundName === fund) && (type === 'all' || typeOf(t) === type))
    .map((t) => ({ ...t, d: parseD(t.date) })).sort((a, b) => (b.d || 0) - (a.d || 0)), [txns, fund, type]) // eslint-disable-line react-hooks/exhaustive-deps
  const groups = []
  for (const x of list.slice(0, n)) { const k = x.d ? `${MONTHS[x.d.getMonth()].toUpperCase()} ${x.d.getFullYear()}` : 'EARLIER'; if (!groups.length || groups[groups.length - 1].k !== k) groups.push({ k, l: [] }); groups[groups.length - 1].l.push(x) }
  const sel = (value, onChange, opts) => (
    <label className="relative flex h-8 min-w-0 items-center rounded-full border pl-3 pr-7 text-[12.5px] font-medium" style={value !== 'all' ? { background: 'rgba(0,179,134,.14)', borderColor: 'rgba(0,179,134,.55)', color: '#f1f5f9' } : { background: C.card, borderColor: C.border, color: '#aeb7c7' }}>
      <span className="truncate">{opts.find(([k]) => k === value)?.[1]}</span><ChevronDown size={14} className="absolute right-2.5" />
      <select value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 opacity-0" aria-label="Filter">{opts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
    </label>
  )
  return (
    <Screen k="history" title="Transactions" subtitle={`${sub} · ${list.length}`} onBack={back}>
      <div className="pb-6">
        <div className="mt-2 flex gap-2">
          {names.length > 1 && sel(fund, setFund, [['all', 'All funds'], ...names.map((x) => [x, splitFundName(x).main])])}
          {sel(type, setType, TYPES)}
        </div>
        {list.length && wide ? (
          <LaptopTable cols={[{ label: 'Date', w: 110 }, { label: 'Fund' }, { label: 'Type' }, { label: 'Units', right: true }, { label: 'NAV', right: true }, { label: 'Amount', right: true }, { label: 'NAV since', right: true }]}
            rows={list.slice(0, n).map((x, i) => {
              const price = Number(x.price) || 0, now = nav[String(x.fundCode)] || 0, sell = String(x.type).toUpperCase() === 'SELL'
              const since = price > 0 && now > 0 ? ((now - price) / price) * 100 : null
              const tc = sell ? C.down : /Switch/.test(label(x)) ? '#38bdf8' : C.up
              return { key: x.transactionId || i, onClick: () => setTxn(x), cells: [
                <span key="d" className="text-slate-300">{x.d ? `${String(x.d.getDate()).padStart(2, '0')} ${MONTHS[x.d.getMonth()]} ${x.d.getFullYear()}` : x.date}</span>,
                <div key="f"><div className="font-medium text-slate-100">{splitFundName(x.fundName).main}</div>{pfName && <div className="text-[11.5px]" style={{ color: C.label }}>{pfName(x.portfolioId)}</div>}</div>,
                <span key="t" className="rounded px-1.5 py-0.5 text-[11px] font-semibold" style={{ background: `${tc}1f`, color: tc }}>{label(x)}</span>,
                Number(x.units || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 }), price ? `₹${price.toFixed(2)}` : '—',
                <b key="a" className="text-slate-100">{sell ? '−' : ''}{formatINR(Math.abs(Number(x.totalAmount) || 0))}</b>,
                since == null ? <span key="s" style={{ color: C.label }}>—</span> : <span key="s" className="font-medium" style={{ color: since >= 0 ? C.up : C.down }}>{since >= 0 ? '▲' : '▼'} {Math.abs(since).toFixed(1)}%</span>] }
            })} />
        ) : list.length ? (
          <Card className="mt-2.5">
            {groups.map((g, gi) => (
              <div key={g.k}>
                <div className="px-3 pt-2.5 pb-1 text-[10.5px] font-semibold tracking-[0.1em]" style={{ color: C.label, background: '#151c33', borderTop: gi ? `1px solid ${C.line}` : 0 }}>{g.k}</div>
                {g.l.map((x, i) => {
                  const price = Number(x.price) || 0
                  const now = nav[String(x.fundCode)] || 0
                  return <TxnRow key={x.transactionId || i} first={!i} d={x.d} dateText={x.date} name={splitFundName(x.fundName).main} type={label(x)} units={x.units} price={price}
                    amount={x.totalAmount} sell={String(x.type).toUpperCase() === 'SELL'} since={price > 0 && now > 0 ? ((now - price) / price) * 100 : null} onClick={() => setTxn(x)} note={pfName?.(x.portfolioId)} />
                })}
              </div>
            ))}
          </Card>
        ) : <Card className="mt-2.5 px-4 py-8 text-center text-[13.5px] text-slate-400">No transactions{fund !== 'all' || type !== 'all' ? ' match this filter' : ' yet'}</Card>}
        {list.length > n && <button type="button" onClick={() => setN(n + 100)} className="mt-3 w-full py-2 text-[13px] font-medium" style={{ color: C.accent }}>Show more</button>}
      </div>
      <TxnSheet t={txn} onClose={() => setTxn(null)} onDeleteTxn={onDeleteTxn} />
    </Screen>
  )
}

// ── 1. all portfolios ──
/** XIRR / CAGR and money in of each portfolio, from its own transactions. */
function usePortfolioReturns(portfolioData) {
  const { mfPortfolios, mfHoldings, mfTransactions } = useData()
  return useMemo(() => {
    const out = {}
    for (const p of portfolioData) {
      try {
        const scope = (mfPortfolios || []).filter((x) => x.portfolioId === p.portfolioId)
        out[p.portfolioId] = buildFundsModel({ portfolios: scope, holdings: mfHoldings || [], transactions: mfTransactions || [], withBreakdown: false }).totals
      } catch { /* returns are extra */ }
    }
    return out
  }, [portfolioData, mfPortfolios, mfHoldings, mfTransactions])
}
const PF_COLORS = ['#a78bfa', '#f472b6', '#38bdf8', '#fbbf24', '#2dd4bf', '#818cf8']
const sipText = (d) => {
  if (!d?.sips?.length) return d?.days != null ? `${d.days} days since last import ·` : 'New SIPs and switches'
  const dt = d.sips[0].date
  const when = dt instanceof Date ? `${dt.getDate()} ${MONTHS[dt.getMonth()]}` : ''
  return `${d.sips.length} SIP${d.sips.length > 1 ? 's' : ''}${when ? ` since ${when}` : ''}`
}

function RootScreen({ portfolioData, portfolioIndicators, currentIndicators, stats, returns, enrichedHoldings, setModal, open, dn, todo, bdFunds = [], bdMissing = 0 }) {
  const navigate = useNavigate()
  const [sp] = useSearchParams()
  const tab = sp.get('tab') === 'breakdown' ? 'breakdown' : 'portfolios'   // old link to the Fund breakdown tab still works
  const pr = usePortfolioReturns(portfolioData)
  const sips = useSips()
  const funds = enrichedHoldings.filter((h) => h.units > 0)
  // big title (Mutual Funds) with the fund count under it
  // a fund held in two portfolios counts once (the same count as All funds)
  const nFunds = new Set(funds.map((h) => String(h.schemeCode || h.fundCode))).size
  useEffect(() => { setPhoneBar({ subtitle: `${nFunds} fund${nFunds === 1 ? '' : 's'}` }); return () => setPhoneBar(null) }, [nFunds])
  const openP = portfolioData.filter((p) => !p.closed)
  const closed = portfolioData.filter((p) => p.closed)
  // drifted funds counted the same way as the Rebalance screen (off target, plus funds with a 0% target to exit)
  const rgroups = useRebalanceGroups()
  const offOf = (pid) => { const g = rgroups.find((x) => x.p.portfolioId === pid); return g && g.hasTargets ? g.off.length + g.exits.length : 0 }
  const drifted = rgroups.reduce((t, g) => t + (g.hasTargets ? g.off.length + g.exits.length : 0), 0)
  const wide = !useIsPhone()   // laptop: the portfolios as a table
  if (tab === 'breakdown') return <div className="pb-6">{!wide && <MFPhoneTabs active={tab} missing={bdMissing} />}{wide && <div className="mb-2 text-[18px] font-semibold text-slate-100">Fund breakdown</div>}<FundBreakdownPanel funds={bdFunds} wide={false} cols={wide ? 2 : 1} /></div>
  const imp = todo?.importDue
  const rootActions = [
        { I: FileUp, label: 'Import', onClick: () => navigate('/import') },
        { I: FolderPlus, label: 'New portfolio', onClick: () => setModal('addPortfolio') },
        { I: ReceiptText, label: 'Transactions', onClick: () => open({ v: 'history' }) },
      ]
  return (
    <div className="pb-6">
      <SummaryCard stats={stats} returns={returns} sip={sipLine(sips, funds.map(posKey))} actions={wide ? rootActions : null} strip={[
        { I: LineChart, label: 'Insights', onClick: () => open({ v: 'growth' }) },
        { I: Layers, n: nFunds, label: 'All funds', onClick: () => navigate('/investments/funds') },
        { I: TrendingDown, n: currentIndicators.buyOpp || 0, label: 'Below high', onClick: () => open({ v: 'below' }), color: currentIndicators.buyOpp ? '#34d399' : undefined },
        { I: Scale, n: drifted, label: 'Drifted', onClick: () => open({ v: 'rebal' }), color: drifted ? '#fbbf24' : undefined },
      ]} />
      {imp?.due && <ImportBanner text={sipText(imp)} onImport={() => navigate('/import')} onLater={imp.later} />}
      {todo?.breakdown?.show && (
        <div className="mt-2.5 flex items-center gap-2.5 rounded-xl border px-3 py-2" style={{ background: C.card, borderColor: C.border }}>
          <PieChart size={17} className="shrink-0 text-slate-300" />
          <button type="button" onClick={() => open({ v: 'growth' })} className="min-w-0 flex-1 text-left text-[12.5px] leading-tight">
            <b className="font-semibold font-medium text-slate-100">{todo.missingCount ? `${todo.missingCount} fund${todo.missingCount > 1 ? 's' : ''} without details` : `${todo.staleCount} fund details to update`}</b> <span style={{ color: C.label }}>for exact allocation</span>
          </button>
          <button type="button" onClick={() => open({ v: 'growth' })} className="h-7 rounded-lg px-3 text-[12px] font-semibold text-white" style={{ background: C.accent }}>{todo.missingCount ? 'Add' : 'Update'}</button>
          <button type="button" onClick={todo.breakdown.later} aria-label="Later" className="-mr-1 p-1 text-slate-400"><X size={16} /></button>
        </div>
      )}
      {!wide && <ActionStrip items={rootActions} />}
      <SectionTitle>Your portfolios</SectionTitle>
      {wide ? (
        <LaptopTable empty="No portfolios yet. Import your CAMS statement or create one."
          cols={[{ label: 'Portfolio' }, { label: 'Funds', right: true }, { label: 'Current value', right: true }, { label: 'Returns', right: true }, { label: 'Invested', right: true }, { label: 'Current cost', right: true },
            { label: 'XIRR', right: true }, { label: 'CAGR', right: true }, { label: 'SIP / month', right: true }]}
          rows={openP.map((p, i) => {
            const t = pr[p.portfolioId] || {}
            const pl = (p.unrealizedPL || 0) + (p.realizedPL || 0)
            const pctv = t.totalGainPct ?? (p.totalInvestment > 0 ? (pl / p.totalInvestment) * 100 : 0)
            const sl = sipLine(sips, p.holdings.filter((h) => h.units > 0).map(posKey))
            const ind = portfolioIndicators[p.portfolioId] || {}
            return { key: p.portfolioId, onClick: () => open({ p: p.portfolioId }), cells: [
              <div key="n" className="flex items-center gap-2.5"><Tile I={Briefcase} c={PF_COLORS[i % PF_COLORS.length]} size={30} /><div className="min-w-0"><div className="truncate font-medium text-slate-100">{dn(p.portfolioName)}</div>
                <div className="flex gap-2 text-[11.5px]" style={{ color: C.label }}>{[p.ownerName, p.platform].filter(Boolean).join(' · ')}{ind.buyOpp > 0 && <span title="Funds below their high" className="flex items-center gap-0.5 font-medium" style={{ color: C.up }}><TrendingDown size={13} />{ind.buyOpp}</span>}{offOf(p.portfolioId) > 0 && <span title="Funds off target" className="flex items-center gap-0.5 font-medium" style={{ color: C.amber }}><Scale size={13} />{offOf(p.portfolioId)}</span>}</div></div></div>,
              p.holdings.filter((h) => h.units > 0).length, <ValuePct key="v" value={p.currentValue} pct={pctv} />, <MoneyPl key="r" v={pl} />,
              formatINR(t.netInvested ?? p.totalInvestment ?? 0), <span key="c" className="text-slate-300">{formatINR(t.invested ?? 0)}</span>, <RateTd key="x" v={t.xirr} />, <RateTd key="g" v={t.cagr} />,
              sl?.on ? formatINR(Math.round(sl.total)) : <span key="s" style={{ color: C.label }}>—</span>] }
          })} />
      ) : openP.map((p, i) => {
        const t = pr[p.portfolioId] || {}
        const pl = (p.unrealizedPL || 0) + (p.realizedPL || 0)
        const n = p.holdings.filter((h) => h.units > 0).length
        return (
          <PortfolioCard key={p.portfolioId} name={dn(p.portfolioName)} funds={n} value={p.currentValue} ind={{ ...portfolioIndicators[p.portfolioId], rebalance: offOf(p.portfolioId) }}
            pct={t.totalGainPct ?? (p.totalInvestment > 0 ? (pl / p.totalInvestment) * 100 : 0)} color={PF_COLORS[i % PF_COLORS.length]} I={Briefcase}
            onClick={() => open({ p: p.portfolioId })}
            cells={[[formatINR(t.netInvested ?? p.totalInvestment ?? 0), 'Invested'], [formatINR(t.invested ?? 0), 'Current cost'],
              [rateTxt(t.xirr), 'XIRR', t.xirr == null ? C.label : t.xirr >= 0 ? C.up : C.down], [rateTxt(t.cagr), 'CAGR', t.cagr == null ? C.label : t.cagr >= 0 ? C.up : C.down]]} />
        )
      })}
      {!openP.length && !wide && <Card className="mt-2 px-4 py-6 text-center text-[13.5px] text-slate-400">No portfolios yet. Import your CAMS statement or create one.</Card>}
      {closed.length > 0 && (<>
        <SectionTitle muted right={<span className="text-[11.5px] text-slate-500">All sold</span>}>Closed <span className="font-medium">({closed.length})</span></SectionTitle>
        {closed.map((p) => {
          const r = Number(p.realizedPL) || 0
          return (
            <Card key={p.portfolioId} className="mt-2" style={{ background: '#141b31' }} onClick={() => open({ p: p.portfolioId })}>
              <div className="flex items-center gap-2.5 p-3">
                <Tile I={Briefcase} c="#94a3b8" />
                <div className="min-w-0 flex-1"><div className="truncate text-[14px] font-medium text-slate-300">{dn(p.portfolioName)}</div><div className="mt-0.5 text-[11px]" style={{ color: C.label }}>All sold</div></div>
                <div className="text-right"><div className="text-[14px] font-semibold tabular-nums" style={{ color: r >= 0 ? C.up : C.down }}>{formatINR(Math.abs(r))}</div>
                  <div className="mt-0.5 text-[10.5px]" style={{ color: C.label }}>Booked{p.grossBuys > 0 ? ` · ${pct1((r / p.grossBuys) * 100)}` : ''}</div></div>
              </div>
            </Card>
          )
        })}
      </>)}
    </div>
  )
}

// ── 2. one portfolio ──
function PortfolioScreen({ p, back, open, stats, returns, enrichedHoldings, currentIndicators, setModal, goalLinks, navigate, dn, mv, mt }) {
  const funds = enrichedHoldings.filter((h) => h.units > 0).sort((a, b) => b.currentValue - a.currentValue)
  const goals = (goalLinks[p.portfolioId] || []).map((g) => ({ id: g.goal.goalId, name: mt(g.goal.goalName), pct: g.pct, onClick: () => navigate(`/goals/plan/${encodeURIComponent(g.goal.goalId)}`) }))
  const ret = usePositionReturns(funds)
  const threshold = (p.rebalanceThreshold || 0.05) * 100
  const listRef = useRef(null)
  const sips = useSips()
  const wide = !useIsPhone()   // laptop: the funds as a table
  const pg = useRebalanceGroups().find((x) => x.p.portfolioId === p.portfolioId)
  const pOff = pg && pg.hasTargets ? pg.off.length + pg.exits.length : 0
  const pfActions = [
          { I: ArrowLeftRight, label: 'Move funds', onClick: () => setModal({ moveFunds: p.portfolioId }) },
          { I: Target, label: 'Targets', onClick: () => open({ p: p.portfolioId, v: 'targets' }) },
          { I: ReceiptText, label: 'Transactions', onClick: () => open({ p: p.portfolioId, v: 'history' }) },
          { I: Pencil, label: 'Edit', onClick: () => setModal({ editPortfolio: p }) },
        ]
  return (
    <Screen k={p.portfolioId} title={dn(p.portfolioName)} subtitle={[mv(p.ownerName, 'name'), p.platform].filter(Boolean).join(' · ')} onBack={back}>
      <div className="pb-6">
        <SummaryCard stats={stats} returns={returns} goals={goals} sip={sipLine(sips, funds.map(posKey))} actions={wide ? pfActions : null} strip={[
          { I: LineChart, label: 'Insights', onClick: () => open({ p: p.portfolioId, v: 'growth' }) },
          { I: Layers, n: funds.length, label: 'All funds', onClick: () => listRef.current?.scrollIntoView({ behavior: 'smooth' }) },
          { I: TrendingDown, n: currentIndicators.buyOpp || 0, label: 'Below high', onClick: () => open({ p: p.portfolioId, v: 'below' }), color: currentIndicators.buyOpp ? '#34d399' : undefined },
          { I: Scale, n: pOff, label: 'Drifted', onClick: () => open({ p: p.portfolioId, v: 'rebal' }), color: pOff ? '#fbbf24' : undefined },
        ]} />
        {!wide && <ActionStrip items={pfActions} />}
        <div ref={listRef} />
        <SectionTitle>Funds <span className="font-medium text-slate-500">({funds.length})</span></SectionTitle>
        {wide && <FundTable funds={funds} ret={ret} sips={sips} threshold={threshold} open={open} />}
        {!wide && funds.map((h) => <FundCard key={h._key} sip={sips.funds[posKey(h)]} h={{ ...h, thresholdPct: threshold }} meta={[h.category || h.fundCategory, splitFundName(h.fundName).plan].filter(Boolean).join(' · ')} pos={ret[posKey(h)]} onClick={() => open({ p: h.portfolioId, f: h._key })} />)}
        {!funds.length && !wide && <Card className="mt-2 px-4 py-6 text-center text-[13.5px] text-slate-400">No funds yet</Card>}
      </div>
    </Screen>
  )
}

/** Laptop: funds as a table (the phone shows fund cards). */
function FundTable({ funds, ret, sips, threshold = 5, open, empty = 'No funds yet' }) {
  return (
          <LaptopTable empty={empty}
            cols={[{ label: 'Fund' }, { label: 'Current value', right: true }, { label: 'Returns', right: true }, { label: 'Invested', right: true }, { label: 'XIRR', right: true }, { label: 'CAGR', right: true },
              { label: 'SIP (from CAMS)', right: true }, { label: 'Now / target', right: true }, { label: 'Below high', right: true }]}
            rows={funds.map((h) => {
              const pos = ret[posKey(h)], fl = fundSipLine(sips.funds[posKey(h)])
              const t = h.targetAllocationPct || 0, now = h.currentAllocationPct || 0, drift = t > 0 && Math.abs(now - t) > threshold
              const below = Math.round((h.belowATHPct || 0) * 10) / 10
              return { key: h._key, onClick: () => open({ p: h.portfolioId, f: h._key }), cells: [
                <div key="n" className="flex min-w-0 max-w-[360px] items-center gap-2.5"><FundTile h={h} /><div className="min-w-0"><div className="truncate font-medium text-slate-100">{splitFundName(h.fundName).main}</div><div className="truncate text-[11.5px]" style={{ color: C.label }}>{[h.category || h.fundCategory, splitFundName(h.fundName).plan].filter(Boolean).join(' · ')}{(h.lumpsumRestricted || h.sipRestricted) ? ` · ${h.lumpsumRestricted && h.sipRestricted ? 'New money stopped' : h.sipRestricted ? 'SIP stopped' : 'Lump sum stopped'}` : ''}</div></div></div>,
                <ValuePct key="v" value={h.currentValue} pct={h.plPct} />, <MoneyPl key="r" v={h.pl} />, formatINR(pos?.invested ?? h.investment ?? 0),
                <RateTd key="x" v={pos?.xirr} />, <RateTd key="g" v={pos?.cagr} />,
                fl ? <span key="s" style={{ color: fl.on ? '#7dd3fc' : C.label }}>{fl.on ? fl.text : 'Stopped'}</span> : <span key="s" style={{ color: C.label }}>—</span>,
                t > 0 ? <span key="t" style={{ color: drift ? C.amber : '#cbd5e1' }}>{now.toFixed(0)}% / {t.toFixed(0)}%</span> : <span key="t" style={{ color: C.label }}>{now.toFixed(0)}%</span>,
                below >= 5 ? <span key="b" className="font-medium" style={{ color: C.up }}>▼ {below.toFixed(1)}%</span> : <span key="b" style={{ color: C.label }}>{below > 0 ? `▼ ${below.toFixed(1)}%` : 'At high'}</span>] }
            })} />
  )
}

// ── Below high: funds 5%+ under their all-time high, by portfolio ──
function BelowHighScreen({ back, portfolioData, enrichedHoldings, open, dn, portfolio }) {
  const funds = enrichedHoldings.filter((h) => h.units > 0)
  const opp = funds.filter(isBuyOpportunity)
  const near = funds.filter((h) => !isBuyOpportunity(h) && Number(h.athNav) > 0)
  const ret = usePositionReturns(opp)
  const sips = useSips()
  const wide = !useIsPhone()
  const groups = portfolioData.filter((p) => !p.closed).map((p) => ({ p, l: opp.filter((h) => h.portfolioId === p.portfolioId).sort((a, b) => b.belowATHPct - a.belowATHPct) })).filter((g) => g.l.length)
  return (
    <Screen k="below" title="Below high" subtitle={portfolio ? dn(portfolio.portfolioName) : 'Funds under their all-time high'} onBack={back}>
      <div className="pb-6">
        <Card className="mt-2 flex">
          <div className="flex-1 py-3 text-center"><div className="text-[20px] font-semibold tabular-nums" style={{ color: C.up }}>{opp.length}</div><div className="mt-0.5 text-[11px]" style={{ color: C.label }}>below high (5%+)</div></div>
          <div className="flex-1 border-l py-3 text-center" style={{ borderColor: C.line }}><div className="text-[20px] font-semibold tabular-nums text-slate-100">{near.length}</div><div className="mt-0.5 text-[11px]" style={{ color: C.label }}>near high</div></div>
        </Card>
        <p className="mx-1 mt-2.5 text-[11.5px] leading-snug" style={{ color: C.label }}>10%+ below is a strong dip. This is information, not a buy or sell call.</p>
        {groups.map(({ p, l }, i) => (
          <div key={p.portfolioId}>
            {!portfolio && <div className="mx-1 mt-4 mb-0.5 flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: PF_COLORS[i % PF_COLORS.length] }} /><span className="text-[13.5px] font-semibold text-slate-100">{dn(p.portfolioName)}</span></div>}
            {wide && <FundTable funds={l} ret={ret} sips={sips} open={open} />}
            {!wide && l.map((h) => <FundCard key={h._key} sip={sips.funds[posKey(h)]} h={h} meta={[h.category || h.fundCategory, splitFundName(h.fundName).plan].filter(Boolean).join(' · ')} pos={ret[posKey(h)]} onClick={() => open({ p: h.portfolioId, f: h._key })} />)}
          </div>
        ))}
        {!opp.length && <Card className="mt-3 px-4 py-6 text-center text-[13.5px] text-slate-400">No funds far below their high right now. All funds are near their all-time highs.</Card>}
      </div>
    </Screen>
  )
}

// ── Rebalance: drifted portfolios, then suggestions for one (nothing is recorded: do it with your broker, then import) ──
function useRebalanceGroups() {
  const { mfHoldings, mfPortfolios } = useData()
  return useMemo(() => (mfPortfolios || [])
    .filter((p) => p.status !== 'Inactive' && !p.skipRebalance)
    .map((p) => {
      const holdings = (mfHoldings || []).filter((h) => h.portfolioId === p.portfolioId && h.units > 0)
      const totalValue = holdings.reduce((s, h) => s + h.currentValue, 0)
      const threshold = (p.rebalanceThreshold || 0.05) * 100
      const off = holdings.filter((h) => h.targetAllocationPct > 0).map((h) => ({ h, now: totalValue > 0 ? (h.currentValue / totalValue) * 100 : 0, t: h.targetAllocationPct }))
        .filter((x) => Math.abs(x.now - x.t) > threshold).sort((a, b) => Math.abs(b.now - b.t) - Math.abs(a.now - a.t))
      const exits = holdings.filter((h) => h.targetAllocationPct === 0 && h.currentValue >= 500)
      return { p, holdings, totalValue, threshold, off, exits, hasTargets: holdings.some((h) => h.targetAllocationPct > 0) }
    }), [mfHoldings, mfPortfolios])
}
function RebalanceListScreen({ back, open, dn }) {
  const all = useRebalanceGroups()
  const groups = all.filter((g) => g.hasTargets && (g.off.length || g.exits.length))
  const withTargets = all.filter((g) => g.hasTargets).length
  return (
    <Screen k="rebal" title="Rebalance" subtitle={groups.length ? `${groups.length} of ${withTargets} portfolios off target` : 'All on target'} onBack={back}>
      <div className="pb-6">
        {groups.length > 0 && (
          <Card className="mt-2">
            {groups.map((g, i) => {
              const n = g.off.length + g.exits.length
              const top = g.off[0]
              return (
                <button key={g.p.portfolioId} type="button" onClick={() => open({ p: g.p.portfolioId, v: 'rebal' })} className="flex w-full items-center gap-3 px-3 py-3 text-left active:bg-white/5" style={i ? { borderTop: `1px solid ${C.line}` } : undefined}>
                  <Tile I={Scale} c={C.amber} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-medium text-slate-100">{dn(g.p.portfolioName)}</div>
                    <div className="mt-0.5 truncate text-[11.5px] tabular-nums" style={{ color: C.label }}>{top ? `${splitFundName(top.h.fundName).main} ${top.now.toFixed(0)}% · target ${top.t.toFixed(0)}%` : `${g.exits.length} fund${g.exits.length > 1 ? 's' : ''} to exit`}</div>
                  </div>
                  <span className="whitespace-nowrap rounded-md px-1.5 text-[11.5px] font-semibold leading-5" style={{ background: '#fbbf2426', color: C.amber }}>{n} fund{n > 1 ? 's' : ''}</span>
                  <ChevronRight size={16} className="text-slate-500" />
                </button>
              )
            })}
          </Card>
        )}
        {withTargets > groups.length && <p className="mx-1 mt-3 text-[12px]" style={{ color: C.label }}>{withTargets - groups.length} portfolio{withTargets - groups.length > 1 ? 's' : ''} on target</p>}
        {!withTargets && <Card className="mt-2 px-4 py-6 text-center text-[13.5px] text-slate-400">No targets set yet. Open a portfolio › Targets to set the share you want in each fund.</Card>}
      </div>
    </Screen>
  )
}
const FIXES = [['sip', 'Change SIPs', 'No selling · no tax'], ['lumpsum', 'Lump sum', 'Add money where it is short'], ['buysell', 'Sell & buy', 'Tax may apply']]
function RebalancePortfolioScreen({ p, back, dn, open }) {
  const g = useRebalanceGroups().find((x) => x.p.portfolioId === p.portfolioId)
  const sipsAll = useSips()
  const fixes = FIXES.filter(([k]) => k !== 'sip' || (p.sipTarget || sipsAll.portfolios[p.portfolioId] || 0) >= 500)
  const [fix, setFix] = useState(fixes[0][0])
  const wide = !useIsPhone()   // laptop: what is off on the left, how to fix it on the right
  // targets are set on the portfolio page (Targets); here only a small header button, so the suggestions stay in front
  const targetsBtn = useMemo(() => (
    <button type="button" onClick={() => open({ p: p.portfolioId, v: 'targets' })} className="mr-1 flex h-9 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium text-slate-200" style={{ borderColor: C.border }}>
      <Target size={15} />Targets
    </button>
  ), [open, p.portfolioId])
  return (
    <Screen k={'rb' + p.portfolioId} title="Rebalance" subtitle={dn(p.portfolioName)} onBack={back} right={targetsBtn}>
      <div className={`pb-6 ${wide ? 'grid grid-cols-2 items-start gap-4' : ''}`}><div>
        {wide && <SectionTitle>Off target</SectionTitle>}
        {g && !g.off.length && <Card className="mt-2 px-4 py-6 text-center text-[13px] text-slate-400">Every fund is within the limit.</Card>}
        {g && g.off.length > 0 && (
          <Card className="mt-2 px-3 py-1">
            {g.off.map(({ h, now, t }, i) => (
              <div key={h._key || h.holdingId || i} className="py-2.5" style={i ? { borderTop: `1px solid ${C.line}` } : undefined}>
                <div className="flex items-baseline justify-between gap-3"><span className="truncate text-[13px] font-medium text-slate-100">{splitFundName(h.fundName).main}</span><span className="whitespace-nowrap text-[12px] font-medium tabular-nums" style={{ color: C.amber }}>{now.toFixed(0)}% → {t.toFixed(0)}%</span></div>
                <div className="relative mt-2 h-2 rounded-full" style={{ background: C.border }}><div className="h-full rounded-full" style={{ width: `${Math.min(100, now)}%`, background: C.amber }} /><span className="absolute -top-[3px] h-3.5 w-0.5 rounded-sm bg-slate-100" style={{ left: `${Math.min(100, t)}%` }} /></div>
              </div>
            ))}
          </Card>
        )}
        {g && <p className="mx-1 mt-2 text-[11.5px]" style={{ color: C.label }}>Limit ±{g.threshold.toFixed(0)}%{g.exits.length ? ` · ${g.exits.length} fund${g.exits.length > 1 ? 's' : ''} with 0% target to exit` : ''}</p>}
        </div><div>
        <SectionTitle>How to fix it</SectionTitle>
        <Card className="mt-2 flex p-[3px]">
          {fixes.map(([k, l]) => <button key={k} type="button" onClick={() => setFix(k)} className="h-8 flex-1 whitespace-nowrap rounded-lg text-[12.5px] font-medium" style={fix === k ? { background: '#2a3352', color: '#f1f5f9' } : { color: C.label }}>{l}</button>)}
        </Card>
        {g && <RebalancePlan fix={fix} g={g} />}
        <p className="mx-1 mt-4 text-center text-[11.5px] leading-snug" style={{ color: C.label }}>Suggestions only. Do it with your broker; your next import updates this.</p>
      </div></div>
    </Screen>
  )
}

/** The suggestion list for one way of fixing it (same rules as the laptop's rebalance dialog). */
const k = (v) => formatINR(Math.round(v || 0))
function PlanRow({ name, sub, amt, color, chip, first }) {
  return (
    <div className="flex items-center gap-2.5 py-[11px]" style={first ? undefined : { borderTop: `1px solid ${C.line}` }}>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-medium text-slate-100">{name}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] tabular-nums" style={{ color: C.label }}>{sub}{chip && <span className="rounded-[5px] px-1.5 text-[10px] font-semibold leading-4" style={{ background: '#fbbf241f', color: C.amber }}>{chip}</span>}</div>
      </div>
      <b className="font-semibold whitespace-nowrap text-[14px] tabular-nums" style={{ color }}>{amt}</b>
    </div>
  )
}
const Note = ({ children, c }) => <p className="mx-1 mt-2 text-[11.5px] leading-snug" style={{ color: c || C.label }}>{children}</p>
const PLAN_EMPTY = { noTargets: 'No targets set yet. Set the share you want in each fund (Targets).', exitOnly: 'Only funds to exit here: use Sell & buy.', noSipTarget: 'No monthly SIP set for this portfolio. Set it in Edit, or use Lump sum.', balanced: 'Balanced: every fund is within the limit.', noTakers: 'Changing SIPs can\'t fix this: the fund that is short has its SIP stopped. Use Lump sum or Sell & buy.' }
function RebalancePlan({ fix, g }) {
  const [typed, setTyped] = useState('')
  const sips = useSips()
  const plan = useMemo(() => (fix === 'sip' ? planSIP({ ...g.p, sipTarget: g.p.sipTarget || sips.portfolios[g.p.portfolioId] || 0 }, g.holdings, g.totalValue) : fix === 'lumpsum' ? planLumpsum(g.p, g.holdings, g.totalValue, typed) : planBuySell(g.p, g.holdings, g.totalValue)), [fix, g, typed, sips])
  if (plan.status !== 'ok') return <Card className="mt-2.5 px-4 py-6 text-center text-[13px] text-slate-400">{PLAN_EMPTY[plan.status]}</Card>
  const nm = (h) => splitFundName(h.fundName).main
  if (fix === 'sip') return (<>
    <Note c={C.up}>No selling · no tax</Note>
    {plan.blocked.length > 0 && <Note c={C.amber}>{plan.blocked.length} fund{plan.blocked.length > 1 ? 's' : ''} with SIP stopped: their {k(plan.blockedAmount)}/mo goes to the others</Note>}
    <Card className="mt-2 px-3">
      {plan.rows.map((x, i) => {
        const over = x.drifted && x.gap <= 0, under = x.drifted && x.gap > 0
        const same = Math.round(x.suggestedSIP) === Math.round(x.normalSIP)
        return <PlanRow key={x.h._key || x.h.holdingId || i} first={!i} name={nm(x.h)}
          sub={x.h.sipRestricted ? 'SIP stopped' : same ? `Keep SIP · ${x.currentPct.toFixed(0)}% now` : `SIP ${k(x.normalSIP)} → ${k(x.suggestedSIP)}`}
          amt={x.h.sipRestricted ? '—' : k(x.suggestedSIP)} color={over ? C.amber : under ? C.up : C.label} />
      })}
      <div className="flex justify-between py-2.5 text-[12px]" style={{ borderTop: `1px solid ${C.line}`, color: C.label }}><span>Total SIP</span><b className="font-semibold tabular-nums text-slate-200">{k(plan.total)} / month</b></div>
    </Card>
  </>)
  if (fix === 'lumpsum') return (<>
    <Card className="mt-2.5 px-3 py-3">
      <div className="text-[11.5px]" style={{ color: C.label }}>Amount to add</div>
      <div className="mt-1.5 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-baseline gap-1"><span className="text-[22px] font-semibold text-slate-100">₹</span>
          <input inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value.replace(/[^0-9]/g, ''))} placeholder={Math.round(plan.amount).toLocaleString('en-IN')}
            className="w-full min-w-0 bg-transparent text-[22px] font-semibold tabular-nums text-slate-100 placeholder:text-slate-100 focus:outline-none" /></div>
        <span className="shrink-0 text-[11.5px] font-medium" style={{ color: typed ? C.label : C.accent }}>{typed ? (plan.isPartial ? 'Partial' : 'Your amount') : 'Suggested'}</span>
      </div>
      <div className="mt-1 text-[11px]" style={{ color: C.label }}>{plan.suggested > 0 ? `${k(plan.suggested)} brings every fund back to its target` : 'Split by target'}</div>
    </Card>
    <Card className="mt-2 px-3">
      {plan.rows.map((x, i) => <PlanRow key={x.h._key || x.h.holdingId || i} first={!i} name={nm(x.h)}
        sub={`${x.currentPct.toFixed(0)}% now · target ${x.target.toFixed(0)}%`} chip={x.h.lumpsumRestricted ? 'Lump sum stopped' : null}
        amt={k(x.invest)} color={x.invest > 0 ? C.up : C.label} />)}
      <div className="flex justify-between py-2.5 text-[12px]" style={{ borderTop: `1px solid ${C.line}`, color: C.label }}><span>Total</span><b className="font-semibold tabular-nums text-slate-200">{k(plan.total)}</b></div>
    </Card>
  </>)
  return (<>
    <Note c={C.amber}>Selling may have tax. Check before you sell.</Note>
    {plan.blocked.length > 0 && <Note c={C.amber}>{plan.blocked.length} fund{plan.blocked.length > 1 ? 's' : ''} with lump sum stopped: targets rescaled ({plan.rescaled})</Note>}
    <Card className="mt-2 px-3">
      {plan.rows.map((x, i) => {
        const buy = x.amount > 0
        return <PlanRow key={x.h._key || x.h.holdingId || i} first={!i} name={nm(x.h)}
          sub={x.isExit ? `${x.currentPct.toFixed(0)}% · target 0% · exit` : `${x.currentPct.toFixed(0)}% → ${x.target.toFixed(0)}%`} chip={x.isBlocked ? 'Lump sum stopped' : null}
          amt={x.isBlocked ? '—' : `${buy ? 'Buy' : x.isExit ? 'Exit' : 'Sell'} ${k(Math.abs(x.amount))}`} color={x.isBlocked ? C.label : buy ? C.up : C.down} />
      })}
    </Card>
  </>)
}

// ── Targets: the share wanted in each fund, stop SIP / lump sum, add or remove a fund (same rules as the laptop form) ──
function TargetsScreen({ p, back, dn }) {
  const { mfHoldings, updateHoldingAllocations, toggleLumpsumRestricted, toggleSipRestricted } = useData()
  const { showToast, showBlockUI, hideBlockUI } = useToast()
  const [rows, setRows] = useState(() => (mfHoldings || []).filter((h) => h.portfolioId === p.portfolioId).map((h) => ({
    schemeCode: h.schemeCode, fundName: h.fundName, units: h.units, currentValue: h.currentValue, category: h.category,
    targetAllocationPct: Number(h.targetAllocationPct) || 0, lumpsumRestricted: !!h.lumpsumRestricted, sipRestricted: !!h.sipRestricted, isNew: false,
  })))
  const [adding, setAdding] = useState(false)
  const [newFund, setNewFund] = useState(null)
  const [newTarget, setNewTarget] = useState('')
  const [error, setError] = useState('')
  const totalValue = rows.reduce((s, r) => s + (r.currentValue || 0), 0)
  const total = rows.reduce((s, r) => s + r.targetAllocationPct, 0)
  const set = (code, v) => { setRows((prev) => prev.map((r) => (r.schemeCode === code ? { ...r, targetAllocationPct: Math.max(0, Math.min(100, Math.round((Number(v) || 0) * 100) / 100)) } : r))); setError('') }
  const remove = (code) => setRows((prev) => prev.filter((r) => !(r.schemeCode === code && !(r.units > 0))))
  async function toggle(r, kind) {
    const lump = kind === 'lump', val = !(lump ? r.lumpsumRestricted : r.sipRestricted)
    showBlockUI(`${val ? 'Stopping' : 'Allowing'} ${lump ? 'lump sum' : 'SIP'}...`)
    try {
      await (lump ? toggleLumpsumRestricted : toggleSipRestricted)(p.portfolioId, r.schemeCode, val)
      setRows((prev) => prev.map((x) => (x.schemeCode === r.schemeCode ? { ...x, [lump ? 'lumpsumRestricted' : 'sipRestricted']: val } : x)))
      showToast(`${lump ? 'Lump sum' : 'SIP'} ${val ? 'stopped' : 'allowed'} across all portfolios`)
    } catch (err) { showToast(err.message || 'Could not update', 'error') } finally { hideBlockUI() }
  }
  function add() {
    if (!newFund) return
    if (rows.some((r) => r.schemeCode === newFund.schemeCode)) { setError('This fund is already in the portfolio'); return }
    setRows((prev) => [...prev, { schemeCode: newFund.schemeCode, fundName: newFund.fundName, category: newFund.category, units: 0, currentValue: 0, targetAllocationPct: Number(newTarget) || 0, isNew: true }])
    setNewFund(null); setNewTarget(''); setAdding(false); setError('')
  }
  async function save() {
    if (total > 100.05) { setError(`Total is ${total.toFixed(1)}%. It must be 100% or less.`); return }
    showBlockUI('Saving targets...')
    try { await updateHoldingAllocations(p.portfolioId, rows.map((r) => ({ schemeCode: r.schemeCode, fundName: r.fundName, targetAllocationPct: r.targetAllocationPct, isNew: r.isNew }))); showToast('Targets saved'); back() }
    catch (err) { showToast(err.message || 'Could not save the targets', 'error') } finally { hideBlockUI() }
  }
  const ok = Math.abs(total - 100) < 0.05
  const footer = useMemo(() => (
    <div className="w-full">
      <div className="mb-2 flex justify-between px-1 text-[12.5px]"><span style={{ color: C.label }}>Total target</span><b className="font-semibold tabular-nums" style={{ color: ok ? C.up : total > 100.05 ? C.down : C.amber }}>{total.toFixed(total % 1 ? 1 : 0)}%{ok ? ' ✓' : ''}</b></div>
      <button type="button" onClick={save} className="h-12 w-full rounded-[14px] text-[15px] font-semibold text-white" style={{ background: C.accent }}>Save targets</button>
    </div>
  ), [total, rows]) // eslint-disable-line react-hooks/exhaustive-deps
  const chip = (r, kind) => {
    const stopped = kind === 'lump' ? r.lumpsumRestricted : r.sipRestricted
    const l = kind === 'lump' ? 'Lump sum' : 'SIP'
    return (
      <button type="button" onClick={() => toggle(r, kind)} className="flex h-[26px] items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-medium"
        style={stopped ? { background: '#fbbf241f', borderColor: '#fbbf2455', color: C.amber } : { background: '#141b31', borderColor: C.border, color: C.label }}>
        {stopped ? <><Lock size={11} />{l} stopped</> : `${l} on`}
      </button>
    )
  }
  const wide = !useIsPhone()   // laptop: one line per fund
  return (
    <Screen k={'tg' + p.portfolioId} title="Targets" subtitle={dn(p.portfolioName)} onBack={back} footer={footer}>
      <div className="pb-6">
        <p className="mx-1 mt-1 mb-2.5 text-[11.5px] leading-snug" style={{ color: C.label }}>Set the share you want in each fund. Rebalance suggestions use these.</p>
        <Card className="px-3">
          {rows.map((r, i) => {
            const now = totalValue > 0 ? (r.currentValue / totalValue) * 100 : 0
            const off = r.targetAllocationPct > 0 && Math.abs(now - r.targetAllocationPct) > (p.rebalanceThreshold || 0.05) * 100
            return (
              <div key={r.schemeCode} className="py-3" style={i ? { borderTop: `1px solid ${C.line}` } : undefined}>
                <div className="flex items-center gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13.5px] font-medium text-slate-100">{splitFundName(r.fundName).main}</div>
                    <div className="mt-0.5 text-[11.5px] tabular-nums" style={{ color: off ? C.amber : C.label }}>{r.isNew ? 'New fund' : `Now ${now.toFixed(0)}%${r.units > 0 ? '' : ' · sold'}`}</div>
                  </div>
                  <div className="flex items-center overflow-hidden rounded-[10px] border" style={{ borderColor: '#2a3456' }}>
                    <button type="button" aria-label="Less" onClick={() => set(r.schemeCode, r.targetAllocationPct - 1)} className="h-[34px] w-[30px] text-[16px] text-slate-300">−</button>
                    <input inputMode="decimal" value={r.targetAllocationPct} onChange={(e) => set(r.schemeCode, e.target.value.replace(/[^0-9.]/g, ''))} aria-label="Target %"
                      className="w-[38px] bg-transparent text-right text-[14px] font-semibold tabular-nums text-slate-100 focus:outline-none" /><span className="pr-0.5 text-[13px] font-semibold text-slate-100">%</span>
                    <button type="button" aria-label="More" onClick={() => set(r.schemeCode, r.targetAllocationPct + 1)} className="h-[34px] w-[30px] text-[16px] text-slate-300">+</button>
                  </div>
                  {wide && !r.isNew && <div className="flex gap-1.5">{chip(r, 'sip')}{chip(r, 'lump')}</div>}
                  {!(r.units > 0) ? <button type="button" aria-label="Remove fund" onClick={() => remove(r.schemeCode)} className="p-1 text-slate-500"><Trash2 size={17} /></button> : <span className="w-[25px]" />}
                </div>
                {!wide && !r.isNew && <div className="mt-2 flex gap-1.5">{chip(r, 'sip')}{chip(r, 'lump')}</div>}
              </div>
            )
          })}
          {adding ? (
            <div className="space-y-2 py-3" style={{ borderTop: rows.length ? `1px solid ${C.line}` : undefined }}>
              <FundSearchInput value={newFund} onSelect={(f) => setNewFund(f.schemeCode ? f : null)} placeholder="Search fund to add..." />
              <div className="flex gap-2">
                <input inputMode="decimal" value={newTarget} onChange={(e) => setNewTarget(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="Target %"
                  className="h-10 w-28 rounded-xl border bg-transparent px-3 text-[14px] text-slate-100 focus:outline-none" style={{ borderColor: '#2a3456' }} />
                <button type="button" disabled={!newFund} onClick={add} className="h-10 flex-1 rounded-xl text-[13.5px] font-semibold text-white disabled:opacity-40" style={{ background: C.accent }}>Add</button>
                <button type="button" onClick={() => { setAdding(false); setNewFund(null) }} className="h-10 rounded-xl border px-3 text-[13px] text-slate-300" style={{ borderColor: '#2a3456' }}>Cancel</button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setAdding(true)} className="flex w-full items-center gap-2 py-3 text-[13.5px] font-medium" style={{ borderTop: rows.length ? `1px solid ${C.line}` : undefined, color: C.accent }}><Plus size={17} />Add a fund</button>
          )}
        </Card>
        {error && <p className="mx-1 mt-2 text-[12px] text-rose-400">{error}</p>}
        <p className="mx-1 mt-2 text-[11px] leading-snug" style={{ color: C.label }}>Stopping SIP or lump sum applies to this fund in every portfolio. A fund you still hold can't be removed: set its target to 0% to exit it.</p>
      </div>
    </Screen>
  )
}

// ── Insights: growth chart, allocation and the funds whose split is typed in by hand ──
const GREENS = ['#00b386', '#4cc9a6', '#8fdcc6', '#c2ece0', '#64748b']
function AllocBars({ title, list }) {
  if (!list?.length) return null
  return (
    <Card className="mt-2.5 px-3 py-2.5">
      <div className="pb-0.5 text-[11px] font-medium tracking-[0.1em]" style={{ color: C.label }}>{title.toUpperCase()}</div>
      {list.map((a, i) => (
        <div key={a.name} className="py-[7px]">
          <div className="flex justify-between text-[13px] text-slate-100"><span>{a.name}</span><b className="font-semibold font-medium tabular-nums">{a.pct.toFixed(a.pct < 10 ? 1 : 0)}%</b></div>
          <div className="mt-[5px] h-1.5 overflow-hidden rounded-full" style={{ background: C.border }}><div className="h-full rounded-full" style={{ width: `${Math.min(100, a.pct)}%`, background: GREENS[Math.min(i, GREENS.length - 1)] }} /></div>
        </div>
      ))}
    </Card>
  )
}
function GrowthScreen({ title, back, data, txns, breakdown, stats, fundsForDetails }) {
  const wide = !useIsPhone()   // laptop: chart and allocation side by side
  return (
    <Screen k={'g' + title} title="Insights" subtitle={title} onBack={back}>
      <div className="pb-6">
        <div className={wide && breakdown?.assetList?.length > 0 ? 'grid grid-cols-[1.55fr_1fr] items-start gap-4' : ''}><div>
        <Card className="mt-2 px-3 pt-3 pb-2">
          <div className="flex items-baseline justify-between">
            <div><div className="text-[20px] font-semibold tabular-nums text-slate-100">{formatINR(stats.current || 0)}</div><div className="mt-0.5 text-[11.5px]" style={{ color: C.label }}>Value vs money in</div></div>
            <div className="text-[13px] font-medium tabular-nums" style={{ color: (stats.totalPL || 0) >= 0 ? C.up : C.down }}>{(stats.totalPL || 0) >= 0 ? '▲' : '▼'} {Math.abs(stats.totalPLPct || 0).toFixed(2)}%</div>
          </div>
          <div className="-mx-1 mt-3">{data?.length >= 2 ? <JourneyChartLW data={data} txns={txns} height={260} compact formatMoney={formatINR} /> : <p className="py-14 text-center text-[13px]" style={{ color: C.label }}>Not enough history for a chart yet</p>}</div>
          {data?.length >= 2 && <p className="mt-2 text-[11.5px]" style={{ color: C.label }}>{wide ? 'Move the mouse across the chart to see any day. Scroll to zoom.' : 'Drag a finger across the chart to see any day. Pinch to zoom.'}</p>}
        </Card>
        </div><div>
        {breakdown?.assetList?.length > 0 && (<>
          {wide ? <div className="mt-2" /> : <SectionTitle>Allocation</SectionTitle>}
          <AllocBars title="Asset class" list={breakdown.assetList} />
          <AllocBars title="Market cap (equity)" list={breakdown.capList} />
          <AllocBars title="Where (equity)" list={breakdown.geoList} />
          {!breakdown.hasDetailedAlloc && <p className="mx-1 mt-2 text-[11.5px] leading-snug" style={{ color: C.label }}>Estimated from fund categories. Add each fund's split in Fund details for exact numbers.</p>}
        </>)}
        </div></div>
        {fundsForDetails?.length > 0 && (<>
          <SectionTitle right={(() => { const left = fundsForDetails.filter((f) => !f.done).length; return left ? <span className="rounded-md px-2 text-[11px] font-semibold leading-5" style={{ background: '#fbbf2426', color: C.amber }}>{left} to add</span> : null })()}>Fund details</SectionTitle>
          <div className="mt-1"><FundBreakdownPanel funds={fundsForDetails} wide={false} cols={wide ? 2 : 1} /></div>
        </>)}
      </div>
    </Screen>
  )
}

// ── 3. one fund (Groww-style "Investment details") ──
/** Long term (held over a year) and short term value of what is held now, first-in first-out. */
function holdingTerms(txns, nav) {
  const lots = []
  const list = txns.map((t) => ({ ...t, d: parseD(t.date) })).filter((t) => t.d).sort((a, b) => a.d - b.d)
  for (const t of list) {
    const u = Number(t.units) || 0
    if (String(t.type).toUpperCase() === 'SELL') {
      let left = u
      while (left > 1e-9 && lots.length) { const l = lots[0]; const take = Math.min(l.u, left); l.u -= take; left -= take; if (l.u <= 1e-9) lots.shift() }
    } else lots.push({ u, d: t.d })
  }
  const yearAgo = Date.now() - 365 * 864e5
  let lt = 0, st = 0
  for (const l of lots) (l.d.getTime() <= yearAgo ? (lt += l.u) : (st += l.u))
  return { lt: lt * nav, st: st * nav, ok: lots.length > 0 }
}

function KV({ k, v, cls = '', sub }) {
  return <div className="flex items-baseline justify-between gap-3 py-[7px]"><span className="text-[15px] text-[var(--ion-text-color)]">{k}{sub && <span className="text-[var(--ion-color-medium)]"> {sub}</span>}</span><span className={`text-[15px] font-medium tabular-nums text-right ${cls || 'text-[var(--ion-text-color)]'}`}>{v}</span></div>
}
const Dash = () => <div className="my-2 border-t border-dashed border-[var(--ion-color-step-250)]" />

function FundScreen({ h, portfolio, back, open, openGrowth, allFilteredTxns, setModal, onToggleLump, onToggleSip, onDeleteFund, onDeleteTxn, dn }) {
  const [menu, setMenu] = useState(null)
  const [txn, setTxn] = useState(null)
  const [all, setAll] = useState(false)
  const n = splitFundName(h.fundName)
  const txRef = useRef(null)
  const wide = !useIsPhone()   // laptop: details and transactions side by side
  const right = useMemo(() => <IonButton fill="clear" color="medium" className="cf-icon-btn" onClick={(e) => setMenu(e.nativeEvent)} aria-label="More"><MoreVertical size={22} /></IonButton>, [])
  const txns = allFilteredTxns.filter((t) => String(t.fundCode) === String(h.schemeCode || h.fundCode) && t.portfolioId === h.portfolioId)
    .map((t) => ({ ...t, d: parseD(t.date) })).sort((a, b) => (b.d || 0) - (a.d || 0))
  const below = Math.round((h.belowATHPct || 0) * 10) / 10
  const nav = Number(h.currentNav) || 0
  const terms = holdingTerms(txns, nav)
  const first = txns.map((t) => t.d).filter(Boolean).sort((a, b) => a - b)[0]
  const held = first ? (() => { const m = Math.max(0, Math.round((Date.now() - first) / (30.44 * 864e5))); return `${Math.floor(m / 12) ? `${Math.floor(m / 12)} yrs ` : ''}${m % 12} mo` })() : null
  const pos = usePositionReturns(useMemo(() => [h], [h]))[posKey(h)]
  const { assetAllocations } = useData()
  const code = String(h.schemeCode || h.fundCode || '')
  const alloc = (assetAllocations || []).find((a) => String(a.fundCode) === code)
  const folio = folioOf(txns)
  const { masked } = useMask()
  const realized = Number(h.realizedPL) || 0
  const sip = useSips().funds[posKey(h)]
  const invested = pos?.invested ?? h.investment ?? 0
  const stats = {
    current: h.currentValue, totalPL: (h.pl || 0) + realized, totalPLPct: invested > 0 ? (((h.pl || 0) + realized) / invested) * 100 : 0,
    invested, holdingsCost: h.investment || 0, unrealizedPL: h.pl || 0, unrealizedPLPct: h.investment > 0 ? (h.pl / h.investment) * 100 : 0,
    realizedPL: realized, realizedPLPct: invested > 0 ? (realized / invested) * 100 : 0,
  }
  const t = h.targetAllocationPct || 0
  const list = all ? txns : txns.slice(0, 8)
  const groups = []
  for (const x of list) { const k = x.d ? `${MONTHS[x.d.getMonth()].toUpperCase()} ${x.d.getFullYear()}` : 'EARLIER'; if (!groups.length || groups[groups.length - 1].k !== k) groups.push({ k, l: [] }); groups[groups.length - 1].l.push(x) }
  const row = (k, v, cls) => <div className="flex items-baseline justify-between gap-3 border-t py-2.5 first:border-t-0" style={{ borderColor: C.line }}><span className="text-[13px]" style={{ color: C.label }}>{k}</span><span className={`text-right text-[13px] font-medium tabular-nums ${cls || 'text-slate-100'}`}>{v}</span></div>
  return (
    <Screen k={h._key} title={n.main} subtitle={[dn(portfolio?.portfolioName || ''), n.plan].filter(Boolean).join(' · ')} onBack={back} right={right}>
      <div className="pb-6">
        <SummaryCard stats={stats} returns={pos} sip={fundSipLine(sip)} strip={[
          { I: LineChart, label: 'Insights', onClick: openGrowth },
          { I: ReceiptText, n: txns.length, label: 'Transactions', onClick: () => txRef.current?.scrollIntoView({ behavior: 'smooth' }) },
          { I: TrendingDown, n: below > 0 ? `${below.toFixed(1)}%` : '0%', label: 'Below high', color: below >= 5 ? '#34d399' : undefined },
          ...(t > 0 ? [{ I: Scale, n: `${(h.currentAllocationPct || 0).toFixed(0)}%`, label: `Target ${t.toFixed(0)}%`, onClick: () => open({ p: h.portfolioId, v: 'targets' }), color: Math.abs((h.currentAllocationPct || 0) - t) > 5 ? '#fbbf24' : undefined }] : []),
        ]} />

        <div className={wide ? 'grid grid-cols-2 items-start gap-3' : ''}><div>
        <Card className="mt-2.5 px-3 py-1.5">
          <div className="pt-2 pb-1 text-[11px] font-medium tracking-[0.1em]" style={{ color: C.label }}>DETAILS</div>
          {row('NAV · Avg NAV', `₹${nav.toFixed(2)} · ₹${Number(h.avgNav || 0).toFixed(2)}`)}
          {row('Units', Number(h.units).toLocaleString('en-IN', { maximumFractionDigits: 3 }))}
          {h.athNav > 0 && row('All-time high NAV', `₹${Number(h.athNav).toFixed(2)}${below > 0 ? ` (↓${below.toFixed(1)}%)` : ''}`, below >= 5 ? 'text-emerald-400' : '')}
          {terms.ok && row('Long / short term', `${formatINR(terms.lt)} / ${formatINR(terms.st)}`)}
          {(h.lumpsumRestricted || h.sipRestricted) && row('New money stopped', [h.lumpsumRestricted && 'Lump sum', h.sipRestricted && 'SIP'].filter(Boolean).join(', '), 'text-amber-400')}
          {folio && row('Folio', masked ? maskFolio(folio) : folio)}
          {first && row('Invested since', `${MONTHS[first.getMonth()]} ${first.getFullYear()}${held ? ` · ${held}` : ''}`)}
        </Card>

        <FundSplitCard alloc={alloc} onEdit={() => setModal({ classifyFund: { fund: { fundCode: code, fundName: h.fundName }, existing: alloc } })} />
        </div><div>

        <div ref={txRef} />
        <SectionTitle>Recent transactions</SectionTitle>
        {txns.length ? (
          <Card className="mt-2">
            {groups.map((g, gi) => (
              <div key={g.k}>
                <div className="px-3 pt-2.5 pb-1 text-[10.5px] font-semibold tracking-[0.1em]" style={{ color: C.label, background: '#151c33', borderTop: gi ? `1px solid ${C.line}` : 0 }}>{g.k}</div>
                {g.l.map((x, i) => {
                  const price = Number(x.price) || 0
                  return <TxnRow key={x.transactionId || i} first={!i} d={x.d} dateText={x.date} type={label(x)} units={x.units} price={price}
                    amount={x.totalAmount} sell={String(x.type).toUpperCase() === 'SELL'} since={price > 0 && nav > 0 ? ((nav - price) / price) * 100 : null} onClick={() => setTxn(x)} />
                })}
              </div>
            ))}
            {txns.length > 8 && <button type="button" onClick={() => setAll(!all)} className="w-full border-t py-3 text-[13px] font-medium" style={{ borderColor: C.line, color: C.accent }}>{all ? 'Show less' : `See all ${txns.length} transactions`}</button>}
          </Card>
        ) : <Card className="mt-2 px-4 py-6 text-center text-[13.5px] text-slate-400">No transactions yet</Card>}
        </div></div>
      </div>
      <IonPopover isOpen={!!menu} event={menu} onDidDismiss={() => setMenu(null)} alignment="end" className="cf-popover">
        <IonList lines="none">
          <IonItem><IonToggle checked={!!h.lumpsumRestricted} onIonChange={() => { setMenu(null); onToggleLump(h) }}>Stop lump sum<span className="block text-[12px] text-[var(--ion-color-medium)]">No new one-time money into this fund</span></IonToggle></IonItem>
          <IonItem><IonToggle checked={!!h.sipRestricted} onIonChange={() => { setMenu(null); onToggleSip(h) }}>Stop SIP<span className="block text-[12px] text-[var(--ion-color-medium)]">No new SIP into this fund</span></IonToggle></IonItem>
          <IonItem button detail={false} onClick={() => { setMenu(null); setModal({ moveFunds: h.portfolioId }) }}><span slot="start" className="text-slate-300"><ArrowLeftRight size={20} /></span><IonLabel>Move to another portfolio</IonLabel></IonItem>
          <IonItem button detail={false} onClick={() => { setMenu(null); onDeleteFund(h.portfolioId, h.schemeCode || h.fundCode, h.fundName) }}><span slot="start" className="text-rose-400"><Trash2 size={20} /></span><IonLabel color="danger">Delete fund</IonLabel></IonItem>
        </IonList>
      </IonPopover>
      <TxnSheet t={txn} onClose={() => setTxn(null)} onDeleteTxn={onDeleteTxn} />
    </Screen>
  )
}
