import test from 'node:test'
import assert from 'node:assert/strict'
import { assessGrowthMarket, buildBucketRefillPlan, refillSchedule } from './bucketRefill.js'

// ₹50,000 a month (no inflation): income target ₹12L, stability ₹30L, stability floor ₹12L.
const goal = {
  goalId: 'RET-1',
  goalName: 'Retirement',
  monthlyExpenses: 50000,
  expectedInflation: 0,
  createdDate: '2025-01-15T00:00:00.000Z',
  targetDate: '2025-01-15T00:00:00.000Z',
  targetAmount: 20000000, // ₹2 Cr target, corpus below is smaller on purpose
}
const base = {
  goal,
  mappings: [{ goalId: 'RET-1', portfolioId: 'P1', allocationPct: 100 }],
  portfolios: [{ portfolioId: 'P1', portfolioName: 'PFL-Retirement' }],
}
const ON_REFILL_DATE = new Date('2027-01-20T00:00:00.000Z')
const MID_YEAR = new Date('2027-07-01T00:00:00.000Z')

function holdings({ b1, b2, b3, nav = 100, ath = 100, extraGrowth }) {
  const list = [
    { portfolioId: 'P1', schemeCode: 'L1', fundName: 'Liquid Fund', category: 'Liquid', units: b1 / 10, currentNav: 10, currentValue: b1 },
    { portfolioId: 'P1', schemeCode: 'H1', fundName: 'Balanced Advantage Fund', category: 'Balanced Advantage', units: b2 / 20, currentNav: 20, currentValue: b2 },
    { portfolioId: 'P1', schemeCode: 'E1', fundName: 'Flexi Cap Fund', category: 'Flexi Cap', units: b3 / nav, currentNav: nav, currentValue: b3, athNav: ath },
  ]
  return extraGrowth ? [...list, extraGrowth] : list
}

const amountOf = (plan, id) => Math.round(plan.operations.find(op => op.id === id)?.fundedAmount || 0)
const ids = plan => plan.operations.map(op => op.id)

test('good market, stability full: growth refills income directly, stability untouched', () => {
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 600000, b2: 3000000, b3: 11800000, nav: 98 }), planDate: ON_REFILL_DATE })
  assert.equal(plan.market.status, 'good')
  assert.deepEqual(ids(plan), ['b3-to-b1'])
  assert.equal(amountOf(plan, 'b3-to-b1'), 600000)
  assert.equal(plan.status, 'due')
})

test('underfunded corpus does not block the refill, it only warns', () => {
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 600000, b2: 3000000, b3: 3000000, nav: 99 }), planDate: ON_REFILL_DATE })
  assert.equal(amountOf(plan, 'b3-to-b1'), 600000)
  assert.ok(plan.warnings.some(w => w.code === 'high-withdrawal'))
})

test('crash: stability refills income, growth is not sold', () => {
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 600000, b2: 3000000, b3: 8000000, nav: 70 }), planDate: ON_REFILL_DATE })
  assert.equal(plan.market.status, 'down')
  assert.deepEqual(ids(plan), ['b2-to-b1-down'])
  assert.equal(amountOf(plan, 'b2-to-b1-down'), 600000)
  assert.equal(plan.operations.some(op => op.from === 'b3'), false)
})

test('recovery year: growth refills income and tops stability back to 5 years', () => {
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 600000, b2: 1800000, b3: 11000000, nav: 96 }), planDate: ON_REFILL_DATE })
  assert.deepEqual(ids(plan), ['b3-to-b1', 'b3-to-b2'])
  assert.equal(amountOf(plan, 'b3-to-b1'), 600000)
  // gap of 2 years: two steps a month apart; this is the first (half the gap, at least 12 months)
  assert.equal(amountOf(plan, 'b3-to-b2'), 600000)
  assert.equal(Math.round(plan.after.b2), 2400000)
})

