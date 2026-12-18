// The Family safety plan's numbers, all from the app's own data: Income & expenses (what the home spends, whose income),
// Insurance, Loans, Goals (the emergency fund, what all goals need today), Need money (the quick money, safest first),
// the investments, and what only the family knows (utils/safetyPlan.js). null while the data is loading.
import { useMemo } from 'react'
import { useData } from '../../../context/DataContext'
import { useAuth } from '../../../context/AuthContext'
import { useBudget } from '../../../hooks/useBudget'
import { useGoalsPlan } from '../../../hooks/useGoalsPlan'
import { computeGoalsPlan, computeGoalPool } from '../../../utils/goalsCompute'
import { useGoalPool } from '../../../hooks/useGoalPoolSync'
import { usePlanChecks } from '../../../hooks/usePlanChecks'
import { perMonth, EARNED } from '../../../utils/budget'
import { readSafety, documentList, documentCounts, loanChoices, termPlan, isKid, isOpenLoan, placeAsk } from '../../../utils/safetyPlan'
import { HEALTH_LOW } from '../../../utils/planChecks'
import { moneySources, rankSources, borrowOptions, marketOf } from '../../../utils/needMoney'
import { resolvePortfolioOwners } from '../../../utils/fundsDashboard'
import { lockedValues } from '../../../utils/goalSetAside'
import { allGoalsToday } from '../../../utils/familyRoad'
import { withPortfolioSip, monthlyContribution, CONTRIB_TYPES_RE } from '../../../utils/portfolioSip'
import { emergencyOf, isHealth, isLife } from '../../../data/insuranceEmergency'
import { formatINR } from '../../../data/familyData'
import { isLent, lentNow } from '../../../utils/moneyLent'

const num = (v) => Number(v) || 0
const on = (x) => x && x.status !== 'Inactive'
// Other Investments still held (as net worth counts them): not Sold, Matured or Inactive
const held = (x) => x && (!x.status || x.status === 'Active')
// quick money, safest first: cash, an FD that matures in time, liquid and arbitrage funds, the steadier funds, an FD broken
const SAFE_KINDS = new Set(['cash', 'fd-due', 'liquid', 'arbitrage', 'debt', 'fd-break'])
const RETIRE = /^(epf|vpf|ppf|nps|scss|atal)/i
const GOLD = /gold|silver/i
const DEPOSIT = /fixed deposit|^fd\b|recurring|^rd\b|post office|kvp|nsc|bond|sukanya|^ssy\b/i
const PROPERTY = /real estate|property|land|house|flat|plot/i
const dynOf = (d) => { if (d && typeof d === 'object') return d; try { return JSON.parse(d || '{}') || {} } catch { return {} } }

/** the family's data as it would be with one person's SIPs and monthly contributions stopped (their portfolios: mine) */
function withoutSips(d, who, mine) {
  return { ...d,
    mfHoldings: (d.mfHoldings || []).map((h) => (mine.has(h.portfolioId) ? { ...h, ongoingSIP: 0, sipAmount: 0 } : h)),
    mfPortfolios: (d.mfPortfolios || []).map((p) => (mine.has(p.portfolioId) ? { ...p, sipTarget: 0 } : p)),
    mfTransactions: (d.mfTransactions || []).filter((t) => !(mine.has(t.portfolioId) && /SIP/i.test(t.transactionType || ''))),
    otherInvList: (d.otherInvList || []).map((i) => (i.familyMemberId === who && monthlyContribution(i) > 0 ? { ...i, dynamicFields: { ...dynOf(i.dynamicFields), monthlyContribution: 0 } } : i)),
  }
}

// an earner with no term cover: what stops, and what the family would need, in the list's own words
function withNumbers(items, terms) {
  return (items || []).map((it) => {
    const x = it.key.startsWith('ins:term:') && terms.find((t) => t.none && t.who === it.who)
    if (!x || !(x.income > 0)) return it
    const nm = String(x.name || '').trim().split(/\s+/)[0] || 'this earner'
    const need = x.tp.needed >= 1000 ? ` The family would need about ${formatINR(Math.round(x.tp.needed))}` : ' The rest of the income would carry the home'
    return { ...it, detail: `If something happens to ${nm}, ₹${Math.round(x.income).toLocaleString('en-IN')} a month stops.${need}` }
  })
}

