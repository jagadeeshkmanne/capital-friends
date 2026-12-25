// The Goals page (one page): the summary card → To do (quiet lines that open in place) → the goals on a one-row
// timeline (nearest first) → a compact card per goal in the same order, 2 per row.
// Numbers come from the goals pool (Money for goals), buildGoalPlan (pool mode), familyPlan and goalTodo.
import { goalStatus, goalIcon, monthsPast, agoText } from '../../utils/goalStatus'
import { Fragment, useState, useRef, useLayoutEffect, useEffect, useMemo, createContext, useContext } from 'react'
import { formatINR, splitFundName } from '../../data/familyData'
import Modal from '../../components/Modal'
import { List, Layers, Pencil, ChevronRight, ChevronDown, Wallet, Flag, Target, Repeat, Scale, PiggyBank, ArrowLeftRight, TrendingUp, ListChecks, TreePalm, TrendingDown, UserCheck, Info, ShieldCheck } from 'lucide-react'
import PageSummary from '../../components/PageSummary'
import { RetirementActions, computeRetirementPlan, useGoalAttribution, useRetirementDueIds, useFreeSafe } from './RetirementBucketsPage'
import { bucketCheck, lastsYears, bucketReminders, retiredShort, NO_SAVINGS } from '../../utils/bucketCheck'
import { readIncomePlan, readIncomeLog, readRefillLog, incomeStatus, defaultIncomePlan, lastRefill } from '../../utils/incomePlan'
import { useData } from '../../context/DataContext'
import * as api from '../../services/api'
import CountIncome from './CountIncome'
import { bucketSharesOf, classifyOtherInvestment, getRetirementExpenseBasis } from '../../utils/retirementBuckets'
import { lockGroups } from '../../utils/goalLockView'
import { lockNeed } from '../../utils/goalSetAside'
import { useLastImport } from '../../hooks/useLastImport'
import { goalToday, allGoalsToday } from '../../utils/familyRoad'
import { FAMILY_BAND } from '../../utils/familyPlan'
import { GLIDE_PATH } from '../../data/glidePath'