test('big Stability gap: second step waits a month after the first is marked done, then goes ahead in a good market', () => {
  const h = holdings({ b1: 1200000, b2: 1500000, b3: 11800000 })
  const log = [{ at: '2027-06-20', ops: [{ from: 'b3', to: 'b2', amount: 750000 }] }]
  const soon = buildBucketRefillPlan({ ...base, holdings: h, planDate: MID_YEAR, refillLog: log })
  assert.equal(soon.operations.some(op => op.id === 'b3-to-b2'), false)
  assert.ok(soon.warnings.some(w => w.code === 'stability-step-wait'))
  assert.notEqual(soon.status, 'due')
  const later = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 1200000, b2: 2250000, b3: 11050000 }), planDate: new Date('2027-08-01T00:00:00.000Z'), refillLog: log })
  assert.equal(amountOf(later, 'b3-to-b2'), 750000)
  assert.equal(later.status, 'due')
})

test('this year\'s Income refill marked done: not asked again until next year (unless Income drops to 12 months)', () => {
  const log = [{ at: '2027-01-22', ops: [{ from: 'b2', to: 'b1', amount: 600000 }] }]
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 900000, b2: 3000000, b3: 11800000, nav: 70 }), planDate: new Date('2027-02-25T00:00:00.000Z'), refillLog: log })
  assert.notEqual(plan.status, 'due')
  assert.equal(plan.incomeRefilledOn.toISOString().slice(0, 10), '2027-01-22')
})

test('long fall: stability stops at its 2-year floor and the plan warns', () => {
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 600000, b2: 1400000, b3: 8000000, nav: 75 }), planDate: ON_REFILL_DATE })
  assert.equal(amountOf(plan, 'b2-to-b1-down'), 200000)
  const warning = plan.warnings.find(w => w.code === 'stability-floor')
  assert.ok(warning)
  assert.equal(Math.round(warning.amount), 400000)
})

test('good market: stability extra above 5 years is used before selling growth', () => {
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 600000, b2: 3300000, b3: 11800000, nav: 100 }), planDate: ON_REFILL_DATE })
  assert.deepEqual(ids(plan), ['b2-to-b1', 'b3-to-b1'])
  assert.equal(amountOf(plan, 'b2-to-b1'), 300000)
  assert.equal(amountOf(plan, 'b3-to-b1'), 300000)
})

test('no all-time-high data: growth is protected and the plan warns', () => {
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 600000, b2: 3000000, b3: 11800000, ath: 0 }), planDate: ON_REFILL_DATE })
  assert.equal(plan.market.status, 'unknown')
  assert.deepEqual(ids(plan), ['b2-to-b1-down'])
  assert.ok(plan.warnings.some(w => w.code === 'market-unknown'))
})

test('sells growth funds near their high before the ones that fell', () => {
  const fallen = { portfolioId: 'P1', schemeCode: 'E2', fundName: 'Small Cap Fund', category: 'Small Cap', units: 10000, currentNav: 75, currentValue: 750000, athNav: 100 }
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 600000, b2: 3000000, b3: 11000000, nav: 99, extraGrowth: fallen }), planDate: ON_REFILL_DATE })
  assert.equal(plan.market.status, 'good')
  const sold = plan.operations.find(op => op.id === 'b3-to-b1').allocations
  assert.deepEqual(sold.map(a => a.schemeCode), ['E1'])
})

test('refill timing: due on the yearly date, early when income drops to 12 months, otherwise waits', () => {
  const midYear18 = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 900000, b2: 3000000, b3: 11800000 }), planDate: MID_YEAR })
  assert.equal(midYear18.status, 'not-due')
  assert.ok(midYear18.nextCheckDate > MID_YEAR)
  const midYear12 = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 600000, b2: 3000000, b3: 11800000 }), planDate: MID_YEAR })
  assert.equal(midYear12.status, 'due')
  const full = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 1200000, b2: 3000000, b3: 11800000 }), planDate: ON_REFILL_DATE })
  assert.equal(full.status, 'ok')
  assert.equal(full.operations.length, 0)
})

test('before retirement the plan is a preview', () => {
  const future = { ...goal, targetDate: '2040-01-15T00:00:00.000Z' }
  const plan = buildBucketRefillPlan({ ...base, goal: future, holdings: holdings({ b1: 600000, b2: 3000000, b3: 11800000 }), planDate: ON_REFILL_DATE })
  assert.equal(plan.status, 'not-started')
  const soon = buildBucketRefillPlan({ ...base, goal: { ...goal, targetDate: '2029-01-15T00:00:00.000Z' }, holdings: holdings({ b1: 600000, b2: 3000000, b3: 11800000 }), planDate: ON_REFILL_DATE })
  assert.equal(soon.status, 'building')
  assert.equal(plan.operations.length, 0)
})

