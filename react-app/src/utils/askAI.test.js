import { describe, expect, it } from 'vitest'
import { askFor, calc, coder, detailsOf, factsText, loanOrInvest, lookUp, othersText, readReply, recode, whatIf } from './askAI'
import { buildOthers } from '../pages/investments/others/model'

const day = (n) => new Date(2027, 0, 1 + n)
// a family whose names are also in its goals, loans and payments
const family = () => {
  const people = [{ id: 'a', name: 'Ravi Kumar Verma', rel: 'Self' }, { id: 'b', name: 'Ananya Verma', rel: 'Spouse' }, { id: 'c', name: 'Aarav Verma', rel: 'Son', kid: true }]
  const funds = [{ code: '1', name: 'Parag Parikh Flexi Cap', house: 'PPFAS', value: 1234567, cost: 900000, xirr: 0.179, below: 1.2, kind: { type: 'Equity', sub: 'Flexi cap' }, vs: { ahead: 0.021 } }, { code: '2', name: 'Axis Small Cap', house: 'Axis', value: 345678, cost: 300000, xirr: 0.121, below: 14.3, kind: { type: 'Equity', sub: 'Small cap' }, vs: { ahead: -0.034 } }]
  const stock = { code: 'NSE:HDFCBANK', name: 'HDFC Bank', value: 222333, cost: 200000, xirr: 0.1, below: 5 }
  const goal = { p: { goal: { goalName: 'Aarav college at IIT', goalType: 'Education', targetDate: '2034-06-01' }, has: 1111222, att: { equity: 900000 } }, need: 2223334, eq: 1500000 }
  return {
    loaded: true, now: day(0), people, funds, stocks: { stocks: [stock], tot: { value: 222333, cost: 200000, xirr: 0.1 } }, mf: { tot: { value: 1580245, moneyIn: 1200000, xirr: 0.167, sip: { total: 43210 } }, ports: [], funds: [] },
    vs: { state: 'ok', byYear: true, you: 0.167, n50: 0.149, beat: 1, of: 2, pts: [{ name: 'Nifty 50', v: 0.149 }, { name: 'Nifty Midcap 150', v: 0.178 }] },
    goals: { all: { has: 1111222, need: 2223334, eqHave: 900000, eqNeed: 1500000, debtHave: 211222, debtNeed: 723334, rows: [goal] }, todo: { banner: { extraSip: 12345, shortBy: 654321, runningSip: 43210 } } },
    budget: { t: { income: 187654, out: 98765, emi: 32109, emiShare: 0.171, invest: 43210, spare: 45679 } },
    safe: { ef: { has: 60200, target: 750000 }, healthCover: 1500000, healthLow: true, terms: [{ name: 'Ravi Kumar Verma', income: 187654, none: false, ps: [{ sumAssured: 10000000 }], tp: { needed: 23456789 } }, { name: 'Ananya Verma', income: 92000, none: true, tp: { needed: 8765432 } }] },
    checks: { items: [{ area: 'safety' }], pct: 62 }, news: { ready: true, mine: [{ title: 'SEBI order about Sammaan Capital', on: '2026-12-30', act: true, about: 'You hold it' }] }, need: { usable: 456789 }, due: { ready: true, everyone: [{ kind: 'premium', title: 'LIC premium of Ravi', days: 12, date: day(12), amount: 45678, flow: 'out' }] },
    tax: { people: [{ name: 'Ananya Verma', long: 234567, short: 12340, all: 16123 }], free: 125000, from: day(-270), booked: 0 }, banks: [{ bankName: 'Karur Vysya Bank' }],
    spend: { ready: true, list: [{ date: '2026-12-04', name: 'Swiggy', amount: -1234, cat: 'food' }, { date: '2026-12-05', name: 'Suresh Landlord', amount: -25000, cat: 'rent' }, { date: '2026-12-01', name: 'Salary Infosys', amount: 187654, cat: 'salary' }] },
    r: { total: { assets: 5432100, owed: 1234000, net: 4198100, profit: 765432, pct: 21.4, emi: 32109 }, classes: [{ name: 'Equity', value: 3100000, pct: 57 }, { name: 'Debt', value: 2332100, pct: 43 }], cats: [{ key: 'mf', name: 'Mutual funds', value: 1580245 }, { key: 'deposits', name: 'Deposits', value: 800000 }],
      persons: [{ id: 'a', name: 'Ravi Kumar Verma', first: 'Ravi', value: 3432100 }, { id: 'b', name: 'Ananya Verma', first: 'Ananya', value: 2000000 }], statement: { totals: { net: { by: {} } } }, holdings: [{ cat: 'deposits', name: 'Karur Vysya Bank FD', tag: 'FD', value: 800000, who: 'a' }],
      loans: [{ name: 'Home Loan', sub: 'LIC Housing Finance', value: 1234000, rate: 8.5, emi: 32109 }], policies: [{ type: 'Term Life Insurance', company: 'HDFC Life', name: 'Click 2 Protect', premium: 23456, due: day(40) }, { type: 'Health Insurance', company: 'Star Health', name: 'Family Optima', premium: 34567, due: day(50), end: day(50) }] },
  }
}
const PRIVATE = /ravi|ananya|aarav|verma|kumar|swiggy|suresh|infosys|karur|lic housing|hdfc life|star health|optima|₹(?!1\.25 lakh|5 lakh for each person in a bank)/i, say = { m: (v) => `₹${Math.round(v).toLocaleString('en-IN')}`, n: (s) => s }

