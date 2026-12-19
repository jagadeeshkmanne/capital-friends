import test from 'node:test'
import assert from 'node:assert/strict'
import { bucketCheck, lastsYears, bucketReminders, planNotes } from './bucketCheck.js'

const tgt = (m) => ({ inc: m * 24, stb: m * 60, gro: 0 })

test('retired with lots of cash: Income capped at 2 years, the rest is free money that fills Stability, then Growth', () => {
  // her case: ₹30,000 a month, ₹49 L cash, Stability ₹7.28 L (₹5 L NPS locked), Growth ₹5.39 L
  const r = bucketCheck({ tgt: tgt(30000), inc: 4900000, stb: 728000, gro: 539000, locked: 500000, monthly: 30000 })
  assert.equal(r.free, 4900000 - 720000)
  assert.match(r.steps[0], /10\.72 L.*Stability/)
  assert.match(r.steps[1], /31\.08 L free money left/)
  assert.equal(r.warn.length, 0)
  // ₹61.67 L at ₹30,000 a month (6% inflation, 8% return, spent at the start of each month): about 21 years
  assert.equal(48 + lastsYears(6167000, 30000), 69)
})

test('Income spent month by month is normal: no warning until it drops to 12 months', () => {
  const r = bucketCheck({ tgt: tgt(30000), inc: 690000, stb: 1800000, gro: 3000000, locked: 0, monthly: 30000 })
  assert.deepEqual([r.steps.length, r.warn.length], [0, 0])
  assert.match(r.info[0], /23 months.*yearly refill/)
})

