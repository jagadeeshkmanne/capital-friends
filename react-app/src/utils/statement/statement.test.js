// Invented statements only. page() lays out text as pdf.js gives it: words with their places.
import { describe, expect, it } from 'vitest'
import { bankOf, lastFour } from './banks'
import { accountOf, accountsFor, holderOf, onlyNew, toEntries, unknownNames } from './entries'
import { wordsFrom } from './parts'
import { bankInName, guesses, hintFor } from './passwords'
import { readStatement } from './read'
import { gridsOf, guessColumns, readGrid } from './sheets'
import { nameKey, tidy } from './tidy'

/** lines: [text at x = 40, or [[x, text], …]] from the top */
const page = (lines) => ({ w: 595, h: 842, words: wordsFrom(lines.flatMap((l, i) => (Array.isArray(l) ? l : [[40, l]]).map(([x, t]) => ({ str: t, x, y: 60 + i * 14, w: t.length * 5, h: 9 })))) })
const HEAD = ['HDFC BANK Ltd.', 'MR RAVI KUMAR VERMA', 'Account No : 50100012345678', 'RTGS/NEFT IFSC : HDFC0001234'], COLS = [[40, 'Date'], [95, 'Narration'], [290, 'Withdrawal Amt.'], [390, 'Deposit Amt.'], [490, 'Closing Balance']]
const ROWS = [[[40, '01/12/26'], [95, 'UPI-SWIGGY-SWIGGY@ICICI'], [310, '450.00'], [500, '9,550.00']], [[40, '02/12/26'], [95, 'NEFT CR-VERTEX-SALARY DEC'], [400, '85,000.00'], [500, '94,550.00']], [[40, '05/12/26'], [95, 'ATW-HDFC ATM HYDERABAD'], [310, '5,000.00'], [500, '89,550.00']]]
const RAVI = { memberId: 'M1', memberName: 'Ravi Verma', mobile: '98765 43210', dynamicFields: { DOB: '1988-08-15' } }, ANANYA = { memberId: 'M2', memberName: 'Ananya Verma', dynamicFields: {} }, bytes = (t) => new TextEncoder().encode(t)

