import { describe, it, expect } from 'vitest'
import { bestWorst, buildReport, buildTxns, cardsOf, CATS, facetsOf, fyOf, investGroups, picked, yearsOf } from './report'
import { classesOf } from './assetClasses'
import { reportTables } from './reportTables'
import { buildOthers, marketTotals } from '../pages/investments/others/model'

const M = [{ memberId: 'A', memberName: 'Ravi Verma' }, { memberId: 'B', memberName: 'Ananya Verma' }, { memberId: 'C', memberName: 'Aarav Verma' }], NOW = new Date(2027, 0, 1)
const H = [{ portfolioId: 'P1', schemeCode: '1', fundName: 'Flexi', units: 10, investment: 1000, currentValue: 1500 }, { portfolioId: 'P1', schemeCode: '2', fundName: 'Liquid Fund', units: 5, investment: 500, currentValue: 520 }, { portfolioId: 'P2', schemeCode: '1', fundName: 'Flexi', units: 4, investment: 400, currentValue: 600 }]
const MFP = [{ portfolioId: 'P1', portfolioName: 'Long term', ownerId: 'A', status: 'Active', totalInvestment: 1400, realizedPL: 100 }, { portfolioId: 'P2', portfolioName: 'Kids', ownerId: 'B', status: 'Active', totalInvestment: 400, realizedPL: 0 }]
const STP = [{ portfolioId: 'S1', portfolioName: 'Zerodha', ownerId: 'A', status: 'Active' }], STH = [{ portfolioId: 'S1', symbol: 'TCS', companyName: 'TCS Ltd', quantity: 1, totalInvestment: 3000, currentValue: 2700 }]
const OI = [{ investmentId: 'O1', investmentName: 'SBI FD', investmentType: 'Fixed Deposit', status: 'Active', familyMemberId: 'A', investedAmount: 1000, currentValue: 1100 }, { investmentId: 'O2', investmentName: 'HDFC FD', investmentType: 'Fixed Deposit', status: 'Active', familyMemberId: 'B', investedAmount: 2000, currentValue: 2100 },
  { investmentId: 'O3', investmentName: 'Coins', investmentType: 'Physical Gold', status: 'Active', familyMemberId: '', investedAmount: 500, currentValue: 900 }, { investmentId: 'O4', investmentName: 'Old FD', investmentType: 'Fixed Deposit', status: 'Matured', familyMemberId: 'A', investedAmount: 1, currentValue: 9999 }]
const LOANS = [{ liabilityId: 'L1', liabilityType: 'Home Loan', lenderName: 'SBI', status: 'Active', familyMemberId: 'A', outstandingBalance: 5000, emiAmount: 100, interestRate: 8 }, { liabilityId: 'L2', liabilityType: 'Car Loan', lenderName: 'HDFC', status: 'Closed', familyMemberId: 'B', outstandingBalance: 700 }]
const view = (keep = () => true) => ({ ports: MFP.filter(keep).map((p) => { const pos = H.filter((h) => h.portfolioId === p.portfolioId).map((h) => ({ key: `${p.portfolioId}${h.schemeCode}`, h, pid: p.portfolioId, code: h.schemeCode, base: h.fundName, tag: 'Direct · Growth', value: h.currentValue, cost: h.investment, realised: 0, moneyIn: h.investment, units: h.units, nav: 1, xirr: 0.1, cagr: 0.1 })); return { id: p.portfolioId, p, name: p.portfolioName, platform: '', value: pos.reduce((s, x) => s + x.value, 0), moneyIn: p.totalInvestment, realised: p.realizedPL, pos } }), tot: { xirr: 0.12, cagr: 0.11 } })
const stocks = { ports: STP.map((p) => ({ id: p.portfolioId, p, name: p.portfolioName, platform: '', value: 2700, pos: STH.map((h) => ({ key: 'S1TCS', h, code: h.symbol, name: h.companyName, value: h.currentValue, cost: h.totalInvestment, realised: 0, units: 1, price: 2700, xirr: -0.1, cagr: null })) })), tot: { xirr: -0.1 } }
const rows = buildOthers({ list: OI, liabilities: LOANS, now: NOW }).rows
const all = (x = {}) => buildReport({ members: M, mf: view(), stocks, others: rows, loans: LOANS, splits: { 1: { Equity: 90, Debt: 9.9 } }, now: NOW, ...x })
const add = (o) => Object.values(o).reduce((s, v) => s + v, 0)

