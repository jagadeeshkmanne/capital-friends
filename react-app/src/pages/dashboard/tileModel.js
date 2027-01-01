// Home's tiles: one for each place in the app, each with its key number, one line under it, and an orange count of the
// things waiting there (what to do or decide is listed above them, in Needs you: needsModel.js) (the Action Items for that page and the details only you can add there). Tap a tile: its page.
// Pure: the numbers come in, the tiles go out (HomeTiles.jsx draws them, tileModel.test.js checks them). Not named
// homeTiles.js: a Mac does not tell that name from HomeTiles.jsx, and the build would take the wrong one.
import { formatINR } from '../../data/familyData'
import { allGoalsToday } from '../../utils/familyRoad'
import { goalStatus } from '../../utils/goalStatus'
import { BENCH, against } from '../../utils/benchmarks'
import { exactINR, loanMonthsLeft, monthFromNow, yearlyPremium } from '../accounts/accountKit'

const LIFE = ['Term Life', 'Life Insurance']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const L = (v) => formatINR(Math.round(v || 0))
const signed = (v) => `${v >= 0 ? '+' : '−'}${formatINR(Math.abs(Math.round(v)))}`
const pct1 = (p) => `${p < 0 ? '−' : ''}${Math.abs(p).toFixed(1)}%`
const fr = (p) => `${p < 0 ? '−' : ''}${Math.abs(p * 100).toFixed(1)}%`
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const monYear = (d) => {
  const t = new Date(d)
  return Number.isNaN(t.getTime()) ? '' : `${MON[t.getMonth()]} ${t.getFullYear()}`
}

