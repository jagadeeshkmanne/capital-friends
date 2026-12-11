// The Goals page (one page): the summary card → To do (quiet lines that open in place) → the goals on a one-row
// timeline (nearest first) → a compact card per goal in the same order, 2 per row.
// Numbers come from the goals pool (Money for goals), buildGoalPlan (pool mode), familyPlan and goalTodo.
import { goalStatus, goalIcon, monthsPast, agoText } from '../../utils/goalStatus'
import { useState, useRef, useLayoutEffect, useEffect, createContext, useContext } from 'react'
import { formatINR, splitFundName } from '../../data/familyData'
import Modal from '../../components/Modal'
import { List, Layers, Pencil, ChevronRight, ChevronDown, Wallet, Flag, Target, Repeat, Scale, PiggyBank, ArrowLeftRight, TrendingUp, ListChecks, TreePalm, TrendingDown, UserCheck } from 'lucide-react'
import PageSummary from '../../components/PageSummary'
import { RetirementActions } from './RetirementBucketsPage'
import { bucketCheck, lastsYears, bucketReminders } from '../../utils/bucketCheck'
import { readIncomePlan, readIncomeLog, readRefillLog, incomeStatus, defaultIncomePlan, lastRefill } from '../../utils/incomePlan'
import { useData } from '../../context/DataContext'
import * as api from '../../services/api'
import { classifyRetirementHolding, getRetirementExpenseBasis } from '../../utils/retirementBuckets'
import { lockGroups } from '../../utils/goalLockView'
import { lockNeed } from '../../utils/goalSetAside'
import { useLastImport } from '../../hooks/useLastImport'
import { goalToday } from '../../utils/familyRoad'
import { FAMILY_BAND } from '../../utils/familyPlan'
import { GLIDE_PATH } from '../../data/glidePath'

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
  const [tab, setTab] = useState(() => { try { return new URLSearchParams(window.location.search).get('tab') === 'month' ? 'month' : 'goals' } catch { return 'goals' } })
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

  // what waits this month, for all goals: Rebalance (one line, its steps inside), Close the gap, Withdraw a goal
  const dueGoals = dueOf(live, readyOf)
  const nMonth = monthCount({ steps, shortStep, readyOf, live })
  const firstTodo = steps.length ? `Rebalance: move ${moveText(steps)}` : shortStep ? `Close the gap: ${L(shortStep.gap)} short` : dueGoals.length ? `Withdraw: ${mt(dueGoals[0].goal.goalName)}` : ''
  const chips = [...Object.values(readyOf).map((r) => <button key={r.goal.goalId} type="button" className="g2-jump" onClick={() => setTab('month')}>{icon(r.goal)} {mt(r.goal.goalName)}: ready to withdraw ›</button>),
    ...live.filter((p) => p.isRet).map((p) => <RetirementActions key={p.goal.goalId} goal={p.goal} slot="chip" />)]

  return (
    <AsideCtx.Provider value={pool?.aside || {}}><div className="g2 g2-page">
      <style>{GOALS_HOME_CSS}</style>

      {/* 1. All goals together on one slim line */}
      <GoalsStrip cells={[
        { label: 'Set aside for goals', value: L(has), note: short > 1000 ? `of ${L(need)} needed today` : 'all they need today' },
        { label: 'Gap', value: short > 1000 ? `${L(short)} short` : 'On track', note: short > 1000 ? 'see Close the gap' : 'nothing to add', tone: short > 1000 ? 'warn' : 'ok' },
        { label: 'SIPs a month', value: L(todo.runningSip), note: todo.runningContrib > 0 ? `+ ${L(todo.runningContrib)} into EPF / PPF / NPS` : 'all portfolios' },
        famMix && { label: 'Equity · debt now', value: `${mixEq}% · ${famMix.d}%`,
          note: mixPlan != null ? `target ${mixPlan}% · ${Math.max(0, 100 - mixPlan)}%${fam?.status !== 'steps' && Math.abs(mixEq - mixPlan) >= 1 ? ' · no move needed' : ''}` : undefined, tone: fam?.status === 'steps' ? 'warn' : '' },
        extra > 1000 && { label: 'Free money', value: L(extra), note: `${extraEq}% equity · not needed yet` },
      ]} />

      {/* 2. something to do this month: one line that opens it */}
      {nMonth > 0 && tab !== 'month' && (
        <button type="button" className="g2-nudge" onClick={() => setTab('month')}>
          <i className="g2-num">{nMonth}</i><span><b>Action needed this month:</b> {firstTodo}{nMonth > 1 ? ` · +${nMonth - 1} more` : ''}</span><em>See {nMonth > 1 ? 'them' : 'it'} ›</em>
        </button>
      )}

      {/* 3. tabs, the page's buttons on the right of the tab line */}
      <div className="g2-tabs">
        <GoalTabs value={tab} onChange={setTab} options={[['goals', 'Goals', live.length], ['month', nMonth ? 'Action needed' : 'This month', nMonth || null, nMonth ? 'warn' : ''], closed.length > 0 && ['done', 'Completed', closed.length], ['help', 'How it works']]} />
        <div className="g2-acts2">{chips}{actions}</div>
      </div>

      {tab === 'goals' && <GoalsTable rows={groups.flatMap((x) => x.ps)} mt={mt} navigate={navigate} shortN={shortN} fam={fam} />}
      {tab === 'month' && <ThisMonth steps={steps} shortStep={shortStep} readyOf={readyOf} live={live} fam={fam} mt={mt} pname={pname} closeGoal={closeGoal} navigate={navigate} />}
      {tab === 'help' && <GoalsHelp live={live} fam={fam} mt={mt} />}
      {tab === 'done' && (
        <div className="gl-tbl g2-donel">
          {closed.map((g) => { const nm = String(g.notes || ''); const used = /withdrawn/i.test(nm); const when = (nm.match(/(?:Withdrawn|Not needed) on ([0-9/.-]+)/i) || [])[1]; const usedAmt = (nm.match(/used (₹[\d,]+)/) || [])[1]; return (
            <div key={g.goalId} className="g2-done"><span className={`g2-flag ${used ? 'ok' : ''}`}>{used ? '✓' : '–'}</span>
              <div><b>{icon(g)} {mt(g.goalName)}</b><small>{used ? (usedAmt ? `Completed · used ${usedAmt}` : 'Completed · money used') : 'Closed · not needed'}{when ? ` · ${when}` : ''}</small></div>
              <span className="g2-v">{L(g.targetAmount)}</span></div>) })}
        </div>
      )}
      <p className="g2-hint g2-foot">Steps come from your own funds, each goal's timeline and the app's glide path. Not investment advice.</p>
    </div></AsideCtx.Provider>
  )
}

