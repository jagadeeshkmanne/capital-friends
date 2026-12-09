// All funds on phones: the same summary card and fund cards as Mutual Funds, filters and sort in a bottom sheet.
// FundsDashboardPage passes its data and filter state in; this file is only the phone layout.
import { useMemo, useState } from 'react'
import { useData } from '../../context/DataContext'
import { detectSips } from '../../utils/sipDetect'
import { sipLine } from '../../utils/sipView'
import { IonModal } from '@ionic/react'
import { SlidersHorizontal, Search, X } from 'lucide-react'
import '../../phone/ionic-setup'
import { Screen, useIsPhone } from '../../components/native'
import { useBackClose } from '../../utils/backClose'
import { SummaryCard, FundCard, Card, C, LaptopTable, ValuePct, MoneyPl, RateTd, FundTile } from './mfPhoneUI'

export default function AllFundsPhone({ t, rows, fundCount, search, setSearch, filters: fp, activeFilterCount, memberLabel, portfolioCount,
  tab, setTab, tabs, breakdownView, amt, expanded, toggleExpand, renderDetail, noSplit, openBreakdown, openFund, navigate }) {
  const [sheet, setSheet] = useState(false)
  useBackClose(sheet, () => setSheet(false))   // the phone's Back closes the filters
  const wide = !useIsPhone()   // laptop: the funds as a table
  // SIP running in the funds shown (found from the CAMS transactions), like the Mutual Funds summary
  const { mfTransactions } = useData()
  const sips = useMemo(() => detectSips(mfTransactions || []), [mfTransactions])
  const sip = sipLine(sips, rows.flatMap((f) => f.positions.map((x) => `${x.portfolioId}::${f.schemeCode}`)))
  const total = t.totalGain ?? t.pl
  const totalPct = t.totalGain != null ? t.totalGainPct : t.plPct
  const realised = t.totalGain != null ? t.totalGain - t.pl : 0
  const invested = t.netInvested ?? t.invested
  const stats = { current: t.currentValue, totalPL: total, totalPLPct: totalPct, invested, holdingsCost: t.invested, unrealizedPL: t.pl, unrealizedPLPct: t.plPct, realizedPL: realised, realizedPLPct: invested > 0 ? (realised / invested) * 100 : 0 }
  return (
    <Screen k="allfunds" title="All funds" subtitle={`${memberLabel} · ${portfolioCount} portfolio${portfolioCount === 1 ? '' : 's'} · ${fundCount} funds`} onBack={() => navigate('/investments/mutual-funds')}>
      <div className="pb-6">
        <SummaryCard stats={stats} returns={{ xirr: t.xirr, cagr: t.cagr }} money={amt} sip={sip} />
        {tabs.length > 1 && (
          <Card className="mt-2.5 flex p-[3px]">
            {tabs.map(([k, l, I]) => (
              <button key={k} type="button" onClick={() => setTab(k)} className="flex h-8 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-[12.5px] font-medium"
                style={tab === k ? { background: '#2a3352', color: '#f1f5f9' } : { color: C.label }}><I size={13} />{l}</button>
            ))}
          </Card>
        )}
        {tab !== 'funds' && <div className="mt-2.5">{breakdownView}</div>}
        {tab === 'funds' && (<>
          <div className="mt-3 flex gap-2">
            <div className="relative min-w-0 flex-1">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search fund"
                className="h-10 w-full rounded-xl border pl-9 pr-8 text-[14px] text-slate-100 placeholder:text-slate-500 focus:outline-none" style={{ background: C.card, borderColor: C.border }} />
              {search && <button type="button" aria-label="Clear search" onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400"><X size={15} /></button>}
            </div>
            <button type="button" onClick={() => setSheet(true)} className="flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-[13px] font-medium text-slate-100"
              style={activeFilterCount ? { background: 'rgba(0,179,134,.14)', borderColor: 'rgba(0,179,134,.55)' } : { background: C.card, borderColor: C.border }}>
              <SlidersHorizontal size={16} />Filter &amp; sort
              {activeFilterCount > 0 && <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-semibold text-white" style={{ background: C.accent }}>{activeFilterCount}</span>}
            </button>
          </div>
          <div className="mx-1 mt-2 flex justify-between text-[11.5px]" style={{ color: C.label }}>
            <span className="truncate">{memberLabel} · {rows.length} of {fundCount} funds</span>
            <span className="shrink-0">{SORT_SHORT[fp.sort?.key] || ''} {fp.sort?.dir === 'asc' ? '↑' : '↓'}</span>
          </div>
          {wide && (
            <LaptopTable empty="No funds match this selection."
              cols={[{ label: 'Fund' }, { label: 'Current value', right: true }, { label: 'Returns', right: true }, { label: 'Invested', right: true }, { label: 'XIRR', right: true }, { label: 'CAGR', right: true },
                { label: 'Weight', right: true }, { label: 'Now / target', right: true }, { label: 'Below high', right: true }]}
              rows={rows.map((f) => {
                const multi = f.positions.length > 1, pos1 = f.positions[0], a = f.allocation
                const below = f.athNav > 0 ? Math.round((f.belowATHPct || 0) * 10) / 10 : 0
                const t = a?.targetAllocPct || 0, now = a?.currentAllocPct || 0, drift = t > 0 && Math.abs(now - t) > (a?.thresholdPct || 5)
                return { key: f.key, onClick: () => (multi ? toggleExpand(f.key) : openFund(f, pos1)), detail: multi && expanded.has(f.key) ? renderDetail(f) : null, cells: [
                  <div key="n" className="flex min-w-0 max-w-[340px] items-center gap-2.5"><FundTile h={{ fundName: f.fundName, category: f.category }} /><div className="min-w-0"><div className="truncate font-medium text-slate-100">{f.fundName}</div>
                    <div className="truncate text-[11.5px]" style={{ color: C.label }}>{multi ? `${f.positions.length} portfolios ${expanded.has(f.key) ? '▴' : '▾'}` : pos1?.portfolioName || ''}{f.category ? ` · ${f.category}` : ''}
                      {noSplit(f) && <span role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); openBreakdown() }} className="ml-1.5 rounded border border-dashed border-slate-500/60 px-1">No breakdown</span>}</div></div></div>,
                  <ValuePct key="v" value={f.currentValue} pct={f.plPct} />, <MoneyPl key="r" v={f.pl} />, amt(f.invested), <RateTd key="x" v={f.xirr} />, <RateTd key="c" v={f.cagr} />,
                  `${f.weight.toFixed(1)}%`,
                  t > 0 ? <span key="t" style={{ color: drift ? C.amber : '#cbd5e1' }}>{now.toFixed(0)}% / {t.toFixed(0)}%</span> : <span key="t" style={{ color: C.label }}>—</span>,
                  below >= 5 ? <span key="b" className="font-medium" style={{ color: C.up }}>▼ {below.toFixed(1)}%</span> : <span key="b" style={{ color: C.label }}>{below > 0 ? `▼ ${below.toFixed(1)}%` : 'At high'}</span>] }
              })} />
          )}
          {!wide && rows.map((f) => {
            const multi = f.positions.length > 1
            const pos1 = f.positions[0]
            const a = f.allocation
            const h = {
              fundName: f.fundName, category: f.category, currentValue: f.currentValue, pl: f.pl, plPct: f.plPct, investment: f.invested,
              belowATHPct: f.athNav > 0 ? f.belowATHPct : 0,
              targetAllocationPct: a?.targetAllocPct || 0, currentAllocationPct: a?.currentAllocPct || 0, thresholdPct: a?.thresholdPct || 5,
            }
            const extra = noSplit(f) ? [{ bg: 'transparent', c: '#94a3b8', body: <span role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); openBreakdown() }} className="rounded border border-dashed border-slate-500/60 px-1">No breakdown</span> }] : []
            return (
              <div key={f.key}>
                <FundCard h={h} money={amt} extra={extra}
                  meta={multi ? `${f.positions.length} portfolios · ${f.weight.toFixed(1)}% of funds` : `${pos1?.portfolioName || ''} · ${f.weight.toFixed(1)}% of funds`}
                  pos={{ invested: f.invested, xirr: f.xirr, cagr: f.cagr }}
                  onClick={() => (multi ? toggleExpand(f.key) : openFund(f, pos1))} />
                {multi && expanded.has(f.key) && <Card className="-mt-1 rounded-t-none border-t-0 px-3 py-3">{renderDetail(f)}</Card>}
              </div>
            )
          })}
          {rows.length === 0 && !wide && <Card className="mt-2 px-4 py-6 text-center text-[13.5px] text-slate-400">No funds match this selection.</Card>}
        </>)}
      </div>
      <IonModal isOpen={sheet} onDidDismiss={() => setSheet(false)} breakpoints={[0, 1]} initialBreakpoint={1} handle className="cf-sheet cf-auto-sheet">
        <div className="cf-auto-body px-2 pb-6" style={{ background: '#141b31' }}>
          <div className="flex items-center justify-between px-1 pt-3">
            <h2 className="text-[18px] font-semibold text-slate-100">Filter &amp; sort</h2>
            {activeFilterCount > 0 && <button type="button" onClick={fp.onClear} className="text-[13px] font-medium" style={{ color: C.accent }}>Clear all</button>}
          </div>
          <Lab>Whose funds</Lab>
          <Wrap>
            <Chip on={fp.memberSel.size === 0} onClick={fp.onAllMembers}>Everyone</Chip>
            {fp.members.map((m) => <Chip key={m.id} on={fp.memberSel.has(m.id)} dim={m.count === 0} onClick={() => fp.onToggleMember(m.id)}>{m.label}</Chip>)}
          </Wrap>
          <Lab right={fp.portfolioSel.size ? `${fp.portfolioSel.size} of ${fp.portfolios.length}` : `All ${fp.portfolios.length}`}>Portfolios</Lab>
          <Wrap>
            <Chip on={fp.portfolioSel.size === 0} onClick={fp.onAllPortfolios}>All</Chip>
            {fp.portfolios.map((p) => <Chip key={p.portfolioId} on={fp.portfolioSel.has(p.portfolioId)} onClick={() => fp.onTogglePortfolio(p.portfolioId)}>{p.portfolioName}</Chip>)}
          </Wrap>
          <Lab right={<button type="button" onClick={() => fp.onSort(fp.sort.key)} className="font-medium" style={{ color: C.accent }}>{fp.sort.dir === 'desc' ? 'High to low ↓' : 'Low to high ↑'}</button>}>Sort by</Lab>
          <Wrap>{Object.entries(SORT_SHORT).map(([k, l]) => <Chip key={k} on={fp.sort.key === k} onClick={() => fp.sort.key !== k && fp.onSort(k)}>{l}</Chip>)}</Wrap>
          <div className="mt-3.5 flex gap-2">
            <Switch on={fp.hideAmounts} onClick={fp.onToggleHide}>Hide amounts</Switch>
            <Switch on={fp.present} onClick={fp.onTogglePresent}>Present mode</Switch>
          </div>
          <div className="flex gap-2.5 pt-3.5">
            <button type="button" onClick={() => setSheet(false)} className="h-12 flex-1 rounded-[14px] border text-[14px] font-medium text-slate-200" style={{ borderColor: '#2a3456' }}>Cancel</button>
            <button type="button" onClick={() => setSheet(false)} className="h-12 flex-[2] rounded-[14px] text-[14px] font-semibold text-white" style={{ background: C.accent }}>Show {rows.length} fund{rows.length === 1 ? '' : 's'}</button>
          </div>
        </div>
      </IonModal>
    </Screen>
  )
}