const L = (v) => formatINR(Math.round(v || 0))
const RS = (v) => `₹${Math.round(v || 0).toLocaleString('en-IN')}`   // exact rupees: a SIP is set to the rupee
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
  const refill = todo.steps.filter((x) => x.t === 'refill')   // optional, good market only: the emergency fund from equity now
  const readyOf = Object.fromEntries(todo.steps.filter((x) => x.t === 'ready').map((x) => [x.goal.goalId, x]))
  const live = plans
  const retDue = useRetirementDueIds(live)   // retirement goals with a refill / this quarter's step to do (counted below)
  const fam = plan.family
  const extra = pool.extra || 0, extraEq = extra > 0 ? Math.round(((pool.extraEq || 0) / extra) * 100) : 0
  // the list in the order the money fills the goals: the emergency fund, then the nearest date first
  const isEF = (p) => p.goal.goalType === 'Emergency Fund'
  const rows = live.slice().sort((a, b) => (isEF(b) - isEF(a)) || (new Date(a.goal.targetDate) - new Date(b.goal.targetDate)))

  // all goals together: needed and held, in debt and in equity (the card at the top and the list's last row)
  const all = allGoalsToday(live)
  if (!live.length) return <EmptyGoals navigate={navigate} actions={actions} />

  // what waits this month, for all goals: Rebalance (one line, its steps inside), Add money, Withdraw a goal
  const dueGoals = dueOf(live, readyOf)
  const nMonth = monthCount({ steps, shortStep, readyOf, live, retDue: retDue.length })
  const retName = retDue.length ? mt(live.find((p) => p.goal.goalId === retDue[0])?.goal.goalName || 'Retirement') : ''
  const firstTodo = steps.length ? `Rebalance: move ${moveText(steps)}` : shortStep ? `Add money: ${L(shortStep.lump)} once${shortStep.sip > 0 ? `, or ${L(shortStep.sip)} a month` : ''}` : dueGoals.length ? `Withdraw: ${mt(dueGoals[0].goal.goalName)}` : retName ? `${retName}: move money between its buckets` : ''
  const chips = [...Object.values(readyOf).map((r) => <button key={r.goal.goalId} type="button" className="g2-jump" onClick={() => setTab('month')}>{icon(r.goal)} {mt(r.goal.goalName)}: ready to withdraw ›</button>),
    ...live.filter((p) => p.isRet).map((p) => <RetirementActions key={p.goal.goalId} goal={p.goal} slot="chip" />)]

  return (
    <AsideCtx.Provider value={pool?.aside || {}}><div className="g2 g2-page">
      <style>{GOALS_HOME_CSS}</style>

      {/* 1. all goals together: what they need today and what the money holds, in debt and in equity; then the one
          thing to do. The money is one pot, so enough / short and where new money goes are decided here */}
      <AllGoalsCard all={all} todo={todo} extra={extra} extraEq={extraEq} spare={plan.spareSip || 0} fam={fam} nMonth={nMonth} firstTodo={firstTodo} shortStep={shortStep} onSteps={() => setTab('month')} />

      {/* 2. rent or a pension that the retirement goal does not count yet: one tap counts it */}
      <CountIncome />

      {/* 3. tabs, the page's buttons on the right of the tab line */}
      <div className="g2-tabs">
        <GoalTabs value={tab} onChange={setTab} options={[['goals', 'Goals', live.length], ['month', nMonth ? 'Action needed' : 'This month', nMonth || null, nMonth ? 'warn' : ''], closed.length > 0 && ['done', 'Completed', closed.length], ['help', 'How it works']]} />
        <div className="g2-acts2">{chips}{actions}</div>
      </div>

      {tab === 'goals' && <GoalsTable rows={rows} all={all} mt={mt} navigate={navigate} />}
      {tab === 'month' && <ThisMonth steps={steps} shortStep={shortStep} refill={refill} readyOf={readyOf} live={live} fam={fam} mt={mt} pname={pname} closeGoal={closeGoal} navigate={navigate} retDue={retDue} />}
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
/** Which jar an investment sits in today: the same rule as the refill plan (utils/retirementBuckets.js bucketSharesOf).
 *  Savings, sweep-in FD, liquid funds → Income; FDs, bonds, debt funds, EPF / PPF / NPS → Stability; equity, gold,
 *  shares → Growth. A fund with a breakdown is split by its own mix (a 64% equity hybrid: 64% Growth, 36% Stability). */
const JAR = { b1: 'inc', b2: 'stb', b3: 'gro' }
/** EPF / PPF / NPS and similar: money you can't move today; it comes out only by its own rules (EPF at retirement or later, PPF at maturity). */
const isLocked = (it) => it.kind === 'other' && !!classifyOtherInvestment(it.holding).locked
/** 0% inflation is a choice; only a missing value means 6% */
const inflOf = (g) => (g?.expectedInflation === null || g?.expectedInflation === undefined || g?.expectedInflation === '' || !Number.isFinite(Number(g?.expectedInflation)) ? 0.06 : Number(g.expectedInflation))
/** A fund's part this small in a jar (the cash an equity fund keeps) is shown as one line, not a row per fund. */
const SMALL_PART = 0.15
function BucketGaps({ tgt, sum, lockedSum, monthly, age, inflation, plan, retired, yearsToGo = 0, retYear, at = null, freeSafe = 0 }) {
  const { steps, warn, info } = bucketCheck({ tgt, inc: sum('inc'), stb: sum('stb'), gro: sum('gro'), locked: lockedSum, monthly, plan, retired, freeSafe })
  const now = sum('inc') + sum('stb') + sum('gro')
  if (retired && now < 1) return <div className="g2-hint"><div style={{ color: '#fbbf24' }}>No savings are counted for this goal yet. {NO_SAVINGS}</div></div>
  // before retiring the money keeps growing until the spending starts (no new money counted); age: when it starts
  const total = retired ? now : now * Math.pow(1.08, Math.max(0, yearsToGo))
  const yrs = lastsYears(total, monthly, inflation, 0.08, at)   // at: what ends later (school fees) counts only while it lasts
  const lastsLow = age && age + yrs < 85
  const what = 'What to do: spend a little less each month, add some income (part-time work, rent), keep EPF / PPF / NPS as the last backup, and talk to a fee-only adviser.'
  return (
    <div className="g2-hint">
      {!steps.length && !warn.length && !info.length && <div>✓ Every jar is on plan.</div>}
      {steps.map((t, i) => <div key={`s${i}`}>→ {t}</div>)}
      {warn.map((t, i) => <div key={`w${i}`} style={{ color: '#fbbf24' }}>⚠ {t}</div>)}
      {info.map((t, i) => <div key={`i${i}`}>{t}</div>)}
      {monthly > 0 && <div style={lastsLow ? { color: '#fbbf24' } : null}>{lastsLow ? '⚠ ' : ''}{retired ? '' : `From ${retYear}${age ? ` (age ${age})` : ''}, `}{retired ? 'At' : 'at'} {L(monthly)} a month (rising with inflation), your money lasts {yrs >= 60 ? '60+ years' : `about ${yrs} year${yrs === 1 ? '' : 's'}`}{age ? `, until about age ${age + yrs}` : ''}. Assumes about 8% a year average return{retired ? '' : ', and no new money from today'}.</div>}
      {(warn.length > 0 || lastsLow) && <div style={{ color: '#fbbf24' }}>{what}</div>}
    </div>
  )
}
const KIND = { cash: 'taken by the app on the pay day', swp: 'monthly SWP · the CAS import updates it' }
/** Retired: "₹30,000 a month · paid from HDFC savings". Edit in place: sources (fixed amounts), pay day. */
function IncomePlanBox({ plan, status, options, monthly, onSave, payFund, ret }) {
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
          <select value={s.ref} onChange={(e) => { const o = options.find((x) => x.ref === e.target.value); setSrc(i, { ref: o?.ref || '', kind: o?.kind || 'cash', name: o?.name || '' }) }} style={{ flex: '1 1 220px', minWidth: 0, maxWidth: '100%', width: '100%', textOverflow: 'ellipsis', background: 'var(--bg-inset)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 8px', color: 'var(--text-primary)' }}>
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
    <div className="g2-pay"><b>{L(monthly)} every month{ret?.inc > 0 ? ' from your savings' : ''}</b>{ret?.inc > 0 && <span>You spend {L(ret.spend)}, and {L(ret.inc)} rent or pension comes in: these buckets hold and refill only the rest. </span>}<span>{options.length ? <>Set where it comes from: a savings account (the app takes it out each month) or a liquid fund SWP{payFund ? <> like <b>{payFund}</b></> : ''}. <a className="g2-link" onClick={start}>Set up ›</a></> : 'Keep 2 years of expenses in a savings account, sweep-in FD or liquid fund (the Income jar), then set where it comes from.'}</span></div>
  )
  return (
    <div className="g2-pay" style={{ display: 'block' }}>
      <b>{L(status?.payMonthly || 0)} every month{ret?.inc > 0 ? ` from your savings, + ${L(ret.inc)} rent or pension` : ''}</b> <a className="g2-link" style={{ fontSize: 12, marginLeft: 6 }} onClick={start}>Edit</a>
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
  const data = useData()
  const { settings, updateSettings, mfTransactions, assetAllocations } = data
  const allocMap = Object.fromEntries((assetAllocations || []).filter((a) => a.assetAllocation).map((a) => [a.fundCode, a.assetAllocation]))
  const stop = (p.road || []).find((r) => r.k === 'bucket') || (p.road || []).find((r) => r.k === 'goal') || (p.road || []).find((r) => r.k === 'spend')
  const b = stop?.bucket
  const tgt = b?.monthly ? { inc: b.income, stb: b.stability, gro: Math.max(0, p.target - b.income - b.stability) } : null
  const hold = { inc: [], stb: [], gro: [] }
  const small = { inc: 0, stb: 0, gro: 0 }   // small parts of split funds, one line per jar
  const unplaced = []                         // money the app can't place (an "Other" investment with no category)
  const locked = items.filter(isLocked)
  for (const it of items) {
    const { shares } = bucketSharesOf(it, allocMap)
    if (!shares) { unplaced.push(it); continue }
    for (const [b, share] of Object.entries(shares)) {
      if (!(share > 0)) continue
      const k = JAR[b]
      if (share < 0.999 && share < SMALL_PART) small[k] += it.value * share
      else hold[k].push(share >= 0.999 ? it : { ...it, value: it.value * share, part: share })
    }
  }
  // Monthly income plan (retired): where the money comes from, and SWPs estimated until the next CAS import
  const gid = p.goal.goalId
  const iplan = readIncomePlan(settings, gid)
  const options = incomeOptions(hold.inc, mt)
  const ist = retired && b?.monthly ? incomeStatus({ plan: iplan, options, log: readIncomeLog(settings, gid), transactions: mfTransactions || [], monthly: b.monthly }) : null
  const estCut = ist ? ist.rows.reduce((t, r) => t + (r.estimated ? r.pending * r.amount : 0), 0) : 0
  const sum = (k) => hold[k].reduce((t, it) => t + it.value, 0) + small[k] - (k === 'inc' ? estCut : 0)
  // age today, and at the retirement date (before or after today)
  const age = ageNow(p.goal), retAge = age != null ? age + (yearOf(p.goal) - new Date().getFullYear()) : null
  const freeSafe = useFreeSafe(p.goal)   // savings no goal needs: they can go to Growth
  // the refill plan (the same one as the Refill now window): the card's steps come from it
  const goalAttribution = useGoalAttribution()
  const refillPlan = useMemo(() => (retired || p.bucketMode ? computeRetirementPlan({ goal: p.goal, data, goalAttribution }) : null),
    [p.goal, retired, p.bucketMode, goalAttribution, data.settings, data.mfTransactions, data.assetAllocations, data.mfPortfolios, data.stockPortfolios]) // eslint-disable-line react-hooks/exhaustive-deps
  // the safe money the refill says to use now: the FDs, and EPF / PPF / NPS too when the FDs aren't enough
  const safeUse = (refillPlan?.warnings || []).find((w) => w.code === 'use-safe-money')
  const freeVal = (safeUse?.sources || []).filter((x) => !x.locked).reduce((t, x) => t + (Number(x.value) || 0), 0)
  const useNow = (safeUse?.sources || []).filter((x) => !x.locked || safeUse.amount > freeVal + 1).map((x) => x.investmentId)
  const reminders = retired || p.bucketMode ? bucketReminders({ items, age, retAge, useNow }) : []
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
  // under a fund's name: how much of it is this goal's, and which part of the fund this jar holds
  const pc = (x) => `${Math.round(x * 100)}%`
  const jarNote = (it, k) => [
    it.fraction != null && it.fraction < 0.995 ? `${pc(it.fraction)} of it for this goal` : '',
    it.part ? `its ${k === 'gro' ? 'equity' : 'debt and cash'} part (${pc(it.part)})` : it.kind === 'mf' ? (isGold(it.holding) ? 'gold / silver' : `${pc(it.eq || 0)} equity`) : '',
  ].filter(Boolean).join(' · ')
  const jar = (k, label, sub) => (
    <div className={`g2-jar ${k}`}>
      <div className="g2-jh"><JarSvg c={JC[k]} f={retired || p.bucketMode ? (tgt?.[k] ? shown(k) / tgt[k] : sum(k) / tot) : sum(k) / tot} /><div><div className="nm">{label}</div><div className="amt">{L(shown(k))}</div><div className="of">{tgt?.[k] && (retired || p.bucketMode) ? `of ${L(tgt[k])} · ` : ''}{sub}</div></div></div>
      <div className="g2-jf">{hold[k].length || small[k] > 0.5 ? <>{hold[k].sort((a, c) => c.value - a.value).map((it, i) => <div key={i}><span>{name(it)}{jarNote(it, k) && <small style={{ display: 'block', opacity: 0.7, fontSize: 11 }}>{jarNote(it, k)}</small>}</span><b>{L(it.value)}</b></div>)}{small[k] > 0.5 && <div><span>{k === 'gro' ? 'Equity inside debt funds' : 'Cash and debt inside equity funds'}<small style={{ display: 'block', opacity: 0.7, fontSize: 11 }}>small parts of funds counted by their own mix</small></span><b>{L(small[k])}</b></div>}</> : <div><span>{k === 'inc' ? 'A liquid fund will hold this' : 'Nothing here yet'}</span><b /></div>}</div>
    </div>
  )
  return (
    <div className="g2-bk">
      {retired && b?.monthly ? <IncomePlanBox plan={iplan} status={ist} options={options} monthly={b.monthly} onSave={saveIncome} payFund={payFund ? name(payFund) : ''} ret={p.goal.retPay} />
        : retired ? null : <div className="g2-btl"><div className={!p.bucketMode ? 'on' : ''}>Until {yearOf(p.goal) - 5}: one growth mix</div><div className={p.bucketMode ? 'on' : ''}>{yearOf(p.goal) - 5}–{yearOf(p.goal)}: fill the jars</div><div>From {yearOf(p.goal)} (retirement): live from them</div></div>}
      <div className="g2-jars">{jar('gro', 'Growth', 'the rest · equity, gold')}{jar('stb', 'Stability', 'next 5 years · debt, FDs')}{jar('inc', 'Income', '2 years of expenses · cash, liquid')}</div>
      {free > 0 && <div className="g2-pay"><b>{L(free)} free money</b><span>Cash above 2 years of expenses. It is not part of Income: it fills Stability first, then Growth (see below).</span></div>}
      {(retired || p.bucketMode) && tgt && <BucketGaps tgt={tgt} sum={sum} lockedSum={locked.reduce((t, it) => t + it.value, 0)} monthly={b.monthly} age={retired ? age : retAge} inflation={inflOf(p.goal)} plan={refillPlan} retired={!!retired} yearsToGo={Math.max(0, p.years || 0)} retYear={yearOf(p.goal)} at={getRetirementExpenseBasis(p.goal).at} freeSafe={freeSafe} />}
      {unplaced.length > 0 && <p className="g2-hint">Not in a jar: {unplaced.map(name).join(', ')} ({L(unplaced.reduce((t, it) => t + it.value, 0))}). The app can't tell what kind of money it is: set its category (Cash, Debt or Equity) in Other investments.</p>}
      {reminders.length > 0 && <div className="g2-hint">{reminders.map((r, i) => <div key={i} style={r.type === 'warn' ? { color: '#fbbf24' } : null}>{r.type === 'warn' ? '⚠ ' : '📅 '}{r.text}</div>)}</div>}
      {retired && refilled && <p className="g2-hint">✓ Last refill marked done on {refilled.date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}. The jars show it after your next CAS import.</p>}
      {locked.length > 0 && <p className="g2-hint">🔒 EPF / PPF / NPS ({L(locked.reduce((t, it) => t + it.value, 0))}) count in Stability but are never switched and never pay your income: they stay where they are, earning interest, until you withdraw them by their own rules (EPF at retirement or later, PPF at maturity){retired ? '. You have retired, so you can take EPF out whenever you need it' : ''}. When you do, put the money in a liquid or debt fund.</p>}
      <div className="g2-flow"><div><b className="g2-fn">Growth</b>→ refills Income and Stability in good years</div><div><b className="g2-fn">Stability</b>→ refills Income after a fall</div><div><b className="g2-fn">Income</b>↓ pays your monthly income</div></div>
      <p className="g2-hint">{retired ? 'You spend only from Income. Once a year a Refill plan shows on this card: from Growth when the market is near its high, from Stability after a fall (Growth is not sold then).' : p.bucketMode ? 'In the last 5 years the app fills Stability first, then Income in the last 2 years: a little each quarter, only when the market is good (the step shows on this card).' : `Until ${yearOf(p.goal) - 5} everything grows together; then the app starts filling the jars.`}</p>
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
          <div><h2>Plan your first goal</h2><p>Tell the app what the money is for and when. It works out how much is needed today, takes it from your investments (goals due in the next 5 years first, then the emergency fund, then the rest), and shows the steps for each month.</p></div>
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
  const exp = Number(g.monthlyExpenses) || 0, infl = inflOf(g)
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
        <p className="min-w-0 flex-1 sm:truncate text-[13px] leading-snug text-[var(--text-muted)]" title={[title, text].filter(Boolean).join(' · ')}>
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
      {cells.filter(Boolean).map((c) => c.el ? <Fragment key={c.label}>{c.el}</Fragment> : (
        <div key={c.label} className={`gl-sc ${c.tone || ''}`}><span>{c.label}</span><b>{c.value}</b>{c.note && <small>{c.note}</small>}</div>
      ))}
    </div>
  )
}

/**
 * All goals together, today: needed against held, as one number and split into Debt and Equity (a bar each: the solid
 * part is what you have, the line is what is needed), then the one thing to do. A shortfall says which kind of money
 * is missing, so new money goes to debt / liquid funds when debt is short (an emergency fund with no debt), to equity
 * funds when equity is.
 */
export function AllGoalsCard({ all, todo, extra, extraEq, spare = 0, fam, nMonth, firstTodo, shortStep, onSteps }) {
  const short = all.short > 1000
  const tiny = Math.max(1000, all.need * 0.005)
  // only a retired goal is short: no salary to add money from, so the card says how long the money lasts instead
  const rets = all.rows.filter((r) => r.p.isRet), retiredNow = rets.length > 0 && rets.every((r) => r.p.years <= 0)
  const opens = retiredNow && all.rows.some((r) => (r.p.att?.items || []).some((it) => /^(epf|vpf|ppf)$/i.test(String(it.holding?.investmentType || '').trim())))
  const onlyRet = short && retiredNow && all.rows.every((r) => r.p.isRet || !((goalStatus(r.p).short || 0) > 1000))
  const retWords = onlyRet ? retiredShort(rets.slice().sort((a, b) => (goalStatus(b.p).short || 0) - (goalStatus(a.p).short || 0))[0].p) : null
  const kinds = [
    { k: 'd', name: 'Debt', sub: all.locked > 1 ? 'debt funds, FDs, cash, EPF / PPF / NPS' : 'debt and liquid funds, FDs, cash', need: all.debtNeed, have: all.debtHave },
    { k: 'e', name: 'Equity', sub: 'equity funds and stocks', need: all.eqNeed, have: all.eqHave },
  ]
  // where the missing money should go: the kind that is short first
  // (the same split as the Add money step, which already counts this month's moves between equity and debt)
  const debtShort = Math.max(0, all.debtNeed - all.debtHave), eqShort = Math.max(0, all.eqNeed - all.eqHave)
  // each kind's share of what is needed and of what you have (the two shares add up to 100)
  const shareOf = (a, t) => (t > 0 ? Math.round((a / t) * 100) : 0)
  const dn = shareOf(all.debtNeed, all.need), dh = shareOf(all.debtHave, all.has)
  const mix = { d: [dn, dh], e: [all.need > 0 ? 100 - dn : 0, all.has > 0 ? 100 - dh : 0] }
  const toDebt = shortStep ? shortStep.toDebt : Math.min(all.short, debtShort), toEq = shortStep ? shortStep.toEq : Math.max(0, all.short - toDebt)
  const where = !(toEq > 0) ? 'debt or liquid funds' : !(toDebt > 0) ? 'equity funds' : `debt or liquid funds (${L(toDebt)}) and equity funds (${L(toEq)})`
  // Rebalance comes first when there is one: the line names it, and Add money follows
  const move = /^Rebalance/.test(firstTodo || '')
  const lump = shortStep?.lump ?? all.short, sipMore = shortStep?.sip || 0
  const todoText = move ? <>{firstTodo}.{short ? <> Then add money to {where}: <b>{L(lump)}</b> once{sipMore > 0 ? <>, or <b>{L(sipMore)}</b> a month</> : ''}.</> : ''}</>
    : all.has < 1 ? <>No savings are counted for your goals yet. {NO_SAVINGS}</>
    : retWords ? <>{retWords.lasts}. About <b>{L(retWords.less)}</b> a month less spending, or more income, closes the gap.</>
    : short ? <>Add money to {where}: <b>{L(lump)}</b> once{sipMore > 0 ? <>, or <b>{L(sipMore)}</b> a month</> : ''}.{eqShort < tiny && all.eqHave - all.eqNeed > tiny ? ' Equity has enough.' : ''}</>
      : firstTodo ? <>{firstTodo}.</> : null
  return (
    <div className="ag">
      <div className="ag-top">
        <div className="ag-sum">
          <span className="ag-lbl">All goals today</span>
          <b className="ag-big">{L(all.has)}<small>of {L(all.need)} needed</small></b>
          {short ? (
            <div className="ag-req" role="group" aria-label="What your goals need">
              <div><span>{onlyRet ? 'Retirement is short by' : 'Lump sum needed today'}</span><b>{L(lump)}</b></div>
              {sipMore > 0 && <div><span>or SIP needed, more a month</span><b>+{L(sipMore)}</b></div>}
            </div>
          ) : <span className="ag-pill ok">On track</span>}
          <small className="ag-sip">SIPs running {L(todo.runningSip)} a month{todo.runningContrib > 0 ? ` + ${L(todo.runningContrib)} into EPF, PPF, NPS or RD` : ''}{!short && spare >= 1000 ? ` · ${L(spare)} of it is more than your goals need` : ''}{extra > 1000 ? ` · free money ${L(extra)} (${extraEq}% equity)` : ''}</small>
        </div>
        <div className="ag-kinds">
          {/* needed today, what you have and the difference, for debt and for equity: one table, so the columns line up */}
          <table className="ag-tv">
            <caption className="ag-sr">Debt and equity for all goals: needed today, what you have, and the difference</caption>
            <colgroup><col className="ag-c0" /><col /><col /><col /></colgroup>
            <thead><tr><td /><th scope="col">Needed<span className="ag-lg"> today</span></th><th scope="col">You have</th><th scope="col">Difference</th></tr></thead>
            <tbody>
              {kinds.map((x) => {
                const d = x.have - x.need, ok = Math.abs(d) < tiny, tone = ok ? 'ok' : d < 0 ? 'warn' : ''
                const [pn, ph] = mix[x.k]
                return (
                  <tr key={x.k} className={x.k}>
                    <th scope="row" title={x.sub}><i aria-hidden="true" />{x.name}</th>
                    <td><b>{L(x.need)}</b><small>{pn}%</small></td>
                    <td><b>{L(x.have)}</b><small>{ph}%</small></td>
                    <td className={tone}><b>{ok ? 'Enough' : L(Math.abs(d))}</b>
                      <small>{ok ? '\u00a0' : d < 0 ? 'short' : <><span className="ag-lg">more than needed</span><span className="ag-sm">more</span></>}</small></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {all.locked > tiny && <p className="ag-tnote">Debt includes {L(all.locked)} in EPF / PPF / NPS: {!retiredNow ? 'it is for retirement only and is never sold' : opens ? 'it goes to retirement first, and to another goal only when your other money is not enough (NPS stays with retirement)' : 'NPS stays with retirement, because part of it must buy a pension'}.</p>}
        </div>
      </div>
      {nMonth > 0
        ? <button type="button" className="ag-do" onClick={onSteps}><i className="g2-num">{nMonth}</i><span><b>To do this month:</b> {todoText}{nMonth > (move && short ? 2 : 1) ? ` +${nMonth - (move && short ? 2 : 1)} more.` : ''}</span><em>See the steps ›</em></button>
        : <div className="ag-do ok"><span>✓ <b>Nothing to do this month.</b> {Math.abs(all.eqHave - all.eqNeed) < tiny ? 'All goals have what they need today, in debt and in equity.'
            : all.bucketDebtShort > tiny && all.bucketDebtShort >= (all.debtNeed - all.debtHave) * 0.5
              ? 'Debt is below what is needed because retirement is still building its buckets: its own steps move a little from equity each quarter, when the market is good.'
            : all.need > 0 && (Math.abs(all.eqHave - all.eqNeed) / all.need) * 100 < FAMILY_BAND
              ? `${all.eqHave < all.eqNeed ? 'Equity is below and debt above' : 'Equity is above and debt below'} what is needed, by less than ${FAMILY_BAND}%: the app moves money only from ${FAMILY_BAND}%${all.eqHave < all.eqNeed && todo.runningSip > 0 ? ', and your SIPs into equity funds close it' : ''}.`
            : retiredNow && all.bucketGoals?.length > 0
              ? 'Your goals are covered. Retirement follows its 3 buckets: open it to see them, and what could go to Growth (equity) for your later years.'
            : all.bucketGoals?.length > 0
              ? 'Retirement is in its last 5 years: its money follows its 3 buckets, and their own steps (on the retirement page) move it each quarter, not here.'
            : all.eqHave < all.eqNeed
              ? `Equity is below what is needed, but the money above it is ${[all.locked > tiny && 'in EPF / PPF / NPS (never sold)', fam && Math.abs(fam.haveEq - fam.needEq) < FAMILY_BAND && "near goals' safe money", 'in FDs, deposits or cash the app does not move'].filter(Boolean).join(', or ')}. ${todo.runningSip > 0 ? 'Your SIPs into equity funds close it.' : 'When an FD matures, or with new money, use equity funds.'}`
              : 'Equity is above what is needed, but what is over cannot be sold now (stocks, ELSS, or money kept for a near goal).'}</span></div>}
    </div>
  )
}

/** The goals as one table, nearest first. A row opens the goal's details; what needs doing shows under its row. */
/** A goal's target today as one bar: equity (green) and debt (blue), the % in words under it. */
function GoalsTable({ rows, all, mt, navigate }) {
  const of = Object.fromEntries(all.rows.map((r) => [r.p.goal.goalId, r]))
  const pc = (x, t) => (t > 0 ? Math.round((x / t) * 100) : 0)
  const cover = all.need > 0 ? Math.min(100, Math.floor((all.has / all.need) * 100)) : 100
  return (<>
    <div className="gl-tbl gl-tbl2">
      <div className="gl-h">
        <span>Goal</span><span>Needed today</span><span>Allocated today</span><span />
      </div>
      {rows.map((p) => <GoalRow key={p.goal.goalId} p={p} r={of[p.goal.goalId]} mt={mt} navigate={navigate} />)}
      {rows.length > 1 && (
        // the total of the rows above, set apart like a table's total line: its own colour, a TOTAL tag, bigger amounts
        <div className="gl-row gl-tot">
          <div className="gl-main">
            <span className="gl-g"><span className="gl-ic gl-tic"><Layers size={18} aria-hidden="true" /></span><span className="gl-nm"><b><i className="gl-tag">Total</i>All goals</b><small>{rows.length} goals · one pot of money and SIPs</small></span></span>
            <span className="gl-c"><b>{L(all.need)}</b>
              <span className="gl-split" aria-hidden="true"><i className="d" style={{ width: `${pc(all.debtNeed, all.need)}%` }} /><i className="e" style={{ width: `${pc(all.eqNeed, all.need)}%` }} /></span>
              <small><em className="d">{pc(all.debtNeed, all.need)}% debt</em> · <em className="e">{pc(all.eqNeed, all.need)}% equity</em></small></span>
            <span className="gl-c"><b>{L(all.has)}</b><small className={`gl-pill ${all.short > 1000 ? 'warn' : 'ok'}`}>{all.short > 1000 ? `${cover}% of what they need` : '✓ all they need'}</small></span>
            <span />
          </div>
        </div>
      )}
    </div>
    <p className="gl-how"><Info size={15} aria-hidden="true" /><span><b>How this works:</b> each goal says what it needs today to reach its amount on its date, with your SIPs counted. A near goal needs mostly debt (safe money), a far goal mostly equity; the emergency fund is all debt. Your money and your SIPs are one pot for all goals: safe money goes first to goals due in the next 5 years, then to the emergency fund, and equity to the far goals. {rows.some((p) => p.isRet && rows.some((x) => !x.isRet && !x.ef && new Date(x.goal.targetDate) > new Date(p.goal.targetDate))) ? 'Retirement is paid month by month, so what you live on until a later goal is paid comes first, then that goal, then your later years. ' : ''}So enough or short, and what to do, are for all goals together, at the top.</span></p>
  </>)
}

function GoalRow({ p, r, mt, navigate }) {
  const g = p.goal, gs = goalStatus(p), due = gs.due
  const pays = p.isRet ? getRetirementExpenseBasis(g).monthlyExpense : 0
  const income = !p.isRet ? null : `${L(pays > 0 ? pays : (p.target * 0.04) / 12)} a month${g.retPay?.inc > 0 ? ` + ${L(g.retPay.inc)} rent or pension` : ''}`
  const ef = g.goalType === 'Emergency Fund'
  const dp = r.need > 0 ? Math.round((r.debt / r.need) * 100) : 0
  const full = !(gs.short > 0), cover = r.need > 0 ? Math.min(99, Math.floor((p.has / r.need) * 100)) : 0
  // nothing needed today and nothing held: its date is far enough for the SIPs alone to build it
  const bySip = full && !due && r.need < 1 && p.has < 1
  return (
    <div id={`goal-${g.goalId}`} className={`gl-row ${due ? gs.tone : ''}`}>
      <button type="button" className="gl-main" onClick={() => navigate(`/goals/plan/${encodeURIComponent(g.goalId)}`, { state: { cfFrom: 'goals' } })} title={`${g.goalName}: open it`}>
        <span className="gl-g"><span className="gl-ic">{icon(g)}</span>
          <span className="gl-nm"><b>{mt(g.goalName)}{due && <i className={`gl-tag ${gs.tone}`}>{gs.badge}</i>}</b><small>{ef ? '' : `${monthYear(g)} · `}{gs.when} · {p.isRet ? income : `goal ${L(p.target)}${g.payYears > 1 ? ` over ${g.payYears} yrs` : ''}`}{g.familyMemberName ? ` · ${mt(g.familyMemberName)}` : ''}</small></span></span>
        <span className="gl-c"><b>{r.need >= 1 ? L(r.need) : '₹0'}</b><small title={r.locked > 1 && !ef ? `Debt includes ${L(r.locked)} in EPF / PPF / NPS, which is never sold` : undefined}>{bySip ? 'nothing yet' : dp >= 100 ? <em className="d">all debt{ef ? ': needed any day' : ''}</em> : dp <= 0 ? <em className="e">all equity</em> : <><em className="d">{dp}% debt</em> · <em className="e">{100 - dp}% equity</em></>}</small></span>
        <span className="gl-c"><b>{p.has >= 1 ? L(p.has) : '₹0'}</b><small className={full ? 'ok' : 'warn'}>{bySip ? 'your SIPs build it' : full ? (due ? 'kept for it' : 'all it needs') : `${cover}% of what it needs`}</small></span>
        <ChevronRight size={16} className="gl-go" />
      </button>
    </div>
  )
}

/** This month for all goals: one card. Rebalance and Add money are for all goals together (the money is shared);
 *  Withdraw is for a goal whose date has come; the retirement refill moves money between its own buckets. */
/** Goals whose date has come and that need a Withdraw step (money ready, or short of its amount). */
export const dueOf = (live, readyOf) => live.filter((p) => { const gs = goalStatus(p); return gs.due && (readyOf[p.goal.goalId] || gs.short > 0) })
/** How many actions This month has: Rebalance (one, its steps inside), Add money, and each Withdraw. */
export const monthCount = ({ steps, shortStep, readyOf, live, retDue = 0 }) => (steps.length ? 1 : 0) + (shortStep ? 1 : 0) + dueOf(live, readyOf).length + retDue

export function ThisMonth({ steps, shortStep, refill = [], readyOf, live, fam, mt, pname, closeGoal, navigate, retDue = [] }) {
  const due = dueOf(live, readyOf)
  const rets = live.filter((p) => p.isRet)
  // the retirement buckets' step (a refill, this quarter's step, or what to use when Income is short) is an action too
  const n = (steps.length ? 1 : 0) + (shortStep ? 1 : 0) + due.length + retDue.length
  // only retired goals are short: what helps is spending less or more income, not "add money" from a salary
  const shortNow = live.filter((p) => (goalStatus(p).short || 0) > 1000)
  const retWords = shortStep && shortNow.length > 0 && shortNow.every((p) => p.isRet && p.years <= 0) ? retiredShort(shortNow[0]) : null
  let k = 0
  return (
    <div className="g2-card g2-month">
      {n > 0
        ? <div className="g2-mhd warn"><b>{n} action{n > 1 ? 's' : ''} needed this month</b><span>Do {n > 1 ? 'them in this order' : 'it'}, with the exact funds. {retDue.length && n === retDue.length ? `${n > 1 ? 'They are' : 'It is'} for your retirement buckets.` : retDue.length ? 'The retirement step is for its buckets; the others are for all goals together.' : `${n > 1 ? 'Each one is' : 'It is'} for all goals together.`}</span></div>
        : <div className="g2-mhd ok"><b>✓ Nothing to do this month</b><span>All goals are covered and the money is close enough to its target. Keep your SIPs running.</span></div>}
      {steps.length > 0 && (
        <TodoLine n={++k} tone="amber" icon={ArrowLeftRight} title={`Rebalance: move ${moveText(steps)}`}
          text={[...new Set([...steps.map((x) => x.goal && mt(x.goal.goalName)), ...steps.flatMap((x) => (x.helps || []).map((g) => mt(g.goalName)))].filter(Boolean))].join(', ')} action="See steps">
          <RebalancePlan steps={steps} fam={fam} mt={mt} pname={pname} closeGoal={closeGoal} navigate={navigate} />
        </TodoLine>
      )}
      {shortStep && retWords && (
        <TodoLine n={++k} tone="amber" icon={TrendingUp} title="Retirement is below its goal" text={`${retWords.lasts}`} action="What helps">
          <div className="g2-card g2-in"><p className="g2-hint" style={{ margin: 0, fontSize: 13 }}><b>{retWords.lasts}</b>{retWords.none ? '. ' : ' (rising with inflation, growing about 8% a year). '}{retWords.how} Or add {L(shortStep.lump)} once, for example when a property is sold.</p></div>
        </TodoLine>
      )}
      {shortStep && !retWords && (
        <TodoLine n={++k} tone="amber" icon={TrendingUp} title="Add money" text={`Lump sum ${L(shortStep.lump)} once${shortStep.sip > 0 ? `, or SIP +${L(shortStep.sip)} a month` : ''}`} action="See options">
          <div className="g2-card g2-all g2-in"><ShortStep s={shortStep} pname={pname} mt={mt} /></div>
        </TodoLine>
      )}
      {refill.length > 0 && (
        // a choice, not an action: the emergency fund refills month by month anyway (Add money); with a good market it
        // can also be filled now from equity
        <TodoLine icon={ShieldCheck} title="Optional: refill the emergency fund now"
          text={`move ${L(refill.reduce((t, x) => t + (Number(x.total) || 0), 0))} from equity · the market is good`} action="See steps">
          <div className="g2-card g2-in">{refill.map((x, i) => <Step key={i} s={x} n={i + 1} mt={mt} pname={pname} closeGoal={closeGoal} navigate={navigate} />)}</div>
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
                  <div><b>{p.has >= 1 ? `Only ${L(p.has)} of ${L(p.target)} is allocated` : 'Nothing is allocated to it'}</b><span>{p.has >= 1 ? 'Use what is there, or give it more time.' : 'Move the date, lower the amount, or mark it not needed.'}</span></div>
                  <button onClick={() => navigate(`/goals/classic?edit=${encodeURIComponent(p.goal.goalId)}`)} className="px-4 py-2.5 text-sm font-semibold rounded-lg border border-[var(--border-light)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors">Edit goal</button>
                </div>
              )}
            </div>
          </TodoLine>
        )
      })}
      {rets.map((p) => <RetirementActions key={p.goal.goalId} goal={p.goal} slot="alert" n={retDue.includes(p.goal.goalId) ? ++k : undefined} />)}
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
      ['How does the app plan my goals?', <p>For each goal you give an amount in today's money, a date, how fast its cost rises (inflation) and the return you expect. The app grows the amount by inflation up to the date, then works out how much is needed <b>today</b> so that this money, plus your SIPs, reaches it. Every day it checks your goal money against that.</p>],
      ['What returns does it count?', <p>The return you set on the goal is for the part in <b>equity</b>. The part in <b>debt</b> (debt and liquid funds, FDs) is counted at 7% a year, and EPF / PPF / NPS at 8%. A goal moves to debt as its date comes near, so it grows slower in its last years, and the app counts that. This is why a goal needs a little more today than a single return would say: it is the safer number.</p>],
      ['Which money counts for goals?', <p>What you tick in <b>Allocate Money for Goals</b>: mutual funds, stocks, FDs, RDs, bonds, cash and savings. EPF, PPF, NPS, VPF and Sukanya count for retirement only. Real estate, physical gold, unlisted shares and crypto never count, because they can't be sold at a fair price on the day you need the money.</p>],
      ['How is the money shared between goals?', <p>No fund belongs to one goal. The app shares all of it in three steps: <b>safe money</b> goes to the nearest goals first (the emergency fund before everything), <b>equity</b> goes to the goals with the most time, and anything a goal still needs comes from what is left. When there isn't enough, the emergency fund is filled first, then the nearest goal, so a gap shows on the farthest goal: it has the most time to catch up.</p>],
      ['How are my SIPs counted?', <p>All your running SIPs are one stream for all goals, just like the money. The money you already have fills the nearest goals first; your SIPs then build what is still missing, nearest goal first, each until its own date. When a goal is paid, its part of the SIPs carries on for the next goal, so nothing is lost. A person's SIPs are counted until that person's retirement goal date, since there is no salary to run them from after that. EPF / PPF / NPS contributions stay with retirement. There is no SIP "per goal" to manage: if the total is not enough, <b>Add money</b> shows one amount for all goals.</p>],
      ['What do On track, ₹X short, Covered and ₹X ahead mean?', <p><b>On track</b>: what is allocated to it today, plus the SIPs counted for it, reaches the goal amount by its date. <b>₹X short</b>: it needs ₹X more today, or a bigger SIP (see Add money, for all goals together). <b>Covered</b>: the full amount is already allocated. <b>₹X ahead</b>: it has more than it needs today. <b>Filling</b> (the emergency fund): it is short, but the SIP you run into a liquid fund fills it within a year. <b>Ready to withdraw</b>: its date is less than a month away and its money is locked for it.</p>],
      ['How is the emergency fund handled?', <p>It is needed in full any day, so it has no date to wait for, and it holds only safe money (liquid and debt funds, FDs, cash), never equity. Goals due in the next 5 years keep their own safe money first; the emergency fund takes the safe money left after them. If that is not enough (you used some of it, or there never was enough), it shows <b>Refill</b> with what is missing, and Add money refills it slowly from new money: a SIP into a liquid fund within a year (a debt SIP you already run counts), or once if you have the money. Equity is never sold for it, so using it in a bad market never forces a sale. Only when the market is good (your equity funds within 10% of their high) the app also offers filling it now from equity, as a choice.</p>],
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
      ['What is "Add money"?', <p>When all goals together are short: one amount to invest once (a lump sum), or one SIP increase. Either one is enough. New money fills the emergency fund and the nearest goals first, so the app checks the amount on the whole plan: after adding it, no goal is short. That is why it can be a little more than the gaps added up. The new money goes where it is missing: into a debt or liquid fund you already hold when debt is short (an emergency fund or a near goal without safe money), the rest into your equity funds by each portfolio's fund targets. A goal whose date has come can only be filled with money today, so the SIP option shows that part once.</p>],
      ['What is "Make it safer"?', <p>A goal within 5 years that holds 20 points more equity than its plan gets its own step: sell that part of its equity funds and buy a liquid or debt fund. When its money is in two people's funds, there is one step for each person, so every sale and its buy stay in the same name. ELSS (locked for 3 years) and EPF / PPF / NPS are never sold; money in shares or hybrid funds gets a step to move it yourself.</p>],
      ['SIP or one amount: what is the difference?', <p>Either one closes the gap. One amount starts working straight away. A SIP spreads it over the years, so it adds up to more in total, because the later money has less time to grow. A SIP added today is counted until the family's first retirement (when it shows "until you retire"). Pick what suits your cash flow.</p>],
      ['What happens when a goal\'s date comes?', <p>A month before the date, the app <b>locks</b> the goal's money: the exact units in each fund, plus any FD or cash. Your other goals stop counting it, so nothing is counted twice. <b>Withdraw</b> lists those units: sell them when you pay, then tick what you used and press <b>I've withdrawn the ticked ones</b>. The goal closes. What you ticked stays out of your other goals until your statement shows it sold (60 days at most); what you didn't tick goes back to them at once.</p>],
      ['What if I switch a locked fund to another fund?', <p>A switch your statement shows as a switch (within the same fund house) moves the lock to the new fund: still locked for the goal. Any other sale just shows as sold. The app never guesses what a sale was for: you tell it when you close the goal.</p>],
      ['How are fees paid over several years handled?', <p>Set <b>Withdraw</b> to "Over N years" in the goal (education goals start at 4 years). It pays once a year from the date, each payment a little more than the last as fees rise. Each year's money keeps its own glide path, so only the next payment needs to be safe. After you pay, tick what you used: the goal moves on to the next year with the rest.</p>],
    ] },
    { title: 'Retirement', icon: TreePalm, items: [
      ['How do the 3 buckets work?', <p>From 5 years before retiring, its money moves into <b>Income</b> (2 years of expenses, in liquid funds), <b>Stability</b> (the next 5 years: hybrid and debt funds, FDs, EPF / PPF / NPS) and <b>Growth</b> (equity, for later years). They fill a little each quarter when the market is good, Stability first and Income in the last 2 years. After retiring, monthly income comes from Income; once a year Income is refilled from Stability, and Stability from Growth after good years.</p>],
      ['Why do EPF / PPF / NPS have their own line?', <p>They are retirement's money, counted as debt, and they can't be sold. The steps never move them; they only mean retirement needs less debt elsewhere. Once you have retired, EPF and PPF can be taken out: they still go to retirement first, and pay for another goal only when your other money is not enough.</p>],
      ['Is my rent or pension counted?', <p>Yes. Add it in <b>Income & expenses</b>; the retirement goal then plans only for what your savings must pay. You spend ₹20,000 and ₹12,000 rent comes in: savings pay ₹8,000 a month, the goal is that much smaller, and Income and Stability hold and refill only that. Interest on your savings is not taken off, because it comes from the same money.</p>],
      ['What about costs that end, like school fees or an EMI?', <p>They count only while they last. School fees until 2032 add those years' fees to the goal, not fees for life. The same with another person's salary: it helps until they retire.</p>],
      ['I have retired and my children still study. Who gets the money first?', <p>Retirement is paid month by month, not on one day. So the order is: what you live on until the last college payment, then the college fees, then your later years. If the money is short, it shows as how many years your money lasts, and the fees are not left with nothing.</p>],
    ] },
    { title: 'When markets move', icon: TrendingDown, items: [
      ['What if the market falls?', <p>Money you need soon is already in debt, so it is safe. Money needed later has years to recover, and the app doesn't ask you to sell equity in a fall to fix a short goal. If a goal ends up short, Add money shows what to add. In retirement, Growth is left alone in a fall and income comes from Income and Stability.</p>],
      ['Why do my numbers change every day?', <p>Fund prices change every day, so the money allocated, each goal's status and the targets in rupees move with them. The plan checks again with today's values each time.</p>],
    ] },
    { title: 'Your part', icon: UserCheck, items: [
      ['What do I need to do?', <p>Keep your SIPs running, import your latest statements, and open the Goals page now and then. When the tab says <b>Action needed</b>, do the steps in order. Nothing else.</p>],
      ['Is this investment advice?', <p>No. The app follows simple rules (the glide path, the buckets, the {FAMILY_BAND}-point check) on your own data, and it doesn't know your whole situation. For advice, talk to a SEBI-registered investment adviser.</p>],
    ] },
  ]
  return <Faq sections={sections} openFirst />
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
    // new money goes to the kind that is missing for all goals together: debt / liquid funds first, the rest equity
    const debtBuys = s.buys.filter((b) => b.kind === 'debt'), eqBuys = s.buys.filter((b) => b.kind !== 'debt' && b.fund)
    const eqNone = s.buys.filter((b) => b.kind !== 'debt' && !b.fund).reduce((t, b) => t + b.amount, 0)
    const byPort = {}
    for (const b of eqBuys) byPort[b.portfolioId] = (byPort[b.portfolioId] || 0) + b.amount
    const once = Object.entries(byPort).sort((a, b) => b[1] - a[1])
    const [open, setOpen] = useState(false)
    const where = s.toDebt > 0 ? (s.toEq > 0 ? <>into <strong>debt or liquid funds</strong> first ({L(s.toDebt)}), the rest into equity funds</> : <>into <strong>debt or liquid funds</strong>: debt is what your goals are short of today</>) : <>into <strong>equity funds</strong>: {s.moved > 1000 ? 'this month\'s move to debt already gives your goals the debt they need' : 'your goals have the debt they need'}</>
    return (
    <div className="g2-step">
      <div className="g2-sh g2-shs"><div><b>{s.sip > 0 ? 'Add money: pick one' : 'Add money'}</b><p>{s.sip > 0 ? 'Either one is enough. ' : ''}The new money goes {where}. It counts for all goals together.</p></div></div>
      <div className="g2-two">
        <div className="g2-pk buy">
          <div className="g2-pkh"><span className="g2-chip buy">LUMP SUM</span><span>Invest once</span><b>{L(s.lump)}</b></div>
          {debtBuys.map((b, i) => <div key={`d${i}`} className="g2-pkr"><span><i className="g2-kd d">debt</i>{b.fund ? <>{fname(b.fund)} <small className="g2-pkn">in {pname(b.portfolioId)}</small></> : 'A debt or liquid fund of your choice'}</span><span className="v"><b>{L(b.amount)}</b></span></div>)}
          {once.map(([pid, v]) => (
            <div key={pid}>
              <div className="g2-pkr"><span><i className="g2-kd e">equity</i><i className="g2-pf">📁</i>{pname(pid)}</span><span className="v"><b>{L(v)}</b></span></div>
              {open && eqBuys.filter((b) => b.portfolioId === pid).map((b, i) => <div key={i} className="g2-pkf"><span>{fname(b.fund)}</span><span>{L(b.amount)}</span></div>)}
            </div>))}
          {eqNone > 0 && <div className="g2-pkr"><span><i className="g2-kd e">equity</i>An equity fund</span><span className="v"><b>{L(eqNone)}</b></span></div>}
          {eqBuys.length > 0 && <button className={`g2-pb g2-pkb ${open ? '' : 'g2-pulse'}`} onClick={() => setOpen(!open)}>{open ? 'Hide funds ▴' : `Show the ${eqBuys.length} equity fund${eqBuys.length > 1 ? 's' : ''} ▾`}</button>}
        </div>
        {s.sip > 0 && <em className="g2-orw">or</em>}
        {s.sip > 0 && <div className="g2-pk sip">
          <div className="g2-pkh"><span className="g2-chip sip">SIP</span><span>Add every month{s.sipStops ? ', until you retire' : ''}</span><b>+{RS(s.sip)}<em>/mo</em></b></div>
          {s.now > 0 && <div className="g2-pkr g2-pknow"><span><i className="g2-kd d">once</i>Also now, for {(s.nowGoals || []).map((g) => mt(g.goalName)).join(', ')}<small className="g2-pkn">a SIP comes too late for it</small></span><span className="v"><b>{L(s.now)}</b></span></div>}
          {s.sipRows.map((r, i) => r.kind === 'debt'
            ? <div key={i} className="g2-pkr"><span><i className="g2-kd d">debt</i>{r.fund ? <>{fname(r.fund)} <small className="g2-pkn">in {pname(r.portfolioId)}</small></> : 'A debt or liquid fund of your choice'}{s.efSip > 0 && <small className="g2-pkn">{RS(s.efSip)} of it fills the emergency fund in about a year; then put that part in an equity fund</small>}</span><span className="v">{r.fund && r.sipFrom > 0 ? <><s>{RS(r.sipFrom)}</s> → <b>{RS(r.sipFrom + r.sip)}</b></> : <b>{RS(r.sip)}</b>}</span></div>
            : <div key={i} className="g2-pkr"><span><i className="g2-kd e">equity</i>{r.portfolioId ? <><i className="g2-pf">📁</i>{pname(r.portfolioId)} <small className="g2-pkn">portfolio SIP</small></> : 'A new SIP in an equity fund'}</span><span className="v">{r.portfolioId ? <><s>{RS(r.sipFrom)}</s> → <b>{RS(r.sipFrom + r.sip)}</b></> : <b>{RS(r.sip)}</b>}</span></div>)}
        </div>}
      </div>
      {s.move?.rows?.length > 0 && (
        // the third choice: no new money for the emergency fund, part of each person's own SIPs moves for a year
        <div className="g2-mvo">
          <div className="g2-or">or, without new money for the emergency fund</div>
          <div className="g2-pk mv">
            <div className="g2-pkh"><span className="g2-chip mv">MOVE SIPs</span><span>For 12 months, then put them back</span><b>{RS(s.move.total)}<em>/mo</em></b></div>
            {s.move.rows.map((r, i) => (
              <div key={i} className="g2-mvr">
                {s.move.rows.length > 1 && <div className="g2-mvw">{mt(r.owner)}'s SIPs</div>}
                {r.cuts.map((c, j) => (
                  <div key={j} className="g2-pkr"><span><i className="g2-kd e">lower</i>{fname(c.fund)} <small className="g2-pkn">in {pname(c.portfolioId)}</small></span>
                    <span className="v"><s>{RS(c.from)}</s> → <b>{c.to > 0 ? RS(c.to) : 'stop'}</b></span></div>
                ))}
                <div className="g2-pkr"><span><i className="g2-kd d">raise</i>{r.debt ? <>{fname(r.debt)} <small className="g2-pkn">in {pname(r.portfolioId)}</small></> : <>A liquid fund of your choice <small className="g2-pkn">in {pname(r.portfolioId)}</small></>}</span>
                  <span className="v">{r.debt && r.from > 0 ? <><s>{RS(r.from)}</s> → <b>{RS(r.from + r.amount)}</b></> : <b>{r.debt ? 'new SIP ' : ''}{RS(r.amount)}</b>}</span></div>
              </div>
            ))}
            <p className="g2-mvn">{s.move.newSip > 0
              ? <>Your other goals get these SIPs back after the year, but they still need <b>{RS(s.move.newSip)}</b> a month more of new money.</>
              : <>No new money needed: with these SIPs moved for a year, all your goals still reach their amounts.</>}</p>
          </div>
        </div>
      )}
      {s.parts?.length > 0 && (
        <div className="g2-why">
          <b>Which goals it is for</b>
          {s.parts.map((x) => (
            <div key={x.goal.goalId} className="g2-wr">
              <span className="g2-wi">{icon(x.goal)}</span>
              <span className="g2-wn"><b>{mt(x.goal.goalName)}</b><small>{x.goal.goalType === 'Emergency Fund' ? 'needed any time' : `in ${yearOf(x.goal)}`}</small></span>
              <span className="g2-wv"><b>{L(x.gap)}</b><small>{x.now ? 'needed now' : x.goal?.goalType === 'Emergency Fund' ? 'to refill' : 'missing today'}</small></span>
            </div>
          ))}
          <p className="g2-wnote">All goals share the money and the SIPs: the safe money goes to the goals due in the next 5 years and then the emergency fund (which refills slowly, never by selling equity), and what is missing otherwise shows on the farthest goals (they have the most time). One amount covers all of them: the app checks that after adding it no goal is short, so it can be a little more than the gaps added up.{s.toDebt > 0 ? ' New money in a debt fund becomes the near goals\' safe money, and the equity they hold today then counts for the later goals.' : ''}</p>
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
    const yw = Math.round((s.years || 0) * 2) / 2
    const left = s.years < 1 ? `${Math.max(1, Math.round(s.years * 12))} months` : `${yw} year${yw === 1 ? '' : 's'}`
    return (
      <div className="g2-step">
        <div className="g2-sh"><span className="g2-n">{n}</span><div><small>⚠ {mt(s.goal.goalName)} · {left} left</small><b>Too much equity: move about {L(s.total)} to safe funds yourself</b>
          <p>{s.eqNow}% is in equity; with {left} left its plan is {s.eqTarget}%. This money is in shares, ELSS or hybrid funds, so the app can't list the units for you. Sell about {L(s.total)} of them and put it in a liquid or short-term debt fund.</p></div></div>
      </div>
    )
  }
  if (s.t === 'switch' || s.t === 'protect' || s.t === 'refill') {
    const ref = s.t === 'refill'
    const prot = s.t === 'protect' || ref
    const buys = prot ? [{ fund: s.buy, value: s.total, wantSafe: true }] : s.buys
    const who = (!prot || s.split) && s.owner ? mt(s.owner) : null
    // the portfolio a new fund lands in: its targets need the new fund once your next statement shows it
    const newIn = buys.filter((r) => r.portfolioId && (!r.fund || !(Number(r.fund.targetAllocationPct) > 0))).map((r) => r.portfolioId)
    const t = s.tax
    const yl = Math.round((s.years || 0) * 2) / 2
    const left = prot ? (s.goal?.goalType === 'Emergency Fund' ? null : s.years < 1 ? `${Math.max(1, Math.round(s.years * 12))} months` : `${yl} year${yl === 1 ? '' : 's'}`) : null
    return (
      <div className="g2-mv">
        <div className="g2-mvh">
          <div className="g2-mvi">{prot ? icon(s.goal) : '🔁'}</div>
          <div className="g2-mvt"><small>{prot ? `${mt(s.goal.goalName)} · ${left ? `${left} left` : 'needed any time'}` : s.helps?.length ? `Makes ${s.helps.map((g) => mt(g.goalName)).join(', ')} safer · all goals' mix more than 10 points off` : 'All goals · mix more than 10 points off'}</small>
            <b>{ref ? 'Refill it now (your choice)' : prot ? 'Make it safer' : s.toSafe ? 'Move some equity to safe funds' : 'Move some safe money to equity'}</b>
            <span>{ref ? `It is ${L(s.need)} short, and Add money refills it month by month. The market is good (your equity funds are ${Math.max(0, Math.round(s.below ?? 0))}% below their high), so you can also fill it now from equity: then its monthly part of Add money is not needed.${who ? ` This part is in ${who}'s funds: the sale and the buy stay in ${who}'s name.` : ''}`
              : prot ? `${s.eqNow}% is in equity; ${left ? `with ${left} left its plan is ${s.eqTarget}%` : `it is needed any day, so its plan is ${s.eqTarget}%`}.${who ? ` This part is in ${who}'s funds: the sale and the buy stay in ${who}'s name.` : ''}` : who ? `In ${who}'s funds: the sale and the buy stay in ${who}'s name.` : `In ${pname(s.portfolioId)}, only between your own funds.`}</span></div>
        </div>
        {/* one straight table, the same as the Rebalance window: what to sell (in units) and what to buy with that money */}
        <div className="g2-mvp"><PersonMove s={{ ...s, sells: s.sells || [], buys: buys.map((r) => ({ portfolioId: r.portfolioId || (prot ? s.portfolioId : undefined), ...r })) }} mt={mt} pname={pname} /></div>
        <p className="g2-how">Sell in units, buy in ₹ (units depend on that day's NAV).{t ? ' Units held longest are sold first.' : ' Selling may have tax.'}{t && t.other > 1000 ? ' Gains on non-equity funds are taxed at your slab rate.' : ''}</p>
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
export function moveText(steps) {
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
.gl-sc-btn{text-align:left;font:inherit;color:inherit;background:none;border:0;border-left:1px solid var(--border);cursor:pointer;transition:background .12s}.gl-sc-btn:hover{background:var(--bg-hover)}.gl-sc.gl-sc-btn small{color:#5fe0bd}[data-theme="light"] .gl-sc.gl-sc-btn small{color:#047857}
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
.gl-tbl2 .gl-h,.gl-tbl2 .gl-main{grid-template-columns:minmax(0,2.2fr) minmax(150px,1fr) minmax(150px,1fr) 16px}
.gl-sa.short b{color:var(--warn)}
.gl-how{display:flex;gap:8px;align-items:flex-start;margin:10px 2px 0;font-size:12.5px;line-height:1.5;color:var(--text-muted)}
.gl-how svg{flex:none;margin-top:2px;color:var(--text-dim)}.gl-how b{color:var(--text-primary);font-weight:600}
.gl-tg{display:flex;flex-direction:column;gap:2px;min-width:0}
.gl-tg b{font-size:13px;font-weight:600;color:var(--text-primary);white-space:nowrap}.gl-tg em{font-style:normal}.gl-tg em.e{color:var(--sp-e)}.gl-tg em.d{color:var(--sp-d)}
.gl-tg small{font-size:11.5px;color:var(--text-dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gl-tg .gl-bk{color:#2dd4bf}
.g2-page{display:flex;flex-direction:column;gap:12px}
.g2-tabs{display:flex;align-items:flex-end;justify-content:space-between;gap:6px 12px;flex-wrap:wrap;border-bottom:1px solid var(--border)}
.g2-tabs .gd-tabs{margin:0;padding:0;border-bottom:0}.g2-tabs .g2-acts2{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding-bottom:7px}
.g2-nudge{display:flex;align-items:center;gap:10px;width:100%;padding:9px 14px;border-radius:10px;border:1px solid rgba(245,158,11,.3);background:rgba(245,158,11,.07);font:inherit;font-size:13px;text-align:left;color:var(--text-muted);cursor:pointer}
.g2-nudge svg{flex:none;color:#f59e0b}.g2-nudge>span{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.g2-nudge b{color:var(--text-primary)}
.g2-nudge em{flex:none;font-style:normal;font-size:12.5px;font-weight:600;color:#f59e0b}.g2-nudge:hover em{text-decoration:underline;text-underline-offset:4px}
.g2-card.g2-month{padding:12px 16px 14px}
.g2-mhd{display:flex;flex-direction:column;gap:2px;padding:10px 14px;border-radius:10px}.g2-mhd b{font-size:15px;font-weight:700}.g2-mhd span{font-size:12.5px;color:var(--text-muted)}
.g2-mhd.warn{background:rgba(245,158,11,.10);border:1px solid rgba(245,158,11,.4)}.g2-mhd.warn b{color:#f59e0b}
.g2-mhd.ok{background:rgba(52,211,153,.08);border:1px solid rgba(52,211,153,.3)}.g2-mhd.ok b{color:var(--ok,#34d399)}
.g2-num{flex:none;display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;background:#f59e0b;color:#111827;font-size:11.5px;font-weight:800;font-style:normal}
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
.g2-donel{padding:4px 16px}.g2-foot{text-align:center;margin:0}
.gl-n small{font-size:11.5px}.gl-n.e small{color:var(--sp-e)}.gl-n.d small{color:var(--sp-d)}
.gl-tbl2{--sp-e:#34d399;--sp-d:#60a5fa;--sp-pd:#4ade80}[data-theme="light"] .gl-tbl2{--sp-e:#059669;--sp-d:#2563eb;--sp-pd:#15803d}
.ag{background:var(--bg-card);border:1px solid var(--border);border-radius:12px;overflow:hidden;--sp-e:#34d399;--sp-d:#60a5fa;--ok:#34d399;--warn:#fbbf24}
[data-theme="light"] .ag{--sp-e:#059669;--sp-d:#2563eb;--ok:#047857;--warn:#b45309}
.ag-top{display:grid;grid-template-columns:minmax(270px,1fr) minmax(0,2fr);gap:0}
.ag-sum{display:flex;flex-direction:column;align-items:flex-start;gap:5px;padding:14px 18px;border-right:1px solid var(--border)}
.ag-lbl{font-size:11.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--text-muted)}
.ag-big{font-size:24px;font-weight:700;line-height:1.15;color:var(--text-primary);font-variant-numeric:tabular-nums}
.ag-big small{display:block;margin-top:1px;font-size:12.5px;font-weight:500;color:var(--text-muted)}
.ag-pill{padding:3px 10px;border-radius:999px;font-size:12.5px;font-weight:700;white-space:nowrap}
.ag-pill.warn{color:var(--warn);background:color-mix(in srgb,var(--warn) 14%,transparent)}.ag-pill.ok{color:var(--ok);background:color-mix(in srgb,var(--ok) 14%,transparent)}
.ag-req{display:flex;flex-direction:column;gap:3px;align-self:stretch;padding:7px 10px;border-radius:9px;background:color-mix(in srgb,var(--warn) 9%,transparent);border:1px solid color-mix(in srgb,var(--warn) 28%,transparent)}
.ag-req div{display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:12.5px;color:var(--text-secondary)}.ag-req b{font-size:15px;font-weight:700;color:var(--warn);font-variant-numeric:tabular-nums;white-space:nowrap}
.ag-sip{font-size:11.5px;color:var(--text-dim)}
.ag-kinds{min-width:0;padding:10px 18px 12px}
.ag-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.ag-tv{width:100%;border-collapse:collapse;table-layout:fixed;font-variant-numeric:tabular-nums}
.ag-tv .ag-c0{width:24%}
.ag-tv th,.ag-tv td{padding:9px 0 9px 12px;border-bottom:1px solid var(--border);text-align:right;vertical-align:middle;white-space:nowrap}
.ag-tv thead th,.ag-tv thead td{padding-top:4px;padding-bottom:8px;font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--text-muted)}
.ag-tv tbody tr:last-child>*{border-bottom:0;padding-bottom:4px}
.ag-tv tbody th{padding-left:0;text-align:left;font-size:14px;font-weight:700;color:var(--text-primary)}
.ag-tv tbody th i{display:inline-block;width:10px;height:10px;margin-right:8px;border-radius:3px;vertical-align:-1px}
.ag-tv tr.d th i{background:var(--sp-d)}.ag-tv tr.e th i{background:var(--sp-e)}
.ag-tv td b{display:block;font-size:16px;font-weight:700;line-height:1.25;color:var(--text-primary)}
.ag-tv td small{display:block;margin-top:1px;font-size:12px;color:var(--text-muted)}
.ag-tv td.warn b{color:var(--warn)}.ag-tv td.ok b{color:var(--ok)}
.ag-sm{display:none}
.ag-tnote{margin:6px 0 0;font-size:11.5px;color:var(--text-dim)}
.ag-do{display:flex;align-items:center;gap:10px;width:100%;padding:10px 18px;border:0;border-top:1px solid color-mix(in srgb,#f59e0b 28%,transparent);background:color-mix(in srgb,#f59e0b 7%,transparent);font:inherit;font-size:13px;text-align:left;color:var(--text-muted);cursor:pointer}
.ag-do>span{min-width:0;flex:1}.ag-do b{color:var(--text-primary)}.ag-do em{flex:none;font-style:normal;font-size:12.5px;font-weight:600;color:#f59e0b}.ag-do:hover em{text-decoration:underline;text-underline-offset:4px}
.ag-do.ok{cursor:default;border-top-color:var(--border);background:none}
@media (max-width:900px){.ag-top{grid-template-columns:1fr}.ag-sum{border-right:0;border-bottom:1px solid var(--border)}}
@media (max-width:640px){.ag-kinds{padding:8px 14px 10px}.ag-tv .ag-c0{width:22%}.ag-tv th,.ag-tv td{padding-left:6px}.ag-tv thead th{font-size:10.5px;letter-spacing:.03em}
  .ag-tv tbody th{font-size:13.5px}.ag-tv tbody th i{margin-right:6px}.ag-tv td b{font-size:14px}.ag-tv td small{font-size:11px}.ag-lg{display:none}.ag-sm{display:inline}}
.gl-c small em{font-style:normal}.gl-c small em.d{color:var(--sp-d)}.gl-c small em.e{color:var(--sp-e)}.gl-c small.ok{color:var(--ok)}.gl-c small.warn{color:var(--warn)}
.gl-tag{margin-left:8px;padding:1px 7px;border-radius:999px;font-style:normal;font-size:10.5px;font-weight:700;vertical-align:1px;color:var(--due,#60a5fa);background:color-mix(in srgb,var(--due,#60a5fa) 15%,transparent)}.gl-tag.warn{color:var(--warn);background:color-mix(in srgb,var(--warn) 15%,transparent)}
.gl-tot{background:var(--bg-inset)}.gl-tot .gl-main{cursor:default}.gl-tot .gl-main:hover{background:none}.gl-tot .gl-ic{font-weight:700;color:var(--text-muted)}
.gl-mx{min-height:46px;border-top:1px dashed var(--border)}.gl-dot{width:34px;flex:none;display:grid;place-items:center}
.gl-dot::before{content:"";width:10px;height:10px;border-radius:50%;background:var(--sp-e)}.gl-dot.d::before{background:var(--sp-d)}.gl-dot.k::before{background:#2dd4bf}
.gl-mx .gl-nm b.e{color:var(--sp-e)}.gl-mx .gl-nm b.d{color:var(--sp-d)}.gl-mx .gl-nm b.k{color:#2dd4bf}
.gl-mxn{margin:0;padding:6px 16px 11px 61px;font-size:12px;line-height:1.45;color:var(--text-muted)}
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
.g2-pknow{border-top:1px dashed var(--border)}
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
.g2-sh b{display:block;font-size:15.5px;color:var(--text-primary);margin-top:3px}.g2-sh p{margin:3px 0 0;font-size:13px;color:var(--text-secondary)}.g2-sh p strong{font-weight:600;color:var(--text-primary)}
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
.g2-flow{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:6px;font-size:11.5px;color:var(--text-muted);text-align:center}.g2-fn{display:none}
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
.g2-pk{border:1px solid var(--border)!important;border-radius:12px;background:var(--bg-inset)!important;padding:4px 14px 8px}
.g2-mvo{margin:12px 0 0 36px}.g2-mvo .g2-or{margin:0 0 8px}.g2-pk.mv{border-top:3px solid var(--dt)}.g2-chip.mv{color:var(--dt);background:color-mix(in srgb,var(--dt) 15%,transparent)}
.g2-mvr+.g2-mvr{border-top:1px dashed var(--border);margin-top:4px;padding-top:4px}.g2-mvw{padding:6px 0 0;font-size:11.5px;font-weight:700;color:var(--text-muted)}
.g2-mvn{margin:6px 0 2px;font-size:12px;line-height:1.45;color:var(--text-muted)}.g2-mvn b{color:var(--text-primary)}.g2-pk.sip{border-top:3px solid var(--e)}.g2-pk.buy{border-top:3px solid var(--ok)}
.g2-pkh{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--border);font-size:12.5px;color:var(--text-secondary)}.g2-pkh .g2-chip{padding:3px 7px;flex:none}.g2-pkh b{margin-left:auto;font-size:16px;color:var(--text-primary);white-space:nowrap}.g2-pkh b em{font-style:normal;font-size:11px;color:var(--text-muted)}
.g2-pkf{display:flex;justify-content:space-between;gap:10px;padding:3px 0 3px 12px;font-size:11.5px;color:var(--text-muted);border-left:2px solid var(--border);margin-left:2px}.g2-pkb{margin:6px 0 4px}
.g2-pkr{display:flex;justify-content:space-between;gap:10px;padding:6px 0;font-size:12.5px;color:var(--text-secondary)}.g2-pkr .v{white-space:nowrap;color:var(--text-muted)}
.g2-kd{display:inline-block;margin-right:7px;padding:1px 6px;border-radius:999px;font-style:normal;font-size:10px;font-weight:700;vertical-align:1px}.g2-kd.d{color:var(--dt);background:color-mix(in srgb,var(--dt) 15%,transparent)}.g2-kd.e{color:var(--e);background:color-mix(in srgb,var(--e) 15%,transparent)}.g2-pkr .v b{color:var(--text-primary)}.g2-pkr s{opacity:.7}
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
.g2-shs{margin-top:14px;padding-top:14px;border-top:1px dashed var(--border)}.g2-all .g2-two,.g2-all .g2-mvo{margin-left:0}.g2-all .g2-step{padding:0;border:0}
.g2-bkh{display:flex;justify-content:flex-end;margin-bottom:8px}
.g2-mv{padding:12px 0 4px}.g2-mvp{margin:10px 0 0 52px}.g2-mvp .rb-p{margin:0}.g2-mv .g2-how{margin:6px 0 0 52px}.g2-mv+.g2-mv{border-top:1px solid var(--border)}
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
.ci-opt{border:1px solid rgba(16,185,129,.28);background:rgba(16,185,129,.07);border-radius:14px;padding:0 16px 12px}
.ci-opt .g2-lrow,.g2-month>.g2-lrow:not(.due){cursor:default}
.ci-opt .g2-lrow{margin-top:0;padding-top:12px;border-top:0;font-size:14px;color:var(--text-primary)}
.ci-opt .g2-lrow small{font-size:12.5px;line-height:1.5;margin-top:3px}
.g2-lrn{display:flex;align-items:flex-start;gap:10px;min-width:0}.g2-lrn>.g2-num{margin-top:1px}.g2-lrn>span{min-width:0}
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
 .g2-mvp,.g2-mv .g2-how{margin-left:0}
 .g2-mvh{flex-wrap:wrap;align-items:flex-start}.g2-mvt{flex:1 1 calc(100% - 52px)}.g2-mva{width:100%;padding-left:52px;text-align:left;display:flex;gap:6px;align-items:baseline}.g2-mva b{display:inline}
 .g2-gh{gap:10px;margin-top:34px}.g2-gt{padding-right:4px}.g2-gi{width:40px;height:40px;font-size:20px}.g2-ring{transform:scale(.85)}.g2-mt{padding:4px 7px;font-size:11.5px}
 .g2-two{grid-template-columns:1fr;margin-left:0}.g2-orw{text-align:center}.g2-mvo{margin-left:0}
 .g2-sum3,.g2-sum3.one{grid-template-columns:1fr}.g2-sum3>div{padding:0;border-left:0}.g2-sum3>div+div{border-top:1px solid var(--border);margin-top:14px}.g2-sum3 .g2-lbl,.g2-sum3>div:first-child .g2-lbl,.g2-sum3>div:last-child .g2-lbl{margin:0 -16px 12px}
 .g2-card{padding:0 16px 16px}.g2-lbl{margin:0 -16px 14px;padding:12px 16px;font-size:12.5px}.g2-sum .g2-lbl{margin:0 -16px 14px}.g2-sum>div:first-child .g2-lbl{margin-right:-16px}.g2-sum>div+div .g2-lbl{margin:0 -16px 14px}
 .g2-goal{padding-top:48px}.g2-ask{margin-left:0}.g2-acts>span{width:100%}.g2-pb{padding:0 10px}
 .g2-jars{grid-template-columns:1fr}.g2-jh{display:flex;align-items:center;gap:12px;text-align:left}.g2-jh svg{margin:0}.g2-flow{grid-template-columns:1fr;text-align:left}.g2-flow .g2-fn{display:inline;margin-right:6px;font-weight:600;color:var(--text-primary)}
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
/* the All goals line under the goals: a total, set apart from the goal rows */
.gl-tbl2{--tot:#a78bfa}[data-theme="light"] .gl-tbl2{--tot:#6d28d9}
.gl-row.gl-tot{border-top:2px solid color-mix(in srgb,var(--tot) 55%,transparent);background:color-mix(in srgb,var(--tot) 9%,var(--bg-card))}
.gl-tot .gl-tic{background:color-mix(in srgb,var(--tot) 20%,transparent);color:var(--tot)}
.gl-tag{font-style:normal;font-size:10px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--tot);border:1px solid color-mix(in srgb,var(--tot) 55%,transparent);border-radius:5px;padding:1px 5px;margin-right:8px;vertical-align:2px}
.gl-tot .gl-c b{font-size:16px;font-weight:700}
.gl-split{display:flex;width:104px;height:5px;border-radius:3px;overflow:hidden;margin:5px 0 3px;background:var(--bg-inset)}
.gl-split i{display:block;height:100%}.gl-split i.d{background:var(--sp-d)}.gl-split i.e{background:var(--sp-e)}
.gl-c small.gl-pill{margin-top:4px;padding:1px 9px;border-radius:999px;font-weight:600}
.gl-c small.gl-pill.ok{background:color-mix(in srgb,var(--ok) 15%,transparent)}.gl-c small.gl-pill.warn{background:color-mix(in srgb,var(--warn) 16%,transparent)}
`
