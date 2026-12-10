// The Goals page (one page): the summary card → To do (quiet lines that open in place) → the goals on a one-row
// timeline (nearest first) → a compact card per goal in the same order, 2 per row.
// Numbers come from the goals pool (Money for goals), buildGoalPlan (pool mode), familyPlan and goalTodo.
import { goalStatus, goalIcon, monthsPast, agoText } from '../../utils/goalStatus'
import WithdrawPanel from './WithdrawPanel'
import { useState, useRef, useLayoutEffect, useEffect, createContext, useContext } from 'react'
import { formatINR, splitFundName } from '../../data/familyData'
import Modal from '../../components/Modal'
import { List, Layers, Pencil, ChevronRight, ChevronDown, Wallet, Flag, Target, Repeat, Scale, PiggyBank, ArrowLeftRight, TrendingUp } from 'lucide-react'
import PageSummary from '../../components/PageSummary'
import { createPortal } from 'react-dom'
import { RetirementActions } from './RetirementBucketsPage'
import { bucketCheck, lastsYears, bucketReminders } from '../../utils/bucketCheck'
import { readIncomePlan, readIncomeLog, readRefillLog, incomeStatus, defaultIncomePlan, lastRefill } from '../../utils/incomePlan'
import { useData } from '../../context/DataContext'
import * as api from '../../services/api'
import { classifyRetirementHolding, getRetirementExpenseBasis } from '../../utils/retirementBuckets'
import { outsideSales } from '../../utils/goalOutsideSales'
import { roadGrid, lockedShare, partsOf, BIG_MOVE } from '../../utils/familyRoad'

const L = (v) => formatINR(Math.round(v || 0))
const U = (n) => Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
const fname = (h) => (h ? splitFundName(h.fundName || h.schemeName || '').main : 'a fund')
const icon = goalIcon
const yearOf = (g) => new Date(g.targetDate).getFullYear()
const monthYear = (g) => new Date(g.targetDate).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
const isGold = (h) => /gold|silver/i.test(`${h?.category || ''} ${h?.fundName || ''} ${h?.investmentType || ''} ${h?.investmentCategory || ''}`)

/** equity / debt / gold of a goal's money (gold shown on its own, never as "safe") */
function mixOf(items) {
  let e = 0, d = 0, gd = 0
  for (const it of items || []) { if (isGold(it.holding)) gd += it.value; else { e += it.value * (it.eq || 0); d += it.value * (1 - (it.eq || 0)) } }
  const t = e + d + gd
  return t > 0 ? { e: Math.round((e / t) * 100), g: Math.round((gd / t) * 100), d: 100 - Math.round((e / t) * 100) - Math.round((gd / t) * 100) } : null
}

/** equity / debt: now vs target, one calm line of text */
function Mix({ m, plan, note, soft }) {
  if (!m) return null
  const e = m.e + (m.g || 0)
  const off = plan == null ? null : e - plan
  // only a quiet tick when it is close; nothing when it is off (a near goal that is off gets its own step)
  const mark = off != null && Math.abs(off) <= 10 ? ['ok', '✓ On target'] : null
  return (
    <div className="g2-mx2">
      <span className="k">Mix</span>
      <span>{m.g > 0 ? 'Equity + gold' : 'Equity'} <b>{e}%</b>{plan != null && <small> · target {plan}%</small>}</span>
      <span className="sep" />
      <span>Debt <b>{m.d}%</b>{plan != null && <small> · target {Math.max(0, 100 - plan)}%</small>}</span>
      {mark && <em className={mark[0]}>{mark[1]}</em>}
      {note && <small className="g2-mxn">{note}</small>}
    </div>
  )
}
function Ring({ pct, cls }) {
  const r = 25, c = 2 * Math.PI * r, len = (Math.min(100, pct) / 100) * c
  return <div className={`g2-ring ${cls}`}><svg width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r={r} fill="none" stroke="var(--bg-inset)" strokeWidth="6" /><circle cx="32" cy="32" r={r} fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${len} ${c}`} transform="rotate(-90 32 32)" /></svg><span><b>{pct}%</b><small>funded</small></span></div>
}

/** The winding road behind the goal cards (wide screens): a smooth curve through each year circle. */
function useCurve(dep) {
  const ref = useRef(null)
  const [d, setD] = useState('')
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const draw = () => {
      if (window.innerWidth < 900) { setD(''); return }
      const box = el.getBoundingClientRect()
      // nodes in page order: the Today pin, or a year circle (in) and the bottom of its cards (out)
      const segs = []
      for (const n of el.children) {
        if (n.classList.contains('g2-now')) { const r = n.getBoundingClientRect(); const x = r.left + r.width / 2 - box.left; segs.push([x, r.top - box.top], [x, r.bottom - box.top]) }
        else if (n.querySelector?.('.g2-yr')) {
          const c = n.querySelector('.g2-yr').getBoundingClientRect(), g = n.querySelector('.g2-grp').getBoundingClientRect()
          const x = c.left + c.width / 2 - box.left
          segs.push([x, c.top + c.height / 2 - box.top], [x, g.bottom - box.top])
        }
      }
      if (!segs.length) { setD(''); return }
      const cx = box.width / 2
      let path = `M${cx},0`, last = [cx, 0]
      const curve = ([x2, y2]) => { const [x1, y1] = last, m = (y2 - y1) / 2; path += ` C${x1},${y1 + m} ${x2},${y2 - m} ${x2},${y2}`; last = [x2, y2] }
      for (let i = 0; i < segs.length; i += 2) { curve(segs[i]); path += ` L${segs[i + 1][0]},${segs[i + 1][1]}`; last = segs[i + 1] }
      curve([cx, box.height])
      setD(path)
    }
    draw()
    const ro = new ResizeObserver(draw); ro.observe(el)
    window.addEventListener('resize', draw)
    return () => { ro.disconnect(); window.removeEventListener('resize', draw) }
  }, [dep])
  return [ref, d]
}

let incomeApplied = false // once per app session: take this month's income from savings if the daily job hasn't yet
function useApplyIncomeOnce() {
  const { settings } = useData()
  const has = !!settings && Object.keys(settings).some((k) => k.startsWith('IncomePlan:'))
  useEffect(() => {
    if (!has || incomeApplied) return
    incomeApplied = true
    api.applyIncome().catch(() => { incomeApplied = false })
  }, [has])
}

// money set aside for goals whose date has come (utils/goalSetAside.js), per goal: { was, now, goneShare, date }
export const AsideCtx = createContext({})

export default function GoalsHome({ actions, plan, todo, pool, plans, closed = [], mfHoldings, mfPortfolios, ctx, onMoney }) {
  useApplyIncomeOnce()
  const { mt, navigate, pname, closeGoal } = ctx
  const steps = todo.steps.filter((x) => x.t === 'cash' || x.t === 'switch' || x.t === 'protect' || x.t === 'warn')
  const shortStep = todo.steps.find((x) => x.t === 'short')
  const readyOf = Object.fromEntries(todo.steps.filter((x) => x.t === 'ready').map((x) => [x.goal.goalId, x]))
  const live = plans
  const has = live.reduce((t, p) => t + p.has, 0), need = live.reduce((t, p) => t + (p.state === 'due' ? p.has : p.need), 0)
  const amounts = live.reduce((t, p) => t + p.target, 0)
  const short = live.filter((p) => p.state === 'short').reduce((t, p) => t - p.gap, 0)
  const fam = plan.family
  const famMix = fam && fam.P > 0 ? { e: Math.round(fam.haveEq), d: 100 - Math.round(fam.haveEq), g: 0 } : null
  const extra = pool.extra || 0, extraEq = extra > 0 ? Math.round(((pool.extraEq || 0) / extra) * 100) : 0
  const groups = [...new Set(live.map((p) => yearOf(p.goal)))].sort((a, b) => a - b).map((y) => { const ps = live.filter((p) => yearOf(p.goal) === y); return { y, ps, past: ps.every((p) => p.years <= 0) } })

  if (!live.length) return <EmptyGoals navigate={navigate} actions={actions} />
  const shortN = live.filter((p) => goalStatus(p).tone === 'warn').length
  // equity + gold against the plan, as the goal cards' mix line counts it
  const mixEq = famMix ? famMix.e + (famMix.g || 0) : 0, mixPlan = fam && fam.P > 0 ? Math.round(fam.needEq) : null

  return (
    <AsideCtx.Provider value={pool?.aside || {}}><div className="g2">
      <style>{GOALS_HOME_CSS}</style>

      {/* what waits on a goal card (date reached, retirement actions) on the left, the page's buttons on the right */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="g2-onc">
          {Object.values(readyOf).map((r) => <button key={r.goal.goalId} type="button" className="g2-jump" onClick={() => document.getElementById(`goal-${r.goal.goalId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>{icon(r.goal)} {mt(r.goal.goalName)}: date reached ›</button>)}
          {live.filter((p) => p.isRet).map((p) => <RetirementActions key={p.goal.goalId} goal={p.goal} slot="chip" />)}
        </div>
        <div className="g2-acts2">{actions}</div>
      </div>

      {/* 1. All goals together on one slim line */}
      <GoalsStrip cells={[
        { label: 'Set aside for goals', value: L(has), note: short > 1000 ? `of ${L(need)} needed today` : 'all they need today' },
        { label: 'Gap', value: short > 1000 ? `${L(short)} short` : 'On track', note: short > 1000 ? 'see Close the gap' : 'nothing to add', tone: short > 1000 ? 'warn' : 'ok' },
        { label: 'SIPs a month', value: L(todo.runningSip), note: todo.runningContrib > 0 ? `+ ${L(todo.runningContrib)} into EPF / PPF / NPS` : 'all portfolios' },
        famMix && { label: famMix.g > 0 ? 'Equity + gold / debt' : 'Equity / debt', value: `${mixEq}% / ${famMix.d}%`,
          note: mixPlan != null ? `plan ${mixPlan}% / ${Math.max(0, 100 - mixPlan)}%` : undefined, tone: fam?.status === 'steps' ? 'warn' : '' },
        extra > 1000 && { label: 'Free money', value: L(extra), note: `${extraEq}% equity · not needed yet` },
      ]} />

      {/* 2. This month, for all goals: one list (the money is shared, so every move is for all goals together) */}
      <ThisMonth steps={steps} shortStep={shortStep} readyOf={readyOf} live={live} fam={fam} mt={mt} pname={pname} closeGoal={closeGoal} navigate={navigate} />

      {/* 3. One row per goal, nearest first: a click opens it */}
      <GoalsTable rows={groups.flatMap((x) => x.ps)} mt={mt} navigate={navigate} shortN={shortN} />

      {/* 4. The road for all goals, year by year */}
      <GoalRoad plans={live} fam={fam} mt={mt} onOpen={(g) => navigate(`/goals/plan/${encodeURIComponent(g.goalId)}`)} />
      {closed.length > 0 && (
        <div className="g2-card">
          <div className="g2-lbl"><span>Completed goals</span><span>{closed.length}</span></div>
          {closed.map((g) => { const nm = String(g.notes || ''); const used = /withdrawn/i.test(nm); const when = (nm.match(/(?:Withdrawn|Not needed) on ([0-9/.-]+)/i) || [])[1]; const usedAmt = (nm.match(/used (₹[\d,]+)/) || [])[1]; return (
            <div key={g.goalId} className="g2-done"><span className={`g2-flag ${used ? 'ok' : ''}`}>{used ? '✓' : '–'}</span>
              <div><b>{icon(g)} {mt(g.goalName)}</b><small>{used ? (usedAmt ? `Completed · used ${usedAmt}` : 'Completed · money used') : 'Closed · not needed'}{when ? ` · ${when}` : ''}</small></div>
              <span className="g2-v">{L(g.targetAmount)}</span></div>) })}
        </div>
      )}
      <p className="g2-hint" style={{ textAlign: 'center' }}>Steps come from your own funds, each goal's timeline and the app's glide path. Not investment advice.</p>
    </div></AsideCtx.Provider>
  )
}

