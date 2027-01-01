import { describe, it, expect } from 'vitest'
import { pickedKind, kindParams, vsName } from './useFundExtras'
import { NONE, setType, tapInside, typeOn } from '../../../utils/ticks'

const funds = [['A', 'Equity', 'Flexi Cap'], ['B', 'Equity', 'Mid Cap'], ['C', 'Equity', 'Index'], ['D', 'Debt', 'Liquid'], ['E', 'Hybrid', 'Aggressive Hybrid'], ['F', 'Hybrid', 'Balanced Advantage'], ['G', 'Debt', 'Index'], ['X', null, null]]
  .map(([name, type, sub]) => ({ name, kind: type ? { type, sub } : { known: false } }))
const at = (q) => pickedKind(funds, new URLSearchParams(q))
const names = (cur) => funds.filter(cur.keep).map((f) => f.name).join('')
const subsOf = (t) => [...new Set(funds.filter((f) => f.kind.type === t).map((f) => f.kind.sub))]
const TYPES = ['Equity', 'Debt', 'Hybrid']
// each tap as the filter does it, through the page's address: a type's box, or one of its sub-types. from: what is ticked before
const taps = (from, ...list) => list.reduce((c, [t, sub]) => at(Object.fromEntries(Object.entries(kindParams(sub ? tapInside(c.src, t, sub, subsOf(t), TYPES) : setType(c.src, t, typeOn(c.src, t) === 1 ? 0 : 1, TYPES))).filter(([, v]) => v))), at(from))

describe('the Filter: several types and sub-types together', () => {
  it('everything is ticked at first: every fund', () => { expect(names(at(''))).toBe('ABCDEFGX'); expect(at('').src).toEqual({}); expect(at('').types).toEqual(TYPES) })
  it('a type taken out, and back; none of them is no fund', () => {
    expect(names(taps('', ['Debt']))).toBe('ABCEF'); expect(taps('', ['Debt'], ['Debt']).src).toEqual({}); const no = taps('', ['Debt'], ['Equity'], ['Hybrid']); expect(no.src).toEqual({ [NONE]: 1 }); expect(names(no)).toBe(''); expect(names(at('ty=-'))).toBe('')
    expect(names(taps('ty=-', ['Equity'], ['Hybrid']))).toBe('ABCEF')
  })
  it('a sub-type taken out of its type, the others stay; the last one out takes the type out', () => {
    expect(names(taps('', ['Equity', 'Index']))).toBe('ABDEFG'); expect(taps('', ['Equity', 'Index'], ['Equity', 'Index']).src).toEqual({}); expect(names(taps('ty=Equity', ['Equity', 'Index']))).toBe('AB'); expect(names(taps('ty=Hybrid,Debt', ['Hybrid', 'Aggressive Hybrid'], ['Hybrid', 'Balanced Advantage']))).toBe('DG')
  })
  it('only some sub-types, with a whole type; the same name in another type is not taken along', () => {
    expect(names(taps('ty=-', ['Hybrid'], ['Equity', 'Flexi Cap'], ['Equity', 'Mid Cap']))).toBe('ABEF'); expect(names(taps('ty=-', ['Debt', 'Index']))).toBe('G'); expect(taps('ty=-', ['Hybrid', 'Aggressive Hybrid'], ['Hybrid', 'Balanced Advantage']).src).toEqual({ Hybrid: 1 })
    expect(taps('ty=Equity', ['Hybrid', 'Aggressive Hybrid'], ['Equity', 'Index'], ['Equity']).src).toEqual({ Equity: 1, Hybrid: ['Aggressive Hybrid'] })   // a type ticked in part: its box ticks all of it
  })
  it('older links, and kinds no longer held', () => {
    expect(names(at('ty=Equity&st=Flexi Cap'))).toBe('A'); expect(names(at('ty=Equity'))).toBe('ABC')
    expect(names(at('ty=Gold&st=Equity/Small Cap'))).toBe('ABCDEFGX'); expect(names(at('st=Nothing'))).toBe('ABCDEFGX')
  })
  it('a mix is shown without its shares in the table, in full elsewhere; a portfolio has no single benchmark', () => {
    const mix = { code: 'mix:65', name: 'Nifty 50 + bonds 65:35' }
    expect([vsName(mix, true), vsName(mix), vsName({ code: 'mix:ma', name: 'Nifty 50 + bonds + gold 65:25:10' }, true), vsName({ code: '147622', name: 'Midcap 150' }, true), vsName({ name: 'the benchmarks' })])
      .toEqual(['Nifty + bonds', 'Nifty 50 + bonds 65:35', 'Nifty + bonds + gold', 'Midcap 150', 'Benchmark'])
  })
})
