import { formatINR } from '../data/familyData.js'
import { REFILL_RULES } from './bucketRefill.js'
import { safeMoneyText, growthClause } from './bucketActions.js'
const L = (v) => formatINR(Math.round(v || 0))

/** How long the money lasts, in whole years (rounded): each month's expense is spent at the start of the month
 *  (rising with inflation once a year), the rest earns about 8% a year. 1 year of expenses lasts about 1 year. */
export function lastsYears(total, monthly, inflation = 0.06, ret = 0.08) {
  if (!(monthly > 0)) return 99
  const r = Math.pow(1 + ret, 1 / 12) - 1
  let c = Math.max(0, Number(total) || 0), e = monthly, m = 0
  while (m < 720) {
    if (c < e) return Math.round((m + c / e) / 12)
    c = (c - e) * (1 + r); m++
    if (m % 12 === 0) e *= 1 + inflation
  }
  return 60
}

const NAME = { b1: 'Income', b2: 'Stability', b3: 'Growth' }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dmyOf = (v) => { const d = new Date(v); return isNaN(d) ? '' : `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}` }

/** Why Income can't be filled to 2 years, true for this plan: growth not enough in a good market, Stability empty or
 *  already under its 2 years, or Stability keeping its last 2 years while growth is down or not known. */
export function shortWhy(plan) {
  const m = plan?.expense?.monthlyExpense || 0
  const stb = plan?.after?.b2 ?? plan?.totals?.b2 ?? 0
  if (plan?.market?.status === 'good') return 'growth funds near their high and above what they cost were not enough'
  if (stb < 1) return 'Stability is empty'
  // Stability holds its 2 years, but what is left there can't be switched: EPF / PPF / NPS, deposits, or the debt part
  // of equity funds (less than Income still needs)
  if (m && plan?.sellable && stb >= m * (REFILL_RULES.stabilityFloorMonths - 0.5) && plan.sellable.b2 + 1 < Math.max(m * 0.5, plan.b1Shortfall || 0)) return "most of what is left in Stability is in EPF / PPF / NPS, deposits or inside equity funds, which the app doesn't switch"
  if (m && stb < m * (REFILL_RULES.stabilityFloorMonths - 0.5)) return `Stability is down to ${Math.floor(stb / m)} months, so it can't give more`
  return plan?.market?.status === 'unknown' ? "Stability keeps its last 2 years while the app can't tell how growth funds are doing" : 'Stability keeps its last 2 years while growth funds are down'
}

/** The refill plan's own warnings (bucketRefill.js) in plain words: { code, type: 'warn' | 'info', text }.
 *  The Refill window shows all of them; the card adds the ones that matter all year (see bucketCheck). */