test('market check is weighted by value and schedule uses the retirement anniversary', () => {
  const market = assessGrowthMarket([
    { key: 'a', goalValue: 900, currentNav: 95, athNav: 100 },
    { key: 'b', goalValue: 100, currentNav: 50, athNav: 100 },
  ])
  assert.equal(Math.round(market.weightedBelowAthPct * 10) / 10, 9.5)
  assert.equal(market.status, 'good')
  const schedule = refillSchedule(goal, MID_YEAR)
  assert.equal(schedule.lastDate.toISOString().slice(0, 10), '2027-01-15')
  assert.equal(schedule.nextDate.toISOString().slice(0, 10), '2028-01-15')
})

test('stability used in a crash, market back near its high mid-year: growth refills stability now', () => {
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 1200000, b2: 1500000, b3: 11800000 }), planDate: MID_YEAR })
  assert.deepEqual(ids(plan), ['b3-to-b2'])
  assert.equal(amountOf(plan, 'b3-to-b2'), 750000) // gap 2.5 years: first of two steps
  assert.equal(plan.status, 'due')
})

test('stability only a little short mid-year (under 6 months): waits for the yearly date', () => {
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 1200000, b2: 2800000, b3: 11800000 }), planDate: MID_YEAR })
  assert.deepEqual(ids(plan), ['b3-to-b2'])
  assert.equal(plan.status, 'not-due')
})

test('stability short mid-year but the market is still down: growth is not sold', () => {
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 1200000, b2: 1500000, b3: 8000000, nav: 70 }), planDate: MID_YEAR })
  assert.equal(plan.operations.some(op => op.from === 'b3'), false)
  assert.notEqual(plan.status, 'due')
})

test('a goal the sheet marks Achieved (fully funded) before its date is not retired: no refill', () => {
  // the Goals sheet sets "Achieved" when the money reaches 100% of the target; someone who stops working early moves
  // the goal's date instead
  const funded = { ...goal, status: 'Achieved', targetDate: '2035-01-15T00:00:00.000Z' }
  const plan = buildBucketRefillPlan({ ...base, goal: funded, holdings: holdings({ b1: 600000, b2: 3000000, b3: 11800000 }), planDate: MID_YEAR })
  assert.equal(plan.schedule.retired, false)
  assert.equal(plan.status, 'not-started')
  assert.equal(plan.operations.length, 0)
})

test('last 5 years: buckets are built in quarterly steps, never in one go', () => {
  // 2 years to retirement, nothing built yet: target ₹42L (12 + 30), 8 quarters left → ₹5.25L this quarter.
  const soon = { ...goal, targetDate: '2029-01-15T00:00:00.000Z' }
  const plan = buildBucketRefillPlan({ ...base, goal: soon, holdings: holdings({ b1: 0, b2: 0, b3: 5000000 }), planDate: ON_REFILL_DATE })
  assert.equal(plan.status, 'building')
  assert.equal(plan.build.quartersLeft, 8)
  const moved = plan.operations.reduce((s, op) => s + op.fundedAmount, 0)
  assert.equal(Math.round(moved), 525000)
  assert.ok(moved < 0.15 * 5000000)
  // Within 2 years of retirement, the step is shared between Income and Stability.
  assert.deepEqual(plan.operations.map(op => op.to).sort(), ['b1', 'b2'])
})

test('3-5 years out: the quarterly step goes to Stability first', () => {
  const later = { ...goal, targetDate: '2031-01-15T00:00:00.000Z' }
  const plan = buildBucketRefillPlan({ ...base, goal: later, holdings: holdings({ b1: 0, b2: 0, b3: 9000000 }), planDate: ON_REFILL_DATE })
  assert.equal(plan.status, 'building')
  assert.deepEqual(plan.operations.map(op => op.to), ['b2'])
  assert.equal(Math.round(plan.build.stepAmount), Math.round(4200000 / 16))
})

