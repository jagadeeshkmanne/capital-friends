// Retirement bucket actions that need the person to do something, for the dashboard's Action Required, the goal
// card and the email. The app saves the latest list in Settings ('BucketActions:<goalId>', when it opens) so the
// daily email can show the same steps with amounts; the email job adds the checks it can do on its own
// (gas-webapp/IncomePlan.js: yearly refill date, Income running low, short pay day, FD matured).

const L = (v) => {
  const n = Math.round(Number(v) || 0)
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(2)} L`
  return `₹${n.toLocaleString('en-IN')}`
}
const NAME = { b1: 'Income', b2: 'Stability', b3: 'Growth' }

/**
 * Where the money for Income comes from when the plan can't switch it: free deposits (FDs, bonds) first, as much as
 * they hold, then EPF / PPF / NPS only by their own withdrawal rules. amount: how much is needed (a number).
 */
export function safeMoneyText(sources = [], amount = 0) {
  // a number is split between the free deposits and the rest; words ('₹5.63 L') are used as they are
  const need = typeof amount === 'number' && amount > 0 ? amount : 0
  const list = (a, and) => (a.length > 3 ? `${a.slice(0, 3).join(', ')} and ${a.length - 3} more` : a.length > 1 ? `${a.slice(0, -1).join(', ')} ${and ? 'and' : 'or'} ${a[a.length - 1]}` : a[0] || '')
  const freeSrc = (sources || []).filter((s) => !s.locked && s.name), lockedSrc = (sources || []).filter((s) => s.locked && s.name)
  // "and" when no one deposit holds what is needed: all of them are used
  const both = need > 0 && freeSrc.length > 1 && need > Math.max(...freeSrc.map((s) => Number(s.value) || 0)) + 1
  const free = list(freeSrc.map((s) => s.name), both), locked = list(lockedSrc.map((s) => s.name))
  const freeValue = freeSrc.reduce((t, s) => t + (Number(s.value) || 0), 0)
  const what = typeof amount === 'string' && amount ? amount : need ? L(need) : 'it'
  if (free && (!locked || (need && freeValue >= need - 1))) return `take ${what} from ${free} into your savings account`
  if (free && locked && need && freeValue > 1) return `take ${L(freeValue)} from ${free} into your savings account, and the other ${L(need - freeValue)} from ${locked}, by their own withdrawal rules`
  if (free && locked) return `take ${what} from ${free} into your savings account (or from ${locked}, by their own withdrawal rules)`
  if (locked) return `take ${what} from ${locked} into your savings account, by their own withdrawal rules`
  return `take ${what} from your FDs into your savings account`
}

/** Why the plan doesn't sell growth for Income now, in words that are true for this plan. */
export function growthClause(plan) {
  if (!((plan?.totals?.b3 || 0) > 1)) return 'There are no growth funds to sell'
  if (plan?.sellable && !(plan.sellable.b3 > 1)) return "Your growth money is in shares and other investments, which the app doesn't sell for Income"
  if (plan?.market?.status === 'good') return 'Growth funds near their high and above what they cost are not enough'
  if (plan?.market?.status === 'unknown') return "The app can't tell yet how your growth funds are doing, so it doesn't sell them"
  return "Growth funds are down, so don't sell them now"
}

/**
 * Income is short and there is nothing the plan can switch to fill it without selling growth in a fall: what to do
 * instead (the safe money it can't switch: FDs, bonds, EPF / PPF / NPS). null when there is no such case.
 */
export function refillBlock(plan) {
  if (!plan || plan.noExpenses || !plan.schedule?.retired || plan.status !== 'due') return null
  const w = (plan.warnings || []).find((x) => x.code === 'use-safe-money')
  if (!w || !(w.amount > 0)) return null
  return {
    amount: w.amount,
    title: `Income needs ${L(w.amount)} more for the next 12 months`,
    text: `${growthClause(plan)}: ${safeMoneyText(w.sources, w.amount)}.`,
  }
}

/** plan: buildBucketRefillPlan result; income: incomeStatus result (or null). */
export function bucketActions({ goal, plan, income }) {
  const out = []
  const gname = goal?.goalName || 'Retirement'
  if (plan && !plan.noExpenses && plan.operations?.length) {
    const steps = plan.operations.map((op) => `${NAME[op.from]} → ${NAME[op.to]} ${L(op.fundedAmount)}`).join(' · ')
    if (plan.status === 'due') {
      const low = plan.months?.b1 <= (plan.rules?.earlyRefillMonths || 12)
      out.push({ code: 'refill', type: low ? 'critical' : 'warning', goalId: goal.goalId,
        title: low ? `${gname}: refill Income now` : `${gname}: refill your buckets`,
        description: `${steps}. Open Goals → Refill now, do the switches in your fund app, then press Mark done.` })
    } else if (plan.status === 'building') {
      out.push({ code: 'build', type: 'warning', goalId: goal.goalId, title: `${gname}: this quarter's bucket step`,
        description: `${steps}. Growth funds are near their high, so it's a good time. Open Goals → See the step, do the switches in your fund app, then press Mark done.` })
    }
  }
  const block = refillBlock(plan)
  if (block) out.push({ code: 'refill-block', type: 'critical', goalId: goal?.goalId, title: `${gname}: ${block.title.charAt(0).toLowerCase()}${block.title.slice(1)}`, description: block.text })
  const noSteps = !(plan?.operations?.length)
  for (const w0 of income?.warn || []) {
    let w = w0
    if (noSteps && / Refill Income now: the Refill plan on the retirement card says what to move\./.test(w)) {
      if (block) continue   // the block above says where the money comes from
      w = w.replace(' Refill Income now: the Refill plan on the retirement card says what to move.', ' There is nothing to switch into Income this year: spend a little less for a while.')
    }
    out.push({ code: 'income', type: /nothing else|short|no longer/.test(w) ? 'critical' : 'warning', goalId: goal?.goalId, title: `${gname}: monthly income`, description: w })
  }
  for (const st of income?.steps || []) out.push({ code: 'income-move', type: 'warning', goalId: goal?.goalId, title: `${gname}: move money for your income`, description: st })
  return out
}

/** Same list without volatile parts, to decide whether the saved snapshot needs a write. */
export const actionsKey = (items) => JSON.stringify((items || []).map((i) => [i.code, i.type, i.title, i.description]))
