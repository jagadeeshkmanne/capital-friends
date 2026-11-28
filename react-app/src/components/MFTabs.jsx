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