test('building: a bad market skips the quarter, and one step per quarter', () => {
  const soon = { ...goal, targetDate: '2029-01-15T00:00:00.000Z' }
  const down = buildBucketRefillPlan({ ...base, goal: soon, holdings: holdings({ b1: 0, b2: 0, b3: 5000000, nav: 75 }), planDate: ON_REFILL_DATE })
  assert.equal(down.status, 'building-wait')
  assert.equal(down.operations.length, 0)
  const done = buildBucketRefillPlan({ ...base, goal: soon, holdings: holdings({ b1: 0, b2: 600000, b3: 4400000 }), planDate: ON_REFILL_DATE, lastBucketMoveDate: '2027-01-05' })
  assert.equal(done.status, 'step-done')
  assert.equal(done.operations.length, 0)
  const built = buildBucketRefillPlan({ ...base, goal: soon, holdings: holdings({ b1: 1200000, b2: 3000000, b3: 5000000 }), planDate: ON_REFILL_DATE })
  assert.equal(built.status, 'built')
})

test('negative or zero expenses are treated as not set', () => {
  const plan = buildBucketRefillPlan({ ...base, goal: { ...goal, monthlyExpenses: -5000 }, holdings: holdings({ b1: 600000, b2: 3000000, b3: 11800000 }), planDate: ON_REFILL_DATE })
  assert.equal(plan.noExpenses, true)
})

test('growth funds without all-time-high data are sold only after funds near their high', () => {
  const noAth = { portfolioId: 'P1', schemeCode: 'E9', fundName: 'New Fund', category: 'Flexi Cap', units: 10000, currentNav: 100, currentValue: 1000000, athNav: 0 }
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 600000, b2: 3000000, b3: 11000000, nav: 99, extraGrowth: noAth }), planDate: ON_REFILL_DATE })
  const sold = plan.operations.find(op => op.id === 'b3-to-b1').allocations
  assert.deepEqual(sold.map(a => a.schemeCode), ['E1'])
})

test('funds are placed in a bucket from the automatic category and the name, without manual input', async () => {
  const { classifyRetirementHolding } = await import('./retirementBuckets.js')
  const cases = [
    ['Liquid', 'Parag Parikh Liquid Fund - Direct Plan - Growth', 'b1'],
    ['Debt', 'HDFC Ultra Short Term Fund - Direct Growth', 'b1'],
    ['Debt', 'ICICI Prudential Corporate Bond Fund - Direct Plan - Growth', 'b2'],
    ['Gilt', 'SBI Magnum Gilt Fund - Direct Growth', 'b2'],
    ['Hybrid', 'ICICI Prudential Balanced Advantage Fund - Direct Growth', 'b2'],
    ['Hybrid', 'Canara Robeco Equity Hybrid Fund - Direct Growth', 'b3'],
    ['Hybrid', 'Quant Aggressive Hybrid Fund - Direct Growth', 'b3'],
    ['Multi-Asset', 'Nippon India Multi Asset Omni FoF - Direct Growth', 'b2'],
    ['Other', 'Motilal Oswal Asset Allocation Passive FoF - Conservative - Direct Growth', 'b2'],
    ['Equity', 'Parag Parikh Flexi Cap Fund - Direct Plan - Growth', 'b3'],
    ['Other', 'Motilal Oswal Multi Factor Passive FoF - Direct Growth', 'b3'],
    ['Index', 'Motilal Oswal Nasdaq 100 Fund of Fund - Direct Growth', 'b3'],
    ['Commodity', 'Nippon India Gold Savings Fund - Direct Growth', 'b3'],
    ['Other', 'Edelweiss Bharat Bond ETF - April 2030', 'b2'],
    ['', 'Mirae Asset Nifty Midcap 150 ETF', 'b3'],
  ]
  for (const [category, fundName, bucket] of cases) {
    assert.equal(classifyRetirementHolding({ category, fundName }, null).bucket, bucket, fundName)
  }
})

test('tiny gaps (rounding, a few days of spending) are not suggested as steps', () => {
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 600000, b2: 2999700, b3: 11800000 }), planDate: ON_REFILL_DATE })
  assert.deepEqual(ids(plan), ['b3-to-b1'])
})

test('late starter, market down, no safe money: 1 year of income from growth, nothing more', () => {
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 0, b2: 0, b3: 8000000, nav: 70 }), planDate: ON_REFILL_DATE })
  assert.equal(plan.market.status, 'down')
  assert.deepEqual(ids(plan), ['b3-to-b1-late'])
  assert.equal(amountOf(plan, 'b3-to-b1-late'), 600000)
  assert.ok(plan.warnings.some(w => w.code === 'late-start'))
  assert.equal(plan.warnings.some(w => w.code === 'stability-floor'), false)
})

