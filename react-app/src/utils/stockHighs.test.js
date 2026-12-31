import { describe, it, expect } from 'vitest'
import { whatToAsk, afterQuick, gfOf } from './stockHighs'

const NOW = new Date(2026, 11, 31, 17, 0).getTime(), DAY = 864e5
const row = (ago, ath = 4592.25, athAgo = ago) => [NOW - ago * DAY, 3392, 4254, ath, NOW - athAgo * DAY]

describe('when the highs are asked for', () => {
  it('nothing for a stock asked today; one quick question a day; everything for a new stock or once a month', () => {
    const kept = { A: row(0), B: row(1), C: row(1, 0), D: row(1, 4592.25, 31), F: [NOW - DAY, 10, 12, 15] }   // F: kept by the first version
    expect(whatToAsk(kept, ['A', 'B', 'C', 'D', 'E', 'F'], NOW)).toEqual({ quick: ['B', 'F'], full: ['C', 'D', 'E'] })
    expect(whatToAsk({ A: [new Date(2026, 11, 30, 23, 59).getTime(), 1, 2, 3, NOW] }, ['A'], NOW).quick).toEqual(['A'])   // a new day, not 24 hours
  })
  it('a new 52-week high above it is the new all-time high; the month still counts from when it was asked', () => {
    expect(afterQuick(row(1), [4700, 4700], NOW)).toEqual([NOW, 4700, 4700, 4700, NOW - DAY])
    expect(afterQuick(row(1), [3400, 4254], NOW)).toEqual([NOW, 3400, 4254, 4592.25, NOW - DAY])
  })
  it('after a split or a bonus, or without an answer, the all-time high is asked again', () => {
    expect(afterQuick(row(1), [1696, 2127], NOW)).toBeNull()
    expect(afterQuick(row(1), [3400, 0], NOW)).toBeNull()
  })
  it('symbols as Google writes them', () => {
    expect([gfOf({ symbol: 'tcs' }), gfOf({ gfSymbol: 'BSE:500325' }), gfOf({ symbol: 'NASDAQ:AAPL' })]).toEqual(['NSE:TCS', 'BOM:500325', 'NASDAQ:AAPL'])
  })
})
