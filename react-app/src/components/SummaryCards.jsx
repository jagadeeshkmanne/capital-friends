// Laptop summary (Mutual Funds, one portfolio, one fund, All Funds), like Groww: one card. Current value big on a soft
// tint with Total returns beside it; under a dashed line the other six in a row (label above number), in pairs:
// invested / holdings cost, unrealised / realised, XIRR / CAGR. Each % sits in a small highlighted box next to its
// number. Values come already formatted (and masked) by the page.
//   item: { icon, color, label, sub (node), value, tone: 'up' | 'down', pct (number, %), tip }
// sub: a short meaning (shown on hover, ⓘ), or a button (e.g. "Import statement to see it"), which stays visible.
import { Fragment } from 'react'
import { Info } from 'lucide-react'

const TONE = { up: 'text-emerald-400', down: 'text-[var(--accent-rose)]' }
const PCT = { up: 'bg-emerald-500/15 text-emerald-400 ring-emerald-500/25', down: 'bg-rose-500/15 text-[var(--accent-rose)] ring-rose-500/25' }

// the 8 items by name (every page sends them in the same order)
const pick = (list) => {
  const by = (l, i) => list.find((x) => x.label === l) || list[i]
  return { inv: by('Invested', 0), cur: by('Current value', 1), tot: by('Total returns', 2), xirr: by('XIRR', 3),
    cost: by('Holdings cost', 4), unr: by('Unrealised returns', 5), rea: by('Realised returns', 6), cagr: by('CAGR', 7) }
}
const tipOf = (it) => [typeof it.sub === 'string' ? it.sub : null, it.tip].filter(Boolean).join(' · ') || undefined
const actionOf = (it) => (it.sub && typeof it.sub !== 'string' ? it.sub : null)

function Pill({ pct, lg }) {
  if (pct == null || !Number.isFinite(pct)) return null
  return (
    <span className={`inline-flex shrink-0 items-center gap-0.5 rounded-md font-bold tabular-nums ring-1 ring-inset ${lg ? 'px-2 py-0.5 text-[13px]' : 'px-1.5 py-px text-[11.5px]'} ${PCT[pct >= 0 ? 'up' : 'down']}`}>
      {pct >= 0 ? '▲' : '▼'} {Math.abs(pct).toFixed(1)}%
    </span>
  )
}

const Label = ({ it, cls = '' }) => (
  <p className={`flex items-center gap-1.5 ${cls}`}>
    <it.icon size={14} className="shrink-0" style={{ color: it.color }} />
    <span className="truncate">{it.label}</span>
    {typeof it.sub === 'string' && <Info size={11} className="shrink-0 text-[var(--text-dim)]" />}
  </p>
)

export default function SummaryCards({ items, big, className = 'hidden sm:block' }) {
  const { inv, cur, tot, xirr, cost, unr, rea, cagr } = pick(items.filter(Boolean))
  return (
    <div className={`${className} @container`}>
      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-card)]">
        {/* Current value (the main number) and Total returns */}
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-6 pb-3.5 pt-4"
          style={{ background: `linear-gradient(120deg, ${cur.color}2b, ${cur.color}0a 60%, transparent)` }}>
          <div title={tipOf(cur)} className="min-w-0">
            <Label it={cur} cls="text-[13px] font-semibold text-[var(--text-primary)]" />
            <p className={`mt-1.5 ${big ? 'text-[38px]' : 'text-[32px]'} font-bold leading-none tabular-nums text-[var(--text-primary)]`}>{cur.value}</p>
          </div>
          <div title={tipOf(tot)} className="min-w-0 text-right">
            <Label it={tot} cls="justify-end text-[13px] font-semibold text-[var(--text-secondary)]" />
            <p className="mt-1.5 flex items-center justify-end gap-2">
              <span className={`${big ? 'text-[28px]' : 'text-[24px]'} font-bold leading-none tabular-nums ${TONE[tot.tone] || 'text-[var(--text-primary)]'}`}>{tot.value}</span>
              <Pill pct={tot.pct} lg />
            </p>
          </div>
        </div>
        <div className="mx-6 border-t border-dashed border-[var(--border-light)]" />
        {/* the other six. Wide page: one row, each as wide as its number, with equal space and a thin line between
            them (so short ones like XIRR and CAGR leave no gap); narrower page: 3 + 3 */}
        <div className="grid grid-cols-3 gap-x-4 gap-y-3.5 px-6 pb-4 pt-3.5 @min-[60rem]:flex @min-[60rem]:items-stretch @min-[60rem]:gap-0">
          {[inv, cost, unr, rea, xirr, cagr].map((it, i) => (
            <Fragment key={it.label}>
              {i > 0 && <span aria-hidden="true" className="hidden @min-[60rem]:flex flex-1 min-w-6 justify-center"><span className="w-px bg-[var(--border-light)]" /></span>}
              <div title={tipOf(it)} className="min-w-0">
                <Label it={it} cls="text-[12.5px] text-[var(--text-muted)]" />
                <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1">
                  <span className={`${big ? 'text-[20px]' : 'text-[18px]'} font-semibold leading-none tabular-nums ${TONE[it.tone] || 'text-[var(--text-primary)]'}`}>{it.value}</span>
                  {actionOf(it) ? <span className="text-[11px]">{actionOf(it)}</span> : <Pill pct={it.pct} />}
                </p>
              </div>
            </Fragment>
          ))}
        </div>
      </div>
    </div>
  )
}

export const toneOf = (n) => (n == null || !Number.isFinite(n) ? undefined : n >= 0 ? 'up' : 'down')
