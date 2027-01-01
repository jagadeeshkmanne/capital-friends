import { describe, expect, it } from 'vitest'
import { heldBy, newsFor, newsPush, sameBank, sameCompany } from './familyNews'

const inv = (investmentType, investmentName, dynamicFields = {}, x = {}) => ({ investmentType, investmentName, dynamicFields, status: 'Active', currentValue: 1000, ...x })
const data = {
  otherInvestments: [inv('Sovereign Gold Bond', 'Gold bond 2018-19 Series IV', { isin: 'IN0020180389', weightGrams: 10 }), inv('Sovereign Gold Bond', 'SGB 2019-20 Series VII', { units: 4 }), inv('Fixed Deposit', 'Saraswat Bank FD'), inv('Fixed Deposit', 'HDFC Bank FD'), inv('PPF', 'PPF – SBI'), inv('Bonds', 'Muthoot Finance 9.25% 2028', { isin: 'INE414G07HY7' }), inv('Fixed Deposit', 'Old FD Axis Bank', {}, { status: 'Matured' })],
  bankAccounts: [{ bankName: 'ICICI Bank', status: 'Active' }], liabilities: [{ liabilityType: 'Home Loan', outstandingBalance: 2500000, status: 'Active' }],
  stockHoldings: [{ companyName: 'Kaynes Technology India Ltd', symbol: 'NSE:KAYNES', quantity: 5 }, { companyName: 'Sold Out Ltd', quantity: 0 }], mfHoldings: [{ fundName: 'HDFC Flexi Cap Fund', units: 12 }],
}
const held = heldBy(data), n = (kind, x) => ({ id: `rbi-${kind}-${JSON.stringify(x).length}`, by: 'RBI', on: '2026-12-31', kind, title: 'As they wrote it', url: 'https://www.rbi.org.in/x', ...x }), one = (kind, x) => newsFor([n(kind, x)], held).mine[0]

