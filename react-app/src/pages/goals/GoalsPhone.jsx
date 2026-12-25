// Goals on phones (Ionic, Groww-style): a summary card, this month's steps as a row that opens its own screen,
// a flat goal list, and a page per goal (numbers, action steps, buckets, funds, and the road on its own screen).
// Same plan and steps as the desktop Goals page (GoalsPlanPage passes everything in).
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import '../../phone/ionic-setup'
import { IonList, IonItem, IonLabel, IonButton, IonActionSheet, IonListHeader, IonRippleEffect } from '@ionic/react'
import { Plus, MoreVertical, ListChecks, Layers, Wallet, ShieldCheck, CheckCircle2, TrendingUp, ChevronRight } from 'lucide-react'
import { Screen, setPhoneBar } from '../../components/native'
import { Step, GOALS_HOME_CSS, Buckets, AsideCtx, STARTS, GoalTabs, GoalsHelp, ThisMonth, monthCount, AllGoalsCard, moveText } from './GoalsHome'
import { L, icon, gapTxt, pctSaved, StepRow, GP_CSS, BucketsPanel, PlanByYear, GoalHelp } from './GoalsPlanPage'
import { goalStatus, goalNeed } from '../../utils/goalStatus'
import { allGoalsToday } from '../../utils/familyRoad'

import { RetirementActions, useRetirementDueIds } from './RetirementBucketsPage'
import Modal from '../../components/Modal'
import { GoalActionCards, useGoalActionCount } from './GoalActions'
import CountIncome from './CountIncome'
import PhoneTabs from '../../phone/PhoneTabs'

const left = (p) => (p.goal?.goalType === 'Emergency Fund' ? 'needed any time' : p.isRet && p.years <= 0 ? 'retired' : p.years <= 0 ? 'date reached' : p.years < 1 ? `${Math.max(1, Math.round(p.years * 12))} mo left` : `${Math.round(p.years * 2) / 2} yrs left`)
const tone = (p) => { const g = gapTxt(p); return p.state === 'due' && !p.isRet ? ['Ready', '#60a5fa'] : p.state === 'short' || /short/.test(g[0]) ? [g[0], '#f59e0b'] : ['On track', '#34d399'] } // same words as the goal page (the emergency fund: Refill)

