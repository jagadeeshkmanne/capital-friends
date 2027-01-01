import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { Bell, ShieldCheck, ClipboardCheck, Target, PieChart, Gem, CreditCard } from 'lucide-react'
import { isStale, NUDGE_MONTHS } from '../utils/stale'
import { useData } from '../context/DataContext'
import { useFamily } from '../context/FamilyContext'
import { formatINR } from '../data/familyData'
import { useGoalsPlan } from './useGoalsPlan'
import { useMaskText } from './useMaskText'
import { useBucketActions } from '../pages/goals/useBucketActions'
import { openPortfolios } from '../utils/mfClosed'
import { shortFund } from '../utils/fundLabel'
import { switchCovers } from '../utils/goalTodo'
import { readBudget, retireYearOf, linesToCheck } from '../utils/budget'
import { isLent, lentNow, dateText, dayText, rupees, isFamilyLoan, loanNow } from '../utils/moneyLent'
import { isHeld } from '../utils/held'
import { checkItems, checkDue } from '../utils/quarterlyCheck'
import { useBudget } from './useBudget'
import useReminders from './useReminders'
import { useTaxLeft } from './useTaxLeft'
import { EARNED } from '../utils/budget'
import { readGoalExtras, retPayOf } from '../utils/goalExtras'
import { goalWithIncome } from '../utils/retireNeed'
import { goalStatus } from '../utils/goalStatus'
import { retiredShort } from '../utils/bucketCheck'

const DAY = 24 * 60 * 60 * 1000
const SNOOZE_KEY = 'ActionSnooze'    // Settings: { itemKey: until (ms) }, so a snooze holds on every device and for the family
const SEEN_KEY = 'cf-actions-seen'   // this device: the items already seen on the Action Items page (the bell rings for new ones)
export const SNOOZE_DAYS = 30

// the groups, in this order everywhere (Home, Action Items page); a group shows only when it has something.
// `to`: the group's own page
export const ACTION_GROUPS = [
  { key: 'reminders', title: 'Reminders', icon: Bell, color: '#fbbf24', to: '/reminders' },
  { key: 'insurance', title: 'Insurance', icon: ShieldCheck, color: '#22d3ee', to: '/accounts/insurance' },
  { key: 'checkup', title: 'Financial Checkup', icon: ClipboardCheck, color: '#34d399', to: '/health-check' },
  { key: 'goals', title: 'Goals', icon: Target, color: '#f472b6', to: '/goals' },
  { key: 'funds', title: 'Mutual Funds', icon: PieChart, color: '#8b5cf6', to: '/investments/mutual-funds' },
  { key: 'other', title: 'Other Investments', icon: Gem, color: '#2dd4bf', to: '/investments/other' },
  { key: 'loans', title: 'Loans', icon: CreditCard, color: '#fb7185', to: '/accounts/loans' },
]
const GROUP_AT = Object.fromEntries(ACTION_GROUPS.map((g, i) => [g.key, i]))

// "PFL-Sanjith - Kid - Growth" owned by "Sanjith Manne" -> "Sanjith - Kid - Growth" (the owner's name only when missing)
const portfolioLabel = (p) => {
  const name = String(p.portfolioName || '').replace(/^PFL-/, '').trim()
  const first = String(p.ownerName || '').trim().split(/\s+/)[0]
  return first && !name.toLowerCase().includes(first.toLowerCase()) ? `${first}'s ${name}` : name
}
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
/** whole calendar days from today to a date (0 today, −1 yesterday); NaN for no date */
export const daysUntil = (date, now = new Date()) => {
  const d = new Date(date)
  return Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / DAY)
}
// the words of a line without its amounts and numbers: "Income runs out in 3 months (₹1.20 L left)" -> "Income runs out in # months (# left)"
const stableText = (s) => String(s || '').replace(/₹?\s?\d[\d,.]*\s*(Cr|L|K)?\b/g, '#').replace(/\s+/g, ' ').trim().slice(0, 60)