describe('what leaves the app', () => {
  it('has no name, amount, bank, insurer or shop in it', () => {
    const F = family(), C = coder(); C.sync(F); const t = factsText(F, C); expect(t).not.toMatch(PRIVATE); expect(C.leaks(t)).toEqual([])
    for (const v of [5432100, 1234567, 345678, 222333, 43210, 187654, 98765, 60200, 10000000, 23456789, 234567, 45678]) expect(t.replace(/,/g, '')).not.toContain(String(v))
    // and still says what matters
    for (const s of ['Parag Parikh Flexi Cap', 'HDFC Bank', '17.9%', '+2.1', '-3.4', 'Nifty Midcap 150 17.8%', 'college at IIT', 'June 2034', '[P2]', 'life cover none', '8.5%', 'SEBI order about Sammaan Capital', 'spouse', 'son, under 18']) expect(t).toContain(s)
  })
  it('hides what people type, in every way they type it', () => {
    const F = family(), C = coder(); C.sync(F)
    for (const q of ["Is Ravi's SIP enough?", 'can ANANYA VERMA retire at 50', 'I need 5 lakh for aarav', 'should i lend ₹2,50,000 to my friend', 'what if I put 20000 more a month', 'rs. 75000 and INR 1.5 cr', 'I spent 50k at swiggy', 'my PAN is ABCDE1234F', 'mail ravi.verma@example.com or ravi@okaxis', 'account 123456789012 in Karur Vysya Bank', 'call 98765 43210 today'])
      expect(C.leaks(C.clean(q)), `${q} → ${C.clean(q)}`).toEqual([])
    expect(C.clean('what if I put 20000 more a month for 10 years at 12.5% until 2037?')).toMatch(/^what if I put \[A\d+\] more a month for 10 years at 12\.5% until 2037\?$/)
    expect(C.clean('did we pay suresh for december?')).toMatch(/^did we pay \[N\d+\] for december\?$/); expect(C.clean('how much rent do we pay')).toBe('how much rent do we pay'); expect(C.clean('how is HDFC Bank doing?')).toBe('how is HDFC Bank doing?')
  })
  it('finds what was missed, so that it is not sent', () => {
    const C = coder(); C.sync(family()); expect(C.leaks('Ravi has it')).toEqual(['name: ravi']); expect(C.leaks('it is ₹5,000')).toEqual(['amount']); expect(C.leaks('about 5 lakh')).toEqual(['amount']); expect(C.leaks('ABCDE1234F')).toEqual(['PAN']); expect(C.leaks('₹1.25 lakh is free, 12.5% above it')).toEqual([])
  })
  it('sends the app’s own answer, the sizes and the talk before, all in codes', () => {
    const F = family(), C = coder(), m = askFor({ q: 'I need 5 lakh for Ananya, is our emergency money enough?', F, C, hit: { key: 'risk' }, talk: [{ out: 'How is [P1] doing?', raw: 'SAY: [P1] is fine.' }] })
    expect(m.leak).toEqual([]); expect(m.text).not.toMatch(PRIVATE); expect(m.text).toContain('You said: SAY: [P1] is fine.'); expect(m.text).toMatch(/WORKED OUT BY THE APP FOR THIS QUESTION/); expect(m.text).toMatch(/UNITS \(\[A1\] is 10,000\): A1=10000, /); expect(m.text).toMatch(/QUESTION: I need \[A\d+\] for \[P2\], is our emergency money enough\?$/)
  })
  it('writes a limit everyone knows in full, and gives no size that would say how much the rest is', () => {
    const F = family(); F.r.holdings.push({ cat: 'deposits', name: 'Karur Vysya Bank FD 2', tag: 'FD', value: 600000, who: 'a' }); F.tax.free = 125000
    for (const [key, s] of [['risk', 'Only ₹5 lakh for each person in a bank is insured'], ['tax', 'Each person can take ₹1.25 lakh of gain']]) { const C = coder(), m = askFor({ q: 'ok?', F, C, hit: { key } }); expect(m.text).toContain(s); expect(m.leak).toEqual([]); expect(C.amounts).not.toContain(500000); expect(C.amounts).not.toContain(125000); for (const v of [1500000, 10000000, 23456789, 234567, 16123]) expect(C.sized(C.amounts.indexOf(v) + 1), String(v)).toBe(false); const n = C.amounts.indexOf(1234567) + 1; expect(m.text).toMatch(new RegExp(`UNITS[^\\n]*A${n}=2270`)) }
  })
  it('a person called June or Gold does not stop the chat', () => { const F = family(); F.people.push({ id: 'd', name: 'June Gold Mary', rel: 'Mother' }); const m = askFor({ q: 'Is Mary covered from June?', F, C: coder(), hit: null }); expect(m.leak).toEqual([]); expect(m.text).toMatch(/QUESTION: Is \[P4\] covered from June\?$/) })
  it('keeps the same codes from one question to the next', () => { const F = family(), C = coder(); C.sync(F); const a = factsText(F, C); C.sync(F); expect(factsText(F, C)).toBe(a) })
})

