// Goals on phones (Ionic, Groww-style): a summary card, this month's steps as a row that opens its own screen,
// a flat goal list, and a page per goal (numbers, action steps, buckets, funds, and the road on its own screen).
// Same plan and steps as the desktop Goals page (GoalsPlanPage passes everything in).
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import '../../phone/ionic-setup'
import { IonList, IonItem, IonLabel, IonButton, IonActionSheet, IonListHeader, IonRippleEffect } from '@ionic/react'
import { Plus, MoreVertical, ListChecks, Layers, Wallet, ShieldCheck, CheckCircle2, TrendingUp, ChevronRight } from 'lucide-react'
import { Screen, setPhoneBar } from '../../components/native'
import { goalToday } from '../../utils/familyRoad'
import { Step, GOALS_HOME_CSS, Buckets, AsideCtx, STARTS, TodayAll } from './GoalsHome'
import { L, icon, gapTxt, pctSaved, StepRow, GP_CSS, BucketsPanel, PlanByYear, More, PayPlan } from './GoalsPlanPage'
import { goalStatus } from '../../utils/goalStatus'

import { RetirementActions } from './RetirementBucketsPage'
import Modal from '../../components/Modal'
import { GoalActionCards, useGoalActionCount } from './GoalActions'
import PhoneTabs from '../../phone/PhoneTabs'

const yearOf = (g) => new Date(g.targetDate).getFullYear()
const left = (p) => (p.isRet && p.years <= 0 ? 'retired' : p.years <= 0 ? 'date reached' : p.years < 1 ? `${Math.max(1, Math.round(p.years * 12))} mo left` : `${Math.round(p.years * 2) / 2} yrs left`)
const tone = (p) => { const g = gapTxt(p); return p.state === 'due' && !p.isRet ? ['Ready', '#60a5fa'] : /short/.test(g[0]) ? [g[0], '#f59e0b'] : ['On track', '#34d399'] } // same words as the goal page

/** One small number tile: a label, the value, a short note. */
function Tile({ k, v, sub, cls = '', wrap }) {
  return (
    <div className="min-w-0 rounded-xl border border-[var(--ion-border-color)] bg-[var(--ion-background-color)] px-3 py-2.5">
      <div className="text-[12px] text-[var(--ion-color-medium)]">{k}</div>
      <div className={`mt-0.5 truncate text-[17px] font-bold tabular-nums ${cls || 'text-[var(--ion-text-color)]'}`}>{v}</div>
      {sub && <div className={`${wrap ? 'leading-snug' : 'truncate'} text-[11.5px] text-[var(--ion-color-medium)]`}>{sub}</div>}
    </div>
  )
}

const Card = ({ children, className = '' }) => <div className={`rounded-2xl border border-[var(--ion-border-color)] bg-[var(--ion-item-background)] px-4 pt-4 pb-2 ${className}`}>{children}</div>

function Ring({ p, size = 44 }) {
  const sw = 4, r = (size - sw) / 2, c = 2 * Math.PI * r, f = pctSaved(p) / 100
  return (
    <span slot="start" className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size}><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--ion-color-step-150)" strokeWidth={sw} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone(p)[1]} strokeWidth={sw} strokeLinecap="round" strokeDasharray={`${c * f} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} /></svg>
      <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold">{pctSaved(p)}%</span>
    </span>
  )
}

function Rows({ rows }) {
  if (!rows.length) return null
  return (
    <IonList lines="full" className="cf-flat -mx-4 mt-2">
      {rows.map(([I, t, sub, c, fn]) => (
        <IonItem key={t} button={!!fn} detail={!!fn} onClick={fn}>
          <span slot="start" className="flex h-9 w-9 items-center justify-center rounded-full" style={{ background: `${c}22`, color: c }}><I size={18} /></span>
          <IonLabel className="!my-3"><h3 className="!text-[15px] !font-semibold !whitespace-normal">{t}</h3>{sub && <p className="!whitespace-normal">{sub}</p>}</IonLabel>
        </IonItem>
      ))}
    </IonList>
  )
}

