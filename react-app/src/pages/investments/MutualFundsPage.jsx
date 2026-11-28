import { useState, useMemo, useRef, useEffect, lazy, Suspense } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { FileUp, Plus, Minus, Pencil, TrendingUp, TrendingDown, Wallet, List, Layers, ChevronDown, ChevronRight, ArrowLeft, ArrowDownCircle, Repeat2, FolderInput, Settings2, MoreVertical, Trash2, Filter, PieChart as PieChartIcon, Lock, LockOpen, IndianRupee, Repeat, Scale, Gauge } from 'lucide-react'
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts'
import { formatINR, splitFundName } from '../../data/familyData'
import { useFamily } from '../../context/FamilyContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useMask } from '../../context/MaskContext'
import { useMaskText } from '../../hooks/useMaskText'
import Modal, { FormDateInput } from '../../components/Modal'
import MFPortfolioForm from '../../components/forms/MFPortfolioForm'
import MFInvestForm from '../../components/forms/MFInvestForm'
import MFRedeemForm from '../../components/forms/MFRedeemForm'
import MFSwitchForm from '../../components/forms/MFSwitchForm'
import MFMoveFundsDialog from '../../components/forms/MFMoveFundsDialog'
import MFAllocationManager from '../../components/forms/MFAllocationManager'
import MFRebalanceDialog from '../../components/forms/MFRebalanceDialog'
import MFBuyOpportunities from '../../components/forms/MFBuyOpportunities'
import { isClosedPortfolio } from '../../utils/mfClosed'
import FundAllocationForm from '../../components/forms/FundAllocationForm'
import PageLoading from '../../components/PageLoading'
import { isBuyOpportunity } from '../../utils/buyOpportunities'
import { buildFundsModel } from '../../utils/fundsDashboard'
import { folioOf } from '../../utils/folio'
import JourneyChartLW from '../../components/JourneyChart'
import ImportNudge from '../../components/ImportNudge'
import MFTabs from '../../components/MFTabs'
import SummaryCards, { toneOf } from '../../components/SummaryCards'
import { useFundBreakdown, useImportDue, useBreakdownTodo, MFTodoCards, FundBreakdownDialog, FundBreakdownPanel } from '../../components/MFTodo'
import { useIsPhone } from '../../components/native'
const MutualFundsPhone = lazy(() => import('./MutualFundsPhone'))
const PhoneTrade = lazy(() => import('../../phone/PhoneTrade'))

// Strip PFL- prefix for display
const displayName = (name) => name?.replace(/^PFL-/, '') || name

// Infer asset category from fund name (client-side fallback when server category is missing)
function inferCategory(name) {
  if (!name) return 'Other'
  const n = name.toLowerCase()
  if (n.includes('gold') || n.includes('silver') || n.includes('commodity')) return 'Commodity'
  if (n.includes('liquid') || n.includes('money market') || n.includes('overnight')) return 'Liquid'
  if (n.includes('gilt') || n.includes('government securities') || n.includes('constant maturity')) return 'Gilt'
  if (n.includes('elss') || n.includes('tax saver')) return 'ELSS'
  if (n.includes('debt') || n.includes('bond') || n.includes('income fund') || n.includes('corporate bond') ||
      n.includes('banking & psu') || n.includes('short duration') || n.includes('medium duration') ||
      n.includes('long duration') || n.includes('short term') || n.includes('medium term') ||
      n.includes('floater') || n.includes('floating rate') || n.includes('credit') ||
      n.includes('accrual') || n.includes('savings fund') || n.includes('ultra short')) return 'Debt'
  if (n.includes('multi asset')) return 'Multi-Asset'
  if (n.includes('hybrid') || n.includes('balanced') || n.includes('dynamic asset') ||
      n.includes('arbitrage') || n.includes('retirement') ||
      n.includes('children') || n.includes('pension')) return 'Hybrid'
  if (n.includes('equity') || n.includes('flexi cap') || n.includes('large cap') || n.includes('mid cap') ||
      n.includes('small cap') || n.includes('multi cap') || n.includes('focused') || n.includes('contra') ||
      n.includes('value fund') || n.includes('thematic') || n.includes('sectoral') ||
      n.includes('consumption') || n.includes('infrastructure') || n.includes('pharma') ||
      n.includes('healthcare') || n.includes('technology') || n.includes('fmcg') ||
      n.includes('mnc') || n.includes('opportunities fund') || n.includes('midcap') ||
      n.includes('smallcap') || n.includes('largecap') || n.includes('large & mid')) return 'Equity'
  if (n.includes('index') || n.includes('etf') || n.includes('nifty') || n.includes('sensex')) return 'Index'
  if (n.includes('fund of fund') || n.includes('fof')) return 'Hybrid'
  if (n.includes('aggressive') || n.includes('conservative')) return 'Hybrid'
  return 'Other'
}

// Asset class, market cap & geography colors
const ASSET_CLS_COLOR = { Equity: '#8b5cf6', Debt: '#0ea5e9', Cash: '#2dd4bf', Commodities: '#eab308', 'Real Estate': '#f97316', Other: '#94a3b8' }
const CAP_CLS_COLOR = { Giant: '#6366f1', Large: '#3b82f6', Mid: '#f59e0b', Small: '#ef4444', Micro: '#ec4899' }
const GEO_CLS_COLOR = { India: '#f97316', Global: '#06b6d4' }
// Tailwind bg versions for bar/legend dots
const ASSET_BG = { Equity: 'bg-violet-500', Debt: 'bg-sky-500', Cash: 'bg-teal-400', Commodities: 'bg-yellow-500', 'Real Estate': 'bg-orange-500', Other: 'bg-slate-400' }
const CAP_BG = { Giant: 'bg-indigo-500', Large: 'bg-blue-500', Mid: 'bg-amber-500', Small: 'bg-rose-500', Micro: 'bg-pink-500' }
const GEO_BG = { India: 'bg-orange-500', Global: 'bg-cyan-500' }

// Parse date string (handles dd/MM/yyyy from GAS, ISO, and Date objects)
function parseDate(d) {
  if (!d) return null
  if (d instanceof Date) return isNaN(d.getTime()) ? null : d
  const s = String(d)
  // dd/MM/yyyy or dd/MM/yyyy HH:mm:ss
  const ddmm = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  if (ddmm) return new Date(Number(ddmm[3]), Number(ddmm[2]) - 1, Number(ddmm[1]))
  const parsed = new Date(s)
  return isNaN(parsed.getTime()) ? null : parsed
}

// NAV date as a small "10 Oct"; amber when it is more than 4 days old (weekends and holidays have no new NAV)
function navDateBit(h) {
  if (!h?.navDate) return null
  const d = new Date(h.navDate + 'T00:00:00')
  if (isNaN(d)) return null
  const old = (Date.now() - d.getTime()) / 864e5 > 4
  return { text: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), old }
}

// XIRR calculator — Newton-Raphson on cash flows [{ date, amount }]
function computeXIRR(cashFlows) {
  if (cashFlows.length < 2) return null
  const d0 = cashFlows[0].date
  const days = cashFlows.map(cf => (cf.date - d0) / (365.25 * 86400000))
  const f = (r) => cashFlows.reduce((s, cf, i) => s + cf.amount / Math.pow(1 + r, days[i]), 0)
  const df = (r) => cashFlows.reduce((s, cf, i) => s + (-days[i] * cf.amount) / Math.pow(1 + r, days[i] + 1), 0)
  let rate = 0.1
  for (let i = 0; i < 100; i++) {
    const fVal = f(rate)
    const dfVal = df(rate)
    if (Math.abs(dfVal) < 1e-10) break
    const newRate = rate - fVal / dfVal
    if (Math.abs(newRate - rate) < 1e-7) return newRate
    rate = newRate
    if (rate < -0.99) return null
  }
  return Math.abs(f(rate)) < 1 ? rate : null
}

// ATH color coding (matching email report)
function athColor(pct) {
  if (pct >= 20) return { color: '#c62828', fontWeight: 700 }
  if (pct >= 10) return { color: '#d84315', fontWeight: 700 }
  if (pct >= 5) return { color: '#e67e00', fontWeight: 600 }
  if (pct >= 1) return { color: '#b8860b', fontWeight: 600 }
  return { color: 'var(--text-dim)', fontWeight: 400 }
}

// transactions in the shape the value-over-time line needs
function toValueTxns(txns) {
  return (txns || []).map((t) => ({ date: parseDate(t.date)?.getTime() || 0, fundCode: String(t.fundCode || ''), type: t.type, units: Number(t.units) || 0, price: Number(t.price) || 0 })).filter((t) => t.date && t.units > 0)
}
const MONTHS_ = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
function dayLabel(d) { return `${d.getDate()} ${MONTHS_[d.getMonth()]} ${String(d.getFullYear()).slice(2)}` }

/**
 * Points for the Investment Journey chart: net money put in over time.
 * Purchases add, withdrawals subtract; switches / STPs and dividend reinvestment move money
 * between funds, so they don't change the line (they still show in the tooltip).
 * The last point is today, with the current value.
 */
function buildJourney(txns, currentValue) {
  const sorted = (txns || [])
    .map((t) => ({ ...t, _date: parseDate(t.date) }))
    .filter((t) => t._date && Number(t.totalAmount) > 0)
    .sort((a, b) => a._date - b._date)
  const groups = []
  const byDay = {}
  let invested = 0
  sorted.forEach((t) => {
    const isBuy = t.type === 'BUY'
    const tt = String(t.transactionType || '').toUpperCase()
    const internal = tt === 'SWITCH' || tt === 'DIVIDEND'
    if (!internal) invested += isBuy ? Number(t.totalAmount) : -Number(t.totalAmount)
    const key = t._date.toDateString()
    let g = byDay[key]
    if (!g) {
      g = byDay[key] = { t: new Date(t._date.getFullYear(), t._date.getMonth(), t._date.getDate()).getTime(), date: dayLabel(t._date), invested: 0, txns: [], hasBuy: false, hasSell: false }
      groups.push(g)
    }
    g.invested = Math.round(invested)
    g.txns.push({
      fundName: splitFundName(t.fundName || '').main,
      portfolioName: displayName(t.portfolioName || ''),
      txnType: internal ? (tt === 'SWITCH' ? (isBuy ? 'SWITCH IN' : 'SWITCH OUT') : 'DIVIDEND') : (t.transactionType || t.type),
      type: t.type,
      amount: Math.round(t.totalAmount),
      units: Math.round((t.units || 0) * 1000) / 1000,
      realizedPL: !isBuy && !internal ? Math.round(t.gainLoss || 0) : null,
      isBuy,
    })
    if (!internal) { if (isBuy) g.hasBuy = true; else g.hasSell = true }
  })
  if (!groups.length) return []
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const last = groups[groups.length - 1]
  if (last.t >= today.getTime()) last.currentValue = Math.round(currentValue || 0)
  else groups.push({ t: today.getTime(), date: 'Today', invested: last.invested, txns: [], now: true, currentValue: Math.round(currentValue || 0) })
  return groups
}