describe('the other investments, and what a question names', () => {
  const other = (x) => ({ investmentCategory: 'Debt', familyMemberId: 'a', familyMemberName: 'Ravi Kumar Verma', status: 'Active', ...x })
  const LIST = [other({ investmentId: '1', investmentName: 'EPF – Ravi', investmentType: 'EPF', investedAmount: 1450000, currentValue: 1925000, dynamicFields: { interestRate: 8.25, monthlyContribution: 12000 } }),
    other({ investmentId: '2', investmentName: 'PPF – Ananya', investmentType: 'PPF', familyMemberId: 'b', familyMemberName: 'Ananya Verma', investedAmount: 0, currentValue: 0, dynamicFields: { openedOn: '2014-06-10', base: { fy: 2025, v: 812345, put: 560000 }, paid: [['2026-04-04', 60000]] } }),
    other({ investmentId: '3', investmentName: 'Karur Vysya Bank FD', investmentType: 'Fixed Deposit', investedAmount: 500000, currentValue: 529000, dynamicFields: { interestRate: 7.25, startDate: '2026-02-10', maturityDate: '2028-02-10', interestTo: 'deposit', interestEvery: 'Quarterly' } }),
    other({ investmentId: '4', investmentName: 'Sammaan Capital 10.03% 2030', investmentType: 'Bonds', investedAmount: 28571, currentValue: 28856, dynamicFields: { units: 50, faceValue: 571.42, interestRate: 10.03, payout: 'Monthly', maturityDate: '2030-11-09' } }),
    other({ investmentId: '5', investmentName: 'Gold jewellery', investmentType: 'Physical Gold', investmentCategory: 'Gold', familyMemberId: 'b', familyMemberName: 'Ananya Verma', investedAmount: 380000, currentValue: 970000, dynamicFields: { weightGrams: 80, purity: '22K' } })]
  const F = family(); F.others = buildOthers({ list: LIST, now: F.now }).rows
  it('gives a line for each: rate, when it ends, what can be taken out; no weight and no limit with a size', () => {
    const C = coder(); C.sync(F); const t = othersText(F, C).join('\n')
    expect(t).toMatch(/^EPF of \[P1\]: \[A\d+\], put in \[A\d+\], 8\.25% a year, \[A\d+\] added a month\.$/m); expect(t).toMatch(/PPF of \[P2\]: .* 7\.1% a year, tax-free\. Opened June 2014, matures 1 April 2030\. This financial year \[A\d+\] was put in, \[A\d+\] more is possible\./)
    expect(t).toMatch(/\[N\d+\] \(Fixed Deposit\) of \[P1\]: .* interest added every quarter\. Matures 10 February 2028 with \[A\d+\]/); expect(t).toMatch(/Bond Sammaan Capital 10\.03% 2030 of \[P1\]: .*pays \[A\d+\] a year, monthly, matures 9 November 2030/); expect(t).not.toMatch(/80|gram|22K/); expect(t).not.toMatch(PRIVATE); expect(C.leaks(t)).toEqual([])
    const left = /was put in, \[A(\d+)\] more/.exec(t)[1]; expect(C.sized(+left)).toBe(false)
  })
  it('adds the details of a fund, a share or a shop only when the question names it', () => {
    const C = coder(); C.sync(F); expect(detailsOf('How are we doing?', F, C)).toBe(''); const t = detailsOf('Should I keep Axis Small Cap?', F, C); expect(t).toMatch(/^Axis Small Cap: Equity, Small cap; worth \[A\d+\], put in \[A\d+\], gain \[A\d+\] \(\+15\.2%\); 12\.1% a year \(XIRR\)/); expect(t).not.toMatch(/Parag/)
    const s = detailsOf('how much did we spend on swiggy', F, C); expect(s).toMatch(/^\[N\d+\]: \[A\d+\] in 1 payments in the statements, \[A\d+\] since April\. By month: December 2026|Dec 2026/); expect(s).not.toMatch(PRIVATE)
    const m = askFor({ q: 'how much did we spend on swiggy', F, C, hit: { key: 'find', find: { type: 'shop', ids: ['Swiggy'] } } }); expect(m.text).toMatch(/DETAILS OF WHAT IS ASKED ABOUT\n\[N\d+\]/); expect(m.leak).toEqual([])
  })
  it('gives Gemini more of the records when it asks for them, once, in codes', () => {
    const C = coder(); C.sync(F); const ask = (t) => lookUp(t, F, C); expect(ask('SAY: fine\nLOOK: spending | all')).toBe(''); expect(ask('SAY: fine')).toBe('')
    const all = ask('LOOK: spending | all | 2026-01 | 2026-12'); expect(all).toMatch(/^All spending, January 2026 to December 2026: \[A\d+\] in 2 payments\. By month: Dec 2026 \[A\d+\]\. By kind: /); expect(all).toMatch(/The statements in the app go from 4 December 2026 to 5 December 2026\./); expect(all).not.toMatch(PRIVATE); expect(C.leaks(all)).toEqual([])
    const n = `[N${C.words.findIndex((w) => w === 'Swiggy') + 1}]`; expect(ask(`LOOK: spending | ${n}`)).toMatch(/^Spending at \[N\d+\], .* in 1 payments/); expect(ask('LOOK: spending | rocket fuel')).toMatch(/nothing found/); expect(ask('LOOK: fund | No such')).toBe('No fund of this name is held.')
    F.mfTxns = [{ fundCode: '2', date: '2025-03-05', type: 'BUY', totalAmount: 200000 }, { fundCode: '2', date: '2026-04-05', type: 'BUY', totalAmount: 150000 }, { fundCode: '2', date: '2026-08-09', type: 'SELL', totalAmount: 50000 }]; expect(ask('LOOK: fund | Axis Small Cap | 2025-01 | 2026-12')).toMatch(/^Axis Small Cap, every payment: 2025 put in \[A\d+\] in 1; 2026 put in \[A\d+\] in 1, taken out \[A\d+\] in 1\. First on 5 March 2025\./)
    const m = askFor({ q: 'swiggy by month', F, C, extra: all }); expect(m.text).toMatch(/DETAILS YOU ASKED FOR[^\n]*\nAll spending/); expect(m.leak).toEqual([]); expect(readReply('LOOK: spending | all\nSAY: Done.', { C, say, known: [] }).blocks).toEqual([{ k: 'say', t: 'Done.' }])
  })
  it('keeps a chat with its codes, and a new chat knows the old one in its own codes', () => {
    const C = coder(); askFor({ q: 'Can Ananya take 5 lakh for a car?', F, C }); C.hide('Swiggy'); const D = coder(JSON.parse(JSON.stringify(C.save()))); expect(D.back('[P2] has [A1]', say)).toBe(C.back('[P2] has [A1]', say)); expect(D.a(C.value(7))).toBe('[A7]'); expect(D.sized(3)).toBe(C.sized(3))
    const E = coder(), m = askFor({ q: 'And now?', F, C: E, past: [{ at: +F.now - 3 * 864e5, out: 'Can [P2] take [A2] for a car?', raw: 'SAY: Yes, [A2] is possible, {[A1] + 1} too.\nTEXT: More.', code: C }] }); expect(m.text).toMatch(/EARLIER CHATS[^\n]*\n3 days ago they asked: Can \[P2\] take \[A\d+\] for a car\? You said: Yes, \[A\d+\] is possible, too\./); expect(m.leak).toEqual([])
    expect(E.value(+/take \[A(\d+)\] for a car/.exec(m.text)[1])).toBe(C.value(2)); expect(recode('[P1] [A999] [N1]', C, E)).toMatch(/^\[P1\] \[N\d+\]$/)
  })
})

