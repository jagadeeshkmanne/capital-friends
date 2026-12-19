import test from 'node:test'
import assert from 'node:assert/strict'
import {
  allocateBucketWithdrawal,
  allocateFromFundsByTarget,
  buildGoalAdjustedTargets,
  buildRetirementBucketPlan,
  buildTargetAwareBucketPreview,
  classifyOtherInvestment,
  classifyRetirementHolding,
  getRetirementExpenseBasis,
} from './retirementBuckets.js'

const goal = {
  goalId: 'RET-1',
  monthlyExpenses: 30000,
  expectedInflation: 0.06,
  createdDate: '2026-01-01T00:00:00.000Z',
  targetDate: '2036-01-01T00:00:00.000Z',
}

test('inflates today expenses to the retirement date', () => {
  const result = getRetirementExpenseBasis(goal, new Date('2026-01-01T00:00:00.000Z'))
  assert.ok(Math.abs(result.monthlyExpense - 53725.43) < 5)
})

test('uses allocation detail before broad category labels: a fund is split by its own mix', () => {
  // mostly gold and silver: Growth, whole
  assert.deepEqual(classifyRetirementHolding({ category: 'Multi Asset' }, { Equity: 20, Debt: 20, Commodities: 60 }).shares, { b3: 1 })
  assert.equal(classifyRetirementHolding({ category: 'Large Cap' }, null).bucket, 'b3')
  assert.equal(classifyRetirementHolding({ category: 'Liquid' }, null).bucket, 'b1')
  assert.equal(classifyRetirementHolding({ category: 'Medium Duration Debt' }, null).bucket, 'b2')
  // a balanced advantage fund 60% in equity: 60% Growth, 40% Stability (the larger part names its bucket)
  const baf = classifyRetirementHolding({ category: 'Balanced Advantage' }, { Equity: 60, Debt: 40 })
  assert.equal(baf.bucket, 'b3')
  assert.equal(Math.round(baf.shares.b3 * 100), 60)
  assert.equal(Math.round(baf.shares.b2 * 100), 40)
  // a liquid fund stays whole in Income, whatever its breakdown
  assert.deepEqual(classifyRetirementHolding({ category: 'Liquid', fundName: 'Some Liquid Fund' }, { Debt: 96, Cash: 4 }).shares, { b1: 1 })
  // gold with its breakdown loaded (Commodities 99%): Growth, not left out
  assert.deepEqual(classifyRetirementHolding({ category: 'Other', fundName: 'Nippon India Gold Savings Fund' }, { Commodities: 99, Cash: 1 }).shares, { b3: 1 })
})

test('bond index funds (SDL, G-Sec, target maturity) are Stability; a money manager fund is Income', () => {
  for (const name of ['SBI CRISIL IBX SDL Index - September 2027 Fund - Direct Growth', 'ICICI Prudential Nifty SDL Dec 2028 Index Fund - Direct Growth', 'HDFC Nifty G-Sec Dec 2026 Index Fund - Direct Growth']) {
    assert.equal(classifyRetirementHolding({ category: 'Index', fundName: name }, null).bucket, 'b2', name)
  }
  assert.equal(classifyRetirementHolding({ category: 'Index', fundName: 'UTI Nifty 50 Index Fund - Direct Plan - Growth' }, null).bucket, 'b3')
  assert.equal(classifyRetirementHolding({ category: 'Other', fundName: 'Aditya Birla Sun Life Money Manager Fund - Direct Growth' }, null).bucket, 'b1')
})

test('a savings account named "Pension" is Income money; EPF-like money is locked Stability', () => {
  const pension = classifyOtherInvestment({ investmentType: 'Cash / Savings', investmentCategory: 'Cash', investmentName: 'SBI Pension Account' })
  assert.equal(pension.bucket, 'b1')
  assert.equal(!!pension.locked, false)
  assert.equal(classifyOtherInvestment({ investmentType: 'EPF', investmentCategory: 'Debt' }).locked, true)
  assert.equal(classifyOtherInvestment({ investmentType: 'NPS', investmentCategory: 'Debt', investmentName: 'NPS Tier 1' }).locked, true)
  assert.equal(!!classifyOtherInvestment({ investmentType: 'Fixed Deposit', investmentCategory: 'Debt' }).locked, false)
})