/** A short amount for a phone tile, where "₹16.15 L short" would not fit: ₹16 L, ₹4.6 L, ₹1.3 Cr, ₹38K */
export function compactINR(v) {
  const n = Math.abs(Math.round(v || 0))
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(n >= 1e8 ? 0 : 1).replace(/\.0$/, '')} Cr`
  if (n >= 1e5) return `₹${n >= 1e6 ? Math.round(n / 1e5) : (n / 1e5).toFixed(1).replace(/\.0$/, '')} L`
  if (n >= 1000) return `₹${Math.round(n / 1000)}K`
  return `₹${n}`
}

/** Which tile an Action Item counts on (its badge): the page where it is done */
export function tileOfAction(it) {
  const g = it?.group, key = String(it?.key || '')
  if (g === 'funds') return 'mf'
  if (g === 'insurance') return 'insurance'
  if (g === 'reminders') return 'reminders'
  if (g === 'other') return 'other'
  if (g === 'loans') return 'loans'
  if (g === 'checkup') return String(it.to || '').startsWith('/accounts/budget') ? 'income' : 'checkup'
  if (g === 'goals') return key.startsWith('goal:ef:') ? 'ef' : key.startsWith('ret:') ? 'retire' : 'goals'
  return null
}

/** The mutual funds against the indexes, over the same dates (as Mutual Funds › vs index): null while the NAV line is
 *  not there yet; { state: 'wait' } while the indexes load; { state: 'none' } when none can be compared. */
export function vsIndexOf(nav, hs) {
  const series = nav?.series
  if (!series || series.length < 2) return null
  if (!hs) return { state: 'wait' }
  const from = series[0].t, to = series[series.length - 1].t
  const byYear = (to - from) / (365.25 * 86400) >= 1.9
  const pts = BENCH.map((b) => {
    const c = against(hs.get(b.code), series, from, to)
    const v = c ? (byYear ? c.idxYr : c.idx) : null, y = c ? (byYear ? c.youYr : c.you) : null
    return v == null || y == null ? null : { name: b.name, v, y }
  }).filter(Boolean)
  if (!pts.length) return { state: 'none' }
  return { state: 'ok', beat: pts.filter((p) => p.y > p.v).length, of: pts.length, you: pts[0].y,
    n50: (pts.find((p) => p.name === 'Nifty 50') || pts[0]).v, byYear, pts: pts.map(({ name, v }) => ({ name, v })) }
}

/**
 * The tiles, in four groups of four.
 * data: Home's numbers (Dashboard.jsx); xirr: the mutual funds' XIRR (a fraction) or null;
 * budget: { t: budgetTotals, has: any income or expense line added }; plan: { items, counts, pct, ready } (usePlanChecks);
 * actions: the Action Items; goals: { plans, todo } (useGoalsPlan, for the member shown); vs: vsIndexOf's answer;
 * checkup: { yes, total, score }, or { wait: true } while the saved answers are read; upcoming: reminders due in the next 30 days [{ title, days }];
 * lastImport: the date of the last CAMS import (useLastImport) or null.
 * Each tile: { key, icon, color, name, label (phone), value, short (phone), sub, tone, neg, muted, act, badge, to }.
 */
export function buildTiles({ data = {}, xirr = null, budget = {}, plan = {}, actions = [], goals = {}, vs = null, checkup = null, upcoming = [], lastImport = null, now = new Date() }) {
  // the orange counts: the Action Items for each page, and the details only you can add there
  const count = {}
  const add = (k, n) => { if (k && n) count[k] = (count[k] || 0) + n }
  for (const it of actions || []) add(tileOfAction(it), 1)
  const pc = plan.counts || {}
  add('insurance', pc.insurance); add('income', pc.budget); add('loans', pc.loans); add('goals', pc.goals); add('other', pc.other)
  const tile = (key, icon, color, name, label, to, rest) => ({ key, icon, color, name, label, to, badge: count[key] || 0, tone: '', ...rest })

  // ── Family ──
  const pol = data.activeInsurance || []
  const cover = (types) => pol.filter((p) => types.includes(p.policyType)).reduce((s, p) => s + (Number(p.sumAssured) || 0), 0)
  const life = cover(LIFE), health = cover(['Health'])
  const prem = pol.reduce((s, p) => s + yearlyPremium(p), 0)
  const insurance = tile('insurance', 'ShieldCheck', '#22d3ee', 'Insurance', 'Insurance', '/accounts/insurance', !pol.length
    ? { value: 'Not added', short: 'Add', sub: 'Term life and health cover', muted: true }
    : { value: life ? `${L(life)} life cover` : health ? `${L(health)} health cover` : plural(pol.length, 'policy', 'policies'),
        short: life ? compactINR(life) : health ? compactINR(health) : String(pol.length),
        sub: [life && health ? `${L(health)} health` : life ? 'No health cover' : health ? 'No life cover' : '', prem > 0 ? `${L(prem)} a year` : ''].filter(Boolean).join(' · ') })

  const loanList = data.activeLiabilities || []
  let loanSub = ''
  if (loanList.length === 1) {
    const l = loanList[0], m = loanMonthsLeft(l.outstandingBalance, l.emiAmount, l.interestRate)
    loanSub = Number(l.emiAmount) > 0 ? `EMI ${exactINR(Number(l.emiAmount))}${m === Infinity ? ' · below its interest' : m != null ? ` · ends ${monthFromNow(m, now)}` : ''}` : 'No EMI added'
  } else if (loanList.length > 1) loanSub = `${plural(loanList.length, 'loan')}${data.totalEMI > 0 ? ` · EMI ${exactINR(data.totalEMI)} a month` : ''}`
  const loans = tile('loans', 'CreditCard', '#fb7185', 'Loans', 'Loans', '/accounts/loans', !loanList.length
    ? { value: 'No loans', short: 'None', sub: 'Home, car or personal loans', muted: true }
    : { value: L(data.totalLiabilities), short: L(data.totalLiabilities), sub: loanSub, neg: true })

  const t = budget.t || {}
  // everyone has retired: what the home spends above its income comes out of savings, as planned
  const retPlans = (goals.plans || []).filter((p) => p.isRet), fromSavings = retPlans.length > 0 && retPlans.every((p) => p.years <= 0)
  const income = tile('income', 'HandCoins', '#fbbf24', 'Income & expenses', 'Income', '/accounts/budget', !budget.has || !(t.income > 0 || t.out > 0)
    ? { value: 'Not added', short: 'Add', sub: 'Monthly income and spending', muted: true }
    : { value: t.income > 0 ? `${L(t.income)} in a month` : 'No income added', short: t.income > 0 ? L(t.income) : 'Add',
        sub: `Spends ${L(t.out)}${t.income > 0 ? ` · ${t.spare >= 0 ? `${L(t.spare)} left` : `${L(-t.spare)} ${fromSavings ? 'from savings' : 'short'}`}` : ''}`, tone: t.income > 0 && t.spare < 0 && !fromSavings ? 'warn' : '' })

  const todoN = (plan.items || []).length
  const safety = tile('safety', 'ShieldPlus', '#34d399', 'Safety plan', 'Safety plan', todoN ? '/accounts/safety?tab=act' : '/accounts/safety', !plan.ready
    ? { value: '…', short: '…', sub: 'Working it out' }
    : { value: `${plan.pct}% protected`, short: `${plan.pct}%`, sub: todoN ? `${plural(todoN, 'thing')} only you can add` : 'Every step is written down',
        tone: todoN ? 'warn' : 'up', badge: todoN })

  // ── Investments ──
  const gain = (pl, invested, x) => {
    if (!(invested > 0)) return { sub: '', tone: '' }
    return { sub: `${signed(pl)} · ${x != null && Number.isFinite(x) ? `XIRR ${(x * 100).toFixed(1)}%` : pct1((pl / invested) * 100)}`, tone: pl >= 0 ? 'up' : 'down' }
  }
  const mf = tile('mf', 'PieChart', '#8b5cf6', 'Mutual Funds', 'Mutual Funds', data.mfCurrentValue > 0 ? '/investments/mutual-funds' : '/import', data.mfCurrentValue > 0
    ? { value: L(data.mfCurrentValue), short: L(data.mfCurrentValue), ...gain(data.mfPL, data.mfInvested, xirr) }
    : { value: 'Not added', short: 'Import', sub: 'Import your CAMS statement', muted: true })
  const stocks = tile('stocks', 'CandlestickChart', '#818cf8', 'Stocks', 'Stocks', '/investments/stocks', data.stkCurrentValue > 0
    ? { value: L(data.stkCurrentValue), short: L(data.stkCurrentValue), ...gain(data.stkPL, data.stkInvested, null) }
    : { value: 'Not added', short: 'Add', sub: 'Trades from your broker', muted: true })
  const other = tile('other', 'Gem', '#2dd4bf', 'Other investments', 'Others', '/investments/other', data.otherCurrentValue > 0
    ? { value: L(data.otherCurrentValue), short: L(data.otherCurrentValue), ...(Math.abs(Number(data.otherPL) || 0) >= 1 ? gain(data.otherPL, data.otherInvested, null)
        : { sub: (data.otherKinds || []).length ? `${data.otherKinds.slice(0, 3).join(', ')}${data.otherKinds.length > 3 ? ` +${data.otherKinds.length - 3} more` : ''}` : 'Values as you entered them', tone: '' }) }
    : { value: 'Not added', short: 'Add', sub: 'Gold, FDs, EPF, PPF, property', muted: true })

  // ── Goals: all of them together (one pot of money), the emergency fund, retirement, and debt against equity ──
  const plans = goals.plans || []
  const all = allGoalsToday(plans)
  const step = (goals.todo?.steps || []).find((s) => s.t === 'short')
  const shortAll = all.short > 1000
  const onlyRet = shortAll && plans.every((p) => (p.isRet && p.years <= 0) || !(goalStatus(p, now).short > 1000))   // no salary to add money from
  const coverAll = all.need > 0 ? Math.min(100, Math.floor((all.has / all.need) * 100)) : 100
  const goalsT = tile('goals', 'Target', '#f472b6', 'All goals', 'All goals', '/goals', !plans.length
    ? { value: 'No goals yet', short: 'Add', sub: 'Education, a home, retirement', muted: true }
    : { value: `${L(all.has)} of ${L(all.need)}`, short: shortAll ? `${coverAll}%` : 'On track',
        sub: step && onlyRet ? `Retirement is ${L(all.short)} short` : step ? (step.sip > 0 ? `${L(step.sip)} a month more in SIPs` : `Add ${L(step.lump)} once`) : shortAll ? `${L(all.short)} short` : 'All they need today',
        tone: shortAll ? 'warn' : 'up' })

  const one = (p) => {
    const r = all.rows.find((x) => x.p === p)
    const need = r ? r.need : 0, has = p.has || 0
    return { need, has, full: !(goalStatus(p, now).short > 0), pct: need > 0 ? Math.min(99, Math.floor((has / need) * 100)) : 0 }
  }
  const efP = plans.find((p) => p.goal?.goalType === 'Emergency Fund')
  let ef
  if (!efP) ef = tile('ef', 'LifeBuoy', '#38bdf8', 'Emergency fund', 'Emergency', '/goals', { value: 'Not set', short: 'Set up', sub: 'Months of spending, kept safe', muted: true })
  else {
    const e = one(efP)
    ef = tile('ef', 'LifeBuoy', '#38bdf8', 'Emergency fund', 'Emergency', `/goals/plan/${encodeURIComponent(efP.goal.goalId)}`, {
      value: `${L(e.has)} of ${L(e.need)}`, short: e.full ? 'Ready' : `${e.pct}%`,
      sub: e.full ? 'Ready, in safe money' : step?.efSip > 0 ? `Refills slowly, ${L(step.efSip)} a month` : `${L(e.need - e.has)} to refill`, tone: e.full ? 'up' : 'warn' })
  }
  const retP = plans.find((p) => p.isRet)
  let retire
  if (!retP) retire = tile('retire', 'TreePalm', '#4ade80', 'Retirement', 'Retirement', '/goals', { value: 'Not set', short: 'Set up', sub: 'The years after work', muted: true })
  else {
    const r = one(retP), when = monYear(retP.goal.targetDate), gs = goalStatus(retP, now)
    retire = tile('retire', 'TreePalm', '#4ade80', when ? `Retirement · ${when}` : 'Retirement', 'Retirement', `/goals/plan/${encodeURIComponent(retP.goal.goalId)}`, gs.retired
      ? { value: L(r.has), short: compactINR(r.has), sub: 'Retired: income from its buckets' }
      : { value: `${L(r.has)} of ${L(r.need)}`, short: r.full ? 'On track' : `${r.pct}%`,
          sub: r.full ? 'All it needs today' : `${r.pct}% of what it needs today`, tone: r.full ? 'up' : '' })
  }
  let mix
  if (!plans.length || !(all.need > 0)) mix = tile('mix', 'Scale', '#60a5fa', 'Debt and equity', 'Debt · equity', '/goals', { value: '—', short: '—', sub: 'Shows once goals need money', muted: true })
  else {
    const tiny = Math.max(1000, all.need * 0.005)
    const d = all.debtHave - all.debtNeed, e = all.eqHave - all.eqNeed
    const says = (name, x) => (Math.abs(x) < tiny ? `${name} has enough` : x < 0 ? `${name} ${L(-x)} short` : `${name} ${L(x)} more than needed`)
    const first = d < -tiny || !(e < -tiny) ? ['Debt', d, 'Equity', e] : ['Equity', e, 'Debt', d]
    const ok = Math.abs(d) < tiny && Math.abs(e) < tiny
    const share = all.need > 0 ? Math.round((all.debtNeed / all.need) * 100) : 0
    mix = tile('mix', 'Scale', '#60a5fa', 'Debt and equity', 'Debt · equity', '/goals', ok
      ? { value: 'On target', short: 'On target', sub: `${share}% debt · ${100 - share}% equity, as planned`, tone: 'up' }
      : { value: says(first[0], first[1]).replace(' more than needed', ' extra'), short: first[1] < 0 ? `${compactINR(-first[1])} short` : `${compactINR(first[1])} extra`,
          sub: says(first[2], first[3]) })
  }

  // ── Insights and tools ──
  const vsT = tile('vs', 'ChartColumn', '#c084fc', vs?.state === 'ok' && vs.byYear ? 'vs index · % a year' : 'vs index', 'vs index', '/investments/mutual-funds?tab=perf', vs?.state === 'ok'
    ? { value: `Beat ${vs.beat} of ${vs.of}`, short: `Beat ${vs.beat} of ${vs.of}`, sub: `You ${fr(vs.you)} · Nifty 50 ${fr(vs.n50)}`, tone: vs.beat * 2 >= vs.of ? 'up' : '' }
    : vs?.state === 'wait'
      ? { value: '…', short: '…', sub: 'Comparing with the indexes' }
      : { value: '—', short: '—', sub: data.mfCurrentValue > 0 ? 'Not enough history yet' : 'Shows once you have funds', muted: true })
  const holds = (data.mfCurrentValue || 0) + (data.stkCurrentValue || 0) + (data.otherCurrentValue || 0) > 0
  const need = tile('need', 'Banknote', '#fcd34d', 'Need money', 'Need money', '/need-money', holds
    ? { value: 'What to sell first', short: 'Plan it', sub: 'and when it reaches your bank', act: true }
    : { value: '—', short: '—', sub: 'Shows once money is added', muted: true })
  const up = upcoming || []
  const when = (d) => (d <= 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`)
  const rem = tile('reminders', 'Bell', '#fbbf24', 'Reminders', 'Reminders', '/reminders', up.length
    ? { value: `${up.length} in 30 days`, short: `${up.length} due`, sub: `${up[0].title} · ${when(up[0].days)}` }
    : { value: 'Nothing due', short: 'None due', sub: 'SIPs, premiums, FDs, EMIs' })
  const chk = tile('checkup', 'ClipboardCheck', '#34d399', 'Financial Checkup', 'Checkup', '/health-check', checkup?.wait
    ? { value: '…', short: '…', sub: 'Reading your answers' }
    : checkup
    ? { value: `${checkup.score}% score`, short: `${checkup.score}%`, sub: `${checkup.yes} of ${checkup.total} checks passed`, tone: checkup.score >= 70 ? 'up' : '' }
    : { value: 'Take the checkup', short: 'Start', sub: '7 quick questions' })
  // the last CAMS statement: a month or more ago, import again (the funds' units and transactions come from it)
  const ago = lastImport ? Math.max(0, Math.floor((now - lastImport) / 86400000)) : null
  const on = lastImport ? `${lastImport.getDate()} ${MON[lastImport.getMonth()]}` : ''
  const imp = tile('import', 'FileUp', '#fb923c', 'Import statements', 'Import', '/import', lastImport
    ? { value: `Last on ${on}`, short: on, sub: ago > 35 ? 'Over a month ago · import again' : 'CAMS statement · broker trades', tone: ago > 35 ? 'warn' : '' }
    : { value: 'Import', short: 'Import', sub: 'CAMS statement · broker trades' })

  return [
    { key: 'family', title: 'Family', tiles: [insurance, loans, income, safety] },
    { key: 'invest', title: 'Investments', tiles: [mf, stocks, other, vsT] },
    { key: 'goals', title: 'Goals', tiles: [goalsT, ef, retire, mix] },
    { key: 'tools', title: 'Tools', tiles: [need, rem, chk, imp] },
  ]
}