describe('what the app works out for a question', () => {
  it('loan or invest: level a little above the loan’s rate, and clear on both sides of it', () => {
    const l = { value: 1234000, rate: 8.5, emi: 32109 }, at = (r) => loanOrInvest(l, 5000, r); expect(at(0.12)).toBeGreaterThan(0); expect(at(0.06)).toBeLessThan(0); expect(at(0.085)).toBeLessThan(0); expect(at(0.1)).toBeGreaterThan(0)
    // no interest, no return: the same money, so the same end
    expect(Math.abs(loanOrInvest({ value: 1200000, rate: 0, emi: 20000 }, 5000, 0))).toBeLessThan(1)
  })
  it('says it in codes, with the turning point', () => { const F = family(); F.funds[1].vs.side = { value: 400000, from: Date.UTC(2022, 0, 1) / 1000 }; F.tax.funds = { 2: { long: 40000, short: 5000 } }; const C = coder(); C.sync(F); const t = whatIf(F, C); expect(t).toMatch(/Home Loan at 8\.5%: closing it today needs \[A\d+\]/); expect(t).toMatch(/They are level when investments make about (8\.9|9(\.\d)?)% a year/); expect(t).toMatch(/Emergency money: \[A\d+\] is missing for the goal\. With all that is left over each month \(\[A\d+\]\), it takes 16 months/); expect(t).toMatch(/Axis Small Cap: behind its benchmark \(index\) by 3\.4 points a year over 5 years; the same payments in the benchmark would be worth \[A\d+\] more today/); expect(t).not.toMatch(PRIVATE); expect(C.leaks(t)).toEqual([]) })
})

