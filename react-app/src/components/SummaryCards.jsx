// Laptop summary (Mutual Funds, one portfolio, All Funds): a box per number, 4 per row on a wide page and 2 per row
// on a narrower one. Every box reads the same way: an icon in a soft circle, the name with a short line saying what it
// means, then the number, with its % in a small highlighted box at the right end of the number line, so every box
// has the same height. Values come already formatted (and masked) by the page.
//   item: { icon, color, label, sub (node), value, tone: 'up' | 'down', pct (number, %), tip, highlight }
// highlight: the main number (Current value) gets a soft tint of its colour and a coloured edge, so it stands out.
const TONE = { up: 'text-emerald-400', down: 'text-[var(--accent-rose)]' }
const PCT = { up: 'bg-emerald-500/15 text-emerald-400 ring-emerald-500/25', down: 'bg-rose-500/15 text-[var(--accent-rose)] ring-rose-500/25' }

export default function SummaryCards({ items, big, className = 'hidden sm:block' }) {
  const list = items.filter(Boolean)
  return (
    <div className={`${className} @container`}>
      <div className="grid grid-cols-2 @min-[68rem]:grid-cols-4 gap-3">
        {list.map((it) => <Box key={it.label} {...it} big={big} />)}
      </div>
    </div>
  )
}

function Box({ icon: I, color, label, sub, value, tone, pct, tip, big, highlight }) {
  const showPct = pct != null && Number.isFinite(pct)
  const pctTone = showPct ? (pct >= 0 ? 'up' : 'down') : null
  return (
    <div title={tip}
      className={`flex min-w-0 items-start gap-3.5 rounded-xl border px-5 py-4 ${highlight ? '' : 'border-[var(--border)] bg-[var(--bg-card)]'}`}
      style={highlight ? { borderColor: `${color}66`, background: `linear-gradient(135deg, ${color}2e, ${color}0d 55%), var(--bg-card)` } : undefined}>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ background: `${color}1f`, color }}><I size={18} /></span>
      <div className="flex min-w-0 flex-1 flex-col self-stretch">
        <p className={`truncate text-[13.5px] font-semibold leading-tight ${highlight ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}>{label}</p>
        {sub && <p className="mt-0.5 text-[11.5px] leading-snug text-[var(--text-dim)]">{sub}</p>}
        {/* the number sits at the bottom, so numbers line up across a row even when a short line wraps */}
        <div className="mt-auto flex items-center justify-between gap-2 pt-2.5">
          <p className={`${big ? 'text-[26px]' : 'text-[22px]'} min-w-0 truncate ${highlight ? 'font-bold text-white' : 'font-semibold'} leading-none tabular-nums ${highlight ? '' : TONE[tone] || 'text-[var(--text-primary)]'}`}>{value}</p>
          {showPct && (
            <span className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[13px] font-bold tabular-nums ring-1 ring-inset ${PCT[pctTone]}`}>
              {pct >= 0 ? '▲' : '▼'} {Math.abs(pct).toFixed(1)}%
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

export const toneOf = (n) => (n == null || !Number.isFinite(n) ? undefined : n >= 0 ? 'up' : 'down')