describe('the figures', () => {
  it('are the ones Home and All investments show', () => {
    const r = all(), m = marketTotals({ mfPortfolios: MFP, mfHoldings: H, stockPortfolios: STP, stockHoldings: STH }), cat = (k) => r.cats.find((c) => c.key === k)
    expect([cat('mf').value, cat('mf').invested, cat('mf').profit]).toEqual([m.mf.value, m.mf.invested, m.mf.profit]); expect([cat('stocks').value, cat('stocks').invested, cat('stocks').profit]).toEqual([m.stocks.value, m.stocks.invested, m.stocks.profit])
    expect(r.total.assets).toBe(m.mf.value + m.stocks.value + 1100 + 2100 + 900); expect(r.total.net).toBe(r.total.assets - 5000)
  })
  it('add up: every person, every type, every class, every line', () => {
    const r = all(), T = r.statement.totals
    expect(add(T.assets.by)).toBe(T.assets.total); expect(add(T.net.by)).toBe(T.net.total); expect(T.net.total).toBe(T.assets.total - T.loans.total); expect(r.statement.assets.reduce((s, l) => s + l.total, 0)).toBe(T.assets.total)
    for (const l of [...r.statement.assets, ...r.statement.loans]) { expect(add(l.by)).toBeCloseTo(l.total); expect(l.items.reduce((s, x) => s + x.value, 0)).toBeCloseTo(l.total) }
    expect(r.classes.reduce((s, c) => s + c.value, 0)).toBeCloseTo(T.assets.total); for (const c of r.classes) expect(add(c.by)).toBeCloseTo(c.value); expect(r.persons.reduce((s, p) => s + p.value, 0)).toBe(T.assets.total); expect(r.persons.reduce((s, p) => s + p.profit, 0)).toBeCloseTo(r.total.profit)
    expect(r.people.map((p) => p.first)).toEqual(['Ravi', 'Ananya', 'No name'])   // Aarav has nothing; the coins have no person
  })
  it('a split that does not add up to 100 is still the whole fund', () => { const c = classesOf({ funds: [{ schemeCode: '1', currentValue: 1000 }], splits: { 1: { Equity: 90, Debt: 9.9 } } }); expect(add(c)).toBeCloseTo(1000); expect(classesOf({ others: [{ investmentType: 'Recurring Deposit', currentValue: 5 }, { investmentType: 'Cash / Savings', currentValue: 7 }] })).toMatchObject({ Debt: 5, Cash: 7, Other: 0 }) })
})

describe('picking', () => {
  it('people', () => { const r = all({ pick: ['B'], mf: view((p) => p.ownerId === 'B') }); expect(r.people.map((p) => p.first)).toEqual(['Ananya']); expect(r.total.assets).toBe(600 + 2100); expect(r.total.owed).toBe(0); expect(all({ pick: ['C'], mf: view(() => false), stocks: null }).people.map((p) => p.first)).toEqual(['Aarav']) })
  it('some investments: no loans, so no net worth of a part', () => { const r = all({ src: { deposits: ['O1'] }, mf: view(() => false), stocks: null }); expect(r.some).toBe(true); expect(r.total.assets).toBe(1100); expect(r.statement.loans).toEqual([]); expect(r.statement.totals.net.total).toBe(1100); expect(r.loans.length).toBe(1) })
  it('types of a kind, loans and policies', () => { expect(all({ sub: { 'k:gold': ['Digital Gold'] } }).cats.some((c) => c.key === 'gold')).toBe(false); expect(all({ sub: { loan: ['Car Loan'] } }).loans).toEqual([]); const p = [{ policyId: '1', policyType: 'Health', company: 'Star', memberId: 'A', status: 'Active', sumAssured: 5 }, { policyId: '2', policyType: 'Term Life', company: 'HDFC', memberId: 'A', status: 'Active', sumAssured: 9 }]; expect(all({ policies: p, sub: { cover: ['Health'] } }).policies.map((x) => x.id)).toEqual(['1']); expect(all({ policies: p, sub: { insurer: ['HDFC'] } }).policies.map((x) => x.id)).toEqual(['2']) })
  it('what the filter offers, and what is picked', () => {
    const f = facetsOf({ mfPortfolios: MFP, mfHoldings: H, stockPortfolios: STP, stockHoldings: STH, rows }); expect(f.map((c) => [c.key, c.value, c.items.length])).toEqual([['mf', 2620, 2], ['stocks', 2700, 1], ['deposits', 3200, 2], ['gold', 900, 1]])
    expect([picked({}, 'mf', 'x'), picked({ mf: 1 }, 'mf', 'x'), picked({ mf: 1 }, 'epf', 'x'), picked({ mf: ['P1'] }, 'mf', 'P2'), picked({ '-': 1 }, 'mf', 'P1')]).toEqual([true, true, false, false, false])
  })
})

