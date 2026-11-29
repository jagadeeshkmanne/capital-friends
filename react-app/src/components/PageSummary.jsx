// The summary at the top of a page, the same on every page (laptop; the Mutual Funds design, like Groww):
//   PageSummary  one card. The page's main number big on a soft tint (hero), an optional second number on the right
//                (side), then under a dashed line the other numbers in a row, evenly spaced with a thin line between
//                them (2 or 3 per row on a narrower page). `extra` goes under the main number (e.g. a bar).
//   SummaryLine  one slim line for pages that only count things (accounts, reminders, transactions).
// An item: { icon, color, label, value, tone: 'up' | 'down' | 'warn', pct (number, %), sub, tip, note }
//   note: a short line under the number (e.g. "6 goals"), always visible.
//   sub: a short meaning (shown on hover, ⓘ), or a button (e.g. "Import statement to see it"), which stays visible.
// Values come already formatted (and masked) by the page.
import { Fragment } from 'react'
import { Info } from 'lucide-react'

const TONE = { up: 'text-emerald-400', down: 'text-[var(--accent-rose)]', warn: 'text-amber-400' }
const PCT = { up: 'bg-emerald-500/15 text-emerald-400 ring-emerald-500/25', down: 'bg-rose-500/15 text-[var(--accent-rose)] ring-rose-500/25' }
const toneCls = (tone, base = 'text-[var(--text-primary)]') => TONE[tone] || base
const tipOf = (it) => [typeof it.sub === 'string' ? it.sub : null, it.tip].filter(Boolean).join(' · ') || undefined
const actionOf = (it) => (it.sub && typeof it.sub !== 'string' ? it.sub : null)

export const toneOf = (n) => (n == null || !Number.isFinite(n) ? undefined : n >= 0 ? 'up' : 'down')
export const signedINR = (fmt, v) => `${v >= 0 ? '+' : ''}${fmt(v)}`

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
    {it.icon && <it.icon size={14} className="shrink-0" style={{ color: it.color }} />}
    <span className="truncate">{it.label}</span>
    {typeof it.sub === 'string' && <Info size={11} className="shrink-0 text-[var(--text-dim)]" />}
  </p>
)

export default function PageSummary({ hero, side, items = [], extra, big, className = '' }) {
  const list = items.filter(Boolean)
  return (
    <div className={`${className} @container`}>
      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-card)]">
        {/* the main number (and the one beside it) */}
        <div className="px-6 pb-3.5 pt-4" style={{ background: `linear-gradient(120deg, ${hero.color}2b, ${hero.color}0a 60%, transparent)` }}>
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div title={tipOf(hero)} className="min-w-0">
              <Label it={hero} cls="text-[13px] font-semibold text-[var(--text-primary)]" />
              <p className={`mt-1.5 ${big ? 'text-[38px]' : 'text-[32px]'} font-bold leading-none tabular-nums ${toneCls(hero.tone)}`}>{hero.value}</p>
              {actionOf(hero) && <div className="mt-1.5 text-xs">{actionOf(hero)}</div>}
            </div>
            {side && (
              <div title={tipOf(side)} className="min-w-0 @min-[30rem]:text-right">
                <Label it={side} cls="@min-[30rem]:justify-end text-[13px] font-semibold text-[var(--text-secondary)]" />
                <p className="mt-1.5 flex items-center gap-2 @min-[30rem]:justify-end">
                  <span className={`${big ? 'text-[28px]' : 'text-[24px]'} font-bold leading-none tabular-nums ${toneCls(side.tone)}`}>{side.value}</span>
                  <Pill pct={side.pct} lg />
                </p>
              </div>
            )}
          </div>
          {extra && <div className="mt-3.5">{extra}</div>}
        </div>
        {/* the other numbers. Wide page: one row, each as wide as its number, with equal space and a thin line between
            them; narrower page: 2 or 3 per row */}
        {list.length > 0 && (<>
          <div className="mx-6 border-t border-dashed border-[var(--border-light)]" />
          <div className="grid grid-cols-2 @min-[36rem]:grid-cols-3 gap-x-4 gap-y-3.5 px-6 pb-4 pt-3.5 @min-[60rem]:flex @min-[60rem]:items-stretch @min-[60rem]:gap-0">
            {list.map((it, i) => (
              <Fragment key={it.label}>
                {i > 0 && <span aria-hidden="true" className="hidden @min-[60rem]:flex flex-1 min-w-6 justify-center"><span className="w-px bg-[var(--border-light)]" /></span>}
                <div title={tipOf(it)} className="min-w-0">
                  <Label it={it} cls="text-[12.5px] text-[var(--text-muted)]" />
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1">
                    <span className={`${big ? 'text-[20px]' : 'text-[18px]'} font-semibold leading-none tabular-nums ${toneCls(it.tone)}`}>{it.value}</span>
                    {actionOf(it) ? <span className="text-[11px]">{actionOf(it)}</span> : <Pill pct={it.pct} />}
                  </p>
                  {it.note && <p className="mt-1 text-[11.5px] text-[var(--text-dim)]">{it.note}</p>}
                </div>
              </Fragment>
            ))}
          </div>
        </>)}
      </div>
    </div>
  )
}

/** One slim line of counts: "5 accounts | 3 banks | 3 savings …", each with its icon, a thin line between them. */
export function SummaryLine({ items, className = '' }) {
  const list = items.filter(Boolean)
  return (
    <div className={`flex flex-wrap items-center gap-y-2 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] px-4 py-2.5 ${className}`}>
      {list.map((it, i) => (
        <span key={it.label} title={tipOf(it)} className="flex items-center text-[13px]">
          {i > 0 && <span aria-hidden="true" className="mx-3.5 h-4 w-px bg-[var(--border-light)]" />}
          {it.icon && <it.icon size={14} className="mr-1.5 shrink-0" style={{ color: it.color }} />}
          <span className={`font-semibold tabular-nums ${toneCls(it.tone)}`}>{it.value}</span>
          <span className="ml-1.5 text-[var(--text-muted)]">{it.label}</span>
        </span>
      ))}
    </div>
  )
}
