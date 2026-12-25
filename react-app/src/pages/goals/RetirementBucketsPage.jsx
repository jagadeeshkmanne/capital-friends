import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { createPortal } from 'react-dom'
import {
  AlertTriangle, ArrowDown, ArrowDownToLine, ArrowRight, ArrowRightLeft, ArrowUpFromLine, CalendarClock, CheckCircle2, ChevronDown, CircleHelp, Info,
  FlaskConical, Landmark, ShieldCheck, X, Sparkles, TrendingDown, TrendingUp, Wallet,
} from 'lucide-react'
import { formatINR, splitFundName } from '../../data/familyData'
import { getRecommendedAllocation } from '../../data/glidePath'
import { useData } from '../../context/DataContext'
import Modal from '../../components/Modal'
import BucketHowItWorks from '../../components/buckets/BucketHowItWorks'
import { allocateBucketWithdrawal } from '../../utils/retirementBuckets'
import { buildBucketRefillPlan } from '../../utils/bucketRefill'
import { poolAttribution } from '../../utils/goalsCompute'
import { useGoalPool } from '../../hooks/useGoalPoolSync'
import { refillBlock } from '../../utils/bucketActions'
import { planNotes, growthStep, growthWords } from '../../utils/bucketCheck'
import { readIncomePlan, readRefillLog, splitToSources, swpPending } from '../../utils/incomePlan'
import * as api from '../../services/api'

const BUCKET = {
  b1: { name: 'Income', long: 'Income bucket', icon: Wallet, text: 'text-sky-400', soft: 'bg-sky-500/10', bar: 'bg-sky-500/60', border: 'border-sky-500/40', holds: 'Savings, liquid and money market funds' },
  b2: { name: 'Stability', long: 'Stability bucket', icon: ShieldCheck, text: 'text-amber-400', soft: 'bg-amber-500/10', bar: 'bg-amber-500/55', border: 'border-amber-500/40', holds: 'Debt funds, and the debt part of hybrid funds' },
  b3: { name: 'Growth', long: 'Growth bucket', icon: TrendingUp, text: 'text-emerald-400', soft: 'bg-emerald-500/10', bar: 'bg-emerald-500/60', border: 'border-emerald-500/40', holds: 'Equity funds, shares and gold' },
}

const REASON = {
  'good-market': 'Growth funds are near their high, so growth pays.',
  'stability-surplus': 'Stability has more than 5 years, so its extra is used first.',
  'down-market': 'Growth funds are down, so Stability pays and growth is left alone.',
  'market-unknown': 'The app has no all-time-high price for your growth funds, so it can\u2019t tell if they are down: Stability pays and growth is left alone.',
  'growth-short': 'Growth funds near their high and above what they cost were not enough, so Stability covers the rest.',
  'glide-path': 'Your equity is above the glide path for your years to retirement, so some growth moves to safer funds.',
  'build-step': 'This quarter’s small step towards your retirement buckets. Growth funds are near their high.',
  'stability-step': 'Stability is far below 5 years: this is the first of two steps a month apart, so one bad week can’t catch the whole amount.',
  'late-start': 'There is no safe money left at all, so 1 year of expenses comes from growth, even though it is down. Funds above what they cost are sold first.',
}

const fmtDate = d => (d ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
const yrs = months => {
  const y = Math.max(0, months) / 12
  return `${y.toFixed(1)} ${y >= 0.95 && y < 1.05 ? 'yr' : 'yrs'}`
}
// Same tolerance as the Goals card's equity check.

const BUILD_STATUSES = new Set(['building', 'building-wait', 'step-done', 'built'])

// Date of the latest bucket switch recorded for this goal (from transaction notes).
function parseTxnDate(value) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(value || '').trim())
  const d = m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}
function lastBucketMove(transactions, goal) {
  let latest = null
  for (const t of transactions || []) {
    if (t.transactionType !== 'SWITCH' || t.type !== 'SELL') continue
    const notes = String(t.notes || '')
    if (!notes.includes('Retirement bucket') || !notes.includes(`(${goal.goalName})`)) continue
    const d = parseTxnDate(t.date)
    if (d && (!latest || d > latest)) latest = d
  }
  return latest
}
// Round units down so a prefilled sale never exceeds the units held.
const unitsDown = u => (Math.floor(Math.max(0, u) * 1000) / 1000).toFixed(3)
const num = (value, fallback) => {
  if (value === undefined || value === '') return fallback
  const n = parseFloat(value)
  return Number.isFinite(n) && n >= 0 ? n : fallback
}

/* ── Step-by-step sell and buy list ── */
// Funds that can receive the money: the same portfolio first, then any other
// portfolio linked to this goal (for example a separate debt portfolio). Within
// each, the fund furthest below its target comes first.
function destinationCandidates(plan, bucket, portfolioId) {
  const gap = f => (Number(f.portfolioGoalValue) || 0) * (Number(f.effectiveTargetAllocationPct ?? f.targetAllocationPct) || 0) / 100 - (Number(f.goalValue) || 0)
  // Income: a liquid fund. Stability: a fund that is mostly debt, the one with the least equity first (buying a hybrid
  // would put part of the money back in Growth).
  const role = bucket === 'b1' ? 'income' : bucket === 'b2' ? 'stability' : 'growth'
  return (plan.allFunds || []).filter(f => !f.isOther && f.role === role && f.portfolioId === portfolioId)
    .sort((a, b) => (bucket === 'b2' ? (a.equityPercent ?? 0) - (b.equityPercent ?? 0) : 0) || gap(b) - gap(a))
}

