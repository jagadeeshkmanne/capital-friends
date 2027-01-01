import { describe, it, expect } from 'vitest'
import { NONE, dropTag, dropType, insideOf, isOn, keepTicked, setType, tagsFor, tapInside, tapTick, ticked, typeOn, typeTags } from './ticks'

const IDS = ['a', 'b', 'c', 'd'], taps = (now, ...l) => l.reduce((n, x) => tapTick(n, x, IDS), now)
describe('a list: ticked is shown', () => {
  it('everything is ticked at first, and a tap takes one out', () => {
    expect(IDS.every((x) => isOn([], x))).toBe(true); expect(taps([], 'b')).toEqual(['a', 'c', 'd']); expect(taps([], 'b', 'b')).toEqual([]); expect(taps([], 'b', 'd')).toEqual(['a', 'c'])
  })
  it('all taken out is nothing, and the next tap shows only that one', () => {
    expect(taps([], ...IDS)).toEqual([NONE]); expect(IDS.some((x) => isOn([NONE], x))).toBe(false); expect(ticked([NONE], IDS)).toEqual([]); expect(taps([NONE], 'c')).toEqual(['c']); expect(taps([NONE], 'c', 'a')).toEqual(['a', 'c']); expect(taps([NONE], ...IDS)).toEqual([])
  })
  it('kept in the order of the list; something it no longer has is forgotten', () => { expect(keepTicked(['d', 'x', 'a'], IDS)).toEqual(['a', 'd']); expect(tapTick(['x', 'b'], 'a', IDS)).toEqual(['a', 'b']); expect(keepTicked([], [])).toEqual([]) })
  it('the tags: none for all, what is in when few are, what is left out when most are', () => {
    expect(tagsFor([], IDS)).toBe(null); expect(tagsFor(IDS, IDS)).toBe(null); expect(tagsFor([NONE], IDS)).toEqual([]); expect(tagsFor(['b'], IDS)).toEqual([{ id: 'b', out: false }])
    expect(tagsFor(['a', 'b'], IDS).map((t) => t.out)).toEqual([false, false]); expect(tagsFor(['a', 'b', 'd'], IDS)).toEqual([{ id: 'c', out: true }]); expect(tagsFor(['a'], ['a', 'b'])).toEqual([{ id: 'a', out: false }])
  })
  it('a tag taken away', () => {
    expect(dropTag(['a', 'b', 'd'], { id: 'c', out: true }, IDS)).toEqual([]); expect(dropTag(['a', 'b'], { id: 'a', out: false }, IDS)).toEqual(['b']); expect(dropTag(['b'], { id: 'b', out: false }, IDS)).toEqual([])
  })
})

const T = ['mf', 'stocks', 'gold'], IN = { mf: ['p1', 'p2', 'p3'], stocks: ['s1'], gold: ['g1', 'g2'] }, of = (t) => IN[t], off = (s, t) => setType(s, t, 0, T), ins = (s, t, id) => tapInside(s, t, id, IN[t], T)
describe('types with things inside', () => {
  it('a type off and on again; the last one off is nothing', () => {
    expect(off({}, 'gold')).toEqual({ mf: 1, stocks: 1 }); expect(setType(off({}, 'gold'), 'gold', 1, T)).toEqual({}); expect(off(off(off({}, 'gold'), 'mf'), 'stocks')).toEqual({ [NONE]: 1 })
    expect(setType({ [NONE]: 1 }, 'gold', 1, T)).toEqual({ gold: 1 }); expect([typeOn({}, 'mf'), typeOn({ gold: 1 }, 'mf'), typeOn({ mf: ['p1'] }, 'mf')]).toEqual([1, 0, ['p1']])
  })
  it('inside: everything is ticked with its type; one out leaves the others; inside a type that is off a tap shows only that', () => {
    expect(ins({}, 'mf', 'p2')).toEqual({ mf: ['p1', 'p3'], stocks: 1, gold: 1 }); expect(ins(ins({}, 'mf', 'p2'), 'mf', 'p2')).toEqual({}); expect(ins({ gold: 1 }, 'mf', 'p2')).toEqual({ mf: ['p2'], gold: 1 })
    expect(ins({ mf: ['p2'], gold: 1 }, 'mf', 'p2')).toEqual({ gold: 1 }); expect(ins({ mf: ['p2'] }, 'mf', 'p2')).toEqual({ [NONE]: 1 }); expect(insideOf({ [NONE]: 1 }, 'mf', IN.mf)).toEqual([]); expect(insideOf({}, 'mf', IN.mf)).toEqual(IN.mf)
  })
  it('the tags, and one taken away', () => {
    expect(typeTags({}, T, of)).toEqual([]); expect(typeTags({ mf: 1, stocks: 1 }, T, of)).toEqual([{ type: 'gold', out: true }]); expect(typeTags({ gold: 1 }, T, of)).toEqual([{ type: 'gold', out: false }])
    expect(typeTags({ mf: ['p1'] }, T, of)).toEqual([{ type: 'mf', id: 'p1', out: false, alone: true }]); expect(typeTags({ mf: ['p1', 'p2'], stocks: 1, gold: 1 }, T, of)).toEqual([{ type: 'mf', id: 'p3', out: true, alone: false }])
    expect(dropType({ gold: 1 }, { type: 'gold', out: false }, T, of)).toEqual({}); expect(dropType({ mf: 1, stocks: 1 }, { type: 'gold', out: true }, T, of)).toEqual({}); expect(dropType({ mf: ['p1'] }, { type: 'mf', id: 'p1', out: false }, T, of)).toEqual({})
    expect(dropType({ mf: ['p1', 'p2'], gold: 1 }, { type: 'mf', id: 'p1', out: false }, T, of)).toEqual({ mf: ['p2'], gold: 1 }); expect(dropType({ mf: ['p1', 'p2'], stocks: 1, gold: 1 }, { type: 'mf', id: 'p3', out: true }, T, of)).toEqual({})
  })
})
