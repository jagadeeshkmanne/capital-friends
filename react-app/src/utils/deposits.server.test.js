// The sheet's reader and the emails must show the same value of a deposit as the app: the server's copy (gas-webapp/Deposits.js,
// made by `npm run build:gas`) is run next to the app's own code.
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import { withDepositsToday } from './deposits'

const read = (f) => fs.readFileSync(fileURLToPath(new URL(`../../../gas-webapp/${f}`, import.meta.url)), 'utf8')
const S = vm.createContext({ Logger: { log() {} } })
vm.runInContext(read('Deposits.js'), S)
vm.runInContext(/function depositsToday_\(list\) \{[\s\S]*?\n\}\n/.exec(read('OtherInvestments.js'))[0], S)

const D = (type, put, dyn, status = 'Active') => ({ investmentType: type, investedAmount: put, currentValue: 111, status, dynamicFields: dyn })
const LIST = [
  D('Fixed Deposit', 500000, { interestRate: 7.25, startDate: '2026-02-10', maturityDate: '2028-05-20', interestTo: 'deposit', interestEvery: 'Quarterly' }),
  D('Fixed Deposit', 300000, JSON.stringify({ interestRate: 6.9, startDate: '10/02/2026', maturityDate: '2027-02-10', interestTo: 'bank', interestEvery: 'Monthly' })),
  D('Recurring Deposit', 5000, { monthlyContribution: 5000, interestRate: 6.7, startDate: '2025-03-05', maturityDate: '2030-03-05', maturityAmount: 356900 }),
  D('Fixed Deposit', 100000, { interestRate: 7, maturityDate: '2027-02-10' }), D('Fixed Deposit', 100000, { interestRate: 7, startDate: '2026-02-10', maturityDate: '2027-02-10', interestTo: 'deposit', valueByHand: true }),
  D('Fixed Deposit', 100000, { interestRate: 7, startDate: '2024-02-10', maturityDate: '2025-02-10', interestTo: 'deposit' }, 'Matured'), D('PPF', 5, {}),
]
describe('deposits on the server', () => {
  it('the same values as the app; what cannot be worked out stays as typed', () => {
    const app = withDepositsToday(LIST), server = S.depositsToday_(LIST); expect(server.map((i) => [i.currentValue, i.investedAmount])).toEqual(app.map((i) => [i.currentValue, i.investedAmount]))
    expect(app.map((i) => i.currentValue === 111)).toEqual([false, false, false, true, true, true, true]); expect(app[2].investedAmount).toBeGreaterThan(5000)
  })
})