function groupByPortfolio(allocations) {
  return allocations.reduce((groups, a) => {
    (groups[a.portfolioId] ||= []).push(a)
    return groups
  }, {})
}

const fmtUnits = u => Number(u || 0).toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })

function TxnSide({ label, tone, fund, detail, step }) {
  return (
    <div className={`min-w-0 rounded-md border-l-2 ${tone.border} ${tone.soft} px-3 py-2 ${step ? `txn-${step}` : ''}`}>
      <p className={`text-[10px] font-bold uppercase tracking-wide ${tone.text}`}>{label}</p>
      <p className="text-sm font-semibold text-[var(--text-primary)] leading-snug truncate">{fund}</p>
      <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-snug">{detail}</p>
    </div>
  )
}

function FlowArrow() {
  return (
    <div className="flex items-center justify-center text-[var(--text-dim)]">
      <ArrowDown size={16} className="md:hidden txn-arrow-y" />
      <ArrowRight size={16} className="hidden md:block txn-arrow-x" />
    </div>
  )
}


// Animated picture of one refill step. All three buckets are always shown, in
// the same order as the jars above. Money travels in a half-ellipse over the
// tops (never across a bucket) while the source drains and the target fills.
// Loop: hold "now", move, hold "after".
function StepFlow({ plan, op, before }) {
  const ref = useRef(null)
  const [w, setW] = useState(600)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const m = plan.expense.monthlyExpense || 1
  const target = { b1: plan.rules.incomeMonths, b2: plan.rules.stabilityMonths }
  const order = ['b3', 'b2', 'b1'] // left to right in the order money flows: Growth → Stability → Income
  // a fund counted in two buckets (its own mix) gives from both when it is sold: op.effect has the exact change
  const after = op.effect ? { b1: before.b1 + op.effect.b1, b2: before.b2 + op.effect.b2, b3: before.b3 + op.effect.b3 }
    : { ...before, [op.from]: before[op.from] - op.fundedAmount, [op.to]: before[op.to] + op.fundedAmount }
  const gave = Math.max(0, before[op.from] - after[op.from])
  const cx = k => (w / 6) * (order.indexOf(k) * 2 + 1)
  const x1 = cx(op.from), x2 = cx(op.to)
  const rx = Math.abs(x2 - x1) / 2
  // A real half-ellipse: height is a good share of the width, so the arc
  // clearly rises over the middle bucket instead of looking like a flat line.
  const ry = Math.round(Math.min(100, Math.max(44, rx * 0.55)))
  const AREA = ry + 16                    // room for the arc (the amount sits inside it)
  const base = AREA - 4                   // arc starts and ends just above the jar rims
  const sweep = x2 > x1 ? 1 : 0          // always over the top
  const d = `M ${x1} ${base} A ${rx} ${ry} 0 0 ${sweep} ${x2} ${base}`
  const peakY = base - ry

  return (
    <div className="sm:ml-10 rounded-lg bg-[var(--bg-inset)] border border-[var(--border-light)] px-2 sm:px-6 pt-2 sm:pt-3 pb-3 sm:pb-4">
      <div className="relative h-4 text-[10px] sm:text-[11px] font-semibold uppercase tracking-wide">
        <span className="flow-t1 absolute left-0 text-[var(--text-dim)]">Now</span>
        <span className="flow-t2 absolute left-0 text-amber-400">Moving money</span>
        <span className="flow-t3 absolute left-0 text-emerald-400">After this step</span>
      </div>
      <div ref={ref} className="relative mx-auto max-w-[560px]">
        <div className="relative" style={{ height: AREA }}>
          <svg width={w} height={AREA} className="absolute inset-0 overflow-visible" aria-hidden="true">
            <defs>
              <marker id={`flow-head-${op.id}`} viewBox="0 0 10 10" refX="6" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill="var(--text-muted)" />
              </marker>
            </defs>
            <path d={d} fill="none" stroke="var(--text-dim)" strokeOpacity="0.7" strokeWidth="2" strokeLinecap="round" strokeDasharray="1 7" className="flow-dash" markerEnd={`url(#flow-head-${op.id})`} />
          </svg>
          <span className={`absolute -translate-x-1/2 px-2 py-0.5 rounded-md bg-[var(--bg-inset)] text-sm sm:text-base font-bold tabular-nums whitespace-nowrap ${BUCKET[op.to].text}`}
            style={{ left: (x1 + x2) / 2, top: peakY + 16 }}>{formatINR(op.fundedAmount)}</span>
          {[0, 1, 2, 3, 4].map(n => (
            <span key={n} className="flow-coin absolute top-0 left-0 w-3.5 h-3.5 rounded-full bg-amber-400 ring-2 ring-amber-300/40 text-[8px] font-bold text-amber-950 flex items-center justify-center shadow"
              style={{ offsetPath: `path('${d}')`, offsetRotate: '0deg', offsetAnchor: 'center', animationDelay: `${n * 0.16}s` }}>₹</span>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-x-2">
          {order.map(k => {
            const b = BUCKET[k], Icon = b.icon
            // a fund counted in two buckets gives from both when it is sold: that bucket changes too
            const side = k !== op.from && k !== op.to && Math.abs(after[k] - before[k]) >= Math.max(1000, m * 0.05)
            const moving = k === op.from || k === op.to || side
            const scale = target[k] ? target[k] * m : Math.max(before[k], after[k], 1)
            const a = Math.min(100, (before[k] / scale) * 100), z = Math.min(100, (after[k] / scale) * 100)
            const full = target[k] && after[k] >= target[k] * m - m * 0.5
            return (
              <div key={k} className={`flex flex-col items-center text-center min-w-0 ${moving ? '' : 'opacity-45'}`}>
                <div className={`relative w-14 h-[72px] sm:w-[72px] sm:h-24 rounded-b-2xl sm:rounded-b-3xl rounded-t-md border-2 ${b.border} bg-[var(--bg-card)] overflow-hidden`}>
                  <div className={`absolute bottom-0 inset-x-0 ${b.bar} ${moving ? 'flow-level' : ''}`} style={{ '--a': `${a}%`, '--z': `${z}%`, height: `${z}%` }} />
                  <span className="absolute inset-0 flex items-center justify-center"><span className="w-7 h-7 rounded-full bg-[var(--bg-card)]/85 flex items-center justify-center"><Icon size={14} className={b.text} /></span></span>
                </div>
                <p className={`mt-1.5 text-xs sm:text-sm font-bold ${b.text}`}>{b.name}</p>
                <p className="text-[11px] sm:text-xs text-[var(--text-muted)] tabular-nums sm:whitespace-nowrap leading-snug">
                  {moving ? <>{(Math.max(0, before[k] / m) / 12).toFixed(1)} <ArrowRight size={10} className="inline -mt-px" /> <b className="text-[var(--text-primary)]">{yrs(after[k] / m)}</b></> : <>{yrs(before[k] / m)}<span className="hidden sm:inline"> · no change</span></>}
                </p>
                <p className="text-[10px] sm:text-[11px] text-[var(--text-dim)] tabular-nums sm:whitespace-nowrap leading-snug">
                  {k === op.from ? `gives ${formatINR(gave)}` : k === op.to ? (full ? 'gets it · full' : `gets it · target ${yrs(target[k])}`) : side ? `gives ${formatINR(before[k] - after[k])} · part of the funds sold` : (target[k] ? `target ${yrs(target[k])}` : 'the rest')}
                </p>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

const FLOW_CSS = `
@keyframes flow-coin{0%,18%{offset-distance:0%;opacity:0}22%{opacity:1}62%{opacity:1}68%,100%{offset-distance:100%;opacity:0}}
.flow-coin{offset-distance:0%;opacity:0;animation:flow-coin 4s ease-in-out infinite}
@keyframes flow-dash{to{stroke-dashoffset:-16}}
.flow-dash{animation:flow-dash .8s linear infinite}
@keyframes flow-level{0%,20%{height:var(--a)}68%,100%{height:var(--z)}}
.flow-level{animation:flow-level 4s ease-in-out infinite}
@keyframes flow-t1{0%,19%{opacity:1}20%,100%{opacity:0}}
@keyframes flow-t2{0%,19%{opacity:0}20%,67%{opacity:1}68%,100%{opacity:0}}
@keyframes flow-t3{0%,67%{opacity:0}68%,100%{opacity:1}}
.flow-t1{opacity:0;animation:flow-t1 4s step-end infinite}.flow-t2{opacity:0;animation:flow-t2 4s step-end infinite}.flow-t3{animation:flow-t3 4s step-end infinite}
@keyframes txn-hi{0%,100%{transform:none;filter:none;box-shadow:none}50%{transform:scale(1.015);filter:brightness(1.3);box-shadow:0 0 0 1px rgba(255,255,255,.18),0 6px 18px rgba(0,0,0,.25)}}
.txn-sell,.txn-buy{transition:transform .3s}
.txn-sell{animation:txn-sell 4s ease-in-out infinite}.txn-buy{animation:txn-buy 4s ease-in-out infinite}
@keyframes txn-sell{0%,16%,46%,100%{transform:none;filter:none;box-shadow:none}24%,38%{transform:scale(1.015);filter:brightness(1.3);box-shadow:0 0 0 1px rgba(255,255,255,.18),0 6px 18px rgba(0,0,0,.25)}}
@keyframes txn-buy{0%,44%,76%,100%{transform:none;filter:none;box-shadow:none}52%,68%{transform:scale(1.015);filter:brightness(1.3);box-shadow:0 0 0 1px rgba(255,255,255,.18),0 6px 18px rgba(0,0,0,.25)}}
@keyframes txn-ax{0%,38%,54%,100%{transform:none;opacity:.6}46%{transform:translateX(5px);opacity:1}}
@keyframes txn-ay{0%,38%,54%,100%{transform:none;opacity:.6}46%{transform:translateY(5px);opacity:1}}
.txn-arrow-x{animation:txn-ax 4s ease-in-out infinite}.txn-arrow-y{animation:txn-ay 4s ease-in-out infinite}
@media (prefers-reduced-motion: reduce){.flow-dash{animation:none}.txn-sell,.txn-buy,.txn-arrow-x,.txn-arrow-y{animation:none}.flow-coin{animation:none;opacity:0}.flow-level{animation:none}.flow-t1,.flow-t2{animation:none;opacity:0}.flow-t3{animation:none;opacity:1}}`

function RefillSteps({ plan, operations, goalId, incomePlan, marked, onDone }) {
  const building = plan?.status === 'building' || plan?.status === 'building-wait'
  const [destinations, setDestinations] = useState({})
  // money for Income: into the savings account / sweep-in FD that pays the monthly income, or into a liquid fund
  const cashSources = (incomePlan?.sources || []).filter(s => s.kind === 'cash' && s.ref)
  const [toSavings, setToSavings] = useState(cashSources.length > 0)
  const [marking, setMarking] = useState(false)
  const [error, setError] = useState('')
  const busy = useRef(false)
  // once: a second press (or reopening the window before the data reloads) never sends it again
  const markDone = async () => {
    if (busy.current || marked) return
    busy.current = true
    setMarking(true)
    setError('')
    try {
      const ops = []
      for (const op of operations) {
        if (op.to === 'b1' && toSavings && cashSources.length) for (const part of splitToSources(op.fundedAmount, cashSources)) ops.push({ from: op.from, to: 'b1', amount: part.amount, toRef: part.ref })
        else ops.push({ from: op.from, to: op.to, amount: Math.round(op.fundedAmount) })
      }
      await api.markRefillDone({ goalId, ops })
      onDone?.()
    } catch (e) {
      busy.current = false
      setError(e?.message || 'Could not save. Try again.')
    } finally { setMarking(false) }
  }
  // buy inside the same portfolio, so retirement money stays in the retirement portfolio
  const destinationFor = (op, portfolioId) =>
    destinations[`${op.id}::${portfolioId}`] || destinationCandidates(plan, op.to, portfolioId)[0] || null
  const anyFund = (to) => (to === 'b1' ? 'A liquid fund of your choice' : 'A short or medium-term debt fund of your choice')
  // Income money that goes to the savings account / sweep-in FD that pays the monthly income
  const bank = (op) => op.to === 'b1' && toSavings && cashSources.length > 0
  const liquidShown = operations.some((op) => op.to === 'b1' && op.allocations.some((a) => destinationCandidates(plan, 'b1', a.portfolioId).length))

  return (
    <div className="space-y-4">
      <style>{FLOW_CSS}</style>
      <p className="text-sm text-[var(--text-muted)]">Do these as switches in your broker or fund-house app: sell the units shown, buy the fund shown with the money. Then import your CAS and the jars update on their own.</p>
      {operations.map((op, i) => {
        const from = BUCKET[op.from], to = BUCKET[op.to]
        const before = { ...plan.totals }
        for (const prev of operations.slice(0, i)) {
          if (prev.effect) for (const k of ['b1', 'b2', 'b3']) before[k] += prev.effect[k]
          else { before[prev.from] -= prev.fundedAmount; before[prev.to] += prev.fundedAmount }
        }
        const groups = groupByPortfolio(op.allocations)
        return (
          <div key={op.id} className="rounded-xl border border-[var(--border)] bg-[var(--bg-inset)] p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <span className="w-6 h-6 rounded-full bg-[var(--bg-card)] border border-[var(--border)] text-xs font-bold text-[var(--text-primary)] flex items-center justify-center shrink-0">{i + 1}</span>
                <div className="min-w-0">
                  <p className="text-sm font-bold"><span className={from.text}>{from.name}</span> <span className="text-[var(--text-dim)]">→</span> <span className={to.text}>{to.name}</span></p>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">{REASON[op.reason]}</p>
                </div>
              </div>
              <p className="text-lg font-bold text-[var(--text-primary)] tabular-nums whitespace-nowrap">{formatINR(op.fundedAmount)}</p>
            </div>
            <StepFlow plan={plan} op={op} before={before} />
            {Object.entries(groups).map(([portfolioId, allocations]) => {
              const destKey = `${op.id}::${portfolioId}`
              const candidates = destinationCandidates(plan, op.to, portfolioId)
              const dest = destinationFor(op, portfolioId)
              const total = allocations.reduce((t, a) => t + a.amount, 0)
              return (
                <div key={portfolioId} className="grid gap-2 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:items-stretch">
                  <div className={`rounded-lg border border-[var(--border)] bg-[var(--bg-card)] overflow-hidden border-t-[3px] ${from.border}`}>
                    <p className="px-3 pt-2.5 pb-1.5 text-[11px] font-bold uppercase tracking-wide text-rose-400">Sell · {allocations[0].portfolioName}</p>
                    {allocations.map(a => (
                      <div key={a.key} className="flex justify-between gap-3 px-3 py-2 border-t border-[var(--border-light)]">
                        <div className="min-w-0"><p className="text-sm text-[var(--text-primary)]">{splitFundName(a.fundName || '').main}</p><p className="text-[11px] text-[var(--text-dim)] tabular-nums">{fmtUnits(a.units)} units</p></div>
                        <p className="text-sm font-semibold text-[var(--text-primary)] tabular-nums whitespace-nowrap">≈ {formatINR(a.amount)}</p>
                      </div>
                    ))}
                  </div>
                  <div className="hidden md:flex items-center self-center text-[var(--text-dim)]">→</div>
                  <div className={`rounded-lg border border-[var(--border)] bg-[var(--bg-card)] overflow-hidden border-t-[3px] ${to.border}`}>
                    <p className="px-3 pt-2.5 pb-1.5 text-[11px] font-bold uppercase tracking-wide text-emerald-400">{bank(op) ? 'To your bank' : 'Buy · same portfolio'}</p>
                    <div className="flex justify-between gap-3 px-3 py-2 border-t border-[var(--border-light)]">
                      <div className="min-w-0 flex-1">
                        {op.to === 'b1' && toSavings && cashSources.length ? <p className="text-sm text-[var(--text-primary)]">{cashSources.map(c => c.name).join(' + ')}</p> : candidates.length > 1 ? (
                          <select value={dest?.key || ''} onChange={e => setDestinations(p => ({ ...p, [destKey]: candidates.find(c => c.key === e.target.value) }))}
                            className="w-full text-sm bg-[var(--bg-inset)] border border-[var(--border)] rounded-lg px-2 py-1.5 text-[var(--text-primary)]">
                            {candidates.map(c => <option key={c.key} value={c.key}>{splitFundName(c.fundName || '').main}</option>)}
                          </select>
                        ) : <p className="text-sm text-[var(--text-primary)]">{dest ? splitFundName(dest.fundName || '').main : anyFund(op.to)}</p>}
                        <p className="text-[11px] text-[var(--text-dim)]">{bank(op) ? 'the money from the sale lands in your bank' : dest ? 'with the money from the sale' : `no ${to.name.toLowerCase()} fund in this portfolio yet: pick one there`}</p>
                      </div>
                      <p className="text-sm font-semibold text-[var(--text-primary)] tabular-nums whitespace-nowrap">{formatINR(total)}</p>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )
      })}
      {/* the plan's own warnings, in plain words: what this step can't fix */}
      {(() => {
        const notes = planNotes(plan)
        return notes.length > 0 && (
          <div className="rounded-lg border border-[var(--border-light)] bg-[var(--bg-card)] p-3 space-y-1.5">
            <p className="text-sm font-semibold text-[var(--text-primary)]">Good to know</p>
            {notes.map((n, i) => <p key={`${n.code}-${i}`} className={`text-xs leading-relaxed ${n.type === 'warn' ? 'text-amber-400' : 'text-[var(--text-muted)]'}`}>{n.type === 'warn' ? '⚠ ' : ''}{n.text}</p>)}
          </div>
        )
      })()}
      {operations.some(op => op.to === 'b1') && cashSources.length > 0 && (
        <div className="rounded-lg border border-[var(--border-light)] bg-[var(--bg-card)] p-3 text-sm space-y-1.5">
          <p className="font-semibold text-[var(--text-primary)]">Where does the Income money go?</p>
          <label className="flex items-center gap-2"><input type="radio" checked={toSavings} onChange={() => setToSavings(true)} /> Into {cashSources.map(c => c.name).join(' and ')} (the money from the sale lands in your bank)</label>
          <label className="flex items-center gap-2"><input type="radio" checked={!toSavings} onChange={() => setToSavings(false)} /> {liquidShown ? 'Into the liquid fund in the same portfolio' : 'Into a liquid fund of your choice'}</label>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={marking || marked} onClick={markDone} className="px-3 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white disabled:opacity-60">{marked ? 'Marked done ✓' : marking ? 'Saving…' : 'I did these: mark done'}</button>
        <p className="text-xs text-[var(--text-dim)]">{marked ? 'Saved. ' : ''}{toSavings && operations.some(op => op.to === 'b1') && cashSources.length ? (marked ? 'Your savings balance went up. ' : 'Your savings balance goes up now. ') : ''}Fund sales and buys show after your next CAS import. {building ? 'This step is not asked again this quarter.' : 'This refill is not asked again this year.'}</p>
        {error && <p className="text-xs text-rose-400 w-full">{error}</p>}
      </div>
      <p className="text-[11px] text-[var(--text-dim)]">Sell in units, buy in ₹ (units depend on that day's NAV). Selling may have tax. Not investment advice.</p>
    </div>
  )
}

/* ── This month's income ── */
// With an income plan (Goals → Buckets → where it comes from), this is what pays each month: the app takes the
// savings part itself, an SWP runs in the fund-house app. Without one: what to take out this month, savings first.
function MonthlyWithdrawal({ plan, incomePlan }) {
  const sources = (incomePlan?.sources || []).filter((x) => Number(x.amount) > 0)
  const [amount, setAmount] = useState(String(Math.round(plan.expense.monthlyExpense / 1000) * 1000))
  const result = allocateBucketWithdrawal(plan.byBucket.b1, num(amount, 0))
  const head = (
    <div className="px-4 py-3.5 flex items-center gap-3 border-b border-[var(--border-light)]">
      <span className="w-9 h-9 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0"><Landmark size={17} className="text-emerald-400" /></span>
      <p className="text-sm text-[var(--text-primary)]">{sources.length ? 'Paid by your income plan: nothing else to do.' : 'Take it from the Income bucket only, and send it to your bank.'}</p>
    </div>
  )
  if (sources.length) {
    const total = sources.reduce((t, x) => t + (Number(x.amount) || 0), 0)
    return (
      <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-xl">
        {head}
        <div className="p-4 space-y-2">
          {sources.map((x) => (
            <TxnSide key={x.ref} label={x.kind === 'swp' ? 'SWP · Income' : 'From your bank · Income'} tone={BUCKET.b1} fund={x.name || (x.kind === 'swp' ? 'Liquid fund' : 'Savings account')}
              detail={<><b className="text-[var(--text-primary)] tabular-nums">{formatINR(Math.round(Number(x.amount) || 0))}</b> a month · {x.kind === 'swp' ? 'runs in your fund-house app; your CAS import shows it' : 'the app takes it out on the pay day'}</>} />
          ))}
          <p className="text-xs text-[var(--text-dim)]">{formatINR(Math.round(total))} a month{Math.abs(total - plan.expense.monthlyExpense) > Math.max(1000, plan.expense.monthlyExpense * 0.1) ? ` (your expenses are about ${formatINR(Math.round(plan.expense.monthlyExpense))})` : ''}. Change it on the goal's Buckets tab.</p>
        </div>
      </div>
    )
  }
  return (
    <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-xl">
      <style>{FLOW_CSS}</style>
      {head}
      <div className="p-4 space-y-3">
        <label htmlFor="monthly-amount" className="text-xs text-[var(--text-dim)] flex items-center gap-2">Amount you need this month ₹
          <input id="monthly-amount" type="number" min="0" step="1000" value={amount} onChange={e => setAmount(e.target.value)}
            className="w-32 text-sm font-semibold bg-[var(--bg-inset)] border border-[var(--border)] rounded-lg px-2.5 py-1.5 text-[var(--text-primary)]" />
        </label>
        {result.allocations.map(a => a.fromBank ? (
          <div key={a.key} className="rounded-lg border border-[var(--border-light)] bg-[var(--bg-card)] p-3">
            <TxnSide label="From your bank · Income" tone={BUCKET.b1} fund={a.fundName || 'Savings account'}
              detail={<><b className="text-[var(--text-primary)] tabular-nums">≈ {formatINR(a.amount)}</b> · already in your bank, nothing to sell</>} />
          </div>
        ) : (
          <div key={a.key} className="rounded-lg border border-[var(--border-light)] bg-[var(--bg-card)] p-3">
            <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:items-center md:gap-3">
              <TxnSide step="sell" label="Sell · Income" tone={BUCKET.b1} fund={splitFundName(a.fundName || '').main}
                detail={<><b className="text-[var(--text-primary)] tabular-nums">≈ {formatINR(a.amount)}</b> · <span className="tabular-nums">{fmtUnits(a.units)} units</span></>} />
              <FlowArrow />
              <TxnSide step="buy" label="To your bank" tone={{ border: 'border-[var(--border)]', soft: 'bg-[var(--bg-inset)]', text: 'text-[var(--text-dim)]' }} fund="Your savings account"
                detail={<><b className="text-[var(--text-primary)] tabular-nums">≈ {formatINR(a.amount)}</b> · for this month</>} />
            </div>
          </div>
        ))}
        <p className="text-xs text-[var(--text-dim)]">Set where it comes from each month on the goal's Buckets tab (a savings account the app takes it from, or a liquid fund SWP). Your next CAS import updates the Income jar.</p>
        {result.shortfall > 1 && <p className="text-xs text-rose-400">The Income bucket is short by {formatINR(result.shortfall)}. Refill it first.</p>}
      </div>
    </div>
  )
}


/**
 * The retirement buckets' actions, shown on the Goals page (the separate buckets page is gone):
 * One row on the retirement card: "How it works", plus "Refill now" when this year's refill / build step is due
 * and "Income plan" after retirement. Each opens in a window. Nothing is recorded here: the next CAS import shows the switch.
 */
/** The refill plan for one retirement goal (shared by the goal card, the dashboard and the email snapshot). */
export function computeRetirementPlan({ goal, data, goalAttribution }) {
  if (!goal) return null
  const { mfPortfolios, mfTransactions, assetAllocations, settings, stockPortfolios } = data
  const incomePlan = readIncomePlan(settings, goal.goalId)
  const refillLog = readRefillLog(settings, goal.goalId)
  // SWPs paid since the last CAS import: the refill sees Income as lower by that much (same estimate as the card)
  const b1Pending = (incomePlan?.sources || []).filter(src => src.kind === 'swp').reduce((t, src) => t + swpPending(incomePlan, src, mfTransactions || []) * (Number(src.amount) || 0), 0)
  const yearsLeft = goal.targetDate ? Math.max(0, (new Date(goal.targetDate) - new Date()) / (365.25 * 864e5)) : 0
  // the goal's money is what Money for goals gives it (funds, shares, EPF / PPF / NPS and deposits), as on the Goals page
  return buildBucketRefillPlan({ goal, items: goalAttribution?.[goal.goalId]?.items || [], portfolios: mfPortfolios, stockPortfolios: stockPortfolios || [], assetAllocations,
    targetEquityPct: getRecommendedAllocation('Retirement', yearsLeft).equity, lastBucketMoveDate: lastBucketMove(mfTransactions, goal),
    refillLog, b1Pending })
}

/** ₹ of savings, FDs and debt funds that no goal needs (EPF / PPF left where they earn the most): for the first retired
 *  goal, it can go to Growth too. 0 for every other goal. */
export function useFreeSafe(goal) {
  const pool = useGoalPool()
  const { goalList } = useData()
  return useMemo(() => {
    const now = new Date(), first = (goalList || []).filter((g) => g.goalType === 'Retirement' && g.isActive !== false && new Date(g.targetDate) <= now).sort((a, b) => new Date(a.targetDate) - new Date(b.targetDate))[0]
    if (!first || first.goalId !== goal?.goalId) return 0
    return (pool?.extraItems || []).filter((x) => !x.opened && x.eq < 0.2).reduce((t, x) => t + x.value, 0)
  }, [pool, goalList, goal?.goalId])
}

/** Which part of every investment Money for goals gives each goal: the same as the Goals page (utils/goalsCompute.js). */
export function useGoalAttribution() {
  const d = useData()
  const pool = useGoalPool()
  const { goalList, mfHoldings, mfPortfolios, mfTransactions, stockHoldings, otherInvList, assetAllocations, settings } = d
  return useMemo(() => poolAttribution({ goalList, mfHoldings, mfPortfolios, mfTransactions, stockHoldings, otherInvList, assetAllocations, settings }, pool),
    [goalList, mfHoldings, mfPortfolios, mfTransactions, stockHoldings, otherInvList, assetAllocations, settings, pool])
}

/** Something to do on the retirement buckets now: a refill or this quarter's step, or Income short with growth down. */
export function bucketDue(plan) {
  const noPlan = !plan || plan.noExpenses || plan.status === 'not-started'
  return !noPlan && ((plan.operations.length > 0 && plan.status !== 'not-due' && plan.status !== 'step-done') || !!refillBlock(plan))
}

/** The retirement goals (of the plan's goals) with something to do now: counted in "Action needed" on laptop and phone. */
export function useRetirementDueIds(plans) {
  const data = useData()
  const goalAttribution = useGoalAttribution()
  const { mfPortfolios, mfTransactions, assetAllocations, settings, stockPortfolios } = data
  return useMemo(() => (plans || []).filter((p) => p?.goal?.goalType === 'Retirement' && p.goal.isActive !== false)
    .filter((p) => bucketDue(computeRetirementPlan({ goal: p.goal, data, goalAttribution }))).map((p) => p.goal.goalId),
  [plans, goalAttribution, mfPortfolios, mfTransactions, assetAllocations, settings, stockPortfolios]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** Is a bucket refill due for this retirement goal? (the same check RetirementActions uses for its alert row) */
export function useRetirementDue(goal) {
  const data = useData()
  const goalAttribution = useGoalAttribution()
  const { mfPortfolios, mfTransactions, assetAllocations, settings, stockPortfolios } = data
  return useMemo(() => {
    if (!goal || goal.goalType !== 'Retirement') return false
    return bucketDue(computeRetirementPlan({ goal, data, goalAttribution }))
  }, [goal, mfPortfolios, mfTransactions, assetAllocations, goalAttribution, settings, stockPortfolios]) // eslint-disable-line react-hooks/exhaustive-deps
}

export function RetirementActions({ goal, slot = 'alert', fallback, onOpenChange, n }) {
  const data = useData()
  const { mfPortfolios, mfTransactions, assetAllocations, settings, stockPortfolios } = data
  const incomePlan = goal ? readIncomePlan(settings, goal.goalId) : null
  const [open, setOpen] = useState(null) // 'refill' | 'income' | 'how'
  // the parent may keep this mounted while a window is open (the goal page's card, after Mark done)
  useEffect(() => { if (onOpenChange) onOpenChange(!!open) }, [open, onOpenChange])
  const [snap, setSnap] = useState(null) // the refill as it was when its window opened: a reload doesn't change it
  const [marked, setMarked] = useState('') // the refill marked done in this session (until the reload shows it)
  const goalAttribution = useGoalAttribution()
  const plan = useMemo(() => computeRetirementPlan({ goal, data, goalAttribution }),
    [goal, mfPortfolios, mfTransactions, assetAllocations, goalAttribution, settings, stockPortfolios]) // eslint-disable-line react-hooks/exhaustive-deps
  const noPlan = !plan || plan.noExpenses || plan.status === 'not-started'
  const ops = noPlan ? [] : plan.operations
  const opsKey = ops.map(op => `${op.id}:${Math.round(op.fundedAmount || 0)}`).join('|')
  const showRefill = !noPlan && ops.length > 0 && plan.status !== 'not-due' && plan.status !== 'step-done'
  const building = !noPlan && (plan.status === 'building' || plan.status === 'building-wait')
  const doneHere = !!marked && marked === opsKey
  const block = noPlan ? null : refillBlock(plan)
  const showIncome = !noPlan && plan.schedule.retired && plan.totals.b1 > 1
  // what the income plan really pays a month (Goals → Buckets → where it comes from), else the expenses
  const payMonthly = (incomePlan?.sources || []).reduce((t, x) => t + (Number(x.amount) || 0), 0)
  const refillTotal = ops.reduce((t, op) => t + (op.fundedAmount || 0), 0)
  const monthly = plan?.expense?.monthlyExpense || 0
  const rent = goal?.retPay?.inc || 0   // what comes in by itself: savings pay only the rest
  const openRefill = () => { setSnap({ plan, ops, key: opsKey }); setOpen('refill') }
  const onMarked = () => {
    setMarked(snap?.key || opsKey)
    // the RefillLog and the savings balance changed on the server: read them again (the row then goes away)
    Promise.resolve().then(() => Promise.all([data.refreshSettings?.(), data.refreshData?.(true)])).catch(() => {})
  }
  // all the money in FDs and savings, Growth empty: the extra can go to equity a little every month (a choice)
  const freeSafe = useFreeSafe(goal)
  const grow = noPlan || showRefill || block ? null : growthStep(plan, freeSafe)
  // a short line on the retirement card; the full steps open in a window (like the Withdraw plan)
  if (slot === 'alert' && !showRefill && !block && !grow && !open) return null
  if (slot === 'chip' && !(showRefill && !doneHere) && !open) return null
  if ((slot === 'stat' || slot === 'cell') && !showIncome) return fallback || null
  return (
    <>
      {/* link rows like the card's other rows; the refill row shows only when a refill is due, and draws the eye */}
      {slot === 'pills' && <>
        <button type="button" className="g2-pill" onClick={() => setOpen('how')}><CircleHelp size={14} /> How buckets work</button>
      </>}
      {slot === 'chip' && showRefill && !doneHere && (
        <button type="button" className="g2-jump" onClick={openRefill}>🌴 {goal.goalName}: {building ? 'bucket step' : 'refill due'} {formatINR(Math.round(refillTotal))} ›</button>
      )}
      {slot === 'cell' && showIncome && (
        <button type="button" className="gl-sc gl-sc-btn" onClick={() => setOpen('income')}><span>Monthly income</span><b>{formatINR(Math.round(payMonthly > 0 ? payMonthly : monthly))}</b><small>{rent > 0 ? `+ ${formatINR(rent)} rent or pension ›` : payMonthly > 0 ? `from ${(incomePlan.sources || []).map((x) => x.name).filter(Boolean).join(' + ') || 'your income plan'} ›` : 'from Income · this month ›'}</small></button>
      )}
      {slot === 'stat' && showIncome && (
        <button type="button" className="inc" onClick={() => setOpen('income')}><span>Monthly income</span><b>{formatINR(Math.round(payMonthly > 0 ? payMonthly : monthly))}</b><small>{rent > 0 ? `+ ${formatINR(rent)} rent or pension ›` : payMonthly > 0 ? `from ${(incomePlan.sources || []).map((x) => x.name).filter(Boolean).join(' + ') || 'your income plan'} ›` : 'from Income · this month ›'}</small></button>
      )}
      {slot === 'alert' && showRefill && !doneHere && (
        <button type="button" className="g2-lrow due" onClick={openRefill}>
          <span className={n != null ? 'g2-lrn' : undefined}>{n != null ? <i className="g2-num">{n}</i> : <i className="g2-dot" />}<span>{building ? `This quarter's bucket step · ${formatINR(Math.round(refillTotal))}` : `Refill plan · ${formatINR(Math.round(refillTotal))} due`}<small>{ops.map(op => `${BUCKET[op.from].name} → ${BUCKET[op.to].name}`).join(' · ')}</small></span></span><em>{building ? 'See the step ›' : 'Refill now ›'}</em>
        </button>
      )}
      {slot === 'alert' && showRefill && doneHere && (
        <div className="g2-lrow"><span><CheckCircle2 size={14} className="inline -mt-0.5 text-emerald-400" /> Refill marked done<small>The jars update after your next CAS import.</small></span></div>
      )}
      {slot === 'alert' && block && (
        <div className="g2-lrow due">{n != null && !(showRefill && !doneHere)
          ? <span className="g2-lrn"><i className="g2-num">{n}</i><span>{block.title}<small>{block.text}</small></span></span>
          : <span><AlertTriangle size={14} className="inline -mt-0.5 text-amber-400" /> {block.title}<small>{block.text}</small></span>}</div>
      )}
      {slot === 'alert' && grow && (() => { const w = growthWords(grow); return (
        <div className="g2-lrow"><span><TrendingUp size={14} className="inline -mt-0.5 text-emerald-400" /> Optional: {w.title.charAt(0).toLowerCase() + w.title.slice(1)}<small>{w.text}</small></span></div>
      ) })()}
      {open === 'how' && createPortal(<Modal open onClose={() => setOpen(null)} title="How the 3 buckets work" maxWidth="max-w-2xl" maxHeight="max-h-[90vh]"><BucketHowItWorks /></Modal>, document.body)}
      {(open === 'refill' || open === 'income') && createPortal(<Modal open onClose={() => setOpen(null)} title={open === 'refill' ? (snap?.plan?.status === 'building' ? 'This quarter\'s bucket step' : 'Refill the buckets') : "This month's income"} wide maxWidth="max-w-5xl" maxHeight="max-h-[90vh]">
        <div className="space-y-3">
      {open === 'refill' && snap && (
        <RefillSteps key={goal.goalId} plan={snap.plan} operations={snap.ops} goalId={goal.goalId} incomePlan={incomePlan} marked={marked === snap.key} onDone={onMarked} />
      )}
      {open === 'income' && (
        <MonthlyWithdrawal key={`w-${goal.goalId}`} plan={plan} incomePlan={incomePlan} />
      )}
        </div>
      </Modal>, document.body)}
    </>
  )
}

/** "How the 3 buckets work" in a window (used by the retirement card on the Goals page). */
export function BucketHelpLink({ className = '' }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-400 hover:text-emerald-300 bg-[var(--bg-card)] border border-[var(--border)] rounded-lg transition-colors ${className}`}>
        <CircleHelp size={14} /> How it works
      </button>
      {open && createPortal(<Modal open onClose={() => setOpen(false)} title="How the 3 buckets work" maxWidth="max-w-2xl" maxHeight="max-h-[90vh]"><BucketHowItWorks /></Modal>, document.body)}
    </>
  )
}

/** The buckets now live in the retirement card on the Goals page; old links land there. */
export default function RetirementBucketsPage() { return <Navigate to="/goals" replace /> }
