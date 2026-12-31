import test from 'node:test'
import assert from 'node:assert/strict'
import { computeXIRR, computeCAGR, parseDate } from './mfMetrics.js'

test('parseDate handles GAS dd/MM/yyyy and ISO', () => {
  assert.equal(parseDate('05/03/2024').getTime(), new Date(2024, 2, 5).getTime())
  assert.equal(parseDate('2024-03-05').getFullYear(), 2024)
  assert.equal(parseDate(''), null)
})

test('XIRR of a single lumpsum equals its CAGR', () => {
  const from = new Date(2022, 0, 1)
  const to = new Date(2025, 0, 1)
  const xirr = computeXIRR([{ date: from, amount: -100000 }, { date: to, amount: 133100 }])
  assert.ok(Math.abs(xirr - 0.10) < 1e-3)
  const cagr = computeCAGR(100000, 133100, from, to)
  assert.ok(Math.abs(cagr - 0.10) < 1e-3)
})

test('XIRR returns null without both inflows and outflows', () => {
  assert.equal(computeXIRR([{ date: new Date(2024, 0, 1), amount: -1000 }]), null)
  // ten years of purchases that lost about 12% a year: the quick steps miss it, halving the range finds it
  const lost = Array.from({ length: 40 }, (_, i) => ({ date: new Date(2016, 3 * i, 5), amount: -5000 })), day = new Date(2026, 0, 5)
  const left = lost.reduce((s, x) => s + 5000 * Math.pow(0.88, (day - x.date) / (365.25 * 864e5)), 0)
  assert.ok(Math.abs(computeXIRR([...lost, { date: day, amount: left }]) + 0.12) < 1e-6)
  assert.equal(computeXIRR([{ date: new Date(2024, 0, 1), amount: -1000 }, { date: new Date(2025, 0, 1), amount: -1000 }]), null)
})

test('CAGR needs a meaningful holding period', () => {
  assert.equal(computeCAGR(1000, 1100, new Date(), new Date()), null)
  assert.equal(computeCAGR(0, 1100, new Date(2020, 0, 1)), null)
})