/**
 * Action Items: everything that needs you, in one list for Home, the bell and the Action Items page. Never a buy or sell.
 * kind 'todo': something to do (a date that is late or a week away, missing cover, the Financial Checkup and what it found, a goal whose
 *   date has come, a retirement bucket step). kind 'alert': a fact about the plan you set (a goal short of its target, the emergency fund not full, a
 *   goal's money heavy in equity for the time left, goal money off its planned split or sitting in cash, a portfolio off
 *   the split you chose).
 * r: how important, 1 first; Home shows the first three. key: the same item keeps the same key, so a snooze holds.
 * Shown elsewhere on Home, not here: dates more than a week away (Reminders), funds below or near their high (All-time
 *   high), how far each goal has got and a first goal (Goals). A new family (nothing added yet) has nothing here.
 * Term life and health cover are a must (no Snooze): "Add your … insurance" until a policy of that kind is in the app or the
 *   Checkup says the family has one. The Checkup is asked for until it is answered (it can be snoozed).
 * Each item: { key, r, group, kind, title, description, action } plus `to` (a page) or `dialog` ('rebalance');
 *   `fixed`: cannot be snoozed (a reminder keeps its own date; missing term life or health cover).
 */
function useComputeActionItems() {
  const { selectedMember } = useFamily()
  const { settings, mfPortfolios, mfHoldings, stockHoldings, otherInvList, insurancePolicies, liabilityList, goalList, healthCheckCompleted, healthCheckSkipped, healthCheckAnswers } = useData()
  const { plan: goalsPlan, todo: goalsTodo } = useGoalsPlan()
  const bucketItems = useBucketActions()   // retirement bucket steps; it also keeps the daily email's copy up to date
  const mt = useMaskText()
  const budget = useBudget()
  const { items: dates } = useReminders()
  const taxLeft = useTaxLeft()             // it also keeps what is left for the reminder and the email

  return useMemo(() => {
    const mine = (items, key) => (selectedMember === 'all' ? items : items.filter((i) => i[key] === selectedMember))
    // a goal shows for its own member; a goal for the whole family (no member) shows in every member's view
    const forMember = (g) => selectedMember === 'all' || !g?.familyMemberId || g.familyMemberId === selectedMember
    const now = new Date()
    const out = []
    const add = (group, kind, r, key, it) => out.push({ group, kind, r, key, ...it })

    // ── Reminders: what is late, and what is due in the next 7 days (an EMI or a monthly premium goes by itself: not here).
    //    They stay until marked as paid or done: no Snooze ──
    dates.filter((r) => !r.rolls && r.days <= 7).forEach((r) => {
      const when = r.days < 0 ? `${plural(-r.days, 'day')} late` : r.days === 0 ? 'Due today' : r.days === 1 ? 'Due tomorrow' : `Due in ${r.days} days`
      add('reminders', 'todo', r.days <= 0 ? 1 : 2, r.key, { title: r.title, description: [when, r.amount > 0 && r.flow !== '' ? rupees(r.amount) : '', r.sub].filter(Boolean).join(' · '), action: 'Open', to: '/reminders', fixed: true })
    })

    // ── Insurance and the Financial Checkup: the whole family's, so they show in the Everyone view, once the family has
    //    started (added a fund, a stock, another investment, a goal or a policy) ──
    const started = [mfHoldings, stockHoldings, otherInvList, goalList, insurancePolicies].some((l) => (l || []).length > 0)
    if (selectedMember === 'all' && started) {
      const policies = (insurancePolicies || []).filter((p) => p.status === 'Active')
      const answered = !!(healthCheckCompleted && healthCheckAnswers)
      const said = (k) => String(healthCheckAnswers?.[k] || '').toLowerCase()
      // term life and health cover are a must: no Snooze. Listed until a policy of that kind is added, or the Checkup says the
      // family has one (cover held outside the app): "No …" when the Checkup answer was No, otherwise "Add your …"
      for (const [key, type, q, what, why] of [
        ['ins:term', 'Term Life', 'termLife', 'term life', 'Your family loses its income if the earner passes away.'],
        ['ins:health', 'Health', 'healthIns', 'health', 'A hospital stay without cover can wipe out years of savings.'],
      ]) {
        if (policies.some((p) => p.policyType === type) || said(q) === 'yes') continue
        // nobody earns from work any more (retired: rent, a pension): there is no income for term life to replace
        if (key === 'ins:term' && budget?.b?.income?.length > 0 && !budget.b.income.some((r) => EARNED.has(r.kind) && budget.live(r))) continue
        add('insurance', 'todo', 2, key, answered && said(q)
          ? { title: `No ${what} insurance`, description: why, action: 'Add policy', to: '/accounts/insurance', fixed: true }
          : { title: `Add your ${what} insurance`, description: `No ${what} policy in the app yet. ${why}`, action: 'Add policy', to: '/accounts/insurance', fixed: true })
      }
      const healthCover = policies.filter((p) => p.policyType === 'Health').reduce((t, p) => t + (Number(p.sumAssured) || 0), 0)
      if (healthCover > 0 && healthCover < 500000) add('insurance', 'todo', 3, 'ins:health-low', { title: 'Health cover is low', description: `${formatINR(healthCover)} may not cover one hospital stay.`, action: 'Open', to: '/accounts/insurance' })
      // the Checkup itself until it is answered (Snooze hides it for 30 days); then what it found
      if (healthCheckCompleted === false || healthCheckSkipped) {
        add('checkup', 'todo', 3, 'chk:start', { title: 'Take the Financial Checkup', description: '7 quick questions on insurance, emergency fund, Will, nominees and goals. It shows what your family may be missing.', action: 'Start', to: '/health-check' })
      }
      if (answered) {
        if (said('hasWill') !== 'yes') add('checkup', 'todo', 4, 'chk:will', { title: 'Create a Will', description: 'A registered Will passes your assets to your family without disputes.', action: 'Open', to: '/health-check' })
        if (said('nominees') !== 'yes') add('checkup', 'todo', 4, 'chk:nominees', { title: 'Add nominees', description: 'Add nominees on your bank, demat and insurance accounts.', action: 'Open', to: '/health-check' })
        if (said('familyAware') !== 'yes') add('checkup', 'todo', 4, 'chk:family', { title: 'Tell your family', description: 'Make sure your family knows your investments and how to open this app.', action: 'Open', to: '/health-check' })
      }
    }

    // ── Goals ──
    // retirement buckets: a refill, the quarter's step and the monthly income (the same steps as the Goals page and the email)
    const goalOf = (id) => (goalList || []).find((g) => g.goalId === id)
    for (const b of bucketItems || []) {
      if (!forMember(goalOf(b.goalId))) continue
      const what = String(b.description || '').split('. Open Goals')[0]
      // the key leaves out the amounts (they move with prices), so a snooze holds; a step that turns critical shows again
      const key = b.code === 'refill' || b.code === 'build' ? `ret:${b.code}:${b.goalId}:${b.type}` : `ret:${b.code}:${b.goalId}:${b.type}:${stableText(what)}`
      add('goals', 'todo', b.type === 'critical' ? 1 : 2, key,
        { title: b.title, description: what, action: b.code === 'refill' ? 'Refill now' : b.code === 'build' ? 'See the step' : 'Open', to: '/goals' })
    }
    // a goal's date has come; a goal's money heavy in equity for the time left (the glide path); goal money in cash
    for (const st of goalsTodo?.steps || []) {
      if (st.goal && !forMember(st.goal)) continue
      if (st.t === 'ready') add('goals', 'todo', 1, `goal:ready:${st.goal.goalId}`, { title: `${st.goal.goalName}: ready to withdraw`, description: 'Its money is locked for it. Sell the units listed in Goals when you pay, then tick what you used to close the goal.', action: 'Open', to: '/goals?tab=month' })
      else if (st.t === 'protect' && !out.some((it) => it.key === `goal:protect:${st.goal.goalId}`)) add('goals', 'alert', 2, `goal:protect:${st.goal.goalId}`, { title: `${st.goal.goalName}: high equity for the time left`, description: `${st.eqNow}% is in equity. Your plan moves a goal to safer funds as its date comes near.`, action: 'View goal', to: '/goals' })
      else if (st.t === 'warn') add('goals', 'alert', 2, `goal:protect:${st.goal.goalId}`, { title: `${st.goal.goalName}: high equity for the time left`, description: `${st.eqNow}% is in equity (plan ${st.eqTarget}%). Move about ${formatINR(Math.round(st.total))} to safe funds yourself: it is in shares, ELSS or hybrid funds.`, action: 'View goal', to: '/goals' })
      else if (st.t === 'cash' && selectedMember === 'all') add('goals', 'alert', 3, 'goal:cash', { title: 'Goal money in cash', description: `${formatINR(Math.round(st.total))} kept for your goals is not invested.`, action: 'View', to: '/goals' })
    }
    // a near goal that this month's family switch makes safer has no step of its own: the same alert (same key, so a snooze holds)
    for (const p of goalsPlan?.goals || []) {
      const c = switchCovers(goalsTodo, p)
      if (!c || out.some((it) => it.key === `goal:protect:${p.goal.goalId}`)) continue
      if (!forMember(p.goal)) continue
      add('goals', 'alert', 2, `goal:protect:${p.goal.goalId}`, { title: `${p.goal.goalName}: high equity for the time left`, description: `${p.eqNow}% is in equity. This month's switch on the Goals page moves about ${formatINR(Math.round(c))} of safe money to it.`, action: 'View goal', to: '/goals' })
    }
    // the goals' money as a whole: equity vs the plan, listed once it is more than 10 points off (the Goals page's own band)
    const fam = goalsPlan?.family
    if (selectedMember === 'all' && fam?.status === 'steps' && fam.P > 0) {
      add('goals', 'alert', 3, 'goal:split', { title: 'Goal money is off its planned split', description: `Equity ${Math.round(fam.haveEq)}% (plan ${Math.round(fam.needEq)}%), more than 10 points off.`, action: 'View', to: '/goals' })
    }
    for (const p of goalsPlan?.goals || []) {
      if (!forMember(p.goal)) continue
      if (p.goal.goalType === 'Emergency Fund') {
        const pct = p.target > 0 ? (p.has / p.target) * 100 : 100
        // it refills slowly, from new money or the debt SIPs already running (the family email says the same)
        const miss = formatINR(Math.max(0, Math.round(p.target - p.has)))
        const efSip = (goalsTodo?.steps || []).find((st) => st.t === 'short')?.efSip || 0
        if (pct < 98) add('goals', 'alert', 3, `goal:ef:${p.goal.goalId}`, { title: `Emergency fund at ${Math.round(pct)}%`, description: p.state === 'filling'
          ? `${miss} to go: your debt SIPs refill it within a year.`
          : `${miss} to refill. It refills slowly from new money${efSip > 0 ? ` (about ${formatINR(efSip)} a month for a year)` : ''}, never by selling equity in a falling market.`, action: 'View goal', to: '/goals' })
      }
    }
    // the goals share one pot of money and SIPs, so what is missing is one amount for all of them (Goals → Add money),
    // not a line per goal
    const addMoney = (goalsTodo?.steps || []).find((st) => st.t === 'short')
    // only a retired goal is short: there is no salary to add money from, so it says how long the money lasts
    const shortNow = (goalsPlan?.goals || []).filter((p) => (goalStatus(p).short || 0) > 1000)
    const ret = addMoney && shortNow.length > 0 && shortNow.every((p) => p.isRet && p.years <= 0) ? retiredShort(shortNow[0]) : null
    // rent or a pension that a retirement goal does not count yet (the Goals page asks, one tap)
    const ex = readGoalExtras(settings), rets = (goalList || []).filter((g) => g.goalType === 'Retirement' && g.isActive !== false)
    for (const g of rets.filter(forMember)) {
      const f = goalWithIncome(g, ex[g.goalId], budget, { incUsed: rets.filter((x) => x !== g).reduce((t, x) => t + (retPayOf(x, ex[x.goalId])?.inc || 0), 0) })
      if (!f) continue
      add('goals', 'alert', 2, `goal:count-income:${g.goalId}`, f.inc > 0
        ? { title: `Count your ${/rent/i.test(f.incNames.join(' ')) ? 'rent' : /pension/i.test(f.incNames.join(' ')) ? 'pension' : 'other income'} in ${g.goalName}`, description: `${formatINR(f.inc)} a month keeps coming, so savings pay ${formatINR(f.pay)}, not ${formatINR(f.was.pay)}.${f.target > 0 ? ` The goal becomes ${formatINR(f.target)} instead of ${formatINR(f.was.target)}.` : ''}`, action: 'Count it', to: '/goals' }
        : { title: `${g.goalName}: count what ends later`, description: `An EMI or school fees should count only while they last. The goal becomes ${formatINR(f.target)} instead of ${formatINR(f.was.target)}.`, action: 'Count it', to: '/goals' })
      break
    }
    if (addMoney && ret && shortNow.some((p) => forMember(p.goal))) {
      add('goals', 'alert', 3, 'goal:add-money', { title: 'Retirement is below its goal', description: `${ret.lasts}.${ret.none ? '' : ` About ${formatINR(ret.less)} a month less spending, or more income, closes the gap.`}`, action: 'What helps', to: '/goals?tab=month' })
    } else if (addMoney && (selectedMember === 'all' || (addMoney.goals || []).some(forMember))) {
      add('goals', 'alert', 3, 'goal:add-money', { title: 'Your goals need more money', description: `All goals together: ${formatINR(Math.round(addMoney.lump))} once${addMoney.sip > 0 ? `, or ${formatINR(Math.round(addMoney.sip))} more a month in SIPs` : ''}.`, action: 'See options', to: '/goals?tab=month' })
    }

    // ── Mutual Funds: each portfolio off the target split you set (where each fund is, and your target) ──
    mine(openPortfolios((mfPortfolios || []).filter((p) => p.status === 'Active' && !p.skipRebalance), mfHoldings), 'ownerId').forEach((p) => {
      const hs = (mfHoldings || []).filter((h) => h.portfolioId === p.portfolioId && h.units > 0)
      const value = hs.reduce((sum, h) => sum + h.currentValue, 0)
      const threshold = (p.rebalanceThreshold || 0.05) * 100
      const funds = hs.filter((h) => h.targetAllocationPct > 0 && value > 0 && Math.abs((h.currentValue / value) * 100 - h.targetAllocationPct) > threshold)
        .map((h) => ({ name: shortFund(h.fundName), now: Math.round((h.currentValue / value) * 100), target: Math.round(h.targetAllocationPct) }))
        .sort((a, b) => Math.abs(b.now - b.target) - Math.abs(a.now - a.target))
      if (funds.length) {
        add('funds', 'alert', 2, `mf:split:${p.portfolioId}`, {
          title: `${portfolioLabel(p)} is off its target split`,
          description: funds.slice(0, 3).map((f) => `${f.name} ${f.now}% (target ${f.target}%)`).join(', '),
          action: 'View split', dialog: 'rebalance',
        })
      }
    })

    // ── Income & expenses: an amount not confirmed for 6 months, or income from work that does not say whose ──
    const chk = selectedMember === 'all' ? linesToCheck(readBudget(settings), retireYearOf(goalList), now) : { rows: [] }
    if (chk.rows.length) add('checkup', 'todo', 4, 'budget:check', {
      title: 'Check your income and expenses',
      description: [chk.stale > 0 && (chk.stale === 1 ? '1 amount has not been checked for 6 months.' : `${chk.stale} amounts have not been checked for 6 months.`),
        chk.whose > 0 && (chk.whose === 1 ? '1 income does not say whose it is.' : `${chk.whose} incomes do not say whose they are.`),
        'Your emergency fund and retirement plans use them.'].filter(Boolean).join(' '),
      action: 'Check', to: '/accounts/budget?check=1' })

    // ── Money lent: money due back within a week, or late (what is owed is worked out every day) ──
    for (const i of mine((otherInvList || []).filter((x) => isLent(x) && isHeld(x)), 'familyMemberId')) {
      const s = lentNow(i, now)
      if (!(s.owed > 0) || !s.due || !(s.late > 0 || s.soon)) continue
      const who = i.investmentName || 'Money lent', what = s.plan === 'monthly' ? `${rupees(s.monthly)} a month` : rupees(s.owed)
      add('other', s.late > 0 ? 'todo' : 'alert', s.late > 0 ? 2 : 3, `lent:${i.investmentId}:${dayText(s.due)}`, s.late > 0
        ? { title: `${who} is late paying back`, description: `${what} was due on ${dateText(s.due)}. ${rupees(s.owed)} is owed today.`, action: 'Open', to: `/investments/other?edit=${i.investmentId}` }
        : { title: `${who} to pay back ${s.inDays === 0 ? 'today' : `in ${s.inDays} day${s.inDays === 1 ? '' : 's'}`}`, description: `${what} is due on ${dateText(s.due)}.`, action: 'Open', to: `/investments/other?edit=${i.investmentId}` })
    }

    // ── Money borrowed from family or friends: a payment due within a week, or late ──
    for (const l of mine((liabilityList || []).filter((x) => isFamilyLoan(x) && x.status === 'Active'), 'familyMemberId')) {
      const s = loanNow(l, now)
      if (!(s.owed > 0) || !s.due || !(s.late > 0 || s.soon)) continue
      const who = l.lenderName || 'family', what = s.plan === 'monthly' ? `${rupees(s.monthly)} a month` : rupees(s.owed)
      add('loans', s.late > 0 ? 'todo' : 'alert', s.late > 0 ? 2 : 3, `flend:${l.liabilityId}:${dayText(s.due)}`, s.late > 0
        ? { title: `Paying ${who} back is late`, description: `${what} was due on ${dateText(s.due)}. ${rupees(s.owed)} is owed today.`, action: 'Open', to: `/accounts/loans?edit=${l.liabilityId}` }
        : { title: `Pay ${who} back ${s.inDays === 0 ? 'today' : `in ${s.inDays} day${s.inDays === 1 ? '' : 's'}`}`, description: `${what} is due on ${dateText(s.due)}.`, action: 'Open', to: `/accounts/loans?edit=${l.liabilityId}` })
    }

    // ── The 3-month check: values, loans and policies typed in by hand, not updated or confirmed for 3 months ──
    const toCheck = selectedMember === 'all' && otherInvList && liabilityList && insurancePolicies ? checkItems({ otherInvList, liabilityList, insurancePolicies, settings, now }) : []
    const checking = checkDue(toCheck, settings, now)
    if (checking) add('checkup', 'todo', 3, 'check:quarter', {
      title: `Your 3-month check: ${toCheck.length} ${toCheck.length === 1 ? 'thing' : 'things'} to confirm`,
      description: 'Values, loans and policies you typed in. Your net worth, goals and safety plan use them, so check they are still right.',
      action: 'Start', to: '/check' })

    // ── Other Investments not updated for 6 months: net worth, goals and Need money use their values (in the check, when it is on) ──
    const old = checking ? [] : (otherInvList || []).filter((i) => isStale(i, NUDGE_MONTHS))
    if (old.length) add('other', 'todo', 4, 'oi:stale', {
      title: old.length === 1 ? `Update ${old[0].investmentName || old[0].investmentType}` : `Update ${old.length} investments`,
      description: `${old.length === 1 ? 'Not' : 'They have not been'} updated for 6 months or more. Your net worth, goals and Need money use these values, so keep them close to today's.`,
      action: 'Open', to: '/investments/other' })
    // ── Tax harvesting, from January to March: the gain that can still be taken free of tax this financial year ──
    if (taxLeft.show) add('funds', 'alert', taxLeft.soon ? 1 : 4, `tax:${taxLeft.name}`, {
      title: `${formatINR(taxLeft.gain)} of gain can be taken free of tax`,
      description: `Until 31 March. It avoids up to ${formatINR(taxLeft.later)} of tax later`,
      action: 'See how', to: '/tax-harvesting' })

    // most important first; on a tie a to-do before an alert, then the groups' order, then as listed (the sort is stable)
    return out
      .sort((a, b) => a.r - b.r || (a.kind === b.kind ? 0 : a.kind === 'todo' ? -1 : 1) || GROUP_AT[a.group] - GROUP_AT[b.group])
      .map((it) => ({ ...it, title: mt(it.title), description: mt(it.description || '') }))
  }, [selectedMember, settings, mfPortfolios, mfHoldings, stockHoldings, otherInvList, insurancePolicies, liabilityList, dates, goalList, healthCheckCompleted, healthCheckSkipped, healthCheckAnswers, goalsPlan, goalsTodo, bucketItems, mt, budget, taxLeft])
}

