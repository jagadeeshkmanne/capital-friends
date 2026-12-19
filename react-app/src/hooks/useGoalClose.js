import { useCallback, useLayoutEffect, useRef } from 'react'
import { useData } from '../context/DataContext'
import { useConfirm } from '../context/ConfirmContext'
import { useToast } from '../context/ToastContext'
import { readSetAside, spentHold } from '../utils/goalSetAside'

const fmt = (v) => '₹' + Math.round(v).toLocaleString('en-IN')
// dates as the person's own calendar day (toISOString would give the UTC day: 1 Jan → 31 Dec in India)
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/**
 * Closes a goal. No sale is ever recorded here (the statement brings the real ones in).
 *   used  the person withdrew the money: the goal is done
 *   part  one year's payment of a goal paid over several years: the goal moves to next year with the rest
 *   not   not needed: its money goes back to the other goals
 * opts.amount  ₹ withdrawn (shown and kept in the goal's notes)
 * opts.ticked  the lock's rows the person ticked as withdrawn: kept out of the other goals until the statement shows
 *              them sold, for 60 days at most (utils/goalSetAside.js spentHold); what is not ticked goes back at once
 * opts.list    the ticked investments, for the question ("HDFC FD ₹1.00 L", …)
 * A goal that repeats (yearly trip) gets its next one added.
 */
export function useGoalClose() {
  const { updateGoal, updateGoalMappings, addGoal, settings, updateSettings } = useData()
  const confirm = useConfirm()
  const { showToast } = useToast()
  const closing = useRef(false)
  const run = useRef(null)
  // the same function on every render (the sync hook keeps it in an effect's list)
  const closeGoal = useCallback((...a) => run.current(...a), [])

  const close = async (g0, how, opts = {}) => {
    if (closing.current) return false
    const { repeatYears = 0, payYears = 1, origAmount, origPayYears, ...g } = g0
    const used = how === 'used' || how === 'part'
    const amount = Number(opts.amount) > 0 ? Number(opts.amount) : 0
    const plusYears = (years) => { const d = new Date(g.targetDate); d.setFullYear(d.getFullYear() + years); return d }
    const nextDate = (years) => ymd(plusYears(years))
    // a repeat closed late: move on in steps until the date is ahead (yearly trip of Mar 2025 closed in Oct 2026 → Mar 2027)
    let steps = repeatYears
    if (repeatYears > 0) while (plusYears(steps) <= new Date() && steps < repeatYears * 50) steps += repeatYears
    const target = Number(g.targetAmount) || 0
    // paid over several years: what is left moves to next year, in next year's prices (fees rise with inflation)
    const left = Math.max(0, target - amount) * (how === 'part' && payYears > 1 ? 1 + Math.max(0, Number(g.expectedInflation) || 0) : 1)
    const nextY = repeatYears ? plusYears(steps).getFullYear() : null
    const list = (opts.list || []).filter(Boolean)
    const ok = await confirm(how === 'part'
      ? `You withdrew this year's payment${amount ? ` of ${fmt(amount)}` : ''} for "${g.goalName}"${list.length ? `:\n${list.map((x) => `• ${x}`).join('\n')}` : ''}.\n\nThe goal moves to ${plusYears(1).getFullYear()} with the rest. Anything you didn't tick goes back to your other goals.`
      : used
        ? `You withdrew ${amount ? fmt(amount) : 'the money'} for "${g.goalName}"${list.length ? `:\n${list.map((x) => `• ${x}`).join('\n')}` : ''}.\n\nThis closes the goal. Anything you didn't tick goes back to your other goals.${repeatYears ? ` The next one is added for ${nextY}.` : ''}`
        : `Close "${g.goalName}" as not needed? Its money goes back to your other goals.${repeatYears ? ` The next one is still added for ${nextY}.` : ''}`,
    { title: how === 'part' ? "This year's payment" : used ? 'Withdrawn: close the goal' : 'Goal not needed', confirmLabel: how === 'part' ? 'Yes, I withdrew it' : used ? 'Yes, I withdrew it' : 'Close goal', destructive: false })
    if (!ok) return false
    closing.current = true
    const today = new Date().toLocaleDateString('en-IN')
    // what was ticked stays out of the other goals until the statement shows it sold (or the FD closed): saved before
    // the goal closes, so it is never counted for them in between
    const rows = (opts.ticked || []).filter((r) => r.value > 0)
    if (used && rows.length && typeof updateSettings === 'function') {
      const { key, hold } = spentHold(g, rows)
      try { await updateSettings({ GoalSetAside: JSON.stringify({ ...readSetAside(settings), [key]: hold }) }) } catch { /* the goal still closes; the money then counts for the others after the next statement */ }
    }
    try {
      if (how === 'part' && payYears > 1) {
        const scale = target > 0 ? left / target : 1
        await updateGoal(g.goalId, { ...g, familyMember: g.familyMemberName || 'Self', targetDate: nextDate(1), targetAmount: left,
          ...(Number(g.initialCost) > 0 ? { initialCost: Math.round(Number(g.initialCost) * scale) } : {}),
          notes: [g.notes, `Paid ${amount ? fmt(amount) : "this year's part"} (statement) on ${today}`].filter(Boolean).join(' · '),
          _extras: { repeat: repeatYears, payYears: payYears - 1, orig: { amount: origAmount || target, payYears: origPayYears || payYears } } })
        showToast(`${g.goalName}: this year's payment is in your statement. Next payment in ${plusYears(1).getFullYear()}.`, 'success')
        return true
      }
      const note = `${used ? 'Withdrawn' : 'Not needed'} on ${today}${used && amount ? ` · ${fmt(amount)} (statement)` : ''}`
      // close first, then free its links (an open goal would just be given its share again)
      await updateGoal(g.goalId, { ...g, familyMember: g.familyMemberName || 'Self', isActive: false, notes: [g.notes, note].filter(Boolean).join(' · '), _extras: { repeat: 0, payYears: 1 } })
      await updateGoalMappings(g.goalId, [])
      const lead = `${g.goalName} closed.`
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
            // picked: the years are this goal's own (an education goal paid "All at once" stays at once)
            _extras: { repeat: repeatYears, payYears: years, picked: true },
          })
          showToast(`${lead} The next one is added for ${nextY}.`, 'success')
        } catch (e) { showToast(`${g.goalName} is closed, but the next one could not be added (${e.message}). Add it in Edit goals.`, 'error', 12000) }
      } else showToast(`${lead} ${used ? 'What was left' : 'Its money'} now goes to your other goals.`, 'success')
      return true
    } catch (e) { showToast(e.message || 'Could not close the goal', 'error', 12000); return false }
    finally { closing.current = false }
  }
  useLayoutEffect(() => { run.current = close })
  return closeGoal
}
