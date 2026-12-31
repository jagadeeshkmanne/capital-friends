import { describe, it, expect } from 'vitest'
import { trailOf } from './navTrail'

describe('the pages above a page', () => {
  it('investments', () => {
    expect(trailOf('/investments/gold')).toEqual([['All investments', '/investments/all']])
    expect(trailOf('/investments/import-statement', '?from=gold')).toEqual([['All investments', '/investments/all'], ['Gold & silver', '/investments/gold']])
    expect(trailOf('/investments/import-statement')).toEqual([['All investments', '/investments/all']]); expect(trailOf('/investments/import-epf').map((x) => x[0])).toEqual(['All investments', 'EPF'])
    expect(trailOf('/investments/stocks/import-trades')).toEqual([['Stocks', '/investments/stocks']]); expect(trailOf('/import')).toEqual([['Mutual Funds', '/investments/mutual-funds']])
  })
  it('pages of the side menu have none', () => { for (const p of ['/investments/all', '/investments/stocks', '/investments/mutual-funds', '/dashboard', '/goals']) expect(trailOf(p)).toEqual([]) })
})
