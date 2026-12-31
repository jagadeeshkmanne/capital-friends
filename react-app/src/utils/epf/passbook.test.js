import { describe, it, expect } from 'vitest'
import { parsePassbook, joinPassbooks, epfEntry, savedEpf, epfReturn, withPut } from './passbook'

// made-up passbooks in EPFO's layout (no real person's data)
const book = ({ fy, id = 'TSHYD000111100022233', open = [0, 0, 0], rows = [], moved = [0, 0, 0], out = [0, 0, 0], int = [0, 0, 0], close, printed = '05-12-2026' }) => {
  const sum = (k) => rows.filter((r) => r[2] === 'CR' && r[3] === '').reduce((s, r) => s + r[6 + k], 0), n = (a) => a.map((x) => x.toLocaleString('en-IN')).join('   ')
  const c = close || [0, 1, 2].map((k) => open[k] + sum(k) + moved[k] - out[k] + int[k])
  return ['ePF / Member Passbook', '-------', `x   | Establishment ID/Name   ${id.slice(0, 15)} / ALPHA SOFTWARE PRIVATE LIMITED`, `y   | Member ID/Name   ${id} / RAVI KUMAR VERMA`, 'z   | Date of Birth   01-01-1985', 'u   | UAN   100200300400',
    `abc [ - ${fy}-${fy + 1} ] / EPF Passbook [ Financial Year - ${fy}-${fy + 1} ]`, 'x / Particulars   Employee   Employer   Pension', `OB Int. updated upto 31/03/${fy}   ${n(open)}`, '/ Type   Employee   Employer   Pension',
    ...rows.flatMap(([m, d, t, what, w, e, a, b, p]) => ['Cont. for the Due-Month', `${m} ${d}   ${t}   ${what ? what + '   ' : ''}${n([w, e, a, b, p])}`, '042026']),
    `Total Contributions for the year [ ${fy} ]   ${n([0, 1, 2].map(sum))}`, `Total Transfer-Ins/VDRs for the year [ ${fy} ]   ${n(moved)}`, `Total Withdrawals for the year [ ${fy} ]   ${n(out)}`, `Int. Updated upto 31/03/${fy + 1}   ${n(int)}`, `Closing Balance as on 31/03/${fy + 1}   ${n(c)}`, `----x----   Printed On : ${printed} 10:11:12`]
}
const Y1 = book({ fy: 2024, rows: [['Mar-2024', '12-04-2024', 'CR', '', 50000, 15000, 6000, 4750, 1250], ['Apr-2024', '14-05-2024', 'CR', '', 50000, 15000, 6000, 4750, 1250]], int: [500, 400, 0] })
const Y2 = book({ fy: 2025, open: [12500, 9900, 2500], rows: [['Mar-2025', '11-04-2025', 'CR', '', 60000, 15000, 7200, 5950, 1250], ['Jul-2025', '20-08-2025', 'DR', 'Claim: Against PARA 68J', 0, 0, 2000, 0, 0]], out: [2000, 0, 0] })

