import { describe, expect, it } from 'vitest'
import { fromBank, joinFile, readPpfFile, readTemplate, template } from './file'
import { gridsOf } from '../statement/sheets'
import { ppfOn } from '../ppf'

const NOW = new Date(2026, 11, 31), file = (bytes, name = 'ppf.xlsx') => new File([bytes], name), csv = (t, n = 'a.csv') => file(t, n), HEAD = ['Date', 'What', 'Amount', 'Note']
describe('the PPF template', () => {
  it('is an Excel file whose first sheet is read back, and whose examples are not', async () => {
    const b = await template(), g = await gridsOf(b); expect(g.length).toBe(2); expect(g[0][0].slice(0, 4)).toEqual(HEAD); expect(readTemplate(g[0], NOW)).toEqual({ rows: [], bad: [], closing: null }); await expect(readPpfFile(file(b), { now: NOW })).rejects.toThrow('This file has no deposits yet'); expect(g[1].flat().join(' ')).toMatch(/Check that the cell shows the right month/); expect(g[1].flat().join(' ')).toMatch(/Rows that are in the app already are not added twice/)
  })
  it('reads dates and amounts as people type them, the day first', () => {
    const r = readTemplate([HEAD, ['05/04/2024', 'Deposit', '₹1,50,000', ''], ['5-Oct-2023', '', 25000, ''], [45382, 'interest', 'Rs. 5012.50', ''], ['2025-01-10', 'Withdrawal', '-20000', ''], ['31 Mar 2020', 'Balance', '3,00,000/-', ''], ['', '', '', 'only a note'], [], ['soon', 'Deposit', 10, ''], ['', 'Deposit', 500, ''], ['01/02/2027', 'Deposit', 500, ''], ['01/02/2026', 'Deposit', 'abc', '']], NOW)
    expect(r.rows).toEqual([{ d: '2024-04-05', a: 150000, k: 'in' }, { d: '2023-10-05', a: 25000, k: 'in' }, { d: '2024-03-31', a: 5012.5, k: 'int' }, { d: '2025-01-10', a: 20000, k: 'out' }, { d: '2020-03-31', a: 300000, k: 'bal' }])
    expect(r.bad).toEqual([{ row: 9, why: '“soon” is not a date' }, { row: 10, why: 'no date' }, { row: 11, why: 'a day to come' }, { row: 12, why: 'no amount' }]); expect(readTemplate([['Txn Date', 'Description', 'Debit', 'Credit', 'Balance'], ['05/04/2024', 'x', '', 5, 5]], NOW)).toBe(null)
  })
  it('works as CSV too, with other names for the columns', async () => { const r = await readPpfFile(csv('Date,Type,Amount (Rs)\n05/04/2024,Deposit,"1,50,000"\n04/04/2025,Deposit,150000\n'), { now: NOW }); expect(r.from).toBe('template'); expect(r.rows.map((x) => [x.d, x.a])).toEqual([['2024-04-05', 150000], ['2025-04-04', 150000]]) })
})
describe('the bank’s own statement of a PPF', () => {
  const SBI = 'Account Name,RAVI\nAccount Description,PPF ACCOUNT\n\nTxn Date,Value Date,Description,Ref No./Cheque No.,Debit,Credit,Balance\n5 Apr 2023,5 Apr 2023,BY TRANSFER-INB,MAB1,,"50,000.00","1,50,000.00"\n31 Mar 2024,31 Mar 2024,INTEREST CREDIT,,,"10,650.00","1,60,650.00"\n4 Apr 2024,4 Apr 2024,BY TRANSFER-INB,MAB2,,"1,50,000.00","3,10,650.00"\n10 Jan 2025,10 Jan 2025,TO TRANSFER WITHDRAWAL,,"20,000.00",,"2,90,650.00"\n31 Mar 2025,31 Mar 2025,INT. CREDITED,,,"20,111.00","3,10,761.00"\n'
  it('is read with its interest, its opening balance and its last balance', async () => {
    const r = await readPpfFile(csv(SBI, 'statement.csv'), { now: NOW }); expect(r.from).toBe('bank'); expect(r.proved).toBe(true); expect(r.rows).toEqual([{ d: '2023-03-31', a: 100000, k: 'bal' }, { d: '2023-04-05', a: 50000, k: 'in' }, { d: '2024-03-31', a: 10650, k: 'int' }, { d: '2024-04-04', a: 150000, k: 'in' }, { d: '2025-01-10', a: 20000, k: 'out' }, { d: '2025-03-31', a: 20111, k: 'int' }]); expect(r.closing).toEqual({ d: '2025-03-31', v: 310761 })
    const j = joinFile([], r); expect(j.base).toEqual({ fy: 2022, v: 100000 }); expect(j.bank).toEqual({ 2023: 10650, 2024: 20111 }); expect(j.added).toBe(3)
    // the app's balance is then the bank's, to the rupee
    const p = ppfOn({ investmentType: 'PPF', dynamicFields: { openedOn: '2018-06-01', base: { ...j.base, put: 0 }, paid: j.list.map((x) => [x.d, x.a]), bankInterest: j.bank } }, new Date(2025, 3, 1)); expect(p.book).toBe(310761)
  })
  it('knows interest by its words, however a bank writes them', () => { const say = (text, amount = 100) => fromBank({ rows: [{ date: '2025-03-31', text, amount }], opening: 0, closing: null }).rows[0].k; for (const t of ['INTEREST CREDIT', 'Int. Credited', 'INT PAID 2024-25', 'By Int.', 'CREDIT INTEREST CAPITALISED', 'INTT CR']) expect(say(t), t).toBe('int'); for (const t of ['BY TRANSFER-INTERNET BANKING', 'UPI/PRINTERS/123', 'INB 2233', 'CASH DEPOSIT']) expect(say(t), t).toBe('in'); expect(say('INTEREST WITHDRAWN', -5)).toBe('out') })
})
describe('odd files', () => {
  const bank = (...rows) => fromBank({ rows: rows.map(([date, amount, text = 'BY TRANSFER']) => ({ date, amount, text })), opening: 100000, closing: 1, proof: { ok: true } })
  it('a statement that begins with a 31 March’s interest starts from that day, with the interest in it', () => { const r = bank(['2024-03-31', 7100.5, 'CREDIT INTEREST'], ['2024-04-04', 5000]); expect(r.rows).toEqual([{ d: '2024-03-31', a: 107100.5, k: 'bal' }, { d: '2024-04-04', a: 5000, k: 'in' }]); expect(r.mid).toBe(''); expect(bank(['2024-04-02', 7100, 'INT PAID']).rows).toEqual([{ d: '2024-03-31', a: 107100, k: 'bal' }]) })
  it('says when it begins in the middle of a year', () => { expect(bank(['2023-10-05', 5000]).mid).toBe('2023-10-05'); expect(bank(['2023-04-05', 5000]).mid).toBe(''); expect(bank(['2024-01-05', 5000]).rows[0]).toEqual({ d: '2023-03-31', a: 100000, k: 'bal' }) })
  it('takes a balance of the template only on a 31 March, and checks the sum with a later one', () => { const r = readTemplate([HEAD, ['31/03/2022', 'Balance', 100000], ['05/04/2022', 'Deposit', 50000], ['31/03/2023', 'Balance', 160650], ['10/12/2024', 'Balance', 5]], NOW); expect(r.closing).toEqual({ d: '2023-03-31', v: 160650 }); expect(r.bad).toEqual([{ row: 5, why: 'a balance has to be on a 31 March' }]); expect(readTemplate([HEAD, ['01/04/2022', 'Balance', 100000]], NOW)).toEqual({ rows: [{ d: '2022-04-01', a: 100000, k: 'bal' }], bad: [], closing: null }) })
})
describe('joining a file with what is in the app', () => {
  const F = (...rows) => ({ rows: rows.map(([d, a, k = 'in']) => ({ d, a, k })) })
  it('adds only what is new: the same file again adds nothing, a longer one adds its new rows', () => {
    const one = joinFile([], F(['2024-04-05', 50000], ['2024-10-04', 25000])); expect([one.added, one.same]).toEqual([2, 0]); const again = joinFile(one.list, F(['2024-04-05', 50000], ['2024-10-04', 25000])); expect([again.added, again.same, again.moved]).toEqual([0, 2, 0]); expect(again.list).toEqual(one.list)
    const more = joinFile(one.list, F(['2024-04-05', 50000], ['2024-10-04', 25000], ['2025-04-03', 75000])); expect([more.added, more.same]).toEqual([1, 2]); expect(more.list.length).toBe(3)
  })
  it('takes a deposit typed a few days off as the same one, and its day from the file', () => { const r = joinFile([{ d: '2024-04-05', a: 5000, t: 0 }, { d: '2024-05-05', a: 5000, t: 0 }], F(['2024-04-03', 5000], ['2024-05-06', 5000], ['2024-06-04', 5000])); expect([r.added, r.same, r.moved]).toEqual([1, 2, 2]); expect(r.list.map((x) => x.d)).toEqual(['2024-04-03', '2024-05-06', '2024-06-04']) })
  it('keeps two equal deposits of one day, and never takes a withdrawal for a deposit', () => { const r = joinFile([], F(['2024-04-05', 5000], ['2024-04-05', 5000], ['2024-04-06', 5000, 'out'])); expect(r.added).toBe(3); expect(r.list.map((x) => x.a)).toEqual([5000, 5000, -5000]); const again = joinFile(r.list, F(['2024-04-05', 5000], ['2024-04-05', 5000], ['2024-04-06', 5000, 'out'])); expect([again.added, again.same]).toEqual([0, 3]) })
  it('puts interest with the year it is for, also when it is booked on 1 April', () => { const r = joinFile([], F(['2024-03-31', 5012, 'int'], ['2025-04-01', 7000, 'int'], ['2024-04-01', 100000, 'bal'])); expect(r.bank).toEqual({ 2023: 5012, 2024: 7000 }); expect(r.base).toEqual({ fy: 2023, v: 100000 }) })
})