test('expense basis: the day the expenses were saved (from the goal form), else read back from the target, else the created date', () => {
  const day = (s) => new Date(`${s}T00:00:00.000Z`)
  const years = (a, b) => (day(b) - day(a)) / (365.25 * 864e5)
  const created = '2025-04-10', edited = '2026-12-19', retire = '2046-06-30'
  const E = 75000, i = 0.06
  // the form's target when saved on the edit day (retirement age 58: 4% withdrawal rate)
  const target = Math.round((E * 12 / 0.04) * Math.pow(1 + i, years(edited, retire)))
  const g = { monthlyExpenses: E, expectedInflation: i, createdDate: `${created}T00:00:00.000Z`, targetDate: `${retire}T00:00:00.000Z`, targetAmount: target, retirementAge: 58 }
  const atRet = E * Math.pow(1 + i, years(edited, retire))
  // 1. saved with the goal
  assert.ok(Math.abs(getRetirementExpenseBasis({ ...g, expenseAsOf: edited }, day(edited)).monthlyExpense - atRet) < 1)
  // 2. read back from the target (the same day)
  assert.ok(Math.abs(getRetirementExpenseBasis(g, day(edited)).monthlyExpense - atRet) < 1)
  // 3. a target not set from these expenses (the read-back day would be before the goal existed): the created date
  const other = { ...g, targetAmount: target * 1.5 }
  assert.ok(Math.abs(getRetirementExpenseBasis(other, day(edited)).monthlyExpense - E * Math.pow(1 + i, years(created, retire))) < 1)
  // no inflation: today's expenses
  assert.equal(getRetirementExpenseBasis({ ...g, expectedInflation: 0 }, day(edited)).monthlyExpense, E)
  // after retirement it keeps growing with inflation from that day
  const later = getRetirementExpenseBasis({ ...g, expenseAsOf: edited }, day('2047-06-30')).monthlyExpense
  assert.ok(Math.abs(later / atRet - Math.pow(1 + i, years(retire, '2047-06-30'))) < 1e-9)
})

test('shows every fund in its bucket and limits movements to goal-owned units', () => {
  const plan = buildRetirementBucketPlan({
    goal,
    mappings: [
      { goalId: 'RET-1', portfolioId: 'P1', allocationPct: 50 },
      { goalId: 'RET-1', portfolioId: 'P2', allocationPct: 25 },
    ],
    portfolios: [
      { portfolioId: 'P1', portfolioName: 'PFL-Core' },
      { portfolioId: 'P2', portfolioName: 'PFL-Satellite' },
    ],
    holdings: [
      { portfolioId: 'P1', schemeCode: 'L1', fundName: 'Liquid One', category: 'Liquid', units: 10000, currentNav: 100, currentValue: 1000000 },
      { portfolioId: 'P1', schemeCode: 'E1', fundName: 'Equity One', category: 'Flexi Cap', units: 20000, currentNav: 100, currentValue: 2000000 },
      { portfolioId: 'P2', schemeCode: 'H1', fundName: 'Hybrid One', category: 'Balanced Advantage', units: 10000, currentNav: 100, currentValue: 1000000 },
    ],
    b1TargetMonths: 24,
    b2TargetMonths: 60,
    planDate: new Date('2026-01-01T00:00:00.000Z'),
  })

  assert.equal(plan.byBucket.b1.length, 1)
  assert.equal(plan.byBucket.b2.length, 1)
  assert.equal(plan.byBucket.b3.length, 1)
  assert.equal(plan.byBucket.b1[0].goalUnits, 5000)
  const movedFromHybrid = plan.operations
    .flatMap(operation => operation.allocations)
    .filter(item => item.key === 'P2::H1')
    .reduce((sum, item) => sum + item.units, 0)
  assert.ok(movedFromHybrid <= 2500)
})

