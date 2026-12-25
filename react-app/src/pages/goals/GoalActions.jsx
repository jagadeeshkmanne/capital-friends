// What to do for one goal, the same on the laptop and the phone: one card per action with what (title),
// why (one line) and one button; the full steps (units, where to buy, the withdraw list) open in a window.
import { useState } from 'react'
import { ShieldCheck, TrendingUp, ListChecks, Layers } from 'lucide-react'
import Modal from '../../components/Modal'
import { Step, ShortStep, GOALS_HOME_CSS, AsideCtx, WithdrawStep } from './GoalsHome'
import { L, StepRow, GP_CSS, realSteps } from './GoalsPlanPage'
import { RetirementActions, useRetirementDue } from './RetirementBucketsPage'
import { switchCovers } from '../../utils/goalTodo'
import { goalStatus } from '../../utils/goalStatus'
import { retiredShort } from '../../utils/bucketCheck'

export function ActionCard({ icon: I, color, title, why, button, onClick, children }) {
  return (
    <div className="mb-3 rounded-2xl border bg-[var(--bg-card)] px-4 py-3.5" style={{ borderColor: `${color}55` }}>
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style={{ background: `${color}22`, color }}><I size={18} /></span>
        <div className="min-w-0 flex-1">
          <div className="text-[16px] font-semibold leading-snug text-[var(--text-primary)]">{title}</div>
          <div className="mt-1 text-[13.5px] leading-snug text-[var(--text-muted)]"><b className="font-semibold text-[var(--text-primary)]">Why: </b>{why}</div>
        </div>
        {button && <button type="button" onClick={onClick} className="hidden lg:block shrink-0 self-center rounded-xl px-4 py-2 text-[14px] font-semibold text-white" style={{ background: color }}>{button}</button>}
      </div>
      {children}
      {button && <button type="button" onClick={onClick} className="lg:hidden mt-3 w-full rounded-xl py-2.5 text-[15px] font-semibold text-white" style={{ background: color }}>{button}</button>}
    </div>
  )
}

/** The steps that belong to this goal alone: withdraw on its date, and its part of Add money. Moves between equity
 *  and debt are for all goals together (Action needed on the Goals page). When one of those names this goal ("Make it
 *  safer", or the family switch that brings it safe money), its page points to it (`moves`, `cover`), so it never says
 *  "nothing to do" while the Goals page has a step for it. */
export function goalActions(p, todo) {
  const own = (todo?.steps || []).filter((x) => x.t === 'ready' && x.goal?.goalId === p.goal.goalId)
  const st = realSteps(p).filter((x) => x.t !== 'switch' && !own.some((o) => o.t === x.t))
  const mine = (todo?.steps || []).filter((x) => (x.t === 'protect' || x.t === 'warn') && x.goal?.goalId === p.goal.goalId)
  // "Make it safer" is one step per person when the goal's money is in two people's funds: one card, the total
  const prot = mine.filter((x) => x.t === 'protect')
  const moves = [...(prot.length > 1 ? [{ ...prot[0], total: prot.reduce((t, x) => t + (x.total || 0), 0) }] : prot), ...mine.filter((x) => x.t === 'warn')]
  const cover = moves.length ? 0 : switchCovers(todo, p)
  // the emergency fund in a good market: it can also be filled now from equity (a choice; Add money refills it anyway)
  const refill = (todo?.steps || []).filter((x) => x.t === 'refill' && x.goal?.goalId === p.goal.goalId)
  return { own, st, moves, cover, refill }
}

