import PhoneSummary from '../../components/PhoneSummary'
import { lazy as lazyA, Suspense as SuspenseA } from 'react'
import LaptopFrame from '../../components/LaptopFrame'
const AllFundsPhone = lazyA(() => import('./AllFundsPhone'))
import { useMemo, useState, useEffect, useRef, Fragment } from 'react'
import { useNavigate } from 'react-router-dom'
import { Layers, Search, ChevronDown, ChevronRight, ArrowUp, ArrowDown, ArrowUpDown, Eye, EyeOff, Wallet, Check, Info, X, SlidersHorizontal, Presentation, Minimize2, Users, TrendingUp, TrendingDown, Gauge, PiggyBank, ReceiptIndianRupee, Sprout, HandCoins, Percent, History } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useFamily } from '../../context/FamilyContext'
import { useMaskText } from '../../hooks/useMaskText'
import { formatINR, splitFundName } from '../../data/familyData'
import { yearsBetween } from '../../utils/mfMetrics'
import { CATEGORY_COLORS } from '../../utils/fundCategory'
import { buildFundsModel, resolvePortfolioOwners } from '../../utils/fundsDashboard'
import SummaryCards, { toneOf } from '../../components/SummaryCards'
import { useSideNavOverride } from '../../components/SideNav'
import MFTabs, { MFPhoneTabs } from '../../components/MFTabs'
import { useFundBreakdown } from '../../components/MFTodo'
import { useIsPhone, setPhoneBar, ActionSheet } from '../../components/native'
import { Plus as PlusIcon, FileUp as FileUpIcon } from 'lucide-react'

const HIDE_KEY = 'cf_funds_hide_amounts'
const PRESENT_KEY = 'cf_funds_present'

// ── formatting helpers ──
function pct(v, digits = 1) {
  if (v == null || !Number.isFinite(v)) return '—'
  return `${v >= 0 ? '+' : ''}${v.toFixed(digits)}%`
}
function ratePct(v) {
  if (v == null || !Number.isFinite(v)) return 'N/A'
  return `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`
}
function plClass(v) {
  if (v == null || !Number.isFinite(v)) return 'text-[var(--text-dim)]'
  return v >= 0 ? 'text-emerald-400' : 'text-[var(--accent-rose)]'
}
function monthYear(d) {
  if (!d) return '—'
  return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
}
function holdingSince(d) {
  if (!d) return '—'
  const y = yearsBetween(d)
  if (y < 1) return `${Math.max(1, Math.round(y * 12))}m`
  return `${y.toFixed(1)}y`
}
// Why XIRR / CAGR is hidden for a row
const REASON_TEXT = {
  'no-history': { short: 'no history', long: 'Recorded purchases do not cover this holding. Add the earlier transactions to get XIRR and CAGR.' },
  'opening-balance': { short: 'set purchase date', long: 'This holding was added as an opening balance dated less than a year ago, so annualising it would be misleading. Edit that transaction and set the real purchase date to get XIRR and CAGR.' },
  'too-new': { short: 'under 3 months', long: 'Held for less than three months. Annualised returns are not meaningful yet.' },
  'funds-unreliable': { short: '', long: 'One or more funds in this selection cannot be annualised, so the combined XIRR and CAGR are hidden.' },
  'nav-missing': { short: 'no NAV', long: 'Today\'s NAV is missing for a fund in this selection (it shows "Fund not found"), so the combined XIRR and CAGR are hidden until the fund list refreshes.' },
}
function reasonLong(r) { return r ? REASON_TEXT[r]?.long || '' : undefined }

function fundFacts(f) {
  const parts = [`${f.units.toFixed(3)} units`, `NAV ₹${f.currentNav.toFixed(2)}`, `Avg ₹${f.avgNav.toFixed(2)}`]
  if (f.athNav > 0) parts.push(`ATH ₹${f.athNav.toFixed(2)}`)
  if (f.since) parts.push(`since ${monthYear(f.since)}`)
  return parts.join(' · ')
}

// Family member label: relationship first ("Spouse", "Son"), disambiguated when two members share one
function buildMemberLabels(members) {
  const counts = {}
  members.forEach((m) => { const r = m.relationship || 'Member'; counts[r] = (counts[r] || 0) + 1 })
  const labels = {}
  members.forEach((m) => {
    const r = m.relationship || 'Member'
    labels[m.memberId] = counts[r] > 1 ? `${r} · ${String(m.memberName || '').trim().charAt(0).toUpperCase()}` : r
  })
  return labels
}

const COLUMNS = [
  { key: 'fundName', label: 'Fund', align: 'left' },
  { key: 'invested', label: 'Amount', sub: 'Current / Invested', align: 'right' },
  { key: 'pl', label: 'Gain', sub: 'Amount / %', align: 'right' },
  { key: 'xirr', label: 'Returns', sub: 'XIRR / CAGR', align: 'right' },
  { key: 'weight', label: 'Weight', align: 'right' },
  { key: 'belowATHPct', label: 'High', sub: 'Below it', align: 'right' },
]
const SORT_LABELS = { fundName: 'Fund name', invested: 'Amount invested', pl: 'Gain', xirr: 'Returns (XIRR)', weight: 'Weight', belowATHPct: 'Below its high' }

