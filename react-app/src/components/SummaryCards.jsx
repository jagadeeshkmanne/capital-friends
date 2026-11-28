// Laptop summary cards (Mutual Funds, All Funds): one icon tile and a one-line name on top, then the main number on
// the same line in every card, then small detail lines. Values come already formatted (and masked) by the page.
//   card: { icon, color, label, value, tone: 'up' | 'down', badge, lines: [node], pair: [[value, caption, tone, title]], title }
const TONE = { up: 'text-emerald-400', down: 'text-[var(--accent-rose)]' }

export default function SummaryCards({ cards, big, className = 'hidden sm:grid' }) {
  const list = cards.filter(Boolean)
  return (
    <div className={`${className} gap-3 grid-cols-2 ${list.length >= 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3'}`}>
      {list.map((c) => <SummaryCard key={c.label} {...c} big={big} />)}
    </div>
  )
}

function SummaryCard({ icon: I, color, label, value, tone, badge, lines = [], pair, title, big }) {
  const num = `${big ? 'text-[26px]' : 'text-[22px]'} font-bold tabular-nums leading-tight`
  return (
    <div className="min-w-0 flex flex-col gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4" title={title}>
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="w-8 h-8 shrink-0 grid place-items-center rounded-lg" style={{ background: `${color}22`, color }}><I size={16} /></span>
        <span className="min-w-0 truncate text-[13px] font-semibold text-[var(--text-muted)]">{label}</span>
        {badge && <span className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${tone === 'down' ? 'bg-rose-500/15 text-[var(--accent-rose)]' : 'bg-emerald-500/15 text-emerald-400'}`}>{badge}</span>}
      </div>
      {pair ? (
        <div className="grid grid-cols-2 gap-3">
          {pair.map(([v, caption, t, tip]) => (
            <div key={caption} className="min-w-0" title={tip}>
              <p className={`${num} ${TONE[t] || 'text-[var(--text-primary)]'}`}>{v}</p>
              <p className="mt-0.5 text-xs font-semibold text-[var(--text-dim)]">{caption}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className={`${num} ${TONE[tone] || 'text-[var(--text-primary)]'}`}>{value}</p>
      )}
      {lines.filter(Boolean).length > 0 && (
        <div className="mt-auto space-y-1 text-xs text-[var(--text-dim)] tabular-nums">
          {lines.filter(Boolean).map((l, i) => <p key={i} className="truncate">{l}</p>)}
        </div>
      )}
    </div>
  )
}

export const toneOf = (n) => (n == null || !Number.isFinite(n) ? undefined : n >= 0 ? 'up' : 'down')