const SORT_SHORT = { invested: 'Invested', pl: 'Gain', xirr: 'XIRR', belowATHPct: 'Below high', weight: 'Weight', fundName: 'Name' }
function Lab({ children, right }) {
  return <div className="mx-0.5 mt-3.5 mb-[7px] flex items-center justify-between text-[12px] font-medium text-slate-400"><span>{children}</span>{right && <span className="text-[11.5px]">{right}</span>}</div>
}
const Wrap = ({ children }) => <div className="flex flex-wrap gap-[7px]">{children}</div>
function Chip({ on, dim, onClick, children }) {
  return (
    <button type="button" onClick={onClick} className={`flex h-8 items-center whitespace-nowrap rounded-full border px-[11px] text-[12.5px] font-medium ${dim && !on ? 'opacity-50' : ''}`}
      style={on ? { background: 'rgba(0,179,134,.14)', borderColor: 'rgba(0,179,134,.6)', color: '#f1f5f9' } : { background: C.card, borderColor: C.border, color: '#aeb7c7' }}>
      {on && <span className="mr-[5px] font-bold" style={{ color: C.accent }}>✓</span>}{children}
    </button>
  )
}
function Switch({ on, onClick, children }) {
  return (
    <button type="button" onClick={onClick} className="flex flex-1 items-center justify-between rounded-xl border px-3 py-2.5 text-[13px] text-slate-100" style={{ background: C.card, borderColor: C.border }}>
      {children}
      <span className="relative h-5 w-9 rounded-full" style={{ background: on ? C.accent : '#2a3456' }}><span className="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all" style={{ left: on ? 18 : 2 }} /></span>
    </button>
  )
}