export function planNotes(plan) {
  const out = []
  if (!plan || plan.noExpenses) return out
  const retired = !!plan.schedule?.retired
  for (const w of plan.warnings || []) {
    const a = L(w.amount)
    const add = (type, text) => out.push({ code: w.code, type, text })
    if (w.code === 'use-safe-money') add('warn', `Income needs ${a} more. ${growthClause(plan)}: ${safeMoneyText(w.sources, w.amount)}.`)
    else if (w.code === 'late-start') add('warn', `There is no safe money left for even 1 year of expenses, so this step sells ${a} of growth funds${w.atLoss ? ', some for less than they cost' : ''}. It is the last choice: spend a little less until the market recovers.`)
    else if (w.code === 'growth-short' || w.code === 'stability-floor') add('warn', `${(plan.operations || []).length ? `After this step Income is still ${a} short of 2 years` : `Income can't be topped up to 2 years this year (${a} short)`}: ${shortWhy(plan)}. Spend a little less for a while.`)
    else if (w.code === 'below-floor') add('warn', `To keep 12 months in Income, this step takes Stability ${a} below its 2 years. Refill Stability from Growth in the next good market year.`)
    else if (w.code === 'high-withdrawal' && retired) add('warn', `Each year you spend about ${(w.rate * 100).toFixed(1)}% of all your retirement money. For the years ahead of you about ${((w.safe || 0.05) * 100).toFixed(1)}% is safe: spend a little less, or add some income.`)
    else if (w.code === 'market-unknown') add('info', 'The app can\'t tell yet how far your growth funds are from their high (their price history hasn\'t loaded), so it doesn\'t sell any of them now.')
    else if (w.code === 'unclassified') add('info', `${w.count} investment${w.count === 1 ? ' is' : 's are'} in no jar: the app can't tell what kind of money it is. Set its category (Cash, Debt or Equity) in Other investments.`)
    else if (w.code === 'growth-short-build') add('info', `This quarter's step is ${a} short: growth funds near their high and above what they cost were not enough. The rest comes in a later quarter.`)
    else if (w.code === 'growth-short-stability') add('info', `Stability's step is ${a} short: growth funds near their high and above what they cost were not enough. The rest comes in a later good quarter.`)
    else if (w.code === 'stability-step-wait') add('info', `The next Stability step (${a}) comes after ${dmyOf(w.nextDate)}.`)
  }
  return out
}
/** The refill plan's steps in words, with the same source and amount as the Refill now window. */
export function refillWords(plan) {
  return (plan?.operations || []).map((op) => `Move ${L(op.fundedAmount)} from ${NAME[op.from]} to ${NAME[op.to]}`).join('; ')
}
/** The jars' check, done every time the card opens. The refill itself (from where, how much) is the refill plan's
 *  (bucketRefill.js, the same plan as the Refill now window): the card repeats its steps and never works out its own.
 *  - Retired: Income is spent month by month, so anything from 12 to 24 months is normal; it is topped up at the
 *    yearly refill. Below 12 months the refill is due early. Stability under 2 years is a warning.
 *  - In the last 5 years before retiring the jars are being built (a step each quarter): no refill, no warnings.
 *  - Cash above 24 months is free money, not Income. Free money fills Stability first, then goes to Growth.
 *  - EPF / PPF / NPS count in Stability but are never switched.
 *  - If all the money can't cover Income + Stability (7 years), a clear warning with what to do.
 *  plan: the refill plan (buildBucketRefillPlan); retired: from the plan when given. */
export function bucketCheck({ tgt, inc, stb, gro, locked, monthly, plan = null, retired }) {
  const m = monthly > 0 ? monthly : 0
  const free = Math.max(0, inc - tgt.inc)
  const steps = [], warn = [], info = []
  const incMonths = m ? inc / m : 99
  const isRetired = retired !== undefined ? !!retired : plan && !plan.noExpenses ? !!plan.schedule?.retired : true
  const ops = plan && !plan.noExpenses ? plan.operations || [] : []
  const short = plan && !plan.noExpenses ? plan.b1Shortfall || 0 : 0
  const block = (plan?.warnings || []).find((w) => w.code === 'use-safe-money')
  if (!isRetired) {
    // the last 5 years: built a little each quarter (the plan's step), never "refill now"
    if (ops.length && plan.status === 'building') steps.push(`This quarter's step: ${refillWords(plan)}.`)
    if (m && (inc < tgt.inc - m * 0.5 || stb < tgt.stb - m * 0.5)) info.push('The jars are being built before you retire: Stability first, then Income in the last 2 years, a little each quarter when growth funds are near their high.')
  } else if (m && incMonths <= REFILL_RULES.earlyRefillMonths && plan?.waitingForImport && plan?.incomeRefilledOn) {
    // marked done a few days ago: the switches show only after the next CAS import, so don't ask again (the line
    // under the jars says when it was marked done)
  } else if (m && incMonths <= REFILL_RULES.earlyRefillMonths) {
    const left = `Income has only ${Math.floor(incMonths)} month${Math.floor(incMonths) === 1 ? '' : 's'} left: refill it now.`
    if (ops.length) steps.push(`${left} ${refillWords(plan)}.`)
    // money the plan can't switch: what to use instead (also after the steps, when they aren't enough)
    if (block) warn.push(`${ops.length ? `After that, Income still needs ${L(block.amount)}.` : left} ${growthClause(plan)}: ${safeMoneyText(block.sources, block.amount)}.`)
    else if (!plan) steps.push(`${left} The Refill plan on this card says what to move.`)
    if (short > Math.max(1000, m * 0.5) && !block) {
      warn.push(`Income can't be filled to 2 years this year: ${L(short)} short (${shortWhy(plan)}${locked > 0 ? '; EPF / PPF / NPS are never switched' : ''}). Spend a little less for a while.`)
    }
  } else if (m && inc < tgt.inc) {
    // a year's refill that can't top Income up (growth down and Stability at its floor): say so, not "that's normal"
    const cant = plan && !plan.noExpenses && plan.status === 'due' && !ops.length && planNotes(plan).find((n) => n.code === 'stability-floor' || n.code === 'growth-short')
    if (cant) warn.push(cant.text)
    else info.push(`Income has ${Math.floor(incMonths)} months of expenses. That's normal: it is topped up to 2 years at the yearly refill.`)
  }
  let left = free
  const stbShort = Math.max(0, tgt.stb - stb)
  if (stbShort > 0 && left > 0) {
    const fromFree = Math.min(left, stbShort); left -= fromFree
    steps.push(`Move ${L(fromFree)} of free money to Stability (a short or medium-term debt fund).`)
  }
  const canRefill = plan?.sellable ? plan.sellable.b3 > 1 : gro > 1   // growth funds the app can sell (not shares)
  if (isRetired) {
    const stbAfter = (plan && !plan.noExpenses && plan.after ? plan.after.b2 : stb) + (free - left)
    // no growth funds to sell: shares and other investments are never sold for the jars
    const noRefill = gro > 1 ? "the app doesn't sell shares or other investments to refill it" : 'there are no growth funds to refill it from'
    if (m && stbAfter < m * REFILL_RULES.stabilityFloorMonths) warn.push(canRefill ? 'Stability holds less than 2 years of expenses. In the next good market year, refill it from Growth.'
      : `Stability holds less than 2 years of expenses, and ${noRefill}: add to it when you can.`)
    else if (stbAfter < tgt.stb - m * 0.5) info.push(canRefill ? 'Stability is below 5 years of expenses. As soon as your growth funds are back near their high, the app asks Growth to refill it.'
      : `Stability is below 5 years of expenses, and ${noRefill}: add to it when you can.`)
  }
  if (left > 0) steps.push(`${L(left)} free money left after filling the jars: put it in Growth (equity funds, in parts over 6 to 12 months), or keep it for other goals.`)
  if (isRetired) for (const n of planNotes(plan)) if (['high-withdrawal', 'late-start', 'market-unknown'].includes(n.code)) (n.type === 'warn' ? warn : info).push(n.text)
  const total = inc + stb + gro
  if (isRetired && m && total < tgt.inc + tgt.stb) warn.push(`All your money covers about ${(total / (m * 12)).toFixed(1)} years of expenses, less than the 7 years Income and Stability need.`)
  return { free, steps, warn, info }
}

const dyn = (h) => { const v = h?.dynamicFields; if (v && typeof v === 'object') return v; try { const x = JSON.parse(v || '{}'); return typeof x === 'string' ? JSON.parse(x) : x || {} } catch { return {} } }
const dmy = (d) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

/**
 * Dated reminders for the retirement card:
 *  - EPF stops earning interest: at 58 if you stopped working before 55, else about 3 years after you stopped
 *    (EPFO rules; check them every year). Until then it stays locked in Stability.
 *  - A regular FD maturing within a year (it refills Income: press Received then), or already matured.
 * items: the goal's items ({ kind, holding, value }); age: today's age; retAge: age at the retirement date.
 */
export function bucketReminders({ items = [], age, retAge, today = new Date(), useNow = [] }) {
  // FDs the refill says to use now (Income is short): no "wait for it to mature" line for them
  const useNowIds = new Set((useNow || []).filter(Boolean))
  const out = []
  const y = today.getFullYear()
  const epf = items.filter((it) => it.kind === 'other' && /\bepf\b|provident/i.test(`${it.holding?.investmentType || ''} ${it.holding?.investmentName || ''}`))
  if (epf.length && age && retAge) {
    const total = epf.reduce((t, it) => t + it.value, 0)
    // the year work stops is y + (retAge - age) (before or after today): interest runs to 58 if that was before 55,
    // else about 3 more years
    const stopYear = retAge < 55 ? y + (58 - age) : y + (retAge - age) + 3
    const usedNow = epf.some((it) => useNowIds.has(it.holding?.investmentId))
    if (usedNow && stopYear >= y) out.push({ type: 'info', text: `EPF (${L(total)}) keeps earning interest until about ${stopYear}. Take from it only what Income still needs (see above), by its withdrawal rules; the rest stays in Stability.` })
    else if (stopYear < y) out.push({ type: 'warn', text: `EPF (${L(total)}) has probably stopped earning interest (around ${stopYear}). Check it, withdraw it, and press Received in Other investments.` })
    else if (stopYear - y <= 1) out.push({ type: 'warn', text: `EPF (${L(total)}) stops earning interest around ${stopYear}. Plan to withdraw it before then, and press Received in Other investments when the money comes.` })
    else out.push({ type: 'info', text: `EPF (${L(total)}) keeps earning interest until about ${stopYear}${retAge < 55 ? ' (age 58)' : ' (about 3 years after you stopped working)'}. It stays locked in Stability until then. EPF rules change: check them each year.` })
  }
  for (const it of items) {
    if (it.kind !== 'other' || !/fixed deposit|^fd$/i.test(it.holding?.investmentType || '') || /sweep/i.test(it.holding?.investmentType || '')) continue
    if (useNowIds.has(it.holding?.investmentId)) continue
    const md = dyn(it.holding).maturityDate
    const d = md ? new Date(md) : null
    if (!d || isNaN(d)) continue
    const days = (d - today) / 864e5
    const nm = it.holding?.investmentName || 'An FD'
    if (days < 0) out.push({ type: 'warn', text: `${nm} (${L(it.value)}) matured on ${dmy(d)}. Press Received in Other investments: the money refills Income.` })
    else if (days <= 365) out.push({ type: 'info', text: `${nm} (${L(it.value)}) matures on ${dmy(d)}. Then press Received: the money refills Income.` })
  }
  return out
}