export default function GoalsPhone(props) {
  const { plan, sel } = props
  const [sp, setSp] = useSearchParams()
  const navigate = useNavigate()
  const view = sp.get('v')
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : setSp({}))
  const openView = (v) => setSp({ v })
  const aside = props.ctx?.aside || {}
  // set-aside money (goal date reached) reaches every Step / withdraw card through this context
  const body = sel ? <GoalScreen key={sel.goal.goalId} {...props} p={sel} openView={openView} />
    : view === 'steps' ? <StepsScreen {...props} back={back} />
    : <GoalsRoot {...props} openView={openView} plan={plan} />
  return <AsideCtx.Provider value={aside}>{body}</AsideCtx.Provider>
}

// ── all goals ──
function GoalsRoot({ plan, todo, pool, shown, ctx, onAdd, onEditList, onMoney, openView, closed = [] }) {
  const { mt, navigate, pname, closeGoal } = ctx
  const [menu, setMenu] = useState(false)
  const [tab, setTab] = useState('goals')
  useEffect(() => {
    setPhoneBar({ right: <>
      <IonButton className="cf-icon-btn" onClick={onAdd} aria-label="Add goal"><Plus size={24} /></IonButton>
      <IonButton className="cf-icon-btn" onClick={() => setMenu(true)} aria-label="More"><MoreVertical size={22} /></IonButton>
    </> })
    return () => setPhoneBar(null)
  }, [onAdd])
  const live = shown
  const has = live.reduce((t, p) => t + p.has, 0), need = live.reduce((t, p) => t + (p.state === 'due' ? p.has : p.need), 0)
  const short = live.filter((p) => p.state === 'short').reduce((t, p) => t - p.gap, 0)
  const extra = pool.extra || 0, extraEq = extra > 0 ? Math.round(((pool.extraEq || 0) / extra) * 100) : 0
  // the same extra lines as the laptop summary: goals on track, equity / debt against the plan
  const shortN = live.filter((p) => goalStatus(p).tone === 'warn').length
  const fam = plan?.family
  const famMix = fam && fam.P > 0 ? { e: Math.round(fam.haveEq), d: 100 - Math.round(fam.haveEq), g: 0 } : null
  const mixEq = famMix ? famMix.e + (famMix.g || 0) : 0, mixPlan = fam && fam.P > 0 ? Math.round(fam.needEq) : null
  const asideNow = Object.values(ctx.aside || {}).reduce((t, a) => t + (a.now || 0), 0)
  const steps = todo.steps.filter((x) => x.t === 'cash' || x.t === 'switch' || x.t === 'protect' || x.t === 'warn')
  const ready = todo.steps.filter((x) => x.t === 'ready')
  const shortStep = todo.steps.find((x) => x.t === 'short')
  const sorted = [...live].sort((a, b) => yearOf(a.goal) - yearOf(b.goal))
  if (!live.length) {
    return (
      <div className="px-4 pt-10 pb-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-emerald-500/15 text-3xl">🎯</span>
          <p className="text-[17px] font-semibold">Plan your first goal</p>
          <p className="text-[14px] text-[var(--ion-color-medium)]">Tell the app what the money is for and when. It works out how much is needed today, takes it from your investments in priority order, and shows the steps for each month.</p>
        </div>
        {/* one tap to start the usual ones (the same four as the laptop) */}
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          {STARTS.map((s) => (
            <button key={s.t} type="button" onClick={() => navigate(`/goals/classic?add=1&type=${encodeURIComponent(s.t)}`)}
              className="ion-activatable relative overflow-hidden rounded-2xl border border-[var(--ion-border-color)] bg-[var(--ion-item-background)] p-3 text-left">
              <span className="text-2xl">{s.i}</span>
              <div className="mt-1 text-[15px] font-semibold text-[var(--ion-text-color)]">{s.t}</div>
              <div className="mt-0.5 text-[12.5px] leading-snug text-[var(--ion-color-medium)]">{s.d}</div>
              <div className="mt-1.5 text-[13px] font-semibold text-emerald-400">Add ›</div>
              <IonRippleEffect />
            </button>
          ))}
        </div>
        <div className="mt-4 flex flex-col items-center gap-1 text-[13px] text-[var(--ion-color-medium)]">
          <span>Something else (car, travel, wedding)?</span>
          <IonButton fill="outline" onClick={onAdd}><Plus size={18} className="mr-1.5" />Add another goal</IonButton>
        </div>
      </div>
    )
  }
  const nToDo = steps.length + ready.length + (shortStep ? 1 : 0)
  const monthSteps = todo.steps.filter((x) => x.t === 'cash' || x.t === 'switch' || x.t === 'protect' || x.t === 'warn' || x.t === 'short' || x.t === 'ready')
  return (
    <div className="pb-6">
      <PhoneTabs value={tab} onChange={setTab} options={[['goals', `Goals (${live.length})`], ['steps', 'This month', nToDo]]} />
      {tab === 'steps' && (
        <div className="g2 pt-2"><style>{GOALS_HOME_CSS}</style>
          <p className="text-[13px] text-[var(--ion-color-medium)] pb-2">All the money for goals is checked together: what it should hold in equity and debt today, and what it holds.</p>
          <div className="pb-3"><TodayAll fam={fam} /></div>
          <p className="text-[13px] text-[var(--ion-color-medium)] pb-3">Do these in order. Before you start, import your latest CAS if you bought or sold since, so the units and amounts are today's.</p>
          {monthSteps.length ? monthSteps.map((s, i) => <div key={i} className="mb-3"><Step s={s} n={i + 1} mt={mt} pname={pname} closeGoal={closeGoal} navigate={navigate} /></div>)
            : <p className="py-10 text-center text-[var(--ion-color-medium)]">✓ Nothing to do this month. Keep your SIPs running.</p>}
          {live.filter((p) => p.isRet).map((p) => <RetirementActions key={p.goal.goalId} goal={p.goal} slot="alert" />)}
        </div>
      )}
      {tab === 'goals' && <>
      {/* all goals on one compact card: what is set aside, the gap, then four small tiles (the same numbers as the laptop strip) */}
      <Card className="mt-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[12.5px] text-[var(--ion-color-medium)]">Set aside for {live.length} goal{live.length > 1 ? 's' : ''}</div>
            <div className="text-[24px] font-bold leading-tight tracking-tight tabular-nums">{L(has)}</div>
            <div className="text-[12.5px] text-[var(--ion-color-medium)]">{short > 1000 ? `of ${L(need)} needed today` : 'all they need today'}{shortN ? ` · ${shortN} goal${shortN > 1 ? 's' : ''} short` : ''}</div>
          </div>
          <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${short > 1000 ? 'bg-amber-500/15 text-amber-400' : 'bg-emerald-500/15 text-emerald-400'}`}>{short > 1000 ? `${L(short)} short` : 'On track'}</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Tile k="SIPs a month" v={L(todo.runningSip)} sub={todo.runningContrib > 0 ? `+ ${L(todo.runningContrib)} EPF / PPF / NPS` : 'running now'} />
          {famMix && <Tile k="Equity · debt now" v={`${mixEq}% · ${famMix.d}%`} cls={fam?.status === 'steps' ? 'text-amber-400' : ''} sub={mixPlan != null ? `should be ${mixPlan}% · ${Math.max(0, 100 - mixPlan)}%` : ''} />}
          {extra > 1000 && <Tile k="Free money" v={L(extra)} sub={`${extraEq}% equity`} />}
          {ctx.netWorth > 0 && <Tile k="Net worth" v={L(ctx.netWorth)} sub={`${L(Math.max(0, ctx.netWorth - has - Math.max(0, extra)))} not for goals`} />}
        </div>
        {asideNow > 1000 && <div className="mt-2 text-[12.5px] text-[var(--ion-color-medium)]">Kept for goals whose date is reached: <b className="text-[var(--ion-text-color)]">{L(asideNow)}</b></div>}
      </Card>
      <Rows rows={[
        nToDo > 0 && [ListChecks, `${nToDo} thing${nToDo > 1 ? 's' : ''} to do this month`, [steps.length && 'make goals safer / rebalance', ready.length && 'money ready to withdraw', shortStep && `${L(shortStep.gap)} short`].filter(Boolean).join(' · '), '#f59e0b', () => setTab('steps')],
      ].filter(Boolean)} />
      {/* the goals' money: which investments count for them (stands out, like Install app) */}
      <button type="button" onClick={onMoney} className="cf-hl-row ion-activatable relative mt-3 flex w-full items-center gap-3 overflow-hidden px-3.5 py-3 text-left">
        <Wallet size={20} className="shrink-0" />
        <span className="min-w-0 flex-1"><b className="block text-[15px] font-semibold">Allocate Money for Goals</b><span className="cf-hl-sub block text-[13px]">Which investments count for your goals</span></span>
        <ChevronRight size={18} className="shrink-0" />
        <IonRippleEffect />
      </button>
      <IonListHeader className="!pl-1"><IonLabel className="cf-group">Your goals</IonLabel></IonListHeader>
      {/* one compact row per goal, nearest first: a tap opens its plan */}
      <div className="mt-1 overflow-hidden rounded-2xl border border-[var(--ion-border-color)] bg-[var(--ion-item-background)] divide-y divide-[var(--ion-border-color)]">
        {sorted.map((p) => <GoalCard key={p.goal.goalId} p={p} mt={mt} onOpen={() => navigate(`/goals/plan/${encodeURIComponent(p.goal.goalId)}`)} />)}
      </div>
      {closed.length > 0 && <>
        <IonListHeader className="!pl-1 mt-2"><IonLabel className="cf-group">Completed · {closed.length}</IonLabel></IonListHeader>
        <IonList lines="full" className="cf-flat -mx-4">
          {closed.map((g) => {
            const nm = String(g.notes || ''), used = /withdrawn/i.test(nm)
            const when = (nm.match(/(?:Withdrawn|Not needed) on ([0-9/]+)/) || [])[1]
            const amt = (nm.match(/used (₹[0-9,]+)/) || [])[1]
            return (
              <IonItem key={g.goalId}>
                <IonLabel className="!my-3"><h3 className="!text-[15px] !font-medium !whitespace-normal">{mt(g.goalName)}</h3><p>{used ? `Withdrawn${amt ? ` · ${amt} used` : ''}` : 'Closed · not needed'}{when ? ` · ${when}` : ''}</p></IonLabel>
                <span slot="end" className={`text-[12.5px] font-semibold ${used ? 'text-emerald-400' : 'text-[var(--ion-color-medium)]'}`}>{used ? '✓ Done' : 'Closed'}</span>
              </IonItem>
            )
          })}
        </IonList>
      </>}
      </>}
      <IonActionSheet isOpen={menu} onDidDismiss={() => setMenu(false)} header="Goals" buttons={[
        { text: 'Add a goal', handler: onAdd },
        { text: 'Edit goals', handler: onEditList },
        { text: 'Allocate Money for Goals', handler: onMoney },
        { text: 'Cancel', role: 'cancel' },
      ]} />
    </div>
  )
}

/** One goal as one row: icon, name, date and time left, a thin bar of how much is there; on the right what it has,
 *  of what amount, and its status (with steps to do, if any). A tap opens its plan. */
function GoalCard({ p, mt, onOpen }) {
  const g = p.goal
  const [, c] = tone(p)
  const due = new Date(g.targetDate)
  const pct = p.target > 0 ? Math.min(100, Math.round((p.has / p.target) * 100)) : 0
  const status = goalStatus(p).gap[1] // the same words as the laptop list: Covered, On track, ₹X short, Ready
  return (
    <button type="button" onClick={onOpen} className="ion-activatable relative flex w-full items-center gap-3 overflow-hidden px-3.5 py-3 text-left">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ion-background-color)] text-[19px]">{icon(g)}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-[var(--ion-text-color)]">{mt(g.goalName)}</span>
        <span className="block truncate text-[12.5px] text-[var(--ion-color-medium)]">{due.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })} · {left(p)}{g.familyMemberName ? ` · ${mt(g.familyMemberName)}` : ''}</span>
        <span className="mt-1.5 block h-1 w-full overflow-hidden rounded-full bg-[var(--ion-border-color)]"><span className="block h-full rounded-full" style={{ width: `${pct}%`, background: c }} /></span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-[15px] font-semibold tabular-nums text-[var(--ion-text-color)]">{p.has > 0.5 ? L(p.has) : '₹0'}</span>
        <span className="block text-[12px] tabular-nums text-[var(--ion-color-medium)]">of {L(p.target)}</span>
        <span className="block text-[12px] font-semibold" style={{ color: c }}>{status}</span>
      </span>
      <IonRippleEffect />
    </button>
  )
}

// ── this month's steps (all goals) ──
function StepsScreen({ todo, ctx, back }) {
  const { mt, pname, closeGoal, navigate } = ctx
  const steps = todo.steps.filter((x) => x.t === 'cash' || x.t === 'switch' || x.t === 'protect' || x.t === 'warn' || x.t === 'short')
  return (
    <Screen k="steps" title="This month" subtitle={`${steps.length} step${steps.length === 1 ? '' : 's'} · do them in order`} onBack={back}>
      <div className="g2 pb-6"><style>{GOALS_HOME_CSS}</style>
        <p className="text-[13px] text-[var(--ion-color-medium)] pt-2 pb-3">Before you act: import your latest CAS if you bought or sold since, so the units and amounts are today's.</p>
        {steps.length ? steps.map((s, i) => <div key={i} className="mb-3"><Step s={s} n={i + 1} mt={mt} pname={pname} closeGoal={closeGoal} navigate={navigate} /></div>)
          : <p className="py-10 text-center text-[var(--ion-color-medium)]">✓ Nothing to do this month</p>}
      </div>
    </Screen>
  )
}

/** The 3 retirement jars in one glance, one line each; "How it works" opens the full explanation. */
function BucketsGlance({ retired, onOpen, goal }) {
  const jars = [['Income', '#38bdf8', 'Next 2 years of spending', 'safe: liquid / short debt'], ['Stability', '#f59e0b', 'Years 3–7', 'hybrid and debt funds'], ['Growth', '#10b981', 'Everything after that', 'equity: refills the other two']]
  return (
    <div className="mt-1 rounded-2xl border border-[var(--ion-border-color)] bg-[var(--ion-item-background)] px-4 py-3.5">
      <div className="flex items-center justify-between"><span className="text-[16px] font-semibold">{retired ? 'Your 3 buckets' : 'Retirement buckets'}</span>{onOpen && <button type="button" onClick={onOpen} className="text-[13px] font-semibold text-emerald-400">{retired ? 'See jars ›' : 'See plan ›'}</button>}</div>
      <p className="mt-1 text-[13px] leading-snug text-[var(--ion-color-medium)]">{retired ? 'Your monthly income comes from Income. When it runs low, refill it from Stability; refill Stability from Growth after good years.' : 'In the last 5 years before you retire, the money moves into 3 jars, so a market fall never touches the money you will spend soon.'}</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {jars.map(([n, c, a, b]) => (
          <div key={n} className="rounded-xl border px-2.5 py-2" style={{ borderColor: `${c}55`, background: `${c}12` }}>
            <div className="text-[13px] font-bold" style={{ color: c }}>{n}</div>
            <div className="mt-0.5 text-[12px] leading-snug text-[var(--ion-text-color)]">{a}</div>
            <div className="mt-0.5 text-[11px] leading-snug text-[var(--ion-color-medium)]">{b}</div>
          </div>
        ))}
      </div>
      <div className="g2 mt-2"><style>{GOALS_HOME_CSS}</style><RetirementActions goal={goal} slot="pills" /></div>
    </div>
  )
}

// ── one goal: one page, Action required first, then the numbers, then rows that open Plan by year / buckets / investments ──
function GoalScreen({ p, ctx, todo, onEdit }) {
  const { mt, navigate, pname } = ctx
  const g = p.goal
  const [menu, setMenu] = useState(false)
  const [bk, setBk] = useState(false)
  const gs = goalStatus(p)
  const [t, c] = tone(p)
  const retired = p.isRet && p.years <= 0
  const nAct = useGoalActionCount(p, todo) // the same count as the laptop (incl. this month's family switch)
  const items = useMemo(() => (p.att?.items || []).filter((it) => it.value > 0.5).sort((a, b) => b.value - a.value), [p])
  const right = useMemo(() => <IonButton className="cf-icon-btn" onClick={() => setMenu(true)} aria-label="More"><MoreVertical size={22} /></IonButton>, [])
  const due = new Date(g.targetDate)
  const n = Math.max(1, Number(g.payYears) || 1)
  const short = p.state === 'short' && p.years > 0
  const pct = p.target > 0 ? Math.min(100, Math.round((p.has / p.target) * 100)) : 0

  return (
    <Screen k={g.goalId} title={`${icon(g)} ${mt(g.goalName)}`} subtitle={`${due.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })} · ${left(p)}${g.familyMemberName ? ` · ${mt(g.familyMemberName)}` : ''}`} onBack={() => navigate('/goals')} right={right}>
      <div className="pb-6">
        {/* the goal at a glance: what is set aside for it, its status and its mix, in one compact card */}
        <div className="mt-2 rounded-2xl border border-[var(--ion-border-color)] bg-[var(--ion-item-background)] px-4 pt-3.5 pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[12.5px] text-[var(--ion-color-medium)]">Set aside today</div>
              <div className="text-[24px] font-bold leading-tight tracking-tight tabular-nums">{L(p.has)}</div>
              <div className="text-[12.5px] text-[var(--ion-color-medium)]">{short ? `of ${L(p.need)} needed` : retired ? 'retirement money' : 'all it needs today'} · goal {L(p.target)} {n > 1 ? `over ${n} yrs` : `in ${due.getFullYear()}`}</div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="rounded-full px-2.5 py-0.5 text-[12px] font-semibold" style={{ background: `${c}22`, color: c }}>{p.state === 'achieved' ? 'Fully funded' : t}</span>
              {nAct > 0 && <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[12px] font-semibold text-amber-400">{nAct} action{nAct > 1 ? 's' : ''}</span>}
            </div>
          </div>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-[var(--ion-border-color)]"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: c }} /></div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Tile k="Status" wrap={short} v={<span className={gs.gap[0] === 'warn' ? 'text-amber-400' : 'text-emerald-400'}>{gs.gap[1]}</span>} sub={short ? 'part of the gap for all goals: see This month' : p.sip > 0 ? `SIP ${L(p.sip)}/mo running` : 'no SIP running'} />
            {(() => { const t = goalToday(p)
              if (t.buckets) return <Tile k="Follows 3 buckets" v={t.buckets.monthly > 0 ? L(t.buckets.income + t.buckets.stability) : '—'} sub={t.buckets.monthly > 0 ? `Income + Stability · Growth ${L(t.buckets.growth)}` : 'add monthly expenses'} />
              const ep = t.has > 0 ? Math.round((t.needEq / t.has) * 100) : null
              return <Tile k="It needs today" v={ep != null ? `Equity ${ep}%` : '—'} sub={ep == null ? '' : `Debt ${100 - ep}%${t.locked > 1 ? ' · incl. EPF / PPF' : ''}`} /> })()}
          </div>
          {retired && <div className="g2"><style>{GOALS_HOME_CSS}</style><div className="g2-stats mt-2.5"><RetirementActions goal={g} slot="stat" /></div></div>}
        </div>

        {/* what to do now: everything for this goal in one place */}
        {nAct > 0 && <IonListHeader className="!pl-1 mt-1"><IonLabel className="cf-group">Action required · {nAct}</IonLabel></IonListHeader>}
        <GoalActionCards p={p} todo={todo} ctx={ctx} onMoreTime={onEdit} />

        {/* paid over several years: each year's payment; then its year by year (folded) and retirement's buckets */}
        <div className="gp mt-2"><style>{GP_CSS}</style>
          <PayPlan p={p} />
          <More title="Year by year" sub={p.isRet ? 'Equity and debt until 5 years before retiring, then building the 3 buckets.' : "How this goal's money moves from equity to debt as its date comes near."}><PlanByYear p={p} todo={todo} bare />
            {!p.isRet && n === 1 && <p className="px-1 pt-2 text-[13px] text-[var(--ion-color-medium)]">Paid over several years (like college fees)? Edit the goal and set Withdraw to "Over 4 years": each year's payment then gets its own glide path.</p>}</More>
          {p.isRet && <More title="Buckets" sub={p.bucketMode ? 'What each bucket holds now, and the steps to fill or refill it.' : 'How the 3 buckets work, and what they will need when you retire.'} open={!!p.bucketMode}><BucketsGlance retired={retired} goal={g} onOpen={() => setBk(true)} /></More>}
        </div>
      </div>
      <IonActionSheet isOpen={menu} onDidDismiss={() => setMenu(false)} header={mt(g.goalName)} buttons={[
        { text: 'Edit goal', handler: () => onEdit(g) },
        p.state === 'due' && !p.isRet && { text: 'Money withdrawn: close goal', handler: () => ctx.closeGoal(g, 'used') },
        { text: 'Not needed: close goal', role: 'destructive', handler: () => ctx.closeGoal(g, 'not-needed') },
        { text: 'Cancel', role: 'cancel' },
      ].filter(Boolean)} />
      <Modal open={bk} onClose={() => setBk(false)} title={retired ? 'Your buckets today' : 'Retirement buckets'} wide>
        {bk && <div className="gp g2"><style>{GP_CSS + GOALS_HOME_CSS}</style>{retired || p.bucketMode ? <Buckets p={p} items={items} retired={retired} mt={mt} pname={pname} /> : <BucketsPanel p={p} />}</div>}
      </Modal>
    </Screen>
  )
}