test('late starter, market down, a little safe money: Stability pays (below its 2 years) for 1 year of income, growth is not sold', () => {
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 0, b2: 1400000, b3: 8000000, nav: 70 }), planDate: ON_REFILL_DATE })
  assert.deepEqual(ids(plan), ['b2-to-b1-down'])
  assert.equal(amountOf(plan, 'b2-to-b1-down'), 600000)
  assert.equal(Math.round(plan.warnings.find(w => w.code === 'below-floor').amount), 400000)
  assert.equal(plan.operations.some(op => op.from === 'b3'), false)
})

test('late starter, good market: both safe buckets are filled from growth now', () => {
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 0, b2: 0, b3: 11800000, nav: 98 }), planDate: ON_REFILL_DATE })
  assert.deepEqual(ids(plan), ['b3-to-b1', 'b3-to-b2'])
  assert.equal(amountOf(plan, 'b3-to-b1'), 1200000)
  assert.equal(amountOf(plan, 'b3-to-b2'), 1500000) // Stability empty: half now, the rest a month later
})

test('SWPs since the last CAS import lower Income for the refill too (early refill not missed)', () => {
  const h = holdings({ b1: 1200000, b2: 3000000, b3: 11800000, nav: 70 })
  assert.notEqual(buildBucketRefillPlan({ ...base, holdings: h, planDate: MID_YEAR }).status, 'due')
  const plan = buildBucketRefillPlan({ ...base, holdings: h, planDate: MID_YEAR, b1Pending: 600000 })
  assert.equal(plan.status, 'due')
  assert.equal(amountOf(plan, 'b2-to-b1-down'), 600000)
})


// ── Round 1: the goal's money from Money for goals, EPF / FDs never sold, no growth sold in a fall or at a loss ──
const others = (list) => ({ otherInvestments: list, mappings: [...base.mappings, ...list.map(o => ({ goalId: 'RET-1', portfolioId: o.investmentId, allocationPct: 100 }))] })
const epf = (value) => ({ investmentId: 'EPF1', investmentType: 'EPF', investmentName: 'EPF', investmentCategory: 'Debt', currentValue: value, status: 'Active' })
const fd = (value) => ({ investmentId: 'FD1', investmentType: 'Fixed Deposit', investmentName: 'HDFC FD', investmentCategory: 'Debt', currentValue: value, status: 'Active' })

test('good market: EPF above 5 years does not make the plan sell the sellable Stability fund', () => {
  // Stability = EPF ₹30 L + balanced advantage ₹10 L (80 months), but only ₹10 L can be sold: under its 2 years
  const plan = buildBucketRefillPlan({ ...base, ...others([epf(3000000)]), holdings: holdings({ b1: 600000, b2: 1000000, b3: 10000000, nav: 100 }), planDate: ON_REFILL_DATE })
  assert.deepEqual(ids(plan), ['b3-to-b1'])
  assert.equal(amountOf(plan, 'b3-to-b1'), 600000)
})

test('good market: a large sellable Stability above 5 years still pays Income first', () => {
  const plan = buildBucketRefillPlan({ ...base, ...others([epf(3000000)]), holdings: holdings({ b1: 600000, b2: 5000000, b3: 10000000, nav: 100 }), planDate: ON_REFILL_DATE })
  assert.deepEqual(ids(plan), ['b2-to-b1'])
  assert.equal(amountOf(plan, 'b2-to-b1'), 600000)
})

test('last 2 years before retiring: Income is built even when EPF fills Income + Stability on paper', () => {
  const soon = { ...goal, targetDate: '2028-07-20T00:00:00.000Z' }   // 18 months: 6 quarters
  const plan = buildBucketRefillPlan({ ...base, ...others([epf(4500000)]), goal: soon, holdings: holdings({ b1: 0, b2: 0, b3: 9000000, nav: 100 }), planDate: ON_REFILL_DATE })
  assert.equal(plan.status, 'building')
  assert.deepEqual(ids(plan), ['build-b3-to-b1'])
  assert.equal(amountOf(plan, 'build-b3-to-b1'), 200000)   // ₹12 L / 6 quarters
})