describe('the sums the app does for Gemini', () => {
  const C = coder(); C.a(500000); C.a(10000); C.a(2000000)
  it('knows the usual formulas', () => {
    expect(calc('emi([A1], 5, 10)', C)).toBeCloseTo(10623.5, 0); expect(calc('once([A1], 10, 8)', C)).toBeCloseTo(1079462.5, 0); expect(calc('[A3] - [A1] * 2', C)).toBe(1000000); expect(calc('([A1] + [A2]) / [A3] * 100', C)).toBeCloseTo(25.5, 5)
    // a monthly amount at the start of each month, 12% a year: 10,000 becomes about 22.4 lakh in 10 years
    const g = calc('grow([A2], 10, 12)', C); expect(g).toBeGreaterThan(2230000); expect(g).toBeLessThan(2250000); expect(calc(`save(${g}, 10, 12)`, C)).toBeCloseTo(10000, 0)
    expect(calc('months([A1], 11000, 10)', C)).toBe(58); expect(calc('lasts([A3], [A2], 0)', C)).toBeCloseTo(200 / 12, 1); expect(calc('lasts([A3], 1000, 8, 6)', C)).toBe(60)
  })
  it('knows what paying more on a loan saves', () => { const K = coder(); K.a(1234000); K.a(32109); K.a(5000); expect(calc('sooner([A1], [A2], 8.5, [A3])', K)).toBe(calc('months([A1], [A2], 8.5) - months([A1], [A2] + [A3], 8.5)', K)); const v = calc('saved([A1], [A2], 8.5, [A3])', K); expect(v).toBeGreaterThan(20000); expect(v).toBeLessThan(40000); expect(calc('aftertax(200000, 100000)', K)).toBe(187500) })
  it('understands nothing else', () => { for (const s of ['process.exit()', '[A9] + 1', 'alert(1)', '[A1]; 2', '', '1 +', 'constructor("x")', '[A1] / 0', 'grow([A1]', '2 2']) expect(calc(s, C)).toBeNaN() })
})