export default function FundsDashboardPage() {
  const navigate = useNavigate()
  const { selectedMember, familyMembers } = useFamily()
  const { mfPortfolios, mfHoldings, mfTransactions, activeMembers, activeInvestmentAccounts } = useData()
  // phones: the header "+" (New portfolio, Import statement), like the Mutual Funds screen; on a laptop MFTabs has these buttons
  const phone = useIsPhone()
  const [addMenu, setAddMenu] = useState(false)

  // Multi-select filters. An empty set means "all".
  const [memberSel, setMemberSel] = useState(() => new Set(selectedMember && selectedMember !== 'all' ? [selectedMember] : []))
  const [portfolioSel, setPortfolioSel] = useState(() => new Set())
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState({ key: 'invested', dir: 'desc' })
  const [expanded, setExpanded] = useState(() => new Set())
  const [filtersOpen, setFiltersOpen] = useState(false) // mobile filter panel
  const [tab, setTab] = useState('funds') // 'funds' | 'member' | 'portfolio'
  const [hideAmounts, setHideAmounts] = useState(() => {
    try { return localStorage.getItem(HIDE_KEY) === 'true' } catch { return false }
  })
  useEffect(() => {
    try { localStorage.setItem(HIDE_KEY, String(hideAmounts)) } catch {}
  }, [hideAmounts])
  // Present mode: bigger type, fewer elements, filters tucked away. Meant for screen recording.
  const [present, setPresent] = useState(() => {
    try { return localStorage.getItem(PRESENT_KEY) === 'true' } catch { return false }
  })
  useEffect(() => {
    try { localStorage.setItem(PRESENT_KEY, String(present)) } catch {}
  }, [present])
  // (after `present`: reading it before its line crashed the page)
  useEffect(() => {
    if (!phone || !present) return   // the redesigned phone page has its own header (back + filters)
    setPhoneBar({ right: <button type="button" aria-label="Add" onClick={() => setAddMenu(true)} className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--ion-text-color)] active:bg-[var(--bg-hover)]"><PlusIcon size={24} /></button> })
    return () => setPhoneBar(null)
  }, [phone, present])
  useSideNavOverride(present ? 'hidden' : null)   // present mode (screen recording): no main menu; otherwise it stays as on every page
  const sz = present
    ? { stat: 'text-lg', row: 'py-3', cell: 'text-sm', num: 'text-sm', name: 'text-base' }
    : { stat: 'text-sm', row: 'py-2.5', cell: 'text-sm', num: 'text-xs', name: 'text-sm' }

  const amt = (v) => (hideAmounts ? '₹ ••••' : formatINR(v || 0))
  const mt = useMaskText()
  const memberLabels = useMemo(() => buildMemberLabels(familyMembers || []), [familyMembers])
  const labelFor = (memberId, fallback) => memberLabels[memberId] || fallback || 'Member'

  // Portfolios with owners resolved, then labelled by relationship
  const enrichedPortfolios = useMemo(
    () => resolvePortfolioOwners(mfPortfolios, activeInvestmentAccounts, activeMembers)
      .map((p) => ({ ...p, portfolioName: mt(String(p.portfolioName || '').replace(/^PFL-/, '')), ownerName: memberLabels[p.ownerId] || p.ownerName || 'Member' })),
    [mfPortfolios, activeInvestmentAccounts, activeMembers, memberLabels, mt],
  )

  const memberPortfolios = useMemo(
    () => (memberSel.size === 0 ? enrichedPortfolios : enrichedPortfolios.filter((p) => memberSel.has(p.ownerId))),
    [enrichedPortfolios, memberSel],
  )

  // Drop ticked portfolios that no longer belong to the ticked members
  useEffect(() => {
    if (portfolioSel.size === 0) return
    const valid = new Set(memberPortfolios.map((p) => p.portfolioId))
    if ([...portfolioSel].some((id) => !valid.has(id))) {
      setPortfolioSel(new Set([...portfolioSel].filter((id) => valid.has(id))))
    }
  }, [memberPortfolios, portfolioSel])

  const scopedPortfolios = useMemo(
    () => (portfolioSel.size === 0 ? memberPortfolios : memberPortfolios.filter((p) => portfolioSel.has(p.portfolioId))),
    [memberPortfolios, portfolioSel],
  )

  const model = useMemo(
    () => buildFundsModel({ portfolios: scopedPortfolios, holdings: mfHoldings, transactions: mfTransactions }),
    [scopedPortfolios, mfHoldings, mfTransactions],
  )
  // funds without a breakdown (equity / debt / gold split...): a "No breakdown" tag that opens the list to add it
  const scopedHoldings = useMemo(() => {
    const ids = new Set(scopedPortfolios.map((p) => p.portfolioId))
    return (mfHoldings || []).filter((h) => ids.has(h.portfolioId))
  }, [scopedPortfolios, mfHoldings])
  const fundBreakdown = useFundBreakdown(scopedHoldings)
  // the Fund breakdown tab of Mutual Funds
  const openBreakdown = () => navigate('/investments/mutual-funds?tab=breakdown')   // its own tab, on a laptop and on a phone
  const noSplit = (f) => !fundBreakdown.done.has(String(f.schemeCode))

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    let list = model.funds
    if (q) list = list.filter((f) => f.fundName.toLowerCase().includes(q))
    const dir = sort.dir === 'asc' ? 1 : -1
    return [...list].sort((a, b) => {
      const av = a[sort.key]
      const bv = b[sort.key]
      if (sort.key === 'fundName') return dir * String(av).localeCompare(String(bv))
      const an = av == null || !Number.isFinite(av) ? -Infinity : av
      const bn = bv == null || !Number.isFinite(bv) ? -Infinity : bv
      return dir * (an - bn)
    })
  }, [model.funds, search, sort])

  function toggleIn(setter) {
    return (id) => setter((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }
  const toggleMember = toggleIn(setMemberSel)
  const togglePortfolio = toggleIn(setPortfolioSel)
  const toggleExpand = toggleIn(setExpanded)
  function toggleSort(key) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: key === 'fundName' ? 'asc' : 'desc' }))
  }
  function clearFilters() { setMemberSel(new Set()); setPortfolioSel(new Set()) }

  const activeFilterCount = memberSel.size + portfolioSel.size
  const memberLabel = memberSel.size === 0
    ? 'Everyone'
    : (familyMembers || []).filter((m) => memberSel.has(m.memberId)).map((m) => labelFor(m.memberId, m.memberName)).join(', ')

  if (!enrichedPortfolios.length) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3 text-center">
        <Wallet size={32} className="text-[var(--text-dim)]" />
        <p className="text-sm text-[var(--text-muted)]">No mutual fund portfolios yet</p>
        <button onClick={() => navigate('/investments/mutual-funds')} className="text-xs font-semibold text-violet-400 hover:text-violet-300">
          Go to Mutual Funds
        </button>
      </div>
    )
  }

  const t = model.totals

  const filterProps = {
    members: (familyMembers || []).map((m) => ({
      id: m.memberId,
      label: labelFor(m.memberId, m.memberName),
      count: enrichedPortfolios.filter((p) => p.ownerId === m.memberId).length,
    })),
    memberSel,
    onToggleMember: toggleMember,
    onAllMembers: () => setMemberSel(new Set()),
    portfolios: memberPortfolios,
    portfolioSel,
    onTogglePortfolio: togglePortfolio,
    onAllPortfolios: () => setPortfolioSel(new Set()),
    sort,
    onSort: toggleSort,
    showOwner: memberSel.size !== 1,
    hideAmounts,
    onToggleHide: () => setHideAmounts((v) => !v),
    present,
    onTogglePresent: () => setPresent((v) => !v),
    onClear: clearFilters,
    activeCount: activeFilterCount,
  }
  const filterPanel = <FilterPanel {...filterProps} />

  // ── The redesigned page, on phones and laptops (same summary card and fund cards as Mutual Funds, a table on a
  //    laptop; filters in a sheet). Present mode keeps the big-type page for screen recording. ──
  if (!present) {
    const Frame = phone ? 'div' : LaptopFrame
    const openFund = (f, pos) => {
      const h = (mfHoldings || []).find((x) => x.portfolioId === pos?.portfolioId && String(x.schemeCode || x.fundCode) === String(f.schemeCode))
      const key = h ? (h.holdingId || `${h.portfolioId}::${h.schemeCode || h.fundCode}`) : null
      if (pos && key) navigate(`/investments/mutual-funds?p=${encodeURIComponent(pos.portfolioId)}&f=${encodeURIComponent(key)}`, { state: { cfFrom: '' } })
      else if (pos) navigate(`/investments/mutual-funds?p=${encodeURIComponent(pos.portfolioId)}`, { state: { cfFrom: '' } })
    }
    const tabs = [['funds', 'Funds', Layers], model.breakdown.byMember.length > 1 && ['member', 'By member', Users], model.breakdown.byPortfolio.length > 1 && ['portfolio', 'By portfolio', Wallet]].filter(Boolean)
    return (
      <SuspenseA fallback={null}><Frame><AllFundsPhone t={t} rows={rows} fundCount={model.funds.length} search={search} setSearch={setSearch}
        filters={filterProps} activeFilterCount={activeFilterCount}
        memberLabel={memberLabel} portfolioCount={scopedPortfolios.length} tab={tab} setTab={setTab} tabs={tabs}
        breakdownView={tab !== 'funds' ? <BreakdownCard mode={tab} rows={tab === 'member' ? model.breakdown.byMember : model.breakdown.byPortfolio} amt={amt} hideAmounts={hideAmounts} sz={sz} /> : null}
        amt={amt} expanded={expanded} toggleExpand={toggleExpand}
        renderDetail={(f) => <FundDetail fund={f} amt={amt} hideAmounts={hideAmounts} onOpen={() => navigate('/investments/mutual-funds')} compact />}
        noSplit={noSplit} openBreakdown={() => navigate('/investments/mutual-funds?v=growth', { state: { cfFrom: '' } })} openFund={openFund} navigate={navigate} /></Frame></SuspenseA>
    )
  }

  return (
    <div className="min-w-0 max-w-full">
      <div className="min-w-0 space-y-4">
        {/* ── Laptop: Portfolios | All Funds with the page's buttons, then the filters as one bar on top of the page ── */}
        {!present && <MFTabs active="funds" missing={fundBreakdown.missing.length} onNew={() => navigate('/investments/mutual-funds?new=1')} />}
        {!present && <FilterBar {...filterProps} />}

        {/* ── Phones: the same tabs as Mutual Funds (Portfolios | All Funds | Fund breakdown) ── */}
        {!present && <div className="lg:hidden"><MFPhoneTabs active="funds" missing={fundBreakdown.missing.length} /></div>}

        {/* ── Title row (phones; on a laptop only in present mode) ── */}
        <div className={`${present ? 'flex' : 'flex lg:hidden'} items-center justify-between gap-3`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-violet-500/15 flex items-center justify-center shrink-0"><Layers size={18} className="text-violet-400" /></div>
            <div className="min-w-0">
              <h1 className={`${present ? 'text-xl' : 'text-base'} font-bold text-[var(--text-primary)] leading-tight`}>All Funds</h1>
              <p className={`${present ? 'text-sm' : 'text-xs'} text-[var(--text-dim)] truncate`}>
                {memberLabel} · {scopedPortfolios.length} portfolio{scopedPortfolios.length === 1 ? '' : 's'} · {t.fundCount} fund{t.fundCount === 1 ? '' : 's'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {/* phones: every transaction of every fund (the web shows them inside each portfolio and fund) */}
            {!present && <button onClick={() => navigate('/investments/mutual-funds?v=history', { state: { cfFrom: '' } })}
              className="lg:hidden flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border rounded-lg text-[var(--text-muted)] border-[var(--border)]">
              <History size={13} /> Transactions
            </button>}
            <button onClick={() => setFiltersOpen((o) => !o)}
              className={`${present ? '' : 'lg:hidden'} flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border rounded-lg transition-colors ${activeFilterCount > 0 || filtersOpen ? 'text-[var(--accent-violet)] bg-violet-500/10 border-violet-500/30' : 'text-[var(--text-muted)] bg-[var(--bg-card)] border-[var(--border)]'}`}>
              <SlidersHorizontal size={13} /> Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </button>
            {present && (
              <button onClick={() => { setPresent(false); setFiltersOpen(false) }}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border rounded-lg text-amber-400 bg-amber-500/10 border-amber-500/30">
                <Minimize2 size={13} /> Exit present
              </button>
            )}
          </div>
        </div>

        {/* ── Filter panel (collapsible: mobile always, desktop in present mode) ── */}
        {filtersOpen && <div className={present ? '' : 'lg:hidden'}>{filterPanel}</div>}

        {/* ── Stat cards (Mutual Funds page style) ── */}
        <PhoneSummary label={`Funds (${model.funds.length})`} value={amt(t.currentValue)} rows={[
          { k: 'Total gain', v: hideAmounts ? pct(t.totalGain != null ? t.totalGainPct : t.plPct) : `${(t.totalGain ?? t.pl) >= 0 ? '+' : ''}${formatINR(t.totalGain ?? t.pl)} (${pct(t.totalGain != null ? t.totalGainPct : t.plPct)})`, cls: (t.totalGain ?? t.pl) >= 0 ? 'text-emerald-400' : 'text-rose-400' },
          { k: 'Invested', v: amt(t.netInvested ?? t.invested) },
          { k: 'XIRR / CAGR', v: `${ratePct(t.xirr)} / ${ratePct(t.cagr)}` },
        ]} />
        {/* ── Summary (laptop): the same boxes as Mutual Funds: the story on top, the details below ── */}
        {(() => {
          const total = t.totalGain ?? t.pl, totalPct = t.totalGain != null ? t.totalGainPct : t.plPct
          const realised = t.totalGain != null ? t.totalGain - t.pl : null
          const realisedPct = realised != null && t.netInvested > 0 ? (realised / t.netInvested) * 100 : null
          const signed = (v) => `${v >= 0 ? '+' : ''}${formatINR(v)}`
          const ret = (v, p) => (hideAmounts ? { value: pct(p), pct: undefined } : { value: v == null ? '—' : signed(v), pct: v == null ? undefined : p })
          return (
            <SummaryCards className="cf-stats max-lg:hidden block" big={present} items={[
              { icon: PiggyBank, color: '#38bdf8', label: 'Invested', sub: 'Money put in, minus withdrawals', value: amt(t.netInvested ?? t.invested),
                tip: 'Every purchase and SIP, minus what you took out to your bank.' },
              { icon: Wallet, color: '#a78bfa', label: 'Current value', sub: 'What these funds are worth today', value: amt(t.currentValue), highlight: true },
              { icon: total >= 0 ? TrendingUp : TrendingDown, color: total >= 0 ? '#34d399' : '#fb7185', label: 'Total returns', sub: 'Current value minus invested', tone: toneOf(total), ...ret(total, totalPct) },
              { icon: Gauge, color: '#60a5fa', label: 'XIRR', sub: 'Your return per year', value: ratePct(t.xirr), tone: toneOf(t.xirr),
                tip: reasonLong(t.returnsReason) || 'Yearly return, counting the date and amount of every purchase and sale' },
              { icon: ReceiptIndianRupee, color: '#94a3b8', label: 'Holdings cost', sub: 'Cost of the funds you hold', value: amt(t.invested),
                tip: 'What the funds you hold today cost. It is higher than Invested when profit you booked (switches, STPs, sells) was put back in: that is not new money.' },
              { icon: Sprout, color: '#2dd4bf', label: 'Unrealised returns', sub: 'On funds you still hold', tone: toneOf(t.pl), ...ret(t.pl, t.plPct) },
              { icon: HandCoins, color: '#fbbf24', label: 'Realised returns', sub: 'Booked when sold or switched', tone: toneOf(realised), ...ret(realised, realisedPct) },
              { icon: Percent, color: '#818cf8', label: 'CAGR', sub: 'Average growth per year', value: ratePct(t.cagr), tone: toneOf(t.cagr),
                tip: reasonLong(t.returnsReason) || (t.cagr != null ? `Over ${holdingSince(t.cagrSince)} average holding, since ${monthYear(t.since)}` : undefined) },
            ]} />
          )
        })()}

        {/* ── Tabs (Mutual Funds page style) ── */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 bg-[var(--bg-inset)] rounded-lg p-0.5 shrink-0">
            <TabButton active={tab === 'funds'} onClick={() => setTab('funds')} icon={<Layers size={12} />} label={`Funds (${model.funds.length})`} />
            {model.breakdown.byMember.length > 1 && <TabButton active={tab === 'member'} onClick={() => setTab('member')} icon={<Users size={12} />} label={<><span className="max-sm:hidden">By Member</span><span className="sm:hidden">Members</span> ({model.breakdown.byMember.length})</>} />}
            {model.breakdown.byPortfolio.length > 1 && <TabButton active={tab === 'portfolio'} onClick={() => setTab('portfolio')} icon={<Wallet size={12} />} label={<><span className="max-sm:hidden">By Portfolio</span><span className="sm:hidden">Portfolios</span> ({model.breakdown.byPortfolio.length})</>} />}
          </div>
          {tab === 'funds' && (
            <div className="relative ml-auto shrink-0 w-48 sm:w-60">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-dim)]" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search fund"
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-[var(--bg-card)] border border-[var(--border)] rounded-lg text-[var(--text-primary)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-violet-500/50" />
              {search && (
                <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-dim)] hover:text-[var(--text-primary)]"><X size={12} /></button>
              )}
            </div>
          )}
        </div>

        {tab !== 'funds' && (
          <BreakdownCard mode={tab} rows={tab === 'member' ? model.breakdown.byMember : model.breakdown.byPortfolio} amt={amt} hideAmounts={hideAmounts} sz={sz} quiet={present} />
        )}

        {tab === 'funds' && (<>
        {/* ── Desktop table ── */}
        <div className="hidden lg:block rounded-xl border border-[var(--border)] bg-[var(--bg-card)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className={`w-full ${sz.cell}`}>
              <thead>
                <tr className="border-b border-[var(--border-light)] bg-[var(--bg-inset)]">
                  <th className="w-8"></th>
                  {COLUMNS.map((c) => (
                    <th key={c.key} onClick={() => toggleSort(c.key)}
                      className={`py-2 px-3 text-xs text-[var(--text-muted)] font-semibold uppercase tracking-wider select-none cursor-pointer whitespace-nowrap hover:text-[var(--text-primary)] ${c.align === 'left' ? 'text-left' : 'text-right'}`}>
                      <div className={`flex items-center gap-1 ${c.align === 'left' ? '' : 'justify-end'}`}>
                        <span>{c.label}</span>
                        <SortIcon active={sort.key === c.key} dir={sort.dir} />
                      </div>
                      {c.sub && <div className="text-xs font-medium normal-case tracking-normal text-[var(--text-dim)]">{c.sub}</div>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((f) => {
                  const { main } = splitFundName(f.fundName)
                  const expandable = f.positions.length > 1
                  const isOpen = expandable && expanded.has(f.key)
                  return (
                    <Fragment key={f.key}>
                      <tr onClick={() => expandable && toggleExpand(f.key)}
                        className={`border-b border-[var(--border-light)] transition-colors ${expandable ? 'cursor-pointer' : ''} ${isOpen ? 'bg-[var(--bg-hover)]' : 'hover:bg-[var(--bg-hover)]'}`}>
                        <td className="pl-3 text-[var(--text-dim)]">{expandable ? (isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />) : null}</td>
                        <td className={`${sz.row} px-3 w-full max-w-0`}>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className={`${sz.name} font-semibold text-[var(--text-primary)] truncate`} title={`${f.fundName}\n${fundFacts(f)}`}>{main}</span>
                            {f.isBuyOpp && <span className={`text-xs font-semibold px-1.5 py-0.5 rounded shrink-0 ${f.isStrongBuy ? 'text-emerald-400 bg-emerald-500/15' : 'text-blue-400 bg-blue-500/15'}`}>{f.isStrongBuy ? 'Far below high' : 'Below high'}</span>}
                            {noSplit(f) && <button type="button" onClick={(e) => { e.stopPropagation(); openBreakdown() }} title="This fund's equity / debt / gold split is only a guess. Add it from Morningstar."
                              className="text-xs font-semibold px-1.5 py-0.5 rounded shrink-0 border border-dashed border-violet-500/50 text-[var(--accent-violet)] hover:bg-violet-500/10">No breakdown</button>}
                          </div>
                        </td>
                        <td className={`${sz.row} px-3 text-right whitespace-nowrap ${sz.num} tabular-nums`}>
                          <p className="font-semibold text-[var(--text-primary)]">{amt(f.currentValue)}</p>
                          <p className="text-[var(--text-dim)] mt-0.5">{amt(f.invested)}</p>
                        </td>
                        <td className={`${sz.row} px-3 text-right whitespace-nowrap ${sz.num} tabular-nums`}>
                          {!hideAmounts && <p className={`font-semibold ${plClass(f.pl)}`}>{f.pl >= 0 ? '+' : ''}{formatINR(f.pl)}</p>}
                          <p className={`${hideAmounts ? 'font-semibold' : 'mt-0.5'} ${plClass(f.pl)} ${hideAmounts ? '' : 'opacity-70'}`}>{pct(f.plPct)}</p>
                        </td>
                        <td className={`${sz.row} px-3 text-right whitespace-nowrap ${sz.num} tabular-nums`} title={reasonLong(f.returnsReason)}>
                          <p className={`font-semibold ${plClass(f.xirr)}`}>{ratePct(f.xirr)}</p>
                          <p className={`mt-0.5 ${f.cagr == null ? 'text-[var(--text-dim)]' : `${plClass(f.cagr)} opacity-70`}`}>{ratePct(f.cagr)}</p>
                        </td>
                        <td className={`${sz.row} px-3 text-right ${sz.num} text-[var(--text-secondary)] tabular-nums`}>{f.weight.toFixed(1)}%</td>
                        <td className={`${sz.row} px-3 text-right`}><ATHBadge fund={f} cls={sz.num} /></td>
                      </tr>
                      {isOpen && (
                        <tr className="border-b border-[var(--border-light)] bg-violet-500/[0.06]">
                          <td className="border-l-2 border-violet-500/60"></td>
                          <td colSpan={COLUMNS.length} className="px-4 py-4">
                            <FundDetail fund={f} amt={amt} hideAmounts={hideAmounts} onOpen={() => navigate('/investments/mutual-funds')} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
                {rows.length === 0 && (
                  <tr><td colSpan={COLUMNS.length + 1} className="py-10 text-center text-sm text-[var(--text-dim)]">No funds match this selection.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ── Mobile: one clean line per fund (name and value, then return); tap a fund for the rest ── */}
        <div className="cf-funds-list lg:hidden min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] divide-y divide-[var(--row-divider)] overflow-hidden">
          {rows.map((f) => {
            const { main } = splitFundName(f.fundName)
            const isOpen = expanded.has(f.key)
            return (
              <div key={f.key} className="min-w-0">
                <button type="button" aria-expanded={isOpen} onClick={() => toggleExpand(f.key)} className="w-full text-left px-4 py-3 min-w-0 active:bg-[var(--bg-hover)]">
                  <div className="flex items-center justify-between gap-3">
                    <p className="min-w-0 flex-1 text-[15px] font-semibold leading-snug text-[var(--text-primary)]">{main}</p>
                    <p className="shrink-0 text-[15px] font-semibold tabular-nums text-[var(--text-primary)]">{amt(f.currentValue)}</p>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-3 text-[13px] tabular-nums">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="min-w-0 truncate text-[var(--text-dim)]">{f.positions.length > 1 ? `${f.positions.length} portfolios` : `Invested ${amt(f.invested)}`}</span>
                      {noSplit(f) && <span role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); openBreakdown() }} onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); openBreakdown() } }}
                        className="shrink-0 rounded border border-dashed border-violet-500/50 px-1.5 py-px text-[11.5px] font-semibold text-[var(--accent-violet)]">No breakdown</span>}
                    </div>
                    <p className={`shrink-0 font-medium ${plClass(f.pl)}`}>{pct(f.plPct)}</p>
                  </div>
                </button>
                {isOpen && (
                  <div className="border-t border-[var(--border-light)] border-l-2 border-l-violet-500/60 bg-violet-500/[0.06] px-4 py-3">
                    {/* the numbers that used to crowd the row */}
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-[13px] tabular-nums">
                      <div><dt className="text-[var(--text-dim)]">Invested</dt><dd className="font-semibold text-[var(--text-primary)]">{amt(f.invested)}</dd></div>
                      <div><dt className="text-[var(--text-dim)]">Gain</dt><dd className={`font-semibold ${plClass(f.pl)}`}>{hideAmounts ? '' : `${f.pl >= 0 ? '+' : ''}${formatINR(f.pl)} `}({pct(f.plPct)})</dd></div>
                      {(f.xirr != null || f.cagr != null) && <div><dt className="text-[var(--text-dim)]">XIRR · CAGR</dt><dd className="font-semibold"><span className={plClass(f.xirr)}>{ratePct(f.xirr)}</span> · <span className={plClass(f.cagr)}>{ratePct(f.cagr)}</span></dd></div>}
                      <div><dt className="text-[var(--text-dim)]">Share of funds</dt><dd className="font-semibold text-[var(--text-primary)]">{f.weight.toFixed(1)}%</dd></div>
                      {f.athNav > 0 && <div><dt className="text-[var(--text-dim)]">Against its high</dt><dd className={`font-semibold ${athTextClass(f.belowATHPct)}`}>{f.belowATHPct <= 0 ? 'At its high' : `${f.belowATHPct.toFixed(1)}% below`}</dd></div>}
                    </dl>
                    {f.positions.length > 1 && <div className="mt-3"><FundDetail fund={f} amt={amt} hideAmounts={hideAmounts} onOpen={() => navigate('/investments/mutual-funds')} compact /></div>}
                  </div>
                )}
              </div>
            )
          })}
          {rows.length === 0 && <p className="py-10 text-center text-sm text-[var(--text-dim)]">No funds match this selection.</p>}
        </div>

        </>)}

        {!present && <p className="flex items-start gap-1.5 text-xs text-[var(--text-dim)] px-1">
          <Info size={13} className="shrink-0 mt-0.5" />
          <span>Total invested is buys minus sells; switches move money between funds and are never counted as investment. Total gain is current value minus total invested, so it includes gains realised through switches. XIRR is the money-weighted annual return from every recorded purchase and redemption. CAGR uses the amount-weighted average purchase date as its start, so later top-ups shorten the holding period rather than being ignored. Both are N/A for holdings added as an opening balance less than a year ago; edit that transaction and set the real first purchase date. Below ATH compares each fund's NAV to its own all-time high.</span>
        </p>}
      </div>
      {phone && <ActionSheet open={addMenu} onClose={() => setAddMenu(false)} title="Add" items={[
        { label: 'Import CAMS statement', icon: FileUpIcon, onClick: () => navigate('/import') },
        { label: 'New portfolio', icon: PlusIcon, onClick: () => navigate('/investments/mutual-funds?new=1') },
      ]} />}
    </div>
  )
}

// ── Laptop: the filters as one bar on top of the page (members as chips, portfolios in a menu, the two switches) ──
function FilterBar({ members, memberSel, onToggleMember, onAllMembers, portfolios, portfolioSel, onTogglePortfolio, onAllPortfolios, showOwner, hideAmounts, onToggleHide, onTogglePresent, onClear, activeCount }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const off = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', off); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', esc) }
  }, [open])
  const one = portfolioSel.size === 1 ? portfolios.find((p) => portfolioSel.has(p.portfolioId)) : null
  const pLabel = portfolioSel.size === 0 ? `All portfolios (${portfolios.length})` : one ? one.portfolioName : `${portfolioSel.size} portfolios`
  return (
    <div className="hidden lg:flex items-center gap-x-4 gap-y-2 flex-wrap rounded-xl border border-[var(--border)] bg-[var(--bg-card)] px-4 py-2.5">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">Members</span>
      <div className="flex items-center gap-1.5 flex-wrap">
        <Chip active={memberSel.size === 0} onClick={onAllMembers} label="Everyone" />
        {members.map((m) => <Chip key={m.id} active={memberSel.has(m.id)} onClick={() => onToggleMember(m.id)} label={m.label} hint={m.count} dim={m.count === 0} />)}
      </div>
      <span className="w-px h-6 bg-[var(--border)]" />
      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">Portfolios</span>
      <div className="relative" ref={ref}>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
          className={`flex items-center gap-2 h-8 max-w-[280px] px-3 rounded-lg border text-[13px] font-medium transition-colors ${portfolioSel.size ? 'border-violet-500/40 bg-violet-500/10 text-[var(--accent-violet)]' : 'border-[var(--border)] bg-[var(--bg-inset)] text-[var(--text-primary)] hover:border-violet-500/40'}`}>
          <span className="truncate">{pLabel}</span><ChevronDown size={14} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && (
          <div className="absolute left-0 top-full mt-1.5 z-40 w-80 max-h-[60vh] overflow-auto rounded-xl border border-[var(--border)] bg-[var(--bg-dropdown)] shadow-xl p-2 space-y-0.5">
            <CheckRow active={portfolioSel.size === 0} onClick={onAllPortfolios} label="All portfolios" />
            {portfolios.map((p) => (
              <CheckRow key={p.portfolioId} active={portfolioSel.has(p.portfolioId)} onClick={() => onTogglePortfolio(p.portfolioId)} label={p.portfolioName} sub={showOwner ? p.ownerName : ''} />
            ))}
            {portfolios.length === 0 && <p className="text-xs text-[var(--text-dim)] px-1 py-1">No portfolios for the selected members</p>}
          </div>
        )}
      </div>
      {activeCount > 0 && <button type="button" onClick={onClear} className="text-xs font-semibold text-violet-400 hover:text-violet-300">Clear filters</button>}
      <span className="flex-1" />
      <BarSwitch on={hideAmounts} onClick={onToggleHide} icon={hideAmounts ? <EyeOff size={14} className="text-amber-400" /> : <Eye size={14} />} label="Hide amounts" />
      <BarSwitch on={false} onClick={onTogglePresent} icon={<Presentation size={14} />} label="Present" title="Bigger type, fewer details (for screen recording)" />
    </div>
  )
}

