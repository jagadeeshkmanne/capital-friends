import { describe, expect, it } from 'vitest'
import { INSURED, TOPICS, amountIn, answer, money, named, suggest, topicOf, understand } from './ask.js'

const S = { m: money, n: (x) => x }, now = new Date(2027, 0, 10), words = (a) => JSON.stringify(a), BAD = /undefined|NaN|null|Infinity|\[object|1970/
// a family with a bit of everything, only what the answers read
const facts = (o = {}) => {
  const holdings = [{ cat: 'deposits', name: 'HDFC Bank FD', tag: 'Fixed Deposit', who: 'A', value: 528400 }, { cat: 'deposits', name: 'HDFC Bank RD', tag: 'Recurring Deposit', who: 'A', value: 100000 }, { cat: 'deposits', name: 'SBI FD', tag: 'Fixed Deposit', who: 'A', value: 400000 }]
  return { loaded: true, now, banks: [], r: { total: { assets: 10000000, owed: 2000000, net: 8000000, profit: 2500000, pct: 33.3, emi: 20000 }, classes: [{ name: 'Equity', pct: 60, value: 6000000 }, { name: 'Debt', pct: 38, value: 3800000 }, { name: 'Gold', pct: 2, value: 200000 }], cats: [{ key: 'mf', name: 'Mutual funds', value: 7000000, color: '#1' }, { key: 'epf', name: 'EPF', value: 2000000, color: '#2' }], holdings,
    persons: [{ id: 'A', first: 'Ravi', name: 'Ravi V', value: 7000000 }, { id: 'B', first: 'Ananya', name: 'Ananya V', value: 3000000 }], statement: { totals: { net: { by: { A: 5000000, B: 3000000 } } } }, loans: [{ name: 'Home Loan', sub: 'SBI', value: 2000000, rate: 8.4, emi: 25000 }], policies: [{ type: 'Health', name: 'Family floater', premium: 30000, due: new Date(2027, 0, 22), end: null, paidUp: false }] },
  mf: { tot: { xirr: 0.14, cagr: 0.13, value: 7000000, moneyIn: 5000000, sip: { total: 50000 } }, ports: [{ off: [1, 2] }], funds: [{ plan: 'Direct' }, { plan: 'Regular' }] }, vs: { state: 'ok', byYear: true, you: 0.167, n50: 0.113, beat: 1, of: 2, pts: [{ name: 'Nifty 50', v: 0.113 }, { name: 'Midcap 150', v: 0.178 }] },
  funds: [{ code: '1', name: 'Parag Parikh Flexi Cap Fund', house: 'PPFAS Mutual Fund', value: 2500000, cost: 1700000, xirr: 0.15, below: 11, vs: { ahead: 0.03 } }, { code: '2', name: 'Axis Small Cap Fund', house: 'Axis Mutual Fund', value: 900000, cost: 950000, xirr: -0.04, below: 2, vs: { ahead: -0.05 } }],
  stocks: { stocks: [{ code: 'NSE:TCS', name: 'Tata Consultancy Services Ltd', value: 60000, cost: 75000, xirr: -0.05, below: 30 }, { code: 'NSE:LT', name: 'Larsen & Toubro Ltd', value: 120000, cost: 80000, xirr: 0.2, below: 4 }], tot: { value: 180000, cost: 155000, xirr: 0.06 } },
  goals: { all: { need: 5000000, has: 4500000, eqNeed: 2000000, eqHave: 2600000, debtNeed: 3000000, debtHave: 1900000, rows: [{ need: 1000000, eq: 100000, p: { has: 1000000, target: 1100000, att: { equity: 400000 }, goal: { goalName: 'House', goalType: 'Home Purchase', targetDate: '2028-06-30' } } }, { need: 3000000, eq: 1900000, p: { isRet: true, has: 3000000, target: 50000000, locked: 2000000, att: { equity: 1900000 }, goal: { goalName: 'Retirement', goalType: 'Retirement', targetDate: '2046-06-30', familyMemberName: 'Ravi V' } } }, { need: 1000000, eq: 0, p: { has: 500000, target: 1000000, att: { equity: 0 }, goal: { goalName: 'Emergency fund', goalType: 'Emergency Fund', targetDate: '2027-03-31' } } }] }, todo: { banner: { extraSip: 30000, runningSip: 50000, shortBy: 500000 } } },
  safe: { ef: { has: 60000, target: 600000 }, healthCover: 1500000, healthLow: false, terms: [{ name: 'Ravi V', none: false, income: 185000, ps: [{ sumAssured: 20000000 }], tp: { needed: 9500000 } }, { name: 'Ananya V', none: true, income: 92000, ps: [], tp: { needed: 5100000 } }] }, checks: { pct: 64, items: [{ area: 'safety' }, { area: 'goals' }], ready: true },
  budget: { t: { income: 277000, out: 125525, emiShare: 0.14 } }, news: { ready: true, mine: [{ act: true, on: '2027-01-07', title: 'SEBI order about X', about: 'You have its bond', by: 'SEBI' }] }, due: { ready: true, everyone: [{ title: 'Health insurance renewal', sub: 'Niva Bupa', amount: 30000, date: new Date(2027, 0, 22), days: 12, flow: 'out', to: '/accounts/insurance' }], missing: [] },
  tax: { free: 125000, booked: 0, from: new Date(2026, 3, 1), people: [{ name: 'Ravi V', long: 800000, short: 0, all: 84375 }] }, retire: () => ({ pay: 258000, today: 82500, rise: 0.06, years: 30, retired: false, untilAge: 88, plan: 85 }),
  need: { usable: 3000000, market: { state: 'good' }, borrow: { mf: 2000000, fd: 0 }, emi: (a) => a / 11.34, take: (a) => ({ lines: [{ name: 'SBI Liquid Fund', cls: 'liquid', take: Math.min(a, 200000), value: 200000, gain: 9000 }, { name: 'Parag Parikh Flexi Cap Fund', cls: 'equity', take: Math.max(0, Math.min(a, 2700000) - 200000), value: 2500000, gain: 800000 }, { name: 'HDFC Bank FD', cls: 'fd-break', take: 0, value: 528400, maturity: new Date(2027, 1, 10) }] }) },
  spend: { ready: true, failed: false, list: [['2026-12-03', 'Swiggy', -400, 'eating'], ['2026-12-09', 'Swiggy', -600, 'eating'], ['2026-11-09', 'Swiggy', -500, 'eating'], ['2026-12-05', 'DMart', -5000, 'groceries'], ['2026-12-01', 'Salary', 100000, 'salary'], ['2026-12-11', 'Croma', -40000, 'shopping', true]].map(([date, name, amount, cat, one], i) => ({ id: i, date, name, text: name, amount, cat, acc: 'X', who: 'A', one })) }, ...o }
}

describe('Ask AI: what the app answers itself', () => {
  it('₹ in few letters', () => { expect([0, 850, 4850, 38500, 99960, 201000, 8478018, 11197197, 528400].map(money)).toEqual(['₹0', '₹850', '₹4,850', '₹38.5K', '₹1 L', '₹2.01 L', '₹84.8 L', '₹1.12 Cr', '₹5.28 L']) })
  it('an amount in words', () => { expect(['I need 5 lakh', '2.5L', '₹3,00,000', '1 crore', '50k please', 'retire at 55', 'top 10 funds'].map(amountIn)).toEqual([500000, 250000, 300000, 10000000, 50000, 0, 0]) })
  it('a typed question finds its topic', () => {
    const key = (t) => topicOf(t)?.key ?? null
    expect(['I need 5 lakh', 'will we reach our goals?', 'is my money safe', 'what is the tax if I sell', 'how are my mutual funds', 'when will the loan end', 'will money last after retirement', 'who has what', 'what is due this week', 'summarise my financial status', 'capital of France'].map(key)).toEqual(['need', 'goals', 'risk', 'tax', 'funds', 'loans', 'retire', 'family', 'due', 'status', null])
    expect(['what is XIRR', 'meaning of NAV?', 'explain super top-up', 'SGB'].map((t) => topicOf(t).word)).toEqual(['xirr', 'nav', 'topup', 'sgb']); expect(key('what is our xirr')).toBe('funds')
  })
  it('a name: a shop, a kind of spending, a fund, a stock', () => {
    const F = facts(), u = (t) => understand(t, F)
    expect(u('how much did we spend on Swiggy').find).toEqual({ type: 'shop', ids: ['Swiggy'] }); expect(u('groceries').find).toEqual({ type: 'cat', ids: ['groceries'] }); expect(u('how is parag parikh doing').find).toEqual({ type: 'fund', ids: ['1'] }); expect(u('tcs').find).toEqual({ type: 'stock', ids: ['NSE:TCS'] })
    expect(named(F, 'how are our funds')).toBe(null); expect(u('capital of France')).toBe(null); expect(named({ loaded: false }, 'tcs')).toBe(null)
    expect(words(answer('find', F, S, u('spent on swiggy')))).toMatch(/Swiggy: ₹1,500 since Nov 2026, in 3 payments/); expect(words(answer('find', F, S, u('axis small cap')))).toMatch(/Axis Small Cap Fund: ₹9 L, down 5\.3%.*−4% a year \(XIRR\).*−5\.0 points/)
  })
  it('every topic answers, with everything and with nothing', () => {
    const none = facts({ r: { total: { assets: 0, owed: 0, net: 0, profit: 0, pct: null, emi: 0 }, classes: [], cats: [], holdings: [], persons: [], loans: [], policies: [] }, mf: { tot: {}, ports: [], funds: [] }, vs: null, funds: [], stocks: { stocks: [], tot: {} }, goals: { all: { need: 0, has: 0, rows: [] }, todo: null }, safe: null, checks: { pct: 0, items: [] }, budget: {}, news: { ready: false }, due: { ready: true, everyone: [], missing: [] }, tax: { people: [], free: 125000, from: now }, need: null, spend: { ready: false, list: [] } })
    for (const F of [facts(), none, facts({ safe: null, budget: {}, vs: null, goals: {} })]) for (const t of TOPICS) for (const x of t.key === 'need' ? [{}, { amount: 200000 }, { amount: 500000 }, { amount: 9e8 }] : t.key === 'learn' ? [{}, { word: 'xirr' }, { word: 'ef' }, { word: 'term' }, { word: 'gone' }] : [{}]) { const a = answer(t.key, F, S, x); expect(a.blocks[0].t, t.key).toBeTruthy(); expect(words(a), t.key).not.toMatch(BAD); for (const k of a.next) expect(TOPICS.some((q) => q.key === k), `${t.key} → ${k}`).toBe(true) }
    expect(answer('status', { loaded: false }, S).wait).toBe(true)
  })
  it('status: the weak spot first', () => {
    const a = answer('status', facts(), S), L = a.blocks.find((b) => b.k === 'list').items
    expect(a.blocks[0].t).toMatch(/Emergency money is the weak spot/); expect(L[0][1]).toBe('Emergency money is ₹60K'); expect(L[0][2]).toBe('Six months at home costs ₹7.53 L'); expect(words(L)).toMatch(/Health cover ends in 12 days/)
    const fine = facts({ safe: { ef: { has: 800000, target: 760000 }, healthCover: 2500000, healthLow: false, terms: [] }, goals: { all: { need: 100, has: 100, rows: [{}] } } }); fine.r.policies = []; expect(answer('status', fine, S).blocks[0].t).toBe('You are in good shape. Nothing needs work today.')
  })
  it('risks: a fall, a near goal, one bank, one fund', () => {
    const a = answer('risk', facts(), S), t = words(a), fall = a.blocks.find((b) => b.k === 'fall')
    expect(fall.now[0]).toBe('₹1 Cr'); expect(fall.then[0]).toBe('₹82 L'); expect(fall.d).toMatch(/₹18 L, 18% of your money/)
    expect(t).toMatch(/House is near, and part is still in equity.*₹4 L in equity; its plan wants ₹1 L by now/); expect(t).toMatch(/₹6\.28 L in one bank: HDFC Bank/); expect(t).not.toMatch(/one bank: SBI/); expect(t).toMatch(/25% of your money is in one fund/); expect(INSURED).toBe(500000)
    const two = facts(); two.r.holdings = [{ cat: 'deposits', name: 'HDFC Bank FD', tag: '', who: 'A', value: 400000 }, { cat: 'deposits', name: 'HDFC Bank FD', tag: '', who: 'B', value: 400000 }]; expect(words(answer('risk', two, S))).not.toMatch(/in one bank/)
  })
  it('need money: waiting for a deposit costs nothing; more than there is', () => {
    const w = (amount, o) => answer('need', facts(o), S, { amount })
    expect(w(500000).blocks[0].t).toBe('₹5 L costs nothing if it can wait until 10 Feb.'); expect(w(500000).blocks[1].items[0]).toEqual(['Wait for HDFC Bank FD', '₹5.28 L comes back on 10 Feb', '₹0', 'Costs the least']); expect(words(w(500000))).toMatch(/hospital bill, ask your health insurer first: your cover is ₹15 L/)
    expect(w(1000000).blocks[0].t).toBe('You can have ₹10 L in 2 to 3 working days.'); expect(w(1000000).blocks[1].items.map((x) => x[0])).toEqual(['₹2 L of safe money, then 1 more place', 'Borrow against your funds or FDs']); expect(w(9e8).blocks[0].t).toMatch(/more than you can take out quickly\. The most is ₹30 L/)
  })
  it('loans: the end and what a little more a month does', () => { const t = words(answer('loans', facts(), S)); expect(t).toMatch(/ends \w{3} 20\d\d/); expect(t).toMatch(/Paying ₹3,000 a month more on the home loan ends it \d+ months sooner and saves about ₹[\d.]+ L/); const hard = facts(); hard.r.loans = [{ name: 'Loan', sub: '', value: 1000000, rate: 24, emi: 15000 }]; expect(words(answer('loans', hard, S))).not.toMatch(BAD) })
  it('spending: the last whole month, and what was one-time', () => { const a = answer('spend', facts(), S); expect(a.blocks[0].t).toBe('₹46K went out in December 2026. ₹40K of it was one-time: Croma.'); expect(words(answer('spend', facts({ spend: { ready: true, list: [] } }), S))).toMatch(/Import a bank or card statement/) })
  it('for someone who does not know what to ask', () => {
    const L = suggest(facts(), S); expect(L).toHaveLength(3); expect(L.map((x) => x.key)).toEqual(['due', 'cover', 'learn']); expect(L[0].why).toBe('Health cover ends in 12 days'); expect(L[1].q).toBe('What if something happens to Ananya?')
    expect(suggest({ loaded: false }, S)).toEqual([]); const empty = facts({ safe: null }); empty.r = { total: { assets: 0, owed: 0 }, policies: [], classes: [] }; expect(suggest(empty, S)[0].key).toBe('learn')
  })
  it('hidden amounts stay hidden', () => { const H = { m: () => '₹••••', n: () => '••••' }, show = (k, x) => words(answer(k, facts(), H, x).blocks.map(({ items, ...b }) => ({ ...b, items: items?.map?.((i) => (Array.isArray(i) ? i.filter((v) => typeof v === 'string') : i)) }))); for (const t of TOPICS) expect(show(t.key, { amount: 500000 }).replace(/₹1\.25 lakh|₹1 L|₹2 L/g, ''), t.key).not.toMatch(/₹\d|Ravi|Ananya/) })
})