test('one monthly withdrawal is shared across all B1 funds', () => {
  const result = allocateBucketWithdrawal([
    { key: 'P1::L1', goalValue: 50000, goalUnits: 500, currentNav: 100 },
    { key: 'P2::L2', goalValue: 50000, goalUnits: 500, currentNav: 100 },
  ], 30000)
  assert.equal(Math.round(result.fundedAmount), 30000)
  assert.equal(result.allocations.reduce((sum, item) => sum + item.amount, 0), 30000)
})

test('keeps a funded B2 intact and refills B1 directly from B3', () => {
  const plan = buildRetirementBucketPlan({
    goal: { ...goal, monthlyExpenses: 1000, expectedInflation: 0, targetAmount: 300000 },
    mappings: [{ goalId: 'RET-1', portfolioId: 'P1', allocationPct: 100 }],
    portfolios: [{ portfolioId: 'P1', portfolioName: 'Core' }],
    holdings: [
      { portfolioId: 'P1', schemeCode: 'L1', fundName: 'Liquid', category: 'Liquid', units: 20, currentNav: 100, currentValue: 2000 },
      { portfolioId: 'P1', schemeCode: 'H1', fundName: 'Hybrid', category: 'Balanced Advantage', units: 600, currentNav: 100, currentValue: 60000 },
      { portfolioId: 'P1', schemeCode: 'E1', fundName: 'Equity', category: 'Flexi Cap', units: 3000, currentNav: 100, currentValue: 300000 },
    ],
    b1TargetMonths: 24,
    b2TargetMonths: 60,
    planDate: new Date('2026-01-01T00:00:00.000Z'),
  })

  assert.equal(plan.operations.some(operation => operation.id === 'b2-to-b1'), false)
  assert.equal(plan.operations.find(operation => operation.id === 'b3-to-b1').fundedAmount, 22000)
})

test('does not drain B3 when the linked corpus is below its retirement target', () => {
  const plan = buildRetirementBucketPlan({
    goal: { ...goal, monthlyExpenses: 1000, expectedInflation: 0, targetAmount: 500000 },
    mappings: [{ goalId: 'RET-1', portfolioId: 'P1', allocationPct: 100 }],
    portfolios: [{ portfolioId: 'P1', portfolioName: 'Core' }],
    holdings: [
      { portfolioId: 'P1', schemeCode: 'H1', fundName: 'Hybrid', category: 'Balanced Advantage', units: 600, currentNav: 100, currentValue: 60000 },
      { portfolioId: 'P1', schemeCode: 'E1', fundName: 'Equity', category: 'Flexi Cap', units: 3000, currentNav: 100, currentValue: 300000 },
    ],
    b1TargetMonths: 24,
    b2TargetMonths: 60,
    planDate: new Date('2026-01-01T00:00:00.000Z'),
  })

  assert.equal(plan.targets.b3, 416000)
  assert.equal(plan.operations.length, 0)
  assert.equal(plan.fundingGap, 140000)
  assert.equal(plan.targetShortfall, 140000)
})

