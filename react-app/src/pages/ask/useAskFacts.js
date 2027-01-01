// What the chat answers from: the same figures the app's own pages work out, for the whole family. Worked out only while the chat is
// open, each time from today's data. The app's own answers are in utils/ask.js; what Gemini may see of these facts, in codes, is in utils/askAI.js.
import { useMemo, useState } from 'react'
import { useData } from '../../context/DataContext'
import { useFamily } from '../../context/FamilyContext'
import { useBudget } from '../../hooks/useBudget'
import { useFundNav } from '../../hooks/useFundNav'
import { useGoalPool } from '../../hooks/useGoalPoolSync'
import { useGoalsPlan } from '../../hooks/useGoalsPlan'
import { useNews } from '../../hooks/useNews'
import { usePlanChecks } from '../../hooks/usePlanChecks'
import useReminders from '../../hooks/useReminders'
import useSpending from '../../hooks/useSpending'
import { useBenchHistories } from '../../utils/benchmarks'
import { classesOf, splitsOf } from '../../utils/assetClasses'
import { LTCG_FREE, taxInfo, taxOn } from '../../utils/familyTax'
import { useTaxHarvest } from '../../hooks/useTaxHarvest'
import { allGoalsToday } from '../../utils/familyRoad'
import { resolvePortfolioOwners } from '../../utils/fundsDashboard'
import { lockedValues } from '../../utils/goalSetAside'
import { isClosedPortfolio } from '../../utils/mfClosed'
import { borrowOptions, emiFor, marketOf, moneySources, rankSources, takeMoney } from '../../utils/needMoney'
import { progressOf } from '../../utils/planChecks'
import { buildReport } from '../../utils/report'
import { withCardBills } from '../../utils/spending'
import { lastsYears } from '../../utils/bucketCheck'
import { LIFE_EXPECTANCY } from '../../utils/retirementSwr'
import { getRetirementExpenseBasis } from '../../utils/retirementBuckets'
import { birthOf } from '../../utils/safetyPlan'
import { useSafetyModel } from '../accounts/safety/useSafetyModel'
import { vsIndexOf } from '../dashboard/tileModel'
import { parseD, useMFView } from '../investments/mf/model'
import { useFundExtras } from '../investments/mf/useFundExtras'
import { buildOthers } from '../investments/others/model'
import { buildStocks } from '../investments/stocks/model'

const NO = [], num = (v) => Number(v) || 0, DAY = 864e5