/** Goals a portfolio is linked to. Chips are spans (not buttons) because some rows are buttons themselves. */
function GoalChips({ pid, big, goalLinks, navigate, mt }) {
  const l = goalLinks[pid]
  if (!l?.length) return big ? <span><span className="font-semibold">Goals:</span> not used for goals</span> : null
  const open = (e, id) => { e.stopPropagation(); e.preventDefault(); navigate(`/goals/plan/${encodeURIComponent(id)}`) }
  return (
    <span className={`inline-flex flex-wrap items-center gap-1 ${big ? '' : 'mt-1'}`}>
      {big && <span className="font-semibold">Goals:</span>}
      {l.map((x) => (
        <span key={x.goal.goalId} role="button" tabIndex={0} title="Open this goal"
          onClick={(e) => open(e, x.goal.goalId)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') open(e, x.goal.goalId) }}
          className="cursor-pointer text-[11px] font-semibold px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-400 hover:bg-violet-500/20">
          🎯 {mt(x.goal.goalName)} · {x.pct}%
        </span>
      ))}
      
    </span>
  )
}

/** Phones: Groww-style holdings header. Current value big, invested and total returns under it, XIRR and SIP in
 *  one line; realized / unrealized / CAGR / holdings cost on "More". */
function MobileSummary({ stats, returns, navigate }) {
  const [more, setMore] = useState(false)
  const up = stats.totalPL >= 0
  const sign = (v) => (v >= 0 ? '+' : '')
  const pct = (v) => (v == null ? '—' : `${(v * 100).toFixed(1)}%`)
  return (
    <div className="sm:hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] px-4 pt-4 pb-3">
      <p className="text-xs text-[var(--text-dim)]">Current value</p>
      <p className="text-[30px] font-bold text-[var(--text-primary)] tabular-nums leading-tight">{formatINR(stats.current)}</p>
      <div className="mt-3 grid grid-cols-2 gap-3 text-[13px] tabular-nums">
        <div><p className="text-[var(--text-dim)]">Invested</p><p className="font-semibold text-[var(--text-secondary)]">{formatINR(stats.invested)}</p></div>
        <div className="text-right"><p className="text-[var(--text-dim)]">Total returns</p><p className={`font-semibold ${up ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>{sign(stats.totalPL)}{formatINR(stats.totalPL)} ({sign(stats.totalPLPct)}{stats.totalPLPct.toFixed(1)}%)</p></div>
      </div>
      <div className="mt-3 pt-3 border-t border-[var(--border-light)] flex items-center justify-between text-[13px] tabular-nums">
        <span className="text-[var(--text-dim)]">XIRR {returns?.xirr == null ? <button onClick={() => navigate('/import')} className="underline text-violet-400">import statement</button> : <><b className={returns.xirr >= 0 ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}>{pct(returns.xirr)}</b>{returns?.cagr != null && <> · CAGR <b className={returns.cagr >= 0 ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}>{pct(returns.cagr)}</b></>}</>}</span>
        <span className="text-[var(--text-dim)]">SIP <b className="text-[var(--text-secondary)]">{formatINR(stats.monthlySIP)}</b>/mo</span>
        <button type="button" onClick={() => setMore((v) => !v)} className="flex items-center gap-0.5 text-violet-400 font-semibold">{more ? 'Less' : 'More'}<ChevronDown size={14} className={more ? 'rotate-180' : ''} /></button>
      </div>
      {more && (
        <div className="mt-2 divide-y divide-[var(--border-light)] text-[13px] tabular-nums">
          {[
            ['Unrealized P&L', `${sign(stats.unrealizedPL)}${formatINR(stats.unrealizedPL)} (${sign(stats.unrealizedPLPct)}${stats.unrealizedPLPct.toFixed(1)}%)`, stats.unrealizedPL >= 0],
            ['Realized P&L', `${sign(stats.realizedPL)}${formatINR(stats.realizedPL)}`, stats.realizedPL >= 0],
            ['CAGR', pct(returns?.cagr), returns?.cagr == null ? null : returns.cagr >= 0],
            ['Holdings cost', formatINR(stats.holdingsCost), null],
            ['Funds with SIP', String(stats.sipFunds || 0), null],
          ].map(([k, v, good]) => (
            <div key={k} className="flex justify-between py-2"><span className="text-[var(--text-dim)]">{k}</span><span className={`font-semibold ${good == null ? 'text-[var(--text-secondary)]' : good ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>{v}</span></div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function MutualFundsPage() {
  const navigate = useNavigate()
  const { selectedMember } = useFamily()
  const {
    mfPortfolios, mfHoldings, mfTransactions,
    activeMembers, activeInvestmentAccounts,
    addMFPortfolio, updateMFPortfolio, deleteMFPortfolio,
    investMF, redeemMF, switchMF, updateHoldingAllocations, toggleLumpsumRestricted, toggleSipRestricted,
    deleteMFTransaction, editMFTransaction, deleteFundFromPortfolio,
    assetAllocations, updateAssetAllocation, goalList, goalPortfolioMappings,
  } = useData()

  const { showToast, showBlockUI, hideBlockUI } = useToast()
  const confirm = useConfirm()
  const { mv } = useMask()
  const mt = useMaskText()
  const dn = (n) => mt(displayName(n))
  // goals each portfolio is linked to (with the share), shown on the list and the portfolio page
  const goalLinks = useMemo(() => {
    const byId = Object.fromEntries((goalList || []).filter((g) => g.isActive !== false && g.status !== 'Achieved').map((g) => [g.goalId, g]))
    const m = {}
    ;(goalPortfolioMappings || []).forEach((x) => { const g = byId[x.goalId]; if (g && Number(x.allocationPct) > 0) (m[x.portfolioId] = m[x.portfolioId] || []).push({ goal: g, pct: Number(x.allocationPct) }) })
    return m
  }, [goalList, goalPortfolioMappings])
  const chipProps = { goalLinks, navigate, mt }

  const [modal, setModal] = useState(null)
  const [bdOpen, setBdOpen] = useState(false)   // the list of funds and their breakdown
  // the open portfolio / fund live in the URL (?p=…&f=…), so the phone's Back button and the app bar's back arrow work
  const [sp, setSp] = useSearchParams()
  const selectedPortfolioId = sp.get('p') || 'all'
  const setSelectedPortfolioId = (id) => {
    if ((id || 'all') === selectedPortfolioId) return
    const q = new URLSearchParams(sp); q.delete('f')
    if (!id || id === 'all') q.delete('p'); else q.set('p', id)
    setSp(q)
  }
  const isPhone = useIsPhone()
  const [subTab, setSubTab] = useState('holdings')
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [showClosed, setShowClosed] = useState(false)
  const [txnFundFilter, setTxnFundFilter] = useState('all')
  const [txnMenuOpen, setTxnMenuOpen] = useState(null) // transactionId of open menu
  const [breakdownOpen, setBreakdownOpen] = useState(true)
  const fkey = sp.get('f')
  const setFundDetailHolding = (h) => {
    const q = new URLSearchParams(sp)
    if (h) { q.set('f', h.holdingId || `${h.portfolioId}::${h.schemeCode || h.fundCode}`); setSp(q) }
    else if (q.has('f')) { if (window.history.state?.idx > 0) window.history.back(); else { q.delete('f'); setSp(q, { replace: true }) } }
  }

  // Enrich portfolios: resolve investmentAccountId, ownerId & ownerName from investment accounts
  const enrichedPortfolios = useMemo(() => {
    if (!mfPortfolios) return []
    return mfPortfolios.filter((p) => p.status !== 'Inactive').map((p) => {
      // GAS may store name label instead of ID in investmentAccountId
      let account = activeInvestmentAccounts.find((a) => a.accountId === p.investmentAccountId)
      if (!account && p.investmentAccountId) {
        account = activeInvestmentAccounts.find((a) =>
          `${a.accountName} - ${a.platformBroker}` === p.investmentAccountId
        )
      }
      const resolvedOwnerId = account?.memberId || p.ownerId || ''
      const member = resolvedOwnerId ? activeMembers.find((m) => m.memberId === resolvedOwnerId) : null
      return {
        ...p,
        investmentAccountId: account?.accountId || p.investmentAccountId,
        ownerId: resolvedOwnerId,
        ownerName: member?.memberName || p.ownerName || '',
        platform: account?.platformBroker || p.investmentAccountName || '—',
        clientId: account?.accountClientId || '—',
      }
    })
  }, [mfPortfolios, activeInvestmentAccounts, activeMembers])

  // Filter portfolios by member
  const portfolios = useMemo(() => {
    if (!enrichedPortfolios.length) return []
    return selectedMember === 'all' ? enrichedPortfolios : enrichedPortfolios.filter((p) => p.ownerId === selectedMember)
  }, [enrichedPortfolios, selectedMember])

  // Per-portfolio computed data
  const portfolioData = useMemo(() => {
    if (!mfHoldings) return []
    return portfolios.map((p) => {
      const holdings = mfHoldings.filter((h) => h.portfolioId === p.portfolioId)
      const txns = (mfTransactions || []).filter((t) => t.portfolioId === p.portfolioId)
      // a fund with no units that has transactions is sold (not "planned"): not counted, not listed under holdings
      const traded = new Set(txns.map((t) => String(t.fundCode || '')))
      const closed = isClosedPortfolio(p, mfHoldings, mfTransactions || [])
      // only in a closed portfolio are its sold funds left out (an open portfolio shows them as before)
      const sold = closed ? holdings.filter((h) => !(Number(h.units) > 0) && traded.has(String(h.fundCode || ''))) : []
      // money put in (purchases and SIPs, no switches): the base for a closed portfolio's returns
      const grossBuys = txns.reduce((s, t) => s + (t.type === 'BUY' && !/^(SWITCH|DIVIDEND)$/i.test(String(t.transactionType || '')) ? Number(t.totalAmount) || 0 : 0), 0)
      return {
        ...p, holdings, txns,
        fundCount: holdings.length - sold.length,
        soldCodes: new Set(sold.map((h) => String(h.fundCode || ''))),
        closed,   // everything sold: kept for its profit history, listed apart
        grossBuys,
      }
    })
  }, [portfolios, mfHoldings, mfTransactions])

  // XIRR / CAGR for the selected view: same rules as the All Funds dashboard (hidden when history is incomplete)
  const returns = useMemo(() => {
    if (!mfHoldings) return null
    const scope = selectedPortfolioId === 'all' ? portfolios : portfolios.filter((p) => p.portfolioId === selectedPortfolioId)
    if (!scope.length) return null
    try {
      return buildFundsModel({ portfolios: scope, holdings: mfHoldings, transactions: mfTransactions || [], withBreakdown: false }).totals
    } catch { return null }
  }, [portfolios, selectedPortfolioId, mfHoldings, mfTransactions])
  const RETURNS_WHY = {
    'no-history': 'Some holdings have no purchase history. Import your statement or add the earlier transactions.',
    'opening-balance': 'Some holdings were added with a recent date instead of the real purchase date.',
    'too-new': 'Less than three months of history.',
    'funds-unreliable': 'Some funds here have incomplete purchase history, so this is hidden. Import your statement to fix it.',
    'nav-missing': 'Today\'s NAV is missing for a fund here (it shows "Fund not found"), so this is hidden until the fund list refreshes.',
  }
  const returnsWhy = (r) => {
    const base = RETURNS_WHY[r?.returnsReason] || 'Not enough history yet'
    const names = r?.unreliableFunds || []
    return names.length ? `${base} Funds: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` +${names.length - 3} more` : ''}` : base
  }
  const ratePct = (v) => (v == null || !Number.isFinite(v) ? 'N/A' : `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`)

  // Stats for selected view
  const stats = useMemo(() => {
    const source = selectedPortfolioId === 'all' ? portfolioData : portfolioData.filter((p) => p.portfolioId === selectedPortfolioId)
    // closed portfolios (everything sold) add their realized profit, not their "money in": for them that is buys minus
    // sells (often below zero), which would shrink the base of every %. Their % base is what they bought.
    const onlyClosed = source.length > 0 && source.every((p) => p.closed)
    const invested = onlyClosed ? source.reduce((s, p) => s + p.grossBuys, 0) : source.reduce((s, p) => s + (p.closed ? 0 : p.totalInvestment), 0)
    const pctBase = onlyClosed ? invested : invested + source.reduce((s, p) => s + (p.closed ? p.grossBuys : 0), 0)
    const current = source.reduce((s, p) => s + p.currentValue, 0)
    const unrealizedPL = source.reduce((s, p) => s + p.unrealizedPL, 0)
    const realizedPL = source.reduce((s, p) => s + p.realizedPL, 0)
    const totalPL = unrealizedPL + realizedPL
    const totalPLPct = pctBase > 0 ? (totalPL / pctBase) * 100 : 0
    const unrealizedPLPct = pctBase > 0 ? (unrealizedPL / pctBase) * 100 : 0
    const realizedPLPct = pctBase > 0 ? (realizedPL / pctBase) * 100 : 0
    // Monthly SIP total from holdings
    const relevantHoldings = !mfHoldings ? [] : selectedPortfolioId === 'all'
      ? mfHoldings.filter((h) => source.some((p) => p.portfolioId === h.portfolioId))
      : mfHoldings.filter((h) => h.portfolioId === selectedPortfolioId)
    const monthlySIP = relevantHoldings.reduce((s, h) => s + (h.ongoingSIP || 0), 0)
    const funds = new Set(relevantHoldings.filter((h) => !(source.find((p) => p.portfolioId === h.portfolioId)?.soldCodes || new Set()).has(String(h.fundCode || ''))).map((h) => h.fundCode)).size
    const sipFunds = relevantHoldings.filter((h) => (h.ongoingSIP || 0) > 0).length
    // what the funds held today cost (includes profit booked earlier and put back in, e.g. via switches)
    const holdingsCost = relevantHoldings.filter((h) => (h.units || 0) > 0).reduce((s, h) => s + (Number(h.investment) || 0), 0)
    const unrealizedOnCostPct = holdingsCost > 0 ? (unrealizedPL / holdingsCost) * 100 : unrealizedPLPct
    return { invested, current, unrealizedPL, unrealizedPLPct: unrealizedOnCostPct, realizedPL, realizedPLPct, totalPL, totalPLPct, funds, monthlySIP, sipFunds, holdingsCost }
  }, [portfolioData, selectedPortfolioId, mfHoldings])

  // Holdings & transactions for selected view
  const holdings = useMemo(() => {
    if (!mfHoldings) return []
    if (selectedPortfolioId === 'all') return mfHoldings.filter((h) => portfolios.some((p) => p.portfolioId === h.portfolioId))
    return mfHoldings.filter((h) => h.portfolioId === selectedPortfolioId)
  }, [mfHoldings, portfolios, selectedPortfolioId])

  const allFilteredTxns = useMemo(() => {
    if (!mfTransactions) return []
    const txns = selectedPortfolioId === 'all'
      ? mfTransactions.filter((t) => portfolios.some((p) => p.portfolioId === t.portfolioId))
      : mfTransactions.filter((t) => t.portfolioId === selectedPortfolioId)
    return txns.sort((a, b) => (parseDate(b.date) || 0) - (parseDate(a.date) || 0))
  }, [mfTransactions, portfolios, selectedPortfolioId])

  // Unique fund names for filter
  const txnFundNames = useMemo(() => {
    const names = new Set()
    allFilteredTxns.forEach((t) => { if (t.fundName) names.add(t.fundName) })
    return [...names].sort()
  }, [allFilteredTxns])

  const transactions = useMemo(() => {
    if (txnFundFilter === 'all') return allFilteredTxns
    return allFilteredTxns.filter((t) => t.fundName === txnFundFilter)
  }, [allFilteredTxns, txnFundFilter])

  // Current NAV lookup for unrealized P&L on BUY transactions
  const currentNavMap = useMemo(() => {
    if (!holdings) return {}
    const map = {}
    holdings.forEach((h) => { if (h.currentNav > 0) map[`${h.portfolioId}:${h.fundCode}`] = h.currentNav })
    return map
  }, [holdings])

  // Enrich holdings with dynamic allocation % (rebalance logic moved to dialog)
  const enrichedHoldings = useMemo(() => {
    const portfolioTotals = {}
    holdings.forEach((h) => {
      portfolioTotals[h.portfolioId] = (portfolioTotals[h.portfolioId] || 0) + h.currentValue
    })

    return holdings.map((h) => {
      const totalValue = portfolioTotals[h.portfolioId] || 0
      const currentAllocationPct = totalValue > 0 ? (h.currentValue / totalValue) * 100 : 0
      const plPct = h.investment > 0 ? (h.pl / h.investment) * 100 : 0
      const _key = h.holdingId || `${h.portfolioId}::${h.schemeCode || h.fundCode}`
      return { ...h, currentAllocationPct, plPct, _key }
    })
  }, [holdings])

  const fundDetailHolding = fkey ? (enrichedHoldings.find((h) => h._key === fkey || h.holdingId === fkey) || null) : null

  // Group holdings by portfolio (for "All" view)
  const holdingsByPortfolio = useMemo(() => {
    if (selectedPortfolioId !== 'all') return null
    const groups = []
    const seen = {}
    enrichedHoldings.forEach((h) => {
      if (!seen[h.portfolioId]) {
        seen[h.portfolioId] = { portfolioId: h.portfolioId, holdings: [] }
        groups.push(seen[h.portfolioId])
      }
      seen[h.portfolioId].holdings.push(h)
    })
    return groups
  }, [enrichedHoldings, selectedPortfolioId])

  // Per-portfolio indicator counts (buy opp + rebalance)
  const portfolioIndicators = useMemo(() => {
    if (!mfHoldings) return {}
    const indicators = {}
    portfolioData.forEach((p) => {
      const pHoldings = mfHoldings.filter((h) => h.portfolioId === p.portfolioId && h.units > 0)
      const totalValue = pHoldings.reduce((s, h) => s + h.currentValue, 0)
      const threshold = (p.rebalanceThreshold || 0.05) * 100

      let buyOpp = 0
      let rebalance = 0
      pHoldings.forEach((h) => {
        if (isBuyOpportunity(h)) buyOpp++
        if (!p.skipRebalance) {
          const currentPct = totalValue > 0 ? (h.currentValue / totalValue) * 100 : 0
          if (h.targetAllocationPct > 0 && Math.abs(currentPct - h.targetAllocationPct) > threshold) rebalance++
        }
      })
      indicators[p.portfolioId] = { buyOpp, rebalance }
    })
    return indicators
  }, [portfolioData, mfHoldings])

  // Counts for current selection (aggregate when "all")
  const currentIndicators = useMemo(() => {
    if (selectedPortfolioId !== 'all') return portfolioIndicators[selectedPortfolioId] || { buyOpp: 0, rebalance: 0 }
    let buyOpp = 0, rebalance = 0
    Object.values(portfolioIndicators).forEach((ind) => { buyOpp += ind.buyOpp; rebalance += ind.rebalance })
    return { buyOpp, rebalance }
  }, [selectedPortfolioId, portfolioIndicators])

  // Asset class, market cap & geography breakdown for selected portfolio(s)
  const breakdown = useMemo(() => {
    if (!holdings.length) return null

    const allocMap = {}
    if (assetAllocations) {
      for (const a of assetAllocations) {
        allocMap[a.fundCode] = { asset: a.assetAllocation, equity: a.equityAllocation, geo: a.geoAllocation }
      }
    }

    const asset = { Equity: 0, Debt: 0, Cash: 0, Commodities: 0, 'Real Estate': 0, Other: 0 }
    const cap = { Giant: 0, Large: 0, Mid: 0, Small: 0, Micro: 0 }
    const geo = { India: 0, Global: 0 }
    let totalValue = 0
    let hasDetailedAlloc = false
    const seenFundCodes = new Set()
    const configuredFundCodes = new Set()

    for (const h of holdings) {
      if (h.units <= 0) continue
      totalValue += h.currentValue
      const code = h.fundCode || h.schemeCode
      seenFundCodes.add(code)
      const alloc = allocMap[code]

      if (alloc?.asset) {
        hasDetailedAlloc = true
        configuredFundCodes.add(code)
        for (const [cls, pct] of Object.entries(alloc.asset)) {
          const val = h.currentValue * (pct / 100)
          if (cls in asset) asset[cls] += val
          else if (cls === 'Gold') asset.Commodities += val
          else asset.Other += val
        }
        if (alloc.equity) {
          const eqBase = h.currentValue * ((alloc.asset.Equity || 0) / 100)
          for (const [sz, pct] of Object.entries(alloc.equity)) {
            const val = eqBase * (pct / 100)
            if (sz in cap) cap[sz] += val
            else if (sz === 'Large Cap') cap.Large += val
            else if (sz === 'Mid Cap') cap.Mid += val
            else if (sz === 'Small Cap') cap.Small += val
            else cap.Small += val // unknown → Small
          }
        }
        if (alloc.geo) {
          const eqBase = h.currentValue * ((alloc.asset.Equity || 0) / 100)
          for (const [region, pct] of Object.entries(alloc.geo)) {
            const val = eqBase * (pct / 100)
            if (region in geo) geo[region] += val
            else geo.Global += val
          }
        }
      } else {
        let cat = h.category
        if (!cat || cat === 'Other') cat = inferCategory(h.fundName)
        if (cat === 'Equity' || cat === 'ELSS' || cat === 'Index') asset.Equity += h.currentValue
        else if (cat === 'Debt' || cat === 'Gilt') asset.Debt += h.currentValue
        else if (cat === 'Liquid') asset.Cash += h.currentValue
        else if (cat === 'Commodity') asset.Commodities += h.currentValue
        else if (cat === 'Multi-Asset') { asset.Equity += h.currentValue * 0.50; asset.Debt += h.currentValue * 0.30; asset.Commodities += h.currentValue * 0.20 }
        else if (cat === 'Hybrid' || cat === 'FoF') { asset.Equity += h.currentValue * 0.65; asset.Debt += h.currentValue * 0.35 }
        else asset.Other += h.currentValue
      }
    }

    if (totalValue === 0) return null

    const toList = (obj, colorMap) => Object.entries(obj)
      .filter(([, v]) => v > 0)
      .sort(([, a], [, b]) => b - a)
      .map(([name, value]) => ({ name, value, pct: (value / totalValue) * 100, fill: colorMap[name] || '#94a3b8' }))

    const assetList = toList(asset, ASSET_CLS_COLOR)
    const capRaw = Object.values(cap).reduce((s, v) => s + v, 0)
    const capList = capRaw > 0
      ? Object.entries(cap).filter(([, v]) => v > 0).sort(([, a], [, b]) => b - a)
          .map(([name, value]) => ({ name, value, pct: (value / capRaw) * 100, fill: CAP_CLS_COLOR[name] || '#94a3b8' }))
      : []
    const geoRaw = Object.values(geo).reduce((s, v) => s + v, 0)
    const geoList = geoRaw > 0
      ? Object.entries(geo).filter(([, v]) => v > 0).sort(([, a], [, b]) => b - a)
          .map(([name, value]) => ({ name, value, pct: (value / geoRaw) * 100, fill: GEO_CLS_COLOR[name] || '#94a3b8' }))
      : []

    return { assetList, capList, geoList, hasDetailedAlloc, configuredCount: configuredFundCodes.size, totalFunds: seenFundCodes.size }
  }, [holdings, assetAllocations])

  // Unique funds across selected holdings for Allocations tab
  const uniqueFunds = useMemo(() => {
    if (!holdings.length) return []
    const map = {}
    holdings.forEach(h => {
      if (!h.fundCode && !h.schemeCode) return
      if (h.units <= 0) return
      const code = (h.fundCode || h.schemeCode).toString()
      if (!map[code]) map[code] = { fundCode: code, fundName: h.fundName || '' }
    })
    return Object.values(map).sort((a, b) => a.fundName.localeCompare(b.fundName))
  }, [holdings])

  // "Classify funds" placeholders: open the Fund Breakdown tab (in All view, the first portfolio with a fund not yet classified)
  const goBreakdown = () => {
    if (selectedPortfolioId === 'all') { openBreakdown(); return }   // All view: every fund and its breakdown in one place
    setSubTab('breakdown')
    setTimeout(() => document.getElementById('mf-subtabs')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150)
  }

  // Portfolio insights — XIRR, ATH drawdown, top/bottom performers, concentration
  const insights = useMemo(() => {
    if (!holdings.length) return null
    const activeHoldings = enrichedHoldings.filter(h => h.units > 0)
    const totalValue = activeHoldings.reduce((s, h) => s + h.currentValue, 0)
    if (totalValue === 0) return null

    // ATH Analysis — weighted average drawdown (only 5%+ below ATH is meaningful)
    const athHoldings = activeHoldings.filter(isBuyOpportunity)
    const weightedDrawdown = athHoldings.length > 0
      ? athHoldings.reduce((s, h) => s + (h.belowATHPct * h.currentValue), 0) / totalValue
      : 0
    const athSorted = [...athHoldings].sort((a, b) => b.belowATHPct - a.belowATHPct)

    // Top/Bottom performers by P&L%
    const withPL = activeHoldings.filter(h => h.investment > 0)
    const topPerformers = [...withPL].sort((a, b) => b.plPct - a.plPct).slice(0, 5)
    const bottomPerformers = [...withPL].sort((a, b) => a.plPct - b.plPct).slice(0, 5)

    // Concentration — top 5 holdings by value
    const byConcen = [...activeHoldings].sort((a, b) => b.currentValue - a.currentValue)
    const top5Value = byConcen.slice(0, 5).reduce((s, h) => s + h.currentValue, 0)
    const top5Pct = totalValue > 0 ? (top5Value / totalValue) * 100 : 0
    const concentration = byConcen.slice(0, 5).map(h => ({
      ...h, pctOfTotal: totalValue > 0 ? (h.currentValue / totalValue) * 100 : 0
    }))

    // XIRR from transactions
    const relevantTxns = allFilteredTxns.filter(t => {
      const d = parseDate(t.date)
      return d && t.totalAmount > 0
    })
    const cashFlows = relevantTxns.map(t => ({
      date: parseDate(t.date),
      amount: t.type === 'SELL' ? t.totalAmount : -t.totalAmount
    }))
    cashFlows.push({ date: new Date(), amount: totalValue })
    cashFlows.sort((a, b) => a.date - b.date)
    const xirr = cashFlows.length >= 2 ? computeXIRR(cashFlows) : null

    // Simple returns
    const totalInvested = activeHoldings.reduce((s, h) => s + (Number(h.investment) > 1 ? Number(h.investment) : Number(h.currentValue)), 0)
    const totalPL = totalValue - totalInvested
    const totalPLPct = totalInvested > 0 ? (totalPL / totalInvested) * 100 : 0

    // Simple CAGR from earliest transaction
    const earliestDate = cashFlows.length > 1 ? cashFlows[0].date : null
    let cagr = null
    if (earliestDate && totalInvested > 0) {
      const years = (new Date() - earliestDate) / (365.25 * 86400000)
      if (years >= 0.1) {
        cagr = (Math.pow(totalValue / totalInvested, 1 / years) - 1)
      }
    }

    // Deduplicate by fund name (consolidate across portfolios)
    function dedupeByFund(arr) {
      const map = {}
      arr.forEach(h => {
        const key = h.fundName
        if (!map[key]) { map[key] = { ...h } }
        else {
          map[key].currentValue += h.currentValue
          map[key].investment += h.investment
          map[key].pl = map[key].currentValue - map[key].investment
          map[key].plPct = map[key].investment > 0 ? ((map[key].pl) / map[key].investment) * 100 : 0
          // Keep the higher ATH drawdown for buy opportunities
          if (h.belowATHPct > map[key].belowATHPct) {
            map[key].belowATHPct = h.belowATHPct
            map[key].athNav = h.athNav
          }
        }
      })
      return Object.values(map)
    }

    const athDeduped = dedupeByFund(athHoldings).sort((a, b) => b.belowATHPct - a.belowATHPct)
    const allDeduped = dedupeByFund(withPL)
    const losersDeduped = allDeduped.filter(h => h.plPct <= -5).sort((a, b) => a.plPct - b.plPct).slice(0, 5)
    const gainersDeduped = allDeduped.filter(h => h.plPct >= 5).sort((a, b) => b.plPct - a.plPct).slice(0, 5)

    // Concentration deduped
    const concDeduped = dedupeByFund(activeHoldings).sort((a, b) => b.currentValue - a.currentValue)
    const concTop5 = concDeduped.slice(0, 5)
    const concTop5Value = concTop5.reduce((s, h) => s + h.currentValue, 0)
    const concentrationDeduped = concTop5.map(h => ({
      ...h, pctOfTotal: totalValue > 0 ? (h.currentValue / totalValue) * 100 : 0
    }))

    // Investment timeline (net money in over time, value today at the end)
    const timeline = buildJourney(relevantTxns, totalValue)
    const valueTxns = toValueTxns(allFilteredTxns)

    // Category breakdown from holdings
    const catMap = {}
    activeHoldings.forEach(h => {
      const cat = h.category || 'Other'
      catMap[cat] = (catMap[cat] || 0) + h.currentValue
    })
    const categoryBreakdown = Object.entries(catMap)
      .filter(([, v]) => v > 0)
      .sort(([, a], [, b]) => b - a)
      .map(([name, value]) => ({ name, value, pct: totalValue > 0 ? (value / totalValue) * 100 : 0 }))

    return { weightedDrawdown, athSorted, athDeduped, topPerformers, bottomPerformers, losersDeduped, gainersDeduped, concentration, concentrationDeduped, top5Pct, xirr, cagr, totalValue, totalInvested, totalPL, totalPLPct, timeline, valueTxns, categoryBreakdown }
  }, [enrichedHoldings, holdings, allFilteredTxns])

  // Reminders (laptop cards, phone rows): import again 30 days after the last import, and funds without a breakdown
  const allHeld = useMemo(() => (mfHoldings || []).filter((h) => portfolios.some((p) => p.portfolioId === h.portfolioId)), [mfHoldings, portfolios])
  const fundBreakdown = useFundBreakdown(allHeld)
  const importDue = useImportDue(mfTransactions)
  const breakdownTodo = useBreakdownTodo(fundBreakdown.missing)
  // Fund breakdown: a tab of its own on a laptop (?tab=breakdown), a full-screen list on a phone
  const isBreakdownTab = sp.get('tab') === 'breakdown'
  const openBreakdown = () => { if (isPhone) setBdOpen(true); else setSp({ tab: 'breakdown' }) }
  // links from other places: ?breakdown=1 opens the breakdown list, ?new=1 the New portfolio form
  useEffect(() => {
    const b = sp.get('breakdown') === '1' || (isPhone && isBreakdownTab), n = sp.get('new') === '1'
    if (!b && !n) return
    const q = new URLSearchParams(sp); q.delete('breakdown'); q.delete('new')
    if (b) { if (isPhone) { setBdOpen(true); q.delete('tab') } else q.set('tab', 'breakdown') }
    if (n) setModal('addPortfolio')
    setSp(q, { replace: true })
  }, [sp, isPhone]) // eslint-disable-line react-hooks/exhaustive-deps

  // Loading state — after all hooks
  if (mfPortfolios === null || mfHoldings === null) return <PageLoading title="Loading mutual funds" cards={5} />

  const selectedPortfolio = portfolioData.find((p) => p.portfolioId === selectedPortfolioId)
  // closed portfolios (everything sold) are listed apart, under "Closed portfolios"; they still count in the totals
  const openData = portfolioData.filter((p) => !p.closed)
  const closedData = portfolioData.filter((p) => p.closed)
  const closedRealized = closedData.reduce((s, p) => s + (Number(p.realizedPL) || 0), 0)
  const closedPct = (p) => (p.grossBuys > 0 ? ((Number(p.realizedPL) || 0) / p.grossBuys) * 100 : null)

  const dropdownLabel = selectedPortfolioId === 'all'
    ? `All Portfolios (${openData.length})`
    : `${dn(selectedPortfolio?.portfolioName)} — ${mv(selectedPortfolio?.ownerName, 'name')}`

  // Handlers
  async function handleSavePortfolio(data) {
    showBlockUI('Saving...')
    try {
      if (modal?.editPortfolio) await updateMFPortfolio(modal.editPortfolio.portfolioId, data)
      else await addMFPortfolio(data)
      showToast(modal?.editPortfolio ? 'Portfolio updated' : 'Portfolio created')
      setModal(null)
    } catch (err) {
      showToast(err.message || 'Failed to save portfolio', 'error')
    } finally {
      hideBlockUI()
    }
  }

  async function handleDeletePortfolio() {
    if (modal?.editPortfolio && await confirm('Deactivate this portfolio?', { title: 'Deactivate Portfolio', confirmLabel: 'Deactivate' })) {
      showBlockUI('Deactivating...')
      try {
        await deleteMFPortfolio(modal.editPortfolio.portfolioId)
        showToast('Portfolio deactivated')
        setSelectedPortfolioId('all')
        setModal(null)
      } catch (err) {
        showToast(err.message || 'Failed to deactivate portfolio', 'error')
      } finally {
        hideBlockUI()
      }
    }
  }

  async function handleInvest(data) {
    showBlockUI('Recording investment...')
    try {
      await investMF(data, data.transactionType)
      showToast('Investment recorded')
      setModal(null)
    } catch (err) {
      showToast(err.message || 'Failed to record investment', 'error')
    } finally {
      hideBlockUI()
    }
  }

  async function handleRedeem(data) {
    showBlockUI('Recording redemption...')
    try {
      await redeemMF(data)
      showToast('Redemption recorded')
      setModal(null)
    } catch (err) {
      showToast(err.message || 'Failed to record redemption', 'error')
    } finally {
      hideBlockUI()
    }
  }

  async function handleSwitch(data) {
    showBlockUI('Recording switch...')
    try {
      await switchMF(data)
      showToast('Switch recorded')
      setModal(null)
    } catch (err) {
      showToast(err.message || 'Failed to record switch', 'error')
    } finally {
      hideBlockUI()
    }
  }

  async function handleDeleteTransaction(transactionId) {
    if (!await confirm('Delete this transaction? This will recalculate your holdings.', { title: 'Delete Transaction', confirmLabel: 'Delete' })) return
    showBlockUI('Deleting...')
    try {
      await deleteMFTransaction(transactionId)
      showToast('Transaction deleted')
      setTxnMenuOpen(null)
    } catch (err) {
      showToast(err.message || 'Failed to delete transaction', 'error')
    } finally {
      hideBlockUI()
    }
  }

  async function handleEditTransaction(data) {
    showBlockUI('Updating...')
    try {
      await editMFTransaction(data)
      showToast('Transaction updated')
      setModal(null)
    } catch (err) {
      showToast(err.message || 'Failed to update transaction', 'error')
    } finally {
      hideBlockUI()
    }
  }

  async function handleSaveAllocations(allocations) {
    if (modal?.allocations) {
      showBlockUI('Saving allocations...')
      try {
        await updateHoldingAllocations(modal.allocations, allocations)
        showToast('Allocations updated')
        setModal(null)
      } catch (err) {
        showToast(err.message || 'Failed to update allocations', 'error')
      } finally {
        hideBlockUI()
      }
    }
  }

  async function handleSaveClassification(data) {
    showBlockUI('Saving classification...')
    try {
      await updateAssetAllocation(data)
      showToast('Breakdown saved')
      setModal(null)
    } catch (err) {
      showToast(err.message || 'Failed to save classification', 'error')
    } finally {
      hideBlockUI()
    }
  }

  async function handleToggleLumpsumRestricted(h) {
    const newVal = !h.lumpsumRestricted
    showBlockUI(newVal ? 'Stopping lump sum...' : 'Allowing lump sum...')
    try {
      await toggleLumpsumRestricted(h.portfolioId, h.fundCode || h.schemeCode, newVal)
      showToast(newVal ? 'Lump sum stopped across all portfolios' : 'Lump sum allowed across all portfolios')
    } catch (err) {
      showToast(err.message || 'Failed to update restriction', 'error')
    } finally {
      hideBlockUI()
    }
  }

  async function handleToggleSipRestricted(h) {
    const newVal = !h.sipRestricted
    showBlockUI(newVal ? 'Stopping SIP...' : 'Allowing SIP...')
    try {
      await toggleSipRestricted(h.portfolioId, h.fundCode || h.schemeCode, newVal)
      showToast(newVal ? 'SIP stopped across all portfolios' : 'SIP allowed across all portfolios')
    } catch (err) {
      showToast(err.message || 'Failed to update restriction', 'error')
    } finally {
      hideBlockUI()
    }
  }

  async function handleDeleteFund(portfolioId, fundCode, fundName) {
    const portfolio = portfolioData.find(p => p.portfolioId === portfolioId)
    const portfolioName = portfolio ? dn(portfolio.portfolioName) : portfolioId
    const ok = await confirm(
      `Delete "${splitFundName(fundName).main}" from ${portfolioName}?\n\nThis will permanently remove the fund and all its transactions from this portfolio. This cannot be undone.`,
      {
        title: 'Delete Fund from Portfolio',
        confirmLabel: 'Delete',
        destructive: true,
      }
    )
    if (!ok) return
    showBlockUI('Deleting fund...')
    try {
      const result = await deleteFundFromPortfolio(portfolioId, fundCode)
      showToast(result?.message || 'Fund deleted successfully')
      setFundDetailHolding(null)
      setModal({ allocations: portfolioId })
    } catch (err) {
      showToast(err.message || 'Failed to delete fund', 'error')
    } finally {
      hideBlockUI()
    }
  }

  const modals = (<>
      {/* Modals */}
      <Modal open={modal === 'addPortfolio' || !!modal?.editPortfolio} onClose={() => setModal(null)} title={modal?.editPortfolio ? 'Edit Portfolio' : 'New MF Portfolio'}>
        <MFPortfolioForm
          initial={modal?.editPortfolio || undefined}
          onSave={handleSavePortfolio}
          onDelete={modal?.editPortfolio ? handleDeletePortfolio : undefined}
          onCancel={() => setModal(null)}
        />
      </Modal>

      <Modal open={!!modal?.invest && !(isPhone && modal.invest?.fundCode)} onClose={() => setModal(null)} title="Invest in Mutual Fund" wide>
        <MFInvestForm
          key={modal?.invest?.fundCode || modal?.invest?.portfolioId || modal?.invest}
          portfolioId={typeof modal?.invest === 'object' ? modal.invest.portfolioId : typeof modal?.invest === 'string' ? modal.invest : undefined}
          fundCode={typeof modal?.invest === 'object' ? modal.invest.fundCode : undefined}
          fundName={typeof modal?.invest === 'object' ? modal.invest.fundName : undefined}
          transactionType={typeof modal?.invest === 'object' ? modal.invest.type : undefined}
          onSave={handleInvest}
          onCancel={() => setModal(null)}
        />
      </Modal>

      <Modal open={!!modal?.redeem && !(isPhone && modal.redeem?.fundCode)} onClose={() => setModal(null)} title="Redeem Mutual Fund" wide>
        <MFRedeemForm
          key={modal?.redeem?.fundCode || modal?.redeem?.portfolioId || modal?.redeem}
          portfolioId={typeof modal?.redeem === 'object' ? modal.redeem.portfolioId : typeof modal?.redeem === 'string' ? modal.redeem : undefined}
          fundCode={typeof modal?.redeem === 'object' ? modal.redeem.fundCode : undefined}
          onSave={handleRedeem}
          onCancel={() => setModal(null)}
        />
      </Modal>

      <Modal open={!!modal?.switchFunds} onClose={() => setModal(null)} title="Switch Funds" wide>
        <MFSwitchForm
          portfolioId={typeof modal?.switchFunds === 'string' ? modal.switchFunds : undefined}
          onSave={handleSwitch}
          onCancel={() => setModal(null)}
        />
      </Modal>

      <Modal open={!!modal?.moveFunds} onClose={() => setModal(null)} title="Move funds to another portfolio">
        {modal?.moveFunds && <MFMoveFundsDialog portfolioId={modal.moveFunds} onDone={(to) => { setModal(null); setSelectedPortfolioId(to) }} onCancel={() => setModal(null)} />}
      </Modal>

      <Modal open={!!modal?.allocations} onClose={() => setModal(null)} title="Manage Portfolio Allocation" wide>
        {modal?.allocations && (
          <MFAllocationManager
            portfolioId={modal.allocations}
            onSave={handleSaveAllocations}
            onCancel={() => setModal(null)}
          />
        )}
      </Modal>

      <Modal open={modal === 'rebalance' || !!modal?.rebalance} onClose={() => setModal(null)} title="Rebalance Alerts" wide>
        {(modal === 'rebalance' || !!modal?.rebalance) && <MFRebalanceDialog filterPortfolioId={typeof modal?.rebalance === 'string' ? modal.rebalance : null} />}
      </Modal>

      <Modal open={modal === 'buyOpp'} onClose={() => setModal(null)} title="Funds below their high" wide>
        {modal === 'buyOpp' && <MFBuyOpportunities />}
      </Modal>

      <Modal open={!!modal?.editTxn} onClose={() => setModal(null)} title="Edit Transaction">
        {modal?.editTxn && (
          <EditTxnForm
            txn={modal.editTxn}
            onSave={handleEditTransaction}
            onCancel={() => setModal(null)}
          />
        )}
      </Modal>

      <Modal open={!!modal?.classifyFund} onClose={() => setModal(null)} title="Fund breakdown" maxWidth="max-w-4xl">
        {modal?.classifyFund && (
          <FundAllocationForm
            fund={modal.classifyFund.fund}
            initial={modal.classifyFund.existing}
            onSave={handleSaveClassification}
            onCancel={() => setModal(null)}
          />
        )}
      </Modal>
      <FundBreakdownDialog open={bdOpen} onClose={() => setBdOpen(false)} funds={fundBreakdown.funds} />

  </>)

  // phones: native-style stack (list → portfolio → fund) with the same data and dialogs
  if (isPhone && portfolios.length > 0) {
    return (
      <>
        <Suspense fallback={null}><MutualFundsPhone
          portfolioData={portfolioData} portfolioIndicators={portfolioIndicators} currentIndicators={currentIndicators}
          stats={stats} returns={returns} insights={insights} breakdown={breakdown}
          enrichedHoldings={enrichedHoldings} allFilteredTxns={allFilteredTxns}
          selectedPortfolioId={selectedPortfolioId} setSelectedPortfolioId={setSelectedPortfolioId}
          setModal={setModal} goalLinks={goalLinks} navigate={navigate} mv={mv} mt={mt} dn={dn}
          journeyOf={(t, cv) => ({ data: buildJourney(t, cv), vt: toValueTxns(t) })}
          onToggleLump={handleToggleLumpsumRestricted} onToggleSip={handleToggleSipRestricted} onDeleteFund={handleDeleteFund} onDeleteTxn={handleDeleteTransaction}
          todo={{ importDue: { ...importDue, due: importDue.due && returns?.returnsReason !== 'funds-unreliable' && returns?.returnsReason !== 'no-history' },
            breakdown: breakdownTodo, missingCount: fundBreakdown.missing.length, onBreakdown: () => setBdOpen(true) }}
        /></Suspense>
        {modals}
        {(() => {
          const t = modal?.invest?.fundCode ? ['invest', modal.invest] : modal?.redeem?.fundCode ? ['redeem', modal.redeem] : null
          if (!t) return null
          const h = (mfHoldings || []).find((x) => x.portfolioId === t[1].portfolioId && String(x.schemeCode) === String(t[1].fundCode))
          const pn = dn(portfolioData.find((p) => p.portfolioId === t[1].portfolioId)?.portfolioName || '')
          return <Suspense fallback={null}><PhoneTrade key={t[0] + t[1].fundCode} open={t[1]} mode={t[0]} holding={h || { ...t[1], schemeCode: t[1].fundCode }} portfolioName={pn} onSave={t[0] === 'invest' ? handleInvest : handleRedeem} onClose={() => setModal(null)} /></Suspense>
        })()}
      </>
    )
  }

  // laptop: the Fund breakdown tab (every fund's split, Add / Edit)
  if (isBreakdownTab && portfolios.length > 0) {
    return (
      <div className="flex flex-col gap-4">
        <MFTabs active="breakdown" missing={fundBreakdown.missing.length} onNew={() => setModal('addPortfolio')} />
        <FundBreakdownPanel funds={fundBreakdown.funds} />
        {modals}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {portfolios.length === 0 ? (
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] py-12 flex flex-col items-center gap-3">
          <Wallet size={32} className="text-[var(--text-dim)]" />
          <p className="text-sm text-[var(--text-muted)]">No mutual fund portfolios yet</p>
          <button onClick={() => navigate('/import')} className="flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-violet-600 hover:bg-violet-500 text-white">
            <FileUp size={15} /> Import from CAMS statement
          </button>
          <p className="text-xs text-[var(--text-dim)] -mt-1">Brings all your funds and their full history in one go</p>
          <button onClick={() => setModal('addPortfolio')} className="text-xs font-semibold text-violet-400 hover:text-violet-300">
            or create a portfolio yourself
          </button>
        </div>
      ) : (
        <>
          {/* ── Portfolios | All Funds, and the page's buttons (New portfolio, Import statement) ── */}
          {!fundDetailHolding && <MFTabs active="portfolios" missing={fundBreakdown.missing.length} onPortfolios={() => { setSelectedPortfolioId('all'); setSubTab('holdings') }} onNew={() => setModal('addPortfolio')} />}

          {!fundDetailHolding && selectedPortfolioId !== 'all' && (<>
          {/* ── Back to All + Portfolio Name (phones use the app bar's back arrow) ── */}
          <div className="hidden lg:flex items-center gap-2">
            <button
              onClick={() => { setSelectedPortfolioId('all'); setSubTab('holdings') }}
              className="flex items-center gap-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              <ArrowLeft size={14} /> All Portfolios
            </button>
          </div>

          {/* ── Top Bar: Portfolio Selector + Actions ── */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="relative w-full sm:w-auto">
              <button
                onClick={() => setDropdownOpen(!dropdownOpen)}
                className="flex items-center gap-2 bg-[var(--bg-card)] border border-[var(--border)] rounded-lg px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-light)] transition-colors w-full sm:min-w-[220px]"
              >
                <Wallet size={14} className="text-violet-400 shrink-0" />
                <span className="truncate">{dropdownLabel}</span>
                <ChevronDown size={14} className={`text-[var(--text-dim)] shrink-0 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {dropdownOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setDropdownOpen(false)} />
                  <div className="absolute left-0 right-0 sm:right-auto top-full mt-1 z-40 bg-[var(--bg-dropdown)] border border-white/10 rounded-lg shadow-2xl sm:min-w-[300px] py-1 overflow-hidden">
                    <button
                      onClick={() => { setSelectedPortfolioId('all'); setDropdownOpen(false); setSubTab('holdings') }}
                      className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${selectedPortfolioId === 'all' ? 'bg-[var(--sidebar-active-bg)] text-[var(--text-primary)] font-semibold' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'}`}
                    >
                      All Portfolios ({openData.length})
                    </button>
                    <div className="border-t border-[var(--border-light)]" />
                    {[...openData, ...closedData].map((p, i) => {
                      const plUp = p.totalPL >= 0
                      const ind = portfolioIndicators[p.portfolioId] || {}
                      const cPct = p.closed ? closedPct(p) : null
                      return (
                        <div key={p.portfolioId}>
                        {i === openData.length && <p className="px-4 pt-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-dim)] border-t border-[var(--border-light)]">Closed · everything sold</p>}
                        <button
                          onClick={() => { setSelectedPortfolioId(p.portfolioId); setDropdownOpen(false); setSubTab('holdings') }}
                          className={`w-full text-left px-4 py-2.5 transition-colors ${selectedPortfolioId === p.portfolioId ? 'bg-[var(--sidebar-active-bg)]' : 'hover:bg-[var(--bg-hover)]'}`}
                        >
                          <div className="flex items-center justify-between">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <p className={`text-sm ${selectedPortfolioId === p.portfolioId ? 'font-semibold text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}>
                                  {dn(p.portfolioName)}
                                </p>
                                {ind.buyOpp > 0 && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" title={`${ind.buyOpp} below high`} />}
                                {ind.rebalance > 0 && <span className="w-1.5 h-1.5 rounded-full bg-violet-400 shrink-0" title={`${ind.rebalance} funds need rebalancing`} />}
                              </div>
                              <p className="text-xs text-[var(--text-dim)]">{mv(p.ownerName, 'name')} · {p.platform} · {p.fundCount} funds</p>
                              <GoalChips pid={p.portfolioId} {...chipProps} />
                            </div>
                            <div className="text-right">
                              <p className="text-xs font-semibold text-[var(--text-primary)] tabular-nums">{formatINR(p.currentValue)}</p>
                              <p className={`text-xs font-semibold tabular-nums ${plUp ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>
                                {p.closed ? <>{plUp ? '+' : ''}{formatINR(p.realizedPL)}{cPct != null ? ` (${cPct >= 0 ? '+' : ''}${cPct.toFixed(1)}%)` : ''}</> : <>{plUp ? '+' : ''}{p.totalPLPct.toFixed(1)}%</>}
                              </p>
                            </div>
                          </div>
                        </button>
                        </div>
                      )
                    })}
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap sm:overflow-x-auto no-scrollbar">
              {selectedPortfolio && (
                <>
                  <button onClick={() => setModal({ allocations: selectedPortfolio.portfolioId })} className="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] bg-[var(--bg-card)] border border-[var(--border)] rounded-lg transition-colors">
                    <Settings2 size={12} /> Allocations
                  </button>
                  <button onClick={() => setModal({ editPortfolio: selectedPortfolio })} className="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] bg-[var(--bg-card)] border border-[var(--border)] rounded-lg transition-colors">
                    <Pencil size={12} /> Edit
                  </button>
                </>
              )}
            </div>
          </div>

          {/* ── Portfolio Info ── */}
          {selectedPortfolio && (
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 sm:flex sm:items-center sm:gap-4 text-xs text-[var(--text-dim)] px-1 sm:flex-wrap">
              <span><span className="font-semibold">Platform:</span> {selectedPortfolio.platform}</span>
              <span><span className="font-semibold">Client ID:</span> {mv(selectedPortfolio.clientId, 'clientId')}</span>
              <span><span className="font-semibold">Funds:</span> {selectedPortfolio.fundCount}</span>
              {selectedPortfolio.sipTarget >= 100 && <span><span className="font-semibold">SIP Target:</span> {formatINR(selectedPortfolio.sipTarget)}/mo</span>}
              {selectedPortfolio.lumpsumTarget >= 100 && <span><span className="font-semibold">Lumpsum Target:</span> {formatINR(selectedPortfolio.lumpsumTarget)}</span>}
              <span><span className="font-semibold">Rebalance<span className="max-sm:hidden"> Threshold</span>:</span> {(selectedPortfolio.rebalanceThreshold * 100).toFixed(0)}%</span>
              <span className="col-span-2 sm:contents"><GoalChips pid={selectedPortfolio.portfolioId} big {...chipProps} /></span>
            </div>
          )}
          </>)}

          {/* ── Invite to import the CAMS statement (hidden once imported with full history) ── */}
          {!fundDetailHolding && <ImportNudge transactions={mfTransactions} returnsReason={returns?.returnsReason} funds={returns?.unreliableFunds} />}

          {/* ── Reminders: import again (the amber invitation above already asks when history is missing) and fund breakdowns ── */}
          {!fundDetailHolding && selectedPortfolioId === 'all' && (
            <MFTodoCards importDue={{ ...importDue, due: importDue.due && returns?.returnsReason !== 'funds-unreliable' && returns?.returnsReason !== 'no-history' }}
              breakdown={breakdownTodo} missingCount={fundBreakdown.missing.length} onBreakdown={openBreakdown} />
          )}

          {/* ── Phones: one summary card (current value, invested, returns), the rest on tap ── */}
          {!fundDetailHolding && <MobileSummary stats={stats} returns={returns} navigate={navigate} />}

          {/* ── Phones: one summary card (current value, invested, returns), the rest on tap ── */}
          <MobileSummary stats={stats} returns={returns} navigate={navigate} />

          {/* ── Summary: current value, profit, yearly returns, SIP (every number of the old 8 cards, in 4 cards with icons) ── */}
          <SummaryCards cards={[
            { icon: Wallet, color: '#8b5cf6', label: 'Current value', value: formatINR(stats.current),
              title: 'Your money in: every purchase and SIP minus what you took out to your bank.\nHoldings cost: what the funds you hold today cost. It is higher when profit you booked (switches, STPs, sells) was put back in – that is not new money.',
              lines: [<>Your money in <b className="font-semibold text-[var(--text-muted)]">{formatINR(stats.invested)}</b></>,
                stats.holdingsCost > 0 && <>Holdings cost <b className="font-semibold text-[var(--text-muted)]">{formatINR(stats.holdingsCost)}</b></>] },
            { icon: stats.totalPL >= 0 ? TrendingUp : TrendingDown, color: stats.totalPL >= 0 ? '#10b981' : '#f43f5e', label: 'Total profit',
              value: `${stats.totalPL >= 0 ? '+' : ''}${formatINR(stats.totalPL)}`, tone: toneOf(stats.totalPL),
              badge: `${stats.totalPLPct >= 0 ? '+' : ''}${stats.totalPLPct.toFixed(1)}%`,
              lines: [<>Unrealized <b className={`font-semibold ${stats.unrealizedPL >= 0 ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>{stats.unrealizedPL >= 0 ? '+' : ''}{formatINR(stats.unrealizedPL)}</b> · {stats.unrealizedPLPct >= 0 ? '+' : ''}{stats.unrealizedPLPct.toFixed(1)}%</>,
                <>Realized <b className={`font-semibold ${stats.realizedPL >= 0 ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>{stats.realizedPL >= 0 ? '+' : ''}{formatINR(stats.realizedPL)}</b> · {stats.realizedPLPct >= 0 ? '+' : ''}{stats.realizedPLPct.toFixed(1)}%</>] },
            { icon: Gauge, color: '#0ea5e9', label: 'Yearly returns',
              pair: [[ratePct(returns?.xirr), 'XIRR', toneOf(returns?.xirr), returns?.xirr == null ? returnsWhy(returns) : 'Yearly return, counting the date and amount of every purchase and sale'],
                [ratePct(returns?.cagr), 'CAGR', toneOf(returns?.cagr), returns?.cagr == null ? returnsWhy(returns) : 'Average yearly growth of the money invested']],
              lines: [returns?.xirr == null || returns?.cagr == null ? <button onClick={() => navigate('/import')} className="underline font-semibold text-violet-400 hover:text-violet-300">Import statement to see them</button> : null] },
            { icon: Repeat2, color: '#f59e0b', label: 'Monthly SIP', value: formatINR(stats.monthlySIP),
              lines: [stats.sipFunds > 0 ? `${stats.sipFunds} fund${stats.sipFunds > 1 ? 's' : ''} with SIP` : 'No SIP set'] },
          ]} />

          {/* ═══ ALL PORTFOLIOS — Breakdown + Table + Chart ═══ */}
          {selectedPortfolioId === 'all' && (
            <>
            {/* Portfolio Breakdown — Pie Charts (shown first in All view) */}
            {breakdown && breakdown.assetList.length > 0 && (
              <div className="max-sm:order-last bg-[var(--bg-card)] rounded-xl border border-[var(--border)] overflow-hidden">
                <button onClick={() => setBreakdownOpen(p => !p)} className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-[var(--bg-hover)] transition-colors">
                  <span className="text-sm font-bold text-[var(--text-muted)] uppercase tracking-wider">Portfolio Breakdown</span>
                  <ChevronDown size={14} className={`text-[var(--text-dim)] transition-transform duration-200 ${breakdownOpen ? 'rotate-180' : ''}`} />
                </button>
                {breakdownOpen && (
                  <div className="px-4 pb-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <DonutCard onClick={goBreakdown} title="Asset Class" data={breakdown.assetList} bgMap={ASSET_BG} />
                      {breakdown.capList.length > 0
                        ? <DonutCard onClick={goBreakdown} title="Market Cap" data={breakdown.capList} bgMap={CAP_BG} />
                        : <button onClick={goBreakdown} className="max-sm:hidden flex items-center justify-center rounded-lg bg-[var(--bg-inset)] border border-dashed border-[var(--border-light)] p-4 hover:border-violet-500/50 hover:bg-[var(--bg-hover)] transition-colors">
                            <p className="text-xs text-[var(--text-dim)] text-center">Classify funds for<br/>market cap breakdown<br/><span className="text-violet-400 font-semibold">Add in Fund Breakdown →</span></p>
                          </button>
                      }
                      {breakdown.geoList?.length > 0
                        ? <DonutCard onClick={goBreakdown} title="Geography" data={breakdown.geoList} bgMap={GEO_BG} />
                        : <button onClick={goBreakdown} className="max-sm:hidden flex items-center justify-center rounded-lg bg-[var(--bg-inset)] border border-dashed border-[var(--border-light)] p-4 hover:border-violet-500/50 hover:bg-[var(--bg-hover)] transition-colors">
                            <p className="text-xs text-[var(--text-dim)] text-center">Classify funds for<br/>geography breakdown<br/><span className="text-violet-400 font-semibold">Add in Fund Breakdown →</span></p>
                          </button>
                      }
                    </div>
                    {(!breakdown.capList.length || !breakdown.geoList?.length) && (
                      <button onClick={goBreakdown} className="sm:hidden w-full mt-3 py-2 rounded-lg border border-dashed border-[var(--border-light)] text-xs text-[var(--text-dim)]">Market cap and geography: <span className="text-violet-400 font-semibold whitespace-nowrap">add in Fund Breakdown →</span></button>
                    )}
                    {!breakdown.hasDetailedAlloc && (
                      <p className="text-xs text-[var(--text-dim)]/50 mt-2 text-center">Based on fund category. <button onClick={goBreakdown} className="underline hover:text-violet-400">Go to Fund Breakdown</button> to add detailed data from Morningstar.</p>
                    )}
                    {breakdown.hasDetailedAlloc && breakdown.configuredCount < breakdown.totalFunds && (
                      <p className="text-xs text-amber-400/70 mt-2 text-center">
                        {breakdown.totalFunds - breakdown.configuredCount} of {breakdown.totalFunds} funds not yet classified
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Investment Journey Chart */}
            {insights && insights.timeline.length >= 2 && (
              <div className="max-sm:order-last bg-[var(--bg-card)] rounded-xl border border-[var(--border)] p-4">
                <p className="text-sm font-bold text-[var(--text-muted)] uppercase tracking-wider mb-3">Investment Journey</p>
                <JourneyChartLW data={insights.timeline} txns={insights.valueTxns} formatMoney={formatINR} />
              </div>
            )}

            {/* Portfolio Summary Table */}
            <div className="flex items-center justify-between -mb-2 sm:mb-0">
              <p className="text-[17px] sm:text-sm font-bold sm:font-bold text-[var(--text-primary)] sm:text-[var(--text-muted)] sm:uppercase sm:tracking-wider">Portfolios</p>
            </div>
            {portfolioData.length > 0 ? (
              <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] overflow-hidden">
                {/* Desktop table */}
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border-light)] bg-[var(--bg-inset)]">
                        <th className="text-left py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Portfolio</th>
                        <th className="text-right py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Funds</th>
                        <th className="text-right py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider" title="Your money in: purchases and SIPs minus withdrawals to your bank">Money In</th>
                        <th className="text-right py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Current</th>
                        <th className="text-right py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Unrealized P&L</th>
                        <th className="text-right py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Realized P&L</th>
                        <th className="text-right py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Total P&L</th>
                        <th className="py-2 px-2 w-8"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {openData.map(p => {
                        // Invested is net money in (buys − withdrawals), so current − invested is the TOTAL P&L.
                        // Unrealized = total − realized (the sheet's own column), same as the summary cards above.
                        const unrealPL = p.unrealizedPL ?? ((p.currentValue - p.totalInvestment) - (p.realizedPL || 0))
                        const unrealUp = unrealPL >= 0
                        const unrealPct = p.totalInvestment > 0 ? (unrealPL / p.totalInvestment) * 100 : 0
                        const realPL = p.realizedPL || 0
                        const realUp = realPL >= 0
                        const totalPLUp = p.totalPL >= 0
                        const ind = portfolioIndicators[p.portfolioId] || {}
                        return (
                          <tr key={p.portfolioId} className="border-b border-[var(--border-light)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                              onClick={() => { setSelectedPortfolioId(p.portfolioId); setSubTab('holdings') }}>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-semibold text-[var(--text-primary)]">{dn(p.portfolioName)}</span>
                                {ind.buyOpp > 0 && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" title={`${ind.buyOpp} below high`} />}
                                {ind.rebalance > 0 && <span className="w-1.5 h-1.5 rounded-full bg-violet-400 shrink-0" title={`${ind.rebalance} funds need rebalancing`} />}
                              </div>
                              <p className="text-xs text-[var(--text-dim)]">{mv(p.ownerName, 'name')} · {p.platform}</p>
                            </td>
                            <td className="py-2.5 px-3 text-right text-xs text-[var(--text-secondary)] tabular-nums">{p.fundCount}</td>
                            <td className="py-2.5 px-3 text-right text-xs text-[var(--text-secondary)] tabular-nums">{formatINR(p.totalInvestment)}</td>
                            <td className="py-2.5 px-3 text-right text-xs font-semibold text-[var(--text-primary)] tabular-nums">{formatINR(p.currentValue)}</td>
                            <td className="py-2.5 px-3 text-right">
                              <span className={`text-xs font-semibold tabular-nums ${unrealUp ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>
                                {unrealUp ? '+' : ''}{formatINR(unrealPL)}
                              </span>
                              <span className={`text-xs tabular-nums ml-1 ${unrealUp ? 'text-emerald-400/60' : 'text-[var(--accent-rose)]/60'}`}>
                                ({unrealUp ? '+' : ''}{unrealPct.toFixed(1)}%)
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <span className={`text-xs font-semibold tabular-nums ${realUp ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>
                                {realUp ? '+' : ''}{formatINR(realPL)}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <span className={`text-xs font-bold tabular-nums ${totalPLUp ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>
                                {totalPLUp ? '+' : ''}{formatINR(p.totalPL)}
                              </span>
                              <span className={`text-xs tabular-nums ml-1 ${totalPLUp ? 'text-emerald-400/60' : 'text-[var(--accent-rose)]/60'}`}>
                                ({totalPLUp ? '+' : ''}{p.totalPLPct.toFixed(1)}%)
                              </span>
                            </td>
                            <td className="py-2.5 px-2">
                              <button
                                onClick={(e) => { e.stopPropagation(); setModal({ editPortfolio: p }) }}
                                className="w-6 h-6 flex items-center justify-center rounded-full text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                                title="Edit portfolio"
                              >
                                <Pencil size={12} />
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                {/* Mobile cards */}
                <div className="lg:hidden divide-y divide-[var(--row-divider)]">
                  {openData.map(p => {
                    const unrealPL = p.currentValue - p.totalInvestment
                    const unrealUp = unrealPL >= 0
                    const totalPLUp = p.totalPL >= 0
                    const ind = portfolioIndicators[p.portfolioId] || {}
                    return (
                      <div key={p.portfolioId} role="button" tabIndex={0} className="px-4 py-3.5 active:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                           onClick={() => { setSelectedPortfolioId(p.portfolioId); setSubTab('holdings') }}>
                        {/* Groww-style row: name and who / funds on the left, value and return on the right */}
                        <div className="flex items-center gap-3">
                          <div className="flex-1 min-w-0">
                            <p className="line-clamp-2 break-words text-[15px] font-semibold text-[var(--text-primary)]">
                              {dn(p.portfolioName)}
                              {ind.buyOpp > 0 && <span className="inline-block align-middle ml-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400" title="Below its high" />}
                              {ind.rebalance > 0 && <span className="inline-block align-middle ml-1 w-1.5 h-1.5 rounded-full bg-violet-400" title="Rebalance needed" />}
                            </p>
                            <p className="text-[13px] text-[var(--text-dim)] mt-0.5 truncate">{mv(p.ownerName, 'name')} · {p.fundCount} funds</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-[15px] font-semibold text-[var(--text-primary)] tabular-nums">{formatINR(p.currentValue)}</p>
                            <p className={`text-[13px] font-medium tabular-nums mt-0.5 ${totalPLUp ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>{totalPLUp ? '+' : ''}{formatINR(p.totalPL)} ({totalPLUp ? '+' : ''}{p.totalPLPct.toFixed(1)}%)</p>
                          </div>
                          <ChevronRight size={16} className="text-[var(--text-dim)] shrink-0" />
                        </div>
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="flex-1 min-w-0"><GoalChips pid={p.portfolioId} {...chipProps} /></div>
                          <button onClick={(e) => { e.stopPropagation(); setModal({ editPortfolio: p }) }} aria-label="Edit portfolio" className="w-8 h-8 -mr-2 flex items-center justify-center rounded-full text-[var(--text-dim)] active:bg-[var(--bg-hover)] shrink-0"><Pencil size={13} /></button>
                        </div>
                      </div>
                    )
                  })}
                </div>
                {/* closed portfolios (everything sold): one line, opens to the list; their profit stays in the totals above */}
                {closedData.length > 0 && (
                  <div className="border-t border-[var(--border-light)]">
                    <button onClick={() => setShowClosed((o) => !o)} className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-xs hover:bg-[var(--bg-hover)] transition-colors">
                      <span className="flex items-center gap-1.5 font-semibold text-[var(--text-secondary)]">{showClosed ? <ChevronDown size={13} /> : <ChevronRight size={13} />} Closed portfolios ({closedData.length}) <span className="font-normal text-[var(--text-dim)]">· everything sold</span></span>
                      <span className={`tabular-nums font-semibold ${closedRealized >= 0 ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>Realized {closedRealized >= 0 ? '+' : ''}{formatINR(closedRealized)}</span>
                    </button>
                    {showClosed && closedData.map((p) => { const up = (Number(p.realizedPL) || 0) >= 0, cPct = closedPct(p); return (
                      <div key={p.portfolioId} role="button" tabIndex={0} onClick={() => { setSelectedPortfolioId(p.portfolioId); setSubTab('holdings') }}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 border-t border-[var(--border-light)] text-xs cursor-pointer hover:bg-[var(--bg-hover)]">
                        <span className="min-w-0 truncate text-[var(--text-secondary)]">{dn(p.portfolioName)} <span className="text-[var(--text-dim)]">· {mv(p.ownerName, 'name')}</span></span>
                        <span className={`shrink-0 tabular-nums ${up ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>{up ? '+' : ''}{formatINR(p.realizedPL)}{cPct != null ? ` (${cPct >= 0 ? '+' : ''}${cPct.toFixed(1)}%)` : ''}</span>
                      </div>) })}
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] py-12 flex flex-col items-center gap-3">
                <Wallet size={32} className="text-[var(--text-dim)]" />
                <p className="text-sm text-[var(--text-muted)]">No mutual fund portfolios yet</p>
                <button onClick={() => setModal('addPortfolio')} className="text-xs font-semibold text-violet-400 hover:text-violet-300">
                  Create your first portfolio
                </button>
              </div>
            )}

            </>
          )}

          {fundDetailHolding ? (() => {
            const h = fundDetailHolding
            const ath = athColor(h.belowATHPct)
            const unrealUp = h.pl >= 0
            const pData = portfolioData.find((p) => p.portfolioId === h.portfolioId)
            const fundTxns = allFilteredTxns.filter(t => t.fundCode === h.schemeCode && t.portfolioId === h.portfolioId)
            return (
              <div className="space-y-3">
                {/* Back + Fund Name + Portfolio badge */}
                <div className="flex flex-wrap items-start gap-2.5">
                  <button onClick={() => setFundDetailHolding(null)} className="max-lg:hidden p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors mt-0.5 shrink-0">
                    <ArrowLeft size={16} />
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className="text-base sm:text-sm font-bold text-[var(--text-primary)] leading-tight">{splitFundName(h.fundName).main}</p>
                    {splitFundName(h.fundName).plan && <p className="text-xs text-[var(--text-dim)] mt-0.5">{splitFundName(h.fundName).plan}</p>}
                  </div>
                  {pData && (
                    <div className="sm:text-right shrink-0 mt-0.5 max-sm:w-full max-sm:flex max-sm:items-center max-sm:gap-2">
                      <p className="text-xs font-semibold text-[var(--text-secondary)]">{mv(pData.ownerName, 'name')}</p>
                      <p className="text-xs text-violet-400 bg-violet-500/10 px-2 py-0.5 rounded mt-0.5 inline-block">{dn(pData.portfolioName)} · {pData.platform}</p>
                    </div>
                  )}
                </div>

                {/* Value + Returns — compact inline */}
                <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] px-4 py-2.5 flex items-baseline justify-between">
                  <p className="text-lg font-bold text-[var(--text-primary)] tabular-nums">{formatINR(h.currentValue)}</p>
                  <p className={`text-xs font-semibold tabular-nums ${unrealUp ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>
                    {unrealUp ? '+' : ''}{formatINR(h.pl)} ({unrealUp ? '+' : ''}{h.plPct.toFixed(1)}%)
                  </p>
                </div>

                {/* Detail grid — compact rows */}
                <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] divide-y divide-[var(--border-light)]">
                  <DetailRow label="Invested" value={formatINR(h.investment)} />
                  <DetailRow label="Units" value={h.units.toFixed(3)} />
                  {(() => {
                    // this holding's own XIRR / CAGR (from its transactions) and its folio from the statement
                    const ftx = (mfTransactions || []).filter((t) => t.portfolioId === h.portfolioId && String(t.fundCode) === String(h.schemeCode || h.fundCode))
                    let pos = null
                    try { pos = buildFundsModel({ portfolios: (mfPortfolios || []).filter((p) => p.portfolioId === h.portfolioId), holdings: [h], transactions: ftx, withBreakdown: false }).funds?.[0]?.positions?.[0] || null } catch { pos = null }
                    const r = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`
                    const folio = folioOf(ftx)
                    return <>
                      <DetailRow label="XIRR / CAGR" value={`${pos?.xirr == null ? 'N/A' : r(pos.xirr)} / ${pos?.cagr == null ? 'N/A' : r(pos.cagr)}`} />
                      {folio && <DetailRow label="Folio" value={mv(folio, 'account')} />}
                    </>
                  })()}
                  <DetailRow label="NAV (Current / Avg)" value={`₹${h.currentNav.toFixed(2)} / ₹${h.avgNav.toFixed(2)}${navDateBit(h) ? ` · ${navDateBit(h).text}` : ''}`} />
                  <DetailRow label="Allocation (Current / Target)" value={`${h.currentAllocationPct.toFixed(1)}% / ${h.targetAllocationPct.toFixed(1)}%`} />
                  {h.athNav > 0 && (
                    <DetailRow
                      label="All-time high"
                      value={Math.round(h.belowATHPct * 10) / 10 > 0 ? `↓${h.belowATHPct.toFixed(1)}% (₹${h.athNav.toFixed(2)})` : 'At its all-time high'}
                      valueStyle={Math.round(h.belowATHPct * 10) / 10 > 0 ? ath : { color: '#34d399' }}
                    />
                  )}
                  {h.ongoingSIP > 0 && (
                    <DetailRow label="Monthly SIP" value={formatINR(h.ongoingSIP)} valueClass="text-blue-400" />
                  )}
                </div>

                {/* Investment Journey for this fund */}
                {(() => {
                  const fj = buildJourney(fundTxns, h.currentValue)
                  return fj.length >= 2 ? (
                    <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] p-3">
                      <p className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider mb-2">Investment Journey</p>
                      <JourneyChartLW data={fj} txns={toValueTxns(fundTxns)} height={170} formatMoney={formatINR} />
                    </div>
                  ) : null
                })()}

                {/* Actions — compact inline buttons */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setModal({ invest: { portfolioId: h.portfolioId, fundCode: h.schemeCode, fundName: h.fundName } })}
                    className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[var(--bg-card)] border border-[var(--border)] rounded-lg transition-colors ${h.lumpsumRestricted && h.sipRestricted ? 'text-[var(--text-dim)] cursor-not-allowed opacity-50' : 'text-emerald-400 hover:bg-emerald-500/10'}`}
                    disabled={h.lumpsumRestricted && h.sipRestricted}
                    title={h.lumpsumRestricted && h.sipRestricted ? 'New money stopped: both SIP and lump sum' : 'Buy / Invest'}
                  >
                    <Plus size={14} /> Invest
                  </button>
                  <button
                    onClick={() => setModal({ redeem: { portfolioId: h.portfolioId, fundCode: h.schemeCode } })}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-400 bg-[var(--bg-card)] border border-[var(--border)] hover:bg-rose-500/10 rounded-lg transition-colors"
                  >
                    <Minus size={14} /> Redeem
                  </button>
                  <button
                    onClick={() => setModal({ switchFunds: h.portfolioId })}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-400 bg-[var(--bg-card)] border border-[var(--border)] hover:bg-amber-500/10 rounded-lg transition-colors"
                  >
                    <Repeat2 size={14} /> Switch
                  </button>
                  <button
                    onClick={() => handleDeleteFund(h.portfolioId, h.schemeCode, h.fundName)}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[var(--text-dim)] bg-[var(--bg-card)] border border-[var(--border)] hover:bg-rose-500/10 hover:text-rose-400 rounded-lg transition-colors ml-auto"
                    title="Delete fund from portfolio"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                {/* Fund Transactions */}
                <div>
                  <p className="text-sm font-semibold uppercase tracking-wider text-[var(--text-dim)] px-1 mb-2">Transactions ({fundTxns.length})</p>
                  {fundTxns.length > 0 ? (
                    <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] overflow-hidden">
                      {/* Desktop table */}
                      <div className="hidden sm:block overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-[var(--border-light)] bg-[var(--bg-inset)]">
                              <th className="text-left py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Date</th>
                              <th className="text-left py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Type</th>
                              <th className="text-right py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Units</th>
                              <th className="text-right py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">NAV</th>
                              <th className="text-right py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Amount</th>
                              <th className="text-right py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">P&L</th>
                              <th className="w-8"></th>
                            </tr>
                          </thead>
                          <tbody>
                            {fundTxns.map((t, idx) => {
                              const isBuy = t.type === 'BUY'
                              const hasRealized = !isBuy && t.gainLoss != null && t.gainLoss !== 0
                              const hasUnrealized = isBuy && h.currentNav > 0 && t.price > 0 && t.units > 0
                              const unrealizedPL = hasUnrealized ? (h.currentNav - t.price) * t.units : 0
                              const unrealizedPLPct = hasUnrealized ? ((h.currentNav - t.price) / t.price) * 100 : 0
                              const gl = hasRealized ? t.gainLoss : hasUnrealized ? unrealizedPL : null
                              const glUp = gl != null && gl >= 0
                              const typeBadge = {
                                INITIAL: { bg: 'bg-purple-500/15', text: 'text-purple-400' },
                                SIP: { bg: 'bg-blue-500/15', text: 'text-blue-400' },
                                LUMPSUM: { bg: 'bg-emerald-500/15', text: 'text-emerald-400' },
                                WITHDRAWAL: { bg: 'bg-rose-500/15', text: 'text-[var(--accent-rose)]' },
                                SWITCH: { bg: 'bg-amber-500/15', text: 'text-amber-400' },
                              }[t.transactionType] || { bg: 'bg-gray-500/15', text: 'text-[var(--text-muted)]' }
                              return (
                                <tr key={t.transactionId || `fd-txn-${idx}`} className="border-b border-[var(--border-light)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors">
                                  <td className="py-2.5 px-3 text-xs text-[var(--text-secondary)]">{t.date}</td>
                                  <td className="py-2.5 px-3">
                                    <div className="flex items-center gap-1.5">
                                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${isBuy ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-[var(--accent-rose)]'}`}>{t.type}</span>
                                      <span className={`text-xs font-semibold px-1.5 py-0.5 rounded ${typeBadge.bg} ${typeBadge.text}`}>{t.transactionType}</span>
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 text-right text-xs text-[var(--text-secondary)] tabular-nums">{t.units.toFixed(2)}</td>
                                  <td className="py-2.5 px-3 text-right text-xs text-[var(--text-muted)] tabular-nums">₹{t.price.toFixed(2)}</td>
                                  <td className="py-2.5 px-3 text-right text-xs font-semibold text-[var(--text-primary)] tabular-nums">{formatINR(t.totalAmount)}</td>
                                  <td className="py-2.5 px-3 text-right">
                                    {(hasRealized || hasUnrealized) ? (
                                      <div>
                                        <span className={`text-xs font-semibold tabular-nums ${glUp ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>{glUp ? '+' : ''}{formatINR(gl)}</span>
                                        {hasUnrealized && <p className={`text-[10px] tabular-nums ${glUp ? 'text-emerald-400/70' : 'text-[var(--accent-rose)]/70'}`}>{unrealizedPLPct >= 0 ? '+' : ''}{unrealizedPLPct.toFixed(1)}%</p>}
                                      </div>
                                    ) : (
                                      <span className="text-xs text-[var(--text-dim)]">—</span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-1">
                                    <TxnActionMenu
                                      txn={t}
                                      isOpen={txnMenuOpen === t.transactionId}
                                      onToggle={() => setTxnMenuOpen(txnMenuOpen === t.transactionId ? null : t.transactionId)}
                                      onEdit={() => { setTxnMenuOpen(null); setModal({ editTxn: t }) }}
                                      onDelete={() => { setTxnMenuOpen(null); handleDeleteTransaction(t.transactionId) }}
                                    />
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                      {/* Mobile cards */}
                      <div className="sm:hidden divide-y divide-[var(--row-divider)]">
                        {fundTxns.map((t, idx) => {
                          const isBuy = t.type === 'BUY'
                          const hasRealized = !isBuy && t.gainLoss != null && t.gainLoss !== 0
                          const hasUnrealized = isBuy && h.currentNav > 0 && t.price > 0 && t.units > 0
                          const unrealizedPL = hasUnrealized ? (h.currentNav - t.price) * t.units : 0
                          const unrealizedPLPct = hasUnrealized ? ((h.currentNav - t.price) / t.price) * 100 : 0
                          const gl = hasRealized ? t.gainLoss : hasUnrealized ? unrealizedPL : null
                          const glUp = gl != null && gl >= 0
                          return (
                            <div key={t.transactionId || `fd-txn-m-${idx}`} className="px-4 py-3">
                              <div className="flex items-center justify-between mb-1">
                                <div className="flex items-center gap-1.5">
                                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${isBuy ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-[var(--accent-rose)]'}`}>{t.type}</span>
                                  <span className="text-xs font-semibold text-[var(--text-dim)]">{t.transactionType}</span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <p className="text-xs text-[var(--text-dim)]">{t.date}</p>
                                  <TxnActionMenu
                                    txn={t}
                                    isOpen={txnMenuOpen === t.transactionId}
                                    onToggle={() => setTxnMenuOpen(txnMenuOpen === t.transactionId ? null : t.transactionId)}
                                    onEdit={() => { setTxnMenuOpen(null); setModal({ editTxn: t }) }}
                                    onDelete={() => { setTxnMenuOpen(null); handleDeleteTransaction(t.transactionId) }}
                                  />
                                </div>
                              </div>
                              <div className="flex items-center justify-between text-xs">
                                <p className="text-[var(--text-dim)]">{t.units.toFixed(2)} units @ ₹{t.price.toFixed(2)}</p>
                                <div className="text-right">
                                  <p className="text-xs font-semibold text-[var(--text-primary)] tabular-nums">{formatINR(t.totalAmount)}</p>
                                  {(hasRealized || hasUnrealized) && (
                                    <p className={`text-xs font-semibold tabular-nums ${glUp ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>
                                      {hasUnrealized ? 'P&L' : 'G/L'}: {glUp ? '+' : ''}{formatINR(gl)} {hasUnrealized ? `(${unrealizedPLPct >= 0 ? '+' : ''}${unrealizedPLPct.toFixed(1)}%)` : ''}
                                    </p>
                                  )}
                                </div>
                              </div>
                              {t.notes && <p className="text-xs text-[var(--text-dim)] mt-1">{t.notes}</p>}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] py-8 flex flex-col items-center gap-2">
                      <List size={24} className="text-[var(--text-dim)]" />
                      <p className="text-xs text-[var(--text-muted)]">No transactions yet</p>
                    </div>
                  )}
                </div>
              </div>
            )
          })() : (<>
          {/* ── Portfolio Breakdown — Collapsible Donut Charts (individual portfolio only) ── */}
          {selectedPortfolioId !== 'all' && breakdown && breakdown.assetList.length > 0 && (
            <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] overflow-hidden">
              <button onClick={() => setBreakdownOpen(p => !p)} className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-[var(--bg-hover)] transition-colors">
                <span className="text-sm font-bold text-[var(--text-muted)] uppercase tracking-wider">Portfolio Breakdown</span>
                <ChevronDown size={14} className={`text-[var(--text-dim)] transition-transform duration-200 ${breakdownOpen ? 'rotate-180' : ''}`} />
              </button>
              {breakdownOpen && (
                <div className="px-4 pb-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <DonutCard onClick={goBreakdown} title="Asset Class" data={breakdown.assetList} bgMap={ASSET_BG} />
                    {breakdown.capList.length > 0
                      ? <DonutCard onClick={goBreakdown} title="Market Cap" data={breakdown.capList} bgMap={CAP_BG} />
                      : <button onClick={goBreakdown} className="max-sm:hidden flex items-center justify-center rounded-lg bg-[var(--bg-inset)] border border-dashed border-[var(--border-light)] p-4 hover:border-violet-500/50 hover:bg-[var(--bg-hover)] transition-colors">
                          <p className="text-xs text-[var(--text-dim)] text-center">Classify funds for<br/>market cap breakdown<br/><span className="text-violet-400 font-semibold">Add in Fund Breakdown →</span></p>
                        </button>
                    }
                    {breakdown.geoList?.length > 0
                      ? <DonutCard onClick={goBreakdown} title="Geography" data={breakdown.geoList} bgMap={GEO_BG} />
                      : <button onClick={goBreakdown} className="max-sm:hidden flex items-center justify-center rounded-lg bg-[var(--bg-inset)] border border-dashed border-[var(--border-light)] p-4 hover:border-violet-500/50 hover:bg-[var(--bg-hover)] transition-colors">
                          <p className="text-xs text-[var(--text-dim)] text-center">Classify funds for<br/>geography breakdown<br/><span className="text-violet-400 font-semibold">Add in Fund Breakdown →</span></p>
                        </button>
                    }
                  </div>
                  {(!breakdown.capList.length || !breakdown.geoList?.length) && (
                    <button onClick={goBreakdown} className="sm:hidden w-full mt-3 py-2 rounded-lg border border-dashed border-[var(--border-light)] text-xs text-[var(--text-dim)]">Market cap and geography: <span className="text-violet-400 font-semibold whitespace-nowrap">add in Fund Breakdown →</span></button>
                  )}
                  {!breakdown.hasDetailedAlloc && (
                    <p className="text-xs text-[var(--text-dim)]/50 mt-2 text-center">Based on fund category. <button onClick={goBreakdown} className="underline hover:text-violet-400">Go to Fund Breakdown</button> to add detailed data from Morningstar.</p>
                  )}
                  {breakdown.hasDetailedAlloc && breakdown.configuredCount < breakdown.totalFunds && (
                    <p className="text-xs text-amber-400/70 mt-2 text-center">
                      {breakdown.totalFunds - breakdown.configuredCount} of {breakdown.totalFunds} funds not yet classified
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── Investment Journey (individual portfolio) ── */}
          {selectedPortfolioId !== 'all' && insights && insights.timeline.length >= 2 && (
            <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] p-4">
              <p className="text-sm font-bold text-[var(--text-muted)] uppercase tracking-wider mb-3">Investment Journey</p>
              <JourneyChartLW data={insights.timeline} txns={insights.valueTxns} height={200} formatMoney={formatINR} />
            </div>
          )}

          {/* ── Sub-tabs + Action Buttons (only for individual portfolio) ── */}
          {selectedPortfolioId !== 'all' && (
          <div id="mf-subtabs" className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-mt-28">
            <div className="flex items-center gap-1 bg-[var(--bg-inset)] rounded-lg p-0.5 shrink-0">
              <button
                onClick={() => setSubTab('holdings')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  subTab === 'holdings'
                    ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                }`}
              >
                <Layers size={12} /> Holdings ({selectedPortfolio ? selectedPortfolio.fundCount : holdings.length})
              </button>
              <button
                onClick={() => setSubTab('transactions')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  subTab === 'transactions'
                    ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                }`}
              >
                <List size={12} /> Transactions ({allFilteredTxns.length})
              </button>
              <button
                onClick={() => setSubTab('breakdown')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  subTab === 'breakdown'
                    ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                }`}
              >
                <PieChartIcon size={12} /> <span className="max-sm:hidden">Fund </span>Breakdown ({uniqueFunds.length})
              </button>
            </div>
            <div className="flex items-center gap-1.5 ml-auto shrink-0">
              <button
                onClick={() => setModal({ invest: selectedPortfolioId })}
                className="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 bg-[var(--bg-card)] border border-[var(--border)] hover:bg-[var(--bg-hover)] rounded-lg transition-colors"
              >
                <TrendingUp size={12} /> Invest
              </button>
              <button
                onClick={() => holdings.length > 0 && setModal({ redeem: selectedPortfolioId })}
                disabled={holdings.length === 0}
                className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${holdings.length === 0 ? 'border-[var(--border)] text-[var(--text-dim)] cursor-not-allowed opacity-50 bg-[var(--bg-card)]' : 'text-rose-400 hover:text-rose-300 bg-[var(--bg-card)] border-[var(--border)] hover:bg-[var(--bg-hover)]'}`}
              >
                <ArrowDownCircle size={12} /> Redeem
              </button>
              <button
                onClick={() => holdings.length > 0 && setModal({ switchFunds: selectedPortfolioId })}
                disabled={holdings.length === 0}
                className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${holdings.length === 0 ? 'border-[var(--border)] text-[var(--text-dim)] cursor-not-allowed opacity-50 bg-[var(--bg-card)]' : 'text-amber-400 hover:text-amber-300 bg-[var(--bg-card)] border-[var(--border)] hover:bg-[var(--bg-hover)]'}`}
              >
                <Repeat2 size={12} /> Switch
              </button>
              <button
                onClick={() => setModal({ moveFunds: selectedPortfolioId })}
                title="Move funds from this portfolio to another one"
                className="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-card)] border border-[var(--border)] hover:bg-[var(--bg-hover)] rounded-lg transition-colors"
              >
                <FolderInput size={12} /> Move
              </button>
            </div>
          </div>
          )}

          {/* ── Holdings Tab ── */}
          {selectedPortfolioId !== 'all' && subTab === 'holdings' && (
            <>
              {holdings.length > 0 ? (
                <div className={selectedPortfolioId === 'all' ? 'space-y-4' : ''}>
                {(selectedPortfolioId === 'all' ? holdingsByPortfolio : [{ portfolioId: selectedPortfolioId, holdings: enrichedHoldings }]).map((group) => {
                  const groupPortfolio = portfolioData.find((p) => p.portfolioId === group.portfolioId)
                  // sold funds (no units, with transactions) are history: not listed here (see Transactions), unlike planned funds
                  const groupHoldings = group.holdings.filter((h) => !(groupPortfolio?.soldCodes || new Set()).has(String(h.fundCode || '')) || Number(h.units) > 0)
                  if (!groupHoldings.length && groupPortfolio?.closed) return (
                    <div key={group.portfolioId} className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] px-4 py-6 text-center text-xs text-[var(--text-secondary)]">
                      Everything in this portfolio is sold. Its buys and sells are under Transactions, and its realized profit still counts in your totals.
                    </div>
                  )
                  const groupPL = groupHoldings.reduce((s, h) => s + h.pl, 0)
                  const groupPLUp = groupPL >= 0
                  return (
                <div key={group.portfolioId} className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] overflow-hidden">
                  {/* Portfolio header (only in "All" view) */}
                  {selectedPortfolioId === 'all' && groupPortfolio && (() => {
                    const groupInvested = groupHoldings.reduce((s, h) => s + h.investment, 0)
                    const groupPLPct = groupInvested > 0 ? (groupPL / groupInvested) * 100 : 0
                    return (
                    <button
                      onClick={() => { setSelectedPortfolioId(group.portfolioId); setSubTab('holdings') }}
                      className="w-full px-4 py-2.5 border-b border-[var(--border-light)] bg-[var(--bg-inset)] hover:bg-[var(--bg-inset-hover)] transition-colors text-left"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-bold text-[var(--text-primary)]">{dn(groupPortfolio.portfolioName)}</p>
                          <ChevronRight size={14} className="text-[var(--text-dim)]" />
                        </div>
                        <div className="flex items-center gap-3 text-xs tabular-nums">
                          <span className="text-[var(--text-muted)]">{formatINR(groupPortfolio.currentValue || 0)}</span>
                          <span className={`font-bold ${groupPLUp ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>
                            {groupPLUp ? '+' : ''}{formatINR(groupPL)} ({groupPLUp ? '+' : ''}{groupPLPct.toFixed(1)}%)
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-[var(--text-dim)] mt-0.5">{mv(groupPortfolio.ownerName, 'name')} · {groupHoldings.filter(h => h.units > 0).length} funds</p>
                    </button>
                    )
                  })()}
                  {/* Desktop table */}
                  <div className="hidden lg:block overflow-x-auto">
                    <table className="w-full text-sm">
                      {/* Only show column headers for single portfolio or first group */}
                      <thead>
                        <tr className={`border-b border-[var(--border-light)] ${selectedPortfolioId !== 'all' ? 'bg-[var(--bg-inset)]' : ''}`}>
                          <th className="text-left py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Fund Name</th>
                          <th className="text-right py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Units</th>
                          <th className="text-right py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">
                            <div>NAV</div>
                            <div className="text-xs font-medium text-[var(--text-dim)]">Current / Avg</div>
                          </th>
                          <th className="text-center py-2 px-2 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">
                            <div>All-time high</div>
                            <div className="text-xs font-medium text-[var(--text-dim)]">Below high</div>
                          </th>
                          <th className="text-right py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">
                            <div>Allocation %</div>
                            <div className="text-xs font-medium text-[var(--text-dim)]">Current / Target</div>
                          </th>
                          <th className="text-right py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">
                            <div>Amount</div>
                            <div className="text-xs font-medium text-[var(--text-dim)]" title="Invested = what the units you hold today cost">Current / Cost</div>
                          </th>
                          <th className="text-right py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">
                            <div>P&L</div>
                            <div className="text-xs font-medium text-[var(--text-dim)]">on Holdings</div>
                          </th>
                          <th className="py-2 px-2 w-8"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {groupHoldings.map((h) => {
                          const ath = athColor(h.belowATHPct)
                          const isPlanned = h.units === 0
                          const pData = portfolioData.find((p) => p.portfolioId === h.portfolioId)
                          const totalPortfolioValue = pData?.currentValue || 0

                          // P&L on current holdings
                          const unrealizedPL = h.pl
                          const unrealUp = unrealizedPL >= 0

                          // Planned fund: catch-up lumpsum + steady SIP
                          const plannedBuy = isPlanned && h.targetAllocationPct > 0 && h.targetAllocationPct < 100 && totalPortfolioValue > 0
                            ? (h.targetAllocationPct / (100 - h.targetAllocationPct)) * totalPortfolioValue : 0
                          const steadySIP = isPlanned && h.targetAllocationPct > 0 && pData?.sipTarget >= 100
                            ? (h.targetAllocationPct / 100) * pData.sipTarget : 0

                          return (
                            <tr
                              key={h._key}
                              className={`border-b border-[var(--border-light)] last:border-0 transition-colors ${isPlanned ? 'opacity-60' : 'hover:bg-[var(--bg-hover)]'}`}
                            >
                              <td className="py-3.5 px-3 max-w-[240px]">
                                <div>
                                  <button
                                    onClick={(e) => { e.stopPropagation(); if (!isPlanned) setFundDetailHolding(h) }}
                                    className={`text-xs leading-tight text-left ${isPlanned ? 'text-[var(--text-secondary)] cursor-default' : 'text-[var(--text-secondary)] hover:text-violet-400 transition-colors cursor-pointer'}`}
                                  >
                                    <span className="flex items-center gap-1.5 flex-wrap">
                                      {splitFundName(h.fundName).main}
                                      {isPlanned && <span className="text-xs font-semibold text-violet-400 bg-violet-500/15 px-1.5 py-0.5 rounded">Planned</span>}
                                      {h.lumpsumRestricted && h.sipRestricted && <span className="text-xs font-semibold text-red-400 bg-red-500/15 px-1 py-0.5 rounded flex items-center gap-0.5"><Lock size={9} />Blocked</span>}
                                      {h.lumpsumRestricted && !h.sipRestricted && <span className="text-xs font-semibold text-amber-400 bg-amber-500/15 px-1 py-0.5 rounded flex items-center gap-0.5"><Lock size={9} />SIP only</span>}
                                      {!h.lumpsumRestricted && h.sipRestricted && <span className="text-xs font-semibold text-amber-400 bg-amber-500/15 px-1 py-0.5 rounded flex items-center gap-0.5"><Lock size={9} />Lumpsum only</span>}
                                    </span>
                                    {splitFundName(h.fundName).plan && <p className="text-xs text-[var(--text-dim)] font-normal mt-0.5">{splitFundName(h.fundName).plan}</p>}
                                  </button>
                                  {isPlanned && (plannedBuy > 0 || steadySIP > 0) && (
                                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                      {plannedBuy > 0 && <span className="text-xs text-emerald-400 font-semibold">Buy {formatINR(plannedBuy)}</span>}
                                      {steadySIP > 0 && <span className="text-xs text-blue-400 font-semibold">SIP {formatINR(steadySIP)}/mo</span>}
                                    </div>
                                  )}
                                </div>
                              </td>
                              <td className="py-3.5 px-3 text-right text-xs text-[var(--text-secondary)] tabular-nums">{isPlanned ? '—' : h.units.toFixed(2)}</td>
                              <td className="py-3.5 px-3 text-right">
                                {isPlanned ? (
                                  <span className="text-xs text-[var(--text-dim)]">—</span>
                                ) : (
                                  <>
                                    <p className="text-xs font-semibold text-[var(--text-primary)] tabular-nums">₹{h.currentNav.toFixed(2)}{navDateBit(h) && <span className={`ml-1 text-[10px] font-normal ${navDateBit(h).old ? 'text-amber-400' : 'text-[var(--text-dim)]'}`} title={navDateBit(h).old ? 'NAV not updated for a few days: Settings → Refresh Market Data' : 'Date of this NAV'}>{navDateBit(h).text}</span>}</p>
                                    <p className="text-xs text-[var(--text-dim)] tabular-nums mt-0.5">₹{h.avgNav.toFixed(2)}</p>
                                  </>
                                )}
                              </td>
                              <td className="py-3.5 px-2 text-center">
                                {isPlanned ? (
                                  <span className="text-xs text-[var(--text-dim)]">—</span>
                                ) : h.athNav > 0 && Math.round(h.belowATHPct * 10) / 10 > 0 ? (
                                  <div>
                                    <p className="text-sm font-bold tabular-nums" style={ath}>↓{h.belowATHPct.toFixed(1)}%</p>
                                    <p className="text-xs text-[var(--text-muted)] tabular-nums mt-0.5">₹{h.athNav.toFixed(2)}</p>
                                  </div>
                                ) : h.athNav > 0 ? (
                                  <span className="text-xs text-emerald-400/70 font-semibold">AT HIGH</span>
                                ) : (
                                  <span className="text-xs text-[var(--text-dim)]">—</span>
                                )}
                              </td>
                              <td className="py-3.5 px-3 text-right">
                                {isPlanned ? (
                                  <p className="text-xs font-semibold text-violet-400 tabular-nums">{h.targetAllocationPct.toFixed(1)}%</p>
                                ) : (
                                  <>
                                    <p className="text-xs font-semibold text-[var(--text-primary)] tabular-nums">{h.currentAllocationPct.toFixed(1)}%</p>
                                    <p className="text-xs text-[var(--text-dim)] tabular-nums mt-0.5">{h.targetAllocationPct.toFixed(1)}%</p>
                                  </>
                                )}
                              </td>
                              <td className="py-3.5 px-3 text-right">
                                {isPlanned ? (
                                  <span className="text-xs text-[var(--text-dim)]">—</span>
                                ) : (
                                  <>
                                    <p className="text-xs font-semibold text-[var(--text-primary)] tabular-nums">{formatINR(h.currentValue)}</p>
                                    <p className="text-xs text-[var(--text-dim)] tabular-nums mt-0.5">{formatINR(h.investment)}</p>
                                  </>
                                )}
                              </td>
                              <td className="py-3.5 px-3 text-right">
                                {isPlanned ? (
                                  <span className="text-xs text-[var(--text-dim)]">—</span>
                                ) : (
                                  <>
                                    <p className={`text-xs font-semibold tabular-nums ${unrealUp ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>
                                      {unrealUp ? '+' : ''}{formatINR(unrealizedPL)}
                                    </p>
                                    <p className={`text-xs font-bold tabular-nums mt-0.5 ${unrealUp ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>
                                      {unrealUp ? '+' : ''}{h.plPct.toFixed(1)}%
                                    </p>
                                  </>
                                )}
                              </td>
                              <td className="py-3.5 px-2 text-center">
                                <div className="flex items-center gap-0.5 justify-center">
                                  <button
                                    onClick={(e) => { e.stopPropagation(); setModal({ invest: { portfolioId: h.portfolioId, fundCode: h.schemeCode, fundName: h.fundName } }) }}
                                    className={`w-6 h-6 flex items-center justify-center rounded-full transition-colors ${h.lumpsumRestricted && h.sipRestricted ? 'bg-slate-500/15 text-[var(--text-dim)] cursor-not-allowed' : 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'}`}
                                    title={h.lumpsumRestricted && h.sipRestricted ? 'New money stopped: both SIP and lump sum' : 'Buy / Invest'}
                                    disabled={h.lumpsumRestricted && h.sipRestricted}
                                  >
                                    <Plus size={14} strokeWidth={2.5} />
                                  </button>
                                  {!isPlanned && (
                                    <>
                                      <button
                                        onClick={(e) => { e.stopPropagation(); setModal({ redeem: { portfolioId: h.portfolioId, fundCode: h.schemeCode } }) }}
                                        className="w-6 h-6 flex items-center justify-center rounded-full bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 transition-colors"
                                        title="Sell / Redeem"
                                      >
                                        <Minus size={14} strokeWidth={2.5} />
                                      </button>
                                      <button
                                        onClick={(e) => { e.stopPropagation(); setModal({ switchFunds: h.portfolioId }) }}
                                        className="w-6 h-6 flex items-center justify-center rounded-full bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 transition-colors"
                                        title="Switch Fund"
                                      >
                                        <Repeat2 size={14} strokeWidth={2.5} />
                                      </button>
                                      <button
                                        onClick={(e) => { e.stopPropagation(); handleToggleLumpsumRestricted(h) }}
                                        className={`w-6 h-6 flex items-center justify-center rounded-full transition-colors ${h.lumpsumRestricted ? 'bg-amber-500/20 text-amber-400 hover:bg-amber-500/30' : 'bg-[var(--bg-inset)] text-[var(--text-dim)] hover:text-amber-400 hover:bg-amber-500/15'}`}
                                        title={h.lumpsumRestricted ? 'Lump sum stopped — click to allow' : 'Click to stop new lump sum'}
                                      >
                                        <IndianRupee size={11} strokeWidth={2.5} className={h.lumpsumRestricted ? 'line-through' : ''} />
                                      </button>
                                      <button
                                        onClick={(e) => { e.stopPropagation(); handleToggleSipRestricted(h) }}
                                        className={`w-6 h-6 flex items-center justify-center rounded-full transition-colors ${h.sipRestricted ? 'bg-amber-500/20 text-amber-400 hover:bg-amber-500/30' : 'bg-[var(--bg-inset)] text-[var(--text-dim)] hover:text-amber-400 hover:bg-amber-500/15'}`}
                                        title={h.sipRestricted ? 'SIP stopped — click to allow' : 'Click to stop new SIP'}
                                      >
                                        <Repeat size={11} strokeWidth={2.5} className={h.sipRestricted ? 'line-through' : ''} />
                                      </button>
                                      <button
                                        onClick={(e) => { e.stopPropagation(); handleDeleteFund(h.portfolioId, h.schemeCode, h.fundName) }}
                                        className="w-6 h-6 flex items-center justify-center rounded-full bg-[var(--bg-inset)] text-[var(--text-dim)] hover:bg-rose-500/20 hover:text-rose-400 transition-colors"
                                        title="Delete fund from portfolio"
                                      >
                                        <Trash2 size={11} strokeWidth={2.5} />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Phones: one grouped list, a row per fund (tap opens the fund) */}
                  <div className="lg:hidden divide-y divide-[var(--row-divider)]">
                    {groupHoldings.map((h) => {
                      const isPlanned = h.units === 0
                      const unrealUp = h.pl >= 0
                      const pData = portfolioData.find((p) => p.portfolioId === h.portfolioId)
                      const totalPortfolioValue = pData?.currentValue || 0
                      const plannedBuy = isPlanned && h.targetAllocationPct > 0 && h.targetAllocationPct < 100 && totalPortfolioValue > 0
                        ? (h.targetAllocationPct / (100 - h.targetAllocationPct)) * totalPortfolioValue : 0

                      if (isPlanned) {
                        return (
                          <div key={h._key} className="px-4 py-3.5 opacity-60">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                <p className="text-xs text-[var(--text-primary)] leading-tight">{splitFundName(h.fundName).main}</p>
                                {splitFundName(h.fundName).plan && <p className="text-xs text-[var(--text-dim)]">{splitFundName(h.fundName).plan}</p>}
                              </div>
                              <span className="text-xs font-semibold text-violet-400 bg-violet-500/15 px-1.5 py-0.5 rounded shrink-0">Planned</span>
                            </div>
                            <div className="flex items-center justify-between mt-1.5">
                              <span className="text-xs text-[var(--text-dim)]">Target {h.targetAllocationPct.toFixed(1)}%</span>
                              <div className="flex items-center gap-2">
                                {plannedBuy > 0 && <span className="text-xs text-emerald-400 font-semibold">{formatINR(plannedBuy)}</span>}
                                <button
                                  onClick={() => setModal({ invest: { portfolioId: h.portfolioId, fundCode: h.schemeCode, fundName: h.fundName } })}
                                  className={`flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded ${h.lumpsumRestricted && h.sipRestricted ? 'text-[var(--text-dim)] bg-slate-500/10 cursor-not-allowed' : 'text-emerald-400 bg-emerald-500/10'}`}
                                  disabled={h.lumpsumRestricted && h.sipRestricted}
                                >
                                  <Plus size={10} strokeWidth={2.5} /> {h.lumpsumRestricted && h.sipRestricted ? 'Blocked' : 'Buy'}
                                </button>
                                <button
                                  onClick={() => handleDeleteFund(h.portfolioId, h.schemeCode, h.fundName)}
                                  className="flex items-center gap-1 text-xs px-1.5 py-0.5 rounded text-[var(--text-dim)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                                  title="Delete fund"
                                >
                                  <Trash2 size={10} strokeWidth={2.5} />
                                </button>
                              </div>
                            </div>
                          </div>
                        )
                      }

                      const lock = h.lumpsumRestricted && h.sipRestricted ? ['Blocked', 'text-red-400 bg-red-500/15'] : h.lumpsumRestricted ? ['SIP only', 'text-amber-400 bg-amber-500/15'] : h.sipRestricted ? ['Lumpsum only', 'text-amber-400 bg-amber-500/15'] : null
                      return (
                        <button
                          key={h._key}
                          onClick={() => setFundDetailHolding(h)}
                          className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-[var(--bg-hover)] transition-colors"
                        >
                          <div className="flex-1 min-w-0">
                            <p className="text-[15px] font-medium text-[var(--text-primary)] leading-snug line-clamp-2">{splitFundName(h.fundName).main}</p>
                            <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-[var(--text-dim)] tabular-nums">
                              <span>Invested {formatINR(h.investment)}</span>
                              {lock && <span className={`text-[11px] font-semibold px-1.5 py-px rounded flex items-center gap-0.5 ${lock[1]}`}><Lock size={9} />{lock[0]}</span>}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-[15px] font-semibold text-[var(--text-primary)] tabular-nums">{formatINR(h.currentValue)}</p>
                            <p className={`mt-0.5 text-[13px] font-medium tabular-nums ${unrealUp ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>
                              {unrealUp ? '+' : ''}{h.plPct.toFixed(1)}%
                            </p>
                          </div>
                          <ChevronRight size={16} className="shrink-0 text-[var(--text-dim)]" />
                        </button>
                      )
                    })}
                  </div>
                </div>
                  )
                })}
                </div>
              ) : (
                <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] py-10 flex flex-col items-center gap-3">
                  <Wallet size={28} className="text-[var(--text-dim)]" />
                  <p className="text-sm text-[var(--text-muted)]">No holdings{selectedPortfolio ? ' in this portfolio' : ''}</p>
                  <button onClick={() => setModal({ invest: selectedPortfolioId !== 'all' ? selectedPortfolioId : undefined })} className="text-xs font-semibold text-emerald-400 hover:text-emerald-300">
                    Add your first fund
                  </button>
                </div>
              )}
            </>
          )}

          {/* ── Buy Opportunities + Rebalance (below holdings) ── */}
          {selectedPortfolioId !== 'all' && subTab === 'holdings' && insights && (
            <div className="space-y-3">
              {/* Buy Opportunities */}
              {insights.athDeduped.length > 0 && (
                <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] p-4">
                  <p className="text-sm font-bold text-[var(--text-muted)] uppercase tracking-wider mb-1">Below their high</p>
                  <p className="text-xs text-[var(--text-dim)] mb-3">Funds trading below All-Time High</p>
                  {insights.athDeduped.map((h, idx) => {
                    const { main } = splitFundName(h.fundName)
                    const isStrongBuy = h.belowATHPct >= 10
                    return (
                      <div key={h.fundName} className="flex items-center justify-between py-2.5"
                           style={{ borderBottom: idx < insights.athDeduped.length - 1 ? '1px solid rgba(128,128,128,0.06)' : 'none' }}>
                        <div className="min-w-0">
                          <p className="text-[13px] text-[var(--text-primary)] font-medium truncate">{main}</p>
                          <p className="text-xs text-[var(--text-dim)] tabular-nums mt-0.5">{mv(formatINR(h.currentValue), 'value')}</p>
                        </div>
                        <div className="text-right shrink-0 ml-3">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold"
                                style={{
                                  background: isStrongBuy ? 'rgba(34,211,238,0.12)' : 'rgba(251,191,36,0.10)',
                                  color: isStrongBuy ? '#22d3ee' : '#fbbf24',
                                }}>
                            {isStrongBuy ? 'Far below high' : 'Below high'}
                          </span>
                          <p className="text-xs mt-0.5 font-medium tabular-nums"
                             style={{ color: isStrongBuy ? '#22d3ee' : '#fbbf24' }}>
                            &#9660; {h.belowATHPct.toFixed(1)}% below ATH
                          </p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {/* Rebalance Needed (hidden if portfolio has skipRebalance) */}
              {selectedPortfolio && !selectedPortfolio.skipRebalance && (() => {
                const threshold = (selectedPortfolio.rebalanceThreshold || 0.05) * 100
                const rebalanceHoldings = enrichedHoldings
                  .filter(h => h.units > 0 && h.targetAllocationPct > 0)
                  .map(h => ({
                    fundName: splitFundName(h.fundName).main,
                    fundCode: h.schemeCode,
                    currentPct: Math.round(h.currentAllocationPct * 10) / 10,
                    targetPct: Math.round(h.targetAllocationPct * 10) / 10,
                    drift: Math.round((h.currentAllocationPct - h.targetAllocationPct) * 10) / 10,
                    currentValue: h.currentValue,
                    investment: h.investment,
                  }))
                  .filter(h => Math.abs(h.drift) > threshold)
                  .sort((a, b) => Math.abs(b.drift) - Math.abs(a.drift))

                if (rebalanceHoldings.length === 0) return null

                const totalValue = enrichedHoldings.filter(h => h.units > 0).reduce((s, h) => s + h.currentValue, 0)

                return (
                  <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] p-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--text-muted)] uppercase tracking-wider">Rebalance Needed</p>
                        <p className="text-xs text-[var(--text-dim)] mt-0.5">Funds drifting more than {threshold}% from target allocation</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-bold tabular-nums px-2 py-0.5 rounded-full bg-violet-500/10 text-violet-400 whitespace-nowrap">
                          {rebalanceHoldings.length} fund{rebalanceHoldings.length !== 1 ? 's' : ''}
                        </span>
                        <button
                          onClick={() => setModal({ rebalance: selectedPortfolio.portfolioId })}
                          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-violet-500/15 text-violet-400 hover:bg-violet-500/25 transition-colors border border-violet-500/20"
                          title="Open Rebalance Details"
                        >
                          <Scale size={13} />
                          <span className="text-[10px] uppercase tracking-wider font-bold">Rebalance</span>
                        </button>
                      </div>
                    </div>
                    {/* Desktop view */}
                    <div className="hidden sm:block">
                      <div className="grid grid-cols-[1fr_90px_60px_180px_70px_80px] gap-2 text-[10px] text-[var(--text-dim)] font-semibold uppercase tracking-wider pb-1 mb-1 border-b border-[var(--border-light)]">
                        <span>Fund</span>
                        <span className="text-right">Current → Target</span>
                        <span className="text-right">Drift</span>
                        <span className="text-center">Allocation Bar</span>
                        <span className="text-right">Amount</span>
                        <span className="text-right">Action</span>
                      </div>
                      {rebalanceHoldings.map((item, idx) => {
                        const isOver = item.drift > 0
                        const maxPct = Math.max(item.currentPct, item.targetPct, 1)
                        const rebalanceAmt = Math.abs(item.drift / 100 * totalValue)
                        return (
                          <div key={idx} className="grid grid-cols-[1fr_90px_60px_180px_70px_80px] gap-2 items-center py-2"
                               style={{ borderBottom: idx < rebalanceHoldings.length - 1 ? '1px solid rgba(128,128,128,0.06)' : 'none' }}>
                            <div className="text-xs text-[var(--text-primary)] font-medium truncate min-w-0">{item.fundName}</div>
                            <div className="text-xs tabular-nums text-right text-[var(--text-secondary)]">
                              {item.currentPct}% → {item.targetPct}%
                            </div>
                            <div className={`text-xs tabular-nums text-right font-bold ${isOver ? 'text-amber-400' : 'text-blue-400'}`}>
                              {isOver ? '+' : ''}{item.drift}%
                            </div>
                            <div className="relative h-4 rounded bg-[var(--bg-inset)] overflow-hidden">
                              <div className="absolute inset-y-0 left-0 rounded"
                                   style={{
                                     width: `${(item.currentPct / maxPct) * 100}%`,
                                     background: isOver ? 'rgba(251,146,60,0.3)' : 'rgba(96,165,250,0.3)',
                                   }} />
                              <div className="absolute inset-y-0 w-0.5 bg-violet-400/80"
                                   style={{ left: `${(item.targetPct / maxPct) * 100}%` }} />
                            </div>
                            <div className="text-xs tabular-nums text-right text-[var(--text-muted)]">
                              {formatINR(rebalanceAmt)}
                            </div>
                            <div className="text-right">
                              <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                isOver ? 'bg-amber-500/10 text-amber-400' : 'bg-blue-500/10 text-blue-400'
                              }`}>
                                {isOver ? 'Reduce' : 'Add'}
                              </span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                    {/* Mobile view */}
                    <div className="sm:hidden space-y-2">
                      {rebalanceHoldings.map((item, idx) => {
                        const isOver = item.drift > 0
                        const rebalanceAmt = Math.abs(item.drift / 100 * totalValue)
                        return (
                          <div key={idx} className="py-2" style={{ borderBottom: idx < rebalanceHoldings.length - 1 ? '1px solid rgba(128,128,128,0.06)' : 'none' }}>
                            <div className="flex items-center justify-between">
                              <p className="text-xs text-[var(--text-primary)] font-medium truncate flex-1 min-w-0">{item.fundName}</p>
                              <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ml-2 ${
                                isOver ? 'bg-amber-500/10 text-amber-400' : 'bg-blue-500/10 text-blue-400'
                              }`}>
                                {isOver ? 'Reduce' : 'Add'} {formatINR(rebalanceAmt)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 mt-1 text-xs text-[var(--text-dim)] tabular-nums">
                              <span>{item.currentPct}% → {item.targetPct}%</span>
                              <span className={`font-bold ${isOver ? 'text-amber-400' : 'text-blue-400'}`}>
                                ({isOver ? '+' : ''}{item.drift}%)
                              </span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                    <button
                      onClick={() => setModal({ allocations: selectedPortfolioId })}
                      className="mt-3 w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-violet-400 bg-violet-500/10 hover:bg-violet-500/20 border border-violet-500/20 rounded-lg transition-colors"
                    >
                      <Settings2 size={13} /> Open Allocation Manager
                    </button>
                  </div>
                )
              })()}
            </div>
          )}

          {/* ── Transactions Tab ── */}
          {selectedPortfolioId !== 'all' && subTab === 'transactions' && (
            <>
              {/* Fund filter */}
              {txnFundNames.length > 1 && (
                <div className="flex items-center gap-2 px-1">
                  <Filter size={12} className="text-[var(--text-dim)]" />
                  <select
                    value={txnFundFilter}
                    onChange={(e) => setTxnFundFilter(e.target.value)}
                    className="text-xs bg-[var(--bg-input)] border border-[var(--border-input)] text-[var(--text-primary)] rounded-lg px-3 py-1.5 max-w-[350px] truncate"
                  >
                    <option value="all">All Funds ({allFilteredTxns.length})</option>
                    {txnFundNames.map((name) => (
                      <option key={name} value={name}>{name} ({allFilteredTxns.filter((t) => t.fundName === name).length})</option>
                    ))}
                  </select>
                  {txnFundFilter !== 'all' && (
                    <button onClick={() => setTxnFundFilter('all')} className="text-xs text-[var(--text-dim)] hover:text-[var(--text-muted)] underline">Clear</button>
                  )}
                </div>
              )}

              {transactions.length > 0 ? (
                <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] overflow-hidden">
                  <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[var(--border-light)] bg-[var(--bg-inset)]">
                          <th className="text-left py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Date</th>
                          <th className="text-left py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Type</th>
                          <th className="text-left py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Fund</th>
                          <th className="text-right py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Units</th>
                          <th className="text-right py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">NAV</th>
                          <th className="text-right py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">Amount</th>
                          <th className="text-right py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider">P&L</th>
                          <th className="w-8"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {transactions.map((t, idx) => {
                          const isBuy = t.type === 'BUY'
                          const curNav = currentNavMap[`${t.portfolioId}:${t.fundCode}`]
                          const hasRealized = !isBuy && t.gainLoss != null && t.gainLoss !== 0
                          const hasUnrealized = isBuy && curNav > 0 && t.price > 0 && t.units > 0
                          const unrealizedPL = hasUnrealized ? (curNav - t.price) * t.units : 0
                          const unrealizedPLPct = hasUnrealized ? ((curNav - t.price) / t.price) * 100 : 0
                          const gl = hasRealized ? t.gainLoss : hasUnrealized ? unrealizedPL : null
                          const glUp = gl != null && gl >= 0
                          const portfolio = selectedPortfolioId === 'all' ? portfolioData.find((p) => p.portfolioId === t.portfolioId) : null
                          const typeBadge = {
                            INITIAL: { bg: 'bg-purple-500/15', text: 'text-purple-400' },
                            SIP: { bg: 'bg-blue-500/15', text: 'text-blue-400' },
                            LUMPSUM: { bg: 'bg-emerald-500/15', text: 'text-emerald-400' },
                            WITHDRAWAL: { bg: 'bg-rose-500/15', text: 'text-[var(--accent-rose)]' },
                            SWITCH: { bg: 'bg-amber-500/15', text: 'text-amber-400' },
                          }[t.transactionType] || { bg: 'bg-gray-500/15', text: 'text-[var(--text-muted)]' }
                          return (
                            <tr key={t.transactionId || `txn-${idx}`} className="border-b border-[var(--border-light)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors group">
                              <td className="py-2.5 px-3 text-xs text-[var(--text-secondary)]">{t.date}</td>
                              <td className="py-2.5 px-3">
                                <div className="flex items-center gap-1.5">
                                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${isBuy ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-[var(--accent-rose)]'}`}>
                                    {t.type}
                                  </span>
                                  <span className={`text-xs font-semibold px-1.5 py-0.5 rounded ${typeBadge.bg} ${typeBadge.text}`}>
                                    {t.transactionType}
                                  </span>
                                </div>
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="max-w-[200px]">
                                  <p className="text-xs text-[var(--text-primary)] truncate">{splitFundName(t.fundName).main}</p>
                                  {splitFundName(t.fundName).plan && <p className="text-xs text-[var(--text-dim)]">{splitFundName(t.fundName).plan}</p>}
                                </div>
                                {portfolio && <p className="text-xs text-[var(--text-dim)]">{dn(portfolio.portfolioName)}</p>}
                              </td>
                              <td className="py-2.5 px-3 text-right text-xs text-[var(--text-secondary)] tabular-nums">{t.units.toFixed(2)}</td>
                              <td className="py-2.5 px-3 text-right text-xs text-[var(--text-muted)] tabular-nums">₹{t.price.toFixed(2)}</td>
                              <td className="py-2.5 px-3 text-right text-xs font-semibold text-[var(--text-primary)] tabular-nums">{formatINR(t.totalAmount)}</td>
                              <td className="py-2.5 px-3 text-right">
                                {(hasRealized || hasUnrealized) ? (
                                  <div>
                                    <span className={`text-xs font-semibold tabular-nums ${glUp ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>
                                      {glUp ? '+' : ''}{formatINR(gl)}
                                    </span>
                                    {hasUnrealized && (
                                      <p className={`text-[10px] tabular-nums ${glUp ? 'text-emerald-400/70' : 'text-[var(--accent-rose)]/70'}`}>
                                        {unrealizedPLPct >= 0 ? '+' : ''}{unrealizedPLPct.toFixed(1)}%
                                      </p>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-xs text-[var(--text-dim)]">—</span>
                                )}
                              </td>
                              <td className="py-2.5 px-1">
                                <TxnActionMenu
                                  txn={t}
                                  isOpen={txnMenuOpen === t.transactionId}
                                  onToggle={() => setTxnMenuOpen(txnMenuOpen === t.transactionId ? null : t.transactionId)}
                                  onEdit={() => { setTxnMenuOpen(null); setModal({ editTxn: t }) }}
                                  onDelete={() => { setTxnMenuOpen(null); handleDeleteTransaction(t.transactionId) }}
                                />
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile cards */}
                  <div className="sm:hidden divide-y divide-[var(--row-divider)]">
                    {transactions.map((t, idx) => {
                      const isBuy = t.type === 'BUY'
                      const curNav = currentNavMap[`${t.portfolioId}:${t.fundCode}`]
                      const hasRealized = !isBuy && t.gainLoss != null && t.gainLoss !== 0
                      const hasUnrealized = isBuy && curNav > 0 && t.price > 0 && t.units > 0
                      const unrealizedPL = hasUnrealized ? (curNav - t.price) * t.units : 0
                      const unrealizedPLPct = hasUnrealized ? ((curNav - t.price) / t.price) * 100 : 0
                      const gl = hasRealized ? t.gainLoss : hasUnrealized ? unrealizedPL : null
                      const glUp = gl != null && gl >= 0
                      return (
                        <div key={t.transactionId || `txn-m-${idx}`} className="px-4 py-3">
                          <div className="flex items-center justify-between mb-1">
                            <div className="flex items-center gap-1.5">
                              <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${isBuy ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-[var(--accent-rose)]'}`}>
                                {t.type}
                              </span>
                              <span className="text-xs font-semibold text-[var(--text-dim)]">{t.transactionType}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <p className="text-xs text-[var(--text-dim)]">{t.date}</p>
                              <TxnActionMenu
                                txn={t}
                                isOpen={txnMenuOpen === t.transactionId}
                                onToggle={() => setTxnMenuOpen(txnMenuOpen === t.transactionId ? null : t.transactionId)}
                                onEdit={() => { setTxnMenuOpen(null); setModal({ editTxn: t }) }}
                                onDelete={() => { setTxnMenuOpen(null); handleDeleteTransaction(t.transactionId) }}
                              />
                            </div>
                          </div>
                          <div className="mb-1">
                            <p className="text-xs text-[var(--text-primary)] truncate">{splitFundName(t.fundName).main}</p>
                            {splitFundName(t.fundName).plan && <p className="text-xs text-[var(--text-dim)]">{splitFundName(t.fundName).plan}</p>}
                          </div>
                          <div className="flex items-center justify-between text-xs">
                            <p className="text-[var(--text-dim)]">{t.units.toFixed(2)} units @ ₹{t.price.toFixed(2)}</p>
                            <div className="text-right">
                              <p className="text-xs font-semibold text-[var(--text-primary)] tabular-nums">{formatINR(t.totalAmount)}</p>
                              {(hasRealized || hasUnrealized) && (
                                <p className={`text-xs font-semibold tabular-nums ${glUp ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>
                                  {hasUnrealized ? 'P&L' : 'G/L'}: {glUp ? '+' : ''}{formatINR(gl)} {hasUnrealized ? `(${unrealizedPLPct >= 0 ? '+' : ''}${unrealizedPLPct.toFixed(1)}%)` : ''}
                                </p>
                              )}
                            </div>
                          </div>
                          {t.notes && <p className="text-xs text-[var(--text-dim)] mt-1">{t.notes}</p>}
                        </div>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] py-10 flex flex-col items-center gap-3">
                  <List size={28} className="text-[var(--text-dim)]" />
                  <p className="text-sm text-[var(--text-muted)]">{txnFundFilter !== 'all' ? 'No transactions for this fund' : 'No transactions yet'}</p>
                  {txnFundFilter !== 'all' ? (
                    <button onClick={() => setTxnFundFilter('all')} className="text-xs font-semibold text-violet-400 hover:text-violet-300">
                      Show all transactions
                    </button>
                  ) : (
                    <button onClick={() => setModal({ invest: selectedPortfolioId !== 'all' ? selectedPortfolioId : undefined })} className="text-xs font-semibold text-emerald-400 hover:text-emerald-300">
                      Make your first investment
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {/* ── Fund Breakdown Tab ── */}
          {selectedPortfolioId !== 'all' && subTab === 'breakdown' && (
            <>
              {uniqueFunds.length > 0 ? (
                <div>
                  <p className="text-xs text-[var(--text-dim)] px-1 mb-2">Copy allocation data from <span className="font-semibold text-[var(--text-muted)]">morningstar.in</span> → Fund → Portfolio tab</p>
                  <div className="space-y-2">
                    {uniqueFunds.map(fund => {
                      const existing = assetAllocations?.find(a => a.fundCode === fund.fundCode)
                      return (
                        <FundAllocationRow
                          key={fund.fundCode}
                          fund={fund}
                          existing={existing}
                          onConfigure={() => setModal({ classifyFund: { fund, existing } })}
                        />
                      )
                    })}
                  </div>
                </div>
              ) : (
                <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] py-10 flex flex-col items-center gap-3">
                  <PieChartIcon size={28} className="text-[var(--text-dim)]" />
                  <p className="text-sm text-[var(--text-muted)]">No funds to configure</p>
                </div>
              )}
            </>
          )}

          </>)}
        </>
      )}

      {modals}
    </div>
  )
}

/* ── Stat Card ── */
function StatCard({ label, value, sub, positive, bold, title }) {
  return (
    <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] px-4 py-3" title={title}>
      <p className="text-xs text-[var(--text-dim)] uppercase tracking-wider mb-1">{label}</p>
      <p className={`text-sm tabular-nums ${bold ? 'font-bold' : 'font-semibold'} ${
        positive === undefined ? 'text-[var(--text-primary)]' : positive ? 'text-emerald-400' : 'text-[var(--accent-rose)]'
      }`}>
        {value}
      </p>
      {sub && (
        <p className={`text-xs font-semibold tabular-nums mt-0.5 ${positive === undefined ? 'text-[var(--text-dim)]' : positive ? 'text-emerald-400' : 'text-[var(--accent-rose)]'}`}>
          {sub}
        </p>
      )}
    </div>
  )
}

/* ── Detail Row (for fund detail page) ── */
function DetailRow({ label, value, valueStyle, valueClass }) {
  return (
    <div className="flex items-center justify-between px-3.5 py-2">
      <p className="text-xs text-[var(--text-dim)]">{label}</p>
      <p className={`text-xs font-semibold tabular-nums ${valueClass || 'text-[var(--text-primary)]'}`} style={valueStyle}>{value}</p>
    </div>
  )
}

/* ── Transaction Action Menu (3-dot dropdown via portal with backdrop) ── */
function TxnActionMenu({ txn, isOpen, onToggle, onEdit, onDelete }) {
  const buttonRef = useRef(null)
  const [pos, setPos] = useState({ top: 0, right: 0 })

  if (!txn.transactionId) return null

  function handleToggle(e) {
    e.stopPropagation()
    if (!isOpen && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect()
      setPos({ top: rect.bottom + 4, right: window.innerWidth - rect.right })
    }
    onToggle()
  }

  return (
    <>
      <button
        ref={buttonRef}
        onClick={handleToggle}
        className="p-1 rounded-md text-[var(--text-dim)] hover:text-[var(--text-muted)] hover:bg-[var(--bg-hover)] transition-colors"
        title="Actions"
      >
        <MoreVertical size={14} />
      </button>
      {isOpen && createPortal(
        <>
          {/* Transparent backdrop to catch outside clicks */}
          <div
            style={{ position: 'fixed', inset: 0, zIndex: 9998 }}
            onClick={(e) => { e.stopPropagation(); onToggle() }}
          />
          {/* Menu */}
          <div
            style={{ position: 'fixed', top: pos.top, right: pos.right, zIndex: 9999 }}
            className="bg-[var(--bg-dropdown)] border border-white/10 rounded-lg shadow-2xl py-1 min-w-[120px] animate-fade-in"
          >
            <button
              onClick={(e) => { e.stopPropagation(); onEdit() }}
              className="w-full text-left px-3 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] flex items-center gap-2 transition-colors"
            >
              <Pencil size={12} /> Edit
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); onDelete() }}
              className="w-full text-left px-3 py-2 text-xs text-[var(--accent-rose)] hover:bg-rose-500/10 flex items-center gap-2 transition-colors"
            >
              <Trash2 size={12} /> Delete
            </button>
          </div>
        </>,
        document.body
      )}
    </>
  )
}

/* ── Edit Transaction Form ── */
function EditTxnForm({ txn, onSave, onCancel }) {
  const [date, setDate] = useState(() => {
    const parsed = parseDate(txn.date)
    return parsed ? parsed.toISOString().split('T')[0] : ''
  })
  const [units, setUnits] = useState(String(txn.units || ''))
  const [price, setPrice] = useState(String(txn.price || ''))
  const [notes, setNotes] = useState(txn.notes || '')
  const [saving, setSaving] = useState(false)

  const totalAmount = (Number(units) || 0) * (Number(price) || 0)

  async function handleSubmit() {
    if (!units || Number(units) <= 0) return
    if (!price || Number(price) <= 0) return
    setSaving(true)
    try {
      await onSave({
        transactionId: txn.transactionId,
        date,
        units,
        price,
        notes,
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-[var(--bg-inset)] rounded-lg px-3 py-2 border border-[var(--border-light)]">
        <p className="text-xs text-[var(--text-dim)]">{splitFundName(txn.fundName).main}</p>
        {splitFundName(txn.fundName).plan && <p className="text-xs text-[var(--text-dim)]">{splitFundName(txn.fundName).plan}</p>}
        <p className="text-xs text-[var(--text-muted)]">
          {txn.type} · {txn.transactionType} · {txn.transactionId}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5">Date</label>
          <FormDateInput value={date} onChange={setDate} />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5">Units</label>
          <input
            type="number"
            value={units}
            onChange={(e) => setUnits(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-[var(--bg-input)] border border-[var(--border-input)] text-[var(--text-primary)] rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5">NAV (price)</label>
          <input
            type="number"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-[var(--bg-input)] border border-[var(--border-input)] text-[var(--text-primary)] rounded-lg"
          />
        </div>
      </div>

      {totalAmount > 0 && (
        <div className="bg-[var(--bg-inset)] rounded-lg px-3 py-2 border border-[var(--border-light)]">
          <p className="text-xs text-[var(--text-dim)]">Total Amount</p>
          <p className="text-sm font-bold text-[var(--text-primary)] tabular-nums">{formatINR(totalAmount)}</p>
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5">Notes</label>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional notes..."
          className="w-full px-3 py-2 text-sm bg-[var(--bg-input)] border border-[var(--border-input)] text-[var(--text-primary)] rounded-lg"
        />
      </div>

      <div className="flex items-center justify-end gap-3 pt-2 border-t border-[var(--border-light)]">
        <button onClick={onCancel} className="px-4 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
          Cancel
        </button>
        <button
          onClick={handleSubmit}
          disabled={saving || !units || Number(units) <= 0 || !price || Number(price) <= 0}
          className="px-4 py-2 text-xs font-bold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {saving ? 'Saving...' : 'Update Transaction'}
        </button>
      </div>
    </div>
  )
}

/* ── Fund Allocation Row (display only — edit via modal) ── */
const ALLOC_DISPLAY = [
  { key: 'Equity', bg: 'bg-violet-500' },
  { key: 'Debt', bg: 'bg-sky-500' },
  { key: 'Cash', bg: 'bg-teal-400' },
  { key: 'Commodities', bg: 'bg-yellow-500' },
  { key: 'Real Estate', bg: 'bg-orange-500' },
  { key: 'Other', bg: 'bg-slate-400' },
]
const CAP_ABBR = { Giant: 'G', Large: 'L', Mid: 'M', Small: 'S', Micro: 'Mi' }
const GEO_ABBR = { India: 'India', Global: 'Global' }

function AllocPills({ entries, colorMap }) {
  return entries.map(([k, v]) => (
    <span key={k} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] tabular-nums whitespace-nowrap" style={{ background: (colorMap[k] || '#94a3b8') + '18' }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: colorMap[k] || '#94a3b8' }} />
      <span style={{ color: colorMap[k] || '#94a3b8' }}>{k}</span>
      <span className="text-[var(--text-secondary)]">{v}%</span>
    </span>
  ))
}

function FundAllocationRow({ fund, existing, onConfigure }) {
  const hasData = existing?.assetAllocation && Object.keys(existing.assetAllocation).length > 0

  const assetEntries = hasData ? [...ALLOC_DISPLAY.map(d => [d.key, existing.assetAllocation[d.key] || 0]).filter(([, v]) => v > 0),
    ...Object.entries(existing.assetAllocation || {}).filter(([k, v]) => v > 0 && !ALLOC_DISPLAY.some(d => d.key === k))] : []
  const capEntries = Object.entries(existing?.equityAllocation || {}).filter(([, v]) => v > 0)
  const geoEntries = Object.entries(existing?.geoAllocation || {}).filter(([, v]) => v > 0)

  return (
    <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] px-3 py-2.5">
      {hasData ? (
        <div className="grid grid-cols-3 gap-3">
          {/* Column 1: Fund name + Geography */}
          <div className="flex flex-col justify-between h-full">
            <div className="flex items-start justify-between">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--text-primary)] truncate">{splitFundName(fund.fundName).main}</p>
                {splitFundName(fund.fundName).plan && <p className="text-xs text-[var(--text-dim)]">{splitFundName(fund.fundName).plan}</p>}
              </div>
              <button onClick={onConfigure}
                className="p-1.5 rounded-lg text-[var(--text-dim)] hover:text-violet-400 hover:bg-violet-500/10 transition-colors shrink-0 ml-1"
                title="Classify fund">
                <Settings2 size={15} />
              </button>
            </div>
            {geoEntries.length > 0 && (
              <div className="mt-auto pt-1.5">
                <div className="rounded-lg px-2.5 py-2" style={{ background: 'rgba(128,128,128,0.04)', border: '1px solid rgba(128,128,128,0.08)' }}>
                  <span className="text-[10px] font-semibold text-[var(--text-dim)] uppercase tracking-wider block mb-1">Geography</span>
                  <div className="flex flex-wrap gap-1">
                    {geoEntries.map(([k, v]) => (
                      <span key={k} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs tabular-nums whitespace-nowrap"
                            style={{ background: (GEO_CLS_COLOR[k] || '#94a3b8') + '18' }}>
                        <span className="w-2 h-2 rounded-full" style={{ background: GEO_CLS_COLOR[k] || '#94a3b8' }} />
                        <span style={{ color: GEO_CLS_COLOR[k] || '#94a3b8' }}>{k}</span>
                        <span className="text-[var(--text-secondary)]">{v}%</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
          {/* Column 2: Asset Allocation */}
          <div className="rounded-lg px-2.5 py-2" style={{ background: 'rgba(128,128,128,0.04)', border: '1px solid rgba(128,128,128,0.08)' }}>
            <span className="text-[10px] font-semibold text-[var(--text-dim)] uppercase tracking-wider block mb-1">Asset Allocation</span>
            <div className="flex flex-col gap-0.5">
              {assetEntries.map(([k, v]) => (
                <span key={k} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs tabular-nums whitespace-nowrap w-fit"
                      style={{ background: (ASSET_CLS_COLOR[k] || '#94a3b8') + '18' }}>
                  <span className="w-2 h-2 rounded-full" style={{ background: ASSET_CLS_COLOR[k] || '#94a3b8' }} />
                  <span style={{ color: ASSET_CLS_COLOR[k] || '#94a3b8' }}>{k}</span>
                  <span className="text-[var(--text-secondary)]">{v}%</span>
                </span>
              ))}
            </div>
          </div>
          {/* Column 3: Market Cap */}
          {capEntries.length > 0 && (
            <div className="rounded-lg px-2.5 py-2" style={{ background: 'rgba(128,128,128,0.04)', border: '1px solid rgba(128,128,128,0.08)' }}>
              <span className="text-[10px] font-semibold text-[var(--text-dim)] uppercase tracking-wider block mb-1">Market Cap</span>
              <div className="flex flex-col gap-0.5">
                {capEntries.map(([k, v]) => (
                  <span key={k} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs tabular-nums whitespace-nowrap w-fit"
                        style={{ background: (CAP_CLS_COLOR[k] || '#94a3b8') + '18' }}>
                    <span className="w-2 h-2 rounded-full" style={{ background: CAP_CLS_COLOR[k] || '#94a3b8' }} />
                    <span style={{ color: CAP_CLS_COLOR[k] || '#94a3b8' }}>{k}</span>
                    <span className="text-[var(--text-secondary)]">{v}%</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{splitFundName(fund.fundName).main}</p>
            {splitFundName(fund.fundName).plan && <p className="text-[10px] text-[var(--text-dim)]">{splitFundName(fund.fundName).plan}</p>}
            <p className="text-[10px] text-[var(--text-dim)] italic mt-1">Not classified — click ⚙ to configure</p>
          </div>
          <button onClick={onConfigure}
            className="p-1.5 rounded-lg text-[var(--text-dim)] hover:text-violet-400 hover:bg-violet-500/10 transition-colors shrink-0 ml-3"
            title="Classify fund">
            <Settings2 size={14} />
          </button>
        </div>
      )}
    </div>
  )
}

/* ── Donut Chart Card (Recharts) ── */
function DonutCard({ title, data, bgMap, onClick }) {
  return (
    <div onClick={onClick} role={onClick ? 'button' : undefined} title={onClick ? 'Open Fund Breakdown to see or edit each fund' : undefined}
      className={`rounded-lg bg-[var(--bg-inset)] border border-[var(--border-light)] p-3 ${onClick ? 'cursor-pointer hover:border-violet-500/50 transition-colors' : ''}`}>
      <p className="text-sm font-bold text-[var(--text-muted)] uppercase tracking-wider mb-2 text-center">{title}</p>
      <div className="w-full h-[120px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="pct" nameKey="name" cx="50%" cy="50%" innerRadius={30} outerRadius={48} paddingAngle={2} stroke="none">
              {data.map((d, i) => <Cell key={i} fill={d.fill} />)}
            </Pie>
            <Tooltip
              content={({ payload }) => {
                if (!payload?.length) return null
                const d = payload[0].payload
                return (
                  <div className="bg-[var(--bg-dropdown)] border border-white/10 rounded-lg px-2.5 py-1.5 shadow-xl">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">{d.name}</p>
                    <p className="text-xs text-[var(--text-muted)] tabular-nums">{d.pct.toFixed(1)}%</p>
                  </div>
                )
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap justify-center gap-x-3 gap-y-0.5 mt-1">
        {data.map(d => (
          <span key={d.name} className="flex items-center gap-1 text-xs text-[var(--text-muted)] tabular-nums">
            <span className={`w-1.5 h-1.5 rounded-full ${bgMap[d.name] || 'bg-slate-500'}`} />
            {d.name} {d.pct < 1 ? d.pct.toFixed(1) : d.pct.toFixed(0)}%
          </span>
        ))}
      </div>
    </div>
  )
}