test('crash, Income empty, nothing to switch but EPF and an FD: growth is not sold, the plan names the safe money', async () => {
  const { refillBlock } = await import('./bucketActions.js')
  const plan = buildBucketRefillPlan({ ...base, ...others([epf(3000000), fd(500000)]), holdings: holdings({ b1: 0, b2: 0, b3: 8000000, nav: 70 }), planDate: ON_REFILL_DATE })
  assert.equal(plan.market.status, 'down')
  assert.equal(plan.operations.length, 0)
  const w = plan.warnings.find(x => x.code === 'use-safe-money')
  assert.equal(Math.round(w.amount), 600000)
  assert.deepEqual(w.sources.map(x => x.name).sort(), ['EPF', 'HDFC FD'])
  assert.equal(plan.status, 'due')
  const block = refillBlock(plan)
  assert.match(block.title, /₹6\.00 L/)
  assert.match(block.text, /don't sell them now/)
})

test('late starter with no safe money at all: 1 year from growth, funds above their cost first', () => {
  const above = { portfolioId: 'P1', schemeCode: 'E2', fundName: 'Large Cap Fund', category: 'Large Cap', units: 40000, currentNav: 80, currentValue: 3200000, athNav: 100, avgNav: 60 }
  const plan = buildBucketRefillPlan({ ...base, holdings: [...holdings({ b1: 0, b2: 0, b3: 5000000, nav: 70 }).map(h => (h.schemeCode === 'E1' ? { ...h, avgNav: 90 } : h)), above], planDate: ON_REFILL_DATE })
  assert.deepEqual(ids(plan), ['b3-to-b1-late'])
  assert.equal(amountOf(plan, 'b3-to-b1-late'), 600000)
  const sold = plan.operations[0].allocations
  assert.deepEqual(sold.map(a => a.schemeCode), ['E2'])   // E1 is below what it cost (₹70 vs ₹90): not touched
  assert.equal(plan.warnings.find(w => w.code === 'late-start').atLoss, 0)
})

test('good market: a growth fund below what it cost is not sold; others pay', () => {
  const loss = { portfolioId: 'P1', schemeCode: 'E3', fundName: 'New Small Cap Fund', category: 'Small Cap', units: 10000, currentNav: 99, currentValue: 990000, athNav: 100, avgNav: 105 }
  const plan = buildBucketRefillPlan({ ...base, holdings: [...holdings({ b1: 600000, b2: 3000000, b3: 11000000, nav: 99 }), loss], planDate: ON_REFILL_DATE })
  const sold = plan.operations.find(op => op.id === 'b3-to-b1').allocations
  assert.deepEqual(sold.map(a => a.schemeCode), ['E1'])
})

test('good market, every growth fund below cost: Stability pays instead (reason: growth short)', () => {
  const h = holdings({ b1: 600000, b2: 3000000, b3: 11800000, nav: 98 }).map(x => (x.schemeCode === 'E1' ? { ...x, avgNav: 120 } : x))
  const plan = buildBucketRefillPlan({ ...base, holdings: h, planDate: ON_REFILL_DATE })
  assert.deepEqual(ids(plan), ['b2-to-b1-down'])
  assert.equal(plan.operations[0].reason, 'growth-short')
})

test('no all-time-high data: Stability pays, and the reason says the market is not known (not "down")', () => {
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 600000, b2: 3000000, b3: 11800000, ath: 0 }), planDate: ON_REFILL_DATE })
  assert.equal(plan.operations[0].reason, 'market-unknown')
})

