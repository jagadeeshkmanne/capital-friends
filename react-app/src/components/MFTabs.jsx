import { useNavigate } from 'react-router-dom'
import { FileUp, Plus } from 'lucide-react'

// Laptop: the top row of the Mutual Funds pages. "Portfolios | All Funds | Fund breakdown" tabs on the left (views of
// Mutual Funds, not pages of their own), the page's buttons on the right in the same place and size as on every page:
// New portfolio and Import statement. Phones have their own screens and menus.
export default function MFTabs({ active, portfolios, funds, missing = 0, onPortfolios, onNew }) {
  const navigate = useNavigate()
  const tab = (key, label, n, go) => (
    <button type="button" onClick={go} aria-current={active === key ? 'page' : undefined}
      className={`flex items-center gap-2 h-8 px-3.5 rounded-lg text-sm font-semibold transition-colors ${active === key
        ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm'
        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'}`}>
      {label}
      {n != null && <span className="text-xs font-semibold tabular-nums text-[var(--text-dim)]">{n}</span>}
    </button>
  )
  const badge = missing > 0 ? <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500/20 text-amber-400 text-[11px] font-bold grid place-items-center tabular-nums" title={`${missing} fund${missing === 1 ? '' : 's'} without breakdown`}>{missing}</span> : null
  return (
    <div className="hidden lg:flex items-center justify-between gap-3 flex-wrap">
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-inset)] border border-[var(--border)]">
        {tab('portfolios', 'Portfolios', portfolios, () => (active === 'portfolios' ? onPortfolios?.() : navigate('/investments/mutual-funds')))}
        {tab('funds', 'All Funds', funds, () => { if (active !== 'funds') navigate('/investments/funds') })}
        {tab('breakdown', <>Fund breakdown{badge}</>, null, () => { if (active !== 'breakdown') navigate('/investments/mutual-funds?tab=breakdown') })}
      </div>
      <div className="flex items-center gap-2">
        <button type="button" onClick={onNew} className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-violet-400 hover:text-violet-300 bg-[var(--bg-card)] border border-[var(--border)] rounded-lg transition-colors">
          <Plus size={14} /> New portfolio
        </button>
        <button type="button" onClick={() => navigate('/import')} className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors">
          <FileUp size={14} /> Import statement
        </button>
      </div>
    </div>
  )
}

// Phones: the same three tabs as the laptop row above (Portfolios | All Funds | Fund breakdown), as phone tabs. Used by
// the Mutual Funds and All Funds pages, so both show the same row.
export function MFPhoneTabs({ active, missing = 0 }) {
  const navigate = useNavigate()
  const go = (to) => navigate(to, { replace: true })   // views of one page: Back leaves Mutual Funds, not the tab
  const tab = (key, label, to, badge) => (
    <button key={key} type="button" role="tab" aria-selected={active === key} onClick={() => { if (active !== key) go(to) }}
      className={`flex-auto flex items-center justify-center gap-1.5 px-2 py-2.5 -mb-px text-[14px] font-semibold whitespace-nowrap border-b-2 transition-colors ${active === key ? 'border-[var(--accent-violet)] text-[var(--text-primary)]' : 'border-transparent text-[var(--text-muted)]'}`}>
      {label}
      {badge > 0 && <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500/20 text-amber-400 text-[11px] font-bold grid place-items-center tabular-nums">{badge}</span>}
    </button>
  )
  return (
    <div role="tablist" className="flex -mx-4 -mt-2 mb-2 px-2 border-b border-[var(--border-light)]">
      {tab('portfolios', 'Portfolios', '/investments/mutual-funds')}
      {tab('funds', 'All Funds', '/investments/funds')}
      {tab('breakdown', 'Fund breakdown', '/investments/mutual-funds?tab=breakdown', missing)}
    </div>
  )
}

// Phones: the small views under the summary, like the laptop's "Portfolios (3) | Portfolio breakdown | Investment journey".
export function MFViewPills({ value, onChange, options }) {
  return (
    <div className="-mx-4 px-4 mt-3 mb-1 overflow-x-auto no-scrollbar">
      <div className="inline-flex gap-1 p-1 rounded-xl bg-[var(--bg-inset)] border border-[var(--border)]">
        {options.map(([k, l, badge]) => (
          <button key={k} type="button" onClick={() => onChange(k)}
            className={`shrink-0 flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-[12.5px] font-semibold whitespace-nowrap transition-colors ${value === k ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-muted)]'}`}>
            {l}
            {badge > 0 && <span className="min-w-[16px] h-4 px-1 rounded-full bg-amber-500/20 text-amber-400 text-[10.5px] font-bold grid place-items-center tabular-nums">{badge}</span>}
          </button>
        ))}
      </div>
    </div>
  )
}
