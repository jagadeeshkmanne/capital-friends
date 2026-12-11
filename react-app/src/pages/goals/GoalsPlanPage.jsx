import { goalStatus, goalIcon } from '../../utils/goalStatus'
import { Wallet, Pencil, Plus, TrendingUp, ShieldCheck, ArrowLeft, Target, Lightbulb } from 'lucide-react'
// Main Goals page (/goals, goal detail at /goals/plan/:goalId; the classic page is /goals/classic): one road for all goals, this month's steps from today's fund
// values, and a page per goal with its own year-by-year road. The old Goals page is untouched.
// All numbers come from utils/goalPlan.js (tested in goalPlan.test.js).
import { Fragment, useMemo, useRef, useLayoutEffect, useState, useId, useEffect, lazy, Suspense } from 'react'
import { useIsPhone } from '../../components/native'
const GoalsPhone = lazy(() => import('./GoalsPhone'))
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { formatINR, splitFundName } from '../../data/familyData'
import { useData } from '../../context/DataContext'
import { useFamily } from '../../context/FamilyContext'
import { useMaskText } from '../../hooks/useMaskText'
import PageLoading from '../../components/PageLoading'
import { useGoalPool } from '../../hooks/useGoalPoolSync'
import { useGoalsPlan } from '../../hooks/useGoalsPlan'
import MoneyForGoals from './MoneyForGoals'
import GoalsHome, { Step, GOALS_HOME_CSS, AsideCtx, Buckets, GoalsStrip, Split, SPLIT_CSS, GoalTabs, Faq, GlideTable } from './GoalsHome'
import { goalYears, lockedShare, BIG_MOVE, goalToday, payPlan, partsOf } from '../../utils/familyRoad'
import { GoalActionCards, useGoalActionCount } from './GoalActions'
import Modal from '../../components/Modal'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import MFRebalanceDialog from '../../components/forms/MFRebalanceDialog'
import GoalForm from '../../components/forms/GoalForm'

export const L = (v) => (v ? formatINR(Math.round(v)) : '—')
const U = (n) => Number(n).toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
const fname = (h) => (h ? splitFundName(h.fundName || h.schemeName || '').main : 'a fund of your choice')
export const icon = goalIcon
export const STATUS = { off: ['Off your plan', 'var(--accent-rose)'], step: ['Step due', 'var(--accent-amber)'], good: ['On plan', '#22c55e'] }
export const gapTxt = (p) => {
  const gs = goalStatus(p)
  if (gs.due || gs.retired) return gs.short > 0 ? [gs.gap[1], 'var(--accent-rose)'] : [gs.due ? 'Due now' : 'On plan', gs.due ? 'var(--accent-amber)' : '#22c55e']
  return p.state === 'short' ? [`${L(-p.gap)} short`, 'var(--accent-rose)'] : p.state === 'extra' ? [`${L(p.gap)} extra`, 'var(--accent-blue)'] : p.state === 'achieved' ? ['Fully funded', '#22c55e'] : ['On plan', '#22c55e']
}
export const realSteps = (p) => p.steps.filter((s) => s.t !== 'buckets')

export default function GoalsPlanPage() {
  const location = useLocation()
  const { goalId } = useParams()
  const navigate = useNavigate()
  const mt = useMaskText()
  const { selectedMember } = useFamily()
  const { goalList, mfHoldings, stockHoldings, otherInvList, assetAllocations, mfPortfolios, stockPortfolios, banks, liabilityList, updateGoal, updateGoalMappings, addGoal, deleteGoal, redeemMFBulk, sellStock, updateOtherInvestment } = useData()
  const confirm = useConfirm()
  const { showToast, showBlockUI, hideBlockUI } = useToast()
  const closing = useRef(false)
  // goals take their money from one shared pool (Money for goals): the links are worked out, not entered
  const pool = useGoalPool()
  const goalPortfolioMappings = pool.mappings
  const [sp, setSp] = useSearchParams()
  const [moneyOpen, setMoneyOpen] = useState(() => sp.get('money') === '1')
  // net worth, worked out the same way as the Goals page header
  const netWorth = useMemo(() => {
    const act = (l) => (l || []).filter((x) => x.status === 'Active')
    const mfIds = new Set(act(mfPortfolios).map((p) => p.portfolioId)), stIds = new Set(act(stockPortfolios).map((p) => p.portfolioId))
    const sum = (l, k) => l.reduce((t, x) => t + (Number(x[k]) || 0), 0)
    return sum((mfHoldings || []).filter((h) => mfIds.has(h.portfolioId) && h.units > 0), 'currentValue') + sum((stockHoldings || []).filter((h) => stIds.has(h.portfolioId)), 'currentValue')
      + sum(act(otherInvList), 'currentValue') + sum(act(banks), 'balance') - sum(act(liabilityList), 'outstandingBalance')
  }, [mfHoldings, stockHoldings, otherInvList, banks, liabilityList, mfPortfolios, stockPortfolios])

  const { plan, todo } = useGoalsPlan()
  // a goal closes only when the person presses Withdrawn / Done (never by itself); if the statement shows its
  // set-aside money already sold, the goal card shows a hint with a button (GoalsHome ReadyStep)
  const closeRef = useRef(null)
  const active = useMemo(() => (goalList || []).filter((g) => g.isActive !== false), [goalList])
  const [rebal, setRebal] = useState(null)
  // add / edit goals right here (no trip to the classic page): null | 'add' | 'list' | { edit: goal }
  const [form, setForm] = useState(null)
  const phone = useIsPhone()

  if (!plan) return <PageLoading title="Loading goals" />
  const shown = plan.goals.filter((p) => selectedMember === 'all' || !p.goal.familyMemberId || p.goal.familyMemberId === selectedMember)
  const pname = (pid) => mt(((mfPortfolios || []).find((x) => x.portfolioId === pid)?.portfolioName || '').replace(/^PFL-/, ''))
  const closeGoal = async (g0, how, opts = {}) => {
    // withdrawn / not needed: the goal stops taking money from the pool (its money goes back to the other goals)
    // part: one year's payment of a goal paid over several years — the goal moves to next year with the rest
    if (closing.current) return
    const { repeatYears = 0, payYears = 1, origAmount, origPayYears, ...g } = g0
    const used = how === 'used' || how === 'part'
    const amount = Number(opts.amount) > 0 ? Number(opts.amount) : 0
    const fmt = (v) => '₹' + Math.round(v).toLocaleString('en-IN')
    // dates as the person's own calendar day (toISOString would give the UTC day: 1 Jan → 31 Dec in India)
    const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const plusYears = (years) => { const d = new Date(g.targetDate); d.setFullYear(d.getFullYear() + years); return d }
    const nextDate = (years) => ymd(plusYears(years))
    // a repeat closed late: move on in steps until the date is ahead (yearly trip of Mar 2025 closed in Oct 2026 → Mar 2027)
    let steps = repeatYears
    if (repeatYears > 0) while (plusYears(steps) <= new Date() && steps < repeatYears * 50) steps += repeatYears
    const target = Number(g.targetAmount) || 0
    // paid over several years: what is left moves to next year, in next year's prices (fees rise with inflation)
    const left = Math.max(0, target - amount) * (how === 'part' && payYears > 1 ? 1 + Math.max(0, Number(g.expectedInflation) || 0) : 1)
    const acts = Array.isArray(opts.actions) ? opts.actions : []
    const actTxt = acts.length ? `\n\nThe app will record:\n${acts.map((a) => `• ${a.kind === 'mf' ? `Redeem ${Number(a.redeem.units).toLocaleString('en-IN', { maximumFractionDigits: 4 })} units of ${a.label} ≈ ${fmt(a.amount)}` : a.kind === 'stock' ? `Sell ${a.sell.quantity} ${a.label} ≈ ${fmt(a.amount)}` : `${a.label}: take ${fmt(a.amount)}, its value becomes ${fmt(a.update.currentValue)}${a.update.currentValue < 1 ? ` (${a.update.status})` : ''}`}`).join('\n')}` : ''
    const nextY = repeatYears ? plusYears(steps).getFullYear() : null
    const ok = opts.auto ? true : await confirm((how === 'part'
      ? `Mark this year's payment${amount ? ` of ${fmt(amount)}` : ''} as done? "${g.goalName}" moves to ${plusYears(1).getFullYear()} with ${fmt(left)} for the remaining ${payYears - 1} year${payYears - 1 > 1 ? 's' : ''}.${acts.length ? '' : opts.fromStatement ? ' The redemption is already in your statement, so nothing more is recorded.' : ' Also record the redemption in Mutual Funds, otherwise the money you took out still counts.'}`
      : used
        ? `Close "${g.goalName}" as withdrawn${amount ? ` (${fmt(amount)} used)` : ''}?${acts.length ? '' : opts.fromStatement ? ' The redemption is already in your statement, so nothing more is recorded.' : ' Also record the redemption in Mutual Funds (or update the holding), otherwise the money you took out still counts for your other goals.'}${repeatYears ? ` The next one is added for ${nextY}.` : ''}`
        : `Close "${g.goalName}" as not needed? Its money goes back to your other goals.${repeatYears ? ` The next one is still added for ${nextY}.` : ''}`) + actTxt,
    { title: how === 'part' ? "This year's payment" : used ? 'Money withdrawn' : 'Goal not needed', confirmLabel: how === 'part' ? 'Yes, move to next year' : 'Close goal', destructive: false })
    if (!ok) return
    closing.current = true
    const today = new Date().toLocaleDateString('en-IN')
    const failed = []
    try {
      // 1. record what was taken. Each part on its own: one that fails is reported, the rest still go through, and
      //    the goal is closed / moved anyway — so trying again can never record the same withdrawal twice.
      if (acts.length) {
        showBlockUI('Recording the withdrawal...')
        try {
          const red = acts.filter((a) => a.kind === 'mf').map((a) => ({ ...a.redeem, notes: `For goal: ${g.goalName}` }))
          if (red.length) { try { await redeemMFBulk(red) } catch (e) { failed.push(`Fund redemptions (${e.message}) — check Mutual Funds, some may be recorded`) } }
          for (const a of acts.filter((x) => x.kind === 'stock')) { try { await sellStock({ ...a.sell, notes: `For goal: ${g.goalName}` }) } catch (e) { failed.push(`${a.label}: ${e.message}`) } }
          for (const a of acts.filter((x) => x.kind === 'other')) {
            const inv = a.update.inv
            try {
              await updateOtherInvestment(inv.investmentId, { ...inv, ...a.update.patch, familyMember: inv.familyMemberId || '',
                notes: [inv.notes, `${fmt(a.amount)} used for ${g.goalName} on ${today}`].filter(Boolean).join(' · ') })
            } catch (e) { failed.push(`${a.label}: ${e.message}`) }
          }
        } finally { hideBlockUI() }
      }
      const failTxt = failed.length ? ` Not recorded — please do these by hand: ${failed.join('; ')}.` : ''
      if (how === 'part' && payYears > 1) {
        const note = `Paid ${amount ? fmt(amount) : "this year's part"} on ${today}`
        const scale = target > 0 ? left / target : 1
        await updateGoal(g.goalId, { ...g, familyMember: g.familyMemberName || 'Self', targetDate: nextDate(1), targetAmount: left,
          ...(Number(g.initialCost) > 0 ? { initialCost: Math.round(Number(g.initialCost) * scale) } : {}),
          notes: [g.notes, note].filter(Boolean).join(' · '),
          _extras: { repeat: repeatYears, payYears: payYears - 1, orig: { amount: origAmount || target, payYears: origPayYears || payYears } } })
        showToast(`${g.goalName}: next payment in ${plusYears(1).getFullYear()}.${failTxt}`, failed.length ? 'error' : 'success', failed.length ? 12000 : undefined)
        return
      }
      const note = `${used ? 'Withdrawn' : 'Not needed'} on ${today}${used && amount ? ` · used ${fmt(amount)}` : ''}`
      // close first, then free its links (an open goal would just be given its share again)
      await updateGoal(g.goalId, { ...g, familyMember: g.familyMemberName || 'Self', isActive: false, notes: [g.notes, note].filter(Boolean).join(' · '), _extras: { repeat: 0, payYears: 1 } })
      await updateGoalMappings(g.goalId, [])
      if (repeatYears > 0) {
        // the next one: same goal (its full amount and years again), date moved on, amount grown by its inflation
        const infl = Number(g.expectedInflation) || 0.06
        const y0 = new Date(g.targetDate).getFullYear()
        const base = origAmount || target, years = origPayYears || payYears
        try {
          await addGoal({
            goalType: g.goalType, goalName: String(g.goalName || '').replace(String(y0), String(nextY)), familyMemberId: g.familyMemberId || '', familyMember: g.familyMemberName || 'Family',
            targetAmount: Math.round(base * Math.pow(1 + infl, steps)), targetDate: nextDate(steps), priority: g.priority || 'Medium', notes: '',
            expectedInflation: infl, expectedCAGR: Number(g.expectedCAGR) || 0.12, monthlyInvestment: 0, lumpsumInvested: 0, isRetirement: false,
            _extras: { repeat: repeatYears, payYears: years },
          })
          showToast(`${opts.auto ? 'The money set aside was withdrawn: ' : ''}${g.goalName} closed. The next one is added for ${nextY}.${failTxt}`, failed.length ? 'error' : 'success', failed.length ? 12000 : undefined)
        } catch (e) { showToast(`${g.goalName} is closed, but the next one could not be added (${e.message}). Add it in Edit goals.${failTxt}`, 'error', 12000) }
      } else showToast(`${opts.auto ? 'The money set aside was withdrawn: ' : ''}${g.goalName} closed. Its money now goes to your other goals.${failTxt}`, failed.length ? 'error' : 'success', failed.length ? 12000 : undefined)
    } catch (e) { showToast(`${e.message || 'Could not close the goal'}${failed.length ? '' : acts.length ? ' (the withdrawal was recorded: untick "Record these" if you try again)' : ''}`, 'error', 12000) }
    finally { closing.current = false }
  }
  closeRef.current = closeGoal
  // old links to /goals/classic?add=1 / ?edit=ID now open the form on this page
  const go = (to, ...rest) => {
    if (typeof to === 'string' && to.startsWith('/goals/classic')) {
      const q = new URLSearchParams(to.split('?')[1] || '')
      const eg = q.get('edit') && (goalList || []).find((x) => x.goalId === q.get('edit'))
      return setForm(q.get('add') === '1' ? (q.get('type') ? { add: true, type: q.get('type') } : 'add') : eg ? { edit: eg } : 'list')
    }
    return navigate(to, ...rest)
  }
  const saveGoal = async (data) => {
    showBlockUI('Saving...')
    try {
      if (form?.edit) { await updateGoal(form.edit.goalId, data); showToast('Goal updated') } else { await addGoal(data); showToast('Goal added') }
      setForm(null)
    } catch (e) { showToast(e.message || 'Failed to save goal', 'error') } finally { hideBlockUI() }
  }
  const removeGoal = async () => {
    const g = form?.edit
    if (!g || !(await confirm(`Delete "${g.goalName}"? Its money goes back to your other goals.`, { title: 'Delete Goal', confirmLabel: 'Delete' }))) return
    showBlockUI('Deleting...')
    try { await deleteGoal(g.goalId); setForm(null); showToast('Goal deleted') } catch (e) { showToast(e.message || 'Failed to delete goal', 'error') } finally { hideBlockUI() }
  }
  // Back from a goal: to the page it was opened from (so Back never walks a loop), else up to the Goals list
  const back = () => (location.state?.cfFrom != null ? navigate(-1) : navigate('/goals', { replace: true }))
  const ctx = { mt, navigate: go, pname, netWorth, openRebalance: setRebal, closeGoal, aside: pool.aside, back }
  const sel = goalId ? plan.goals.find((p) => p.goal.goalId === goalId) : null

  const modals = (<>
      <Modal open={!!rebal} onClose={() => setRebal(null)} title="Rebalance" wide>{rebal && <MFRebalanceDialog filterPortfolioId={rebal} />}</Modal>
      <Modal open={moneyOpen} onClose={() => { setMoneyOpen(false); if (sp.get('money')) { sp.delete('money'); setSp(sp, { replace: true }) } }} title="Allocate Money for Goals" wide>{moneyOpen && <MoneyForGoals pool={pool} onSaved={() => { setMoneyOpen(false); if (sp.get('money')) { sp.delete('money'); setSp(sp, { replace: true }) } }} />}</Modal>
      <Modal open={!!form && form !== 'list'} onClose={() => setForm(null)} title={form?.edit ? 'Edit Goal' : 'Add Goal'} wide>
        {form && form !== 'list' && <GoalForm key={form?.edit?.goalId || 'new-' + (form?.type || '')} initial={form?.edit || undefined} live={(() => { const p = form?.edit && plan?.goals?.find((x) => x.goal.goalId === form.edit.goalId); return p ? { has: p.has, sip: p.sip } : undefined })()} defaultType={form?.type} onSave={saveGoal} onDelete={form?.edit ? removeGoal : undefined} onCancel={() => setForm(null)} />}
      </Modal>
      <Modal open={form === 'list'} onClose={() => setForm(null)} title="Edit goals">
        <div className="space-y-2">
          {(goalList || []).filter((g) => g.isActive !== false).map((g) => (
            <button key={g.goalId} onClick={() => setForm({ edit: g })} className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] hover:border-emerald-500/60 text-left">
              <span className="min-w-0"><span className="block text-sm font-semibold text-[var(--text-primary)] truncate">{icon(g)} {g.goalName}</span><span className="block text-xs text-[var(--text-muted)]">{g.familyMemberName || 'Family'} · {g.priority || 'Medium'} priority{g.targetDate ? ` · ${new Date(g.targetDate).getFullYear()}` : ''}</span></span>
              <Pencil size={14} className="shrink-0 text-emerald-400" />
            </button>
          ))}
          {!active.length && <p className="text-sm text-[var(--text-muted)]">No goals yet.</p>}
          <button onClick={() => setForm('add')} className="w-full flex items-center justify-center gap-1.5 px-3 py-2.5 text-sm font-semibold text-emerald-400 border border-dashed border-[var(--border)] rounded-lg"><Plus size={14} /> Add Goal</button>
        </div>
      </Modal>
  </>)
  if (phone) return (
    <>
      <style>{GP_CSS}</style>
      {modals}
      <Suspense fallback={null}><GoalsPhone plan={plan} todo={todo} pool={pool} shown={shown} ctx={ctx} sel={sel} closed={(goalList || []).filter((g) => g.isActive === false)}
        onAdd={() => setForm('add')} onEditList={() => setForm('list')} onMoney={() => setMoneyOpen(true)} onEdit={(g) => setForm({ edit: g })} /></Suspense>
    </>
  )

  // a goal: its own page, like a fund's page (Back, its numbers, then tabs)
  if (sel) return (
    <div className="gp space-y-3">
      <style>{GP_CSS}</style>
      {modals}
      <GoalDetail key={sel.goal.goalId} p={sel} ctx={ctx} todo={todo} onEdit={() => setForm({ edit: sel.goal })} />
    </div>
  )

  return (
    <div className="gp space-y-4">
      <style>{GP_CSS}</style>
      {modals}
      <GoalsHome actions={<><button type="button" className="cf-hl" onClick={() => setMoneyOpen(true)}><Wallet size={15} /> Allocate Money for Goals</button>
          <button className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-400 hover:text-emerald-300 bg-[var(--bg-card)] border border-[var(--border)] hover:border-emerald-500/50 rounded-lg transition-colors" onClick={() => setForm('add')}><Plus size={14} /> Add Goal</button></>} plan={plan} todo={todo} pool={pool} closed={(goalList || []).filter((g) => g.isActive === false)} plans={shown} mfHoldings={mfHoldings} mfPortfolios={mfPortfolios} ctx={ctx} onMoney={() => setMoneyOpen(true)} />
    </div>
  )
}