test('Income at 12 months: the card repeats the refill plan (the same source and amount as the Refill now window)', () => {
  // no plan given: refill now, and no source named (only the refill plan knows the market)
  const r = bucketCheck({ tgt: tgt(30000), inc: 360000, stb: 1800000, gro: 3000000, locked: 1500000, monthly: 30000 })
  assert.match(r.steps[0], /refill it now\. The Refill plan on this card says what to move/)
  assert.doesNotMatch(r.steps.join(' '), /from Stability|from Growth/)
  // with the plan: its steps, word for word; what it can't fill is a warning
  const plan = { schedule: { retired: true }, market: { status: 'down' }, b1Shortfall: 60000, after: { b1: 660000, b2: 1500000, b3: 3000000 }, warnings: [],
    operations: [{ id: 'b2-to-b1-down', from: 'b2', to: 'b1', fundedAmount: 300000 }] }
  const p = bucketCheck({ tgt: tgt(30000), inc: 360000, stb: 1800000, gro: 3000000, locked: 1500000, monthly: 30000, plan })
  assert.match(p.steps[0], /refill it now\. Move ₹3\.00 L from Stability to Income\./)
  assert.ok(p.warn.some((w) => /can't be filled to 2 years this year: ₹60K short.*EPF \/ PPF \/ NPS are never switched/.test(w)))
})

test('before retiring (last 5 years): the jars are being built, so no "refill now" and no warnings', () => {
  const plan = { schedule: { retired: false }, status: 'building', market: { status: 'good' }, b1Shortfall: 0, after: { b1: 0, b2: 400000, b3: 3000000 }, warnings: [],
    operations: [{ id: 'build-b3-to-b2', from: 'b3', to: 'b2', fundedAmount: 200000 }] }
  const r = bucketCheck({ tgt: tgt(30000), inc: 0, stb: 200000, gro: 3200000, locked: 0, monthly: 30000, plan })
  assert.deepEqual(r.warn, [])
  assert.match(r.steps[0], /This quarter's step: Move ₹2\.00 L from Growth to Stability/)
  assert.match(r.info[0], /being built before you retire/)
})

test('how long the money lasts: 1 year of expenses lasts about 1 year; 5 years about 5', () => {
  assert.equal(lastsYears(12 * 50000, 50000), 1)
  assert.equal(lastsYears(60 * 50000, 50000), 5)
  assert.equal(lastsYears(0, 50000), 0)
  assert.equal(lastsYears(1e7, 0), 99)
})

test('EPF reminder before retiring: 56 today, retires at 60 in 2030 → interest until about 2033', () => {
  const out = bucketReminders({ items: [{ kind: 'other', value: 2000000, holding: { investmentType: 'EPF' } }], age: 56, retAge: 60, today: new Date('2026-12-19') })
  assert.match(out[0].text, /until about 2033/)
})

test('not enough money for Income + Stability: clear warning', () => {
  const r = bucketCheck({ tgt: tgt(30000), inc: 500000, stb: 300000, gro: 100000, locked: 0, monthly: 30000 })
  assert.ok(r.warn.some((w) => /covers about 2\.5 years/.test(w)))
})

test('everything on plan: no steps, no warnings', () => {
  const r = bucketCheck({ tgt: tgt(30000), inc: 720000, stb: 1800000, gro: 3000000, locked: 0, monthly: 30000 })
  assert.deepEqual([r.steps.length, r.warn.length], [0, 0])
})

const epf = { kind: 'other', value: 2600000, holding: { investmentType: 'EPF' } }
test('EPF reminder: retired at 48 -> earns until 58; retired at 58 -> about 3 years; past -> check it', () => {
  const t = new Date('2026-10-13')
  assert.match(bucketReminders({ items: [epf], age: 48, retAge: 48, today: t })[0].text, /until about 2036 \(age 58\)/)
  assert.match(bucketReminders({ items: [epf], age: 58, retAge: 58, today: t })[0].text, /until about 2029 \(about 3 years/)
  const late = bucketReminders({ items: [epf], age: 63, retAge: 58, today: t })[0]
  assert.equal(late.type, 'warn'); assert.match(late.text, /probably stopped earning interest \(around 2024\)/)
})
test('FD maturity: within a year -> info, matured -> press Received', () => {
  const t = new Date('2026-10-13')
  const fd = (m) => ({ kind: 'other', value: 500000, holding: { investmentType: 'Fixed Deposit', investmentName: 'SBI FD', dynamicFields: JSON.stringify({ maturityDate: m }) } })
  assert.match(bucketReminders({ items: [fd('2027-03-15')], today: t })[0].text, /matures on 15 Mar 2027/)
  assert.equal(bucketReminders({ items: [fd('2026-09-01')], today: t })[0].type, 'warn')
  assert.equal(bucketReminders({ items: [fd('2029-01-01')], today: t }).length, 0)
})

test('the plan\'s own warnings in plain words: the window shows all, the card the ones that matter all year', () => {
  const plan = (retired, warnings) => ({ schedule: { retired }, operations: [], warnings, b1Shortfall: 0, after: { b2: 1800000 } })
  const w = [{ code: 'high-withdrawal', rate: 0.084 }, { code: 'stability-floor', amount: 600000 }, { code: 'market-unknown' }, { code: 'stability-step-wait', amount: 300000, nextDate: new Date(2027, 0, 1) }]
  const n = planNotes(plan(true, w))
  assert.deepEqual(n.map((x) => x.code), ['high-withdrawal', 'stability-floor', 'market-unknown', 'stability-step-wait'])
  assert.match(n[0].text, /8\.4% of all your retirement money/)
  // no switches this year: it says the refill can't top Income up, with the reason true for this plan
  assert.match(n[1].text, /can't be topped up to 2 years this year \(₹6\.00 L short\): Stability keeps its last 2 years while growth funds are down/)
  assert.match(n[3].text, /after 1 Jan 2027/)
  // before retiring, today's money against the retirement expense says nothing yet: no spending-rate warning
  assert.equal(planNotes(plan(false, w)).some((x) => x.code === 'high-withdrawal'), false)
  assert.deepEqual(planNotes(null), [])
  // the card (retired): the spending rate warns, no price history is a note; the window-only ones stay in the window
  const r = bucketCheck({ tgt: tgt(30000), inc: 600000, stb: 1800000, gro: 900000, locked: 0, monthly: 30000, plan: plan(true, w), retired: true })
  assert.ok(r.warn.some((t) => /8\.4%/.test(t)))
  assert.ok(r.info.some((t) => /price history/.test(t)))
  assert.equal([...r.warn, ...r.info].some((t) => /next Stability step/.test(t)), false)
})
