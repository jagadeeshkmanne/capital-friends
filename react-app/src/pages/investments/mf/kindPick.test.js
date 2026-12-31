import { describe, it, expect } from 'vitest'
import { pickedKind, tapKind, kindParams, vsName } from './useFundExtras'

const funds = [['A', 'Equity', 'Flexi Cap'], ['B', 'Equity', 'Mid Cap'], ['C', 'Equity', 'Index'], ['D', 'Debt', 'Liquid'], ['E', 'Hybrid', 'Aggressive Hybrid'], ['F', 'Hybrid', 'Balanced Advantage'], ['G', 'Debt', 'Index'], ['X', null, null]]
  .map(([name, type, sub]) => ({ name, kind: type ? { type, sub } : { known: false } }))
const at = (q) => pickedKind(funds, new URLSearchParams(q))
const names = (cur) => funds.filter(cur.keep).map((f) => f.name).join('')
const subsOf = (t) => [...new Set(funds.filter((f) => f.kind.type === t).map((f) => f.kind.sub))]
const taps = (...list) => { let pick = new Map(); for (const [t, s] of list) pick = tapKind(pick, t, s, subsOf(t)); return at(Object.fromEntries(Object.entries(kindParams(pick)).filter(([, v]) => v))) }

describe('the Filter: several types and sub-types together', () => {
  it('nothing picked: every fund', () => { expect(names(at(''))).toBe('ABCDEFGX'); expect(at('').n).toBe(0) })
  it('two types, and only some sub-types of a third', () => {
    expect(names(taps(['Equity'], ['Hybrid']))).toBe('ABCEF')
    expect(names(taps(['Hybrid'], ['Equity', 'Flexi Cap'], ['Equity', 'Mid Cap']))).toBe('ABEF')
    expect(taps(['Hybrid'], ['Equity', 'Flexi Cap'], ['Equity', 'Mid Cap']).n).toBe(3)
  })
  it('a sub-type of the same name in another type is not taken along', () => { expect(names(taps(['Debt', 'Index']))).toBe('G') })
  it('a whole type has every sub-type ticked: a tap takes that one out, the others stay; the last one off takes the type off', () => {
    expect(names(taps(['Equity'], ['Equity', 'Index']))).toBe('AB')
    expect(names(taps(['Equity'], ['Equity', 'Index'], ['Equity', 'Index']))).toBe('ABC'); expect(taps(['Equity'], ['Equity', 'Index'], ['Equity', 'Index']).n).toBe(1)
    expect(names(taps(['Hybrid'], ['Hybrid', 'Aggressive Hybrid'], ['Hybrid', 'Balanced Advantage'], ['Debt']))).toBe('DG')
    expect(names(taps(['Equity', 'Index'], ['Equity', 'Index'], ['Debt']))).toBe('DG')
    expect(names(taps(['Equity'], ['Equity']))).toBe('ABCDEFGX')
  })
  it('every sub-type of a type is the type itself', () => { const c = taps(['Hybrid', 'Aggressive Hybrid'], ['Hybrid', 'Balanced Advantage']); expect(c.n).toBe(1); expect([...c.pick]).toEqual([['Hybrid', new Set()]]) })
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