/** Snoozes, saved in Settings (one JSON value): a snoozed item leaves Home, the bell and the list until its date,
 *  then comes back if it is still true. Expired ones are dropped on the next save. A change shows at once; if the save
 *  fails it is undone and the error is passed on (the page says so). */
function useSnoozes() {
  const { settings, updateSettings } = useData()
  const raw = settings?.[SNOOZE_KEY] || ''
  const saved = useMemo(() => {
    try { return JSON.parse(raw || '{}') || {} } catch { return {} }
  }, [raw])
  const [pending, setPending] = useState(null)   // { base: the Settings value it was made on, map }: gives way once Settings changes
  const map = pending && pending.base === raw ? pending.map : saved
  const save = useCallback(async (next) => {
    const now = Date.now()
    const kept = Object.fromEntries(Object.entries(next).filter(([, until]) => Number(until) > now))
    setPending({ base: raw, map: kept })
    try {
      await updateSettings({ [SNOOZE_KEY]: JSON.stringify(kept) })
    } catch (e) {
      setPending(null)
      throw e
    }
  }, [raw, updateSettings])
  const snooze = useCallback((key, days = SNOOZE_DAYS) => save({ ...map, [key]: Date.now() + days * DAY }), [map, save])
  const unsnooze = useCallback((key) => {
    const next = { ...map }
    delete next[key]
    return save(next)
  }, [map, save])
  return { map, snooze, unsnooze }
}