/** Underline tabs (the same as Need money). options: [[key, label, count?, tone?]]; tone 'warn' makes the count amber. */
export function GoalTabs({ value, onChange, options }) {
  return (
    <div className="gd-tabs" role="tablist">
      {options.filter(Boolean).map(([k, label, n, tone]) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} className={tone ? `t-${tone}` : undefined} onClick={() => onChange(k)}>{label}{n != null ? <i className={tone || ''}>{n}</i> : null}</button>
      ))}
    </div>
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
      <p className="g2-hint">{retired ? 'You spend only from Income. Once a year a Refill plan shows on this card (sell units from Stability → into your savings account or liquid fund). After a market fall it says: don\'t sell Growth this year.' : p.bucketMode ? 'In the last 5 years the app fills Stability first, then Income in the last 2 years: a little each quarter, only when the market is good (the step shows on this card).' : `Until ${yearOf(p.goal) - 5} everything grows together; then the app starts filling the jars.`}</p>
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
function TodoLine({ tone, icon: I, title, text, action, children, n }) {
  const [open, setOpen] = useState(false)
  const T = tone === 'amber' ? { box: 'border-amber-500/20 bg-amber-500/[0.06]', fg: 'text-amber-400' } : { box: 'border-sky-500/20 bg-sky-500/[0.06]', fg: 'text-sky-400' }
  return (
    <div className={`overflow-hidden rounded-lg border ${T.box}`}>
      <div className="flex items-center gap-3 px-3.5 py-2">
        {n != null && <span className="g2-num">{n}</span>}
        <I size={15} className={`shrink-0 ${T.fg}`} />
        <p className="min-w-0 flex-1 line-clamp-2 sm:truncate text-[13px] leading-snug text-[var(--text-muted)]" title={[title, text].filter(Boolean).join(' · ')}>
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
/**
 * Today for all the money for goals: what it should hold and holds, in three parts — equity, debt that any goal can
 * use, and EPF / PPF / NPS (retirement only, never sold) — plus retirement's buckets when it follows them.
 * The steps in This month only move between the first two.
 */
export function TodayAll({ fam }) {
  const s = fam?.split
  if (!s || !(fam.P > 0 || s.buckets > 0)) return null
  const all = fam.P, pc = (x) => (all > 0 ? `${Math.round((x / all) * 100)}%` : '')   // of all the money in the check, EPF included
  const off = fam.status === 'steps'
  // more or less than the target: amber only when it is outside the band (the Rebalance step moves it)
  const tiny = Math.max(1000, all * 0.005)
  const diff = (x) => (Math.abs(x) < tiny ? <span className="ta-x ok">✓ on target</span>
    : off ? <span className="ta-x off"><b>{L(Math.abs(x))} {x > 0 ? 'too much' : 'too little'}</b></span>
    : <span className="ta-x">{L(Math.abs(x))} {x > 0 ? 'more' : 'less'} · no move needed</span>)
  return (
    <div className="ta-t">
      <span className="ta-hd" /><span className="ta-hd">Target</span><span className="ta-hd">Now</span><span className="ta-hd">Difference</span>
      <span className="ta-l"><b className="e">Equity</b><small>equity funds and stocks</small></span>
      <span className="ta-v"><b>{L(s.eqNeed)}</b><small>{pc(s.eqNeed)}</small></span><span className={`ta-v${off ? ' off' : ''}`}><b>{L(s.eqHave)}</b><small>{pc(s.eqHave)}</small></span>{diff(s.eqHave - s.eqNeed)}
      <span className="ta-l"><b className="d">Debt you can use</b><small>debt and liquid funds, FDs, cash</small></span>
      <span className="ta-v"><b>{L(s.debtNeed)}</b><small>{pc(s.debtNeed)}</small></span><span className={`ta-v${off ? ' off' : ''}`}><b>{L(s.debtHave)}</b><small>{pc(s.debtHave)}</small></span>{diff(s.debtHave - s.debtNeed)}
      {s.locked > 1 && <>
        <span className="ta-l"><b className="k">EPF / PPF / NPS</b><small>retirement only · counted as debt · never sold</small></span>
        <span className="ta-v"><b>{L(s.locked)}</b><small>{pc(s.locked)}</small></span><span className="ta-v"><b>{L(s.locked)}</b><small>{pc(s.locked)}</small></span><span className="ta-x">stays as it is</span>
      </>}
      {s.buckets > 1 && <>
        <span className="ta-l"><b className="k">Retirement buckets</b><small>follows its own 3 buckets: see the goal</small></span>
        <span className="ta-v"><b>{L(s.buckets)}</b></span><span className="ta-v"><b>{L(s.buckets)}</b></span><span className="ta-x">its own refill steps</span>
      </>}
    </div>
  )
}

/** A goal's target today as one bar: equity (green) and debt (blue), the % in words under it. */
function TargetBar({ ep, eq, debt, note }) {
  return (
    <span className="gl-tg">
      <span className="gl-sb" aria-hidden="true"><i className="e" style={{ width: `${ep}%` }} /><i className="d" style={{ width: `${100 - ep}%` }} /></span>
      <b><em className="e">{ep}% equity</em> · <em className="d">{100 - ep}% debt</em></b>
      <small>{L(eq)} · {L(debt)}{note ? ` · ${note}` : ''}</small>
    </span>
  )
}

function GoalsTable({ rows, mt, navigate, shortN, fam }) {
  const sp = fam?.split
  const ep = sp && fam.P > 0 ? Math.round((sp.eqNeed / fam.P) * 100) : null
  return (
    <div className="gl-tbl gl-tbl2">
      <div className="gl-h">
        <span>Goal{shortN ? ` · ${shortN} short` : ''}</span><span>Set aside today</span><span className="gl-hl">Target today</span><span>Status</span><span />
      </div>
      {rows.map((p) => <GoalRow key={p.goal.goalId} p={p} mt={mt} navigate={navigate} />)}
      {sp && fam.P > 0 && (
        <div className="gl-row gl-tot">
          <div className="gl-main">
            <span className="gl-g"><span className="gl-ic">Σ</span><span className="gl-nm"><b>All goals</b><small>{sp.buckets > 1 ? `plus retirement's buckets ${L(sp.buckets)}` : 'what all the money should hold today'}</small></span></span>
            <span className="gl-c"><b>{L(fam.P)}</b></span>
            {ep != null ? <TargetBar ep={ep} eq={sp.eqNeed} debt={sp.debtNeed + sp.locked} note={sp.locked > 1 ? `EPF / PPF / NPS ${L(sp.locked)}` : ''} /> : <span />}
            <span className={`gl-c gl-st ${fam.status === 'steps' ? 'warn' : 'ok'}`}><b>{fam.status === 'steps' ? 'Rebalance' : 'On target'}</b><small>{fam.status === 'steps' ? 'see This month' : 'nothing to move'}</small></span>
            <span />
          </div>
        </div>
      )}
    </div>
  )
}

function GoalRow({ p, mt, navigate }) {
  const g = p.goal, gs = goalStatus(p), due = gs.due
  const t = goalToday(p)
  const exp = Number(g.monthlyExpenses) || 0
  const income = !p.isRet ? null : gs.retired ? `about ${L((p.has * 0.04) / 12)} a month` : `${L(exp > 0 ? getRetirementExpenseBasis(g).monthlyExpense : (p.target * 0.04) / 12)} a month`
  const goalLine = p.isRet ? `${monthYear(g)} · ${gs.when} · ${income}` : `${monthYear(g)} · ${gs.when} · goal ${L(p.target)}${g.payYears > 1 ? ` over ${g.payYears} yrs` : ''}`
  const shortNow = p.state === 'short' && p.years > 0
  const ep = t.has > 0 && t.needEq != null ? Math.round((t.needEq / t.has) * 100) : null
  const b = t.buckets
  return (
    <div id={`goal-${g.goalId}`} className={`gl-row ${gs.tone}`}>
      <button type="button" className="gl-main" onClick={() => navigate(`/goals/plan/${encodeURIComponent(g.goalId)}`, { state: { cfFrom: 'goals' } })} title={`${g.goalName}: open it`}>
        <span className="gl-g"><span className="gl-ic">{icon(g)}</span>
          <span className="gl-nm"><b>{mt(g.goalName)}</b><small>{goalLine}{g.familyMemberName ? ` · ${mt(g.familyMemberName)}` : ''}</small></span></span>
        <span className="gl-c"><b>{p.has >= 1 ? L(p.has) : '₹0'}</b><small>{shortNow ? `of ${L(p.need)} needed` : due ? 'locked for it' : 'all it needs today'}</small></span>
        {b ? <span className="gl-tg"><b className="gl-bk">3 buckets</b><small>{b.monthly > 0 ? `Income ${L(b.income)} · Stability ${L(b.stability)} · Growth ${L(b.growth)}` : 'add monthly expenses to the goal'}</small></span>
          : ep != null ? <TargetBar ep={ep} eq={t.needEq} debt={t.needDebt} note={t.capped ? 'the most it can hold' : t.locked > 1 ? `incl. EPF / PPF ${L(t.locked)}` : ''} />
          : <span className="gl-tg"><small>—</small></span>}
        <span className={`gl-c gl-st ${gs.gap[0]}`}><b>{gs.gap[1]}</b><small>{shortNow ? (p.has < 1 ? 'higher-priority goals come first' : 'part of Close the gap') : due ? 'see This month' : b ? 'follows its 3 buckets' : gs.gapNote}</small></span>
        <ChevronRight size={16} className="gl-go" />
      </button>
    </div>
  )
}

/** This month for all goals: one card. Rebalance and Close the gap are for all goals together (the money is shared);
 *  Withdraw is for a goal whose date has come; the retirement refill moves money between its own buckets. */
/** Goals whose date has come and that need a Withdraw step (money ready, or short of its amount). */
export const dueOf = (live, readyOf) => live.filter((p) => { const gs = goalStatus(p); return gs.due && (readyOf[p.goal.goalId] || gs.short > 0) })
/** How many actions This month has: Rebalance (one, its steps inside), Close the gap, and each Withdraw. */
export const monthCount = ({ steps, shortStep, readyOf, live }) => (steps.length ? 1 : 0) + (shortStep ? 1 : 0) + dueOf(live, readyOf).length

export function ThisMonth({ steps, shortStep, readyOf, live, fam, mt, pname, closeGoal, navigate }) {
  const due = dueOf(live, readyOf)
  const rets = live.filter((p) => p.isRet)
  const n = (steps.length ? 1 : 0) + (shortStep ? 1 : 0) + due.length
  let k = 0
  return (
    <div className="g2-card g2-month">
      {n > 0
        ? <div className="g2-mhd warn"><b>{n} action{n > 1 ? 's' : ''} needed this month</b><span>Do {n > 1 ? 'them in this order' : 'it'}. Each one is for all goals together, with the exact funds.</span></div>
        : <div className="g2-mhd ok"><b>✓ Nothing to do this month</b><span>All goals are covered and the money is close enough to its target. Keep your SIPs running.</span></div>}
      {steps.length > 0 && (
        <TodoLine n={++k} tone="amber" icon={ArrowLeftRight} title={`Rebalance: move ${moveText(steps)}`}
          text={[...new Set([...steps.map((x) => x.goal && mt(x.goal.goalName)), ...steps.flatMap((x) => (x.helps || []).map((g) => mt(g.goalName)))].filter(Boolean))].join(', ')} action="See steps">
          <RebalancePlan steps={steps} fam={fam} mt={mt} pname={pname} closeGoal={closeGoal} navigate={navigate} />
        </TodoLine>
      )}
      {shortStep && (
        <TodoLine n={++k} tone="amber" icon={TrendingUp} title="Close the gap" text={`${L(shortStep.gap)} short: add ${L(shortStep.sip)} a month to SIPs, or ${L(shortStep.lump)} once`} action="See options">
          <div className="g2-card g2-all g2-in"><ShortStep s={shortStep} pname={pname} mt={mt} /></div>
        </TodoLine>
      )}
      {due.map((p) => {
        const r = readyOf[p.goal.goalId], gs = goalStatus(p)
        return (
          <TodoLine key={p.goal.goalId} n={++k} tone="amber" icon={Flag} title={`Withdraw: ${mt(p.goal.goalName)}`} text={p.withdrawn > 0 ? `${L(p.withdrawn)} withdrawn · ${L(p.has)} still locked` : gs.short > 0 ? `${L(gs.short)} short of its amount` : `${L(p.has)} is ready`} action="See how">
            <div className="g2-card g2-in">
              {r && <WithdrawStep s={r} mt={mt} closeGoal={closeGoal} navigate={navigate} />}
              {gs.short > 0 && !r && (
                <div className="g2-rdy">
                  <div><b>{p.has >= 1 ? `Only ${L(p.has)} of ${L(p.target)} is set aside` : 'Nothing is set aside for it'}</b><span>{p.has >= 1 ? 'Use what is there, or give it more time.' : 'Move the date, lower the amount, or mark it not needed.'}</span></div>
                  <button onClick={() => navigate(`/goals/classic?edit=${encodeURIComponent(p.goal.goalId)}`)} className="px-4 py-2.5 text-sm font-semibold rounded-lg border border-[var(--border-light)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors">Edit goal</button>
                </div>
              )}
            </div>
          </TodoLine>
        )
      })}
      {rets.map((p) => <RetirementActions key={p.goal.goalId} goal={p.goal} slot="alert" />)}
      <div className="g2-allm">
        <p className="g2-mn"><b>All goals' money today.</b> All goals share the same money, so it is checked together: its target in equity and debt, and what it holds now.</p>
        <TodayAll fam={fam} />
        <BandNote fam={fam} />
      </div>
    </div>
  )
}

/** Questions that open with a tap, in topics. sections: [{ title, items: [[question, answer], ...] }] */
export function Faq({ sections, openFirst }) {
  return (
    <div className="gh">
      {sections.map((sec, si) => (
        <div key={si} className="gh-sec">
          {sec.title && <div className="gh-s">{sec.icon && <sec.icon size={16} />}<span>{sec.title}</span></div>}
          {sec.items.filter(Boolean).map(([q, a], i) => (
            <details key={i} className="gh-q" open={openFirst && si === 0 && i === 0 ? true : undefined}>
              <summary><span>{q}</span><i aria-hidden="true">+</i></summary>
              <div className="gh-a">{a}</div>
            </details>
          ))}
        </div>
      ))}
    </div>
  )
}

/** The glide path as a small table: years left → equity · debt (the row for `yearsLeft` marked). */
export function GlideTable({ yearsLeft }) {
  const lo = [0, 1, 3, 5, 7, 10]
  const label = (k, s) => (s.maxYears === Infinity ? 'More than 10 years' : k === 0 ? 'Last year' : `${lo[k]}–${s.maxYears} years`)
  const at = yearsLeft == null ? -1 : GLIDE_PATH.findIndex((s) => yearsLeft <= s.maxYears)
  return (
    <span className="gsum gl-glide">
      <span className="gsum-r hd"><span>Years left</span><span className="e">Equity</span><b className="d">Debt</b></span>
      {[...GLIDE_PATH].reverse().map((s) => { const k = GLIDE_PATH.indexOf(s); return (
        <span key={k} className={`gsum-r${k === at ? ' on' : ''}`}><span>{label(k, s)}{k === at ? ' · this goal now' : ''}</span><span className="e">{s.equity}%</span><b className="d">{100 - s.equity}%</b></span>) })}
    </span>
  )
}

/**
 * How it works on the Goals page: the plan explained in topics, in plain words. The target for all goals is shown
 * with the person's own goals (each goal's money × its target split).
 */
export function GoalsHelp({ live, fam, mt = (x) => x }) {
  const rows = (live || []).filter((p) => !(p.state === 'due' && !p.isRet) && !p.bucketMode && p.has > 0).map((p) => ({ p, t: goalToday(p) }))
  const has = rows.reduce((a, x) => a + x.t.has, 0), eq = rows.reduce((a, x) => a + (x.t.needEq || 0), 0)
  const ep = has > 0 ? Math.round((eq / has) * 100) : null
  const buckets = (live || []).filter((p) => p.bucketMode && p.has > 0)
  const sections = [
    { title: 'How the plan works', icon: Target, items: [
      ['How does the app plan my goals?', <p>For each goal you give an amount in today's money, a date, how fast its cost rises (inflation) and the return you expect. The app grows the amount by inflation up to the date, then works out how much is needed <b>today</b> so that this money, plus its SIP, reaches it. Every day it checks your goal money against that.</p>],
      ['Which money counts for goals?', <p>What you tick in <b>Allocate Money for Goals</b>: mutual funds, stocks, FDs, RDs, bonds, cash and savings. EPF, PPF, NPS, VPF and Sukanya count for retirement only. Real estate, physical gold, unlisted shares and crypto never count, because they can't be sold at a fair price on the day you need the money.</p>],
      ['How is the money shared between goals?', <p>No fund belongs to one goal. The app shares all of it in three steps: <b>safe money</b> goes to the nearest goals first (the emergency fund before everything), <b>equity</b> goes to the goals with the most time, and anything a goal still needs comes from what is left. When there isn't enough, the emergency fund is filled first, then High, Medium and Low priority goals.</p>],
      ['What do On track, ₹X short, Covered and ₹X ahead mean?', <p><b>On track</b>: what is set aside today, plus its SIP, reaches the goal amount by its date. <b>₹X short</b>: it needs ₹X more today, or a bigger SIP. <b>Covered</b>: the full amount is already set aside. <b>₹X ahead</b>: it has more than it needs today.</p>],
    ] },
    { title: 'Equity, debt and the target', icon: Scale, items: [
      ['What are equity and debt?', <p><b>Equity</b> (equity funds, stocks) grows more over many years but can fall 30–40% in a bad year. <b>Debt</b> (debt and liquid funds, FDs, cash, EPF / PPF) grows slowly but steadily. Hybrid funds hold some of each. Gold counts on the equity side: it is growth money whose price swings.</p>],
      ['Why does a goal move to debt as its date comes near?', <>
        <p>After a fall, equity can take a few years to recover. Money you need within 1–3 years doesn't have that time, so each goal moves a little to debt every year as its date comes near (the glide path):</p>
        <GlideTable />
        <p>Retirement eases from 85% to 75% between 10 and 5 years, then moves into its 3 buckets.</p></>],
      ['How is the target for all goals worked out?', <>
        <p>The app adds up every goal's target in rupees: each goal's money × its equity target.</p>
        {rows.length > 0 && <span className="gsum">
          {rows.map(({ p, t }) => { const e = t.has > 0 ? Math.round(((t.needEq || 0) / t.has) * 100) : 0; return (
            <span key={p.goal.goalId} className="gsum-r"><span>{icon(p.goal)} {mt(p.goal.goalName)}</span><span>{L(t.has)} × {e}%{t.capped ? '*' : ''}</span><b>{L(t.needEq || 0)}</b></span>) })}
          <span className="gsum-r tot"><span>All goals</span><span>{L(has)}</span><b>{L(eq)}{ep != null ? ` = ${ep}% equity · ${100 - ep}% debt` : ''}</b></span>
        </span>}
        {rows.some((x) => x.t.capped) && <p>* EPF / PPF are debt and can't be sold, so retirement can't hold more equity than the rest of its money.</p>}
        {buckets.length > 0 && <p>Retirement in its last 5 years follows its own 3 buckets, so it is left out of this check.</p>}</>, ],
      ['How is "now" measured?', <p>From what each fund holds: equity funds and stocks count as equity, debt and liquid funds as debt, a hybrid fund by its own equity share, gold on the equity side. FDs and cash are debt. EPF / PPF / NPS count as debt, for retirement only.</p>],
    ] },
    { title: 'What the app asks you to do', icon: ListChecks, items: [
      ['When does the app ask me to move money?', <p>Only when all goals together are more than {FAMILY_BAND} points away from their target{fam?.P > 0 ? ` (today ${Math.round(fam.haveEq)}% equity against ${Math.round(fam.needEq)}%)` : ''}. Then <b>Action needed</b> lists the cheapest way, with the exact funds and units. Too much equity: the extra moves to debt in as few portfolios as possible. Too little: equity is added only for goals 6+ years away, idle cash first.</p>],
      ['Which funds does it sell, and in whose name?', <p>Each person's own funds: a sale and its buy always stay in the same person's name (their PAN). It sells units held over a year first (12.5% tax instead of 20%, and usually no exit load), and spreads the selling across family members so each one's long-term gains stay within their own ₹1.25 lakh tax-free limit where it can. Funds most above their portfolio target go first. It buys a safe fund that person already holds, or asks for a liquid fund of your choice in their name. If one spouse invested money the other gave them, the gains count as the giver's income, so the split saves tax only on each person's own money. The tax shown is an estimate: ask a CA for your case.</p>],
      ['Why not fix every small gap?', <p>Selling can mean capital gains tax and exit loads. A gap under {FAMILY_BAND} points closes by itself as your SIPs go in, so the app waits instead of making you sell.</p>],
      ['What is "Close the gap"?', <p>When goals are short: one SIP increase, or one amount to invest once, for all short goals together. It shows the portfolios (and funds) to put it in. SIPs follow each portfolio's fund targets.</p>],
      ['SIP or one amount: what is the difference?', <p>Either one closes the gap. One amount starts working straight away. A SIP spreads it over the years, so it adds up to more in total, because the later money has less time to grow. Pick what suits your cash flow.</p>],
      ['What happens when a goal\'s date comes?', <p>A month before the date, the app <b>locks</b> the goal's money: the exact units in each fund, plus any FD or cash. Your other goals stop counting it, so nothing is counted twice. <b>Withdraw</b> lists those units: sell them when you pay, then tick what you used and press <b>I've withdrawn the ticked ones</b>. The goal closes. What you ticked stays out of your other goals until your statement shows it sold (60 days at most); what you didn't tick goes back to them at once.</p>],
      ['What if I switch a locked fund to another fund?', <p>A switch your statement shows as a switch (within the same fund house) moves the lock to the new fund: still locked for the goal. Any other sale just shows as sold. The app never guesses what a sale was for: you tell it when you close the goal.</p>],
      ['How are fees paid over several years handled?', <p>Set <b>Withdraw</b> to "Over N years" in the goal (education goals start at 4 years). It pays once a year from the date, each payment a little more than the last as fees rise. Each year's money keeps its own glide path, so only the next payment needs to be safe. After you pay, tick what you used: the goal moves on to the next year with the rest.</p>],
    ] },
    { title: 'Retirement', icon: TreePalm, items: [
      ['How do the 3 buckets work?', <p>From 5 years before retiring, its money moves into <b>Income</b> (2 years of expenses, in liquid funds), <b>Stability</b> (the next 5 years: hybrid and debt funds, FDs, EPF / PPF / NPS) and <b>Growth</b> (equity, for later years). They fill a little each quarter when the market is good, Stability first and Income in the last 2 years. After retiring, monthly income comes from Income; once a year Income is refilled from Stability, and Stability from Growth after good years.</p>],
      ['Why do EPF / PPF / NPS have their own line?', <p>They are retirement's money, counted as debt, and they can't be sold. The steps never move them; they only mean retirement needs less debt elsewhere.</p>],
    ] },
    { title: 'When markets move', icon: TrendingDown, items: [
      ['What if the market falls?', <p>Money you need soon is already in debt, so it is safe. Money needed later has years to recover, and the app doesn't ask you to sell equity in a fall to fix a short goal. If a goal ends up short, Close the gap shows what to add. In retirement, Growth is left alone in a fall and income comes from Income and Stability.</p>],
      ['Why do my numbers change every day?', <p>Fund prices change every day, so the money set aside, each goal's status and the targets in rupees move with them. The plan checks again with today's values each time.</p>],
    ] },
    { title: 'Your part', icon: UserCheck, items: [
      ['What do I need to do?', <p>Keep your SIPs running, import your latest statements, and open the Goals page now and then. When the tab says <b>Action needed</b>, do the steps in order. Nothing else.</p>],
      ['Is this investment advice?', <p>No. The app follows simple rules (the glide path, the buckets, the {FAMILY_BAND}-point check) on your own data, and it doesn't know your whole situation. For advice, talk to a SEBI-registered investment adviser.</p>],
    ] },
  ]
  return <Faq sections={sections} openFirst />
}

/** When all the money is off its target but no move is suggested: why, in plain words. */
export function BandNote({ fam }) {
  if (!fam || !(fam.P > 0) || fam.status === 'steps') return null
  const d = Math.abs(fam.haveEq - fam.needEq), below = fam.haveEq < fam.needEq
  if (d < 1) return null
  const pts = d >= FAMILY_BAND - 0.5 && d < FAMILY_BAND ? d.toFixed(1) : Math.round(d)
  return (
    <p className="g2-band">Equity is <b>{pts} points {below ? 'below' : 'above'}</b> its target. {d < FAMILY_BAND
      ? `The app moves money only when all goals together are more than ${FAMILY_BAND} points off${below ? ': until then your SIPs into equity funds close it' : ''}.`
      : 'That part is money the app never moves into equity (near goals\' safe money, EPF / PPF), so your SIPs into equity funds close it over time.'}</p>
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

const dayTxt = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

/**
 * The money locked for one goal (utils/goalSetAside.js): one table per place where it is sold, safest first, each
 * with a tick. When the person has withdrawn, they tick what they used and close the goal: what they ticked stays out
 * of the other goals until the statement shows it sold (60 days at most), what they did not tick goes back at once.
 * The statement only informs (what it shows sold, a labelled switch); it never closes the goal.
 */
export function LockView({ s, mt, closeGoal, navigate, closeOnly = false, soldNow = {} }) {
  const g = s.goal, multi = Math.max(1, Number(g.payYears) || 1) > 1
  const d = useData()
  const aside = useContext(AsideCtx)[g.goalId]
  const last = useLastImport(true)
  const view = lockGroups({ rows: aside ? aside.rows : s.rows, moved: aside?.moved || [], ...d })
  const [off, setOff] = useState({})   // ids the person unticked (all are ticked to start with)
  const out = aside?.withdrawn || 0
  const sales = aside?.sales || [], moves = aside?.moved || []
  const lastSale = sales.length ? sales[sales.length - 1].date : null
  const rows = view.groups.flatMap((gr) => gr.rows)
  const ticked = rows.filter((r) => !off[r.id]), tv = ticked.reduce((t, r) => t + r.value, 0)
  const unitsTxt = (r) => (r.kind === 'other' ? '' : `${U(r.units)} ${r.kind === 'stock' ? 'shares' : 'units'} `)
  const done = () => closeGoal(g, multi ? 'part' : 'used', {
    amount: Math.round(tv + out), ticked,
    list: [...ticked.map((r) => `${r.kind === 'other' ? mt(r.name) : r.name}: ${unitsTxt(r)}≈ ${L(r.value)}`), out > 0 && `already sold (statement): ${L(out)}`],
  })
  return (
    <>
      {view.groups.map((gr) => (
        <div key={gr.key} className="rb-p">
          <div className="rb-ph"><span className="rb-pn"><b>{gr.kind === 'other' ? 'Deposits & cash' : gr.platform || (gr.owner ? `${mt(gr.owner)}'s ${gr.kind === 'stock' ? 'shares' : 'funds'}` : gr.kind === 'stock' ? 'Shares' : 'Funds')}</b>{(gr.kind === 'other' || gr.platform) && gr.owner && <small>{mt(gr.owner)}</small>}</span><span>{L(gr.total)}</span></div>
          {gr.rows.map((r) => (
            <label key={r.id} className={`rb-r lk ${off[r.id] ? 'lk-off' : ''}`}>
              <input type="checkbox" className="lk-ck" checked={!off[r.id]} onChange={(e) => setOff({ ...off, [r.id]: !e.target.checked })} aria-label={`Withdrawn: ${r.name}`} />
              <span className="rb-k sell">{r.kind === 'other' ? 'CLOSE' : 'SELL'}</span>
              <span className="rb-f"><b>{r.kind === 'other' ? mt(r.name) : r.name}</b>
                <small>{[soldNow[r.id] > 0 && 'sold in this statement', r.topUp && 'added from Money for goals', r.portfolio && (r.kind === 'other' ? r.portfolio : mt(r.portfolio)), r.moved && `switched here on ${dayTxt(r.moved)}`, r.eq >= 0.8 ? 'equity' : r.eq >= 0.2 ? 'hybrid' : null].filter(Boolean).join(' · ')}</small></span>
              <span className="rb-v">{r.kind !== 'other' ? <span>{U(r.units)} <i>{r.kind === 'stock' ? 'shares' : 'units'}</i></span> : null}<small>≈ {L(r.value)}</small></span>
            </label>
          ))}
        </div>
      ))}
      {!closeOnly && view.eq >= 1000 && <p className="rb-n lk-warn">About <b>{L(view.eq)}</b> of it is still in equity: its value can change until you sell.</p>}
      {closeOnly && <p className="rb-n">Untick anything you didn't use. What you tick stays out of your other goals until your statement shows it sold; the rest goes back to them.</p>}
      {!closeOnly && <div className="rb-why">
        {out > 0
          ? <><b>Your statement shows {L(out)} sold{lastSale ? ` (last on ${dayTxt(lastSale)})` : ''}</b><p>{aside?.done ? 'All of its locked money shows sold: close the goal when you are done.' : 'It already counts for this goal. When you are done, tick what else you used and close the goal.'}</p></>
          : <><b>When you have withdrawn</b><p>Tick what you used and press the button. What you tick stays out of your other goals until your statement shows it sold; what you don't tick goes back to them.{last ? <> Your last statement is from <span>{dayTxt(last)}</span>.</> : null}</p></>}
        {moves.map((m, i) => <p key={i}>Switched to <span>{splitFundName(m.name || '').main || 'another fund'}</span> on {dayTxt(m.date)}: still locked for this goal.</p>)}
        {view.groups.some((gr) => gr.kind === 'other') && <p>Close or lower a deposit in Other Investments too, once you take it out.</p>}
      </div>}
      <div className="lk-acts">
        {(ticked.length > 0 || out > 0) && <button type="button" className="p" onClick={done}>{ticked.length ? `✓ I've withdrawn the ticked ones${multi ? " (this year's part)" : ''}` : '✓ Close the goal'}</button>}
        {!closeOnly && out < 1 && <button type="button" onClick={() => navigate(`/goals/classic?edit=${encodeURIComponent(g.goalId)}`)}>Need more time</button>}
        {!closeOnly && <button type="button" className="q" onClick={() => closeGoal(g, 'not')}>Not needed</button>}
      </div>
    </>
  )
}

/** The goal whose money is locked: what to sell when you pay (This month). */
export function WithdrawStep({ s, mt, closeGoal, navigate }) {
  const g = s.goal, years = Math.max(1, Number(g.payYears) || 1)
  const aside = useContext(AsideCtx)[g.goalId]
  const out = aside?.withdrawn || 0, left = aside ? aside.now : s.has
  // still short after taking what it could from the money for goals (utils/goalPool.js): the rest is found elsewhere
  const gap = years > 1 ? 0 : Math.max(0, lockNeed(g) - left - out)
  const days = Math.round((new Date(g.targetDate) - new Date()) / 864e5)
  const ago = monthsPast(g)
  const when = days > 0 ? `due ${dayTxt(g.targetDate)} · in ${days} day${days > 1 ? 's' : ''}` : `date reached${ago >= 1 ? ` ${agoText(ago)}` : ''}`
  return (
    <div className="g2-mv">
      <div className="g2-mvh">
        <div className="g2-mvi">{icon(g)}</div>
        <div className="g2-mvt"><small>{mt(g.goalName)} · {when}{years > 1 ? ` · year 1 of ${years}` : ''}</small>
          <b>{out > 0 ? `${L(out)} withdrawn · ${L(left)} still locked` : years > 1 ? `Withdraw this year's payment when you pay` : 'Withdraw when you pay'}</b>
          <span>{years > 1 ? `This year's part is locked; the other ${years - 1} stay invested for later years.` : 'Its money is locked for it: sell these when you pay.'}</span></div>
        <div className="g2-mva"><b>{L(left)}</b><small>locked</small></div>
      </div>
      <div className="rb">
        {gap >= 1000 && (
          <div className="lk-gap">
            <span><b>{L(gap)} short.</b> All your Money for goals is in use (the emergency fund stays). Use this and find the rest elsewhere, or give it more time.</span>
            <span className="lk-acts"><button type="button" className="p" onClick={() => navigate(`/need-money?amount=${Math.round(gap)}`)}>Find {L(gap)}</button><button type="button" onClick={() => navigate(`/goals/classic?edit=${encodeURIComponent(g.goalId)}`)}>Edit goal</button></span>
          </div>
        )}
        <LockView s={s} mt={mt} closeGoal={closeGoal} navigate={navigate} />
      </div>
    </div>
  )
}

export function Step({ s, n, mt, pname, closeGoal, navigate }) {
  if (s.t === 'ready') return <WithdrawStep s={s} mt={mt} closeGoal={closeGoal} navigate={navigate} />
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
    const who = !prot && s.owner ? mt(s.owner) : null
    const many = new Set([...(s.sells || []).map((r) => r.portfolioId), ...buys.map((r) => r.portfolioId)].filter(Boolean)).size > 1
    // the portfolio a new fund lands in: its targets need the new fund once your next statement shows it
    const newIn = buys.filter((r) => r.portfolioId && (!r.fund || !(Number(r.fund.targetAllocationPct) > 0))).map((r) => r.portfolioId)
    const t = s.tax
    const left = prot ? (s.years < 1 ? `${Math.max(1, Math.round(s.years * 12))} months` : `${Math.round(s.years * 2) / 2} years`) : null
    return (
      <div className="g2-mv">
        <div className="g2-mvh">
          <div className="g2-mvi">{prot ? icon(s.goal) : '🔁'}</div>
          <div className="g2-mvt"><small>{prot ? `${mt(s.goal.goalName)} · ${left} left` : s.helps?.length ? `Makes ${s.helps.map((g) => mt(g.goalName)).join(', ')} safer · all goals' mix more than 10 points off` : 'All goals · mix more than 10 points off'}</small>
            <b>{prot ? 'Make it safer' : s.toSafe ? 'Move some equity to safe funds' : 'Move some safe money to equity'}</b>
            <span>{prot ? `${s.eqNow}% is in equity; with ${left} left its plan is ${s.eqTarget}%.` : who ? `In ${who}'s funds: the sale and the buy stay in ${who}'s name.` : `In ${pname(s.portfolioId)}, only between your own funds.`}</span></div>
          <div className="g2-mva"><b>{L(s.total)}</b><small>to move</small></div>
        </div>
        <div className="g2-two">
          <div className="g2-pk sell">
            <div className="g2-pkh"><span className="g2-chip sell">SELL</span><span>{who || pname(s.portfolioId)}</span></div>
            {s.sells.map((r, i) => <div key={i} className="g2-pkr"><span>{fname(r.fund)}<small>{[r.units != null ? `${r.all ? 'all ' : ''}${U(r.units)} units` : '', (who || many) && pname(r.portfolioId), r.held && `held ${r.held}`].filter(Boolean).join(' · ')}</small></span><span className="v"><b>≈ {L(r.value)}</b></span></div>)}
          </div>
          <em className="g2-orw">→</em>
          <div className="g2-pk buy">
            <div className="g2-pkh"><span className="g2-chip buy">BUY</span><span>{who ? `in ${who}'s name` : 'same portfolio'}</span></div>
            {buys.map((r, i) => <div key={i} className="g2-pkr"><span>{r.fund ? fname(r.fund) : (r.wantSafe ? 'A liquid fund of your choice' : 'An equity fund of your choice')}<small>{r.fund ? `${(who || many) ? `${pname(r.portfolioId)} · ` : ''}with the money from the sale` : `with the money from the sale${who ? `, in ${who}'s name` : ''}`}</small></span><span className="v"><b>{L(r.value)}</b></span></div>)}
          </div>
        </div>
        {t ? <p className="g2-tax">{t.tax >= 100
            ? <>Tax: about <b>{L(t.tax)}</b>{t.ltGain > 1000 ? ` (long-term gains about ${L(t.ltGain)}, tax-free up to ₹1.25 lakh a year${who ? ` for ${who}` : ''})` : ''}.</>
            : <><b>No tax</b>{t.ltGain > 1000 ? `: the gains (about ${L(t.ltGain)}) are within ${who ? `${who}'s` : 'the'} ₹1.25 lakh tax-free limit this year` : ': these units have little or no gain'}.</>}
          {t.other > 1000 ? ' Gains on non-equity funds are taxed at your slab rate.' : ''} An estimate: other sales this year count too.</p>
          : <p className="g2-how">Sell in units, buy in ₹ (units depend on that day's NAV). Selling may have tax.</p>}
        {t && <p className="g2-how">Sell in units, buy in ₹ (units depend on that day's NAV). Units held longest are sold first.</p>}
        {newIn.length > 0 && navigate && [...new Set(newIn)].map((pid) => (
          <button key={pid} type="button" className="g2-tgt" onClick={() => navigate(`/investments/mutual-funds?p=${encodeURIComponent(pid)}&v=targets`)}>After the switch shows in your next statement, update {pname(pid)}'s targets ›</button>))}
        <WhyGoals s={s} mt={mt} />
      </div>
    )
  }
  return null
}

/**
 * Rebalance, opened: one line saying why (which goals it makes safer), then one small table per person — what to
 * sell, what to buy, the tax — and the notes once at the end. Every sale and its buy stay in that person's name.
 */
function RebalancePlan({ steps, fam, mt, pname, closeGoal, navigate }) {
  const sw = steps.filter((x) => x.t === 'switch'), other = steps.filter((x) => x.t !== 'switch')
  const w = steps.find((x) => x.why?.length || x.whyRest >= 1000)
  const tgts = [...new Set(sw.flatMap((x) => x.buys.filter((r) => r.portfolioId && (!r.fund || !(Number(r.fund.targetAllocationPct) > 0))).map((r) => r.portfolioId)))]
  const total = sw.reduce((t, x) => t + (Number(x.total) || 0), 0), toSafe = sw.some((x) => x.toSafe)
  const who = (x) => (x.owner ? mt(x.owner) : pname(x.portfolioId))
  // whose tax-free gains each part uses (in plain words)
  const taxWords = sw.filter((x) => x.tax).map((x) => (x.tax.tax >= 100 ? `${who(x)} pays about ${L(x.tax.tax)} on gains above ₹1.25 lakh` : `${who(x)}'s part stays within the ₹1.25 lakh of tax-free gains`))
  return (
    <div className="rb">
      <p className="rb-n">Before you start, import your latest statement so the units are today's. In each portfolio, sell first, then buy with that money.</p>
      {sw.map((x, i) => <PersonMove key={i} s={x} mt={mt} pname={pname} />)}
      {other.map((x, i) => <Step key={`o${i}`} s={x} n={sw.length + i + 1} mt={mt} pname={pname} closeGoal={closeGoal} navigate={navigate} />)}
      {sw.length > 0 && (
        <div className="rb-why">
          <b>Why these funds and units</b>
          <p><span>Why move:</span> {fam?.P > 0 ? `all goals together hold ${Math.round(fam.haveEq)}% in equity against a target of ${Math.round(fam.needEq)}%, so ${L(total)} moves ${toSafe ? 'to debt' : 'into equity'}` : `${L(total)} moves ${toSafe ? 'to debt' : 'into equity'}`}{w?.why?.length ? `: ${w.why.map((x) => `${mt(x.goal.goalName)} ${L(x.amount)}`).join(', ')}${w.whyRest >= 1000 ? `, all goals together ${L(w.whyRest)}` : ''}` : ''}.</p>
          <p><span>Which funds:</span> each person's own {toSafe ? 'equity' : 'safe'} funds, units held over a year first (12.5% tax instead of 20%, and usually no exit load), and the funds most above their portfolio target first.{taxWords.length ? ` ${taxWords.join('; ')}.` : ''}</p>
          <p><span>How many units:</span> each fund's ₹ amount at today's NAV. Fund houses sell the oldest units first. The tax is an estimate: other sales this year count too.</p>
        </div>
      )}
      {tgts.length > 0 && navigate && (
        <p className="rb-n">After the switch shows in your next statement, update the targets of {tgts.map((pid, i) => <span key={pid}>{i > 0 ? ' and ' : ''}<button type="button" className="rb-tg" onClick={() => navigate(`/investments/mutual-funds?p=${encodeURIComponent(pid)}&v=targets`)}>{pname(pid)}</button></span>)}.</p>
      )}
    </div>
  )
}

/** One person's part of a rebalance: their sells and their buy, in their own name, with the tax on it. */
function PersonMove({ s, mt, pname }) {
  const who = s.owner ? mt(s.owner) : null
  const pids = [...new Set([...s.sells.map((r) => r.portfolioId), ...s.buys.map((r) => r.portfolioId)].filter(Boolean))]
  const one = pids.length === 1
  const t = s.tax
  return (
    <div className="rb-p">
      <div className="rb-ph"><span className="rb-pn"><b>{one ? pname(pids[0]) : who}</b>{one && who && <small>{who}</small>}</span><span>{L(s.total)}{t ? <em>{t.tax >= 100 ? `tax ≈ ${L(t.tax)}` : 'no tax'}</em> : null}</span></div>
      {s.sells.map((r, i) => (
        <div key={i} className="rb-r"><span className="rb-k sell">SELL</span>
          <span className="rb-f"><b>{fname(r.fund)}</b><small>{[r.held && `held ${r.held}`, !one && pname(r.portfolioId)].filter(Boolean).join(' · ')}</small></span>
          <span className="rb-v">{r.units != null ? <span>{r.all ? 'all ' : ''}{U(r.units)} <i>units</i></span> : null}<small>≈ {L(r.value)}</small></span></div>
      ))}
      {s.buys.map((r, i) => (
        <div key={`b${i}`} className="rb-r"><span className="rb-k buy">BUY</span>
          <span className="rb-f"><b>{r.fund ? fname(r.fund) : r.wantSafe ? 'A liquid fund of your choice' : 'An equity fund of your choice'}</b><small>{r.fund ? (one ? 'with the money from the sale' : `${pname(r.portfolioId)} · with the money from the sale`) : `${who ? `in ${who}'s name · ` : ''}with the money from the sale`}</small></span>
          <span className="rb-v">{L(r.value)}<small>in ₹</small></span></div>
      ))}
      {t && t.other > 1000 && <div className="rb-x">Gains on non-equity funds here are taxed at the slab rate.</div>}
    </div>
  )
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
  return [safe >= 1000 && `${L(safe)} from equity to debt`, eq >= 1000 && `${L(eq)} from debt to equity`].filter(Boolean).join(' and ') || `${steps.length} step${steps.length > 1 ? 's' : ''}`
}
const Row = ({ chip, k, a, b, v }) => <div className="g2-row"><span className={`g2-chip ${chip}`}>{k}</span><div><b>{a}</b><small>{b}</small></div><span className="g2-v">{v}</span></div>

/** Equity · debt cells (Goal road and a goal's Plan by year). */
export const SPLIT_CSS = `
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
${SPLIT_CSS}
.gl-tbl2 .gl-h,.gl-tbl2 .gl-main{grid-template-columns:minmax(0,1.7fr) 120px minmax(220px,1.3fr) minmax(130px,1fr) 16px}
.gl-tbl2 .gl-h .gl-hl{text-align:left}
.gl-tg{display:flex;flex-direction:column;gap:2px;min-width:0}
.gl-sb{display:flex;width:150px;max-width:100%;height:5px;border-radius:3px;overflow:hidden;background:var(--bg-inset);margin-bottom:2px}
.gl-sb i{display:block;height:100%}.gl-sb i.e{background:var(--sp-e)}.gl-sb i.d{background:var(--sp-d);opacity:.75}
.gl-tg b{font-size:13px;font-weight:600;color:var(--text-primary);white-space:nowrap}.gl-tg em{font-style:normal}.gl-tg em.e{color:var(--sp-e)}.gl-tg em.d{color:var(--sp-d)}
.gl-tg small{font-size:11.5px;color:var(--text-dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gl-tg .gl-bk{color:#2dd4bf}
.g2-page{display:flex;flex-direction:column;gap:12px}
.g2-tabs{display:flex;align-items:flex-end;justify-content:space-between;gap:6px 12px;flex-wrap:wrap;border-bottom:1px solid var(--border)}
.g2-tabs .gd-tabs{margin:0;padding:0;border-bottom:0}.g2-tabs .g2-acts2{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding-bottom:7px}
.g2-nudge{display:flex;align-items:center;gap:10px;width:100%;padding:9px 14px;border-radius:10px;border:1px solid rgba(245,158,11,.3);background:rgba(245,158,11,.07);font:inherit;font-size:13px;text-align:left;color:var(--text-muted);cursor:pointer}
.g2-nudge svg{flex:none;color:#f59e0b}.g2-nudge>span{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.g2-nudge b{color:var(--text-primary)}
.g2-nudge em{flex:none;font-style:normal;font-size:12.5px;font-weight:600;color:#f59e0b}.g2-nudge:hover em{text-decoration:underline;text-underline-offset:4px}
.g2-mn{margin:0;font-size:12.5px;line-height:1.45;color:var(--text-muted)}
.g2-card.g2-month{padding:12px 16px 14px}
.g2-mhd{display:flex;flex-direction:column;gap:2px;padding:10px 14px;border-radius:10px}.g2-mhd b{font-size:15px;font-weight:700}.g2-mhd span{font-size:12.5px;color:var(--text-muted)}
.g2-mhd.warn{background:rgba(245,158,11,.10);border:1px solid rgba(245,158,11,.4)}.g2-mhd.warn b{color:#f59e0b}
.g2-mhd.ok{background:rgba(52,211,153,.08);border:1px solid rgba(52,211,153,.3)}.g2-mhd.ok b{color:var(--ok,#34d399)}
.g2-num{flex:none;display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;background:#f59e0b;color:#111827;font-size:11.5px;font-weight:800;font-style:normal}
.g2-allm{display:flex;flex-direction:column;gap:8px;margin-top:4px;padding-top:12px;border-top:1px dashed var(--border)}.g2-mn b{color:var(--text-primary)}
.gsum{display:flex;flex-direction:column;margin:8px 0;border:1px solid var(--border);border-radius:9px;overflow:hidden;font-variant-numeric:tabular-nums}
.gsum-r{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr) minmax(0,1.3fr);gap:10px;padding:6px 12px;font-size:12.5px;color:var(--text-muted)}
.gsum-r+.gsum-r{border-top:1px solid var(--border)}.gsum-r b{color:var(--text-primary);font-weight:600;text-align:right}.gsum-r>span:nth-child(2){text-align:right}
.gsum-r.tot{background:var(--bg-inset);color:var(--text-primary);font-weight:600}
.gsum-r.hd{background:var(--bg-inset);font-size:11.5px;font-weight:700;color:var(--text-dim)}.gsum-r.on{background:rgba(0,179,134,.1);color:var(--text-primary)}
.gl-glide{max-width:460px}.gl-glide .gsum-r{grid-template-columns:minmax(0,1.6fr) 70px 70px}.gl-glide .e{color:var(--sp-e,#34d399);text-align:right}.gl-glide .d{color:var(--sp-d,#60a5fa)}
@media (max-width:640px){.gsum-r{grid-template-columns:minmax(0,1fr) auto;gap:0 10px}.gsum-r>span:nth-child(2){grid-column:1;grid-row:2;text-align:left;font-size:11.5px;color:var(--text-dim)}.gsum-r b{grid-column:2;grid-row:1/3;align-self:center}}
.g2-tax{margin:8px 2px 0;padding:8px 12px;border-radius:8px;background:var(--bg-inset);font-size:12.5px;line-height:1.5;color:var(--text-muted)}.g2-tax b{color:var(--text-primary)}
.g2-tgt{display:block;margin:6px 2px 0;padding:0;border:0;background:none;font:inherit;font-size:12.5px;font-weight:600;color:#5fe0bd;text-align:left;cursor:pointer}.g2-tgt:hover{text-decoration:underline;text-underline-offset:4px}
.rb{display:flex;flex-direction:column;gap:10px;padding:12px 14px 14px;border-top:1px solid var(--border)}
.rb-why{display:flex;flex-direction:column;gap:5px;padding:11px 13px;border:1px solid var(--border);border-radius:10px}
.rb-why>b{font-size:13.5px;font-weight:600;color:var(--text-primary)}
.rb-why p{margin:0;font-size:13px;line-height:1.55;color:var(--text-muted)}.rb-why p span{font-weight:600;color:var(--text-secondary,var(--text-primary))}
.rb-n{margin:0;font-size:12.5px;line-height:1.5;color:var(--text-dim)}
.rb-p{border:1px solid var(--border);border-radius:10px;overflow:hidden;background:var(--bg-card)}
.rb-ph{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;background:var(--bg-inset)}
.rb-ph b{font-size:14px;color:var(--text-primary)}.rb-pn{display:flex;align-items:baseline;gap:8px;min-width:0}.rb-pn small{font-size:12px;color:var(--text-muted)}.rb-ph>span{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:700;color:var(--text-primary);font-variant-numeric:tabular-nums}
.rb-ph em{font-style:normal;font-size:12.5px;font-weight:500;color:var(--text-muted)}
.rb-r{display:grid;grid-template-columns:46px minmax(0,1fr) auto;gap:10px;align-items:center;padding:8px 12px;border-top:1px solid var(--border)}
.rb-k{font-size:10.5px;font-weight:700;letter-spacing:.05em;padding:3px 0;border-radius:5px;text-align:center;color:var(--text-muted);border:1px solid var(--border)}
.rb-f{display:flex;flex-direction:column;min-width:0}.rb-f b{font-size:13.5px;font-weight:600;color:var(--text-primary)}.rb-f small{font-size:11.5px;color:var(--text-dim)}
.rb-v{display:flex;flex-direction:column;align-items:flex-end;font-size:13.5px;font-weight:700;color:var(--text-primary);text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.rb-v i{font-style:normal;font-weight:500;font-size:12px;color:var(--text-muted)}.rb-v small{font-size:11.5px;font-weight:500;color:var(--text-dim)}
.rb-x{padding:7px 12px;border-top:1px dashed var(--border);font-size:12px;color:var(--text-muted)}
.rb-n.lk-warn b{color:var(--accent-amber,#f59e0b)}
.lk-acts{display:flex;flex-wrap:wrap;gap:8px}
.lk-gap{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:10px;border:1px solid color-mix(in srgb,#f59e0b 40%,transparent);background:color-mix(in srgb,#f59e0b 7%,transparent)}
.lk-gap>span:first-child{flex:1 1 320px;font-size:13px;line-height:1.5;color:var(--text-muted)}.lk-gap b{color:#fbbf24}
.lk-acts button.p{background:#059669;border-color:transparent;color:#fff}.lk-acts button.p:hover{filter:brightness(1.08)}
.rb-r.lk{grid-template-columns:18px 46px minmax(0,1fr) auto;cursor:pointer}.rb-r.lk.lk-off .rb-f,.rb-r.lk.lk-off .rb-v{opacity:.45}
.lk-ck{width:16px;height:16px;accent-color:var(--accent-green,#10b981);cursor:pointer}
.lk-acts button{padding:8px 14px;border-radius:10px;font-size:13px;font-weight:600;border:1px solid var(--border);color:var(--text-secondary,var(--text-primary));background:var(--bg-card)}
.lk-acts button:hover{border-color:var(--text-dim)}.lk-acts button.q{color:var(--text-muted)}
.rb-tg{padding:0;border:0;background:none;font:inherit;font-weight:600;color:#5fe0bd;cursor:pointer}.rb-tg:hover{text-decoration:underline;text-underline-offset:3px}
@media (max-width:640px){.rb{padding:10px}.rb-ph{align-items:flex-start;padding:9px 10px}.rb-pn{flex-direction:column;align-items:flex-start;gap:0}
  .rb-ph>span:last-child{flex-direction:column;align-items:flex-end;gap:0;white-space:nowrap}.rb-r{grid-template-columns:40px minmax(0,1fr) auto;gap:8px;padding:8px 10px}.rb-r.lk{grid-template-columns:16px 40px minmax(0,1fr) auto}.rb-why{padding:10px}}
.g2-band{margin:0;padding:8px 12px;border-radius:9px;background:var(--bg-inset);font-size:12.5px;line-height:1.5;color:var(--text-muted)}.g2-band b{color:var(--text-primary);font-weight:600}
.g2-donel{padding:4px 16px}.g2-foot{text-align:center;margin:0}
.ta-x{display:flex;align-items:center;font-size:12.5px;color:var(--text-dim)}.ta-x.ok{color:var(--ok,#34d399)}.ta-x.off b{font-size:13px;font-weight:700;color:#f59e0b}
.gl-n small{font-size:11.5px}.gl-n.e small{color:var(--sp-e)}.gl-n.d small{color:var(--sp-d)}
.ta-t{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1.1fr);border:1px solid var(--border);border-radius:10px;overflow:hidden;--sp-e:#34d399;--sp-d:#60a5fa}
[data-theme="light"] .ta-t{--sp-e:#059669;--sp-d:#2563eb}
.ta-t>span{padding:8px 14px;border-bottom:1px solid var(--border);font-variant-numeric:tabular-nums;min-width:0}.ta-t>span:nth-last-child(-n+4){border-bottom:0}
.ta-hd{font-size:11.5px;font-weight:700;color:var(--text-dim);background:var(--bg-inset)}
.ta-l{display:flex;flex-direction:column;gap:1px}.ta-l b{font-size:13px;font-weight:700;color:var(--text-primary)}.ta-l b.e{color:var(--sp-e)}.ta-l b.d{color:var(--sp-d)}.ta-l b.k{color:var(--text-muted)}
.ta-l small{font-size:11px;color:var(--text-dim)}
.ta-v{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.ta-v b{font-size:15px;font-weight:700;color:var(--text-primary)}.ta-v small{font-size:12px;color:var(--text-dim)}
.ta-v.off b{color:#f59e0b}
@media (max-width:640px){
  .ta-t{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr) minmax(0,1fr)}.ta-t>span{padding:7px 10px}
  .ta-t>span:nth-child(4){display:none}.ta-t>span:nth-child(-n+3){border-bottom:1px solid var(--border)}
  .ta-t>span:nth-child(4n+5),.ta-t>span:nth-child(4n+6),.ta-t>span:nth-child(4n+7){border-bottom:0;padding-bottom:2px}
  .ta-t>span:nth-child(4n+8){grid-column:1/-1;padding-top:0}
  .ta-l small{display:none}.ta-v{flex-direction:column;gap:0}.ta-v b{font-size:14px}.ta-v small{font-size:11px}.ta-x{font-size:12px}
}
.gl-tbl2{--sp-e:#34d399;--sp-d:#60a5fa;--sp-pd:#4ade80}[data-theme="light"] .gl-tbl2{--sp-e:#059669;--sp-d:#2563eb;--sp-pd:#15803d}
.gl-tot{background:var(--bg-inset)}.gl-tot .gl-main{cursor:default}.gl-tot .gl-ic{font-weight:700;color:var(--text-muted)}
.gl-lk{font-size:10.5px;color:var(--text-dim)}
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
.gl-main{width:100%;min-height:54px;padding-top:7px;padding-bottom:7px;border:0;background:none;text-align:left;font:inherit;color:inherit;cursor:pointer;transition:background .12s}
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
.g2 details:not(.gh-q){margin-top:12px;border-top:1px solid var(--border);padding-top:10px}
.g2 details:not(.gh-q)>summary{cursor:pointer;font-size:13px;font-weight:600;color:var(--acc,#5fe0bd);list-style:none;display:flex;justify-content:space-between}
.g2 summary::-webkit-details-marker{display:none}.g2 details:not(.gh-q)>summary:after{content:"Show ▾";color:var(--text-muted);font-weight:500}.g2 details:not(.gh-q)[open]>summary:after{content:"Hide ▴"}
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