describe('what the family holds', () => {
  it('gold bonds by series, banks, companies, and what has ended is left out', () => {
    expect(held.gold.map((g) => [g.series, g.grams])).toEqual([['2018-19 IV', 10], ['2019-20 VII', 4]]); expect(held.banks.map((b) => b.name)).toEqual(['ICICI Bank', 'Saraswat', 'HDFC', 'SBI'])
    expect(held.companies).toEqual([{ name: 'Kaynes Technology India Ltd', what: 'shares' }, { name: 'Muthoot Finance', what: 'bond' }]); expect([held.homeLoan, held.deposits, held.savingsBonds, held.funds]).toEqual([true, true, false, true])
  })
  it('an empty family holds nothing', () => { const h = heldBy({}); expect([h.gold, h.banks, h.companies, h.houses]).toEqual([[], [], [], []]); expect(newsFor([n('rate', { move: 'down', repo: 5 }), n('bank', { act: 'limits', name: 'X Bank' })], h).mine).toEqual([]) })
})
describe('the same name, written in other ways', () => {
  it('banks', () => {
    for (const [a, b] of [['SBI', 'State Bank of India'], ['HDFC Bank', 'HDFC Bank Limited'], ['Saraswat Bank', 'The Saraswat Co-operative Bank Ltd., Mumbai'], ['Pune Peoples Co-op Bank', 'Pune Peoples Co-operative Bank Ltd., Pune']]) expect(sameBank(a, b), `${a} = ${b}`).toBe(true)
    for (const [a, b] of [['HDFC Bank', 'HDB Financial Services'], ['Bank of India', 'Union Bank of India'], ['Pune Urban Co-op Bank', 'Pune Peoples Co-operative Bank'], ['SBI', 'South Indian Bank'], ['Indian Bank', 'Indian Overseas Bank'], ['', 'HDFC Bank']]) expect(sameBank(a, b), `${a} ≠ ${b}`).toBe(false)
  })
  it('companies', () => {
    for (const [a, b] of [['Kaynes Technology India Ltd', 'Kaynes Technology India Limited'], ['Infosys', 'Infosys Limited'], ['Muthoot Finance', 'Muthoot Finance Ltd.']]) expect(sameCompany(a, b), `${a} = ${b}`).toBe(true)
    for (const [a, b] of [['Tata Motors', 'Tata Steel Limited'], ['HDFC Bank', 'HDFC Asset Management Company Limited'], ['Reliance', 'Reliance Capital Limited'], ['Muthoot Finance', 'Muthoot Vehicle & Asset Finance Ltd.'], ['', 'X Ltd']]) expect(sameCompany(a, b), `${a} ≠ ${b}`).toBe(false)
  })
})
describe('the news in plain words', () => {
  it('a gold bond that is paid out, with what it comes to', () => { expect(one('gold', { series: ['2018-19 IV'], what: 'final', price: 13486, due: '2027-01-01' })).toMatchObject({ act: true, about: 'Your gold bond', title: 'Gold bond 2018-19 Series IV is paid out: ₹13,486 a gram', text: 'On 1 Jan, into the bank account linked to the bond. It earns nothing after that.', worth: 134860, grams: 10 }) })
  it('an early exit; another series is not theirs', () => { expect(one('gold', { series: ['2020-21 III', '2019-20 VII'], what: 'early', price: 13105 })).toMatchObject({ act: false, title: 'Gold bond 2019-20 Series VII, early exit: ₹13,105 a gram', worth: 52420 }); expect(one('gold', { series: ['2020-21 III'], what: 'early', price: 13105 })).toBe(undefined) })
  it('a bank fined is not a worry; limits and a cancelled licence are', () => {
    expect(one('bank', { act: 'fined', name: 'HDFC Bank Limited' })).toMatchObject({ act: false, about: 'A bank where you have a deposit', title: 'RBI fined HDFC Bank' }); expect(one('bank', { act: 'fined', name: 'ICICI Bank Limited' }).about).toBe('Your bank')
    expect(one('bank', { act: 'limits', name: 'The Saraswat Co-operative Bank Ltd., Mumbai' })).toMatchObject({ act: true, title: 'RBI has put limits on Saraswat Co-operative Bank' }); expect(one('bank', { act: 'closed', name: 'Axis Bank Limited' })).toBe(undefined)   // that deposit has matured
    expect(one('bank', { act: 'fined', name: 'Muthoot Finance Ltd.' })).toMatchObject({ about: 'You have its bond', title: 'RBI fined Muthoot Finance' })
  })
  it('RBI’s rate decision, for a home loan', () => { expect(one('rate', { move: 'down', repo: 5 })).toMatchObject({ act: true, about: 'Your home loan', title: 'RBI cut the repo rate to 5.00%' }); expect(one('rate', { move: 'same', repo: 5.25 })).toMatchObject({ act: false, title: 'RBI kept the repo rate at 5.25%' }); expect(one('rate', {}).title).toBe('RBI’s rate decision is out') })
  it('a SEBI order about a company they hold', () => { expect(one('order', { by: 'SEBI', names: ['Some Broker Private Limited', 'Kaynes Technology India Limited'] })).toMatchObject({ act: true, about: 'You have its shares', title: 'SEBI order about Kaynes Technology India' }); expect(one('order', { names: ['HDFC Asset Management Company Limited'] }).about).toBe('The fund house of your fund'); expect(one('order', { names: ['JHP Securities Private Limited'] })).toBe(undefined) })
  it('what is not about them stays in the other list, as it was written', () => { const r = newsFor([n('caution', { title: 'Caution to Investors' }), n('order', { names: ['JHP Securities Private Limited'], title: 'Order X' })], held); expect(r.mine).toEqual([]); expect(r.all.map((x) => x.title)).toEqual(['Caution to Investors', 'Order X']) })
})
describe('the notification', () => {
  const now = new Date('2027-01-01T04:30:00Z'), m = (id, on, act, title = id) => ({ id, on, act, title, text: `about ${id}`, url: 'u' })
  it('once for each, only of the last four days, what needs a look first', () => {
    const list = [m('a', '2026-12-31', false), m('b', '2026-12-30', true), m('old', '2026-12-20', true)], r = newsPush(list, [], now); expect(r.msg).toEqual({ kind: 'news', url: '/news', title: '2 things about what you hold', body: '• b\n• a' }); expect(newsPush(list, r.seen, now)).toEqual({ msg: null, seen: r.seen })
    expect(newsPush([...list, m('c', '2027-01-01', true, 'Gold bond is paid out')], r.seen, now).msg).toEqual({ kind: 'news', url: '/news', title: 'Gold bond is paid out', body: 'about c' })
  })
  it('nothing new: nothing sent', () => { expect(newsPush([], ['x'], now)).toEqual({ msg: null, seen: ['x'] }) })
})