function Chip({ active, onClick, label, hint, dim }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`flex items-center gap-1.5 h-8 px-3 rounded-full border text-[13px] font-semibold transition-colors ${active ? 'bg-violet-500/15 border-violet-500/40 text-[var(--accent-violet)]' : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'} ${dim ? 'opacity-60' : ''}`}>
      {active && <Check size={13} strokeWidth={3} />}<span className="max-w-[160px] truncate">{label}</span>
      {hint != null && <span className="text-[11px] font-medium tabular-nums text-[var(--text-dim)]">{hint}</span>}
    </button>
  )
}

function BarSwitch({ on, onClick, icon, label, title }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} title={title || label} className="flex items-center gap-2 h-8 px-1 text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)]">
      {icon}<span>{label}</span>
      <span className={`w-8 h-[18px] rounded-full relative transition-colors shrink-0 ${on ? 'bg-violet-500' : 'bg-[var(--bg-inset)] border border-[var(--border)]'}`}>
        <span className={`absolute top-[2px] w-[12px] h-[12px] rounded-full bg-white transition-all ${on ? 'left-[16px]' : 'left-[2px]'}`} />
      </span>
    </button>
  )
}

// ── Filter panel (phones, and a laptop in present mode) ──
function FilterPanel({ sort, onSort, members, memberSel, onToggleMember, onAllMembers, portfolios, portfolioSel, onTogglePortfolio, onAllPortfolios, showOwner, hideAmounts, onToggleHide, present, onTogglePresent, onClear, activeCount }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-light)]">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Filters</p>
        {activeCount > 0 && <button onClick={onClear} className="text-xs font-medium text-violet-400 hover:text-violet-300">Clear</button>}
      </div>

      <Section title="Members">
        <CheckRow active={memberSel.size === 0} onClick={onAllMembers} label="Everyone" />
        {members.map((m) => (
          <CheckRow key={m.id} active={memberSel.has(m.id)} onClick={() => onToggleMember(m.id)} label={m.label} hint={m.count} dim={m.count === 0} />
        ))}
      </Section>

      <Section title="Portfolios">
        <CheckRow active={portfolioSel.size === 0} onClick={onAllPortfolios} label="All portfolios" />
        {portfolios.map((p) => (
          <CheckRow key={p.portfolioId} active={portfolioSel.has(p.portfolioId)} onClick={() => onTogglePortfolio(p.portfolioId)}
            label={p.portfolioName} sub={showOwner ? p.ownerName : ''} />
        ))}
        {portfolios.length === 0 && <p className="text-xs text-[var(--text-dim)] px-1 py-1">No portfolios for the selected members</p>}
      </Section>

      {/* a phone has no table headers to tap, so the sort order is chosen here (same columns as the laptop table) */}
      {onSort && (
        <Section title="Sort by">
          {COLUMNS.map((c) => (
            <CheckRow key={c.key} active={sort?.key === c.key} onClick={() => onSort(c.key)}
              label={SORT_LABELS[c.key] || c.label} hint={sort?.key === c.key ? (sort.dir === 'desc' ? 'High to low' : 'Low to high') : undefined} />
          ))}
        </Section>
      )}

      <Section title="View" last>
        <Toggle on={hideAmounts} onClick={onToggleHide} icon={hideAmounts ? <EyeOff size={14} className="text-amber-400" /> : <Eye size={14} className="text-[var(--text-dim)]" />} label="Hide amounts" />
        <Toggle on={present} onClick={onTogglePresent} icon={<Presentation size={14} className={present ? 'text-amber-400' : 'text-[var(--text-dim)]'} />} label="Present mode" hint="Bigger type, fewer details" />
      </Section>
    </div>
  )
}