const ageNow = (g) => {
  const d = g?.dob ? new Date(g.dob) : null
  if (d && !isNaN(d)) return Math.floor((Date.now() - d.getTime()) / (365.25 * 864e5))
  const ra = Number(g?.retirementAge), ty = new Date(g?.targetDate).getFullYear()
  return ra > 0 && ty ? ra + (new Date().getFullYear() - ty) : null
}
const JC = { inc: '#38bdf8', stb: '#fbbf24', gro: '#34d399' }
function JarSvg({ c, f }) {
  const y = 66 - Math.max(4, Math.min(1, f || 0) * 52)
  return <svg width="46" height="60" viewBox="0 0 54 70" aria-hidden="true"><rect x="15" y="2" width="24" height="7" rx="3" fill={c} /><path d="M12 12Q8 12 8 18L8 60Q8 66 14 66L40 66Q46 66 46 60L46 18Q46 12 42 12Z" fill="none" stroke={c} strokeWidth="2.4" /><rect x="10" y={y} width="34" height={64 - y} rx="4" fill={c} opacity=".55" /></svg>
}
/** Which jar an investment sits in today: savings, sweep-in FD, liquid funds → Income; regular FDs, other debt, hybrid, EPF / PPF / NPS → Stability; equity & gold → Growth */
const LOCK_RE = /\b(epf|ppf|nps|vpf)\b|provident|pension|superannuation/i
/** EPF / PPF / NPS and similar: money you can't move today; it comes out only by its own rules (EPF at retirement or later, PPF at maturity). */
const isLocked = (it) => it.kind === 'other' && LOCK_RE.test(`${it.holding?.investmentType || ''} ${it.holding?.investmentName || ''}`)
const JAR = { b1: 'inc', b2: 'stb', b3: 'gro' }
const jarOf = (it, allocMap) => {
  if (isLocked(it)) return 'stb' // never Income: it is not in your hand until you withdraw it
  if (isGold(it.holding)) return 'gro'
  // mutual funds: the same rule as the refill plan. Liquid / short debt → Income; balanced advantage, multi-asset,
  // conservative / equity-savings hybrids and debt (30–70% equity) → Stability; equity, aggressive hybrid (70%+) → Growth
  if (it.kind === 'mf') {
    const c = classifyRetirementHolding(it.holding, allocMap?.[it.holding?.schemeCode || it.holding?.fundCode])
    return JAR[c.bucket] || ((it.eq || 0) >= 0.7 ? 'gro' : 'stb')
  }
  if ((it.eq || 0) >= 0.65) return 'gro'
  const t = `${it.holding?.investmentType || ''} ${it.holding?.investmentCategory || ''}`
  if (/sweep|cash|savings/i.test(t)) return 'inc' // money you can draw every month
  return 'stb' // regular FDs, bonds, other debt: safe money that refills Income when it matures
}
function BucketGaps({ tgt, sum, lockedSum, monthly, age, inflation }) {
  const { steps, warn, info } = bucketCheck({ tgt, inc: sum('inc'), stb: sum('stb'), gro: sum('gro'), locked: lockedSum, monthly })
  const total = sum('inc') + sum('stb') + sum('gro')
  const yrs = lastsYears(total, monthly, inflation)
  const lastsLow = age && age + yrs < 85
  const what = 'What to do: spend a little less each month, add some income (part-time work, rent), keep EPF / PPF / NPS as the last backup, and talk to a fee-only adviser.'
  return (
    <div className="g2-hint">
      {!steps.length && !warn.length && !info.length && <div>✓ Every jar is on plan.</div>}
      {info.map((t, i) => <div key={`i${i}`}>{t}</div>)}
      {steps.map((t, i) => <div key={`s${i}`}>→ {t}</div>)}
      {warn.map((t, i) => <div key={`w${i}`} style={{ color: '#fbbf24' }}>⚠ {t}</div>)}
      {monthly > 0 && <div style={lastsLow ? { color: '#fbbf24' } : null}>{lastsLow ? '⚠ ' : ''}At {L(monthly)} a month (rising with inflation), your money lasts {yrs >= 60 ? '60+ years' : `about ${yrs} years`}{age ? `, until about age ${age + yrs}` : ''}. Assumes about 8% a year average return.</div>}
      {(warn.length > 0 || lastsLow) && <div style={{ color: '#fbbf24' }}>{what}</div>}
    </div>
  )
}
const KIND = { cash: 'taken by the app on the pay day', swp: 'monthly SWP · the CAS import updates it' }
/** Retired: "₹30,000 a month · paid from HDFC savings". Edit in place: sources (fixed amounts), pay day. */
function IncomePlanBox({ plan, status, options, monthly, onSave, payFund }) {
  const [edit, setEdit] = useState(null)
  const [saving, setSaving] = useState(false)
  const start = () => setEdit(JSON.parse(JSON.stringify(plan || defaultIncomePlan(options, monthly))))
  const save = async () => { setSaving(true); try { await onSave({ ...edit, sources: edit.sources.filter((s) => s.ref && Number(s.amount) > 0) }); setEdit(null) } finally { setSaving(false) } }
  const setSrc = (i, patch) => setEdit((e) => ({ ...e, sources: e.sources.map((s, j) => (j === i ? { ...s, ...patch } : s)) }))
  if (edit) return (
    <div className="g2-pay" style={{ display: 'block' }}>
      <b>Monthly income · where it comes from</b>
      {edit.sources.map((s, i) => (
        <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
          <select value={s.ref} onChange={(e) => { const o = options.find((x) => x.ref === e.target.value); setSrc(i, { ref: o?.ref || '', kind: o?.kind || 'cash', name: o?.name || '' }) }} style={{ flex: '1 1 220px', background: 'var(--bg-inset)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 8px', color: 'var(--text-primary)' }}>
            <option value="">Pick a savings account or liquid fund…</option>
            {options.map((o) => <option key={o.ref} value={o.ref}>{o.name} · {o.kind === 'cash' ? 'savings / sweep-in FD' : 'liquid fund (SWP)'} · {L(o.value)}{o.share != null && o.share < 0.995 ? ` · only ${Math.round(o.share * 100)}% for this goal` : ''}</option>)}
          </select>
          <input type="number" min="0" step="1000" value={s.amount} onChange={(e) => setSrc(i, { amount: Number(e.target.value) || 0 })} style={{ width: 120, background: 'var(--bg-inset)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 8px', color: 'var(--text-primary)' }} aria-label="Amount a month" />
          <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>a month</span>
          {edit.sources.length > 1 && <button type="button" className="g2-link" onClick={() => setEdit((e) => ({ ...e, sources: e.sources.filter((_, j) => j !== i) }))}>Remove</button>}
        </div>
      ))}
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 10, flexWrap: 'wrap', fontSize: 12 }}>
        <button type="button" className="g2-link" onClick={() => setEdit((e) => ({ ...e, sources: [...e.sources, { kind: 'cash', ref: '', name: '', amount: 0 }] }))}>+ Add another source</button>
        <label>Pay day <select value={edit.day || 1} onChange={(e) => setEdit((x) => ({ ...x, day: Number(e.target.value) }))} style={{ background: 'var(--bg-inset)', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--text-primary)' }}>{Array.from({ length: 28 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}</select> of each month</label>
        <span style={{ color: 'var(--text-dim)' }}>Total {L(edit.sources.reduce((t, s) => t + (Number(s.amount) || 0), 0))} a month (expenses about {L(monthly)})</span>
      </div>
      <p style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 8 }}>Savings and sweep-in FD: the app takes the amount out on the pay day, even when the app is closed. Liquid fund: set up the SWP in your fund-house app; the CAS import shows the real sale. Regular FDs refill Income when they mature.</p>
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <button type="button" className="g2-pill" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save'}</button>
        <button type="button" className="g2-link" onClick={() => setEdit(null)}>Cancel</button>
      </div>
    </div>
  )
  if (!plan?.sources?.length) return (
    <div className="g2-pay"><b>{L(monthly)} every month</b><span>{options.length ? <>Set where it comes from: a savings account (the app takes it out each month) or a liquid fund SWP{payFund ? <> like <b>{payFund}</b></> : ''}. <a className="g2-link" onClick={start}>Set up ›</a></> : 'Keep 2 years of expenses in a savings account, sweep-in FD or liquid fund (the Income jar), then set where it comes from.'}</span></div>
  )
  return (
    <div className="g2-pay" style={{ display: 'block' }}>
      <b>{L(status?.payMonthly || 0)} every month</b> <a className="g2-link" style={{ fontSize: 12, marginLeft: 6 }} onClick={start}>Edit</a>
      {(status?.rows || []).map((r, i) => (
        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, marginTop: 6 }}>
          <span>{r.name}{r.missing ? ' (removed)' : ''} · {L(r.amount)} · <span style={{ color: 'var(--text-dim)' }}>{KIND[r.kind]}</span></span>
          <span style={{ whiteSpace: 'nowrap' }}>{r.estimated ? 'about ' : ''}{L(r.value)} · {r.months >= 99 ? '' : `${Math.floor(r.months)} months`}</span>
        </div>
      ))}
      {(status?.reserves || []).length > 0 && <div style={{ fontSize: 12, marginTop: 6, color: 'var(--text-dim)' }}>Reserve in Income: {status.reserves.map((r) => `${r.name} ${L(r.value)}`).join(' · ')}</div>}
      {(status?.rows || []).some((r) => r.estimated) && <div style={{ fontSize: 11, marginTop: 6, color: 'var(--text-dim)' }}>“about”: SWPs since your last CAS import are taken off as an estimate; the next import shows the real balance.</div>}
      {[...(status?.steps || []).map((t) => ['→ ', t, null]), ...(status?.warn || []).map((t) => ['⚠ ', t, '#fbbf24']), ...(status?.info || []).map((t) => ['', t, 'var(--text-dim)'])].map(([pre, t, c], i) => <div key={`m${i}`} style={{ fontSize: 12, marginTop: 6, color: c || undefined }}>{pre}{t}</div>)}
    </div>
  )
}

/** What can pay the monthly income: savings / sweep-in FD entries and liquid funds in the Income jar. */
const shareOf = (it) => { const full = Number(it.holding?.currentValue) || 0; return full > 0 ? Math.min(1, it.value / full) : null }
const incomeOptions = (incItems, mt) => incItems.map((it) => it.kind === 'mf'
  ? { kind: 'swp', ref: it.key, name: fname(it.holding), value: it.value, share: shareOf(it) }
  : { kind: 'cash', ref: it.holding?.investmentId, name: mt(it.holding?.investmentName || it.holding?.investmentType || 'Savings'), value: it.value, share: shareOf(it) })
  .filter((o) => o.ref)

export function Buckets({ p, items, retired, mt, pname, onOpen }) {
  const { settings, updateSettings, mfTransactions, assetAllocations } = useData()
  const allocMap = Object.fromEntries((assetAllocations || []).filter((a) => a.assetAllocation).map((a) => [a.fundCode, a.assetAllocation]))
  const stop = (p.road || []).find((r) => r.k === 'bucket') || (p.road || []).find((r) => r.k === 'goal') || (p.road || []).find((r) => r.k === 'spend')
  const b = stop?.bucket
  const tgt = b?.monthly ? { inc: b.income, stb: b.stability, gro: Math.max(0, p.target - b.income - b.stability) } : null
  const hold = { inc: [], stb: [], gro: [] }
  const locked = items.filter(isLocked)
  for (const it of items) hold[jarOf(it, allocMap)].push(it)
  // Monthly income plan (retired): where the money comes from, and SWPs estimated until the next CAS import
  const gid = p.goal.goalId
  const iplan = readIncomePlan(settings, gid)
  const options = incomeOptions(hold.inc, mt)
  const ist = retired && b?.monthly ? incomeStatus({ plan: iplan, options, log: readIncomeLog(settings, gid), transactions: mfTransactions || [], monthly: b.monthly }) : null
  const estCut = ist ? ist.rows.reduce((t, r) => t + (r.estimated ? r.pending * r.amount : 0), 0) : 0
  const sum = (k) => hold[k].reduce((t, it) => t + it.value, 0) - (k === 'inc' ? estCut : 0)
  const age = ageNow(p.goal), retAge = age != null ? age - Math.max(0, new Date().getFullYear() - yearOf(p.goal)) : null
  const reminders = retired || p.bucketMode ? bucketReminders({ items, age, retAge }) : []
  const refilled = lastRefill(readRefillLog(settings, gid))
  const saveIncome = async (plan) => {
    await updateSettings({ [`IncomePlan:${gid}`]: JSON.stringify(plan) })
    try { await api.applyIncome() } catch { /* the daily job will run it */ }
  }
  const live = (retired || p.bucketMode) && tgt
  const free = live ? Math.max(0, sum('inc') - tgt.inc) : 0
  const shown = (k) => (k === 'inc' && live ? Math.min(sum('inc'), tgt.inc) : sum(k))
  const tot = sum('inc') + sum('stb') + sum('gro') || 1
  const name = (it) => (it.kind === 'mf' ? fname(it.holding) : it.kind === 'stock' ? (it.holding?.companyName || it.holding?.symbol || it.holding?.stockName || 'Shares') : `${isLocked(it) ? '🔒 ' : ''}${mt(it.holding?.investmentName || it.holding?.investmentType || 'Investment')}`)
  const payFund = [...hold.inc].filter((it) => it.kind === 'mf').sort((a, c) => c.value - a.value)[0]
  const jar = (k, label, sub) => (
    <div className={`g2-jar ${k}`}>
      <div className="g2-jh"><JarSvg c={JC[k]} f={retired || p.bucketMode ? (tgt?.[k] ? shown(k) / tgt[k] : sum(k) / tot) : sum(k) / tot} /><div><div className="nm">{label}</div><div className="amt">{L(shown(k))}</div><div className="of">{tgt?.[k] && (retired || p.bucketMode) ? `of ${L(tgt[k])} · ` : ''}{sub}</div></div></div>
      <div className="g2-jf">{hold[k].length ? hold[k].sort((a, c) => c.value - a.value).map((it, i) => <div key={i}><span>{name(it)}{it.fraction != null && it.fraction < 0.995 && <small style={{ display: 'block', opacity: 0.7, fontSize: 11 }}>{Math.round(it.fraction * 100)}% of it for this goal{it.kind === 'mf' ? ` · ${Math.round((it.eq || 0) * 100)}% equity` : ''}</small>}{(it.fraction == null || it.fraction >= 0.995) && it.kind === 'mf' && <small style={{ display: 'block', opacity: 0.7, fontSize: 11 }}>{Math.round((it.eq || 0) * 100)}% equity</small>}</span><b>{L(it.value)}</b></div>) : <div><span>{k === 'inc' ? 'A liquid fund will hold this' : 'Nothing here yet'}</span><b /></div>}</div>
    </div>
  )
  return (
    <div className="g2-bk">
      {retired && b?.monthly ? <IncomePlanBox plan={iplan} status={ist} options={options} monthly={b.monthly} onSave={saveIncome} payFund={payFund ? name(payFund) : ''} />
        : retired ? null : <div className="g2-btl"><div className={!p.bucketMode ? 'on' : ''}>Until {yearOf(p.goal) - 5}: one growth mix</div><div className={p.bucketMode ? 'on' : ''}>{yearOf(p.goal) - 5}–{yearOf(p.goal)}: fill the jars</div><div>From {yearOf(p.goal)} (retirement): live from them</div></div>}
      <div className="g2-jars">{jar('gro', 'Growth', 'the rest · equity')}{jar('stb', 'Stability', 'next 5 years · hybrid / debt')}{jar('inc', 'Income', '2 years of expenses · safe')}</div>
      {free > 0 && <div className="g2-pay"><b>{L(free)} free money</b><span>Cash above 2 years of expenses. It is not part of Income: it fills Stability first, then Growth (see below).</span></div>}
      {(retired || p.bucketMode) && tgt && <BucketGaps tgt={tgt} sum={sum} lockedSum={locked.reduce((t, it) => t + it.value, 0)} monthly={b.monthly} age={ageNow(p.goal)} inflation={Number(p.goal.expectedInflation) || 0.06} />}
      {reminders.length > 0 && <div className="g2-hint">{reminders.map((r, i) => <div key={i} style={r.type === 'warn' ? { color: '#fbbf24' } : null}>{r.type === 'warn' ? '⚠ ' : '📅 '}{r.text}</div>)}</div>}
      {retired && refilled && <p className="g2-hint">✓ Last refill marked done on {refilled.date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}. The jars show it after your next CAS import.</p>}
      {locked.length > 0 && <p className="g2-hint">🔒 EPF / PPF / NPS ({L(locked.reduce((t, it) => t + it.value, 0))}) count in Stability but are never switched and never pay your income: they stay where they are, earning interest, until you withdraw them by their own rules (EPF at retirement or later, PPF at maturity). When you do, put the money in a liquid or debt fund.</p>}
      <div className="g2-flow"><div>→ refills Stability after good years</div><div>→ refills Income once a year</div><div>↓ pays your monthly income</div></div>
      <p className="g2-hint">{retired ? 'You spend only from Income. Once a year a Refill plan shows on this card (sell units from Stability → into your savings account or liquid fund). After a market fall it says: don\'t sell Growth this year.' : p.bucketMode ? 'In the last 5 years the app fills Income and Stability step by step (one step a year, shown on this card).' : `Until ${yearOf(p.goal) - 5} everything grows together; then the app starts filling the jars.`}</p>
    </div>
  )
}