describe('the answer', () => {
  const F = family(), C = coder(); C.sync(F); const m = askFor({ q: 'How are we doing?', F, C, hit: null }), read = (raw) => readReply(raw, { C, say, known: m.known })
  it('puts the names and amounts back', () => {
    const r = read('SAY: **[P2]** has [A1], and [P1]’s part is [a2].\nTEXT: Together ₹[A1] or Rs. [A2], that is [A1, A2].\n- GOOD: Your funds | 16.7% a year, P1 chose them\nWATCH: Emergency money | It is [A1].\nTABLE: Who | Has\nTABLE: --- | ---\nTABLE: [P1] | [A1]\nCALC: Left | [A1] - [A2] | rupees\nCALC: Share | [A2] / [A1] * 100 | percent\nNEXT: What about [P3]? | Is it safe?')
    const [a1, a2] = [1, 2].map((i) => say.m(C.value(i)))
    expect(r.blocks[0]).toEqual({ k: 'say', t: `Ananya has ${a1}, and Ravi’s part is ${a2}.` }); expect(r.blocks[1].t).toBe(`Together ${a1} or ${a2}, that is ${a1}, ${a2}.`); expect(r.blocks[2]).toEqual({ k: 'list', head: 'What is good', items: [['ok', 'Your funds', '16.7% a year, Ravi chose them']] }); expect(r.blocks[3]).toEqual({ k: 'list', head: 'Be careful', items: [['mid', 'Emergency money', `It is ${a1}.`]] })
    expect(r.blocks[4]).toEqual({ k: 'tbl', top: 'The numbers', head: ['Who', 'Has'], rows: [['Ravi', a1]] }); expect(r.blocks[5].items[0]).toEqual(['Left', say.m(C.value(1) - C.value(2))]); expect(r.blocks[5].items[1][1]).toMatch(/^[\d.]+%$/); expect(r.next).toEqual(['What about Aarav?', 'Is it safe?']); expect(r.odd).toEqual([])
  })
  it('works out a formula inside a line, and keeps an empty first cell of a table', () => {
    const r = read('SAY: The loan wins.\nTABLE: | Pay the loan | Invest\nTABLE: Result | {[A1] - [A2]} less | {once([A2], 10, 10)} at 10%\nTABLE: Ends | {months([A2], [A2] / 20, 9) : months} | {[A999] + 1}\nTEXT: That is {[A2] / [A1] * 100 : percent} of it.\nTEXT: A bad one {hello}.'), [a1, a2] = [1, 2].map((i) => C.value(i))
    expect(r.blocks[1]).toEqual({ k: 'tbl', top: 'The numbers', head: ['', 'Pay the loan', 'Invest'], rows: [['Result', `${say.m(a1 - a2)} less`, `${say.m(a2 * 1.1 ** 10)} at 10%`], ['Ends', '22 months', '–']] }); expect(r.blocks.slice(2).map((b) => b.t)).toEqual([`That is ${((a2 / a1) * 100).toFixed(1).replace(/\.0$/, '')}% of it.`]); expect(r.odd).toEqual([])
  })
  it('leaves out a line with a code nobody knows, and names a figure that is not from the data', () => {
    const r = read('SAY: Fine.\nTEXT: You have [A999].\nGOOD: [P9] | well\nTEXT: Markets give 11.5% a year.'); expect(r.blocks).toEqual([{ k: 'say', t: 'Fine.' }, { k: 'p', t: 'Markets give 11.5% a year.' }]); expect(r.odd).toEqual(['11.5'])
  })
  it('reads an answer that forgot the format', () => { const r = read('```\nYou are doing well.\n\n* Your funds made 16.7% a year.\n```'); expect(r.blocks.map((b) => b.k)).toEqual(['say', 'p']); expect(read('').blocks).toEqual([]) })
  it('never shows a code, whatever comes', () => {
    let s = 7; const rnd = (n) => { s = (s * 16807) % 2147483647; return s % n }, of = (l) => l[rnd(l.length)], c = () => of([(i) => `[A${i}]`, (i) => `[a${i}]`, (i) => `A${i}`, (i) => `[ A ${i} ]`, (i) => `₹[A${i}]`, (i) => `**[A${i}]**`, () => `[P${1 + rnd(5)}]`, () => `P${1 + rnd(3)}`, () => `[N${1 + rnd(9)}]`, (i) => `[A${i}, A${i + 1}]`, (i) => `[A${i} to A${i + 2}]`, (i) => `[A${i}-A${i + 1}]`, (i) => `[A${i}] rupees`])(1 + rnd(C.amounts.length + 4))
    for (let n = 0; n < 3000; n++) {
      const r = read(Array.from({ length: 1 + rnd(7) }, () => `${of(['SAY: ', 'TEXT: ', 'WHY: ', 'DO: ', 'GOOD: ', 'WATCH: ', 'TABLE: ', 'CALC: ', 'NEXT: ', '', '- '])}${c()} is ${c()} | ${c()} + ${c()} | ${of(['rupees', 'percent', 'years', `{${c()} + 5}`, `{grow(${c()}, 5, 10)}`])}`).join('\n')), t = JSON.stringify([r.blocks, r.next])
      expect(t, t).not.toMatch(/\[\s*[APN]\s*\d|\bA\d{1,3}\b|\bP[123]\b|undefined/i); expect(t).not.toMatch(/NaN/)
    }
  })
})