describe('the details of each fund, stock, type and portfolio', () => {
  const CAPS = { 1: { Large: 60, Mid: 30, Small: 10 } }, r = all({ capSplits: CAPS, capOf: () => 'Large' }), sumBy = (l, k) => l.reduce((s, x) => s + (x.by[k] || 0), 0)
  it('add up to the whole, for every size and every asset', () => {
    for (const c of r.caps) { expect(sumBy(r.capEach, c.name)).toBeCloseTo(c.value); expect(sumBy(r.capPorts, c.name)).toBeCloseTo(c.value) }
    for (const c of r.classes) { expect(sumBy(r.classEach, c.name)).toBeCloseTo(c.value); expect(sumBy(r.classPorts, c.name)).toBeCloseTo(c.value) }
    expect(r.classEach.reduce((s, x) => s + x.total, 0)).toBeCloseTo(r.total.assets)
  })
  it('one line for a fund held in two portfolios, and one for each type', () => {
    const f = r.capEach.find((x) => x.name === 'Flexi'); expect(f.n).toBe(2); const eq = 2100 * (90 / 99.9); expect(f.total).toBeCloseTo(eq); expect(f.by.Mid).toBeCloseTo(eq * 0.3)
    expect(r.classEach.map((x) => x.name)).toEqual(['Deposits', 'Stocks', 'Flexi', CATS.find((c) => c.key === 'gold').name, 'Liquid Fund']); expect(r.classPorts.map((x) => x.name)).toEqual(expect.arrayContaining(['Long term', 'Kids', 'Zerodha']))
  })
  it('market cap of funds only, or of stocks only', () => {
    const m = all({ capSplits: CAPS, capOf: () => 'Large', sub: { capIn: ['mf'] } }), s = all({ capSplits: CAPS, capOf: () => 'Large', sub: { capIn: ['stocks'] } }), t = (x) => x.caps.reduce((a, c) => a + c.value, 0)
    expect(s.caps.map((c) => [c.name, c.value])).toEqual([['Large', 2700]]); expect(t(m) + t(s)).toBeCloseTo(t(r)); expect(m.picks.capIn.map((x) => x.id)).toEqual(['mf', 'stocks']); expect(m.capEach.every((x) => x.cat === 'mf')).toBe(true); expect(m.total.assets).toBe(r.total.assets)
  })
  it('each portfolio has the profit of what is in it', () => { expect(r.ports.map((q) => [q.name, q.value, q.profit])).toEqual([['Zerodha', 2700, -300], ['Long term', 2020, 620], ['Kids', 600, 200]]); expect(r.ports.reduce((s, q) => s + q.profit, 0)).toBeCloseTo(r.cats.filter((c) => ['mf', 'stocks'].includes(c.key)).reduce((s, c) => s + c.profit, 0)) })
  it('the same tables in the PDF and the Excel file', () => {
    const t = (sub) => reportTables({ r: all({ capSplits: CAPS, capOf: () => 'Large', sub }), parts: ['top', 'net', 'types'], f: { sub } }), by = (l, k) => l.find((x) => x.key === k)
    const a = t({ netEach: ['each'], topEach: ['cls', 'cap'], size: ['Mid'], typesEach: ['best'] }); expect(a.map((x) => x.key)).toEqual(['alloc', 'allocEach', 'caps', 'capsEach', 'net', 'types']); expect(by(a, 'types').pair.map((x) => x.title)).toEqual(['Best so far', 'Weakest so far'])
    expect(by(a, 'net').rows.filter((x) => x.kind === 'item').length).toBe(r.statement.assets.concat(r.statement.loans).reduce((s, l) => s + l.items.length, 0)); expect(by(a, 'capsEach').title).toBe('Mid cap: where it is'); expect(by(a, 'capsEach').rows.map((x) => x.cells[0])).toEqual(['Flexi', 'Total'])
    for (const x of a) for (const row of x.rows) if (row.kind !== 'head') expect(row.cells.length).toBe(x.cols.length)
    expect(by(a, 'allocEach').rows.at(-1).cells.at(-2)).toBeCloseTo(r.total.assets); expect(t({}).map((x) => x.key)).toEqual(['alloc', 'caps', 'net', 'types']); expect(by(t({}), 'types').pair).toBe(undefined)
  })
  it('the investments, each once: every group is the sum of its rows, and a portfolio of its funds', () => {
    for (const g of ['type', 'who']) {
      const l = investGroups(r, g), rows = l.flatMap((x) => x.rows), near = (x, list) => { for (const k of ['value', 'profit', 'invested']) expect(list.reduce((s, y) => s + y[k], 0)).toBeCloseTo(x[k]) }
      for (const x of l) near(x, x.rows)
      for (const q of rows.filter((x) => x.items)) near(q, q.items)
      near(r.total, rows); const all2 = rows.flatMap((x) => x.items || [x]).map((x) => x.id); expect(all2.length).toBe(r.holdings.length + r.booked.length); expect(new Set(all2).size).toBe(all2.length)
    }
    expect(investGroups(r, 'type', { mf: 0.1, stocks: 0.2 }).map((g) => [g.key, g.vs, g.rows.map((x) => x.name)]).slice(0, 2)).toEqual([['mf', 0.1, ['Long term', 'Kids']], ['stocks', 0.2, ['Zerodha']]])
    expect(investGroups(r, 'who').map((g) => g.name)).toEqual(r.persons.map((p) => p.name)); expect(investGroups(r, 'type')[0].rows[0].count).toMatch(/^\d funds?$/)
  })
  it('Excel has each fund on one line, with its portfolio beside it', () => {
    for (const g of ['type', 'who']) { const x = reportTables({ r, parts: ['inv'], f: { group: g }, flat: true })[0], v = x.cols.findIndex((c) => c.t === 'Value'), sum = (k) => x.rows.filter((y) => y.kind === k).reduce((s, y) => s + (y.cells[v] || 0), 0); expect(sum('item')).toBeCloseTo(r.total.assets); expect(sum('group')).toBeCloseTo(r.total.assets) }
  })
  it('the cards, by person and by type: everything once, and every card adds up', () => {
    const P = [{ policyId: '1', policyType: 'Health', company: 'Star', policyName: 'Family', memberId: 'A', premium: 10, sumAssured: 500, status: 'Active' }, { policyId: '2', policyType: 'Term Life', company: 'HDFC', memberId: 'C', sumAssured: 900, status: 'Active' }], x = all({ policies: P }), ids = (l) => l.flatMap((c) => c.tables).filter((t) => t.key !== 'loans' && t.key !== 'cover').flatMap((t) => t.groups.flatMap((g) => g.rows.map((y) => y.id))).sort()
    const every = [...x.holdings, ...x.booked].map((h) => h.id).sort(), who = cardsOf(x, 'who'), type = cardsOf(x, 'type'); expect(ids(who)).toEqual(every); expect(ids(type)).toEqual(every)
    for (const c of who) { const of = (k) => c.tables.filter((t) => k(t.key)).reduce((s, t) => s + t.total, 0); expect(of((k) => k !== 'loans' && k !== 'cover')).toBeCloseTo(c.assets); expect(of((k) => k === 'loans')).toBeCloseTo(c.owed); expect(c.net).toBeCloseTo(c.assets - c.owed) }
    for (const c of type.filter((y) => x.cats.some((k) => k.key === y.key))) expect(c.tables[0].total).toBeCloseTo(x.cats.find((k) => k.key === c.key).value)
    for (const t of [...who, ...type].flatMap((c) => c.tables)) { expect(t.cols.length).toBe(5); for (const g of t.groups) for (const y of [...(g.name ? [g] : []), ...g.rows]) expect(y.cells.length).toBe(5); for (const g of t.groups.filter((y) => y.name && y.id !== 'closed')) expect(g.rows.reduce((s, y) => s + (y.cells[4] || 0), 0)).toBeCloseTo(g.cells[4]) }
    // someone with only a policy has a card; a policy is with the one who holds it, or with the one asked for that it covers
    expect(who.find((c) => c.person === 'C').tables.map((t) => t.key)).toEqual(['cover']); expect(cardsOf(x, 'who', { inv: true, loans: false, cover: false }).flatMap((c) => c.tables.map((t) => t.key)).some((k) => k === 'loans' || k === 'cover')).toBe(false); expect(cardsOf(x, 'who', { inv: false, loans: false, cover: false })).toEqual([])
  })
  it('the PDF has the cards of the page: a band, then its tables', () => {
    for (const g of ['who', 'type']) {
      const t = reportTables({ r, parts: ['details'], f: { group: g } }), cards = cardsOf(r, g); expect(t.filter((x) => x.band).map((x) => x.title)).toEqual(cards.map((c) => c.name)); expect(t.length).toBe(cards.reduce((s, c) => s + 1 + c.tables.length, 0)); expect(t[0].band).toBe(true)
      for (const x of t.filter((y) => !y.band)) { expect(x.rows.length).toBeGreaterThan(0); for (const row of x.rows) expect(row.cells.length).toBe(x.cols.length) }
    }
    const y = reportTables({ r, parts: ['types'], f: { sub: { typesEach: ['best'] } } })[0]; expect(y.rows.at(-1).cells[y.cols.findIndex((c) => c.t === 'Value')]).toBeCloseTo(r.total.value); expect(y.pair.length).toBe(2)
  })
})