/** All actions of one goal as cards, plus the window with the full steps. */
export function GoalActionCards({ p, todo, ctx, aside }) {
  const { mt, navigate, pname } = ctx
  const g = p.goal
  const [detail, setDetail] = useState(null)
  const { own, st, moves, cover, refill } = goalActions(p, todo)
  const refillDue0 = useRetirementDue(p.isRet ? g : null)
  // the refill card stays while its window is open: marking it done ends "due", but the window shows "Marked done ✓"
  const [keepOpen, setKeepOpen] = useState(false)
  const refillDue = refillDue0 || keepOpen
  const retired = p.isRet && p.years <= 0
  const yw = Math.round((p.years || 0) * 2) / 2
  const left = p.years < 1 ? `${Math.max(1, Math.round(p.years * 12))} months` : `${yw} year${yw === 1 ? '' : 's'}`
  const count = own.length + st.length + (refillDue ? 1 : 0) + moves.length + (cover > 0 ? 1 : 0)
  const toSteps = () => navigate('/goals?tab=month')   // the steps themselves are on the Goals page, for all goals together
  const due = new Date(g.targetDate)
  // retired with less than the goal amount: how long the money lasts, not "nothing to do"
  const retShort = retired && (goalStatus(p).short || 0) >= 1000 ? retiredShort(p) : null
  return (
    <AsideCtx.Provider value={aside || ctx.aside || {}}>
      {retShort && <div className="mb-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-[14px] leading-snug text-[var(--text-primary)]"><b className="font-semibold">{retShort.lasts}</b>{retShort.none ? '. ' : ' (rising with inflation, growing about 8% a year). '}{retShort.how}</div>}
      {count === 0 && !retShort && <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-[14px] text-[var(--text-primary)]">✓ Nothing to do now.{!retired ? ' Keep your SIPs running.' : ''}</div>}
      {/* all of it in FDs and savings, Growth empty: a choice, not an action (RetirementActions shows the row only then) */}
      {retired && !refillDue && <div className="g2 ci-opt mt-3 empty:hidden"><RetirementActions goal={g} slot="alert" /></div>}
      {refillDue && (
        <ActionCard icon={Layers} color="#f59e0b" title={retired ? 'Refill your Income bucket' : 'This quarter\'s bucket step'}
          why={retired ? 'your monthly income is paid from the Income bucket, and it needs topping up for the next 2 years. What to move depends on the market today: the row below shows it.' : `you retire in ${left}: each quarter a little of your growth moves to Stability and Income, only when the market is near its high.`}>
          <div className="g2 mt-3"><style>{GOALS_HOME_CSS}</style><RetirementActions goal={g} slot="alert" onOpenChange={setKeepOpen} /></div>
        </ActionCard>
      )}
      {moves.map((s, i) => (s.t === 'warn'
        ? <ActionCard key={`m${i}`} icon={ShieldCheck} color="#f59e0b" title={`Make it safer: move about ${L(s.total)} yourself`}
            why={`only ${left} to go and ${s.eqNow}% is in equity; the plan for now is ${s.eqTarget}%. This money is in shares, ELSS or hybrid funds, so the app can't list the units: sell about ${L(s.total)} of them and put it in a liquid or short-term debt fund.`} button="See all actions" onClick={toSteps} />
        : <ActionCard key={`m${i}`} icon={ShieldCheck} color="#f59e0b" title={`Rebalance: move ${L(s.total)} of this goal's money to debt`}
            why={`only ${left} to go and ${s.eqNow}% is in equity; the plan for now is ${s.eqTarget}%. It is one of this month's actions on the Goals page, for all goals together: the units to sell and the fund to buy are there.`} button="See the steps" onClick={toSteps} />))}
      {cover > 0 && (
        <ActionCard icon={ShieldCheck} color="#f59e0b" title={`Rebalance: about ${L(cover)} of safe money comes to this goal`}
          why={`only ${left} to go and ${p.eqNow}% is in equity; the plan for now is ${p.eqTarget}%. This month's switch on the Goals page (for all goals together) moves safe money to this goal, so it needs no step of its own.`} button="See the steps" onClick={toSteps} />
      )}
      {[...own, ...st].map((s, i) => {
        if (s.t === 'warn') return <ActionCard key={i} icon={ShieldCheck} color="#f59e0b" title={`Make it safer: move about ${L(s.total)} yourself`} why={`only ${left} to go and ${s.eqNow}% is in equity; the plan for now is ${s.eqTarget}%. This money is in shares, ELSS or hybrid funds, so the app can't list the units: sell about ${L(s.total)} of them and put it in a liquid or short-term debt fund.`} />
        if (s.t === 'protect') return <ActionCard key={i} icon={ShieldCheck} color="#f59e0b" title={`Make it safer: move ${L(s.total)}`} why={`only ${left} to go and ${s.eqNow}% is in equity; the plan for now is ${s.eqTarget}%. A market fall now could cut the money you need, so move this part to a safe fund.`} button="See the steps" onClick={() => setDetail(s)} />
        // its money is locked: what to sell when you pay, and what the statement shows (no button marks it done)
        if (s.t === 'ready') return <div key={i} className="g2 mb-3"><style>{GOALS_HOME_CSS}</style><WithdrawStep s={s} mt={mt} closeGoal={ctx.closeGoal} navigate={navigate} /></div>
        if (s.t === 'sip') {
          // the goals share one pot of money: extra money is added once, for all goals (this month's "Add money")
          const all = (todo?.steps || []).find((x) => x.t === 'short')
          if (all) return <ActionCard key={i} icon={TrendingUp} color="#10b981" title={`Add money for all goals: ${L(all.lump)} once${all.sip > 0 ? `, or ${L(all.sip)} a month more${all.sipStops ? ' until you retire' : ''}` : ''}`} why={`your goals share one pot of money and SIPs, so money is added once, for all of them. ${p.ef ? `It refills this emergency fund slowly from new money (a SIP into a liquid fund within a year, or once); equity is never sold for it.` : `It fills the nearest goals and the emergency fund first, so ${L(s.lump)} of what is missing shows on this goal.`}`} button="See options" onClick={() => setDetail(all)} />
          return <ActionCard key={i} icon={TrendingUp} color="#10b981" title={`Add ${L(s.amount)} a month`} why={`at today's pace the goal is ${L(s.lump)} short. A bigger SIP (or ${L(s.lump)} once) closes the gap by ${due.getFullYear()}.`} button="See the steps" onClick={() => setDetail(s)} />
        }
        return <ActionCard key={i} icon={ListChecks} color="#34d399" title={s.t === 'switch' ? 'Rebalance this goal' : 'Step to do'} why="the goal's mix is off its plan." button="See the steps" onClick={() => setDetail(s)} />
      })}
      {refill.length > 0 && (
        <ActionCard icon={ShieldCheck} color="#38bdf8" title={`Optional: refill it now, move ${L(refill.reduce((t, x) => t + (Number(x.total) || 0), 0))} from equity`}
          why="Add money refills it month by month anyway. The market is good now (your equity funds are near their high), so you can also fill it at once from equity; then its monthly part of Add money is not needed. The units to sell and the fund to buy are on the Goals page." button="See the steps" onClick={toSteps} />
      )}
      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail?.t === 'short' ? 'Add money for all goals' : 'How to do it'} wide maxHeight="max-h-[92vh]">
        {detail && (detail.t === 'short'
            ? <div className="g2"><style>{GOALS_HOME_CSS}</style><ShortStep s={detail} pname={pname} mt={mt} /></div>
          : detail.t === 'protect'
            ? <div className="g2"><style>{GOALS_HOME_CSS}</style>
                <ol className="mb-4 space-y-1.5 rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] px-4 py-3 text-[14px] leading-snug text-[var(--text-primary)]">
                  <li><b>1.</b> Open your fund app ({pname(detail.portfolioId) || 'where these funds are'}).</li>
                  <li><b>2.</b> Use <b>Switch</b> (same fund house) or Redeem, for the units shown under SELL.</li>
                  <li><b>3.</b> Put that money into the fund under BUY (a liquid or short-term debt fund).</li>
                  <li><b>4.</b> Next time, import your CAS: the app updates the goal by itself.</li>
                </ol>
                <Step s={detail} n={1} mt={mt} pname={pname} closeGoal={ctx.closeGoal} navigate={navigate} /></div>
            : <div className="gp"><style>{GP_CSS}</style><div className="gp-grp"><StepRow s={detail} p={p} n={1} mt={mt} pname={pname} onRebalance={ctx.openRebalance} onClose={ctx.closeGoal} navigate={navigate} /></div><p className="text-[12px] text-[var(--text-dim)] mt-2">Sell in units you hold. Buy in ₹, because the units depend on that day's NAV.</p></div>)}
      </Modal>
    </AsideCtx.Provider>
  )
}

/** How many actions a goal has (for the count chips). */
export function useGoalActionCount(p, todo) {
  const { own, st, moves, cover } = goalActions(p, todo)
  const refillDue = useRetirementDue(p?.isRet ? p.goal : null)
  return own.length + st.length + (refillDue ? 1 : 0) + moves.length + (cover > 0 ? 1 : 0)
}