export default function useAskFacts() {
  const d = useData(), { familyMembers } = useFamily(), [now] = useState(() => new Date())
  const { mfPortfolios, mfHoldings, mfTransactions, stockPortfolios, stockHoldings, stockTransactions, otherInvList, liabilityList, insurancePolicies, investmentAccounts, assetAllocations, goalList, members, banks } = d
  const loaded = !!(mfHoldings && otherInvList && liabilityList && insurancePolicies && familyMembers)

  // the investments, as Reports puts them together
  const broker = useMemo(() => new Map((investmentAccounts || NO).map((a) => [a.accountId, a.platformBroker || ''])), [investmentAccounts])
  const mfData = useMemo(() => (mfPortfolios || NO).filter((p) => p.status !== 'Inactive').map((p) => ({ ...p, platform: broker.get(p.investmentAccountId) || '', holdings: (mfHoldings || NO).filter((h) => h.portfolioId === p.portfolioId), closed: isClosedPortfolio(p, mfHoldings || NO, mfTransactions || NO) })), [mfPortfolios, mfHoldings, mfTransactions, broker])
  const mf = useMFView({ portfolioData: mfData }), extra = useFundExtras(mf, mfTransactions)
  const stocks = useMemo(() => buildStocks({ now, portfolioData: (stockPortfolios || NO).filter((p) => p.status !== 'Inactive').map((p) => ({ ...p, platform: broker.get(p.investmentAccountId) || '', holdings: (stockHoldings || NO).filter((h) => h.portfolioId === p.portfolioId), txns: (stockTransactions || NO).filter((t) => t.portfolioId === p.portfolioId) })) }), [stockPortfolios, stockHoldings, stockTransactions, broker, now])
  const others = useMemo(() => buildOthers({ list: otherInvList, liabilities: liabilityList }).rows, [otherInvList, liabilityList]), splits = useMemo(() => splitsOf(assetAllocations), [assetAllocations])
  const r = useMemo(() => buildReport({ members: familyMembers || NO, mf, closed: mfData.filter((p) => p.closed), stocks, others, loans: liabilityList || NO, policies: insurancePolicies || NO, splits, now }), [familyMembers, mf, mfData, stocks, others, liabilityList, insurancePolicies, splits, now])

  // the plans and the checks
  const { plan, todo } = useGoalsPlan(), goals = useMemo(() => ({ all: allGoalsToday(plan?.goals || NO), todo }), [plan, todo])
  const safe = useSafetyModel(), { items, done, ready } = usePlanChecks(), checks = useMemo(() => ({ items, ready, pct: progressOf(items, done).pct }), [items, done, ready]), budget = useBudget(), news = useNews(), due = useReminders()

  // a retirement: what it pays a month when it starts, in today's money too, and how long the money then lasts (as the Goals pages work it out)
  const retire = useMemo(() => (p) => {
    const g = p.goal, b = getRetirementExpenseBasis(g), pay = num(b.monthlyExpense), from = new Date(g.targetDate), yrs = Math.max(0, (from - now) / DAY / 365.25), rise = Number.isFinite(Number(g.expectedInflation)) && g.expectedInflation !== '' && g.expectedInflation != null ? Number(g.expectedInflation) : 0.06, retired = yrs === 0
    const years = pay > 0 ? lastsYears(retired ? num(p.has) : num(p.target), pay, rise, 0.08, b.at) : 0, born = birthOf((members || NO).find((x) => x.memberId === g.familyMemberId)), age = born ? (retired ? now : from).getFullYear() - born.getFullYear() : null
    return { pay, today: pay / (1 + rise) ** yrs, rise, years, retired, untilAge: age && years && years < 60 ? age + years : null, plan: LIFE_EXPECTANCY }
  }, [now, members])

  // the funds against the indexes, as on Mutual Funds
  const nav = useFundNav(null), [hs] = useBenchHistories(), vs = useMemo(() => vsIndexOf(nav.data, hs), [nav.data, hs])
  const funds = useMemo(() => mf.funds.map((q) => ({ code: q.code, name: q.base || q.short, house: q.house, value: q.value, cost: q.cost, xirr: q.xirr, below: q.below, kind: extra.kind(q.code), vs: extra.vs(q.code) })), [mf, extra])

  // selling funds: the gain of each person, from units held over a year and under it (funds taxed as equity only)
  const tax = useMemo(() => {
    const info = taxInfo({ mfHoldings: mfHoldings || NO, mfTransactions: mfTransactions || NO, today: now }), by = new Map(), funds = {}
    for (const q of mf.ports) for (const x of q.pos) {
      const eq = classesOf({ funds: [x.h], splits }).Equity; if (!(x.value > 0) || eq / x.value < 0.65) continue
      const i = info[`${x.pid}::${x.code}`]; if (!i) continue
      const o = by.get(q.p.ownerId) || { who: q.p.ownerId, name: q.owner, long: 0, short: 0 }; o.long += x.value * i.oldShare * i.gOld; o.short += x.value * (1 - i.oldShare) * i.gNew; by.set(q.p.ownerId, o)
      const f = (funds[x.code] ||= { long: 0, short: 0 }); f.long += x.value * i.oldShare * i.gOld; f.short += x.value * (1 - i.oldShare) * i.gNew
    }
    const from = new Date(now.getFullYear() - (now.getMonth() < 3 ? 1 : 0), 3, 1), sold = (l) => (l || NO).reduce((s, t) => { const at = parseD(t.date); return at && at >= from ? s + num(t.gainLoss ?? t.realizedGain) : s }, 0)
    return { free: LTCG_FREE, funds, people: [...by.values()].map((o) => ({ ...o, all: taxOn({ ltGain: o.long, stGain: o.short }) })).sort((a, b) => b.long - a.long), booked: sold(mfTransactions), from }
  }, [mf, splits, mfHoldings, mfTransactions, now])

  const harvest = useTaxHarvest().everyone

  // what could be taken out, with the same rules as Need money
  const pool = useGoalPool(), locked = useMemo(() => lockedValues({ ...pool.aside, ...pool.held }, goalList || NO), [pool.aside, pool.held, goalList])
  const need = useMemo(() => {
    if (!mfHoldings || !otherInvList) return null
    const src = moneySources({ mfHoldings, mfPortfolios: resolvePortfolioOwners(mfPortfolios, investmentAccounts, members), mfTransactions, stockHoldings, stockPortfolios, otherInvList, member: 'all', needBy: new Date(now.getTime() + 3 * DAY), now, locked })
    const market = marketOf(src.sources.filter((s) => s.cls === 'equity' || s.cls === 'stock')), ranked = rankSources(src, market.state)
    return { market, usable: ranked.order.reduce((t, s) => t + s.value, 0), borrow: borrowOptions(src.sources), take: (amount) => takeMoney(ranked.order, amount, {}), emi: emiFor }
  }, [mfHoldings, mfPortfolios, mfTransactions, stockHoldings, stockPortfolios, otherInvList, investmentAccounts, members, now, locked])

  const SP = useSpending(), spend = useMemo(() => ({ ready: SP.ready, failed: !!SP.error, list: SP.ready ? withCardBills(SP.list, SP.accounts) : NO }), [SP.ready, SP.error, SP.list, SP.accounts])
  const people = useMemo(() => (familyMembers || NO).map((x) => { const born = birthOf((members || NO).find((q) => q.memberId === x.memberId) || x); return { id: x.memberId, name: x.memberName, rel: x.relationship, kid: born ? now.getFullYear() - born.getFullYear() < 18 : null } }), [familyMembers, members, now])
  return useMemo(() => ({ loaded, now, people, r, others, mfTxns: mfTransactions || NO, mf, funds, vs, stocks, goals, safe, checks, budget, news, tax, harvest, need, spend, due, retire, banks: banks || NO }), [loaded, now, people, r, others, mfTransactions, mf, funds, vs, stocks, goals, safe, checks, budget, news, tax, harvest, need, spend, due, retire, banks])
}