export function useSafetyModel() {
  const { settings, members, insurancePolicies, liabilityList, otherInvList, mfHoldings, mfPortfolios, mfTransactions, stockHoldings, stockPortfolios,
    investmentAccounts, banks, goalList, assetAllocations, goalPortfolioMappings, stockTransactions } = useData()
  const { user } = useAuth()
  const budget = useBudget()
  const { plan } = useGoalsPlan()
  const pool = useGoalPool()
  const checks = usePlanChecks()
  return useMemo(() => safetyModel({ settings, members, insurancePolicies, liabilityList, otherInvList, mfHoldings, mfPortfolios, mfTransactions, stockHoldings,
    stockPortfolios, investmentAccounts, banks, goalList, assetAllocations, goalPortfolioMappings, stockTransactions, user, budget, plan, pool, checks }),
  [settings, members, insurancePolicies, liabilityList, otherInvList, mfHoldings, mfPortfolios, mfTransactions, stockHoldings, stockPortfolios,
    investmentAccounts, banks, goalList, assetAllocations, goalPortfolioMappings, stockTransactions, user, budget, plan, pool, checks])
}

/** the same, from plain data (the hook's inputs): budget = useBudget(), plan = the goals plan, checks = { items } */
export function safetyModel({ settings, members, insurancePolicies, liabilityList, otherInvList, mfHoldings, mfPortfolios, mfTransactions, stockHoldings, stockPortfolios,
  investmentAccounts, banks, goalList, assetAllocations, goalPortfolioMappings, stockTransactions, user, budget, plan, pool, checks, now = new Date() }) {
  if (!settings || !members || !mfHoldings || !otherInvList || !budget.ready) return null
  const s = readSafety(settings)
  const people = members.filter(on)
  const byId = Object.fromEntries(members.map((m) => [m.memberId, m]))
  const nameOf = (id) => byId[id]?.memberName || ''
  const others = (otherInvList || []).filter(held)

  // ── insurance: the biggest cover first ──
  const pols = (insurancePolicies || []).filter((p) => (p.status || 'Active') === 'Active').map((p) => ({ ...p, em: emergencyOf(p) }))
  const big = (a, b) => num(b.sumAssured) - num(a.sumAssured)
  const health = pols.filter((p) => isHealth(p.policyType)).sort(big)
  const healthCover = health.reduce((t, p) => t + num(p.sumAssured), 0)
  const healthLow = healthCover > 0 && healthCover < HEALTH_LOW
  const term = pols.filter((p) => isLife(p.policyType)).sort(big)

  // ── goals: the emergency fund, and what all goals need today on top of what they have ──
  const goals = plan?.goals || []
  const efp = goals.find((p) => p.goal.goalType === 'Emergency Fund')
  const ef = efp ? { has: Math.max(0, Math.min(num(efp.has), num(efp.target))), target: num(efp.target), name: efp.goal.goalName } : null
  const all = allGoalsToday(goals)
  const goalsShort = Math.max(0, all.need - all.has)
  // the goals the equity is for (so the plan can say why it is not sold), the biggest first
  const equityGoals = all.rows.filter((r) => r.eq > 1000 && r.p.goal.goalType !== 'Emergency Fund').sort((a, b) => b.eq - a.eq).map((r) => r.p.goal.goalName)
  const shortGoals = all.rows.map((r) => ({ name: r.p.goal.goalName, short: Math.max(0, r.need - Math.min(num(r.p.has), r.need)), ef: r.p.goal.goalType === 'Emergency Fund', ret: !!r.p.isRet }))
    .filter((g) => g.short > 1000).sort((a, b) => b.short - a.short)

  // ── quick money, safest first (the order Need money uses when the market is not good) ──
  const owners = resolvePortfolioOwners(mfPortfolios, investmentAccounts, members)
  const locked = lockedValues({ ...(pool?.aside || {}), ...(pool?.held || {}) }, goalList || [])
  const src = moneySources({ mfHoldings, mfPortfolios: owners, mfTransactions, stockHoldings, stockPortfolios, otherInvList, member: 'all',
    needBy: new Date(now.getTime() + 3 * 864e5), now, locked })
  const market = marketOf(src.sources.filter((x) => x.cls === 'equity' || x.cls === 'stock'))
  const order = rankSources(src, market.state).order.filter((x) => x.value >= 1)   // the same order as Need money today
  const safeTotal = order.filter((x) => SAFE_KINDS.has(x.cls)).reduce((t, x) => t + x.value, 0)
  // beyond the emergency fund (its money is in these funds too): what keeps paying once it is used
  const safeAfterEf = Math.max(0, safeTotal - (ef?.has || 0))
  const growthTotal = order.filter((x) => !SAFE_KINDS.has(x.cls)).reduce((t, x) => t + x.value, 0)
  const borrow = borrowOptions(src.sources)

  // ── SIPs and monthly contributions going in, by whose they are (EPF and VPF come out of the salary) ──
  const ownerOf = Object.fromEntries(owners.map((p) => [p.portfolioId, p.ownerId]))
  const sipBy = {}
  const addSip = (who, v) => { if (v > 0) sipBy[who || 'family'] = (sipBy[who || 'family'] || 0) + v }
  for (const h of withPortfolioSip(mfHoldings, mfPortfolios, mfTransactions) || []) if (num(h.units) > 0 && h.portfolioId in ownerOf) addSip(ownerOf[h.portfolioId], num(h.ongoingSIP))
  for (const i of others) if (CONTRIB_TYPES_RE.test(i.investmentType || '') && !/^(epf|vpf)\b/i.test(i.investmentType || '')) addSip(i.familyMemberId, monthlyContribution(i))
  const sipAll = Object.values(sipBy).reduce((t, v) => t + v, 0)

  // ── income: from work, by whose it is (it stops with the person); rent, pension and the rest carry on ──
  const t = budget.t
  const liveIncome = budget.b.income.filter(budget.live)
  const incomeBy = {}
  let incomeAll = 0
  for (const r of liveIncome) {
    const v = perMonth(r)
    incomeAll += v
    if (EARNED.has(r.kind) && r.member) incomeBy[r.member] = (incomeBy[r.member] || 0) + v
  }
  const unknownWhose = liveIncome.filter((r) => EARNED.has(r.kind) && !r.member).length
  // income from work that does not say whose it is: not counted as carrying on when someone's income stops
  const unknownIncome = liveIncome.filter((r) => EARNED.has(r.kind) && !r.member).reduce((t, r) => t + perMonth(r), 0)
  // if one person's income stops for a while: the others' income against what the home spends (EMIs and premiums in)
  const earners = people.filter((m) => incomeBy[m.memberId] > 0).map((m) => {
    const own = incomeBy[m.memberId], rest = incomeAll - own - unknownIncome
    const pause = Math.min(sipAll, Math.max(0, t.out + sipAll - rest))   // SIPs to pause so nothing else is touched
    const gap = Math.max(0, t.out - rest)                                // still short with every SIP paused
    return { id: m.memberId, name: m.memberName, own, rest, pause, gap, efMonths: gap > 0 && ef?.target > 0 ? Math.floor(ef.target / gap) : null }
  }).sort((a, b) => b.gap - a.gap || b.own - a.own)

  // ── loans, the dearest first, and each term cover's order ──
  const loans = loanChoices(liabilityList, s.loans)
  // the Insurance form keeps the nominee as a member's id; older policies have the name typed in
  const nomineeOf = (v) => { const t = String(v || '').trim(); return byId[t]?.memberName || t }
  // whose cover it is: the policy's member, or (older policies) the member named on it
  const whoOf = (p) => p.memberId || members.find((x) => String(x.memberName || '').trim() && String(x.memberName).trim() === String(p.insuredMember || '').trim())?.memberId || ''
  const byWho = {}
  for (const p of term) {
    const who = whoOf(p)
    // a child's life policy is not there to replace an income (someone earning is not a child here); a removed
    // member's policy is not a plan of its own
    if (who && byId[who] && ((isKid(byId[who], now) && !(incomeBy[who] > 0)) || byId[who].status === 'Inactive')) continue
    ;(byWho[who || p.policyId] ||= []).push(p)
  }
  // every earning grown-up gets a plan, covered or not: with no cover it shows what the family would need
  for (const x of people) if (incomeBy[x.memberId] > 0 && !byWho[x.memberId]) byWho[x.memberId] = []
  // a life policy's premium stops once it pays: the home spends that much less
  const premOf = (p) => budget.auto.find((r) => r.key === `ins:${p.policyId}`)?.month || 0
  // year by year until the first retirement, if `who` passes away: what the home spends (each line only while it runs,
  // each EMI until the loan ends, their own life premiums gone) and what the others earn (each while it runs: a spouse's
  // salary until their own retirement), in today's money; with each loan's EMI that year, so a closed loan comes off
  const m0 = now.getFullYear() * 12 + now.getMonth()
  // the part of year k (12 months from now on) a line still runs: until December of its last year (or of its person's
  // retirement year), or until the month a loan ends
  const part = (endMonth, k) => (endMonth == null ? 1 : Math.max(0, Math.min(12, endMonth - (m0 + 12 * k))) / 12)
  const lineEnd = (r) => {
    if (budget.gone?.(r)) return -Infinity
    const y = r.till === 'retire' ? (budget.by?.[r.member] || budget.retireYear) : /^\d{4}$/.test(String(r.till || '')) ? +r.till : null
    return y ? (y + 1) * 12 : null
  }
  const seriesFor = (who, ownPrem, years) => Array.from({ length: years }, (_, k) => {
    const sum = (l) => l.reduce((t, r) => { const e = lineEnd(r); return t + (e === -Infinity ? 0 : perMonth(r) * part(e, k)) }, 0)
    let spend = sum(budget.b.expenses)
    const emis = {}
    for (const r of budget.auto) {
      if (r.group === 'emi') emis[r.key.slice(4)] = r.month * part(r.endMonth ?? null, k)
      if (r.group === 'premium' && !ownPrem.has(r.key)) spend += r.month
    }
    // their income, and income from work that does not say whose, are not counted as carrying on
    const income = sum(budget.b.income.filter((r) => !(EARNED.has(r.kind) && (!r.member || r.member === who))))
    return { spend, income, emis }
  })
  const terms = Object.entries(byWho).map(([key, ps]) => {
    const p = ps[0] || null, who = p ? whoOf(p) : key
    const cover = ps.reduce((t, x) => t + num(x.sumAssured), 0)
    const lifePrem = ps.reduce((t, x) => t + premOf(x), 0)
    const rest = incomeAll - (incomeBy[who] || 0) - unknownIncome, restSips = sipAll - (sipBy[who] || 0)
    // what the goals need today once this person's SIPs stop: the goals worked out again without them
    const mine = new Set(Object.keys(ownerOf).filter((id) => ownerOf[id] === who))
    let short = goalsShort, shortList = shortGoals
    // their SIPs and monthly contributions (EPF and VPF too: they stop with the salary) stop: the goals worked out again
    if (sipBy[who] > 0 || others.some((i) => i.familyMemberId === who && monthlyContribution(i) > 0)) {
      const d2 = withoutSips({ goalList, mfHoldings, stockHoldings, otherInvList, assetAllocations, mfPortfolios, mfTransactions, settings, stockPortfolios, members,
        investmentAccounts, goalPortfolioMappings, stockTransactions }, who, mine)
      const all2 = allGoalsToday(computeGoalsPlan(d2, computeGoalPool(d2))?.plan?.goals || [])
      short = Math.max(0, all2.need - all2.has)
      shortList = all2.rows.map((r) => ({ name: r.p.goal.goalName, short: Math.max(0, r.need - Math.min(num(r.p.has), r.need)) })).filter((g) => g.short > 1000).sort((a, b) => b.short - a.short)
    }
    // the home's gap is covered until the first retirement (the retirement goal pays after that), at least 5 years
    const years = budget.retireYear ? Math.max(5, budget.retireYear - now.getFullYear()) : 15
    // a loan's own cover pays it only when its borrower dies: in anyone else's plan it is closed or kept like the rest
    const mineLoans = loanChoices(liabilityList, s.loans, who)
    const tp = termPlan({ cover, loans: mineLoans, goalsShort: short, spend: t.out - lifePrem, income: rest, sips: restSips, years,
      series: seriesFor(who, new Set(ps.map((x) => `ins:${x.policyId}`)), years) })
    const passes = others.filter((i) => i.familyMemberId === who && /^(epf|vpf|nps)\b/i.test(i.investmentType || '') && num(i.currentValue) > 0)
    const next = people.find((m) => m.memberId !== who && !isKid(m) && incomeBy[m.memberId] > 0)
    const companies = [...new Set(ps.map((x) => x.company || x.policyName).filter(Boolean))]
    return { key, p, ps, who, none: !ps.length, name: nameOf(who), nominee: p ? nomineeOf(p.nominee) : '', loans: mineLoans, tp, rest, restSips, passes, next, short, shortList, companies,
      income: incomeBy[who] || 0, word: ps.length && ps.every((x) => /term/i.test(x.policyType || '')) ? 'term cover' : 'life cover', untilYear: now.getFullYear() + years }
  })

  // ── where the money is ──
  const val = (x) => num(x.currentValue)
  const mfVal = {}
  for (const h of mfHoldings) if (num(h.units) > 0) mfVal[h.portfolioId] = (mfVal[h.portfolioId] || 0) + num(h.currentValue)
  const accounts = {}
  for (const p of owners) {
    const v = mfVal[p.portfolioId] || 0
    if (v < 1) continue
    const a = (investmentAccounts || []).find((x) => x.accountId === p.investmentAccountId)
    const key = a?.accountId || p.investmentAccountId || p.portfolioId
    const row = (accounts[key] ||= { key, name: a?.platformBroker || a?.accountName || p.investmentAccountName || 'Mutual funds', who: p.ownerId, ports: [], value: 0 })
    row.ports.push({ name: String(p.portfolioName || '').replace(/^PFL-/, ''), value: v })
    row.value += v
  }
  const mf = Object.values(accounts).sort((a, b) => b.value - a.value)
  const stocks = (stockPortfolios || []).filter(on).map((p) => {
    const hs = (stockHoldings || []).filter((h) => h.portfolioId === p.portfolioId && num(h.quantity) > 0)
    return { key: p.portfolioId, name: p.investmentAccountName || p.portfolioName || 'Demat', who: p.ownerId, n: hs.length, value: hs.reduce((t, h) => t + val(h), 0) }
  }).filter((x) => x.value >= 1)
  const bankRows = (banks || []).filter((b) => b && b.status !== 'Inactive').map((b) => ({ key: b.accountId, name: b.bankName || b.accountName, branch: b.branchName || '', type: b.accountType || '', who: b.memberId }))
  const kind = (re) => others.filter((i) => re.test(i.investmentType || '') && val(i) >= 1)
  const retire = kind(RETIRE), gold = kind(GOLD).filter((i) => !RETIRE.test(i.investmentType || ''))
  const deposits = kind(DEPOSIT).filter((i) => !RETIRE.test(i.investmentType || '') && !GOLD.test(i.investmentType || ''))
  const property = kind(PROPERTY)
  // money lent: who owes the family, worked out today (the family needs who, how much, when, and how to reach them)
  const lent = others.filter(isLent).map((i) => ({ i, s: lentNow(i) })).filter((x) => x.s.owed > 0).sort((a, b) => b.s.owed - a.s.owed)
  const used = new Set([...retire, ...gold, ...deposits, ...property, ...lent.map((x) => x.i)].map((i) => i.investmentId))
  const rest = others.filter((i) => !used.has(i.investmentId) && val(i) >= 1)
  const owe = (liabilityList || []).filter(isOpenLoan)
  const sum = (l, f) => l.reduce((t, x) => t + f(x), 0)
  const money = {
    mf, stocks, banks: bankRows, deposits, retire, gold, property, rest, owe, lent,
    have: sum(mf, (x) => x.value) + sum(stocks, (x) => x.value) + sum(others, val),
    owes: sum(owe, (l) => num(l.outstandingBalance)),
    ask: (i) => (placeAsk(i) && !String(s.where?.[i.investmentId] || '').trim() && s.knows?.[i.investmentId] !== 'yes' ? placeAsk(i) : ''),
  }

  // ── documents ──
  const list = documentList({ members, policies: insurancePolicies, loans: liabilityList, otherInvList, accounts: investmentAccounts, need: s.need, extra: s.extra, have: s.docs, skip: s.skip })
  const counts = documentCounts(list, s.docs, s.knows)
  const me = String(user?.email || '').toLowerCase()
  const folderOwner = String(s.folder?.owner || '').toLowerCase()
  const canUpload = !s.folder?.id || !folderOwner || folderOwner === me
  const sharedNames = (s.folder?.shared || []).map(nameOf).filter(Boolean)

  // the person Family view shows the plan to: the spouse, or another grown-up
  const spouse = people.find((m) => /spouse|wife|husband|partner/i.test(m.relationship || '')) || people.find((m) => !isKid(m) && !/^self$/i.test(m.relationship || ''))

  return { s, people, nameOf, health, healthCover, healthLow, term, terms, ef, all, goalsShort, equityGoals, shortGoals, market: market.state, order, safeTotal, safeAfterEf, growthTotal, borrow, sipBy, sipAll, t,
    incomeAll, incomeBy, earners, unknownWhose, unknownIncome, loans, money, started: budget.started, docs: { list, counts, canUpload, sharedNames, folderOwner },
    checks: withNumbers(checks.items, terms), checksDone: checks.done || [], spouse, me }
}