describe('transactions and the rest', () => {
  const P = (s) => { const [d, m, y] = s.split('/').map(Number); return new Date(y, m - 1, d) }
  it('years run from April to March', () => { expect([fyOf(new Date(2026, 3, 1)), fyOf(new Date(2027, 2, 31)), fyOf(new Date(2027, 3, 1))]).toEqual(['2026-27', '2026-27', '2027-28']) })
  it('one list, the newest first, in words', () => {
    const t = buildTxns({ mfTransactions: [{ transactionId: '1', portfolioId: 'P1', date: '05/04/2026', type: 'BUY', transactionType: 'SIP', fundCode: '1', fundName: 'Flexi', units: 1, price: 10, totalAmount: 10 }, { transactionId: '2', portfolioId: 'P1', date: '05/03/2026', type: 'SELL', transactionType: 'SWITCH', fundCode: '1', fundName: 'Flexi', units: 1, price: 10, totalAmount: 10, gainLoss: 3 }, { transactionId: '3', portfolioId: 'ZZ', date: '05/03/2026', type: 'BUY' }], stockTransactions: [{ transactionId: '4', portfolioId: 'S1', date: '06/04/2026', type: 'BUY', symbol: 'TCS', companyName: 'TCS Ltd', quantity: 2, pricePerShare: 5, totalAmount: 10 }], ports: view().ports, sports: stocks.ports, parse: P, known: (id) => id })
    expect(t.map((x) => [x.what, x.fy, x.who])).toEqual([['Stock buy', '2026-27', 'A'], ['SIP', '2026-27', 'A'], ['Switch out', '2025-26', 'A']])
    expect(yearsOf(t, '').rows.length).toBe(2); expect(yearsOf(t, 'all').label).toBe('All years'); expect(yearsOf(t, ['2025-26']).rows.length).toBe(1); expect(yearsOf(t, ['1999-00']).cur).toEqual(['2026-27'])
  })
  it('best and weakest never share a holding', () => { const { best, worst } = bestWorst(all().holdings); expect(best.length + worst.length).toBe(4); expect(best.some((x) => worst.includes(x))).toBe(false); expect(worst[0].name).toBe('TCS Ltd') })
  it('the tables: the same totals, and no empty columns', () => {
    const t = reportTables({ r: all(), parts: ['top', 'net', 'inv', 'loans', 'cover', 'txns'] }), net = t[2], inv = t[3]; expect(t.map((x) => x.key)).toEqual(['alloc', 'caps', 'net', 'inv', 'loans'])
    expect(net.cols.map((c) => c.t)).toEqual(['Assets', 'Ravi', 'Ananya', 'No name', 'Family']); expect(net.rows.at(-1).cells).toEqual(['Net worth', -180 + 1000, 2700, 900, 4420]); expect(inv.rows.at(-1).cells[inv.cols.findIndex((c) => c.t === 'Value')]).toBe(9420); expect(inv.cols.map((c) => c.t)).not.toContain('Benchmark')
    for (const x of t) for (const row of x.rows) if (row.kind !== 'head') expect(row.cells.length).toBe(x.cols.length)
  })
})