export const STARTS = [
  { t: 'Retirement', i: '🌴', d: 'Money to live on when the salary stops' },
  { t: 'Emergency Fund', i: '🛟', d: '6 months of expenses, ready any day' },
  { t: 'Child Education', i: '🎓', d: "Your child's age sets the date" },
  { t: 'Home Purchase', i: '🏠', d: 'Down payment for a home' },
]
/** No goals yet: what a goal does here, and one tap to start the usual ones. */
function EmptyGoals({ navigate, actions }) {
  const add = (t) => navigate(`/goals/classic?add=1${t ? `&type=${encodeURIComponent(t)}` : ''}`)
  return (
    <div className="g2">
      <style>{GOALS_HOME_CSS}</style>
      <div className="g2-card g2-empty">
        <div className="g2-emh">
          <div><h2>Plan your first goal</h2><p>Tell the app what the money is for and when. It works out how much is needed today, takes it from your investments in priority order, and shows the steps for each month.</p></div>
          {actions && <div className="g2-ema">{actions}</div>}
        </div>
        <div className="g2-ems">
          {STARTS.map((s) => (
            <button key={s.t} type="button" className="g2-emc" onClick={() => add(s.t)}>
              <span className="g2-emi">{s.i}</span><b>{s.t}</b><small>{s.d}</small><em>Add ›</em>
            </button>
          ))}
        </div>
        <p className="g2-hint">Something else (car, travel, wedding)? <a className="g2-link" onClick={() => add('')}>Add another goal</a>.</p>
      </div>
    </div>
  )
}

/** Retirement card: how much the money pays each month. Before retiring: what the goal amount pays from the
 *  retirement year (your monthly expense then, or 4% a year of the goal amount). Retired without a bucket plan:
 *  about 4% a year of what you have. With a bucket plan the Income bucket's own number shows instead. */
function RetMonthly({ p, retired }) {
  const g = p.goal
  const exp = Number(g.monthlyExpenses) || 0, infl = Number(g.expectedInflation) || 0.06
  const atRet = exp > 0 ? exp * Math.pow(1 + infl, Math.max(0, p.years)) : (p.target * 0.04) / 12
  const v = retired ? (p.has * 0.04) / 12 : atRet
  return <div className="tg"><span><i>↓</i>Monthly income</span><b>{L(v)}</b><small>{retired ? 'about 4% a year of what you have' : `from ${yearOf(g)}${exp > 0 ? ', your expenses then' : ', 4% a year'}`}</small></div>
}

/** A quiet line on the Goals page (what to do, why), its details open in place. */
function TodoLine({ tone, icon: I, title, text, action, children }) {
  const [open, setOpen] = useState(false)
  const T = tone === 'amber' ? { box: 'border-amber-500/20 bg-amber-500/[0.06]', fg: 'text-amber-400' } : { box: 'border-sky-500/20 bg-sky-500/[0.06]', fg: 'text-sky-400' }
  return (
    <div className={`overflow-hidden rounded-lg border ${T.box}`}>
      <div className="flex items-center gap-3 px-3.5 py-2">
        <I size={15} className={`shrink-0 ${T.fg}`} />
        <p className="min-w-0 flex-1 truncate text-[13px] text-[var(--text-muted)]" title={[title, text].filter(Boolean).join(' · ')}>
          <span className="font-semibold text-[var(--text-primary)]">{title}</span>{text && <><span className="text-[var(--text-dim)]"> · </span>{text}</>}
        </p>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
          className={`inline-flex shrink-0 items-center gap-0.5 text-[12.5px] font-semibold hover:underline underline-offset-4 ${T.fg}`}>
          {open ? 'Hide' : action} <ChevronDown size={13} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {open && children}
    </div>
  )
}

/** The goals on one row, nearest first (Today where it falls): the year, the goal, its status and how much is set
 *  aside. A click goes to the goal's card. Scrolls sideways when there are many goals. */

/** The totals of all goals on one slim line. */
export function GoalsStrip({ cells }) {
  return (
    <div className="gl-strip">
      {cells.filter(Boolean).map((c) => (
        <div key={c.label} className={`gl-sc ${c.tone || ''}`}><span>{c.label}</span><b>{c.value}</b>{c.note && <small>{c.note}</small>}</div>
      ))}
    </div>
  )
}

/** The goals as one table, nearest first. A row opens the goal's details; what needs doing shows under its row. */
function GoalsTable({ rows, mt, navigate, shortN }) {
  return (
    <div className="gl-tbl">
      <div className="gl-h">
        <span>Goals · {rows.length}{shortN ? ` · ${shortN} short` : ''}</span><span>Goal amount</span><span>Set aside today</span><span>Status</span><span />
      </div>
      {rows.map((p) => <GoalRow key={p.goal.goalId} p={p} mt={mt} navigate={navigate} />)}
    </div>
  )
}

function GoalRow({ p, mt, navigate }) {
  const g = p.goal, gs = goalStatus(p), due = gs.due
  const pct = p.target > 0 ? Math.min(100, Math.round((p.has / p.target) * 100)) : 0
  // retirement: what the goal pays each month (your expenses then, or 4% a year of the goal amount)
  const exp = Number(g.monthlyExpenses) || 0
  const income = !p.isRet ? null : gs.retired ? `about ${L((p.has * 0.04) / 12)} a month` : `${L(exp > 0 ? getRetirementExpenseBasis(g).monthlyExpense : (p.target * 0.04) / 12)} a month from ${yearOf(g)}`
  const when = p.isRet ? income : g.payYears > 1 ? `over ${g.payYears} years from ${yearOf(g)}` : `in ${yearOf(g)}`
  const shortNow = p.state === 'short' && p.years > 0
  return (
    <div id={`goal-${g.goalId}`} className={`gl-row ${gs.tone}`}>
      <button type="button" className="gl-main" onClick={() => navigate(`/goals/plan/${encodeURIComponent(g.goalId)}`)} title={`${g.goalName}: ${gs.badge}. Open it`}>
        <span className="gl-g"><span className="gl-ic">{icon(g)}</span>
          <span className="gl-nm"><b>{mt(g.goalName)}</b><small>{monthYear(g)} · {gs.when}{g.familyMemberName ? ` · ${mt(g.familyMemberName)}` : ''}</small></span></span>
        <span className="gl-c"><b>{L(p.target)}</b><small>{when}{g.repeatYears ? ` · every ${g.repeatYears > 1 ? `${g.repeatYears} years` : 'year'}` : ''}</small></span>
        <span className="gl-c"><b>{p.has >= 1 ? L(p.has) : '₹0'}</b><span className="gl-bar" title={`${pct}% of the goal amount`}><i style={{ width: `${pct}%` }} /></span>
          <small>{shortNow ? `of ${L(p.need)} needed` : due ? 'kept for its date' : p.sip > 0 ? `all it needs · SIP ${L(p.sip)}/mo` : 'all it needs today'}</small></span>
        <span className={`gl-c gl-st ${gs.gap[0]}`}><b>{gs.gap[1]}</b><small>{shortNow ? (p.has < 1 ? 'higher-priority goals come first' : 'see Close the gap above') : due ? 'see Withdraw above' : gs.gapNote}</small></span>
        <ChevronRight size={16} className="gl-go" />
      </button>
    </div>
  )
}

/** This month for all goals: one card. Rebalance and Close the gap are for all goals together (the money is shared);
 *  Withdraw is for a goal whose date has come; the retirement refill moves money between its own buckets. */
function ThisMonth({ steps, shortStep, readyOf, live, fam, mt, pname, closeGoal, navigate }) {
  const due = live.filter((p) => { const gs = goalStatus(p); return gs.due && (readyOf[p.goal.goalId] || gs.short > 0) })
  const rets = live.filter((p) => p.isRet)
  const P = fam?.P || 0
  const needE = P * (fam?.needEq || 0) / 100, haveE = P * (fam?.haveEq || 0) / 100
  const nothing = !steps.length && !shortStep && !due.length
  return (
    <div className="g2-card g2-month">
      <div className="g2-mh">
        <b>This month · all goals</b>
        {P > 0 && <span>Needed today: <em>{L(needE)}</em> in equity and <em>{L(P - needE)}</em> in safe funds · they hold {L(haveE)} and {L(P - haveE)}</span>}
      </div>
      {steps.length > 0 && (
        <TodoLine tone="amber" icon={ArrowLeftRight} title={`Rebalance: move ${moveText(steps)}`}
          text={[...new Set([...steps.map((x) => x.goal && mt(x.goal.goalName)), ...steps.flatMap((x) => (x.helps || []).map((g) => mt(g.goalName)))].filter(Boolean))].join(', ')} action="See steps">
          <div className="g2-card g2-todo g2-in">
            <p className="g2-hint" style={{ margin: '10px 0 0' }}>Before you act: import your latest CAS if you bought or sold since, so the units and amounts are today's. Do the steps in order.</p>
            {steps.map((x, i) => <Step key={i} s={x} n={i + 1} mt={mt} pname={pname} closeGoal={closeGoal} navigate={navigate} />)}
          </div>
        </TodoLine>
      )}
      {shortStep && (
        <TodoLine tone="sky" icon={TrendingUp} title="Close the gap" text={`${L(shortStep.gap)} short: add ${L(shortStep.sip)} a month to SIPs, or ${L(shortStep.lump)} once`} action="See options">
          <div className="g2-card g2-all g2-in"><ShortStep s={shortStep} pname={pname} mt={mt} /></div>
        </TodoLine>
      )}
      {due.map((p) => {
        const r = readyOf[p.goal.goalId], gs = goalStatus(p)
        return (
          <TodoLine key={p.goal.goalId} tone="sky" icon={Flag} title={`Withdraw: ${mt(p.goal.goalName)}`} text={gs.short > 0 ? `${L(gs.short)} short of its amount` : `${L(p.has)} is ready`} action="See how">
            <div className="g2-card g2-in">
              {r && <ReadyStep s={r} mt={mt} pname={pname} closeGoal={closeGoal} navigate={navigate} />}
              {gs.short > 0 && (
                <div className="g2-rdy" style={{ marginTop: r ? 8 : 0 }}>
                  <div><b>{p.has >= 1 ? `Only ${L(p.has)} of ${L(p.target)} is set aside` : 'Nothing is set aside for it'}</b><span>{p.has >= 1 ? 'Use what is there, or give it more time.' : 'Move the date, lower the amount, or mark it not needed.'}</span></div>
                  <button onClick={() => navigate(`/goals/classic?edit=${encodeURIComponent(p.goal.goalId)}`)} className="px-4 py-2.5 text-sm font-semibold rounded-lg border border-[var(--border-light)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors">Edit goal</button>
                </div>
              )}
            </div>
          </TodoLine>
        )
      })}
      {rets.map((p) => <RetirementActions key={p.goal.goalId} goal={p.goal} slot="alert" />)}
      {nothing && <p className="g2-ok" style={{ margin: 0 }}>✓ Nothing to do this month. Keep your SIPs running.</p>}
    </div>
  )
}

/** How an amount is split: "Equity 30% ₹6.39 L" and "Debt 70% ₹14.92 L", each named, with a bar. */
export function Split({ v, eq }) {
  const e = Math.max(0, Math.min(100, Math.round(eq || 0))), d = 100 - e
  return (
    <span className="sp">
      <span className="sp-l e"><i>Equity</i><b>{e}%</b><small>{L(v * e / 100)}</small></span>
      <span className="sp-l d"><i>Debt</i><b>{d}%</b><small>{L(v * d / 100)}</small></span>
      <span className="sp-bar"><i style={{ width: `${e}%` }} /></span>
    </span>
  )
}

/** One goal in one year of the road: its equity · debt, and what happens to it that year. */
function RoadCell({ c }) {
  if (!c || c.k === 'done') return <div className="gr-c dim"><small>—</small></div>
  const big = c.drop >= BIG_MOVE
  const tags = []
  if (c.k === 'pay') tags.push(<em key="p" className="pd">✓ {c.due ? 'Withdraw now' : c.of > 1 ? `Paid part ${c.part} of ${c.of}` : 'Paid'} · {L(c.pay)}</em>)
  if (c.payThisYear) tags.push(<em key="t" className="pd">pays {L(c.payThisYear)} this year</em>)
  if (big) tags.push(<em key="m" className="mv">↓ {L(c.move)} to debt</em>)
  if (c.k === 'retire') tags.push(<em key="r" className="rt">Retire{c.income > 0 ? ` · ${L(c.income)}/mo` : ''}</em>)
  if (c.k === 'retired' && c.income > 0) tags.push(<em key="s" className="dim">spends {L(c.income)}/mo</em>)
  return (
    <div className={`gr-c ${c.k}${big ? ' mv' : ''}`}>
      {c.eq != null && c.v > 0 && <Split v={c.v} eq={c.eq} />}
      {tags}
    </div>
  )
}

/** What happens to one goal in a year, in a few words (phone road). */
function roadEvents(c) {
  const out = []
  if (!c) return out
  if (c.k === 'pay') out.push(['pd', `✓ ${c.due ? 'Withdraw now' : c.of > 1 ? `Paid part ${c.part} of ${c.of}` : 'Paid'} · ${L(c.pay)}`])
  if (c.payThisYear) out.push(['pd', `pays ${L(c.payThisYear)} this year`])
  if (c.drop >= BIG_MOVE) out.push(['mv', `↓ ${L(c.move)} to debt`])
  if (c.k === 'retire') out.push(['rt', `Retire${c.income > 0 ? ` · ${L(c.income)}/mo` : ''}`])
  return out
}

/** Phone: pick All goals or one goal, then one row per year (no sideways scrolling). */
function RoadPhone({ cols, rows, now, mt, onOpen, holdEq, when }) {
  const [sel, setSel] = useState('all')
  const j = sel === 'all' ? -1 : cols.findIndex((p) => p.goal.goalId === sel)
  const g = j >= 0 ? cols[j] : null
  const list = rows.filter((r) => j < 0 || (r.cells[j] && r.cells[j].k !== 'done'))
  return (
    <>
      <div className="grp-chips">
        <button type="button" className={j < 0 ? 'on' : ''} onClick={() => setSel('all')}>All goals</button>
        {cols.map((p) => <button key={p.goal.goalId} type="button" className={sel === p.goal.goalId ? 'on' : ''} onClick={() => setSel(p.goal.goalId)}>{icon(p.goal)} {mt(p.goal.goalName)}</button>)}
      </div>
      {g ? <div className="grp-g"><span>{when(g)}{g.goal.goalType === 'Emergency Fund' ? '' : ` · ${L(g.target)}`}{g.isRet && lockedShare(g) > 0.02 ? ' · EPF / PPF count as debt' : ''}</span><button type="button" onClick={() => onOpen?.(g.goal)}>Its plan ›</button></div>
        : <div className="grp-g"><span>All your goals added up. Tap a goal above to see its own years.</span></div>}
      <div className="grp-list">
        {list.map((r) => {
          const t = r.eq + r.debt
          const c = g ? r.cells[j] : null
          const ev = g ? roadEvents(c) : r.cells.flatMap((x, k) => roadEvents(x).map(([cls, txt]) => [cls, `${icon(cols[k].goal)} ${mt(cols[k].goal.goalName)}: ${txt}`]))
          const mv = g ? c?.drop >= BIG_MOVE : false
          return (
            <div key={r.y} className={`grp-r${r.today ? ' now' : ''}${mv ? ' mv' : ''}`}>
              <span className="gr-y2"><b>{r.y}</b><small>{r.today ? 'today' : `in ${r.y - now} yr${r.y - now === 1 ? '' : 's'}`}</small></span>
              <span className="grp-c">
                {g ? (c && c.eq != null && c.v > 0 && <Split v={c.v} eq={c.eq} />) : (t > 0 ? <Split v={t} eq={(r.eq / t) * 100} /> : <small>—</small>)}
                {ev.map(([cls, txt], k) => <em key={k} className={cls}>{txt}</em>)}
                {!g && r.today && holdEq != null && t > 0 && Math.abs(holdEq - Math.round((r.eq / t) * 100)) >= 5 && <em className="dim">they hold {holdEq}% · {100 - holdEq}% now</em>}
              </span>
            </div>
          )
        })}
      </div>
    </>
  )
}

