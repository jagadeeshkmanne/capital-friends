// "Your rent isn't counted": a retirement goal that plans for all of the home's spending although rent or a pension pays
// part of it, or that counts what ends later (an EMI, school fees) for life or not at all. Shown on the Goals page and on
// the goal's own page, on laptop and phone, until it is counted or left out. One tap changes the goal (its amount and its
// monthly expenses); Edit goal shows the same numbers and can change them back.
import { useMemo, useState } from 'react'
import { HandCoins } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import { useBudget } from '../../hooks/useBudget'
import { useMaskText } from '../../hooks/useMaskText'
import { formatINR } from '../../data/familyData'
import { readGoalExtras, retPayOf } from '../../utils/goalExtras'
import { goalWithIncome, untilText } from '../../utils/retireNeed'

const rs = (v) => (v < 100000 ? `₹${Math.round(v).toLocaleString('en-IN')}` : formatINR(Math.round(v)))
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/** What each retirement goal would be with the rent counted: [{ goal, fix }] (utils/retireNeed.js goalWithIncome) */
function useCountIncome() {
  const { goalList, settings } = useData()
  const budget = useBudget()
  return useMemo(() => {
    if (!settings || !goalList) return []
    const all = readGoalExtras(settings), rets = goalList.filter((g) => g.goalType === 'Retirement' && g.isActive !== false)
    return rets.map((goal) => ({ goal, extras: all[goal.goalId] || {},
      fix: goalWithIncome(goal, all[goal.goalId], budget, { incUsed: rets.filter((g) => g !== goal).reduce((t, g) => t + (retPayOf(g, all[g.goalId])?.inc || 0), 0) }) })).filter((x) => x.fix)
  }, [goalList, settings, budget])
}

/** goalId: only this goal's (its own page); without it, the first one that needs it (the Goals page) */
export default function CountIncome({ goalId }) {
  const { updateGoal } = useData()
  const { showToast } = useToast()
  const mt = useMaskText()
  const [busy, setBusy] = useState(false)
  const list = useCountIncome().filter((x) => !goalId || x.goal.goalId === goalId)
  if (!list.length) return null
  const { goal, fix: f, extras } = list[0]
  const later = f.some.filter((x) => x.amount > 0), helps = f.some.filter((x) => x.amount < 0)
  const names = f.inc > 0 ? (f.incNames.slice(0, 2).map((n) => mt(n)).join(' and ') || 'Rent or pension') : ''
  const save = async (data, done) => {
    setBusy(true)
    try { await updateGoal(goal.goalId, { ...goal, familyMember: goal.familyMemberName || 'Family', isRetirement: true, ...data }); showToast(done) }
    catch (e) { showToast(e.message || 'Could not save', 'error') } finally { setBusy(false) }
  }
  const count = () => save({ monthlyExpenses: f.pay, targetAmount: f.target, _extras: { ...extras, repeat: 0, payYears: 1, asOf: today(), spend: f.spend, inc: f.inc, some: f.some, noInc: false } }, `Counted: your savings now pay ${rs(f.pay)} a month`)
  const leave = () => save({ _extras: { ...extras, repeat: 0, payYears: 1, noInc: true } }, 'Left out: the goal stays as it is')
  const free = !(f.target > 0)   // rent and pension pay for everything
  return (
    <div className="ci">
      <style>{CSS}</style>
      <span className="ci-i"><HandCoins size={18} aria-hidden="true" /></span>
      <div className="ci-t">
        <b>{f.inc > 0 ? `${names}: ${rs(f.inc)} a month is not counted in ${mt(goal.goalName)}` : `${mt(goal.goalName)} does not count what ends later`}</b>
        <p>{f.inc > 0 ? <>You spend {rs(f.spend)} and {rs(f.inc)} keeps coming in, so your savings pay only <strong>{rs(f.pay)} a month</strong>.</> : <>You spend {rs(f.spend)} a month for life.</>}
          {later.length > 0 && <> {later.slice(0, 2).map((x) => `${mt(x.name)} (${rs(x.amount)} a month)`).join(' and ')} counts only {untilText(later[later.length - 1].end)}.</>}
          {helps.length > 0 && <> {helps.slice(0, 2).map((x) => `${mt(x.name)} (${rs(-x.amount)} a month)`).join(' and ')} helps {untilText(helps[helps.length - 1].end)}.</>}
          {free ? ' No retirement goal is needed for that: you can close it, or keep it for safety.' : <> The goal becomes <strong>{formatINR(f.target)}</strong> instead of {formatINR(f.was.target)}.</>}</p>
      </div>
      <div className="ci-b">
        {!free && <button type="button" className="p" disabled={busy} onClick={count}>{busy ? 'Saving…' : 'Count it'}</button>}
        <button type="button" disabled={busy} onClick={leave}>{free ? 'Keep the goal' : 'Leave it out'}</button>
      </div>
    </div>
  )
}

const CSS = `
.ci{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:12px;border:1px solid rgba(56,189,248,.4);background:rgba(56,189,248,.08);color:var(--text-primary);font-size:13.5px;line-height:1.45}
.ci-i{flex:none;display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:rgba(56,189,248,.16);color:#38bdf8}
.ci-t{flex:1;min-width:0}
.ci-t>b{font-weight:600;font-size:14px}
.ci-t p{margin:2px 0 0;color:var(--text-muted)}
.ci-t p strong{color:var(--text-primary);font-weight:600}
.ci-b{flex:none;display:flex;gap:8px}
.ci-b button{height:36px;padding:0 14px;border-radius:9px;border:1px solid var(--border);background:transparent;color:var(--text-secondary);font:inherit;font-size:13px;font-weight:600;white-space:nowrap}
.ci-b button.p{border-color:#00b386;background:#00b386;color:#fff}
.ci-b button:disabled{opacity:.6}
@media(max-width:760px){.ci{flex-wrap:wrap}.ci-t{flex:1 1 calc(100% - 50px)}.ci-b{width:100%}.ci-b button{flex:1;height:42px}}
`