describe('EPFO passbook', () => {
  it('one year: who it is, each month, the totals, the interest, and that it adds up', () => {
    const b = parsePassbook(Y1)
    expect(b).toMatchObject({ memberId: 'TSHYD000111100022233', name: 'RAVI KUMAR VERMA', uan: '100200300400', employer: 'ALPHA SOFTWARE PRIVATE LIMITED', fy: 2024, interest: [500, 400, 0], closing: [12500, 9900, 2500], closeOn: '2025-03-31', printed: '2026-12-05', adds: true, rowsAdd: true })
    expect(b.rows[0]).toEqual({ month: '2024-03', date: '2024-04-12', out: false, what: '', wages: 50000, you: 6000, employer: 4750, pension: 1250 })
  })
  it('years together: value, shares, interest, the month’s amount, a withdrawal', () => {
    const a = joinPassbooks([parsePassbook(Y2), parsePassbook(Y1)])
    expect(a).toMatchObject({ value: 12500 - 2000 + 7200 + 9900 + 5950, you: 17700, employerShare: 15850, pension: 3750, interest: 900, paidIn: 34650, out: 2000, monthly: 13150, upto: '2025-03', from: 2024, books: 2, employers: 1, gaps: [], start: 0, adds: true })
    expect(a.years).toEqual([{ fy: 2024, you: 12000, employer: 9500, pension: 2500, interest: 900, moved: 0, out: 0, close: 22400 }, { fy: 2025, you: 7200, employer: 5950, pension: 1250, interest: 0, moved: 0, out: 2000, close: 33550 }])
    expect(a.rows.filter((r) => r.out)).toHaveLength(1)
  })
  it('two employers: both count, money moved between them once', () => {
    const NEW = 'KNBNG000999900011122', old2 = book({ fy: 2025, open: [12500, 9900, 2500], out: [12500, 9900, 0], rows: [] }), now = book({ fy: 2025, id: NEW, moved: [12500, 9900, 0], rows: [['Apr-2025', '15-05-2025', 'CR', '', 90000, 15000, 10800, 9550, 1250]] })
    const a = joinPassbooks([Y1, old2, now].map(parsePassbook)); expect(a).toMatchObject({ employers: 2, value: 12500 + 9900 + 10800 + 9550, interest: 900, paidIn: 21500 + 20350 })
  })
  it('a missing year, a year printed before its interest came, the same file twice', () => {
    const late = book({ fy: 2024, rows: [['Mar-2024', '12-04-2024', 'CR', '', 50000, 15000, 12000, 9500, 2500]], printed: '01-04-2025' })
    expect(joinPassbooks([late, Y2].map(parsePassbook)).gaps).toEqual([{ late: 2024 }]); expect(joinPassbooks([late, Y1, Y2].map(parsePassbook)).gaps).toEqual([]); expect(joinPassbooks([Y1, Y1].map(parsePassbook)).books).toBe(1)
    const y4 = book({ fy: 2027, open: [1, 1, 0] }); expect(joinPassbooks([Y1, y4].map(parsePassbook)).gaps).toEqual([{ from: 2025, to: 2026 }])
  })
  it('not a passbook', () => { expect(parsePassbook(['Folio No: 12'])).toBe(null) })
  it('saved in short, and next year is added to it', () => {
    const first = epfEntry([Y1].map(parsePassbook), { owner: 'M1', ownerName: 'Ravi Verma', employer: 'ALPHA' })
    expect(first).toMatchObject({ investmentType: 'EPF', investmentCategory: 'Debt', investmentName: 'EPF – Ravi', familyMember: 'M1', currentValue: 22400, investedAmount: 21500, dynamicFields: { monthlyContribution: 10750 } }); expect(JSON.stringify(first)).not.toMatch(/100200300400|TSHYD0001111/)
    const had = { ...first, investmentId: 'E1', investmentName: 'My PF', notes: 'x' }, next = epfEntry([Y2].map(parsePassbook), { had, dyn: JSON.parse(JSON.stringify(first.dynamicFields)), owner: 'M1', ownerName: 'Ravi Verma' })
    expect(next).toMatchObject({ investmentId: 'E1', investmentName: 'My PF', notes: 'x', currentValue: 33550, investedAmount: 32650, dynamicFields: { monthlyContribution: 13150 } }); const a = savedEpf(next.dynamicFields)
    expect([a.years.length, a.interest, a.rows.length, a.upto]).toEqual([2, 900, 4, '2025-03']); expect(savedEpf({})).toBe(null)
    // the same files again: nothing changes; an older print of a year does not replace the newer
    const again = epfEntry([Y1, Y2].map(parsePassbook), { had: next, dyn: next.dynamicFields, owner: 'M1' }); expect(again.dynamicFields.epfBooks).toEqual(next.dynamicFields.epfBooks)
    const early = book({ fy: 2025, open: [12500, 9900, 2500], printed: '01-05-2025' }); expect(epfEntry([early].map(parsePassbook), { had: next, dyn: next.dynamicFields, owner: 'M1' }).currentValue).toBe(33550)
  })
  it('the yearly return: up to the last year with interest', () => {
    // 1,00,000 there on 1 April 2024, nothing added, 8.25% on 31 March 2025; the running year has no interest yet
    const a = joinPassbooks([book({ fy: 2024, open: [60000, 40000, 0], int: [4950, 3300, 0] }), book({ fy: 2025, open: [64950, 43300, 0] })].map(parsePassbook)), r = epfReturn([a]); expect(r.to).toBe(2025); expect(r.rate).toBeCloseTo(0.0825, 3)
    expect(epfReturn([joinPassbooks([parsePassbook(Y2)])])).toBe(null)
  })
  it('years with the company’s trust: the pension alone; then the money moves in', () => {
    const B = (fy, x) => ({ memberId: 'M1', fy, opening: [0, 0, 0], totals: { in: [0, 0, 15000], moved: [0, 0, 0], out: [0, 0, 0] }, interest: [0, 0, 0], closing: [0, 0, 0], printed: '2027-01-02', closeOn: '', name: 'A', uan: '1', employer: 'X', adds: true, rows: [], ...x })
    const last = B(2026, { totals: { in: [90000, 80000, 10000], moved: [700000, 600000, 0], out: [0, 0, 0] }, closing: [790000, 680000, 10000], rows: [{ month: '2026-05', date: '2026-06-10', you: 700000, employer: 600000, pension: 0, out: false, what: 'TRANSFER' }] })
    const a = joinPassbooks([B(2024), B(2025), last]); expect(a.years.map((y) => !!y.eps)).toEqual([true, true, false]); expect(a.foreign).toBe(1300000); expect(a.gain).toBe(null)
    expect(withPut(a, 900000).gain).toBe(400000); expect(withPut(a, 1400000).gain).toBe(null)
    const e = epfEntry([B(2024), B(2025), last], { owner: 'm' }); expect(e.investedAmount).toBe(0); expect(e.currentValue).toBe(1470000)
    const k = epfEntry([B(2024), B(2025), last], { owner: 'm', movedPut: 900000 }); expect(k.investedAmount).toBe(1070000); expect(savedEpf(k.dynamicFields).gain).toBe(400000)
    // typed on the entry instead: next year's import keeps it, with that year's money added
    const next = B(2027, { opening: [790000, 680000, 10000], totals: { in: [100000, 90000, 15000], moved: [0, 0, 0], out: [0, 0, 0] }, interest: [60000, 50000, 0], closing: [950000, 820000, 25000], printed: '2028-04-20' })
    const n = epfEntry([next], { had: { ...e, investedAmount: 1070000 }, dyn: e.dynamicFields, owner: 'm' }); expect(n.dynamicFields.movedPut).toBe(900000); expect(n.investedAmount).toBe(1770000 - 110000 - 400000)
  })
  it('moved between two employers, both passbooks here: nothing to ask', () => {
    const B = (memberId, fy, x) => ({ memberId, fy, opening: [0, 0, 0], totals: { in: [0, 0, 0], moved: [0, 0, 0], out: [0, 0, 0] }, interest: [0, 0, 0], closing: [0, 0, 0], printed: '2027-01-02', closeOn: '', name: 'A', uan: '1', employer: 'X', adds: true, rows: [], ...x })
    const a = joinPassbooks([B('M1', 2024, { opening: [100000, 90000, 0], totals: { in: [0, 0, 0], moved: [0, 0, 0], out: [108000, 97000, 0] }, interest: [8000, 7000, 0], rows: [{ month: '2024-08', date: '2024-09-01', you: 108000, employer: 97000, pension: 0, out: true, what: '' }] }),
      B('M2', 2024, { totals: { in: [5000, 4000, 0], moved: [108000, 97000, 0], out: [0, 0, 0] }, closing: [113000, 101000, 0], rows: [{ month: '2024-08', date: '2024-09-03', you: 108000, employer: 97000, pension: 0, out: false, what: 'TRANSFER' }] })])
    expect(a.foreign).toBe(0); expect(a.gain).toBe(15000)
  })
})