function useActionState() {
  const all = useComputeActionItems()
  const { map, snooze, unsnooze } = useSnoozes()
  return useMemo(() => {
    const now = Date.now()
    const asleep = (it) => !it.fixed && Number(map[it.key]) > now
    return {
      items: all.filter((it) => !asleep(it)),
      snoozed: all.filter(asleep).map((it) => ({ ...it, until: Number(map[it.key]) })),
      snooze, unsnooze,
    }
  }, [all, map, snooze, unsnooze])
}

const ActionItems = createContext(null)
export function ActionItemsProvider({ children }) {
  return createElement(ActionItems.Provider, { value: useActionState() }, children)
}
/** The items that need you now (snoozed ones left out). */
export default function useActionItems() {
  return useContext(ActionItems)?.items || []
}
/** Snoozed items, and snooze / unsnooze (each saves to Settings). */
export function useActionSnooze() {
  const c = useContext(ActionItems)
  return { snoozed: c?.snoozed || [], snooze: c?.snooze || (async () => {}), unsnooze: c?.unsnooze || (async () => {}) }
}

// ── the bell: it rings for items this device has not seen on the Action Items page yet ──
const readSeen = () => {
  try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]')) } catch { return new Set() }
}
/** The Action Items page calls this: what it shows now counts as seen on this device. `replace` (the whole family's list):
 *  keep only these, so an item that went away and comes back (a snooze ending, a portfolio off its split again) rings
 *  again; one member's list adds to what was seen. */
export function markActionsSeen(items, replace = true) {
  const keys = (items || []).map((it) => it.key)
  const next = replace ? keys : [...new Set([...readSeen(), ...keys])].slice(-300)
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(next)) } catch { /* private window: the bell keeps ringing */ }
  window.dispatchEvent(new Event(SEEN_KEY))
}
/** '' when every item has been seen; otherwise a string that changes when new ones come (use it as the bell's React key,
 *  so the ring plays again for each new item). */
export function useUnseenActions(items) {
  const [seen, setSeen] = useState(readSeen)
  useEffect(() => {
    const on = () => setSeen(readSeen())
    const other = (e) => { if (e.key === SEEN_KEY) on() }   // seen in another tab
    window.addEventListener(SEEN_KEY, on)
    window.addEventListener('storage', other)
    return () => { window.removeEventListener(SEEN_KEY, on); window.removeEventListener('storage', other) }
  }, [])
  return useMemo(() => (items || []).filter((it) => !seen.has(it.key)).map((it) => it.key).join('|'), [items, seen])
}