/** Same header as the Goals page: net worth split, then target, have, gap, progress and SIP OR lump sum. */
function GoalsHeader({ plans, netWorth, extra = 0, aside = 0 }) {
  const target = plans.reduce((t, p) => t + p.target, 0), has = plans.reduce((t, p) => t + p.has, 0)
  const short = plans.filter((p) => p.lumpToday > 0)
  const sipNeed = short.reduce((t, p) => t + (p.sipNeeded || 0), 0), lump = short.reduce((t, p) => t + p.lumpToday, 0)
  // free money = liquid money ticked in Money for goals that no goal needs yet (funds, stocks, cash, FD);
  // the rest of the net worth (home, gold, EPF beyond retirement's need, unticked money) is not for goals
  const nw = Math.max(netWorth || 0, 0), free = Math.max(0, extra), notFor = Math.max(0, nw - has - free), pc = (v) => (nw > 0 ? Math.round((v / nw) * 100) : 0)
  const prog = target > 0 ? (has / target) * 100 : 0
  return (
    <>
      <div className="gp-panel gp-nw">
        <div><span className="gp-lbl">Total net worth</span><b className="gp-nwv">{L(nw)}</b></div>
        <div className="gp-nws">
          <div><span><i style={{ background: '#10b981' }} />Allocated to goals</span><b style={{ color: 'var(--accent-green)' }}>{L(has)} <small>({pc(has)}%)</small></b>{aside > 1000 && <small style={{ display: 'block', color: 'var(--text-muted)', marginTop: 4 }}>incl. {L(aside)} set aside for goals whose date has come (until you withdraw it)</small>}</div>
          <div><span><i style={{ background: '#34d399' }} />Free money</span><b style={{ color: '#34d399' }}>{L(free)} <small>({pc(free)}%)</small></b><small style={{ display: 'block', color: 'var(--text-muted)', marginTop: 4 }}>{free > 1000 ? 'Liquid money (funds, stocks, cash, FD) no goal needs yet: you could lower a SIP or add a goal' : 'Only liquid money counts: funds, stocks, cash, FD'}</small></div>
          <div><span><i style={{ background: 'var(--border)' }} />Not for goals</span><b>{L(notFor)} <small>({pc(notFor)}%)</small></b><small style={{ display: 'block', color: 'var(--text-muted)', marginTop: 4 }}>Home, physical gold, retirement-only money and anything you left out</small></div>
        </div>
      </div>
      <div className="gp-tiles">
        <div className="gp-tile"><span className="gp-lbl">Target</span><b>{L(target)}</b></div>
        <div className="gp-tile"><span className="gp-lbl">Current value</span><b>{L(has)}</b></div>
        <div className="gp-tile"><span className="gp-lbl">Gap</span><b style={{ color: 'var(--accent-amber)' }}>{L(Math.max(0, target - has))}</b><small>{short.length ? 'target minus today' : 'your money + SIPs grow into it'}</small></div>
        <div className="gp-tile"><span className="gp-lbl">Progress</span><b style={{ color: 'var(--accent-amber)' }}>{prog.toFixed(1)}%</b><small>{plans.length} goal{plans.length > 1 ? 's' : ''}</small></div>
        <div className="gp-tile gp-tile-or">
          <div><span className="gp-lbl">SIP / month</span><b style={{ color: 'var(--accent-green)' }}>{sipNeed ? L(sipNeed) : '—'}</b><small>{short.length ? `for ${short.length} short goal${short.length > 1 ? 's' : ''}` : 'on track: no extra SIP needed'}</small></div>
          <em>OR</em>
          <div style={{ textAlign: 'right' }}><span className="gp-lbl">Lump sum today</span><b style={{ color: 'var(--accent-amber)' }}>{lump ? L(lump) : '—'}</b><small>{short.length ? 'one time' : '\u00a0'}</small></div>
        </div>
      </div>
    </>
  )
}