/** One small number tile: a label, the value, a short note. */
function Tile({ k, v, sub, cls = '', wrap, small }) {
  return (
    <div className={`min-w-0 rounded-xl border border-[var(--ion-border-color)] bg-[var(--ion-background-color)] ${small ? 'px-2.5 py-2' : 'px-3 py-2.5'}`}>
      <div className={`${small ? 'text-[11px]' : 'text-[12px]'} truncate text-[var(--ion-color-medium)]`}>{k}</div>
      <div className={`mt-0.5 truncate ${small ? 'text-[clamp(13.5px,3.9vw,15px)]' : 'text-[clamp(14.5px,4.25vw,17px)]'} font-bold tabular-nums ${cls || 'text-[var(--ion-text-color)]'}`}>{v}</div>
      {sub && <div className={`${wrap ? 'leading-snug' : 'truncate'} ${small ? 'text-[10.5px]' : 'text-[11.5px]'} text-[var(--ion-color-medium)]`}>{sub}</div>}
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
  // a link to this month's actions (/goals?tab=month: the bell, a goal's own page) opens the Actions tab, as on the laptop
  const [tab, setTab] = useState(() => { try { return new URLSearchParams(window.location.search).get('tab') === 'month' ? 'steps' : 'goals' } catch { return 'goals' } })
  useEffect(() => {
    setPhoneBar({ right: <>
      <IonButton className="cf-icon-btn" onClick={onAdd} aria-label="Add goal"><Plus size={24} /></IonButton>
      <IonButton className="cf-icon-btn" onClick={() => setMenu(true)} aria-label="More"><MoreVertical size={22} /></IonButton>
    </> })
    return () => setPhoneBar(null)
  }, [onAdd])
  const live = shown
  const retDue = useRetirementDueIds(live)   // the retirement buckets' step counts as an action, as on the laptop
  const extra = pool.extra || 0, extraEq = extra > 0 ? Math.round(((pool.extraEq || 0) / extra) * 100) : 0
  const fam = plan?.family
  // all goals together: needed and held, in debt and in equity (the same card as the laptop)
  const all = allGoalsToday(live)
  const asideNow = Object.values(ctx.aside || {}).reduce((t, a) => t + (a.now || 0), 0)
  const steps = todo.steps.filter((x) => x.t === 'cash' || x.t === 'switch' || x.t === 'protect' || x.t === 'warn')
  const ready = todo.steps.filter((x) => x.t === 'ready')
  const shortStep = todo.steps.find((x) => x.t === 'short')
  const refill = todo.steps.filter((x) => x.t === 'refill')   // optional, good market only
  // in the order the money fills them: near goals, the emergency fund, then the rest by date
  const sorted = [...live].sort((a, b) => ((b.goal.goalType === 'Emergency Fund') - (a.goal.goalType === 'Emergency Fund')) || (new Date(a.goal.targetDate) - new Date(b.goal.targetDate)))
  if (!live.length) {
    return (
      <div className="px-4 pt-10 pb-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-emerald-500/15 text-3xl">🎯</span>
          <p className="text-[17px] font-semibold">Plan your first goal</p>
          <p className="text-[14px] text-[var(--ion-color-medium)]">Tell the app what the money is for and when. It works out how much is needed today, takes it from your investments (goals due in the next 5 years first, then the emergency fund, then the rest), and shows the steps for each month.</p>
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
  const readyOf = Object.fromEntries(ready.map((x) => [x.goal.goalId, x]))
  const nToDo = monthCount({ steps, shortStep, readyOf, live, retDue: retDue.length })   // the same count as the laptop
  return (
    <div className="pb-6">
      <PhoneTabs value={tab} onChange={setTab} options={[['goals', `Goals (${live.length})`], ['steps', nToDo ? 'Actions' : 'This month', nToDo], ['help', 'How it works']]} />
      {tab === 'steps' && (
        <div className="g2 pt-2"><style>{GOALS_HOME_CSS}</style>
          {/* the same numbered list as the laptop: each action opens to its exact funds */}
          <ThisMonth steps={steps} shortStep={shortStep} refill={refill} readyOf={readyOf} live={live} fam={fam} mt={mt} pname={pname} closeGoal={closeGoal} navigate={navigate} retDue={retDue} />
        </div>
      )}
      {tab === 'help' && <div className="gp g2 pt-2"><style>{GP_CSS + GOALS_HOME_CSS}</style><GoalsHelp live={live} fam={fam} mt={mt} /></div>}
      {tab === 'goals' && <>
      {/* all goals on one card: needed and held today, in debt and in equity, then the one thing to do (as on the laptop) */}
      <div className="g2 mt-2"><style>{GOALS_HOME_CSS}</style>
        <AllGoalsCard all={all} todo={todo} extra={extra} extraEq={extraEq} spare={plan?.spareSip || 0} fam={fam} nMonth={nToDo} shortStep={shortStep} onSteps={() => setTab('steps')}
          firstTodo={steps.length ? `Rebalance: move ${moveText(steps)}` : shortStep ? '' : ready.length ? 'Money is ready to withdraw' : retDue.length ? `${mt(live.find((p) => p.goal.goalId === retDue[0])?.goal.goalName || 'Retirement')}: move money between its buckets` : ''} />
      </div>
      <div className="mt-2 empty:hidden"><CountIncome /></div>
      {asideNow > 1000 && <div className="mt-2 px-1 text-[12.5px] text-[var(--ion-color-medium)]">Kept for goals whose date is reached: <b className="text-[var(--ion-text-color)]">{L(asideNow)}</b></div>}
      {/* the goals' money: which investments count for them (stands out, like Install app) */}
      <button type="button" onClick={onMoney} className="cf-hl-row ion-activatable relative mt-2 flex w-full items-center gap-3 overflow-hidden px-3.5 py-2.5 text-left">
        <Wallet size={18} className="shrink-0" />
        <span className="min-w-0 flex-1"><b className="block text-[14.5px] font-semibold">Allocate Money for Goals</b><span className="cf-hl-sub block truncate text-[12px]">Which investments count for your goals</span></span>
        <ChevronRight size={18} className="shrink-0" />
        <IonRippleEffect />
      </button>
      <IonListHeader className="!pl-1 !min-h-[34px]"><IonLabel className="cf-group !mt-2 !mb-1">Your goals</IonLabel></IonListHeader>
      {/* one compact row per goal, nearest first: a tap opens its plan */}
      <div className="mt-1 overflow-hidden rounded-2xl border border-[var(--ion-border-color)] bg-[var(--ion-item-background)] divide-y divide-[var(--ion-border-color)]">
        {sorted.map((p) => <GoalCard key={p.goal.goalId} p={p} mt={mt} onOpen={() => navigate(`/goals/plan/${encodeURIComponent(p.goal.goalId)}`, { state: { cfFrom: 'goals' } })} />)}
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
  const g = p.goal, gs = goalStatus(p)
  const due = new Date(g.targetDate)
  const need = goalNeed(p), full = !(gs.short > 0)
  // a far goal with nothing needed today and nothing held: the SIPs alone build it (the same words as the laptop list)
  const bySip = full && !gs.due && need < 1 && p.has < 1
  const pct = need > 0 ? Math.min(100, Math.floor((p.has / need) * 100)) : 100
  const c = gs.due ? '#60a5fa' : full ? '#34d399' : '#f59e0b'
  const status = gs.due ? gs.gap[1] : bySip ? 'SIPs build it' : full ? 'all it needs' : `${Math.min(99, pct)}% of it`
  // two lines of text with the amounts on the right, then the bar: every bar starts and ends at the same place
  return (
    <button type="button" onClick={onOpen} className="ion-activatable relative flex w-full items-start gap-3 overflow-hidden px-3.5 py-3 text-left">
      <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ion-background-color)] text-[19px]">{icon(g)}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="min-w-0 truncate text-[15px] font-semibold text-[var(--ion-text-color)]">{mt(g.goalName)}</span>
          <span className="shrink-0 text-[15px] font-semibold tabular-nums text-[var(--ion-text-color)]">{p.has > 0.5 ? L(p.has) : '₹0'}</span>
        </span>
        <span className="mt-0.5 flex items-baseline justify-between gap-2 text-[12.5px] text-[var(--ion-color-medium)]">
          <span className="min-w-0 truncate">{g.goalType === 'Emergency Fund' ? '' : `${due.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })} · `}{left(p)}{g.familyMemberName ? ` · ${String(mt(g.familyMemberName)).split(' ')[0]}` : ''}</span>
          <span className="shrink-0 tabular-nums">{need >= 1 ? `of ${L(need)}` : 'none yet'}</span>
        </span>
        <span className="mt-2 flex items-center gap-2.5">
          <span className="block h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--ion-border-color)]"><span className="block h-full rounded-full" style={{ width: `${full ? 100 : pct}%`, background: c }} /></span>
          <span className="w-[92px] shrink-0 truncate text-right text-[12px] font-semibold" style={{ color: c }}>{status}</span>
        </span>
      </span>
      <IonRippleEffect />
    </button>
  )
}

// ── this month's steps (all goals) ──
function StepsScreen({ todo, ctx, back }) {
  const { mt, pname, closeGoal, navigate } = ctx
  const steps = todo.steps.filter((x) => x.t === 'cash' || x.t === 'switch' || x.t === 'protect' || x.t === 'warn' || x.t === 'short' || x.t === 'refill')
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
  const jars = [['Growth', '#10b981', 'the rest', 'equity, gold'], ['Stability', '#f59e0b', '5 years', 'debt, FDs'], ['Income', '#38bdf8', '2 years', 'cash, liquid']]
  return (
    <div className="mt-1 rounded-2xl border border-[var(--ion-border-color)] bg-[var(--ion-item-background)] px-4 py-3.5">
      <div className="flex items-center justify-between"><span className="text-[16px] font-semibold">{retired ? 'Your 3 buckets' : 'Retirement buckets'}</span>{onOpen && <button type="button" onClick={onOpen} className="text-[13px] font-semibold text-emerald-400">{retired ? 'See jars ›' : 'See plan ›'}</button>}</div>
      <p className="mt-1 text-[13px] leading-snug text-[var(--ion-color-medium)]">{retired ? 'Your monthly income comes from Income. Once a year it is refilled: from Growth when the market is near its high, from Stability after a fall.' : 'In the last 5 years before you retire, the money moves into 3 jars, so a market fall never touches the money you will spend soon.'}</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {jars.map(([n, c, a, b]) => (
          <div key={n} className="rounded-xl border px-2.5 py-2" style={{ borderColor: `${c}55`, background: `${c}12` }}>
            <div className="text-[13px] font-bold" style={{ color: c }}>{n}</div>
            <div className="mt-0.5 truncate text-[12px] leading-snug text-[var(--ion-text-color)]">{a}</div>
            <div className="mt-0.5 truncate text-[11px] leading-snug text-[var(--ion-color-medium)]">{b}</div>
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
  const [tab, setTab] = useState('years')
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
    <Screen k={g.goalId} title={`${icon(g)} ${mt(g.goalName)}`} subtitle={`${g.goalType === 'Emergency Fund' ? '' : `${due.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })} · `}${left(p)}${g.familyMemberName ? ` · ${mt(g.familyMemberName)}` : ''}`} onBack={ctx.back || (() => navigate('/goals'))} right={right}>
      <div className="pb-6">
        {/* the goal at a glance: what is set aside for it, its status and its mix, in one compact card */}
        <div className="mt-2 rounded-2xl border border-[var(--ion-border-color)] bg-[var(--ion-item-background)] px-4 pt-3 pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[12.5px] text-[var(--ion-color-medium)]">{gs.due ? 'Locked for it' : 'Allocated today'}</div>
              <div className="text-[24px] font-bold leading-tight tracking-tight tabular-nums">{L(gs.due ? ctx.aside?.[g.goalId]?.now ?? p.has : p.has)}</div>
              <div className="text-[12.5px] text-[var(--ion-color-medium)]">{retired ? 'retirement money' : `${gs.due && p.withdrawn > 0 ? `${L(p.withdrawn)} withdrawn · ` : short ? `of ${L(p.need)} needed · ` : ''}goal ${L(p.target)}${g.goalType === 'Emergency Fund' ? '' : n > 1 ? ` · paid over ${n} yrs` : ` in ${due.getFullYear()}`}`}</div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="rounded-full px-2.5 py-0.5 text-[12px] font-semibold" style={{ background: `${c}22`, color: c }}>{p.state === 'achieved' ? 'Fully funded' : t}</span>
              {nAct > 0 && <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[12px] font-semibold text-amber-400">{nAct} action{nAct > 1 ? 's' : ''}</span>}
            </div>
          </div>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-[var(--ion-border-color)]"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: c }} /></div>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <Tile k="Status" wrap={short} v={<span className={gs.gap[0] === 'warn' ? 'text-amber-400' : 'text-emerald-400'}>{gs.gap[1]}</span>} sub={short ? 'see Add money, for all goals' : gs.gapNote} />
            <Tile k="Needed today" v={L(goalNeed(p))} sub={gs.due ? 'it is due now' : g.goalType === 'Emergency Fund' ? 'all of it, any day' : gs.retired ? 'the goal amount' : goalNeed(p) < 1 && p.has < 1 ? 'your SIPs build it' : p.isRet ? 'to retire on time, with your SIPs' : 'to reach it on time, with your SIPs'} wrap />
          </div>
          {retired && <div className="g2"><style>{GOALS_HOME_CSS}</style><div className="g2-stats mt-2.5"><RetirementActions goal={g} slot="stat" /></div></div>}
        </div>

        {p.isRet && <div className="mt-2 empty:hidden"><CountIncome goalId={g.goalId} /></div>}

        {/* what to do now: everything for this goal in one place */}
        {nAct > 0 && <IonListHeader className="!pl-1 mt-1"><IonLabel className="cf-group">Action required · {nAct}</IonLabel></IonListHeader>}
        <div className={nAct > 0 ? '' : 'mt-3'}><GoalActionCards p={p} todo={todo} ctx={ctx} /></div>

        {/* its plan year by year (today first), retirement's buckets, and how it works */}
        <div className="gp mt-2"><style>{GP_CSS}</style>
          <GoalTabs value={tab} onChange={setTab} options={[['years', 'Plan by year'], p.isRet && ['buckets', 'Buckets'], ['help', 'How it works']]} />
          {tab === 'years' && <PlanByYear p={p} bare />}
          {tab === 'help' && <GoalHelp p={p} />}
          {tab === 'buckets' && <BucketsGlance retired={retired} goal={g} onOpen={() => setBk(true)} />}
        </div>
      </div>
      <IonActionSheet isOpen={menu} onDidDismiss={() => setMenu(false)} header={mt(g.goalName)} buttons={[
        { text: 'Edit goal', handler: () => onEdit(g) },
        { text: 'Not needed: close goal', role: 'destructive', handler: () => ctx.closeGoal(g, 'not-needed') },
        { text: 'Cancel', role: 'cancel' },
      ].filter(Boolean)} />
      <Modal open={bk} onClose={() => setBk(false)} title={retired ? 'Your buckets today' : 'Retirement buckets'} wide>
        {bk && <div className="gp g2"><style>{GP_CSS + GOALS_HOME_CSS}</style>{retired || p.bucketMode ? <Buckets p={p} items={items} retired={retired} mt={mt} pname={pname} /> : <BucketsPanel p={p} bare />}</div>}
      </Modal>
    </Screen>
  )
}