describe('a bank’s PDF', () => {
  it('reads the entries, the bank and the account, and proves them with the balance', () => { const r = readStatement([page([...HEAD, '', COLS, ...ROWS])]); expect([r.kind, r.bank, r.last4, r.from, r.to]).toEqual(['account', 'HDFC Bank', '5678', '2026-12-01', '2026-12-05']); expect(r.rows.map((x) => [x.date, x.amount, x.balance])).toEqual([['2026-12-01', -450, 9550], ['2026-12-02', 85000, 94550], ['2026-12-05', -5000, 89550]]); expect(r.proof.ok).toBe(true) })
  it('says so when an entry does not fit the balance', () => { const bad = ROWS.map((r, i) => (i === 1 ? [r[0], r[1], [400, '80,000.00'], r[3]] : r)), r = readStatement([page([...HEAD, '', COLS, ...bad])]); expect(r.proof.ok).toBe(false) })
  it('a scan has no text', () => { expect(readStatement([{ w: 595, h: 842, words: [] }]).why).toBe('scan') })
})
describe('an Excel or CSV file', () => {
  const csv = 'HDFC Bank\nAccount No,50100012345678\nDate,Narration,Withdrawal,Deposit,Balance\n01/12/2026,UPI-SWIGGY,450,,9550\n02/12/2026,SALARY,,"85,000.00","94,550.00"\n'
  it('CSV', async () => { const r = readGrid((await gridsOf(bytes(csv)))[0]); expect(r.rows.map((x) => x.amount)).toEqual([-450, 85000]); expect([r.short, r.last4, r.proof.ok]).toEqual(['HDFC', '5678', true]) })
  it('a web page called .xls', async () => { const r = readGrid((await gridsOf(bytes('<html><table><tr><th>Date</th><th>Details</th><th>Debit</th><th>Credit</th><th>Balance</th></tr><tr><td>01-12-2026</td><td>POS DMART</td><td>1,200.00</td><td></td><td>800.00</td></tr></table></html>')))[0]); expect(r.rows[0]).toMatchObject({ date: '2026-12-01', amount: -1200, balance: 800 }) })
  it('columns with unknown names are guessed, and then read as the person says', async () => { const g = (await gridsOf(bytes('Dt.,Vch,Particular matter,W/D Rs,Dep Rs,Bal Rs\n01-10-2026,V1,SHOP ONE,100,,9900\n02-10-2026,V2,FROM FRIEND,,500,10400\n')))[0]; expect(readGrid(g).why).toBe('columns'); const c = guessColumns(g); expect([c.first, c.kinds.join()]).toEqual([1, 'date,,text,out,in,bal']); const r = readGrid(g, { row: 0, date: 0, text: 2, out: 3, in: 4, bal: 5 }); expect([r.rows.map((x) => x.amount), r.proof.ok]).toEqual([[-100, 500], true]) })
})
describe('names and kinds', () => {
  const k = (text, amount = -500, x) => { const t = tidy({ text, amount }, x); return [t.name, t.cat] }
  it('finds the shop in the bank’s own words', () => { expect(k('UPI/DR/412345678901/SWIGGY/ICIC/swiggy@icici/Pay')).toEqual(['Swiggy', 'eating']); expect(k('ATW-401234XXXXXX1234-HDFC ATM')).toEqual(['Cash withdrawn', 'cash']); expect(k('NEFT CR-VERTEX SOFTWARE-SALARY DEC', 90000)[1]).toBe('salary'); expect(k('ACH D- SAMPLE FINANCE LTD-814660325134')[1]).toBe('emi') })
  it('an unknown name is not guessed', () => { expect(tidy({ text: 'UPI/DR/412345678901/MEERA NAIR/YESB/meera@ybl', amount: -900 })).toMatchObject({ cat: 'other', sure: false }) })
  it('what was picked once is used, with its better name', () => { const t = 'UPI/DR/412345678901/Q SRI TRADERS/YESB/q12@ybl', key = nameKey(tidy({ text: t, amount: -1 }).name); expect(k(t, -1, { learned: { [key]: 'groceries' } })[1]).toBe('groceries'); expect(k(t, -1, { learned: { [key]: 'groceries|Sri Kirana' } })).toEqual(['Sri Kirana', 'groceries']); expect(k(t, -1, { learned: { [key]: 'groceries|Sri Kirana', srikirana: 'home' } })).toEqual(['Sri Kirana', 'home']) })
  it('what was picked for money paid to a name is not used for money that came from it', () => { const t = 'UPI/CR/412345678901/ARJUN RAO/SBIN/arjun@ybl', d = 'UPI/DR/412345678901/ARJUN RAO/SBIN/arjun@ybl', L = (l) => ({ learned: l }); expect(k(t, 900, L({ arjunrao: 'home' }))[1]).toBe('income'); expect(k(d, -900, L({ 'arjunrao+': 'salary' }))[1]).toBe('other'); expect(k(d, -900, L({ arjunrao: 'home', 'arjunrao+': 'lent' }))[1]).toBe('home'); expect(k(t, 900, L({ arjunrao: 'home', 'arjunrao+': 'lent' }))[1]).toBe('lent'); expect(k(t, 900, L({ arjunrao: 'lent' }))[1]).toBe('lent') })
  it('money to the family’s own name is an own transfer', () => { expect(k('IMPS-4123-ANANYA VERMA-ICIC', -5000, { people: ['Ananya Verma'] })[1]).toBe('self') })
})
describe('whose account', () => {
  it('reads the bank and the last digits', () => { expect(bankOf('IFSC : SBIN0001234 opposite HDFC Bank').short).toBe('SBI'); expect(lastFour('Account Number : XXXXXXXX0123')).toBe('0123') })
  it('matches the printed name to a member, in any order and with initials', () => { const P = [RAVI, ANANYA]; expect(holderOf(P, 'HDFC BANK Ltd.\nMR RAVI KUMAR VERMA\nHYDERABAD')?.memberId).toBe('M1'); expect(holderOf(P, 'Account Name : Ms VERMA ANANYA')?.memberId).toBe('M2'); expect(holderOf(P, 'STATE BANK OF INDIA\nRavi Nagar Branch')).toBe(null) })
  it('an account imported before keeps its name and its person', () => { const r = { kind: 'account', bank: 'HDFC Bank', short: 'HDFC', last4: '5678', head: '' }; expect(accountOf(r, { people: [RAVI, ANANYA] })).toMatchObject({ name: 'HDFC ••5678', who: '' }); expect(accountOf(r, { saved: { 'My salary ••5678': { who: 'M2', kind: 'account' } }, people: [RAVI, ANANYA] })).toMatchObject({ name: 'My salary ••5678', who: 'M2' }); expect(accountsFor({}, [{ bankName: 'State Bank of India', accountNumber: '00001234567', memberId: 'M2', status: 'Active' }])).toEqual([{ name: 'SBI ••4567', who: 'M2', kind: 'account' }]) })
  it('two files of one account count each entry once, and unknown names are listed by size', () => { const r = readStatement([page([...HEAD, '', COLS, ...ROWS])]), f = () => ({ acc: 'HDFC ••5678', entries: toEntries(r, { acc: 'HDFC ••5678', who: 'M1' }) }), [a, b] = onlyNew([f(), f()]); expect([a.fresh.length + b.fresh.length, a.there.length + b.there.length]).toEqual([3, 3]); expect(unknownNames([{ name: 'Meera', amount: -900, cat: 'other', text: 'a' }, { name: 'Meera', amount: -100, cat: 'other', text: 'b' }, { name: 'Ramesh', amount: -5000, cat: 'other', text: 'c' }, { name: 'Swiggy', amount: -50, cat: 'eating', text: 'd' }]).map((x) => [x.name, x.n, x.total])).toEqual([['Ramesh', 1, 5000], ['Meera', 2, 1000]]) })
})
describe('passwords', () => {
  it('tries what the family has typed in: names with birth dates, mobiles, account numbers', () => { const g = guesses({ people: [RAVI, ANANYA], accounts: [{ accountNumber: '5010 0012 345678', dynamicFields: { 'Customer ID': '98765432' } }], file: '5522XXXX4321_Oct.pdf' }); for (const p of ['RAVI1508', 'ravi1508', '15081988', '43210150888', '1508@3210', '9876543210', '50100012345678', '98765432', 'RAVI4321', '150819884321']) expect(g).toContain(p); expect(g.length).toBeLessThan(120) })
  it('knows a bank by the file’s name, and what it usually takes', () => { expect([bankInName('SBI_Card_Statement.pdf'), bankInName('hdfc-acct.pdf'), bankInName('statement.pdf')]).toEqual(['SBI Card', 'HDFC', '']); expect(hintFor('Kotak').account).toMatch(/CRN/); expect(hintFor('')).toBe(null) })
})