/* ───────── list ───────── */
function GoalList({ plans, all, ctx }) {
  const { mt, navigate, pname } = ctx
  const tot = plans.reduce((s, p) => s + p.has, 0), sip = plans.reduce((s, p) => s + p.sip, 0)
  const withSteps = plans.filter((p) => realSteps(p).length)
  let n = 0
  if (!plans.length) return <div className="gp-panel"><p className="gp-hs">No goals yet. <a className="gp-link" onClick={() => navigate('/goals/classic?add=1')}>Add your first goal</a>.</p></div>
  return (
    <>
      <GoalsHeader plans={plans} netWorth={ctx.netWorth} extra={all.extra} aside={Object.values(ctx.aside || {}).reduce((t, a) => t + (a.now || 0), 0)} />

      <div className="gp-panel">
        <div className="gp-ph"><h2>Action required</h2><span className="gp-hs">{(() => { const k = withSteps.reduce((s, p) => s + realSteps(p).length, 0); const fam = all.family?.status === 'steps' ? all.family.steps.filter((x) => ['sip-cut', 'sip-add', 'lump', 'sell', 'buy'].includes(x.t)).length : 0; const t = k + fam; return t ? `${t} step${t === 1 ? '' : 's'} this month${fam ? ' · family plan first' : ''} · based on today's fund values` : 'Nothing to do this month · based on today\'s fund values' })()}</span></div>
        {(withSteps.length || (all.family?.status === 'steps' && all.family.steps.some((x) => x.t !== 'note'))) ? <>
          <div className="gp-thd"><span /><span>Action</span><span>From</span><span /><span>To</span><span style={{ textAlign: 'right' }}>Amount</span></div>
          <FamilyBlock f={all.family} pname={pname} mt={mt} />{(() => { n = all.family?.status === 'steps' ? all.family.steps.filter((x) => ['sip-cut', 'sip-add', 'lump', 'sell', 'buy'].includes(x.t)).length : 0; return null })()}
          {withSteps.map((p) => {
            const [stt, sc] = STATUS[p.status]
            return (
              <div className="gp-grp" key={p.goal.goalId}>
                <div className="gp-gh" onClick={() => navigate(`/goals/plan/${encodeURIComponent(p.goal.goalId)}`)}>
                  <span>{icon(p.goal)}</span><b>{mt(p.goal.goalName)}</b><Dot c={sc}>{stt}</Dot><span className="gp-go">Open ›</span>
                </div>
                {realSteps(p).map((s, i) => <StepRow key={i} s={s} p={p} n={++n} mt={mt} pname={pname} onRebalance={ctx.openRebalance} onClose={ctx.closeGoal} navigate={navigate} />)}
              </div>
            )
          })}
          <p className="gp-foot">Sell in units you hold. Buy in ₹, because the units depend on that day's NAV.</p>
        </> : <div className="gp-ok">✓ Nothing to do this month. Your goals' money is in the right mix{all.family?.P ? ` (${Math.round(all.family.haveEq)}% equity, goals need ${Math.round(all.family.needEq)}%)` : ''}. Keep your SIPs running.</div>}
      </div>

      <div className="gp-panel">
        <div className="gp-ph"><h2>Your goals road</h2><span className="gp-hs">Nearest goal first · tap a goal for its own road</span></div>
        <Road items={[
          { key: 's', small: true, icon: '📍', side: 'R', node: <div className="gp-se"><b>Today</b>{new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</div> },
          ...plans.map((p, i) => ({ key: p.goal.goalId, icon: icon(p.goal), color: STATUS[p.status][1], label: new Date(p.goal.targetDate).getFullYear(), side: i % 2 ? 'R' : 'L', node: <GoalCard p={p} mt={mt} navigate={navigate} /> })),
        ]} />
      </div>

      {false && all.portfolios.some((x) => x.goals.length > 1) && (
        <div className="gp-panel">
          <div className="gp-ph"><h2>One portfolio, many goals</h2><span className="gp-hs">Near goals use a portfolio's safe money first, far goals its equity</span></div>
          <div className="gp-grp">
            {all.portfolios.filter((x) => x.goals.length > 1).map((x) => (
              <div className="gp-pf" key={x.portfolioId}>
                <div><b>{pname(x.portfolioId) || 'Portfolio'}</b><span>{x.goals.map((g) => `${mt(g.goal.goalName)} ${L(g.value)} (${g.targetPct}%)`).join(' · ')}</span></div>
                <div className="gp-pfv"><b>{x.equityPct}% <small>equity now</small></b><span>{x.targetPct}% needed by its goals together</span></div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  )
}

const JAR_COL = { inc: '#38bdf8', stb: '#f59e0b', grw: '#10b981' }
/** A jar like the buckets page: the fill shows how big that bucket is next to the others. */
function Jar({ cls, f }) {
  const c = JAR_COL[cls], h = 92, top = 16, fh = Math.max(8, Math.min(1, f) * (h - top - 6))
  const cid = 'jc' + useId().replace(/:/g, '')
  return (
    <svg className="gp-jar" width="64" height={h + 6} viewBox={`0 0 64 ${h + 6}`} aria-hidden="true">
      <rect x="14" y="2" width="36" height="9" rx="3" fill={c} opacity=".85" />
      <rect x="8" y={top - 4} width="48" height={h - top + 8} rx="12" fill="none" stroke={c} strokeOpacity=".55" strokeWidth="2" />
      <clipPath id={cid}><rect x="10" y={top - 2} width="44" height={h - top + 4} rx="10" /></clipPath>
      <rect x="10" y={h + 2 - fh} width="44" height={fh} fill={c} opacity=".85" clipPath={`url(#${cid})`} />
      <rect x="16" y={h + 6 - fh} width="5" height={Math.max(0, fh - 12)} rx="2.5" fill="#fff" opacity=".25" />
    </svg>
  )
}

/** Retirement goals: the 3 buckets the money moves into in the last 5 years, and a way to open the full buckets page. */
export function BucketsPanel({ p, onOpen, bare }) {
  const stop = (p.road || []).find((r) => r.k === 'bucket') || (p.road || []).find((r) => r.k === 'goal')
  const b = stop?.bucket
  const start = p.bucketMode ? 'now' : stop?.y0 ? String(stop.y0) : null
  const growth = b?.monthly ? Math.max(0, p.target - b.income - b.stability) : 0
  const tot = b?.monthly ? b.income + b.stability + growth : 0
  const fill = { inc: tot ? b.income / tot : 0.25, stb: tot ? b.stability / tot : 0.45, grw: tot ? growth / tot : 0.8 }
  const box = (cls, name, sub, v) => <div className={`gp-bk ${cls}`}><Jar cls={cls} f={fill[cls]} /><span>{name}</span><b>{v ? L(v) : '—'}</b><small>{sub}</small></div>
  return (
    <div className={bare ? '' : 'gp-panel'}>
      <div className={bare ? 'gd-tn' : 'gp-ph'}>{bare ? null : <h2>Retirement buckets</h2>}<span className={bare ? '' : 'gp-hs'}>{p.years <= 0 ? 'You are retired: your monthly income comes from the Income jar, Stability refills it each year, and Growth refills Stability after good years.' : p.bucketMode ? 'You are in the last 5 years: your money now follows the 3 buckets.' : `Your money moves into 3 buckets from ${start || 'the last 5 years'}, 5 years before you retire. Until then it follows the plan by year.`}</span></div>
      <div className="gp-bks">
        {box('inc', 'Income', '2 years of expenses · safe', b?.income)}
        {box('stb', 'Stability', '5 years of expenses · hybrid / debt', b?.stability)}
        {box('grw', 'Growth', 'the rest · equity', growth)}
      </div>
      {b?.monthly ? <p className="gp-foot">Based on your monthly expense in retirement of about {L(b.monthly)}. Amounts are for the goal amount of {L(p.target)}.</p> : null}
    </div>
  )
}

export const pctSaved = (p) => (p.target > 0 ? Math.min(100, Math.round((p.has / p.target) * 100)) : 0)

/** Small ring around the goal icon: how much of the goal amount is saved. */
function Ring({ p, big }) {
  const z = big ? 48 : 42, sw = 4, r = (z - sw) / 2, c = 2 * Math.PI * r, f = pctSaved(p) / 100
  const col = p.state === 'short' ? 'var(--accent-amber)' : '#16a34a'
  return (
    <span className="gp-ring" style={{ width: z, height: z }} title={`${pctSaved(p)}% of the goal saved`}>
      <svg width={z} height={z} viewBox={`0 0 ${z} ${z}`}>
        <circle cx={z / 2} cy={z / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={sw} />
        <circle cx={z / 2} cy={z / 2} r={r} fill="none" stroke={col} strokeWidth={sw} strokeLinecap="round" strokeDasharray={`${c * f} ${c}`} transform={`rotate(-90 ${z / 2} ${z / 2})`} />
      </svg>
      <span className="gp-ring-v">{pctSaved(p)}%</span>
    </span>
  )
}

/** Equity / debt of the goal's money today vs what its glide path wants. */
function MixRow({ p }) {
  if (p.eqNow == null) return null
  const off = Math.abs(p.eqNow - p.eqTarget) >= 5
  return (
    <div className="gp-mix">
      <span><i style={{ background: '#10b981' }} />Equity {p.eqNow}%</span>
      <span><i style={{ background: '#38bdf8' }} />Debt {100 - p.eqNow}%</span>
      <span className="gp-mix-t">Plan {p.eqTarget} : {100 - p.eqTarget} <b style={{ color: off ? 'var(--accent-amber)' : 'var(--accent-green)' }}>{off ? 'off by ' + Math.abs(p.eqNow - p.eqTarget) : '✓'}</b></span>
    </div>
  )
}

export const goalCells = (p, gp) => [
  ['Goal amount', L(p.target)], ['Have today', L(p.has)],
  ['Should have today', L(p.need)], ['Gap', <span style={{ color: gp[1] }}>{gp[0]}</span>],
]

/** What the goal needs today: a monthly SIP, OR one lump sum. Shown only when the goal is short. */
function NeedRow({ p }) {
  const running = p.sip ? `${L(p.sip)}/mo` : 'none'
  const gs = goalStatus(p)
  if (gs.due && gs.short > 0) return <div className="gp-need-ok" style={{ color: 'var(--accent-rose)' }}>! Date reached {gs.when.replace('date reached ', '')} with {L(p.has)} of {L(p.target)}: use what's there, move the date, or lower the amount (Edit goal).</div>
  if (gs.retired && gs.short > 0) return <div className="gp-need-ok" style={{ color: 'var(--accent-rose)' }}>! {L(gs.short)} below the goal amount. Your income comes from the retirement buckets{p.sip ? ` · SIP still running ${L(p.sip)}/mo` : ''}.</div>
  if (!(p.lumpToday > 0)) return <div className="gp-need-ok">✓ Covered{p.sip ? ` · keep your SIP ${L(p.sip)}/mo` : ''}</div>
  return (
    <div className="gp-need">
      <div className="gp-nb sip"><span>SIP needed / month</span><b>{L(p.sipNeeded)}</b><small>Running now: {running}</small></div>
      <em>OR</em>
      <div className="gp-nb lump"><span>Lump sum today</span><b>{L(p.lumpToday)}</b><small>One time, instead</small></div>
    </div>
  )
}

function GoalCard({ p, mt, navigate }) {
  const [stt, sc] = STATUS[p.status], gp = gapTxt(p)
  const next = p.road.find((r) => r.k !== 'today' && r.k !== 'quiet')
  const nextTxt = next && ({ safer: 'Make safer', ease: 'Equity starts easing', bucket: 'Start retirement buckets', goal: p.isRet ? 'Retire' : 'Goal year', spend: 'Live from buckets' }[next.k])
  return (
    <div className="gp-vc" onClick={() => navigate(`/goals/plan/${encodeURIComponent(p.goal.goalId)}`)}>
      <div className="gp-vh"><Ring p={p} /><div><b>{icon(p.goal)} {mt(p.goal.goalName)}</b><span>Due {new Date(p.goal.targetDate).getFullYear()} · {goalStatus(p).when}</span></div><Dot c={sc}>{stt}</Dot></div>
      <Grid cells={goalCells(p, gp)} />
      <MixRow p={p} />
      <NeedRow p={p} />
      <div className="gp-vf"><span>{realSteps(p).length ? `${realSteps(p).length} step${realSteps(p).length > 1 ? 's' : ''} this month ↑` : p.bucketMode ? 'Follow your retirement buckets' : '✓ Nothing to do'}</span>{next && <span>Next · {next.y0 || next.y} {nextTxt}</span>}</div>
    </div>
  )
}

/* ───────── one step as a row: Action | From → To | Amount ───────── */
export function StepRow({ s, p, n, mt, pname, onRebalance, onClose, navigate }) {
  let k, fr, to, am, amS, extra = null
  if (s.t === 'ready' || s.t === 'protect') {
    const ready = s.t === 'ready'
    k = ready ? 'Money ready' : 'Protect it'
    fr = [mt(p.goal.goalName), ready ? `Due ${new Date(p.goal.targetDate).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })} · ${L(p.has)} kept for it` : `It already has its full ${L(p.target)}`]
    to = ready ? ['Withdraw when you need it', 'Its money stays safe and kept aside until then'] : ['Safe funds', 'The family plan above moves its equity to safe funds']
    am = ready ? <span className="gp-acts2">
      <button className="gp-btn gp-btn-s" onClick={(e) => { e.stopPropagation(); onClose?.(p.goal, 'used') }}>Withdrawn</button>
      <button className="gp-btn gp-btn-s" onClick={(e) => { e.stopPropagation(); navigate?.('/goals/classic') }}>More time</button>
      <button className="gp-btn gp-btn-s" onClick={(e) => { e.stopPropagation(); onClose?.(p.goal, 'not-needed') }}>Not needed</button>
    </span> : L(p.has)
    amS = ready ? 'not needed = its money goes back to your other goals' : 'kept aside for this goal'
  } else if (s.t === 'rebalance') {
    k = 'Rebalance'
    fr = [pname(s.portfolioId) || 'This portfolio', `Equity ${Math.round(s.actEq)}% today`]
    to = ['Its new targets', `${Math.round(s.needEq)}% equity for its goals`]
    am = <button className="gp-btn gp-btn-s" onClick={(e) => { e.stopPropagation(); onRebalance?.(s.portfolioId) }}>See moves ›</button>; amS = 'Adjust SIP, lumpsum or switch · import CAS after'
  } else if (s.t === 'switch') {
    k = 'Switch'
    fr = [fname(s.from), s.units != null ? `Sell ${U(s.units)} units` : `Sell about ${L(s.sellValue)}`]
    to = [fname(s.to), 'Buy with the money']
    am = L(s.sellValue); amS = s.nav ? `≈ at NAV ₹${Number(s.nav).toFixed(2)}` : 'approx.'
  } else if (s.t === 'sip') {
    k = 'Add SIP'
    const from = (s.from || []).map((x) => `${L(x.amount)} from ${mt(x.goal.goalName)}`).join(' + ')
    const newMoney = s.amount - (s.from || []).reduce((a, x) => a + x.amount, 0)
    fr = [newMoney >= 500 ? 'Your bank' : 'Moved SIP', from ? (newMoney >= 500 ? `${from} + ${L(newMoney)} new` : from) : 'New monthly SIP']
    const many = (s.split || []).length > 1
    to = [many ? `${s.split.length} funds in this goal` : s.fund ? fname(s.fund) : (s.wantEq ? 'An equity fund in this goal' : 'A safe fund in this goal'),
      (s.sipFrom ? `Goal SIP ${L(s.sipFrom)} → ${L(s.sipTo)}/mo` : `New SIP ${L(s.sipTo)}/mo`) + (many ? ' · below-target funds first, then by target %' : '')]
    extra = many ? s.split : null
    am = `+${L(s.amount)}`; amS = `per month · or ${L(s.lump)} once`
  } else {
    k = 'Move SIP'
    fr = [mt(p.goal.goalName), s.sipTo ? `SIP ${L(s.sipFrom)} → ${L(s.sipTo)}` : `Stop SIP ${L(s.sipFrom)}`]
    to = [mt(s.to.goalName), `SIP +${L(s.amount)}`]
    am = L(s.amount); amS = 'per month'
  }
  const cell = (c) => <div className="gp-cell"><b>{c[0]}</b><span>{c[1]}</span></div>
  const [a1, a2] = String(amS).split(' · ')
  return (
    <div className="gp-row">
      <span className="gp-num">{n}</span><span className="gp-k">{k}</span>
      {cell(fr)}<span className="gp-ar">→</span>{cell(to)}
      <div className="gp-am"><b>{am}</b><span>{a1}{a2 && <><br />{a2}</>}</span></div>
      <div className="gp-mflow">{cell(fr)}<span className="gp-ar2">↓</span>{cell(to)}</div>
      {extra && <div className="gp-split">{extra.map((x) => <span key={(x.fund.schemeCode || x.fund.fundCode) + x.fund.portfolioId}><b>₹{Math.round(x.amount).toLocaleString('en-IN')}</b>/mo → {fname(x.fund)}</span>)}</div>}
    </div>
  )
}

/** The family plan: one set of moves for all goals together (SIP changes first, a switch only if still needed). */
function FamilyBlock({ f, pname, mt }) {
  let num = 0
  const next = () => ++num
  if (!f || f.status !== 'steps' || !f.steps.filter((x) => x.t !== 'note').length) return null
  const safe = f.gap > 0
  const rows = []
  for (const s of f.steps) {
    if (s.t === 'note') continue
    let k, fr, to, am, amS
    const fn = (h, wantSafe) => (h ? fname(h) : wantSafe ? 'A liquid or debt fund of your choice' : 'An equity fund of your choice')
    if (s.t === 'sip-cut') { k = 'Lower SIP'; fr = [fname(s.fund), pname(s.portfolioId)]; to = ['SIP', `₹${s.from.toLocaleString('en-IN')} → ₹${s.to.toLocaleString('en-IN')}/mo`]; am = `−₹${(s.from - s.to).toLocaleString('en-IN')}`; amS = 'per month' }
    else if (s.t === 'sip-add') { k = s.from ? 'Raise SIP' : 'Start SIP'; fr = ['The SIP money above', 'same total, no new money']; to = [fn(s.fund, s.wantSafe), s.fund ? `${pname(s.portfolioId)} · SIP ₹${s.from.toLocaleString('en-IN')} → ₹${s.to.toLocaleString('en-IN')}/mo` : `${s.portfolioId ? pname(s.portfolioId) + ' · ' : ''}pick one; the app then tracks it`]; am = `+₹${s.amount.toLocaleString('en-IN')}`; amS = 'per month' }
    else if (s.t === 'lump') { k = 'Invest'; fr = [mt(s.from.name), 'idle cash']; to = [fn(s.fund, false), s.fund ? pname(s.portfolioId) : '']; am = `₹${Math.round(s.amount).toLocaleString('en-IN')}`; amS = 'one time' }
    else if (s.t === 'sell') { k = 'Sell'; fr = [fname(s.fund), pname(s.portfolioId)]; to = ['Sell', s.units != null ? `${U(s.units)} units` : `about ${L(s.value)}`]; am = L(s.value); amS = s.nav ? `≈ at NAV ₹${Number(s.nav).toFixed(2)}` : 'approx.' }
    else if (s.t === 'buy') { k = 'Buy'; fr = ['The money from the sell above', pname(s.portfolioId)]; to = [fn(s.fund, s.wantSafe), s.fund ? 'buy in ₹, units depend on that day\'s NAV' : `in ${pname(s.portfolioId)}; buy in ₹`]; am = L(s.value); amS = 'one time' }
    else continue
    rows.push({ k, fr, to, am, amS })
  }
  const note = f.steps.find((s) => s.t === 'note')?.text
  const cell = (c) => <div className="gp-cell"><b>{c[0]}</b><span>{c[1]}</span></div>
  return (
    <div className="gp-grp">
      <div className="gp-gh"><span>👪</span><b>Family plan</b><span className="gp-hs" style={{ margin: 0 }}>Goals hold {Math.round(f.haveEq)}% in equity, they need {Math.round(f.needEq)}% · these steps move about {L(f.doable)} {safe ? 'to safe money' : 'to equity'}{f.after > 1000 ? '; the rest comes with the goals\' new SIPs below' : ''}</span></div>
      {rows.map((r, i) => {
        const [a1, a2] = String(r.amS).split(' · ')
        return (
          <div className="gp-row" key={i}>
            <span className="gp-num">{next()}</span><span className="gp-k">{r.k}</span>
            {cell(r.fr)}<span className="gp-ar">→</span>{cell(r.to)}
            <div className="gp-am"><b>{r.am}</b><span>{a1}{a2 && <><br />{a2}</>}</span></div>
            <div className="gp-mflow">{cell(r.fr)}<span className="gp-ar2">↓</span>{cell(r.to)}</div>
          </div>
        )
      })}
      {note && <p className="gp-foot" style={{ padding: '4px 14px 8px' }}>{note} Do them in order and stop when this shows ✓.</p>}
    </div>
  )
}

/* ───────── goal page ───────── */
/** A goal's target today for the number strip: its split now, and next year's when that changes. */
export function targetNow(p) {
  const t = goalToday(p), now = new Date().getFullYear()
  if (p.goal.goalType === 'Emergency Fund') return { value: 'All in debt', note: 'needed any time' }
  if (t.buckets) return { value: '3 buckets', note: t.buckets.monthly > 0 ? `Income ${L(t.buckets.income)} · Stability ${L(t.buckets.stability)}` : 'add monthly expenses to the goal' }
  if (!(t.has > 0)) return { value: '—', note: 'nothing set aside yet' }
  const ep = Math.round((t.needEq / t.has) * 100)
  const nx = goalYears(p, now).find((c, i) => i > 0 && c.eq != null && c.v > 0)
  return { value: `${ep}% equity`, ep, note: `${100 - ep}% debt${nx && nx.eq !== ep ? ` · ${nx.y === now + 1 ? 'next year' : `in ${nx.y}`} ${nx.eq}% equity` : ''}` }
}

/**
 * A goal's page (laptop): Back and its name, its numbers on one strip, what to do now, then tabs: Target today ·
 * Year by year · Buckets (retirement). The phone has the same in GoalsPhone (GoalScreen).
 */
function GoalDetail({ p, ctx, todo, onEdit }) {
  const { mt, navigate, pname } = ctx
  const g = p.goal, gs = goalStatus(p)
  const nAct = useGoalActionCount(p, todo)
  const moreTime = (g0) => navigate(`/goals/classic?edit=${encodeURIComponent(g0.goalId)}`)
  const n = Math.max(1, Number(g.payYears) || 1), y = new Date(g.targetDate).getFullYear()
  const short = p.state === 'short' && p.years > 0
  const [tab, setTab] = useState('today')
  const tg = targetNow(p)
  return (
    <>
      <style>{GOALS_HOME_CSS}</style>
      {/* 1. Back, the goal and its date */}
      <div className="gd-top">
        <button type="button" className="gd-back" onClick={ctx.back}><ArrowLeft size={15} /> Back</button>
        <div className="gd-tt"><b>{icon(g)} {mt(g.goalName)}</b><small>Due {new Date(g.targetDate).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })} · {gs.when}{n > 1 ? ` · paid over ${n} years` : ''}{g.familyMemberName ? ` · ${mt(g.familyMemberName)}` : ''}</small></div>
        <span className={`gd-st ${gs.tone === 'warn' ? 'warn' : ''}`}>{gs.badge}</span>
        {onEdit && <button type="button" className="gd-ed" onClick={onEdit}><Pencil size={13} /> Edit goal</button>}
      </div>
      {/* 2. its numbers on one strip */}
      <GoalsStrip cells={[
        { label: 'Goal amount', value: L(p.target), note: n > 1 ? `over ${n} years from ${y}` : `in ${y}` },
        { label: 'Set aside today', value: L(p.has), note: short ? `of ${L(p.need)} needed` : gs.due ? 'kept for its date' : 'all it needs today', tone: short ? 'warn' : '' },
        { label: 'Status', value: gs.gap[1], note: short ? 'part of Close the gap for all goals' : gs.gapNote, tone: gs.gap[0] },
        { label: 'SIP a month', value: p.sip > 0 ? L(p.sip) : 'None', note: p.sip > 0 ? 'its share of your SIPs' : 'no SIP running' },
        { label: 'Target today', value: tg.value, note: tg.note },
      ]} />
      {/* 3. what to do now: a panel when there is something to do, one green line when not */}
      {nAct > 0
        ? <div className="gp-panel gd-act"><div className="gp-ph"><h2>Action required · {nAct}</h2></div><GoalActionCards p={p} todo={todo} ctx={ctx} onMoreTime={moreTime} /></div>
        : <GoalActionCards p={p} todo={todo} ctx={ctx} onMoreTime={moreTime} />}
      {/* 4. tabs: the target today, the target year by year, and retirement's buckets */}
      <div className="gp-panel gd-body">
        <GoalTabs value={tab} onChange={setTab} options={[['today', 'Target today'], ['years', 'Year by year'], p.isRet && ['buckets', 'Buckets'], ['help', 'How it works']]} />
        {tab === 'today' && <GoalToday p={p} bare />}
        {tab === 'years' && <PlanByYear p={p} bare />}
        {tab === 'help' && <GoalHelp p={p} />}
        {tab === 'buckets' && ((p.years <= 0 || p.bucketMode)
          ? <div className="g2"><Buckets p={p} items={(p.att?.items || []).filter((it) => it.value > 0.5).sort((a, b) => b.value - a.value)} retired={p.years <= 0} mt={mt} pname={pname} /></div>
          : <BucketsPanel p={p} bare />)}
      </div>
    </>
  )
}

/**
 * How it works, for one goal: short questions that open with a tap, in plain words. Which ones show depends on the
 * goal (paid at once, paid over several years, retirement, emergency fund).
 */
export function GoalHelp({ p }) {
  const g = p.goal, ef = g.goalType === 'Emergency Fund', ret = p.isRet, n = Math.max(1, Number(g.payYears) || 1)
  const t = goalToday(p), end = new Date(g.targetDate).getFullYear()
  const ep = t.has > 0 && t.needEq != null ? Math.round((t.needEq / t.has) * 100) : null
  const P = (x) => <p>{x}</p>
  const items = [
    ['Which funds is this goal\'s money in?', P(<>All your goals share the money you picked in <b>Allocate Money for Goals</b>: mutual funds, stocks, FDs and cash{ret ? ', plus EPF / PPF / NPS for retirement' : ''}. No fund belongs to one goal. The app works out how much each goal needs today and checks all the money together, so one set of steps serves every goal.</>)],
    ['What does "On track" mean?', P(<>What is set aside for it today, plus its share of your SIPs, grows to the goal amount by its date at the expected return. <b>₹X short</b> means it won't. Then <b>Close the gap</b> on the Goals page shows one SIP increase or one amount to invest once, for all short goals together, with the portfolios and funds to put it in.</>)],
    !ef && !t.buckets && ['What is the target split?', <>{P(<>How much of its money should be in equity and how much in debt{ep != null ? ` (today ${ep}% equity · ${100 - ep}% debt)` : ''}. A far goal keeps more equity to grow; as the date comes near, a little moves to debt each year, so a market fall can't hurt the money you need soon:</>)}
      {!ret && <GlideTable yearsLeft={p.years} />}
      {ret && P(<>Retirement keeps 85% equity when more than 10 years away, easing to 75% between 10 and 5 years, then moves into its 3 buckets.{t.locked > 1 ? ' EPF / PPF count as debt, so it never holds more equity than the rest of its money.' : ''}</>)}</>],
    ef && ['Why is all of it in debt?', P(<>An emergency can come any day, so this money stays in liquid funds, FDs or savings, never in equity. It is filled first, before every other goal.</>)],
    !ret && !ef && n > 1 && ['How is it paid out over the years?', P(<>One payment a year from {end}, each a little more than the last because fees rise every year. Each year's money is kept safe before it is paid, and later years stay in equity longer. After you pay a year, mark it done in the <b>Withdraw</b> step and the goal carries on with the years left. Paid all at once instead? Change <b>Withdraw</b> in Edit goal.</>)],
    !ret && !ef && n === 1 && ['What happens on the date?', P(<>The Goals page shows <b>Withdraw</b>: which funds hold the goal's money, so you can sell them and use it. By then most of it is already in debt. Paid over a few years (like college fees)? Set <b>Withdraw</b> to "Over N years" in Edit goal, and only each year's part is kept safe.</>)],
    ret && ['How do the 3 buckets work?', P(<>From 5 years before retiring, its money moves into <b>Income</b> (2 years of expenses, liquid funds), <b>Stability</b> (the next 5 years: hybrid and debt funds, FDs, EPF / PPF / NPS) and <b>Growth</b> (equity, for later years). They fill a little each quarter when the market is good. After retiring, monthly income comes from Income; once a year Income is refilled from Stability, and Stability from Growth after good years. In a market fall Growth is left alone to recover.</>)],
    ret && t.locked > 1 && ['Why do EPF and PPF count as debt?', P(<>They earn a fixed rate and can't be sold, so they count as safe money, for retirement only. That is why retirement can't hold more equity than the rest of its money.</>)],
    ['Where do I see which funds to sell or buy?', P(<>On the Goals page, under <b>Action needed</b> (This month): one list for all goals, with the exact funds and units in each portfolio, in the order to do them. It shows only when all goals together are more than 10 points away from their target. Smaller gaps close by themselves with your SIPs, so you don't sell (or pay tax) for nothing.</>)],
    ['What if the market falls?', P(<>Money you need soon is already in debt, so it is safe. Money needed later has years to recover. If the goal ends up short, Close the gap shows what to add.</>)],
    ['What do I need to do?', P(<>Keep your SIPs running, import your latest statements, and open the Goals page now and then. When it says <b>Action needed</b>, do the steps in order. More questions are answered on the Goals page, under <b>How it works</b>.</>)],
  ]
  // two topics side by side on a laptop: this goal, and what to know about the plan
  const mid = items.filter(Boolean)
  const k = mid.findIndex((x) => /Where do I see|What if the market/.test(x[0]))
  return <Faq sections={[{ title: 'This goal', icon: Target, items: mid.slice(0, k > 0 ? k : mid.length) }, k > 0 && { title: 'Good to know', icon: Lightbulb, items: mid.slice(k) }].filter(Boolean)} />
}

/** A folded section: a title row that opens it. */
export function More({ title, sub, children, open: open0 = false }) {
  const [open, setOpen] = useState(open0)
  return (
    <div className="gp-panel gd-more">
      <button type="button" className="gd-mh" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span><b>{title}</b>{sub && <small>{sub}</small>}</span><span className="gd-mc">{open ? 'Hide ▴' : 'Show ▾'}</span>
      </button>
      {open && <div className="gd-mb">{children}</div>}
    </div>
  )
}

/**
 * Today, the same table for every goal: what its money is for and when, how much is set aside for it today, and how
 * much of that should be in equity and in debt.
 *  - a one-time goal: one row; paid over several years: one row a year (the first safest, later ones longer in equity)
 *  - retirement: one row; from 5 years before retiring, its 3 buckets (Income, Stability, Growth)
 *  - the emergency fund: one row, all in debt
 * The last line is what the goal needs today. The money for all goals is checked together (This month, Goals page).
 */
export function GoalToday({ p, bare }) {
  const t = goalToday(p)
  const g = p.goal, end = new Date(g.targetDate).getFullYear(), now = new Date().getFullYear()
  const pc = (x, of) => (of > 0 ? `${Math.round((x / of) * 100)}%` : '')
  const yrs = (x) => (x <= 0 ? 'now' : `in ${(Math.round(x * 2) / 2).toLocaleString('en-IN')} yrs`)
  let rows = [], total = null, sub
  if (g.goalType === 'Emergency Fund') {
    rows = [{ label: 'Emergency fund', when: 'any time', money: t.has, eq: 0 }]
    sub = 'Needed any time, so all of it stays in debt.'
  } else if (t.buckets) {
    const b = t.buckets
    sub = `Retirement ${p.years > 0 ? 'is less than 5 years away' : 'has started'}: its money is kept in 3 buckets.`
    if (b.monthly > 0) {
      rows = [
        { label: 'Income', when: p.years > 0 ? `first 2 years from ${end}` : 'the next 2 years', money: b.income, eq: 0, note: 'liquid funds, cash' },
        { label: 'Stability', when: 'the 5 years after', money: b.stability, mixed: 'hybrid and debt funds, FDs, EPF / PPF / NPS' },
        { label: 'Growth', when: 'later years', money: b.growth, eq: b.growth, note: 'equity funds' },
      ]
      total = { money: t.has, mixed: 'in its 3 buckets' }
    }
  } else if (partsOf(p) > 1) {
    const plan = payPlan(p)
    // each payment's part of today's money: its amount, worth less today the later it is paid (the glide path's weights)
    const r = Number(g.expectedCAGR) > 0 ? Number(g.expectedCAGR) : 0.12
    const w = plan.map((x) => x.amount / Math.pow(1 + r, Math.max(0, x.yearsLeft)))
    const W = w.reduce((a, b) => a + b, 0) || 1
    const money = plan.map((x, k) => (t.has * w[k]) / W)
    const eqRaw = money.map((m, k) => (m * plan[k].equity) / 100)
    const E = eqRaw.reduce((a, b) => a + b, 0)
    rows = plan.map((x, k) => ({ label: `Year ${k + 1} · ${x.y}`, when: `pays ${L(x.amount)} · ${yrs(x.yearsLeft)}`, money: money[k], eq: E > 0 ? (eqRaw[k] * t.needEq) / E : 0 }))
    total = { money: t.has, eq: t.needEq }
    sub = `Paid over ${plan.length} years, so you don't need all of it at once: the first year's fees are kept safest, later years stay longer in equity.`
  } else {
    rows = [{ label: p.isRet ? 'Retirement' : g.goalType === 'Emergency Fund' ? 'Emergency fund' : 'The goal', when: `${p.isRet ? 'from ' : ''}${end} · ${yrs(p.years ?? end - now)}`, money: t.has, eq: t.needEq,
      note: t.locked > 1 ? `incl. EPF / PPF / NPS ${L(t.locked)}` : '' }]
    sub = p.isRet && t.locked > 1
      ? `EPF / PPF / NPS count as debt and can't be sold${t.capped ? `, so ${pc(t.has - t.locked, t.has)} is the most it can hold in equity` : ''}. From 5 years before retiring it moves into 3 buckets (below).`
      : p.isRet ? 'From 5 years before retiring it moves into 3 buckets (below).' : `Its money moves from equity to debt as ${end} comes near.`
  }
  const cell = (r) => r.mixed != null
    ? <span className="tt-m"><b>{r.money != null ? L(r.money) : ''}</b><small>{r.mixed}</small></span>
    : <><span className="tt-a e"><b>{r.eq > 0.5 ? pc(r.eq, r.money) : '0%'}</b><small>{r.eq > 0.5 ? L(r.eq) : ''}{r.note && r.eq > 0.5 && r.money - r.eq <= 0.5 ? ` · ${r.note}` : ''}</small></span>
        <span className="tt-a d"><b>{r.money - r.eq > 0.5 ? pc(r.money - r.eq, r.money) : '0%'}</b><small>{r.money - r.eq > 0.5 ? L(r.money - r.eq) : ''}{r.note && r.money - r.eq > 0.5 ? ` · ${r.note}` : ''}</small></span></>
  const table = rows.length ? (
    <div className="tt-t">
      <span className="tt-hd">For</span><span className="tt-hd tt-sa">Set aside today</span><span className="tt-hd e">Equity target</span><span className="tt-hd d">Debt target</span>
      {rows.map((r, k) => (
        <Fragment key={k}>
          <span className="tt-f"><b>{r.label}</b><small>{r.when}</small><small className="tt-ph">{L(r.money)} set aside</small></span>
          <span className="tt-a tt-sa"><b>{L(r.money)}</b></span>
          {cell(r)}
        </Fragment>
      ))}
      {total && <>
        <span className="tt-f tt-tot"><b>Whole goal</b><small className="tt-ph">{L(total.money)} set aside</small></span>
        <span className="tt-a tt-sa tt-tot"><b>{L(total.money)}</b></span>
        {total.mixed != null ? <span className="tt-m tt-tot"><small>{total.mixed}</small></span>
          : <><span className="tt-a e tt-tot"><b>{pc(total.eq, total.money)}</b><small>{L(total.eq)}</small></span><span className="tt-a d tt-tot"><b>{pc(total.money - total.eq, total.money)}</b><small>{L(total.money - total.eq)}</small></span></>}
      </>}
    </div>
  ) : <p className="gt-n">{t.buckets ? 'Add your monthly expenses to this goal to see its buckets.' : 'Nothing set aside yet.'}</p>
  const foot = 'Only the target is shown for a goal: all goals share one pool of money, so what it holds now is checked for all goals together in This month on the Goals page.'
  if (bare) return <div className="gt"><p className="gd-tn">{sub}</p>{table}<p className="gd-tf">{foot}</p></div>
  return (
    <div className="gp-panel gt">
      <div className="gp-ph"><h2>Target today</h2><span className="gp-hs">{sub}</span></div>
      {table}
      <p className="gd-tf">{foot}</p>
    </div>
  )
}


/** Plan by year: the coming moves of this goal's glide path (one short line each), then the goal year(s). */
/** The year-by-year plan of a goal as plain items: what happens, when, and the equity before → after. */
/**
 * Plan by year for one goal (laptop and phone): every year until its date, how much of its money should be in equity
 * and in debt, and what happens that year. The same numbers as its column in the Goal road.
 */
/**
 * Year by year as a short timeline: today, then only what changes. Years with the same kind of thing (moving a
 * little to debt, nothing to do, building the buckets) share one line, and their chips show each year's target
 * split, so "today 70% · 30%, next year 63% · 37%" reads at a glance. Payments get a line each.
 */
function yearNodes(p, cells, now) {
  const end = new Date(p.goal.targetDate).getFullYear(), lock = lockedShare(p), t0 = goalToday(p)
  const kind = (c, i) => (i === 0 ? 'today' : c.k === 'hold' ? (c.drop >= BIG_MOVE ? 'move' : 'quiet') : c.k)
  const span = (a, b) => (a.y === b.y ? { when: String(a.y), whenSub: a.y === now ? 'this year' : `in ${a.y - now} yr${a.y - now === 1 ? '' : 's'}` }
    : { when: `${a.y}–${String(b.y).slice(2)}`, whenSub: `in ${a.y - now}–${b.y - now} yrs` })
  const chips = (run) => run.filter((c) => c.eq != null).map((c) => ({ y: c.y, e: c.eq }))
  const bk = (b) => (b ? `Income ${L(b.income)} · Stability ${L(b.stability)} · Growth ${L(b.growth)}` : 'add monthly expenses to the goal to see them')
  const firstIncome = cells.find((x) => x.k === 'build' && x.incomeToo)?.y
  const out = []
  for (let i = 0; i < cells.length;) {
    const c = cells[i], k = kind(c, i)
    let j = i + 1
    if (k === 'move' || k === 'quiet' || k === 'build') while (j < cells.length && kind(cells[j], j) === k) j++
    const run = cells.slice(i, j), last = run[run.length - 1]
    if (k === 'today') {
      const n = { when: 'Today', whenSub: String(c.y), tone: 'now' }
      if (c.k === 'ef') Object.assign(n, { title: 'All in debt', sub: 'needed any time, so none of it is in equity' })
      else if (c.k === 'retired') Object.assign(n, { title: `Retired: ${L(c.income)} a month`, sub: 'paid from Income; refill it once a year', tone: 'rt' })
      else if (c.k === 'build') Object.assign(n, { title: `Building the 3 buckets (year ${c.step} of 5)`, sub: `by ${end}: ${bk(c.buckets)}`, tone: 'rt' })
      else if (c.k === 'retire') Object.assign(n, { title: `Retire: ${L(c.income)} a month starts`, sub: bk(c.buckets), tone: 'rt' })
      else if (c.k === 'pay') Object.assign(n, { title: c.due ? `Withdraw ${L(c.pay)}: date reached` : `Pay ${L(c.pay)} this year`, sub: 'the step is in This month', tone: 'pd' })
      else Object.assign(n, { title: <><em className="e">{c.eq}% equity</em> · <em className="d">{100 - c.eq}% debt</em></>,
        sub: c.capped ? `EPF / PPF are debt and can't be sold, so ${100 - Math.round(lock * 100)}% is the most it can hold in equity` : t0.has > 0 ? `${L(t0.needEq)} in equity · ${L(t0.needDebt)} in debt` : '',
        extra: c.payThisYear ? `Pay ${L(c.payThisYear)} this year` : '' })
      out.push(n)
    } else if (k === 'move') {
      const amts = run.map((x) => x.move), lo = Math.min(...amts), hi = Math.max(...amts)
      out.push({ ...span(c, last), tone: 'mv', title: run.length > 1 ? 'Move a little to debt each year' : `Move ${L(c.move)} to debt`,
        sub: run.length > 1 ? `${L(lo)}${hi - lo > 1000 ? ` to ${L(hi)}` : ''} a year, as the date comes near` : `equity ${c.eq + c.drop}% → ${c.eq}%, as the date comes near`, chips: chips(run) })
    } else if (k === 'quiet') {
      const rise = run.some((x) => x.rise > 0), small = run.some((x) => x.drop > 0), capped = run.some((x) => x.capped)
      out.push({ ...span(c, last), tone: 'q', title: 'Nothing to do',
        sub: rise ? `equity rises by itself: your SIPs go to equity funds${capped ? ' while EPF / PPF grow slower' : ''}` : small ? 'small steps: new SIPs even them out' : 'the split stays the same', chips: chips(run) })
    } else if (k === 'build') {
      out.push({ ...span(c, last), tone: 'rt', title: 'Build the 3 buckets',
        sub: `by ${end}: ${bk(c.buckets)}. A little moves from Growth each quarter when the market is good${firstIncome ? `; Income starts filling in ${firstIncome}` : ''}.` })
    } else if (k === 'retire') {
      out.push({ ...span(c, c), tone: 'rt', title: c.income > 0 ? `Retire: ${L(c.income)} a month starts` : 'Retire', sub: `paid from Income; refill it once a year. ${bk(c.buckets)}` })
    } else if (k === 'pay') {
      out.push({ ...span(c, c), tone: 'pd', title: c.due ? `Withdraw ${L(c.pay)}: date reached` : c.of > 1 ? `Pay year ${c.part} of ${c.of}: ${L(c.pay)}` : `Pay ${L(c.pay)}`,
        sub: c.due ? 'the step is in This month' : c.v > 0 && c.eq != null ? <>the rest, {L(c.v)}, stays invested: <em className="e">{c.eq}% equity</em> · <em className="d">{100 - c.eq}% debt</em></> : c.of > 1 ? 'the last payment: the goal is done' : 'the goal is done' })
    } else out.push({ ...span(c, c), tone: 'q', title: '—' })
    i = j
  }
  return out
}

export function PlanByYear({ p, bare }) {
  const now = new Date().getFullYear()
  const cells = goalYears(p, now).filter((c) => c.k !== 'done')
  if (!cells.length) return null
  const nodes = yearNodes(p, cells, now)
  const hint = `What its money should hold each year until ${p.isRet ? 'you retire' : 'its date'}: today first, then only what changes. Each chip is one year's equity · debt.`
  return (
    <div className={bare ? '' : 'gp-panel'}>
      {bare ? <p className="gd-tn">{hint}</p> : <div className="gp-ph"><h2>Year by year</h2><span className="gp-hs">{hint}</span></div>}
      <ol className="yt">
        {nodes.map((n, i) => (
          <li key={i} className={`yt-n ${n.tone || ''}`}>
            <span className="yt-w"><b>{n.when}</b>{n.whenSub && <small>{n.whenSub}</small>}</span>
            <span className="yt-d" aria-hidden="true" />
            <span className="yt-b">
              <b>{n.title}</b>
              {n.sub && <small>{n.sub}</small>}
              {n.extra && <small className="yt-x">{n.extra}</small>}
              {n.chips?.length > 0 && <span className="yt-cs">{n.chips.map((x) => <span key={x.y} className="yt-c"><i>{x.y}</i><em className="e">{x.e}%</em><em className="d">{100 - x.e}%</em></span>)}</span>}
            </span>
          </li>
        ))}
      </ol>
      <p className="pby-foot">Amounts are estimates (the money grows with your SIPs). When a year comes, This month on the Goals page lists the exact funds to move, for all goals together.</p>
    </div>
  )
}

export function StopCard({ r, p }) {
  const eqRow = (a, b) => ['Equity', a != null && a !== b ? `${a}% → ${b}%` : `${b}%`]
  let chip, rows, act = null, why = null
  const yl = r.yl
  if (r.k === 'today') { chip = 'TODAY'; rows = [['Have today', L(p.has)], ['Should have', L(p.need)], ['Gap', <span style={{ color: gapTxt(p)[1] }}>{gapTxt(p)[0]}</span>], eqRow(p.eqNow, p.bucketMode ? null : p.eqTarget)]; act = realSteps(p).length ? `↑ ${realSteps(p).length} step${realSteps(p).length > 1 ? 's' : ''} shown above` : '✓ Nothing to move. Keep SIP.' }
  else if (r.k === 'safer') { chip = 'MAKE SAFER'; rows = [['Expected value', L(r.v)], eqRow(r.eq0, r.eq)]; act = `⇄ Switch about ${L(r.amount)} from equity to safe funds`; why = `Your glide path for ${yl} year${yl > 1 ? 's' : ''} left. Exact units show that year, using that day's NAV.` }
  else if (r.k === 'ease') { chip = 'EASE STARTS'; rows = [['Expected value', L(r.v)], ['Equity', '85% → 75% by 5 yrs left']]; why = 'The target drops about 2 points a year. Money moves only once it adds up to 5 points.' }
  else if (r.k === 'bucket') { chip = 'BUILD BUCKETS'; rows = [['Expected value', L(r.v)], ['Quarters', r.quarters]]; act = r.bucket?.monthly ? `⇄ Each quarter move a little from Growth into Income (${L(r.bucket.income)}) and Stability (${L(r.bucket.stability)})` : '⇄ Each quarter move a little from Growth into Income and Stability'; why = 'A quarter is skipped if growth funds are more than 10% below their high.' }
  else if (r.k === 'goal') { chip = p.isRet ? 'RETIRE' : 'GOAL YEAR'; rows = [['Goal amount', L(p.target)], ['Expected value', L(r.v)]]; act = p.isRet ? (r.bucket?.monthly ? `↓ Start monthly withdrawal of about ${L(r.bucket.monthly)} from Income` : '↓ Start monthly withdrawal from Income') : '↓ Withdraw and use from your safe funds' }
  else { chip = 'EVERY YEAR AFTER'; rows = [['Spend', r.bucket?.monthly ? `about ${L(r.bucket.monthly * 12)} a year` : 'from Income']]; act = '⇄ Refill Income from Stability once a year'; why = 'Refill Stability from Growth only when growth funds are near their high.' }
  return (
    <div className={`gp-rc ${r.k === 'today' ? 'here' : ''} ${r.k === 'goal' ? 'fin' : ''}`}>
      <div className="gp-rh"><span><b>{r.y0 ? `${r.y0}–${r.y}` : r.y}{r.k === 'spend' ? '+' : ''}</b><small>{r.k === 'spend' ? 'retired' : yl > 0 ? `${yl} yr${yl > 1 ? 's' : ''} left` : 'goal year'}</small></span><span className="gp-chip">{chip}</span></div>
      <Grid cells={rows} />
      {act && <div className="gp-act">{act}</div>}
      {why && <p className="gp-why">{why}</p>}
    </div>
  )
}

/* ───────── small pieces ───────── */
const Dot = ({ c, children }) => <span className="gp-dot" style={{ '--c': c }}>{children}</span>
const Grid = ({ cells, six, four }) => <div className={`gp-grid ${six ? 'six' : ''} ${four ? 'four' : ''}`}>{cells.map(([k, v], i) => <div key={i}><span>{k}</span><b>{v}</b></div>)}</div>

/** Vertical road: stops alternate left / right on wide screens, run down the left on phones. */
export function Road({ items }) {
  const ref = useRef(null)
  const [d, setD] = useState({ path: '', w: 0, h: 0, narrow: false })
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return
    const draw = () => {
      const m = el.getBoundingClientRect(), narrow = m.width < 520
      const pts = [...el.querySelectorAll('.gp-stop,.gp-tick')].map((e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2 - m.left, r.top + r.height / 2 - m.top] })
      if (pts.length < 2) return setD({ path: '', w: m.width, h: m.height, narrow })
      let path = `M${pts[0][0]} ${pts[0][1]}`
      for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [c, e] = pts[i], sw = (i % 2 ? -1 : 1) * (narrow ? 7 : 28), my = (b + e) / 2; path += ` C${a + sw} ${my} ${c + sw} ${my} ${c} ${e}` }
      setD({ path, w: m.width, h: m.height, narrow })
    }
    draw()
    const ro = new ResizeObserver(draw); ro.observe(el)
    return () => ro.disconnect()
  }, [items.length])
  let side = 0, last = 'R'
  const sides = items.map((it) => { if (it.side) { last = it.side; return it.side } if (it.small) return last === 'L' ? 'R' : 'L'; last = (side++ % 2) ? 'R' : 'L'; return last })
  return (
    <div className="gp-map" ref={ref}>
      <svg width={d.w} height={d.h}><path d={d.path} stroke="var(--gp-road)" strokeWidth={d.narrow ? 14 : 18} fill="none" strokeLinecap="round" /><path d={d.path} stroke="var(--gp-roadln)" strokeWidth="1.5" strokeDasharray="7 9" fill="none" /></svg>
      {items.map((it, idx) => {
        const s = sides[idx]
        return (
          <div key={it.key} className={`gp-rw ${s} ${it.small ? 'sm' : ''}`}>
            <div className="gp-slot l">{s === 'L' && it.node}</div>
            {it.small && !it.icon ? <div className="gp-tick" /> : <div className="gp-stop" style={{ '--c': it.color || 'var(--border-input)' }}>{it.icon}{it.label && <span className="gp-yl">{it.label}</span>}</div>}
            <div className="gp-slot r">{s === 'R' && it.node}</div>
          </div>
        )
      })}
    </div>
  )
}

export const GP_CSS = `
${SPLIT_CSS}
.gt,.gd-more,.pp-t{--sp-e:#34d399;--sp-d:#60a5fa;--sp-pd:#4ade80}[data-theme="light"] .gt,[data-theme="light"] .gd-more{--sp-e:#059669;--sp-d:#2563eb;--sp-pd:#15803d}
.tt-t{display:grid;grid-template-columns:minmax(0,1.5fr) repeat(3,minmax(0,1fr));border:1px solid var(--border);border-radius:10px;overflow:hidden;--sp-e:#34d399;--sp-d:#60a5fa}
[data-theme="light"] .tt-t{--sp-e:#059669;--sp-d:#2563eb}
.tt-t>span{padding:8px 12px;border-bottom:1px solid var(--border);font-variant-numeric:tabular-nums;min-width:0}
.tt-hd{font-size:11.5px;font-weight:700;color:var(--text-dim);background:var(--bg-inset)}.tt-hd.e{color:var(--sp-e)}.tt-hd.d{color:var(--sp-d)}
.tt-f,.tt-a,.tt-m{display:flex;flex-direction:column}.tt-f b,.tt-a b,.tt-m b{font-size:14px;font-weight:700;color:var(--text-primary);white-space:nowrap}.tt-f b{white-space:normal}
.tt-f small,.tt-a small,.tt-m small{font-size:11px;color:var(--text-dim)}.tt-a.e small{color:var(--sp-e)}.tt-a.d small{color:var(--sp-d)}
.tt-m{grid-column:span 2}.tt-tot{background:var(--bg-inset);border-bottom:0!important}
.tt-ph{display:none}
@media (max-width:640px){.tt-t{grid-template-columns:minmax(0,1.4fr) repeat(2,minmax(0,1fr))}.tt-t>.tt-sa{display:none}.tt-ph{display:block}.tt-m{grid-column:span 2}
  .tt-t>span{padding:8px 9px}.tt-f b,.tt-a b,.tt-m b{font-size:13px}.tt-hd{font-size:10.5px}}
.pp-t{display:grid;grid-template-columns:minmax(0,1.3fr) repeat(4,minmax(0,1fr));border:1px solid var(--border);border-radius:10px;overflow:hidden}
.pp-t>span{padding:9px 14px;border-bottom:1px solid var(--border);font-variant-numeric:tabular-nums;min-width:0}.pp-t>span:nth-last-child(-n+5){border-bottom:0;background:var(--bg-inset)}
.pp-hd{font-size:11.5px;font-weight:700;color:var(--text-dim);background:var(--bg-inset)}.pp-hd.e{color:var(--sp-e)}.pp-hd.d{color:var(--sp-d)}
.pp-y,.pp-a{display:flex;flex-direction:column}.pp-y b,.pp-a b{font-size:14px;font-weight:700;color:var(--text-primary)}.pp-y small,.pp-a small{font-size:11px;color:var(--text-dim)}
.pp-a.e small{color:var(--sp-e)}.pp-a.d small{color:var(--sp-d)}.pp-a b{white-space:nowrap}.pp-pay{display:none}
@media (max-width:640px){.pp-t{grid-template-columns:minmax(0,1.35fr) repeat(3,minmax(0,1fr))}.pp-amt{display:none}.pp-pay{display:block}.pp-t>span{padding:8px 7px}.pp-y b,.pp-a b{font-size:12.5px}.pp-hd{font-size:10.5px}}
.gt-b{grid-template-columns:96px 170px minmax(0,1fr)}.gt-hd{color:var(--text-dim)}.gt-k{font-size:12px;color:var(--text-muted)}
.pby-b{display:flex;flex-direction:column;gap:1px}.pby-b b{font-size:12px;font-weight:700;color:var(--text-muted)}.pby-b small{font-size:11.5px;color:var(--text-muted);font-variant-numeric:tabular-nums}
.gt-t{display:grid;grid-template-columns:96px minmax(0,1fr) minmax(0,1fr);border:1px solid var(--border);border-radius:10px;overflow:hidden}
.gt-t>span{padding:9px 14px;border-bottom:1px solid var(--border);font-variant-numeric:tabular-nums}.gt-t>span:nth-last-child(-n+3){border-bottom:0}
.gt-hd{font-size:12px;font-weight:700;background:var(--bg-inset)}.gt-t>span:first-child{background:var(--bg-inset)}.gt-hd.e{color:var(--sp-e)}.gt-hd.d{color:var(--sp-d)}
.gt-l{font-size:12.5px;font-weight:600;color:var(--text-muted)}
.gt-v{display:flex;align-items:baseline;gap:8px}.gt-v b{font-size:15px;font-weight:700;color:var(--text-primary)}.gt-v small{font-size:12.5px;font-weight:600}.gt-v.e small{color:var(--sp-e)}.gt-v.d small{color:var(--sp-d)}
.gt-n{margin:10px 2px 0;font-size:12.5px;line-height:1.5;color:var(--text-muted)}.gt-n b{color:var(--text-primary);font-weight:600}
.gt-n.ok b{color:var(--sp-pd)}.gt-n.mv b{color:#f59e0b}.gt-n.pd b{color:var(--sp-pd)}.gt-lk{color:var(--text-dim)}
.gd-more{padding:0}.gd-mh{display:flex;width:100%;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border:0;background:none;text-align:left;font:inherit;cursor:pointer}
.gd-mh>span:first-child{display:flex;flex-direction:column;gap:2px}.gd-mh b{font-size:15px;font-weight:700;color:var(--text-primary)}.gd-mh small{font-size:12.5px;color:var(--text-muted)}
.gd-mc{flex:none;font-size:12.5px;font-weight:600;color:var(--sp-e)}.gd-mb{padding:0 18px 16px}
.pby{display:flex;flex-direction:column;border:1px solid var(--border);border-radius:10px;overflow:hidden}
.pby-h,.pby-r{display:grid;grid-template-columns:74px 178px minmax(0,1fr);gap:14px;align-items:start}
.pby-h{padding:7px 12px;font-size:11.5px;font-weight:600;color:var(--text-dim);background:var(--bg-inset);border-bottom:1px solid var(--border)}
.pby-r{padding:10px 12px;border-bottom:1px solid var(--border)}.pby-r:last-child{border-bottom:0}
.pby-r.now{background:var(--bg-inset)}.pby-r.mv{background:rgba(245,158,11,.08)}
.pby-y{display:flex;flex-direction:column}.pby-y b{font-size:14px;color:var(--text-primary);font-variant-numeric:tabular-nums}.pby-y small{font-size:11px;color:var(--text-dim)}
.pby-w{display:flex;flex-direction:column;gap:2px;min-width:0}.pby-w b{font-size:13.5px;font-weight:600;color:var(--text-primary)}.pby-w small{font-size:12px;color:var(--text-muted);line-height:1.45}
.pby-r.mv .pby-w b{color:#f59e0b}.pby-r.pd .pby-w b{color:var(--sp-pd)}.pby-r.rt .pby-w b{color:#2dd4bf}.pby-r.q .pby-w b{color:var(--text-dim);font-weight:500}
.pby-0{font-size:11.5px;color:var(--text-dim)}.pby-tot{display:flex;flex-direction:column;gap:3px}.pby-tot>b{font-size:13px;font-weight:700;color:var(--text-primary);font-variant-numeric:tabular-nums}
.pby-foot{margin:8px 2px 0;font-size:11.5px;color:var(--text-dim)}
@media (max-width:640px){.pby-h{display:none}.pby-r{grid-template-columns:56px minmax(0,1fr);gap:6px 10px;padding:10px}.pby-m,.pby-w{grid-column:2}}

.gd-head{display:flex;align-items:center;gap:12px}
.gd-panel{padding:14px 20px 20px}
.gd-ed{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:8px;border:1px solid var(--border);background:var(--bg-card);font:inherit;font-size:12.5px;font-weight:600;color:#5fe0bd;cursor:pointer}.gd-ed:hover{border-color:#5fe0bd}
.gd-tp{padding-top:4px}
.gd-tabs{display:flex;gap:2px;margin:0 -8px 12px;padding:0 4px;border-bottom:1px solid var(--border);overflow-x:auto;scrollbar-width:none}
.gd-tabs::-webkit-scrollbar{display:none}
.gd-tabs button{position:relative;display:inline-flex;align-items:center;gap:6px;flex:none;height:44px;padding:0 12px;border:0;background:none;font:inherit;font-size:14px;font-weight:500;color:var(--text-muted);cursor:pointer;white-space:nowrap}
.gd-tabs button:hover{color:var(--text-primary)}
.gd-tabs button[aria-selected="true"]{color:var(--text-primary);font-weight:600}
.gd-tabs button[aria-selected="true"]::after{content:"";position:absolute;left:12px;right:12px;bottom:-1px;height:2.5px;border-radius:2px;background:#00b386}
.gd-tabs i{padding:1px 7px;border-radius:999px;font-style:normal;font-size:11.5px;font-weight:600;color:var(--text-secondary);background:var(--bg-inset)}
.gd-tabs button[aria-selected="true"] i{color:#00b386;background:color-mix(in srgb,#00b386 16%,transparent)}
.gd-tabs i.warn,.gd-tabs button[aria-selected="true"] i.warn{color:#f59e0b;background:color-mix(in srgb,#f59e0b 16%,transparent)}
.gd-tabs button.t-warn{color:#f59e0b;font-weight:600}.gd-tabs button.t-warn[aria-selected="true"]::after{background:#f59e0b}
.gd-tabs button:focus-visible{outline:2px solid #00b386;outline-offset:-3px;border-radius:8px}
@media (max-width:640px){.gd-tabs button{padding:0 9px;font-size:13.5px}.gd-tabs button[aria-selected="true"]::after{left:9px;right:9px}}
.gd-tn{margin:0 0 10px;font-size:12.5px;line-height:1.45;color:var(--text-muted)}
.gd-tf{margin:8px 2px 0;font-size:11.5px;line-height:1.45;color:var(--text-dim)}
.gh{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;align-items:start}
@media (min-width:900px){.gh{grid-template-columns:repeat(2,minmax(0,1fr))}}
.gh-sec{border:1px solid var(--border);border-radius:12px;overflow:hidden;background:var(--bg-card)}
.gh-q+.gh-q{border-top:1px solid var(--border)}
.gh-q summary{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:13px 16px;cursor:pointer;list-style:none;font-size:15px;font-weight:600;line-height:1.35;color:var(--text-primary)}
.gh-q summary::-webkit-details-marker{display:none}.gh-q summary:hover{background:var(--bg-hover)}
.gh-q summary:focus-visible{outline:2px solid #00b386;outline-offset:-2px}
.gh-q summary i{flex:none;font-style:normal;font-size:18px;line-height:1;color:var(--text-dim);transition:transform .15s}.gh-q[open] summary i{transform:rotate(45deg)}
.gh-s{display:flex;align-items:center;gap:9px;padding:11px 16px;font-size:13.5px;font-weight:700;color:var(--text-primary);background:var(--bg-inset);border-bottom:1px solid var(--border)}
.gh-s svg{flex:none;color:#00b386}
.gh-a{display:flex;flex-direction:column;gap:8px;padding:0 16px 15px}
.gh-a p{margin:0;font-size:14.5px;line-height:1.65;color:var(--text-secondary,var(--text-muted))}.gh-a p b{color:var(--text-primary);font-weight:600}
.gh-a .gsum-r{font-size:13.5px}
@media (max-width:640px){.gh-q summary{font-size:14.5px;padding:12px 14px}.gh-a{padding:0 14px 13px}.gh-a p{font-size:14px}}
.yt{list-style:none;margin:0;padding:0;--sp-e:#34d399;--sp-d:#60a5fa;--sp-pd:#4ade80}
[data-theme="light"] .yt{--sp-e:#059669;--sp-d:#2563eb;--sp-pd:#15803d}
.yt-n{position:relative;display:grid;grid-template-columns:86px 22px minmax(0,1fr);gap:0 6px;padding:0 0 14px}
.yt-n:last-child{padding-bottom:2px}
.yt-n:not(:last-child)::before{content:"";position:absolute;left:calc(86px + 6px + 10px);top:16px;bottom:-2px;width:2px;border-radius:1px;background:var(--border)}
.yt-w{display:flex;flex-direction:column;padding-top:1px}.yt-w b{font-size:13.5px;font-weight:700;color:var(--text-primary);font-variant-numeric:tabular-nums}.yt-w small{font-size:11px;color:var(--text-dim)}
.yt-d{position:relative;z-index:1;width:12px;height:12px;margin:4px auto 0;border-radius:50%;border:2px solid var(--text-dim);background:var(--bg-card)}
.yt-n.now .yt-d{border-color:var(--text-primary);background:var(--text-primary)}.yt-n.mv .yt-d{border-color:#f59e0b;background:#f59e0b}
.yt-n.pd .yt-d{border-color:var(--sp-pd);background:var(--sp-pd)}.yt-n.rt .yt-d{border-color:#2dd4bf;background:#2dd4bf}
.yt-b{display:flex;flex-direction:column;gap:2px;min-width:0}
.yt-b>b{font-size:14px;font-weight:600;color:var(--text-primary)}.yt-b>small{font-size:12px;line-height:1.45;color:var(--text-muted)}
.yt-n.q .yt-b>b{color:var(--text-muted);font-weight:500}.yt-n.mv .yt-b>b{color:#f59e0b}.yt-n.pd .yt-b>b{color:var(--sp-pd)}.yt-n.rt .yt-b>b{color:#2dd4bf}
.yt-b em{font-style:normal;font-weight:600}.yt-b em.e{color:var(--sp-e)}.yt-b em.d{color:var(--sp-d)}.yt-x{color:var(--sp-pd)!important;font-weight:600}
.yt-cs{display:flex;flex-wrap:wrap;gap:5px;margin-top:5px}
.yt-c{display:inline-flex;align-items:baseline;gap:6px;padding:3px 8px;border-radius:7px;border:1px solid var(--border);background:var(--bg-inset);font-size:11.5px;font-variant-numeric:tabular-nums;white-space:nowrap}
.yt-c i{font-style:normal;font-weight:600;color:var(--text-muted)}.yt-c em{font-style:normal;font-weight:700}.yt-c em.e{color:var(--sp-e)}.yt-c em.d{color:var(--sp-d)}
@media (max-width:640px){.yt-n{grid-template-columns:64px 18px minmax(0,1fr);gap:0 4px}.yt-n:not(:last-child)::before{left:calc(64px + 4px + 8px)}.yt-w b{font-size:12.5px}}
.gd-top{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.gd-back{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 12px;border-radius:9px;border:1px solid var(--border);background:var(--bg-card);font:inherit;font-size:13px;font-weight:600;color:var(--text-primary);cursor:pointer;flex:none}
.gd-back:hover{border-color:#00b386}.gd-back:focus-visible{outline:2px solid #00b386;outline-offset:2px}
.gd-tt{min-width:0;flex:1}.gd-tt b{display:block;font-size:18px;font-weight:700;line-height:1.25;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gd-tt small{display:block;margin-top:1px;font-size:12.5px;color:var(--text-muted)}
.gp-panel.gd-body{padding:0 18px 16px}.gd-body .gd-tabs{margin:0 -18px 12px;padding:0 10px}
.gp-panel.gd-act{padding:14px 18px}
.gd-ic{width:44px;height:44px;flex:none;display:grid;place-items:center;font-size:22px;border-radius:12px;background:var(--bg-card);border:1px solid var(--border)}
.gd-nm{min-width:0;flex:1}.gd-nm h2{margin:0;font-size:19px;font-weight:700;line-height:1.25;color:var(--text-primary)}
.gd-nm small{display:block;margin-top:2px;font-size:12.5px;color:var(--text-muted)}
.gd-st{flex:none;padding:4px 10px;border-radius:99px;font-size:12px;font-weight:600;color:#34d399;background:color-mix(in srgb,#34d399 14%,transparent)}
.gd-st.warn{color:#fbbf24;background:color-mix(in srgb,#fbbf24 14%,transparent)}
.pt{container-type:inline-size}
.pt-h,.pt-r{display:grid;grid-template-columns:86px 150px minmax(0,1fr) 108px;gap:14px;align-items:center;padding:10px 6px}
.pt-h{padding-top:0;font-size:11.5px;font-weight:600;color:var(--text-dim);border-bottom:1px solid var(--border)}.pt-h span:last-child{text-align:right}
.pt-r+.pt-r{border-top:1px solid var(--border)}.pt-r.now{background:color-mix(in srgb,var(--text-primary) 4%,transparent);border-radius:8px}
.pt-y b{display:block;font-size:14px;font-weight:700;color:var(--text-primary);font-variant-numeric:tabular-nums}.pt-y small{font-size:11.5px;color:var(--text-dim)}
.pt-m{display:flex;flex-direction:column;gap:5px;font-size:12.5px;color:var(--text-muted);font-variant-numeric:tabular-nums}.pt-m b{font-weight:600;color:var(--text-primary)}.pt-m small{font-size:11.5px;color:var(--text-dim)}
.pt-bar{display:flex;width:100%;max-width:120px;height:5px;border-radius:3px;overflow:hidden;background:color-mix(in srgb,#38bdf8 70%,transparent)}.pt-bar i{display:block;height:100%;background:#34d399}
.pt-w{min-width:0}.pt-w b{display:block;font-size:13.5px;font-weight:600;line-height:1.35}.pt-w small{display:block;margin-top:1px;font-size:12px;line-height:1.4;color:var(--text-muted)}
.pt-a{text-align:right;font-size:13.5px;font-weight:600;color:var(--text-primary);font-variant-numeric:tabular-nums;white-space:nowrap}
@container (max-width:560px){.pt-h{display:none}.pt-r{grid-template-columns:58px minmax(0,1fr) auto;grid-template-areas:'y w a' 'y m m';gap:5px 10px;padding:10px 4px}
 .pt-y{grid-area:y;align-self:start}.pt-w{grid-area:w}.pt-a{grid-area:a;align-self:start}.pt-m{grid-area:m;flex-direction:row;align-items:center;gap:10px}.pt-bar{max-width:90px}}
.it{container-type:inline-size}
.it-h,.it-r{display:grid;grid-template-columns:minmax(0,2.6fr) 64px minmax(0,1.3fr) minmax(0,1fr) minmax(0,1.1fr);gap:12px;align-items:center;padding:9px 6px}
.it-h{padding-top:0;font-size:11.5px;font-weight:600;color:var(--text-dim);border-bottom:1px solid var(--border)}.it-h span:not(:first-child){text-align:right}
.it-r+.it-r{border-top:1px solid var(--border)}
.it-n{display:flex;align-items:center;gap:10px;min-width:0}.it-n>span:last-child{min-width:0}
.it-n b{display:block;font-size:13.5px;font-weight:600;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.it-n small{display:block;font-size:12px;color:var(--text-dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.it-i{width:28px;height:28px;flex:none;display:grid;place-items:center;border-radius:8px}.it-i.g{color:#34d399;background:color-mix(in srgb,#34d399 14%,transparent)}.it-i.s{color:#38bdf8;background:color-mix(in srgb,#38bdf8 14%,transparent)}
.it-c{text-align:right;font-size:13px;color:var(--text-secondary);font-variant-numeric:tabular-nums;white-space:nowrap}.it-c b{display:block;font-size:13.5px;font-weight:600;color:var(--text-primary)}.it-c small{display:block;font-size:11.5px}
.it-u,.it-s{color:var(--text-muted)}
@container (max-width:620px){.it-h{display:none}.it-r{grid-template-columns:minmax(0,1fr) auto;gap:2px 10px}.it-r>.it-c:nth-child(2),.it-r>.it-u{display:none}.it-r>.it-s{grid-column:2;font-size:11.5px}}

.gp{--gp-road:color-mix(in srgb,var(--text-muted) 22%,transparent);--gp-roadln:color-mix(in srgb,var(--text-primary) 40%,transparent);--gp-in:var(--bg-inset)}
.gp>*+*{margin-top:16px}.gp a{cursor:pointer}.gp-link{color:#5fe0bd;font-weight:600}
.gp-bar{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}
.gp-bar h1{font-size:22px;font-weight:800;color:var(--text-primary);margin:0}.gp-bar p{font-size:12.5px;color:var(--text-muted);margin:3px 0 0}
.gp-back{font-size:14px;color:#5fe0bd}
.gp-acts{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}.gp-btn.gp-btn-p{background:var(--accent-green);color:var(--bg-card);border-color:transparent}
.gp-beta{font-size:11px;font-weight:700;color:var(--accent-green);border:1px solid color-mix(in srgb,var(--accent-green) 40%,transparent);border-radius:99px;padding:4px 10px;white-space:nowrap}
.gp-panel{background:var(--bg-card);border:1px solid var(--border);border-radius:18px;padding:20px 22px;box-shadow:var(--shadow-card)}
.gp-panel h2{font-size:16.5px;font-weight:700;color:var(--text-primary);margin:0}
.gp-ph{margin-bottom:12px}.gp-hs{display:block;font-size:12.5px;color:var(--text-muted);margin-top:3px}
.gp-sum{display:grid;grid-template-columns:repeat(4,1fr);padding:16px 22px}
.gp-sum div+div{border-left:1px solid var(--border);padding-left:18px}.gp-sum span{display:block;font-size:12px;color:var(--text-muted)}.gp-sum b{display:block;font-size:21px;color:var(--text-primary);margin-top:3px}
.gp-thd,.gp-row{display:grid;grid-template-columns:28px 82px minmax(0,1fr) 22px minmax(0,1fr) 170px;gap:12px;align-items:center}
.gp-thd{font-size:10.5px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--text-muted);padding:0 14px 6px}
.gp-grp{border:1px solid var(--border);border-radius:14px;background:var(--bg-inset);margin-top:10px;overflow:hidden}
.gp-gh{display:flex;align-items:center;gap:10px;padding:11px 14px;border-bottom:1px solid var(--border);cursor:pointer;font-size:14px;color:var(--text-primary)}
.gp-gh .gp-go{margin-left:auto;font-size:12px;color:var(--accent-green);font-weight:600}
.gp-dot{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;font-weight:600;color:var(--text-muted);white-space:nowrap}.gp-dot:before{content:"";width:7px;height:7px;border-radius:50%;background:var(--c)}
.gp-row{padding:12px 14px}.gp-row+.gp-row{border-top:1px solid var(--border)}
.gp-num{font-size:12px;font-weight:700;color:var(--text-muted)}
.gp-k{font-size:11.5px;font-weight:700;color:var(--text-secondary);border:1px solid var(--border-input);border-radius:6px;padding:3px 8px;text-align:center;white-space:nowrap}
.gp-cell b{display:block;font-size:13.5px;font-weight:600;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gp-cell span{display:block;font-size:12px;color:var(--text-muted);margin-top:2px}
.gp-ar{color:var(--text-muted);text-align:center}
.gp-am{text-align:right}.gp-am b{display:block;font-size:15px;font-weight:700;color:var(--text-primary);font-variant-numeric:tabular-nums}.gp-am span{display:block;font-size:11px;color:var(--text-muted);margin-top:2px;line-height:1.4}
.gp-mflow{display:none}
.gp-foot{font-size:11.5px;color:var(--text-muted);margin:10px 4px 0}
.gp-ok{font-size:14px;color:var(--text-secondary);padding:12px 14px;border:1px solid color-mix(in srgb,#22c55e 30%,transparent);background:color-mix(in srgb,#22c55e 7%,transparent);border-radius:12px}
.gp-btn{margin-top:12px;font-size:13px;font-weight:600;color:var(--accent-green);background:none;border:1px solid color-mix(in srgb,var(--accent-green) 40%,transparent);border-radius:10px;padding:8px 12px;cursor:pointer}
.gp-pf{display:flex;justify-content:space-between;gap:12px;padding:12px 14px}.gp-pf+.gp-pf{border-top:1px solid var(--border)}
.gp-pf b{display:block;font-size:14px;color:var(--text-primary)}.gp-pf span{display:block;font-size:12px;color:var(--text-muted);margin-top:2px}
.gp-pfv{text-align:right}.gp-pfv small{font-size:11px;color:var(--text-muted);font-weight:500}
/* road */
.gp-map{position:relative}.gp-map svg{position:absolute;inset:0;pointer-events:none;overflow:visible}
.gp-rw{display:grid;grid-template-columns:1fr 84px 1fr;align-items:center;min-height:140px;position:relative}.gp-rw.sm{min-height:50px}
.gp-slot{display:flex}.gp-rw.L .gp-slot.l{justify-content:flex-end}
.gp-stop{grid-column:2;justify-self:center;width:42px;height:42px;border-radius:50%;background:var(--bg-card);border:2px solid color-mix(in srgb,var(--c) 70%,transparent);display:flex;align-items:center;justify-content:center;font-size:17px;position:relative;z-index:2;box-shadow:0 0 0 6px var(--bg-card)}
.gp-yl{position:absolute;top:48px;font-size:12px;font-weight:700;color:var(--text-secondary)}
.gp-tick{grid-column:2;justify-self:center;width:10px;height:10px;border-radius:50%;background:var(--border-input);box-shadow:0 0 0 4px var(--bg-card);position:relative;z-index:2}
.gp-se{font-size:12px;color:var(--text-muted)}.gp-se b{display:block;font-size:14px;color:var(--text-primary)}
.gp-qs{font-size:12px;color:var(--text-muted);max-width:330px}.gp-rw.L .gp-qs{text-align:right}
.gp-vc,.gp-rc{width:100%;max-width:390px;background:var(--bg-inset);border:1px solid var(--border);border-radius:16px;padding:14px 16px;position:relative;z-index:2}
.gp-vc{cursor:pointer}.gp-vc:hover{border-color:color-mix(in srgb,var(--accent-green) 40%,transparent)}
.gp-vc:before,.gp-rc:before{content:"";position:absolute;top:50%;height:1.5px;width:24px;background:var(--border-input)}
.gp-rw.L .gp-vc:before,.gp-rw.L .gp-rc:before{right:-25px}.gp-rw.R .gp-vc:before,.gp-rw.R .gp-rc:before{left:-25px}
.gp-vh{display:flex;align-items:center;gap:10px}.gp-vh>div{flex:1;min-width:0}.gp-vh b{display:block;font-size:15px;color:var(--text-primary)}.gp-vh>div span{font-size:12px;color:var(--text-muted)}
.gp-hero b{font-size:20px}
.gp-em{width:36px;height:36px;border-radius:11px;background:var(--bg-card);border:1px solid var(--border);display:flex;align-items:center;justify-content:center;font-size:17px;flex-shrink:0}
.gp-grid{display:grid;grid-template-columns:1fr 1fr;margin-top:12px;border:1px solid var(--border);border-radius:12px;overflow:hidden;background:var(--bg-card)}
.gp-grid div{padding:9px 12px}.gp-grid div:nth-child(odd){border-right:1px solid var(--border)}.gp-grid div:nth-child(n+3){border-top:1px solid var(--border)}
.gp-grid div:last-child:nth-child(odd){grid-column:1/-1;border-right:0}
.gp-grid>div>span{display:block;font-size:11px;color:var(--text-muted)}.gp-grid b{display:block;font-size:15px;margin-top:2px;color:var(--text-primary);font-variant-numeric:tabular-nums;white-space:nowrap}.gp-grid b small{font-size:11px;color:var(--text-muted);font-weight:500}
.gp-grid.six{grid-template-columns:repeat(6,1fr);background:var(--bg-inset)}.gp-grid.six div{border-top:0!important;border-right:0;border-left:1px solid var(--border)}.gp-grid.six div:first-child{border-left:0}
.gp-need{display:flex;align-items:stretch;gap:10px;margin-top:10px}.gp-need>em{align-self:center;font-style:normal;font-size:11px;font-weight:700;color:var(--text-muted)}
.gp-nb{flex:1;min-width:0;border-radius:12px;padding:10px 12px;text-align:center;display:flex;flex-direction:column;gap:2px;border:1px solid}
.gp-nb span{font-size:11px;font-weight:600}.gp-nb b{font-size:17px;color:var(--text-primary)}.gp-nb small{font-size:10.5px;color:var(--text-muted)}
.gp-nb.sip{background:color-mix(in srgb,#10b981 10%,transparent);border-color:color-mix(in srgb,#10b981 35%,transparent)}.gp-nb.sip span{color:var(--accent-green)}
.gp-nb.lump{background:color-mix(in srgb,#f59e0b 9%,transparent);border-color:color-mix(in srgb,#f59e0b 35%,transparent)}.gp-nb.lump span{color:var(--accent-amber)}
.gp-ring{position:relative;flex-shrink:0;display:inline-block}.gp-ring>svg{position:absolute;inset:0}.gp-ring>span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:var(--text-primary)}
.gp-pct{color:var(--text-primary);font-weight:600}
.gp-mix{display:flex;flex-wrap:wrap;align-items:center;gap:4px 14px;margin-top:10px;font-size:12px;color:var(--text-secondary,var(--text-muted))}.gp-mix i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px}.gp-mix-t{margin-left:auto;color:var(--text-muted)}
.gp-lbl{display:block;font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--text-muted)}
.gp-nw{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}.gp-nwv{display:block;font-size:26px;margin-top:4px;color:var(--text-primary)}
.gp-pby>div{display:grid;grid-template-columns:90px 90px 90px 1fr;gap:10px;align-items:center;padding:9px 4px;border-top:1px solid var(--border-light);font-size:13px}.gp-pby>div:first-child{border-top:0}.gp-pby b{color:var(--text-primary)}.gp-pby small{color:var(--text-dim);font-size:12px}.gp-pby em{font-style:normal;color:var(--accent-green);font-variant-numeric:tabular-nums}.gp-pby span{color:var(--text-secondary)}@media(max-width:640px){.gp-pby>div{grid-template-columns:48px 1fr auto}.gp-pby em{white-space:nowrap}.gp-pby span{grid-column:1/-1}}\n.gp-nws{display:flex;gap:28px;flex-wrap:wrap}.gp-nws>div{max-width:280px}.gp-nws span{display:block;font-size:13px;color:var(--text-muted)}.gp-nws i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px}.gp-nws b{display:block;font-size:15px;margin-top:3px;color:var(--text-primary)}.gp-nws small{font-size:11px;opacity:.8}
.gp-tiles{display:grid;grid-template-columns:repeat(4,1fr) 2fr;gap:12px;margin-bottom:16px}
.gp-tile{border:1px solid var(--border);background:var(--bg-card);border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:4px;min-width:0}.gp-tile b{font-size:17px;color:var(--text-primary);font-variant-numeric:tabular-nums}.gp-tile small{font-size:12px;color:var(--text-muted)}
.gp-tile-or{flex-direction:row;align-items:center;justify-content:space-between}.gp-tile-or>div{display:flex;flex-direction:column;gap:4px}.gp-tile-or>em{font-style:normal;font-size:12px;font-weight:700;color:var(--text-muted)}
@media(max-width:900px){.gp-tiles{grid-template-columns:1fr 1fr}.gp-tile-or{grid-column:1/-1}}
.gp-bks{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px}.gp-bk{border-radius:12px;padding:12px 14px;border:1px solid;display:flex;flex-direction:column;align-items:center;text-align:center;gap:3px}.gp-jar{margin-bottom:6px}.gp-bk span{font-size:12px;font-weight:700}.gp-bk b{font-size:17px;color:var(--text-primary)}.gp-bk small{font-size:11px;color:var(--text-muted)}
.gp-bk.inc{background:color-mix(in srgb,#38bdf8 9%,transparent);border-color:color-mix(in srgb,#38bdf8 35%,transparent)}.gp-bk.inc span{color:var(--accent-green)}
.gp-bk.stb{background:color-mix(in srgb,#f59e0b 9%,transparent);border-color:color-mix(in srgb,#f59e0b 35%,transparent)}.gp-bk.stb span{color:var(--accent-amber)}
.gp-bk.grw{background:color-mix(in srgb,#10b981 10%,transparent);border-color:color-mix(in srgb,#10b981 35%,transparent)}.gp-bk.grw span{color:var(--accent-green)}
@media(max-width:640px){.gp-bks{gap:6px}.gp-bk{padding:10px 6px}.gp-bk b{font-size:14px}}
.gp-btn-s{margin-top:0;padding:5px 10px;font-size:12px}
.gp-split{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px 14px;padding:2px 0 4px 64px;font-size:12px;color:var(--text-muted)}.gp-split b{color:var(--text-primary)}
@media(max-width:640px){.gp-split{padding-left:8px;flex-direction:column}}
.gp-acts2{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.gp-need-ok{margin-top:10px;font-size:12px;font-weight:600;color:var(--accent-green)}

.gp-vf{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:10px;font-size:12px;color:var(--text-muted)}
.gp-rc.here{border-color:color-mix(in srgb,var(--accent-green) 45%,transparent)}.gp-rc.fin{border-color:color-mix(in srgb,#22c55e 40%,transparent)}
.gp-rh{display:flex;justify-content:space-between;align-items:flex-start}.gp-rh b{display:block;font-size:17px;color:var(--text-primary)}.gp-rh small{font-size:11.5px;color:var(--text-muted)}
.gp-chip{font-size:10.5px;font-weight:800;letter-spacing:.8px;color:var(--accent-green);border:1px solid color-mix(in srgb,var(--accent-green) 35%,transparent);border-radius:6px;padding:3px 8px}
.gp-act{margin-top:10px;font-size:13px;color:var(--text-secondary);padding:9px 12px;border:1px solid var(--border);border-radius:10px;background:var(--bg-card)}
.gp-why{font-size:12px;color:var(--text-muted);margin:8px 0 0}
.gp-fr{display:grid;grid-template-columns:34px 1fr auto;gap:10px;align-items:center;padding:11px 14px}.gp-fr+.gp-fr{border-top:1px solid var(--border)}
.gp-fd{width:8px;height:8px;border-radius:50%}
.gp-fi{width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center}.gp-fi.g{background:rgba(52,211,153,.14);color:#34d399}.gp-fi.s{background:rgba(56,189,248,.14);color:#38bdf8}
.gp-fv small.gp-fp{color:var(--accent-green)}
.gp-gs{margin-top:10px}.gp-gs-bar{height:6px;border-radius:6px;background:rgba(56,189,248,.7);overflow:hidden}.gp-gs-bar i{display:block;height:100%;background:#34d399}
.gp-gs-l{display:flex;justify-content:space-between;margin-top:6px;font-size:12px;color:var(--text-muted)}.gp-gs-l b.g{color:#34d399}.gp-gs-l b.s{color:#38bdf8}
.gp-next{margin-top:12px;width:100%;display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:12px;background:#2a2413;border:1px solid rgba(251,191,36,.4);text-align:left;cursor:pointer;font-size:13px;color:var(--text-primary)}
.gp-next:hover{background:#352d17}.gp-next-i{color:#fcd34d}.gp-next-t{flex:1;min-width:0}.gp-next-t i{font-style:normal;color:var(--text-muted)}.gp-next-b{white-space:nowrap;font-weight:600;color:#fcd34d}[data-theme="light"] .gp-next{background:#fff6df}[data-theme="light"] .gp-next-i,[data-theme="light"] .gp-next-b{color:#92400e}
.gp-fn b{display:block;font-size:14px;color:var(--text-primary);font-weight:600}.gp-fn small{display:block;font-size:11.5px;color:var(--text-muted);margin-top:2px}
.gp-fv{text-align:right}.gp-fv b{display:block;font-size:14.5px;color:var(--text-primary)}.gp-fv small{display:block;font-size:11.5px;color:var(--text-muted);margin-top:2px;white-space:nowrap}
.gp-note{font-size:11.5px;color:var(--text-muted);text-align:center}
@media(max-width:860px){.gp-grid.six{grid-template-columns:repeat(3,1fr)}.gp-grid.six div:nth-child(4){border-left:0}.gp-grid.six div:nth-child(n+4){border-top:1px solid var(--border)!important}}
@media(max-width:760px){
 .gp-thd{display:none}.gp-row{grid-template-columns:22px 1fr auto;gap:8px 10px;align-items:start;padding:12px}
 .gp-row>.gp-cell,.gp-row>.gp-ar{display:none}.gp-row .gp-k{grid-column:2;justify-self:start}.gp-row .gp-am{grid-column:3;grid-row:1}
 .gp-mflow{display:flex;flex-direction:column;grid-column:2/4;background:var(--bg-card);border:1px solid var(--border);border-radius:10px;padding:8px 10px}.gp-mflow .gp-cell b{white-space:normal}.gp-ar2{color:var(--text-muted);font-size:13px;padding:2px 0}
 .gp-gh .gp-go{display:none}.gp-gh .gp-dot{margin-left:auto}
 .gp-vc:before,.gp-rc:before{width:12px}.gp-rw.L .gp-vc:before,.gp-rw.L .gp-rc:before{right:-13px}.gp-rw.R .gp-vc:before,.gp-rw.R .gp-rc:before{left:-13px}
 .gp-rw{grid-template-columns:1fr 56px 1fr}.gp-panel{padding:16px}
}
@media(max-width:520px){.gp-slot{min-width:0}.gp-grid b{white-space:normal;overflow-wrap:anywhere}
 .gp-sum{grid-template-columns:1fr 1fr;gap:12px 0}.gp-sum div:nth-child(3){border-left:0;padding-left:0}
 .gp-rw{grid-template-columns:44px minmax(0,1fr);min-height:0;padding:8px 0}.gp-rw.sm{padding:4px 0}
 .gp-slot{grid-column:2;grid-row:1}.gp-slot:empty{display:none}.gp-rw.L .gp-slot.l{justify-content:flex-start}.gp-rw.L .gp-qs{text-align:left}
 .gp-stop,.gp-tick{grid-column:1;grid-row:1}.gp-stop{width:36px;height:36px;font-size:15px}.gp-yl{display:block;top:39px;left:50%;transform:translateX(-50%);font-size:10.5px;background:var(--bg-card);padding:0 3px;border-radius:4px;white-space:nowrap}
 .gp-rw:has(.gp-yl){padding-bottom:18px}
 .gp-panel{padding:12px}.gp-row{padding:10px 2px;gap:6px 8px}.gp-mflow{padding:6px 10px}.gp-mflow .gp-cell b{font-size:13px}.gp-mflow .gp-cell span{font-size:11.5px}.gp-ar2{padding:0;line-height:1.2}
 .gp-vc,.gp-rc{max-width:none}.gp-rw .gp-vc:before,.gp-rw .gp-rc:before{left:-13px!important;right:auto!important}
 .gp-grid.six{grid-template-columns:1fr 1fr}.gp-grid.six div{border-left:0!important}.gp-grid.six div:nth-child(even){border-left:1px solid var(--border)!important}.gp-grid.six div:nth-child(n+3){border-top:1px solid var(--border)!important}
 .gp-beta{display:none}.gp-acts{width:100%;justify-content:flex-start}
.gp-grid.six.four{grid-template-columns:repeat(4,1fr)}
@media(max-width:860px){.gp-grid.six.four{grid-template-columns:1fr 1fr}.gp-grid.six.four div{border-top:0!important;border-left:0!important}.gp-grid.six.four div:nth-child(even){border-left:1px solid var(--border)!important}.gp-grid.six.four div:nth-child(n+3){border-top:1px solid var(--border)!important}}
 .gp-vh{flex-wrap:wrap}.gp-vh .gp-dot{flex-basis:100%;padding-left:46px;margin-top:-2px}
}
`
