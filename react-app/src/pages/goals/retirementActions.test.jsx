// @vitest-environment jsdom
// The retirement card's refill row (RetirementActions): it reads the goal's money from Money for goals, a refill is
// marked done only once, and when Income is short in a fall with nothing to switch it says what to use instead.
import { vi, it, expect, afterEach } from 'vitest'
import { render, fireEvent, screen, cleanup, act } from '@testing-library/react'

const calls = []
vi.mock('../../services/api', () => ({ markRefillDone: vi.fn(async (d) => { calls.push(JSON.parse(JSON.stringify(d))); return { success: true } }) }))
vi.mock('../../context/DataContext', () => ({ useData: () => globalThis.__cfData }))
vi.mock('../../components/Modal', () => ({ default: ({ open, onClose, children }) => (open ? <div><button type="button" onClick={onClose}>close window</button>{children}</div> : null) }))
vi.mock('../../components/buckets/BucketHowItWorks', () => ({ default: () => null }))

afterEach(() => { cleanup(); calls.length = 0 })

// retired 15 Jan 2025, ₹50,000 a month, no inflation: Income target ₹12 L, Stability ₹30 L
const goal = { goalId: 'RET-1', goalName: 'Retirement', goalType: 'Retirement', isActive: true, status: 'On Track', monthlyExpenses: 50000, expectedInflation: 0,
  createdDate: '2025-01-15T00:00:00.000Z', targetDate: '2025-01-15T00:00:00.000Z', targetAmount: 20000000 }
const savings = { investmentId: 'OI-SAV', investmentType: 'Cash / Savings', investmentCategory: 'Cash', investmentName: 'HDFC Savings', currentValue: 100000, status: 'Active', dynamicFields: {} }
const data = (over) => ({
  goalList: [goal], goalPortfolioMappings: [], mfPortfolios: [{ portfolioId: 'P1', portfolioName: 'PFL-Retirement' }],
  mfTransactions: [], stockHoldings: [], stockPortfolios: [], assetAllocations: [], settings: {}, refreshSettings: vi.fn(async () => {}), refreshData: vi.fn(async () => {}),
  ...over,
})

it('a refill is marked done once: the window says so, the card stops offering it, and the data is read again', async () => {
  globalThis.__cfData = data({
    mfHoldings: [
      { portfolioId: 'P1', schemeCode: 'L1', fundName: 'Some Liquid Fund - Direct Growth', category: 'Liquid', units: 40000, currentNav: 10, currentValue: 400000, athNav: 10 },
      { portfolioId: 'P1', schemeCode: 'H1', fundName: 'Some Balanced Advantage Fund - Direct Growth', category: 'Hybrid', units: 150000, currentNav: 20, currentValue: 3000000, athNav: 20 },
      { portfolioId: 'P1', schemeCode: 'E1', fundName: 'Some Flexi Cap Fund - Direct Growth', category: 'Equity', units: 100000, currentNav: 100, currentValue: 10000000, athNav: 100 },
    ],
    otherInvList: [savings],
    settings: { 'IncomePlan:RET-1': JSON.stringify({ v: 1, start: '2025-02', day: 1, sources: [{ kind: 'cash', ref: 'OI-SAV', name: 'HDFC Savings', amount: 50000 }] }) },
  })
  const { RetirementActions } = await import('./RetirementBucketsPage')
  render(<RetirementActions goal={goal} slot="alert" />)
  fireEvent.click(await screen.findByText(/Refill now/))
  await act(async () => { fireEvent.click(screen.getByText(/I did these: mark done/)) })
  expect(screen.getByText(/Marked done ✓/)).toBeTruthy()
  await act(async () => { fireEvent.click(screen.getByText(/Marked done ✓/)) })
  fireEvent.click(screen.getByText('close window'))
  expect(screen.queryByText(/Refill now/)).toBeNull()
  expect(screen.getByText(/Refill marked done/)).toBeTruthy()
  // Income was ₹5 L (savings ₹1 L + liquid ₹4 L = 10 months): one refill of ₹7 L, Growth → the savings account
  expect(calls).toEqual([{ goalId: 'RET-1', ops: [{ from: 'b3', to: 'b1', amount: 700000, toRef: 'OI-SAV' }] }])
  await act(async () => {})
  expect(globalThis.__cfData.refreshSettings).toHaveBeenCalled()
  expect(globalThis.__cfData.refreshData).toHaveBeenCalledWith(true)
})

it('in a fall with Income empty and only EPF and an FD as safe money: no growth sale, the card names them', async () => {
  globalThis.__cfData = data({
    mfHoldings: [{ portfolioId: 'P1', schemeCode: 'E1', fundName: 'Some Flexi Cap Fund - Direct Growth', category: 'Equity', units: 100000, currentNav: 70, currentValue: 7000000, athNav: 100 }],
    otherInvList: [
      { investmentId: 'EPF1', investmentType: 'EPF', investmentCategory: 'Debt', investmentName: 'EPF – Ravi', currentValue: 3000000, status: 'Active', dynamicFields: {} },
      { investmentId: 'FD1', investmentType: 'Fixed Deposit', investmentCategory: 'Debt', investmentName: 'HDFC Bank FD', currentValue: 500000, status: 'Active', dynamicFields: {} },
    ],
  })
  const { RetirementActions } = await import('./RetirementBucketsPage')
  render(<RetirementActions goal={goal} slot="alert" />)
  expect(await screen.findByText(/Income needs ₹6\.00 L more for the next 12 months/)).toBeTruthy()
  expect(screen.getByText(/don't sell them now/).textContent).toMatch(/take ₹5\.00 L from HDFC Bank FD into your savings account, and the other ₹1\.00 L from EPF – Ravi, by their own withdrawal rules/)
  expect(screen.queryByText(/Refill now/)).toBeNull()
})