test('a fund split by its own mix counts in both buckets; selling it takes from both, and the after picture says so', () => {
  // balanced advantage fund with a breakdown: 64% equity → ₹6.4 L Growth, ₹3.6 L Stability; debt fund ₹26.4 L
  const h = [
    { portfolioId: 'P1', schemeCode: 'L1', fundName: 'Liquid Fund', category: 'Liquid', units: 60000, currentNav: 10, currentValue: 600000 },
    { portfolioId: 'P1', schemeCode: 'D1', fundName: 'Corporate Bond Fund', category: 'Debt', units: 132000, currentNav: 20, currentValue: 2640000 },
    { portfolioId: 'P1', schemeCode: 'B1', fundName: 'Balanced Advantage Fund', category: 'Hybrid', units: 50000, currentNav: 20, currentValue: 1000000, athNav: 20 },
  ]
  const assetAllocations = [{ fundCode: 'B1', assetAllocation: { Equity: 64, Debt: 30, Cash: 6 } }]
  const plan = buildBucketRefillPlan({ ...base, holdings: h, assetAllocations, planDate: ON_REFILL_DATE })
  assert.equal(Math.round(plan.totals.b2), 3000000)
  assert.equal(Math.round(plan.totals.b3), 640000)
  // Income needs ₹6 L: the fund is the only growth money, so ₹6 L of it is sold: ₹3.84 L of Growth, ₹2.16 L of Stability
  assert.deepEqual(ids(plan), ['b3-to-b1', 'b3-to-b2'])
  const toIncome = plan.operations[0]
  assert.equal(Math.round(toIncome.fundedAmount), 600000)
  assert.equal(Math.round(toIncome.effect.b3), -384000)
  assert.equal(Math.round(toIncome.effect.b2), -216000)
  // then Stability is brought back to 5 years net of the part of the fund sold with it
  assert.equal(Math.round(plan.after.b1), 1200000)
  assert.equal(Math.round(plan.after.b2), 3000000)
  // never more units than the goal holds
  const units = plan.operations.flatMap(op => op.allocations).filter(a => a.schemeCode === 'B1').reduce((t, a) => t + a.units, 0)
  assert.ok(units <= 50000 + 1e-6)
})

test('a fund split by its own mix: a large debt fund means growth pays Income (Stability already holds 5 years)', () => {
  const h = [
    { portfolioId: 'P1', schemeCode: 'L1', fundName: 'Liquid Fund', category: 'Liquid', units: 60000, currentNav: 10, currentValue: 600000 },
    { portfolioId: 'P1', schemeCode: 'D1', fundName: 'Corporate Bond Fund', category: 'Debt', units: 132000, currentNav: 20, currentValue: 2640000 },
    { portfolioId: 'P1', schemeCode: 'B1', fundName: 'Balanced Advantage Fund', category: 'Hybrid', units: 50000, currentNav: 20, currentValue: 1000000, athNav: 20 },
    { portfolioId: 'P1', schemeCode: 'E1', fundName: 'Flexi Cap Fund', category: 'Flexi Cap', units: 100000, currentNav: 98, currentValue: 9800000, athNav: 100 },
  ]
  const plan = buildBucketRefillPlan({ ...base, holdings: h, assetAllocations: [{ fundCode: 'B1', assetAllocation: { Equity: 64, Debt: 30, Cash: 6 } }], planDate: ON_REFILL_DATE })
  assert.deepEqual(ids(plan), ['b3-to-b1'])
  assert.equal(Math.round(plan.after.b1), 1200000)
  assert.equal(Math.round(plan.after.b2), 3000000)
})

test('Money for goals items: shares count in Growth and are never sold; EPF counts in Stability, never sold', () => {
  const items = [
    { kind: 'mf', portfolioId: 'P1', key: 'P1::L1', fraction: 1, value: 600000, eq: 0, holding: { portfolioId: 'P1', schemeCode: 'L1', fundName: 'Liquid Fund', category: 'Liquid', units: 60000, currentNav: 10, currentValue: 600000 } },
    { kind: 'mf', portfolioId: 'P1', key: 'P1::E1', fraction: 0.5, value: 5000000, eq: 1, holding: { portfolioId: 'P1', schemeCode: 'E1', fundName: 'Flexi Cap Fund', category: 'Flexi Cap', units: 100000, currentNav: 100, currentValue: 10000000, athNav: 100 } },
    { kind: 'stock', portfolioId: 'S1', key: 'S1::TCS', fraction: 1, value: 2000000, eq: 1, holding: { portfolioId: 'S1', symbol: 'TCS', companyName: 'Tata Consultancy Services', quantity: 500, currentValue: 2000000 } },
    { kind: 'other', portfolioId: 'EPF1', key: 'EPF1::other', fraction: 1, value: 3000000, eq: 0, holding: epf(3000000) },
  ]
  const plan = buildBucketRefillPlan({ goal, items, portfolios: base.portfolios, stockPortfolios: [{ portfolioId: 'S1', portfolioName: 'Shares' }], planDate: ON_REFILL_DATE })
  assert.equal(Math.round(plan.totals.b3), 7000000)   // ₹50 L of the fund (half is this goal's) + ₹20 L shares
  assert.equal(Math.round(plan.totals.b2), 3000000)
  for (const op of plan.operations) for (const a of op.allocations) { assert.equal(a.isOther, false); assert.ok(a.units <= 50000 + 1e-6) }
  assert.deepEqual(ids(plan), ['b3-to-b1'])
})