function TabButton({ active, onClick, label, icon }) {
  return (
    <button onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${active ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'}`}>
      {icon} {label}
    </button>
  )
}

function Toggle({ on, onClick, icon, label, hint }) {
  return (
    <button onClick={onClick} aria-label={label} aria-pressed={on} className="w-full flex items-center justify-between gap-2 px-1 py-1.5 text-sm text-[var(--text-primary)]">
      <span className="flex items-center gap-2 min-w-0">{icon}<span className="min-w-0"><span className="block truncate">{label}</span>{hint && <span className="block text-[11px] text-[var(--text-dim)]">{hint}</span>}</span></span>
      <span className={`w-8 h-[18px] rounded-full relative transition-colors shrink-0 ${on ? 'bg-violet-500' : 'bg-[var(--bg-inset)] border border-[var(--border)]'}`}>
        <span className={`absolute top-[2px] w-[12px] h-[12px] rounded-full bg-white transition-all ${on ? 'left-[16px]' : 'left-[2px]'}`} />
      </span>
    </button>
  )
}

function Section({ title, children, last }) {
  return (
    <div className={`px-3 py-3 ${last ? '' : 'border-b border-[var(--border-light)]'}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-dim)] px-1 mb-1.5">{title}</p>
      <div className="space-y-0.5">{children}</div>
    </div>
  )
}

function CheckRow({ active, onClick, label, sub, hint, dim }) {
  return (
    <button onClick={onClick} aria-pressed={active}
      className={`w-full flex items-center gap-2.5 px-1.5 py-1.5 rounded-lg text-left transition-colors ${active ? 'bg-violet-500/10' : 'hover:bg-[var(--bg-hover)]'} ${dim ? 'opacity-70' : ''}`}>
      <span className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${active ? 'bg-violet-500 border-violet-500' : 'border-[var(--text-dim)]'}`}>
        {active && <Check size={11} strokeWidth={3} className="text-white" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-sm truncate ${active ? 'text-[var(--accent-violet)] font-medium' : 'text-[var(--text-primary)]'}`} title={label}>{label}</span>
        {sub && <span className="block text-[11px] text-[var(--text-dim)] truncate">{sub}</span>}
      </span>
      {hint != null && <span className="text-[11px] text-[var(--text-dim)] tabular-nums shrink-0">{hint}</span>}
    </button>
  )
}

// ── small presentational pieces ──
function CategoryTag({ category }) {
  const color = CATEGORY_COLORS[category] || CATEGORY_COLORS.Other
  return <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded uppercase" style={{ background: `${color}20`, color }}>{category}</span>
}

function BuyTag({ strong }) {
  return <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${strong ? 'bg-emerald-500/20 text-emerald-400' : 'bg-blue-500/15 text-blue-400'}`}>{strong ? 'Far below high' : 'Below high'}</span>
}

function athTextClass(p) {
  if (p >= 20) return 'text-[var(--accent-rose)] font-bold'
  if (p >= 10) return 'text-[var(--accent-orange)] font-bold'
  if (p >= 5) return 'text-[var(--accent-amber)] font-semibold'
  if (p >= 1) return 'text-yellow-500 font-semibold'
  return 'text-[var(--text-dim)]'
}
function ATHBadge({ fund, cls = 'text-xs' }) {
  if (!(fund.athNav > 0)) return <span className={`${cls} text-[var(--text-dim)]`}>—</span>
  return (
    <span className={`${cls} tabular-nums ${athTextClass(fund.belowATHPct)}`}>
      {fund.belowATHPct <= 0 ? 'At its high' : `↓${fund.belowATHPct.toFixed(1)}%`}
    </span>
  )
}


function SortIcon({ active, dir }) {
  if (!active) return <ArrowUpDown size={11} className="opacity-40" />
  return dir === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />
}

function BreakdownCard({ mode, rows, amt, hideAmounts, sz, quiet }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] overflow-hidden">
      {/* Desktop table */}
      <div className="hidden sm:block overflow-x-auto">
        <table className={`w-full ${sz?.cell || 'text-sm'}`}>
          <thead>
            <tr className="border-b border-[var(--border-light)] bg-[var(--bg-inset)] text-xs text-[var(--text-muted)] uppercase tracking-wider">
              <th className="text-left py-2 px-3 font-semibold">{mode === 'member' ? 'Member' : 'Portfolio'}</th>
              <th className="text-right py-2 px-3 font-semibold whitespace-nowrap">
                <div>Amount</div>
                <div className="text-xs font-medium normal-case tracking-normal text-[var(--text-dim)]">Current / Invested</div>
              </th>
              <th className="text-right py-2 px-3 font-semibold whitespace-nowrap">
                <div>Gain</div>
                <div className="text-xs font-medium normal-case tracking-normal text-[var(--text-dim)]">Amount / %</div>
              </th>
              <th className="text-right py-2 px-3 font-semibold whitespace-nowrap">
                <div>Returns</div>
                <div className="text-xs font-medium normal-case tracking-normal text-[var(--text-dim)]">XIRR / CAGR</div>
              </th>
              <th className="text-right py-2 px-3 font-semibold whitespace-nowrap">Share</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id} className="border-b border-[var(--border-light)] last:border-0">
                <td className={`${sz?.row || 'py-2.5'} px-3`}>
                  <span className={`${sz?.name || 'text-sm'} font-semibold text-[var(--text-primary)]`}>{r.name}</span>
                  {!quiet && <p className="text-xs text-[var(--text-dim)]">{mode === 'member' ? `${r.portfolioCount} portfolio${r.portfolioCount === 1 ? '' : 's'}` : r.ownerName} · {r.fundCount} fund{r.fundCount === 1 ? '' : 's'}</p>}
                </td>
                <td className={`${sz?.row || 'py-2.5'} px-3 text-right whitespace-nowrap ${sz?.num || 'text-xs'} tabular-nums`}>
                  <p className="font-semibold text-[var(--text-primary)]">{amt(r.current)}</p>
                  <p className="text-[var(--text-dim)] mt-0.5">{amt(r.invested)}</p>
                </td>
                <td className={`${sz?.row || 'py-2.5'} px-3 text-right whitespace-nowrap ${sz?.num || 'text-xs'} tabular-nums`}>
                  {!hideAmounts && <p className={`font-semibold ${plClass(r.gain)}`}>{r.gain >= 0 ? '+' : ''}{formatINR(r.gain)}</p>}
                  <p className={`${hideAmounts ? 'font-semibold' : 'mt-0.5 opacity-70'} ${plClass(r.gain)}`}>{pct(r.gainPct)}</p>
                </td>
                <td className={`${sz?.row || 'py-2.5'} px-3 text-right whitespace-nowrap ${sz?.num || 'text-xs'} tabular-nums`} title={reasonLong(r.returnsReason)}>
                  <p className={`font-semibold ${plClass(r.xirr)}`}>{ratePct(r.xirr)}</p>
                  <p className={`mt-0.5 ${r.cagr == null ? 'text-[var(--text-dim)]' : `${plClass(r.cagr)} opacity-70`}`}>{ratePct(r.cagr)}</p>
                </td>
                <td className={`${sz?.row || 'py-2.5'} px-3 text-right ${sz?.num || 'text-xs'} text-[var(--text-secondary)] tabular-nums`}>{r.weight.toFixed(1)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile rows */}
      <div className="sm:hidden divide-y divide-[var(--row-divider)]">
        {rows.map((r) => (
          <div key={r.id} className="px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[var(--text-primary)] truncate">{r.name}</p>
              <p className="text-sm font-bold tabular-nums text-[var(--text-primary)] shrink-0">{amt(r.current)}</p>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1 text-xs tabular-nums">
              <span className="text-[var(--text-dim)]">Inv {amt(r.invested)}</span>
              <span className={plClass(r.gain)}>{hideAmounts ? '' : `${r.gain >= 0 ? '+' : ''}${formatINR(r.gain)} `}{pct(r.gainPct)}</span>
              <span className={plClass(r.xirr)}>XIRR {ratePct(r.xirr)}</span>
              <span className={plClass(r.cagr)}>CAGR {ratePct(r.cagr)}</span>
              <span className="text-[var(--text-dim)]">{r.weight.toFixed(1)}%</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Expanded row: a few facts + per-portfolio split ──
function FundDetail({ fund, amt, hideAmounts, onOpen, compact }) {
  const { plan } = splitFundName(fund.fundName)
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-dim)] tabular-nums">
          <CategoryTag category={fund.category} />
          {plan && <span>{plan}</span>}
          <span>{fund.units.toFixed(3)} units</span>
          <span>NAV ₹{fund.currentNav.toFixed(2)} · avg ₹{fund.avgNav.toFixed(2)}</span>
          {fund.athNav > 0 && <span>ATH ₹{fund.athNav.toFixed(2)}</span>}
          {fund.ongoingSIP > 0 && <span>SIP {amt(fund.ongoingSIP)}/mo</span>}
          {fund.cagr != null && <span>CAGR <span className={plClass(fund.cagr)}>{ratePct(fund.cagr)}</span> over {holdingSince(fund.cagrSince || fund.since)}</span>}
        </div>
        <button onClick={(e) => { e.stopPropagation(); onOpen() }} className="text-xs font-medium text-violet-400 hover:text-violet-300">Open in Mutual Funds →</button>
      </div>

      {compact ? (
        <div className="space-y-2">
          {fund.positions.map((p) => (
            <div key={p.portfolioId} className="rounded-lg border border-[var(--border-light)] bg-[var(--bg-card)] px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{p.portfolioName}</p>
                <p className="text-[10px] text-[var(--text-dim)]">{p.ownerName} · inv {amt(p.invested)}</p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-xs font-bold text-[var(--text-primary)] tabular-nums">{amt(p.currentValue)}</p>
                <p className={`text-[11px] font-semibold tabular-nums ${plClass(p.pl)}`}>{pct(p.plPct)} · XIRR {ratePct(p.xirr)} · CAGR {ratePct(p.cagr)}</p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-[var(--border-light)] bg-[var(--bg-card)] px-3 py-1">
        <table className="w-full text-xs whitespace-nowrap">
          <thead>
            <tr className="text-[var(--text-dim)] uppercase tracking-wider">
              <th className="text-left py-2 pr-3 font-semibold">Portfolio</th>
              <th className="text-left py-2 pr-3 font-semibold">Member</th>
              <th className="text-right py-2 pr-3 font-semibold">
                <div>Amount</div>
                <div className="font-medium normal-case tracking-normal">Current / Invested</div>
              </th>
              <th className="text-right py-2 pr-3 font-semibold">
                <div>Gain</div>
                <div className="font-medium normal-case tracking-normal">Amount / %</div>
              </th>
              <th className="text-right py-2 font-semibold">
                <div>Returns</div>
                <div className="font-medium normal-case tracking-normal">XIRR / CAGR</div>
              </th>
            </tr>
          </thead>
          <tbody>
            {fund.positions.map((p) => (
              <tr key={p.portfolioId} className="border-t border-[var(--border-light)]">
                <td className="py-2 pr-3 text-[var(--text-primary)] font-semibold">{p.portfolioName}</td>
                <td className="py-2 pr-3 text-[var(--text-muted)]">{p.ownerName}</td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  <p className="font-semibold text-[var(--text-primary)]">{amt(p.currentValue)}</p>
                  <p className="text-[var(--text-dim)] mt-0.5">{amt(p.invested)}</p>
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {!hideAmounts && <p className={`font-semibold ${plClass(p.pl)}`}>{p.pl >= 0 ? '+' : ''}{formatINR(p.pl)}</p>}
                  <p className={`${hideAmounts ? 'font-semibold' : 'mt-0.5 opacity-70'} ${plClass(p.pl)}`}>{pct(p.plPct)}</p>
                </td>
                <td className="py-2 text-right tabular-nums" title={reasonLong(p.returnsReason)}>
                  <p className={`font-semibold ${plClass(p.xirr)}`}>{ratePct(p.xirr)}</p>
                  <p className={`mt-0.5 ${p.cagr == null ? 'text-[var(--text-dim)]' : `${plClass(p.cagr)} opacity-70`}`}>{ratePct(p.cagr)}</p>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
    </div>
  )
}
