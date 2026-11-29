// The bar at the top of a page inside a page (a portfolio, a fund, a goal view): a Back button and the path to it
// (Portfolios › a portfolio) as links, each with its value today (invested and returns on hover), then where you
// are. The caller puts PathLinks in a row with PATH_BAR, which stays at the top while the page scrolls.
import { ArrowLeft, ChevronRight } from 'lucide-react'

// the bar at the top of a portfolio or a fund: stays at the top while the page scrolls, so Back is always at hand
export const PATH_BAR = 'sticky top-0 z-20 -mx-4 px-4 py-2 bg-[var(--bg-base)] border-b border-[var(--border-light)]'

/** Laptop: a Back button, then the path to this page (Portfolios › a portfolio) as links, each with its value today
 *  (invested and returns on hover), then where you are (or, with trail, a › before the portfolio menu). */
export function PathLinks({ onBack, items, current, trail }) {
  const sep = <ChevronRight size={15} className="shrink-0 text-[var(--text-dim)]" />
  return (
    <div className="hidden lg:flex items-center gap-1 min-w-0 text-[13.5px]">
      <button type="button" onClick={onBack} title="Go back"
        className="mr-2 inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2.5 py-1.5 text-[13px] font-semibold text-[var(--text-primary)] transition-colors hover:border-violet-500/40 hover:bg-violet-500/10">
        <ArrowLeft size={15} /> Back
      </button>
      {items.filter(Boolean).map((c, i) => (
        <span key={c.label} className="flex items-center gap-1 min-w-0">
          {i > 0 && sep}
          <button type="button" onClick={c.onClick} title={c.tip}
            className="flex items-baseline gap-1.5 min-w-0 rounded-md px-1.5 py-1 font-semibold text-[var(--accent-violet)] transition-colors hover:bg-violet-500/10 hover:underline underline-offset-4">
            <span className="truncate">{c.label}</span>
            {c.value && <span className="text-xs font-medium tabular-nums text-[var(--text-dim)]">{c.value}</span>}
          </button>
        </span>
      ))}
      {(current || trail) && sep}
      {current && <span className="truncate px-1.5 font-semibold text-[var(--text-primary)]">{current}</span>}
    </div>
  )
}