test('SWPs since the last statement: the plan\u2019s totals (the window\u2019s "now") show the lower Income', () => {
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 900000, b2: 3000000, b3: 10000000, nav: 99 }), planDate: MID_YEAR, b1Pending: 300000 })
  assert.equal(Math.round(plan.totals.b1), 600000)
  assert.equal(Math.round(plan.unitTotals.b1), 900000)
  assert.equal(Math.round((plan.totals.b1 + plan.operations.filter(op => op.to === 'b1').reduce((t, op) => t + op.fundedAmount, 0)) / 50000), 24)
})

test('cash above Income\'s 2 years fills Stability first: growth is sold only for the rest (retired, mid-year)', () => {
  // Income ₹15 L (30 months: ₹3 L free), Stability ₹26 L (52 months: ₹4 L short), growth at its high
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 1500000, b2: 2600000, b3: 10000000, nav: 100 }), planDate: MID_YEAR })
  assert.equal(plan.market.status, 'good')
  assert.equal(amountOf(plan, 'b3-to-b2'), 100000)   // ₹4 L gap − ₹3 L of free cash
  assert.equal(plan.status, 'not-due')                // ₹1 L is no reason for a mid-year step
})

test('before retiring: the build gap leaves out the cash already above Income\'s 2 years', () => {
  const soon = { ...goal, targetDate: '2030-01-20T00:00:00.000Z' }
  const plan = buildBucketRefillPlan({ ...base, goal: soon, holdings: holdings({ b1: 1500000, b2: 0, b3: 10000000, nav: 100 }), planDate: ON_REFILL_DATE })
  assert.equal(Math.round(plan.build.gap), 2700000)   // Stability ₹30 L − the ₹3 L of free cash
})

test('two Stability steps: a small top-up in the log is not the first step', () => {
  // Stability ₹20 L (40 months, 20 short): a ₹50,000 top-up 90 days ago doesn't make this the second step
  const log = [{ at: new Date(ON_REFILL_DATE.getTime() - 90 * 864e5).toISOString().slice(0, 10), ops: [{ from: 'b3', to: 'b2', amount: 50000 }] }]
  const plan = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 1200000, b2: 2000000, b3: 10000000, nav: 100 }), planDate: ON_REFILL_DATE, refillLog: log })
  assert.equal(amountOf(plan, 'b3-to-b2'), 600000)    // first step: 12 months, not the whole ₹10 L
  // a real first step (₹6 L, 40 days ago) makes this the second: the rest goes now
  const log2 = [{ at: new Date(ON_REFILL_DATE.getTime() - 40 * 864e5).toISOString().slice(0, 10), ops: [{ from: 'b3', to: 'b2', amount: 600000 }] }]
  const plan2 = buildBucketRefillPlan({ ...base, holdings: holdings({ b1: 1200000, b2: 2000000, b3: 10000000, nav: 100 }), planDate: ON_REFILL_DATE, refillLog: log2 })
  assert.equal(amountOf(plan2, 'b3-to-b2'), 1000000)
})

test('the spending-rate warning compares with the goal\'s own safe rate (retiring at 70: about 6%)', () => {
  const at70 = { ...goal, retirementAge: 70 }
  // ₹6 L a year from ₹1 Cr = 6%: the plan for a 70-year-old, no warning
  const ok = buildBucketRefillPlan({ ...base, goal: at70, holdings: holdings({ b1: 1200000, b2: 3000000, b3: 5800000, nav: 100 }), planDate: ON_REFILL_DATE })
  assert.equal(ok.warnings.some(w => w.code === 'high-withdrawal'), false)
  // ₹6 L a year from ₹75 L = 8%: warned, with the safe rate to compare
  const high = buildBucketRefillPlan({ ...base, goal: at70, holdings: holdings({ b1: 1200000, b2: 3000000, b3: 3300000, nav: 100 }), planDate: ON_REFILL_DATE })
  const w = high.warnings.find(x => x.code === 'high-withdrawal')
  assert.ok(w && Math.abs(w.safe - 0.06) < 1e-9)
})