test('one linked portfolio can supply a different fund to each bucket', () => {
  const plan = buildRetirementBucketPlan({
    goal: { ...goal, monthlyExpenses: 1000, expectedInflation: 0, targetAmount: 300000 },
    mappings: [{ goalId: 'RET-1', portfolioId: 'P1', allocationPct: 50 }],
    portfolios: [{ portfolioId: 'P1', portfolioName: 'One Portfolio' }],
    holdings: [
      { portfolioId: 'P1', schemeCode: 'L1', fundName: 'Liquid Fund', category: 'Liquid', units: 1000, currentNav: 100, currentValue: 100000 },
      { portfolioId: 'P1', schemeCode: 'H1', fundName: 'Hybrid Fund', category: 'Balanced Advantage', units: 1000, currentNav: 100, currentValue: 100000 },
      { portfolioId: 'P1', schemeCode: 'E1', fundName: 'Equity Fund', category: 'Flexi Cap', units: 1000, currentNav: 100, currentValue: 100000 },
    ],
    assetAllocations: [
      { fundCode: 'H1', assetAllocation: { Equity: 60, Debt: 40 } },
      { fundCode: 'E1', assetAllocation: { Equity: 90, Debt: 10 } },
    ],
    planDate: new Date('2026-01-01T00:00:00.000Z'),
  })

  // each fund by its own mix: the hybrid (60% equity) leads Stability with its debt part, the equity fund (90%)
  // leads Growth; the liquid fund is Income, whole
  assert.equal(plan.byBucket.b1[0].schemeCode, 'L1')
  assert.equal(plan.byBucket.b2[0].schemeCode, 'H1')
  assert.equal(plan.byBucket.b3[0].schemeCode, 'E1')
  assert.equal(plan.byBucket.b1[0].goalValue, 50000)
  assert.equal(Math.round(plan.byBucket.b2[0].goalValue), 20000)
  assert.equal(Math.round(plan.byBucket.b3[0].goalValue), 45000)
  assert.equal(Math.round(plan.totals.b2), 25000)
  assert.equal(Math.round(plan.totals.b3), 75000)
})

test('retirement glide path creates goal-specific fund targets', () => {
  const funds = buildGoalAdjustedTargets([
    { key: 'P1::E1', portfolioId: 'P1', bucket: 'b3', targetAllocationPct: 70, goalValue: 700, equityPercent: 100 },
    { key: 'P1::D1', portfolioId: 'P1', bucket: 'b2', targetAllocationPct: 30, goalValue: 300, equityPercent: 0 },
  ], 60)

  assert.equal(Math.round(funds.find(fund => fund.key === 'P1::E1').effectiveTargetAllocationPct), 60)
  assert.equal(Math.round(funds.find(fund => fund.key === 'P1::D1').effectiveTargetAllocationPct), 40)
})

test('target-aware switches reduce an overweight growth fund first', () => {
  const result = allocateFromFundsByTarget([
    {
      key: 'P1::E1', portfolioId: 'P1', goalValue: 350, portfolioGoalValue: 1000,
      goalUnits: 350, currentNav: 1, targetAllocationPct: 40, equityPercent: 90,
    },
    {
      key: 'P1::E2', portfolioId: 'P1', goalValue: 250, portfolioGoalValue: 1000,
      goalUnits: 250, currentNav: 1, targetAllocationPct: 15, equityPercent: 100,
    },
  ], 80)

  assert.equal(result.allocations.length, 1)
  assert.equal(result.allocations[0].key, 'P1::E2')
  assert.equal(result.allocations[0].amount, 80)
})

test('far-future preview corrects only today glide-path gap', () => {
  const operations = buildTargetAwareBucketPreview({
    allFunds: [
      {
        key: 'P1::E1', portfolioId: 'P1', bucket: 'b3', goalValue: 700,
        portfolioGoalValue: 1000, goalUnits: 700, currentNav: 1,
        targetAllocationPct: 70, effectiveTargetAllocationPct: 60, equityPercent: 100,
      },
      {
        key: 'P1::H1', portfolioId: 'P1', bucket: 'b2', goalValue: 300,
        portfolioGoalValue: 1000, goalUnits: 300, currentNav: 1,
        targetAllocationPct: 30, effectiveTargetAllocationPct: 40, equityPercent: 0,
      },
    ],
    // These future bucket targets must not determine today's switch amount.
    targets: { b1: 250, b2: 500, b3: 250 },
  })

  assert.equal(operations.length, 1)
  assert.equal(operations[0].id, 'preview-P1-b3-to-b2')
  assert.equal(operations[0].fundedAmount, 100)
  assert.equal(operations[0].allocations[0].units, 100)
})