/**
 * The Goal road: every year until the last goal, each goal's equity · debt (its glide path, capped by EPF / PPF),
 * what moves or is paid that year, and all goals added up. Today = the family plan's "Needed today".
 * phone: chips to pick All goals or one goal, then one row per year.
 */
export function GoalRoad({ plans, mt, onOpen, fam, phone = false }) {
  const now = new Date().getFullYear()
  const { cols, rows } = roadGrid(plans, now)
  if (!cols.length || rows.length < 2) return null
  const holdEq = fam?.P > 0 ? Math.round(fam.haveEq) : null
  const when = (p) => {
    const y = new Date(p.goal.targetDate).getFullYear(), n = partsOf(p), y0 = Math.max(y, now)
    if (p.goal.goalType === 'Emergency Fund') return 'always in debt'
    if (p.isRet) return `retires ${y}`
    return n > 1 ? `${y0}–${y0 + n - 1} (${n} parts)` : `${y}`
  }
  const names = (xs) => xs.map((x) => mt(x.p.goal.goalName)).join(', ')
  return (
    <div className="gr">
      <div className="gr-hd">
        <b>Goal road</b>
        <span>Every year until your last goal: how much of each goal's money should be in equity and how much in debt, and all goals added up. As a goal comes near, its money moves to debt, so it is ready when you need it.</span>
      </div>
      <div className="gr-key"><span><b className="e">Equity</b>: equity funds and stocks</span><span><b className="d">Debt</b>: debt and liquid funds, FDs, EPF / PPF</span><span className="mv">↓ moves to debt that year</span><span className="pd">✓ paid that year</span></div>
      {phone ? <RoadPhone cols={cols} rows={rows} now={now} mt={mt} onOpen={onOpen} holdEq={holdEq} when={when} /> : (
      <div className="gr-sc">
        <div className="gr-grid" style={{ '--n': cols.length }}>
          <div className="gr-row gr-hr">
            <div className="gr-y"><small>Year</small></div>
            {cols.map((p) => (
              <div key={p.goal.goalId} className="gr-c gr-gh">
                <button type="button" onClick={() => onOpen?.(p.goal)}>{icon(p.goal)} {mt(p.goal.goalName)}</button>
                <small>{when(p)}{p.goal.goalType === 'Emergency Fund' ? '' : ` · ${L(p.target)}`}</small>
                {p.isRet && lockedShare(p) > 0.02 && <small>EPF / PPF count as debt</small>}
              </div>
            ))}
            <div className="gr-c gr-tot gr-gh"><b>All goals</b><small>added up</small></div>
          </div>
          {rows.map((r) => {
            const t = r.eq + r.debt, pct = t > 0 ? Math.round((r.eq / t) * 100) : 0
            const due = r.today ? r.paid : [], paid = r.today ? [] : r.paid
            return (
              <div key={r.y} className={`gr-row${r.today ? ' now' : ''}`}>
                <div className="gr-y"><b>{r.y}</b><small>{r.today ? 'today' : `in ${r.y - now} yr${r.y - now === 1 ? '' : 's'}`}</small></div>
                {r.cells.map((c, j) => <RoadCell key={cols[j].goal.goalId} c={c} />)}
                <div className="gr-c gr-tot">
                  {t > 0 ? <Split v={t} eq={pct} /> : <small>—</small>}
                  {paid.length > 0 && <em className="pd">after paying {names(paid)}</em>}
                  {due.length > 0 && <em className="dim">not counting {names(due)}: ready to withdraw</em>}
                  {r.today && holdEq != null && t > 0 && Math.abs(holdEq - pct) >= 5 && <em className="dim">they hold {holdEq}% · {100 - holdEq}% now</em>}
                </div>
              </div>
            )
          })}
        </div>
      </div>)}
      <ul className="gr-foot">
        <li><b>Each goal</b>: 85% in equity while more than 10 years away, then 75 · 65 · 50 · 30 · 10% at 10 · 7 · 5 · 3 · 1 years left, and paid on its date.</li>
        <li><b>Retirement</b>: eases to 75% by 5 years before, then 7 years of expenses move to debt by the time you retire. EPF / PPF / NPS count as debt.</li>
        <li>Amounts are estimates (your SIPs and expected returns). Small steps happen through new SIPs. When a year comes, This month lists the exact funds and units for all goals together.</li>
      </ul>
    </div>
  )
}

export function ShortStep({ s, n, pname, mt = (x) => x }) {
    const byPort = {}
    for (const b of s.buys) byPort[b.portfolioId] = (byPort[b.portfolioId] || 0) + b.amount
    const once = Object.entries(byPort).sort((a, b) => b[1] - a[1])
    const [open, setOpen] = useState(false)
    return (
    <div className="g2-step">
      <div className="g2-sh g2-shs"><div><b>To close the gap, pick one</b><p>Either one is enough. The names below are your portfolios (as in Mutual Funds): SIPs are set per portfolio and split by its fund targets. The money still counts for all goals together.</p></div></div>
      <div className="g2-two">
        <div className="g2-pk sip">
          <div className="g2-pkh"><span className="g2-chip sip">SIP</span><span>Raise monthly SIPs <small className="g2-pkn">in these portfolios</small></span><b>+{L(s.sip)}<em>/mo</em></b></div>
          {s.sipRows.map((r, i) => <div key={i} className="g2-pkr"><span>{r.portfolioId ? <><i className="g2-pf">📁</i>{pname(r.portfolioId)}</> : 'New SIP'}</span><span className="v">{r.portfolioId ? <><s>{L(r.sipFrom)}</s> → <b>{L(r.sipFrom + r.sip)}</b></> : <b>{L(r.sip)}</b>}</span></div>)}
        </div>
        <em className="g2-orw">or</em>
        <div className="g2-pk buy">
          <div className="g2-pkh"><span className="g2-chip buy">ONCE</span><span>Invest one time <small className="g2-pkn">in these portfolios</small></span><b>{L(s.lump)}</b></div>
          {once.length ? once.map(([pid, v]) => (
            <div key={pid}>
              <div className="g2-pkr"><span><i className="g2-pf">📁</i>{pname(pid)}</span><span className="v"><b>{L(v)}</b></span></div>
              {open && s.buys.filter((b) => b.portfolioId === pid).map((b, i) => <div key={i} className="g2-pkf"><span>{fname(b.fund)}</span><span>{L(b.amount)}</span></div>)}
            </div>)) : <div className="g2-pkr"><span>Into an equity fund</span><span className="v"><b>{L(s.lump)}</b></span></div>}
          {s.buys.length > 0 && <button className={`g2-pb g2-pkb ${open ? '' : 'g2-pulse'}`} onClick={() => setOpen(!open)}>{open ? 'Hide funds ▴' : `Show the ${s.buys.length} funds ▾`}</button>}
        </div>
      </div>
      {s.parts?.length > 0 && (
        <div className="g2-why">
          <b>Why: the goals that are short today</b>
          {s.parts.map((x) => (
            <div key={x.goal.goalId} className="g2-wr">
              <span className="g2-wi">{icon(x.goal)}</span>
              <span className="g2-wn"><b>{mt(x.goal.goalName)}</b><small>{[x.goal.priority && `${x.goal.priority} priority`, `in ${yearOf(x.goal)}`].filter(Boolean).join(' · ')}</small></span>
              <span className="g2-wv"><b>{L(x.gap)}</b><small>short</small></span>
            </div>
          ))}
          <p className="g2-wnote">The money is shared by all goals, so new money fills the emergency fund first, then High, Medium and Low priority goals. Only the total closes every gap.</p>
        </div>
      )}
    </div>
  )
}