test('target-aware preview never transfers between linked portfolios', () => {
  const operations = buildTargetAwareBucketPreview({
    allFunds: [
      {
        key: 'P1::E1', portfolioId: 'P1', bucket: 'b3', goalValue: 800,
        portfolioGoalValue: 1000, goalUnits: 800, currentNav: 1,
        effectiveTargetAllocationPct: 60, equityPercent: 100,
      },
      {
        key: 'P1::H1', portfolioId: 'P1', bucket: 'b2', goalValue: 200,
        portfolioGoalValue: 1000, goalUnits: 200, currentNav: 1,
        effectiveTargetAllocationPct: 40, equityPercent: 0,
      },
      {
        key: 'P2::E1', portfolioId: 'P2', bucket: 'b3', goalValue: 400,
        portfolioGoalValue: 1000, goalUnits: 400, currentNav: 1,
        effectiveTargetAllocationPct: 60, equityPercent: 100,
      },
      {
        key: 'P2::H1', portfolioId: 'P2', bucket: 'b2', goalValue: 600,
        portfolioGoalValue: 1000, goalUnits: 600, currentNav: 1,
        effectiveTargetAllocationPct: 40, equityPercent: 0,
      },
    ],
  })

  assert.equal(operations.length, 1)
  assert.equal(operations[0].portfolioId, 'P1')
  assert.equal(operations[0].fundedAmount, 200)
  assert.ok(operations[0].allocations.every(item => item.portfolioId === 'P1'))
})

test('linked EPF counts in the Stability bucket but is never sold', () => {
  assert.equal(classifyOtherInvestment({ investmentType: 'EPF', investmentCategory: 'Debt' }).bucket, 'b2')
  assert.equal(classifyOtherInvestment({ investmentType: 'Fixed Deposit', investmentCategory: 'Debt' }).bucket, 'b2') // regular FD: Stability, refills Income at maturity
  assert.equal(classifyOtherInvestment({ investmentType: 'Sweep-in FD', investmentCategory: 'Cash' }).bucket, 'b1')
  assert.equal(classifyOtherInvestment({ investmentType: 'Real Estate', investmentCategory: 'Property' }).bucket, null)
  const plan = buildRetirementBucketPlan({
    goal: { ...goal, targetAmount: 30000000 },
    mappings: [
      { goalId: 'RET-1', portfolioId: 'PF-1', allocationPct: 100 },
      { goalId: 'RET-1', portfolioId: 'INV-EPF', allocationPct: 100 },
    ],
    holdings: [{ portfolioId: 'PF-1', schemeCode: '1', fundName: 'Nifty 50 Index Fund', category: 'Index', units: 1000, currentNav: 1000, currentValue: 1000000 }],
    portfolios: [{ portfolioId: 'PF-1', portfolioName: 'Core' }],
    otherInvestments: [{ investmentId: 'INV-EPF', investmentName: 'EPF', investmentType: 'EPF', investmentCategory: 'Debt', currentValue: 2800000, status: 'Active' }],
    planDate: new Date('2026-01-01T00:00:00.000Z'),
  })
  assert.equal(plan.totals.b2, 2800000)
  assert.equal(plan.totals.b3, 1000000)
  for (const op of plan.operations) for (const a of op.allocations) assert.notEqual(a.portfolioId, 'INV-EPF')
})

test('EPF / PPF / NPS never land in Income, whatever category they were saved with', () => {
  assert.equal(classifyOtherInvestment({ investmentType: 'EPF', investmentCategory: 'Cash' }).bucket, 'b2')
  assert.equal(classifyOtherInvestment({ investmentType: 'Cash / Savings', investmentCategory: 'Cash', investmentName: 'Provident fund' }).bucket, 'b2')
  assert.equal(classifyOtherInvestment({ investmentType: 'Cash / Savings', investmentCategory: 'Cash', investmentName: 'Savings account' }).bucket, 'b1')
})