function ReadyStep({ s, mt, pname, closeGoal, navigate }) {
  const [open, setOpen] = useState(false)
  const g = s.goal, n = Math.max(1, Number(g.payYears) || 1)
  const { mfTransactions, settings } = useData()
  const aside = useContext(AsideCtx)[g.goalId]
  // already redeemed on the platform (a CAS import brought it in) or cash / FD lowered by hand, without pressing Done here?
  let cashOuts = []; try { cashOuts = JSON.parse(settings?.GoalCashOut || '[]') || [] } catch { cashOuts = [] }
  const ids = [...new Set((s.rows || []).map((r) => (r.kind === 'other' ? r.holding?.investmentId : r.portfolioId)).filter(Boolean))]
  const sold = outsideSales({ goal: g, portfolioIds: ids, mfTransactions, cashOuts })
  const part = n > 1 ? Math.min(s.has, Math.round((Number(g.targetAmount) || 0) / n)) : s.has
  const ago = monthsPast(g)
  return (
    <div className="g2-rdy">
      <div><b>{n > 1 ? `This year's payment · ${L(part)}` : `Date reached${ago >= 1 ? ` ${agoText(ago)}` : ''} · ${L(s.has)} ready to use`}</b><span>{n > 1 ? `Paid over ${n} years: pay this part, the rest stays invested for the next ${n - 1}.` : ago >= 2 ? 'Already used it? Mark the goal so this money counts for your other goals again.' : 'Withdraw it when you need it, then mark the goal.'}</span></div>
      <button onClick={() => setOpen(true)} className="g2-pulse px-4 py-2.5 text-sm font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors">Withdraw ›</button>
      {aside && aside.was > 0 && (
        <div className="g2-sold">
          <span>{aside.goneShare >= 0.02
            ? <>Looks withdrawn? Your statement shows <b>{L(aside.was * aside.goneShare)}</b> of the <b>{L(aside.was)}</b> set aside already sold. If that was for this goal, mark it done: nothing is taken out twice.</>
            : <>Set aside on {new Date(aside.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}: <b>{L(aside.now)}</b>. It is not used for your other goals and still counts in your net worth until you withdraw it.</>}</span>
        </div>
      )}
      {!aside && sold.total >= 1000 && (
        <div className="g2-sold">
          <span>We see <b>{L(sold.total)}</b> redeemed from this goal's funds since {new Date(new Date(g.targetDate).getTime() - 30 * 864e5).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} ({sold.items.length} {sold.items.every((x) => x.cash) ? `deposit${sold.items.length > 1 ? 's' : ''} lowered by you` : `redemption${sold.items.length > 1 ? 's' : ''}${sold.items.some((x) => x.cash) ? ' and deposits lowered by you' : ', from your statement'}`}). Was it for this goal?</span>
          <button onClick={() => closeGoal(g, n > 1 ? 'part' : 'used', { amount: Math.round(sold.total), actions: [], fromStatement: true })} className="px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white">Yes, it was · {n > 1 ? "mark this year's part paid" : 'close the goal'}</button>
        </div>
      )}
      {open && createPortal(<Modal open={open} onClose={() => setOpen(false)} title={`Withdraw · ${mt(g.goalName)}`} wide maxHeight="max-h-[92vh]">
        <WithdrawPanel s={s} mt={mt} pname={pname}
          onDone={(how, opts) => { setOpen(false); closeGoal(g, how, opts) }}
          onMoreTime={() => { setOpen(false); navigate(`/goals/classic?edit=${encodeURIComponent(g.goalId)}`) }} />
      </Modal>, document.body)}
    </div>
  )
}

export function Step({ s, n, mt, pname, closeGoal, navigate }) {
  if (s.t === 'ready') return <ReadyStep s={s} mt={mt} pname={pname} closeGoal={closeGoal} navigate={navigate} />
  if (s.t === 'short') return <ShortStep s={s} n={n} pname={pname} mt={mt} />
  if (s.t === 'cash') return (
    <div className="g2-step">
      <div className="g2-sh"><span className="g2-n">{n}</span><div><small>💰 Idle cash · your goals need more equity</small><b>Invest {L(s.total)} from {mt(s.from?.name || 'your savings')}</b><p>No selling, no tax.</p></div></div>
      {s.rows.map((r, i) => <Row key={i} chip="buy" k="BUY" a={r.fund ? fname(r.fund) : 'An equity fund of your choice'} b={r.fund ? pname(r.portfolioId) : 'any equity fund'} v={L(r.amount)} />)}
      <WhyGoals s={s} mt={mt} />
    </div>
  )
  if (s.t === 'warn') {
    // too much equity, but in shares, ELSS or hybrid funds: no units to list, so the amount and what to do by hand
    const left = s.years < 1 ? `${Math.max(1, Math.round(s.years * 12))} months` : `${Math.round(s.years * 2) / 2} years`
    return (
      <div className="g2-step">
        <div className="g2-sh"><span className="g2-n">{n}</span><div><small>⚠ {mt(s.goal.goalName)} · {left} left</small><b>Too much equity: move about {L(s.total)} to safe funds yourself</b>
          <p>{s.eqNow}% is in equity; with {left} left its plan is {s.eqTarget}%. This money is in shares, ELSS or hybrid funds, so the app can't list the units for you. Sell about {L(s.total)} of them and put it in a liquid or short-term debt fund.</p></div></div>
      </div>
    )
  }
  if (s.t === 'switch' || s.t === 'protect') {
    const prot = s.t === 'protect'
    const buys = prot ? [{ fund: s.buy, value: s.total, wantSafe: true }] : s.buys
    const left = prot ? (s.years < 1 ? `${Math.max(1, Math.round(s.years * 12))} months` : `${Math.round(s.years * 2) / 2} years`) : null
    return (
      <div className="g2-mv">
        <div className="g2-mvh">
          <div className="g2-mvi">{prot ? icon(s.goal) : '🔁'}</div>
          <div className="g2-mvt"><small>{prot ? `${mt(s.goal.goalName)} · ${left} left` : s.helps?.length ? `Makes ${s.helps.map((g) => mt(g.goalName)).join(', ')} safer · all goals' mix more than 10 points off` : 'All goals · mix more than 10 points off'}</small>
            <b>{prot ? 'Make it safer' : s.toSafe ? 'Move some equity to safe funds' : 'Move some safe money to equity'}</b>
            <span>{prot ? `${s.eqNow}% is in equity; with ${left} left its plan is ${s.eqTarget}%.` : `In ${pname(s.portfolioId)}, only between your own funds.`}</span></div>
          <div className="g2-mva"><b>{L(s.total)}</b><small>to move</small></div>
        </div>
        <div className="g2-two">
          <div className="g2-pk sell">
            <div className="g2-pkh"><span className="g2-chip sell">SELL</span><span>{pname(s.portfolioId)}</span></div>
            {s.sells.map((r, i) => <div key={i} className="g2-pkr"><span>{fname(r.fund)}<small>{r.units != null ? `${r.all ? 'all ' : ''}${U(r.units)} units` : ''}</small></span><span className="v"><b>≈ {L(r.value)}</b></span></div>)}
          </div>
          <em className="g2-orw">→</em>
          <div className="g2-pk buy">
            <div className="g2-pkh"><span className="g2-chip buy">BUY</span><span>same portfolio</span></div>
            {buys.map((r, i) => <div key={i} className="g2-pkr"><span>{r.fund ? fname(r.fund) : (r.wantSafe ? 'A liquid or short-term debt fund' : 'An equity fund')}<small>with the money from the sale</small></span><span className="v"><b>{L(r.value)}</b></span></div>)}
          </div>
        </div>
        <p className="g2-how">Sell in units, buy in ₹ (units depend on that day's NAV). Selling may have tax.</p>
        <WhyGoals s={s} mt={mt} />
      </div>
    )
  }
  return null
}

/** Why a move matters for one goal, in a few words: its date, its first payment, or its plan's equity. */
function whyText(w) {
  const g = w.goal, n = Math.max(1, Number(g.payYears) || 1)
  const left = w.years < 1 ? `${Math.max(1, Math.round(w.years * 12))} months` : `${Math.round(w.years * 2) / 2} years`
  if (g.goalType === 'Emergency Fund') return 'kept fully in safe funds'
  if (!w.isRet && n > 1 && w.years <= 5) return `first of ${n} payments in ${yearOf(g)}: that part goes safe`
  if (!w.isRet && w.years < 1) return `due in ${left}: its money is kept safe`
  return `${left} left: its plan is ${w.eqTarget}% equity, it holds ${w.eqNow}%`
}

/** Under a move: what it does for each goal (the safe money goes to the nearest goals first; new equity to the far ones). */
function WhyGoals({ s, mt }) {
  if (!s.why?.length && !(s.whyRest >= 1000)) return null
  return (
    <div className="g2-why">
      <b>{s.wants ? 'Why: these goals hold less equity than their plan' : 'Why: what it does for each goal'}{s.whyAll ? ' (all of this month\'s moves together)' : ''}</b>
      {(s.why || []).map((w) => (
        <div key={w.goal.goalId} className="g2-wr">
          <span className="g2-wi">{icon(w.goal)}</span>
          <span className="g2-wn"><b>{mt(w.goal.goalName)}</b><small>{whyText(w)}</small></span>
          <span className="g2-wv"><b>{L(w.amount)}</b><small>{s.wants ? 'more equity' : 'to safe funds'}</small></span>
        </div>
      ))}
      {s.whyRest >= 1000 && (
        <div className="g2-wr">
          <span className="g2-wi">⚖</span>
          <span className="g2-wn"><b>All goals together</b><small>brings their mix back toward the plan</small></span>
          <span className="g2-wv"><b>{L(s.whyRest)}</b><small>to safe funds</small></span>
        </div>
      )}
    </div>
  )
}

/** "₹X to safe funds and ₹Y into equity": what this month's moves add up to. */
function moveText(steps) {
  const safe = steps.filter((x) => (x.t === 'switch' && x.toSafe) || x.t === 'protect' || x.t === 'warn').reduce((t, x) => t + (Number(x.total) || 0), 0)
  const eq = steps.filter((x) => (x.t === 'switch' && !x.toSafe) || x.t === 'cash').reduce((t, x) => t + (Number(x.total) || 0), 0)
  return [safe >= 1000 && `${L(safe)} to safe funds`, eq >= 1000 && `${L(eq)} into equity`].filter(Boolean).join(' and ') || `${steps.length} step${steps.length > 1 ? 's' : ''}`
}
const Row = ({ chip, k, a, b, v }) => <div className="g2-row"><span className={`g2-chip ${chip}`}>{k}</span><div><b>{a}</b><small>{b}</small></div><span className="g2-v">{v}</span></div>

/** Equity · debt cells (Goal road and a goal's Plan by year). */
export const SPLIT_CSS = `
.gr,.pby{--sp-e:#34d399;--sp-d:#60a5fa;--sp-pd:#4ade80}
[data-theme="light"] .gr,[data-theme="light"] .pby{--sp-e:#059669;--sp-d:#2563eb;--sp-pd:#15803d}
.sp{display:flex;flex-direction:column;gap:1px;font-variant-numeric:tabular-nums}
.sp-l{display:grid;grid-template-columns:44px 42px auto;align-items:baseline;column-gap:4px}
.sp-l i{font-style:normal;font-size:11px;font-weight:600}.sp-l b{font-size:13px;font-weight:700;text-align:right;white-space:nowrap}
.sp-l.e i,.sp-l.e b{color:var(--sp-e)}.sp-l.d i,.sp-l.d b{color:var(--sp-d)}
.sp-l small{font-size:11px;color:var(--text-dim);white-space:nowrap;padding-left:4px}
.sp-bar{display:block;height:4px;width:100%;max-width:136px;margin-top:4px;border-radius:3px;background:var(--sp-d);overflow:hidden}.sp-bar i{display:block;height:100%;background:var(--sp-e)}
`

export const GOALS_HOME_CSS = `
.gl-strip{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));background:var(--bg-card);border:1px solid var(--border);border-radius:12px;overflow:hidden}
.gl-sc{display:flex;flex-direction:column;gap:2px;min-width:0;padding:12px 16px;border-left:1px solid var(--border)}
.gl-sc:first-child{border-left:0}
.gl-sc span{font-size:11.5px;font-weight:600;color:var(--text-muted)}
.gl-sc b{font-size:18px;font-weight:700;color:var(--text-primary);font-variant-numeric:tabular-nums;white-space:nowrap}
.gl-sc small{font-size:11.5px;color:var(--text-dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gl-strip{--ok:#34d399;--warn:#fbbf24}[data-theme="light"] .gl-strip{--ok:#047857;--warn:#b45309}
.gl-sc.ok b{color:var(--ok)}.gl-sc.warn b{color:var(--warn)}
.g2-month{display:flex;flex-direction:column;gap:8px;padding:14px 16px}
.g2-mh{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:4px 14px}
.g2-mh>b{font-size:15px;font-weight:700;color:var(--text-primary)}
.g2-mh>span{font-size:12.5px;color:var(--text-muted)}.g2-mh em{font-style:normal;font-weight:600;color:var(--text-primary)}
.gr{background:var(--bg-card);border:1px solid var(--border);border-radius:12px;padding:14px 16px}
${SPLIT_CSS}
.gr-hd{display:flex;flex-direction:column;gap:2px;margin-bottom:8px}.gr-hd b{font-size:15px;font-weight:700;color:var(--text-primary)}
.gr-hd span{font-size:12.5px;color:var(--text-muted)}
.gr-key{display:flex;flex-wrap:wrap;gap:4px 18px;margin:4px 0 10px;font-size:12px;color:var(--text-dim)}
.gr-key b{font-weight:700}.gr-key b.e{color:var(--sp-e)}.gr-key b.d{color:var(--sp-d)}.gr-key .mv{color:#f59e0b}.gr-key .pd{color:var(--sp-pd)}
.gr-sc{overflow:auto;max-height:min(74vh,920px);-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;border:1px solid var(--border);border-radius:10px}
.gr-grid{min-width:calc(70px + var(--n) * 160px + 176px)}
.gr-row{display:grid;grid-template-columns:70px repeat(var(--n),minmax(160px,1fr)) minmax(176px,1.1fr);border-bottom:1px solid var(--border)}
.gr-row:last-child{border-bottom:0}
.gr-y{position:sticky;left:0;z-index:1;background:var(--bg-card);padding:10px 10px;display:flex;flex-direction:column;gap:1px;border-right:1px solid var(--border)}
.gr-y b{font-size:14px;color:var(--text-primary);font-variant-numeric:tabular-nums}.gr-y small{font-size:11px;color:var(--text-dim)}
.gr-row.now .gr-y,.gr-row.now .gr-c{background:var(--bg-inset)}
.gr-c{padding:10px 10px;display:flex;flex-direction:column;gap:4px;min-width:0}
.gr-c.mv{background:rgba(245,158,11,.08)}.gr-row.now .gr-c.mv{background:rgba(245,158,11,.12)}
.gr-tot{border-left:1px solid var(--border)}
.gr-hr{position:sticky;top:0;z-index:3}.gr-hr .gr-y{z-index:4}
.gr-hr .gr-y,.gr-hr .gr-c{padding-top:8px;padding-bottom:8px;background:var(--bg-inset)}
.gr-gh{gap:1px}.gr-gh button{all:unset;cursor:pointer;font-size:13px;font-weight:700;color:var(--text-primary);line-height:1.3}
.gr-gh button:hover{text-decoration:underline;text-underline-offset:3px}.gr-gh b{font-size:13px;font-weight:700;color:var(--text-primary)}
.gr-gh small,.gr-hr .gr-y small{font-size:11px;color:var(--text-dim)}
.gr-c em{font-style:normal;font-size:11.5px;font-weight:600;line-height:1.3}
.gr-c em.mv{color:#f59e0b}.gr-c em.pd{color:var(--sp-pd)}.gr-c em.rt{color:#2dd4bf}.gr-c em.dim{color:var(--text-dim);font-weight:500}
.gr-c.dim small{color:var(--text-dim)}
.gr-foot{margin:10px 0 0;padding-left:16px;font-size:11.5px;color:var(--text-dim);line-height:1.55}.gr-foot b{color:var(--text-muted);font-weight:600}
.grp-chips{display:flex;gap:6px;overflow-x:auto;padding:2px 0 8px;scrollbar-width:none;-webkit-overflow-scrolling:touch}.grp-chips::-webkit-scrollbar{display:none}
.grp-chips button{flex:none;cursor:pointer;padding:6px 12px;border-radius:999px;border:1px solid var(--border);background:transparent;font:inherit;font-size:12.5px;font-weight:600;color:var(--text-muted);white-space:nowrap}
.grp-chips button.on{border-color:var(--sp-e);color:var(--text-primary);background:rgba(52,211,153,.12)}
.grp-g{display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:12px;color:var(--text-dim);margin:0 2px 8px}
.grp-g button{flex:none;border:0;background:none;padding:0;font:inherit;font-weight:700;color:var(--sp-e);cursor:pointer}
.grp-list{border:1px solid var(--border);border-radius:10px;overflow:hidden}
.grp-r{display:grid;grid-template-columns:58px minmax(0,1fr);gap:10px;padding:10px;border-bottom:1px solid var(--border)}
.grp-r:last-child{border-bottom:0}.grp-r.now{background:var(--bg-inset)}.grp-r.mv{background:rgba(245,158,11,.08)}
.gr-y2{display:flex;flex-direction:column}.gr-y2 b{font-size:14px;color:var(--text-primary);font-variant-numeric:tabular-nums}.gr-y2 small{font-size:11px;color:var(--text-dim);white-space:nowrap}
.grp-c{display:flex;flex-direction:column;gap:4px;min-width:0}
.grp-c em{font-style:normal;font-size:12px;font-weight:600;line-height:1.35}
.grp-c em.mv{color:#f59e0b}.grp-c em.pd{color:var(--sp-pd)}.grp-c em.rt{color:#2dd4bf}.grp-c em.dim{color:var(--text-dim);font-weight:500}
@media (max-width:720px){.gr{padding:12px}.gr-sc{max-height:70vh}.gr-grid{min-width:calc(62px + 172px + var(--n) * 168px)}
 .gr-row{grid-template-columns:62px 172px repeat(var(--n),168px)}.gr-y small{font-size:10.5px;white-space:nowrap}.gr-tot{order:1;border-left:0;border-right:1px solid var(--border)}.gr-c:not(.gr-tot){order:2}
 .gr-y{padding:9px 6px}.gr-c{padding:9px 7px}}
.g2-why{margin-top:12px;padding-top:10px;border-top:1px dashed var(--border);display:flex;flex-direction:column;gap:2px}
.g2-why>b{font-size:12.5px;font-weight:600;color:var(--text-muted);margin-bottom:4px}
.g2-wr{display:grid;grid-template-columns:26px minmax(0,1fr) auto;align-items:center;gap:10px;padding:6px 0}
.g2-wr+.g2-wr{border-top:1px solid var(--border)}
.g2-wi{font-size:16px;text-align:center}
.g2-wn{display:flex;flex-direction:column;min-width:0}.g2-wn b{font-size:13.5px;font-weight:600;color:var(--text-primary)}
.g2-wn small,.g2-wv small{font-size:11.5px;color:var(--text-dim)}
.g2-wv{display:flex;flex-direction:column;align-items:flex-end;text-align:right}.g2-wv b{font-size:13.5px;font-variant-numeric:tabular-nums;color:var(--text-primary)}
.g2-wnote{margin:6px 0 0;font-size:12px;line-height:1.45;color:var(--text-dim)}
.gl-tbl{background:var(--bg-card);border:1px solid var(--border);border-radius:12px;overflow:hidden}
.gl-h,.gl-main{display:grid;grid-template-columns:minmax(0,2.4fr) repeat(2,minmax(0,1fr)) minmax(0,1.5fr) 16px;align-items:center;gap:14px;padding:0 16px}
.gl-h{height:38px;font-size:11.5px;font-weight:600;color:var(--text-dim);border-bottom:1px solid var(--border)}
.gl-h span:first-child{color:var(--text-muted)}.gl-h span:not(:first-child){text-align:right}
.gl-row+.gl-row{border-top:1px solid var(--border)}
.gl-main{width:100%;min-height:60px;padding-top:9px;padding-bottom:9px;border:0;background:none;text-align:left;font:inherit;color:inherit;cursor:pointer;transition:background .12s}
.gl-main:hover{background:var(--bg-hover)}.gl-main:focus-visible{outline:2px solid #5fe0bd;outline-offset:-2px}
.gl-g{display:flex;align-items:center;gap:11px;min-width:0}
.gl-ic{width:34px;height:34px;flex:none;display:grid;place-items:center;font-size:17px;border-radius:10px;background:var(--bg-inset)}
.gl-nm{display:flex;flex-direction:column;min-width:0}
.gl-nm b{font-size:14px;font-weight:600;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gl-nm small,.gl-c small{font-size:11.5px;color:var(--text-dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.gl-c{display:flex;flex-direction:column;align-items:flex-end;min-width:0;text-align:right}
.gl-c b{font-size:14px;font-weight:600;color:var(--text-primary);font-variant-numeric:tabular-nums;white-space:nowrap}
.gl-bar{width:70px;height:4px;margin-top:6px;border-radius:2px;background:var(--bg-inset);overflow:hidden}
.gl-bar i{display:block;height:100%;border-radius:2px;background:var(--ok)}
.gl-row.warn .gl-bar i{background:var(--warn)}.gl-row.due .gl-bar i{background:var(--due)}
.gl-st.ok b{color:var(--ok)}.gl-st.warn b{color:var(--warn)}
.gl-go{color:var(--text-dim)}
.gl-links{display:flex;flex-wrap:wrap;align-items:center;gap:4px 16px;margin:-6px 16px 10px 61px}
.gl-links>button,.gl-links .g2-pill,.gl-links .inc{display:inline-flex;align-items:center;gap:5px;padding:2px 0;border:0;background:none;font:inherit;font-size:12px;font-weight:600;color:var(--text-muted);cursor:pointer}
.gl-links>button:hover,.gl-links .g2-pill:hover,.gl-links .inc:hover{color:#5fe0bd}
.gl-links .inc span,.gl-links .inc small{font-size:12px;font-weight:600;color:inherit}.gl-links .inc b{font-size:12px;color:var(--text-primary)}
.gl-note{margin:-6px 16px 8px 61px;font-size:12px;line-height:1.45;color:var(--text-muted)}
.gl-note.warn{color:var(--warn)}
.gl-sub{padding:0 16px 12px 61px}.gl-ret:empty{display:none}
@media (max-width:1180px){.gl-h,.gl-main{grid-template-columns:minmax(0,2fr) repeat(2,minmax(0,1fr)) minmax(0,1.4fr) 16px;gap:10px}}

.g2-empty{padding:22px}.g2-emh{display:flex;gap:16px;justify-content:space-between;align-items:flex-start;flex-wrap:wrap}
.g2-emh h2{font-size:18px;font-weight:700;color:var(--text-primary);margin:0 0 6px}.g2-emh p{font-size:13px;line-height:1.55;color:var(--text-muted);max-width:620px;margin:0}
.g2-ema{display:flex;gap:8px;flex-wrap:wrap}
.g2-ems{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:18px 0 14px}
@media (max-width:900px){.g2-ems{grid-template-columns:repeat(2,minmax(0,1fr))}}
.g2-emc{display:flex;flex-direction:column;align-items:flex-start;gap:4px;text-align:left;padding:14px;border-radius:12px;border:1px solid var(--border);background:var(--bg-inset);cursor:pointer;transition:border-color .15s,transform .15s}
.g2-emc:hover{border-color:#00b386;transform:translateY(-1px)}
.g2-emi{font-size:22px;line-height:1;margin-bottom:6px}.g2-emc b{font-size:14px;color:var(--text-primary)}.g2-emc small{font-size:12px;color:var(--text-muted);line-height:1.4}
.g2-emc em{font-style:normal;font-size:12px;font-weight:600;color:#5fe0bd;margin-top:6px}
[data-theme="light"] .g2-jar.inc .nm{color:#0369a1}[data-theme="light"] .g2-jar.stb .nm{color:#b45309}[data-theme="light"] .g2-jar.gro .nm{color:#047857}
[data-theme="light"] .g2{--acc:#047857;--e:#047857;--dt:#2563eb;--gd:#b45309;--ok:#047857;--warn:#b45309;--due:#1d4ed8;--sell:#be123c}
.g2{--acc:#5fe0bd;--e:#34d399;--dt:#60a5fa;--gd:#fbbf24;--ok:#34d399;--warn:#fbbf24;--due:#60a5fa;--sell:#fb7185;display:flex;flex-direction:column;gap:16px;width:100%}
.g2-card{background:var(--bg-card);border:1px solid var(--border);border-radius:12px;padding:0 24px 20px;overflow:hidden}
.g2-lbl{display:flex;justify-content:space-between;align-items:center;margin:0 -24px 16px;padding:14px 24px;background:rgba(128,128,128,.04);border-bottom:1px solid rgba(128,128,128,.08);font-size:14px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--text-muted)}
.g2-lbl>span:first-child{display:flex;align-items:center;gap:8px}.g2-lbl>span:first-child:before{content:"";width:3px;height:14px;border-radius:2px;background:currentColor;opacity:.6}
.g2 .ok{color:var(--ok)}.g2 .warn{color:var(--warn)}
.g2-hint{font-size:12.5px;color:var(--text-muted);margin:8px 0 0;line-height:1.45}
.g2-link{color:#5fe0bd;cursor:pointer}
.g2-btn{margin-top:12px;font-size:12px;font-weight:600;color:#5fe0bd;background:none;border:1px solid var(--border);border-radius:8px;padding:6px 12px;cursor:pointer}
.g2-banner{border-radius:16px;padding:14px 16px;background:color-mix(in srgb,var(--warn) 10%,var(--bg-card));border:1px solid color-mix(in srgb,var(--warn) 40%,transparent);display:flex;flex-direction:column;gap:6px;font-size:13.5px;color:var(--text-secondary);line-height:1.5}
.g2-banner>b{color:var(--warn);font-size:14.5px}.g2-banner span b{color:var(--text-primary)}
.g2-ok{font-size:14px;font-weight:600;color:var(--ok);padding:4px 0}
.g2-step{border-top:1px solid var(--border);padding:14px 0 6px}.g2-lbl+.g2-step{border-top:0;padding-top:0}
.g2-sh{display:flex;gap:12px}.g2-sh small{display:block;font-size:11.5px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:.04em}
.g2-sh b{display:block;font-size:15.5px;color:var(--text-primary);margin-top:3px}.g2-sh p{margin:3px 0 0;font-size:13px;color:var(--text-secondary)}
.g2-n{width:24px;height:24px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;color:var(--acc,#5fe0bd);background:var(--bg-inset)}
.g2-row{display:grid;grid-template-columns:84px 1fr auto;gap:10px;align-items:center;padding:10px 0 10px 36px;border-top:1px dashed var(--border)}
.g2-row b{display:block;font-size:14px;color:var(--text-primary)}.g2-row small{display:block;font-size:12px;color:var(--text-muted);margin-top:2px}
.g2-v{font-weight:700;font-size:14.5px;color:var(--text-primary);text-align:right;white-space:nowrap}
.g2-chip{font-size:10.5px;font-weight:800;letter-spacing:.06em;text-align:center;border-radius:8px;padding:6px 0}
.g2-chip.sell{color:var(--sell);background:color-mix(in srgb,var(--sell) 14%,transparent)}.g2-chip.buy{color:var(--ok);background:color-mix(in srgb,var(--ok) 14%,transparent)}.g2-chip.wd{color:var(--due);background:color-mix(in srgb,var(--due) 14%,transparent)}
.g2-how{font-size:12.5px;color:var(--text-muted);margin:8px 0 0 36px}
.g2-choices{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:10px 0 4px 36px}
.g2-choice{text-align:left;border:1px solid var(--border);border-radius:14px;padding:11px 12px;background:var(--bg-inset);cursor:pointer;color:var(--text-primary)}
.g2-choice b{display:block;font-size:13.5px}.g2-choice span{display:block;font-size:12px;color:var(--text-muted);margin-top:4px;line-height:1.4}
.g2-choice.p{border-color:color-mix(in srgb,var(--due) 50%,transparent);background:color-mix(in srgb,var(--due) 9%,var(--bg-inset))}.g2-choice.p b{color:var(--due)}
.g2-opts{display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:center;margin:12px 0 0 36px}.g2-opts em{font-style:normal;font-size:12px;font-weight:700;color:var(--text-muted)}
.g2-opt{border-radius:14px;padding:12px 14px;text-align:center;border:1px solid var(--border)}
.g2-opt span{display:block;font-size:12px;font-weight:700}.g2-opt b{display:block;font-size:21px;margin:4px 0 2px;color:var(--text-primary)}.g2-opt small{display:block;font-size:11.5px;color:var(--text-muted);line-height:1.4}
.g2-pk.sip{background:color-mix(in srgb,var(--e) 11%,var(--bg-card));border-color:color-mix(in srgb,var(--e) 40%,transparent)}.g2-opt.sip span{color:var(--e)}
.g2-opt.lump{background:color-mix(in srgb,var(--gd) 9%,var(--bg-card));border-color:color-mix(in srgb,var(--gd) 40%,transparent)}.g2-opt.lump span{color:var(--gd)}
.g2-tot3{grid-template-columns:1fr 1fr 1fr!important}.g2-opts-sum{margin-left:0!important}.g2-or{display:flex;align-items:center;gap:10px;color:var(--text-muted);font-size:11px;font-weight:700;margin:2px 0 2px 36px}.g2-or:before,.g2-or:after{content:"";flex:1;height:1px;background:var(--border)}.g2-more{margin-left:36px;border-top:0!important;padding-top:0!important}
.g2-bk{margin-top:10px}.g2-jars{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px}
.g2-jar{background:var(--bg-inset);border:1px solid var(--border);border-radius:16px;padding:12px}
.g2-jh{text-align:center}.g2-jh svg{display:block;margin:0 auto 6px}.g2-jar .nm{font-size:13px;font-weight:800}.g2-jar .amt{font-size:17px;font-weight:700;color:var(--text-primary);margin:2px 0}.g2-jar .of{font-size:11.5px;color:var(--text-muted)}
.g2-jar.inc .nm{color:#38bdf8}.g2-jar.stb .nm{color:#fbbf24}.g2-jar.gro .nm{color:#34d399}
.g2-jf{margin-top:10px;border-top:1px dashed var(--border);padding-top:8px}.g2-jf div{display:flex;justify-content:space-between;gap:8px;font-size:12px;color:var(--text-secondary);padding:3px 0}.g2-jf b{color:var(--text-primary);font-weight:600;white-space:nowrap}
.g2-pay{padding:12px 14px;border-radius:14px;background:color-mix(in srgb,#34d399 9%,var(--bg-inset));border:1px solid color-mix(in srgb,#34d399 35%,transparent);font-size:13px;color:var(--text-secondary)}.g2-pay>b{display:block;font-size:18px;color:var(--text-primary)}.g2-pay span b{color:var(--text-primary)}
.g2-btl{display:flex;font-size:11.5px;color:var(--text-muted)}.g2-btl div{flex:1;text-align:center;border-top:3px solid var(--border);padding-top:6px}.g2-btl div.on{border-color:#34d399;color:var(--text-primary);font-weight:600}
.g2-flow{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:6px;font-size:11.5px;color:var(--text-muted);text-align:center}
.g2-chip.sip{color:var(--e);background:color-mix(in srgb,var(--e) 14%,transparent)}
.g2-ask{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin:12px 0 4px 36px}.g2-ask>span{font-size:13.5px;font-weight:600;color:var(--text-primary)}
.g2-yes{font-size:13px;font-weight:600;border:0;border-radius:8px;padding:8px 14px;background:#00b386;color:#fff;cursor:pointer}
.g2-lnk{font-size:13px;font-weight:600;border:1px solid var(--border);border-radius:10px;padding:7px 11px;background:transparent;color:var(--text-secondary);cursor:pointer}
.g2-ready{padding-bottom:10px}
.g2-acts{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;margin-top:12px}.g2-acts>span{font-size:12.5px;color:var(--text-muted);margin-right:4px}
.g2-pb{display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border-radius:8px;border:1px solid var(--border);background:var(--bg-card);color:var(--acc,#5fe0bd);font-size:12px;font-weight:600;cursor:pointer;transition:color .15s}[data-theme="light"] .g2-pb{color:#7c3aed}
.g2-pb:hover{color:#99f6e4}.g2-pb.p{color:var(--ok)}
.g2-rh{display:flex;align-items:center;gap:12px}
.g2-ri{width:38px;height:38px;border-radius:10px;flex:none;display:flex;align-items:center;justify-content:center;font-size:18px;background:color-mix(in srgb,var(--due) 14%,var(--bg-inset))}
.g2-rt{flex:1;min-width:0}.g2-rt small{display:block;font-size:11.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--due)}.g2-rt b{display:block;font-size:16px;color:var(--text-primary);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.g2-ra{text-align:right}.g2-ra b{display:block;font-size:19px;color:var(--text-primary)}.g2-ra small{font-size:11.5px;color:var(--text-muted)}
.g2-rk{margin:10px 0 0;font-size:12.5px;color:var(--text-muted);line-height:1.5}
.g2-q{margin:14px 0 8px;font-size:12px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--text-muted)}
.g2-tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.g2-tile{display:flex;flex-direction:column;align-items:center;gap:2px;padding:12px 8px;border-radius:14px;border:1px solid var(--border);background:var(--bg-inset);color:var(--text-primary);cursor:pointer;transition:border-color .15s,background .15s}
.g2-tile:hover{border-color:color-mix(in srgb,var(--acc,#5fe0bd) 55%,transparent)}
.g2-tile i{font-style:normal;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:14px;background:var(--bg-card);margin-bottom:4px}
.g2-tile b{font-size:13.5px}.g2-tile span{font-size:11.5px;color:var(--text-muted)}
.g2-tile.ok{border-color:color-mix(in srgb,var(--ok) 45%,transparent);background:color-mix(in srgb,var(--ok) 8%,var(--bg-inset))}.g2-tile.ok i{background:var(--ok);color:#06281d;font-weight:800}
.g2-wd{margin-top:12px!important;border-top:1px solid var(--border)!important;padding-top:10px!important}
.g2-done{display:grid;grid-template-columns:28px 1fr auto;gap:10px;align-items:center;padding:10px 0;border-top:1px solid var(--border)}.g2-done:first-of-type{border-top:0}
.g2-done b{display:block;font-size:14px;color:var(--text-primary)}.g2-done small{font-size:12px;color:var(--text-muted)}
.g2-flag{width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;background:var(--bg-inset);color:var(--text-muted)}.g2-flag.ok{background:var(--ok);color:#06281d}
.g2-mx{display:flex;flex-wrap:nowrap;align-items:center;gap:12px;margin-top:4px}
.g2-dn{position:relative;width:52px;height:52px;flex:none}.g2-dn span{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1}.g2-dn b{font-size:12.5px;color:var(--text-primary)}.g2-dn small{font-size:8px;color:var(--text-muted);margin-top:2px;text-transform:uppercase;letter-spacing:.04em}
.g2-mts{display:flex;flex-wrap:wrap;gap:8px;flex:1;min-width:0}.g2-mt{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-secondary);background:var(--bg-inset);border:1px solid var(--border);border-radius:10px;padding:6px 10px}
.g2-mt i{width:8px;height:8px;border-radius:50%;flex:none}.g2-mt.e i{background:var(--e)}.g2-mt.d i{background:var(--dt)}.g2-mt.g i{background:var(--gd)}.g2-mt .l{font-weight:600;color:var(--text-primary);min-width:40px}
.g2-mt .v{display:flex;align-items:baseline;gap:3px}.g2-mt .v b{color:var(--text-primary);font-size:13px}.g2-mt .v small{font-size:10.5px;color:var(--text-muted)}.g2-mt .ar{color:var(--text-muted);font-size:11px}
.g2-mt em{font-style:normal;font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:999px}.g2-mt em.ok{color:var(--ok);background:color-mix(in srgb,var(--ok) 13%,transparent)}.g2-mt em.warn{color:var(--warn);background:color-mix(in srgb,var(--warn) 13%,transparent)}
.g2-mt.p{border-style:dashed;background:transparent}.g2-mxn{flex-basis:100%;font-size:12px;color:var(--text-muted)}
.g2-ring{position:relative;width:64px;height:64px;flex:none;color:var(--ok)}.g2-ring.warn{color:var(--warn)}.g2-ring.due{color:var(--due)}.g2-ring span{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1}.g2-ring b{font-size:12.5px;letter-spacing:-.02em;color:var(--text-primary)}.g2-ring small{font-size:7.5px;color:var(--text-muted);margin-top:3px;text-transform:uppercase;letter-spacing:.05em}
.g2-gh{display:flex!important;align-items:center;gap:16px;text-align:left!important;margin-top:4px}.g2-gh h3{margin:0;font-size:16.5px;color:var(--text-primary)}.g2-gh p{margin:3px 0 7px;font-size:12.5px;color:var(--text-muted)}.g2-gt{flex:1;min-width:0}.g2-gt .g2-badge{margin:0;display:inline-block}
.g2-gi{width:46px;height:46px;border-radius:14px;flex:none;display:flex;align-items:center;justify-content:center;font-size:23px;background:color-mix(in srgb,var(--ok) 14%,var(--bg-inset));border:1px solid color-mix(in srgb,var(--ok) 30%,transparent)}.g2-gi.warn{background:color-mix(in srgb,var(--warn) 14%,var(--bg-inset));border-color:color-mix(in srgb,var(--warn) 30%,transparent)}.g2-gi.due{background:color-mix(in srgb,var(--due) 14%,var(--bg-inset));border-color:color-mix(in srgb,var(--due) 30%,transparent)}
.g2-goal.ok{background:color-mix(in srgb,var(--ok) 5%,var(--bg-card));border-color:color-mix(in srgb,var(--ok) 22%,var(--border))}
.g2-goal.warn{background:color-mix(in srgb,var(--warn) 6%,var(--bg-card));border-color:color-mix(in srgb,var(--warn) 28%,var(--border))}
.g2-goal.due{background:color-mix(in srgb,var(--due) 6%,var(--bg-card));border-color:color-mix(in srgb,var(--due) 28%,var(--border))}
.g2-two{display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:start;margin:12px 0 0 36px}.g2-orw{align-self:center;font-style:normal;font-size:11px;font-weight:700;color:var(--text-muted)}
.g2-pk{border:1px solid var(--border)!important;border-radius:12px;background:var(--bg-inset)!important;padding:4px 14px 8px}.g2-pk.sip{border-top:3px solid var(--e)}.g2-pk.buy{border-top:3px solid var(--ok)}
.g2-pkh{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--border);font-size:12.5px;color:var(--text-secondary)}.g2-pkh .g2-chip{padding:3px 7px;flex:none}.g2-pkh b{margin-left:auto;font-size:16px;color:var(--text-primary);white-space:nowrap}.g2-pkh b em{font-style:normal;font-size:11px;color:var(--text-muted)}
.g2-pkf{display:flex;justify-content:space-between;gap:10px;padding:3px 0 3px 12px;font-size:11.5px;color:var(--text-muted);border-left:2px solid var(--border);margin-left:2px}.g2-pkb{margin:6px 0 4px}
.g2-pkr{display:flex;justify-content:space-between;gap:10px;padding:6px 0;font-size:12.5px;color:var(--text-secondary)}.g2-pkr .v{white-space:nowrap;color:var(--text-muted)}.g2-pkr .v b{color:var(--text-primary)}.g2-pkr s{opacity:.7}
.g2-sum3{display:grid;grid-template-columns:1.4fr 1fr;padding-bottom:16px}.g2-sum3.one{grid-template-columns:1fr}
.g2-mixrow{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 14px;margin-top:10px;padding-top:10px;border-top:1px dashed var(--border)}.g2-mixrow .g2-okline{margin:0}
.g2-sum3>div{padding:0 20px;border-left:1px solid var(--border)}.g2-sum3>div:first-child{padding-left:0;border-left:0}.g2-sum3>div:last-child{padding-right:0}
.g2-sum3 .g2-lbl{margin:0 -20px 12px}.g2-sum3>div:first-child .g2-lbl{margin-left:-24px}.g2-sum3>div:last-child .g2-lbl{margin-right:-24px}
.g2-kv{display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding:4px 0;font-size:13px;color:var(--text-muted)}.g2-kv small{font-size:11px}
.g2-kv b{font-size:16px;color:var(--text-primary);white-space:nowrap}.g2-kv b.ok{color:var(--ok)}.g2-kv b.warn{color:var(--warn)}.g2-kv.big b{font-size:20px}
.g2-need{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin-top:8px;padding:8px 10px;border-radius:8px;font-size:13px;color:var(--text-secondary);background:color-mix(in srgb,var(--warn) 9%,transparent);border:1px solid color-mix(in srgb,var(--warn) 30%,transparent)}
.g2-need b{color:var(--text-primary)}.g2-need em{font-style:normal;font-size:11px;font-weight:700;color:var(--text-muted)}
.g2-okline{margin:8px 0 0;font-size:13px;font-weight:600;color:var(--ok)}.g2-okline.warn{color:var(--warn)}
.g2-sum{display:grid;grid-template-columns:1fr 1fr;gap:0;padding-top:0}.g2-sum .g2-lbl{margin:0 -24px 16px}.g2-sum>div:first-child .g2-lbl{margin-right:-20px}.g2-sum>div+div .g2-lbl{margin-left:-20px}.g2-sum>div+div{border-left:1px solid var(--border);padding-left:20px;margin-left:20px}
.g2-tot{display:grid;grid-template-columns:1fr 1fr;gap:12px 10px}.g2-tot span{font-size:12px;color:var(--text-muted)}.g2-tot b{display:block;font-size:19px;color:var(--text-primary);margin-top:3px}.g2-tot small{font-size:11px;color:var(--text-muted)}
.g2-mixw{position:relative}.g2-mix{height:12px;border-radius:7px;background:var(--bg-inset);display:flex;overflow:hidden;margin:6px 0 7px}
.g2-mix i{display:block;height:100%}.g2-mix .e{background:var(--e)}.g2-mix .d{background:var(--dt)}.g2-mix .g{background:var(--gd)}
.g2-plan{position:absolute;top:-3px;width:3px;height:18px;background:var(--text-primary);border-radius:2px;box-shadow:0 0 0 2px var(--bg-card)}
.g2-leg{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12.5px;color:var(--text-secondary)}
.g2-leg span:before{content:"";display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:6px}.g2-leg .e:before{background:var(--e)}.g2-leg .d:before{background:var(--dt)}.g2-leg .g:before{background:var(--gd)}.g2-leg .p:before{background:var(--text-primary);width:3px}
.g2-msg{font-size:13px;font-weight:600;margin-top:10px;padding:8px 11px;border-radius:10px}.g2-msg.ok{background:color-mix(in srgb,var(--ok) 9%,transparent)}.g2-msg.warn{background:color-mix(in srgb,var(--warn) 10%,transparent)}
.g2-free{display:flex;flex-wrap:wrap;gap:14px 28px;align-items:center}.g2-free b{display:block;font-size:26px;color:var(--text-primary)}.g2-free span{font-size:13px;color:var(--text-secondary)}
.g2-ideas{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:14px}.g2-ideas div{background:var(--bg-inset);border-radius:12px;padding:11px 12px;font-size:13.5px;color:var(--text-primary)}.g2-ideas span{display:block;font-size:12px;color:var(--text-muted);margin-top:4px;line-height:1.4}
.g2-road{position:relative;padding:8px 0 16px;width:100%;max-width:900px;margin:0 auto}
.g2-road:before{content:"";position:absolute;left:50%;transform:translateX(-50%);top:0;bottom:0;width:18px;border-radius:10px;background:color-mix(in srgb,var(--text-muted) 22%,transparent)}
.g2-road:after{content:"";position:absolute;left:50%;transform:translateX(-50%);top:8px;bottom:8px;width:2px;background:repeating-linear-gradient(color-mix(in srgb,var(--text-primary) 40%,transparent) 0 10px,transparent 10px 20px)}
.g2-now{position:relative;z-index:1;width:max-content;margin:0 auto 44px;background:var(--bg-card);border:1px solid var(--border);border-radius:999px;padding:7px 14px;font-size:12.5px;color:var(--text-secondary)}
.g2-yr{position:relative;z-index:3;margin:0 auto -30px;width:64px;height:64px;border-radius:50%;background:var(--bg-base);border:3px solid var(--ok);display:flex;flex-direction:column;align-items:center;justify-content:center;box-shadow:0 0 0 6px var(--bg-base)}
.g2-yr.w{border-color:var(--warn)}.g2-yr.due{border-color:var(--due)}.g2-yr i{font-style:normal;font-size:18px;line-height:1}.g2-yr b{font-size:13px;color:var(--text-primary);margin-top:2px}
.g2-grp{position:relative;z-index:1;margin-bottom:64px}.g2-grp .g2-goal+.g2-goal{margin-top:36px}
.g2-goal{padding-top:40px}
.g2-badge{display:inline-block;margin-top:8px;font-size:12px;font-weight:700;border-radius:999px;padding:5px 10px}
.g2-badge.ok{background:color-mix(in srgb,var(--ok) 14%,transparent)}.g2-badge.warn{background:color-mix(in srgb,var(--warn) 14%,transparent)}.g2-badge.due{color:var(--due);background:color-mix(in srgb,var(--due) 14%,transparent)}
.g2-prog{display:flex;align-items:center;gap:10px;margin:14px 0 4px}.g2-prog>div{flex:1;height:8px;border-radius:5px;background:var(--bg-inset);overflow:hidden}.g2-prog i{display:block;height:100%;border-radius:5px;background:var(--ok)}
.g2-goal.warn .g2-prog i{background:var(--warn)}.g2-goal.due .g2-prog i{background:var(--due)}.g2-prog b{font-size:13px;color:var(--text-primary)}
.g2-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0}.g2-stats.five{grid-template-columns:repeat(5,1fr)}.g2-stats b em{font-style:normal;font-size:11.5px;color:var(--text-muted);margin-left:2px}
.g2-stats>div.fr:before{background:var(--ok);opacity:1}.g2-all .g2-lbl{margin-bottom:0}.g2-sumf{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}.g2-sumf .g2-link{font-size:12.5px}
.g2-stats>div{position:relative;background:var(--bg-inset);border:1px solid var(--border);border-radius:12px;padding:10px 12px 10px 14px;overflow:hidden}.g2-stats>div:before{content:"";position:absolute;left:0;top:10px;bottom:10px;width:3px;border-radius:0 3px 3px 0;background:var(--text-muted);opacity:.5}
.g2-stats>div.hv:before{background:var(--e);opacity:1}.g2-stats>div.nd:before{background:var(--dt);opacity:1}.g2-stats>div.gp.ok:before{background:var(--ok);opacity:1}.g2-stats>div.gp.warn:before{background:var(--warn);opacity:1}.g2-stats>div.tg:before{background:var(--gd);opacity:1}
.g2-stats>div.gp.warn{background:color-mix(in srgb,var(--warn) 8%,var(--bg-inset))}.g2-stats>div.gp.ok{background:color-mix(in srgb,var(--ok) 7%,var(--bg-inset))}
.g2-stats span{display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--text-muted)}.g2-stats span i{font-style:normal;font-size:10px;width:16px;height:16px;border-radius:5px;display:inline-flex;align-items:center;justify-content:center;background:var(--bg-card);color:var(--text-secondary)}.g2-stats b{display:block;font-size:15.5px;margin-top:5px;color:var(--text-primary);white-space:nowrap}.g2-stats small{display:block;font-size:11px;color:var(--text-muted);margin-top:2px}
.g2-stats b.ok{color:var(--ok)}.g2-stats b.warn{color:var(--warn)}
.g2-sip{margin-top:12px;font-size:13px;color:var(--text-secondary);display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px}.g2-sip b{color:var(--text-primary)}
.g2 details{margin-top:12px;border-top:1px solid var(--border);padding-top:10px}
.g2 summary{cursor:pointer;font-size:13px;font-weight:600;color:var(--acc,#5fe0bd);list-style:none;display:flex;justify-content:space-between}
.g2 summary::-webkit-details-marker{display:none}.g2 summary:after{content:"Show ▾";color:var(--text-muted);font-weight:500}.g2 details[open]>summary:after{content:"Hide ▴"}
.g2-fd{display:grid;grid-template-columns:1fr auto;gap:2px 10px;padding:9px 0;border-top:1px solid var(--border)}.g2-fd:first-of-type{border-top:0}
.g2-fd b{font-size:13.5px;font-weight:600;color:var(--text-primary)}.g2-fd .v{font-size:13.5px;font-weight:700;color:var(--text-primary);text-align:right}.g2-fd small{font-size:12px;color:var(--text-muted)}
.g2-tag{font-size:11px;font-weight:700;border-radius:6px;padding:2px 6px;margin-left:6px}
.g2-tag.e{color:var(--e);background:color-mix(in srgb,var(--e) 14%,transparent)}.g2-tag.d{color:var(--dt);background:color-mix(in srgb,var(--dt) 14%,transparent)}.g2-tag.g{color:var(--gd);background:color-mix(in srgb,var(--gd) 14%,transparent)}.g2-tag.l{color:var(--text-secondary);background:var(--bg-inset)}
 .g2-curve{position:absolute;inset:0;width:100%;height:100%;z-index:0;overflow:visible;pointer-events:none}.g2-curve path{fill:none;stroke-linecap:round}
.g2-curve .bed{stroke:color-mix(in srgb,var(--text-muted) 22%,transparent);stroke-width:18}.g2-curve .mid{stroke:color-mix(in srgb,var(--text-primary) 40%,transparent);stroke-width:2;stroke-dasharray:10 10}
.g2-road.curvy{max-width:1040px}.g2-road.curvy:before,.g2-road.curvy:after{display:none}
.g2-road.curvy .g2-grp{width:60%;margin-left:auto;margin-right:auto}.g2-road.curvy .side-l .g2-grp{margin-left:0}.g2-road.curvy .side-r .g2-grp{margin-right:0}
.g2-road.curvy .side-l .g2-yr{margin-left:calc(30% - 32px)}.g2-road.curvy .side-r .g2-yr{margin-left:calc(70% - 32px)}
.g2-road.curvy .g2-now{transform:translateX(-50%);margin-left:50%}.g2-road.curvy .g2-now.side-l{margin-left:30%}.g2-road.curvy .g2-now.side-r{margin-left:70%}
.g2-road.curvy .g2-grp{margin-bottom:170px}.g2-road.curvy .g2-now{margin-bottom:40px}.g2-road.curvy .g2-now.after{margin-top:-60px}.g2-road.curvy{padding-top:40px}
.g2-pulse{animation:g2p 2.2s ease-out 3;border-color:color-mix(in srgb,#5fe0bd 55%,var(--border))}
@keyframes g2p{0%{box-shadow:0 0 0 0 color-mix(in srgb,#5fe0bd 55%,transparent)}70%{box-shadow:0 0 0 8px transparent}100%{box-shadow:0 0 0 0 transparent}}
@media(prefers-reduced-motion:reduce){.g2-pulse{animation:none}}
.g2-wdl{margin-top:8px;border-top:1px solid var(--border)}
.g2-sold{flex-basis:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-top:10px;border-top:1px dashed var(--border-light);font-size:12.5px;color:var(--text-secondary)}
.g2-rdy{margin-top:12px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border:1px solid color-mix(in srgb,var(--due) 35%,var(--border));border-radius:12px;padding:12px 14px;background:color-mix(in srgb,var(--due) 6%,var(--bg-inset))}
.g2-rdy>div>b{display:block;font-size:14px;color:var(--due)}.g2-rdy>div>span{display:block;font-size:12px;color:var(--text-muted);margin-top:3px}
.g2-wdmh{font-size:13.5px;color:var(--text-secondary);margin:0 0 6px}.g2-wdmh b{color:var(--text-primary)}.g2-wdf{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.g2-shs{margin-top:14px;padding-top:14px;border-top:1px dashed var(--border)}.g2-all .g2-two{margin-left:0}.g2-all .g2-step{padding:0;border:0}
.g2-bkh{display:flex;justify-content:flex-end;margin-bottom:8px}
.g2-mv{padding:14px 0 6px}.g2-mv+.g2-mv{border-top:1px solid var(--border)}
.g2-mvh{display:flex;align-items:center;gap:12px}.g2-mvi{width:40px;height:40px;border-radius:12px;flex:none;display:flex;align-items:center;justify-content:center;font-size:20px;background:var(--bg-inset);border:1px solid var(--border)}
.g2-mvt{flex:1;min-width:0}.g2-mvt small{display:block;font-size:12px;font-weight:600;color:var(--text-muted)}.g2-mvt b{display:block;font-size:16px;color:var(--text-primary);margin:4px 0}.g2-mvt span{display:block;font-size:12.5px;line-height:1.45;color:var(--text-secondary)}
.g2-mva{text-align:right}.g2-mva b{display:block;font-size:18px;color:var(--text-primary)}.g2-mva small{font-size:11px;color:var(--text-muted)}
.g2-mv .g2-two{margin-left:0}.g2-pk.sell{border-top:3px solid var(--sell)!important}.g2-pkr small{display:block;font-size:11px;color:var(--text-muted);margin-top:1px}
.g2-hiw{margin-top:14px;padding-top:14px;border-top:1px solid var(--border)}.g2-hiwh{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--text-muted);margin-bottom:10px}
.g2-ract:empty{display:none}
div:has(> .g2-grp .g2-lrow.due) > .g2-yr{border-color:var(--warn);animation:g2due 2.4s ease-in-out infinite}
.g2-goal:has(.g2-lrow.due) .g2-gt::after{content:"● Refill due";display:inline-block;margin-left:6px;font-size:12px;font-weight:700;color:var(--warn);background:color-mix(in srgb,var(--warn) 12%,transparent);border-radius:999px;padding:5px 10px;animation:g2blink 1.6s ease-in-out infinite}
.g2-lrow{width:100%;display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:12px;padding:10px 0 0;border:0;border-top:1px solid var(--border);background:none;cursor:pointer;text-align:left;font-size:13px;font-weight:600;color:var(--acc,#5fe0bd)}
.g2-lrow em{font-style:normal;font-weight:500;color:var(--text-muted);white-space:nowrap}.g2-lrow small{display:block;font-size:11.5px;font-weight:500;color:var(--text-muted);margin-top:2px}
.g2-lrow.due{margin-top:12px;padding:10px 12px;border:1px solid color-mix(in srgb,var(--warn) 45%,var(--border));border-radius:10px;background:color-mix(in srgb,var(--warn) 8%,var(--bg-inset));color:var(--warn);animation:g2due 2.4s ease-in-out infinite}
.g2-lrow.due em{color:var(--warn);font-weight:700}
.g2-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--warn);margin-right:8px;vertical-align:middle;animation:g2blink 1.2s ease-in-out infinite}
@keyframes g2due{0%,100%{box-shadow:0 0 0 0 color-mix(in srgb,var(--warn) 0%,transparent)}50%{box-shadow:0 0 0 4px color-mix(in srgb,var(--warn) 22%,transparent)}}
@keyframes g2blink{0%,100%{opacity:1}50%{opacity:.25}}
@media(prefers-reduced-motion:reduce){.g2-lrow.due,.g2-dot{animation:none}}
.g2-pills{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px;padding-top:14px;border-top:1px solid var(--border)}
.g2-pill{display:inline-flex;align-items:center;gap:6px;padding:8px 12px;font-size:12px;font-weight:600;color:var(--acc,#5fe0bd);background:var(--bg-card);border:1px solid var(--border);border-radius:8px;cursor:pointer;transition:color .15s,border-color .15s}[data-theme="light"] .g2-pill{color:#7c3aed}
.g2-pill:hover{color:#99f6e4}.g2-pill.on{border-color:color-mix(in srgb,#5fe0bd 55%,var(--border))}.g2-pill .cv{transition:transform .2s;opacity:.7}.g2-pill.on .cv{transform:rotate(180deg)}
.g2-open{margin-top:10px;padding:4px 12px 10px;border:1px solid var(--border);border-radius:12px;background:var(--bg-inset)}
.g2-dlg{display:block;gap:0}
.g2-stats>button.inc{grid-column:1/-1;display:flex;align-items:baseline;gap:10px;text-align:left;cursor:pointer;font:inherit;color:inherit;background:var(--bg-inset);border:1px solid var(--border);border-radius:12px;padding:10px 14px}.g2-stats>button.inc b{margin:0}.g2-stats>button.inc small{margin-left:auto}.g2-stats>button.inc:hover{border-color:color-mix(in srgb,#5fe0bd 55%,var(--border))}.g2-stats>button.inc small{color:var(--acc,#5fe0bd)}
.g2-lock{margin-top:10px;padding:10px 12px;border:1px dashed var(--border);border-radius:12px;font-size:12.5px;color:var(--text-secondary)}.g2-lock b{display:block;color:var(--text-primary);margin-bottom:2px}.g2-lock small{display:block;color:var(--text-muted);margin-top:4px}
.g2-pkn{display:inline;font-size:11px;color:var(--text-muted);font-weight:500}.g2-pf{font-style:normal;margin-right:6px;opacity:.8}
.g2-top:not(:has(.g2-jump)){display:none}.g2-lblb{flex-wrap:wrap;gap:8px;align-items:center;padding-top:9px!important;padding-bottom:9px!important}.g2-lblb .g2-acts2{text-transform:none;letter-spacing:normal}.g2-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}.g2-onc{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}.g2-acts2{display:flex;flex-wrap:wrap;gap:8px;margin-left:auto}
.g2-jump{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;font-size:12px;font-weight:600;color:var(--warn);background:color-mix(in srgb,var(--warn) 9%,var(--bg-card));border:1px solid color-mix(in srgb,var(--warn) 40%,var(--border));border-radius:999px;cursor:pointer}
[data-theme="light"] .g2-chip.sell,[data-theme="light"] .g2-chip.buy,[data-theme="light"] .g2-chip.wd,[data-theme="light"] .g2-chip.sip{background:color-mix(in srgb,currentColor 9%,#fff)}[data-theme="light"] .g2-chip.sell{color:#9f1239}[data-theme="light"] .g2-chip.buy{color:#065f46}
/* calm palette: neutral surfaces, one status colour per card */
.g2-goal.ok,.g2-goal.warn,.g2-goal.due{background:var(--bg-card);border-color:var(--border)}
.g2-gi,.g2-gi.warn,.g2-gi.due{background:var(--bg-inset);border:1px solid var(--border)}
.g2-stats>div,.g2-stats>div.gp.ok,.g2-stats>div.gp.warn{background:var(--bg-inset);border:1px solid var(--border);padding:11px 14px}
.g2-stats>div:before{display:none}.g2-stats span i{display:none}.g2-stats span{font-size:11.5px;letter-spacing:.02em}
.g2-stats b{font-size:16px;font-weight:600}.g2-stats b.ok{color:var(--ok)}.g2-stats b.warn{color:var(--warn)}
.g2-badge.warn{color:var(--warn);background:color-mix(in srgb,var(--warn) 12%,transparent)}.g2-badge.ok{color:var(--ok);background:color-mix(in srgb,var(--ok) 12%,transparent)}
.g2-mx2{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;font-size:13px;color:var(--text-secondary);padding:2px 2px 0}.g2-mx2 .k{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--text-muted)}
.g2-mx2 b{color:var(--text-primary);font-weight:600}.g2-mx2 small{color:var(--text-muted);font-size:12px}.g2-mx2 .sep{width:1px;height:14px;background:var(--border)}
.g2-mx2 em{font-style:normal;font-size:12px;font-weight:600;margin-left:auto}.g2-mx2 em.ok{color:var(--ok)}.g2-mx2 em.warn{color:var(--warn)}.g2-mx2 em.soft{color:var(--text-muted);font-weight:500}.g2-mx2 .g2-mxn{flex-basis:100%;margin-top:2px}.g2-mx2 .g2-mxn{color:var(--text-muted)}
@media(max-width:640px){
 .g2-mvh{flex-wrap:wrap;align-items:flex-start}.g2-mvt{flex:1 1 calc(100% - 52px)}.g2-mva{width:100%;padding-left:52px;text-align:left;display:flex;gap:6px;align-items:baseline}.g2-mva b{display:inline}
 .g2-gh{gap:10px;margin-top:34px}.g2-gt{padding-right:4px}.g2-gi{width:40px;height:40px;font-size:20px}.g2-ring{transform:scale(.85)}.g2-mt{padding:4px 7px;font-size:11.5px}
 .g2-two{grid-template-columns:1fr;margin-left:0}.g2-orw{text-align:center}
 .g2-sum3,.g2-sum3.one{grid-template-columns:1fr}.g2-sum3>div{padding:0;border-left:0}.g2-sum3>div+div{border-top:1px solid var(--border);margin-top:14px}.g2-sum3 .g2-lbl,.g2-sum3>div:first-child .g2-lbl,.g2-sum3>div:last-child .g2-lbl{margin:0 -16px 12px}
 .g2-card{padding:0 16px 16px}.g2-lbl{margin:0 -16px 14px;padding:12px 16px;font-size:12.5px}.g2-sum .g2-lbl{margin:0 -16px 14px}.g2-sum>div:first-child .g2-lbl{margin-right:-16px}.g2-sum>div+div .g2-lbl{margin:0 -16px 14px}
 .g2-goal{padding-top:48px}.g2-ask{margin-left:0}.g2-acts>span{width:100%}.g2-pb{padding:0 10px}
 .g2-jars{grid-template-columns:1fr}.g2-jh{display:flex;align-items:center;gap:12px;text-align:left}.g2-jh svg{margin:0}.g2-flow{grid-template-columns:1fr;text-align:left}
 .g2-tot3{grid-template-columns:1fr 1fr!important}.g2-or,.g2-more{margin-left:0}
 .g2-card{padding:14px;border-radius:16px}.g2-sum{grid-template-columns:1fr}.g2-sum>div+div{border-left:0;padding-left:0;margin-left:0;border-top:1px solid var(--border);padding-top:14px;margin-top:14px}
 .g2-stats,.g2-stats.five{grid-template-columns:1fr 1fr}.g2-stats.five>div.fr{grid-column:span 2}.g2-ideas,.g2-choices{grid-template-columns:1fr}.g2-opts{grid-template-columns:1fr}.g2-opts em{text-align:center}
 .g2-row{grid-template-columns:70px 1fr;padding-left:0}.g2-v{grid-column:2;text-align:left}.g2-how,.g2-choices,.g2-opts{margin-left:0}
 .g2-yr{width:56px;height:56px}.g2-grp{margin-bottom:48px}.g2-grp .g2-goal+.g2-goal{margin-top:28px}.g2-now{margin-bottom:34px}
}

.g2-lbl{text-transform:none;letter-spacing:normal}
.g2-in{border:0;border-top:1px solid var(--border);border-radius:0;background:transparent;box-shadow:none;padding:4px 16px 16px}
.g2-tl{display:flex;align-items:flex-start;overflow-x:auto;padding:14px 10px 12px;background:var(--bg-card);border:1px solid var(--border);border-radius:14px}
.g2-tl-stop{flex:1 1 0;min-width:118px;display:flex;flex-direction:column;align-items:center;gap:3px;text-align:center;position:relative;padding:0 6px;background:none;border:0;color:var(--text-primary);cursor:pointer}
.g2-tl-stop:before{content:"";position:absolute;top:38px;left:0;right:0;height:2px;background:var(--border)}
.g2-tl-stop:first-child:before{left:50%}.g2-tl-stop:last-child:before{right:50%}
.g2-tl-stop>b{font-size:13px;font-weight:700;color:var(--text-secondary)}
.g2-tl-dot{position:relative;z-index:1;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font-size:16px;background:var(--bg-card);border:2px solid #34d399}
.g2-tl-stop.warn .g2-tl-dot{border-color:#fbbf24}.g2-tl-stop.due .g2-tl-dot{border-color:#38bdf8}
.g2-tl-stop.now{cursor:default}.g2-tl-stop.now .g2-tl-dot{border-color:#00b386;border-style:dashed}.g2-tl-stop.now>b{color:#5fe0bd}
.g2-tl-name{max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;font-weight:600}
.g2-tl-stop small{font-size:11px;color:var(--text-dim)}.g2-tl-stop.warn small{color:#fbbf24}
.g2-tl-stop:not(.now):hover .g2-tl-name{text-decoration:underline;text-underline-offset:3px}
.g2-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
@media(max-width:900px){.g2-grid{grid-template-columns:1fr}}
.g2-grid .g2-goal{padding-top:16px;margin:0}
.g2-grid .g2-goal+.g2-goal{margin-top:0}
.g2-grid .g2-stats{gap:6px;margin:10px 0 8px}
.g2-grid .g2-stats>div{padding:7px 9px 7px 11px;border-radius:10px}
.g2-grid .g2-stats.g2-st5{grid-template-columns:repeat(3,minmax(0,1fr))}
.g2-cnote{margin:2px 0 6px;font-size:12px;line-height:1.45;color:var(--text-muted)}.g2-cnote.warn{color:#fbbf24}
.g2-prio{display:inline-block;margin-left:6px;font-size:11.5px;font-weight:600;color:var(--text-muted);border:1px solid var(--border);border-radius:999px;padding:3px 9px;vertical-align:middle}
.g2-in .g2-shs{margin-top:0;padding-top:0;border-top:0}
.g2-prio.High{color:#fb7185;border-color:color-mix(in srgb,#fb7185 40%,transparent)}
`
