import { describe, expect, it } from 'vitest'
import { atLeast, daysOf, family, idsIn, keeper, offers, param, readPicks, tapPick, upDown } from './model'
import { fundGroups, otherGroups, stockGroups, txnGroups } from './groups'

const X = [
  { n: 'A', port: ['P1', 'P2'], house: 'HDFC', below: 2, gain: 10, who: [['M1', 'Ravi Verma'], ['M2', 'Ananya Verma']] },
  { n: 'B', port: ['P1'], house: 'SBI, Ltd', below: 12, gain: -5, who: [['M1', 'Ravi Verma']] },
  { n: 'C', port: ['P2'], house: 'HDFC', below: 25, gain: 3, who: [['M2', 'Ananya Verma']] },
  { n: 'D', port: ['P2'], house: '', below: null, gain: 0, who: [['M2', 'Ananya Verma']] },
]
const G = [{ key: 'po', title: 'Portfolio', of: (x) => x.port, name: (id) => `Port ${id}` }, { key: 'fh', title: 'Fund house', of: (x) => x.house }, atLeast('bh', 'Below its high', [5, 10, 20], (x) => x.below), upDown('pr', 'Profit', ['In profit', 'In loss'], (x) => x.gain), family(X, (x) => x.who, (t) => t)]
const sp = (s) => new URLSearchParams(s), show = (s) => X.filter(keeper(G, readPicks(G, X, sp(s)))).map((x) => x.n).join('')

describe('the filter of a list', () => {
  it('any of the picked ones in a group, and every group', () => { expect([show(''), show('po=P1'), show('po=P1,P2'), show('po=P1&fh=HDFC'), show('bh=10'), show('bh=10&pr=down'), show('who=M2&pr=up')]).toEqual(['ABCD', 'AB', 'ABCD', 'A', 'BC', 'B', 'AC']) })
  it('ignores what the list does not have, and takes one of a few', () => { expect(readPicks(G, X, sp('po=P9,P1&bh=7&pr=up,down&fh='))).toEqual({ po: ['P1'], fh: [], bh: [], pr: ['up'], who: [] }); expect(show('po=P9')).toBe('ABCD') })
  it('goes into the address and back, with any name', () => { const q = new URLSearchParams(); q.set('fh', param(['SBI, Ltd', 'HDFC'])); expect(readPicks(G, X, sp(q.toString())).fh).toEqual([]); q.set('fh', param(['SBI, Ltd'])); expect(readPicks(G, X, sp(q.toString())).fh).toEqual(['SBI, Ltd']); expect(param([])).toBe(null) })
  it('everything is ticked at first: a tap takes one out, all out is none, and then a tap shows only that one', () => {
    expect(idsIn(G[0], X)).toEqual(['P1', 'P2']); expect(tapPick(G[0], [], 'P1', X)).toEqual(['P2']); expect(tapPick(G[0], ['P2'], 'P1', X)).toEqual([]); expect(tapPick(G[0], ['P2'], 'P2', X)).toEqual(['-']); expect(tapPick(G[0], ['-'], 'P1', X)).toEqual(['P1'])
    expect([show('po=-'), show('po=P1,P2'), readPicks(G, X, sp('po=P1,P2')).po.length]).toEqual(['', 'ABCD', 0]); expect(tapPick(G[2], ['5'], '10')).toEqual(['10']); expect(tapPick(G[2], ['5'], '5')).toEqual([])
  })
  it('counts what a tap would show, with the other picks in force', () => {
    const o = (s) => Object.fromEntries(offers(G, X, readPicks(G, X, sp(s))).map((g) => [g.key, g.rows.map((r) => `${r.name} ${r.n}${r.on ? '*' : ''}`).join(', ')]))
    expect(o('')).toEqual({ po: 'Port P2 3*, Port P1 2*', fh: 'HDFC 2*, SBI, Ltd 1*', bh: '5%+ 2, 10%+ 2, 20%+ 1', pr: 'In profit 2, In loss 1', who: 'Ananya 3*, Ravi 2*' })
    expect(o('fh=HDFC')).toMatchObject({ po: 'Port P2 2*, Port P1 1*', fh: 'HDFC 2*, SBI, Ltd 1', pr: 'In profit 2, In loss 0' }); expect(o('po=P1&fh=SBI%252C%20Ltd').po).toBe('Port P1 1*')
    expect(offers(G, X, readPicks(G, X, sp('')), (x) => x.n !== 'B').find((g) => g.key === 'fh').rows.map((r) => r.id)).toEqual(['HDFC'])
  })
  it('leaves out a group with one choice for everything', () => { const one = X.filter((x) => x.house === 'HDFC'); expect(offers(G, one, {}).map((g) => g.key)).toEqual(['po', 'bh', 'who']); expect(offers(G, [X[3]], {})).toEqual([]) })
})

describe('days, and the groups of each list', () => {
  const T = ['2026-03-31', '2026-04-01', '2026-12-09', '2027-01-02'].map((d, i) => ({ d: new Date(`${d}T00:00:00`), a: [5000, 20000, 60000, 2e5][i], pid: i % 2 ? 'P2' : 'P1', k: 'SLRS'[i], code: i < 2 ? 'F1' : 'F2', name: i < 2 ? 'Flexi' : 'Midcap' }))
  const g = txnGroups(T, { kinds: [['S', 'SIP'], ['L', 'Lump sum'], ['R', 'Redeemed']], kindOf: (x) => x.k, what: ['Fund', (x) => x.code, (x) => x.name], portBy: (id) => ({ name: `Port ${id}`, p: { ownerId: id === 'P1' ? 'M1' : 'M2' }, owner: id === 'P1' ? 'Ravi Verma' : 'Ananya Verma' }) })
  const n = (s) => T.filter(keeper(g, readPicks(g, T, sp(s)))).length
  it('from one day to another, both counted', () => { expect([n('when=2026-04-01..2026-12-09'), n('when=2026-04-01..2027-03-31&tt=S'), n('when=x'), n('am=50000'), n('fu=F1&po=P1'), n('who=M2')]).toEqual([2, 1, 4, 2, 1, 2]); expect(daysOf(readPicks(g, T, sp('when=2026-04-01..2026-12-09')).when)).toEqual({ from: '2026-04-01', to: '2026-12-09' }); expect(daysOf([])).toEqual({ from: '', to: '' }) })
  it('offers them in a sensible order', () => { const o = offers(g, T, readPicks(g, T, sp(''))); expect(o.map((x) => x.title)).toEqual(['When', 'Type', 'Portfolio', 'Family', 'Fund', 'Amount']); expect(o[1].rows.map((r) => `${r.name} ${r.n}`)).toEqual(['SIP 2', 'Lump sum 1', 'Redeemed 1']); expect(offers(g, T.slice(0, 1), {}).length).toBe(0) })
  it('funds and stocks: what each can be picked by', () => {
    const v = { portBy: (id) => ({ name: id, owner: id === 'P1' ? 'Ravi Verma' : 'Ananya Verma', p: { ownerId: id } }) }, F = [{ tag: 'Direct · Growth', house: 'HDFC Mutual Fund', below: 12, value: 10, cost: 8, moneyIn: 8, pos: [{ pid: 'P1', sip: { running: true } }], vs: { ahead: 0.02 } }, { tag: 'Regular · Growth', house: 'SBI Mutual Fund', below: 1, value: 5, cost: 8, moneyIn: 8, pos: [{ pid: 'P2' }], vs: { ahead: 0.0002 } }], G = fundGroups(v, F), at = (s) => F.filter(keeper(G, readPicks(G, F, sp(s)))).map((x) => x.house[0]).join('')
    expect(offers(G, F, readPicks(G, F, sp(''))).map((x) => `${x.title}: ${x.rows.map((r) => r.name).join(', ')}`)).toEqual(['Portfolio: P1, P2', 'Family: Ananya, Ravi', 'Fund house: HDFC, SBI', 'Below its highest price: 5%+, 10%+', 'Against its benchmark: Ahead of it', 'Profit: In profit, In loss', 'SIP: Running, None', 'Plan: Direct, Regular'])
    expect([at('pl=regular'), at('si=on'), at('ah=up'), at('ah=down'), at('pr=down'), at('fh=HDFC%20Mutual%20Fund')]).toEqual(['S', 'H', 'H', '', 'S', 'H'])
    const S = [{ name: 'Infosys', sector: 'IT', below: 25, value: 1, cost: 2, pos: [{ pid: 'P1' }] }, { name: 'Tiny', sector: 'Steel', below: 5, value: 3, cost: 2, pos: [{ pid: 'P1' }] }], H = stockGroups(v, S, { sizeOf: (n) => (n === 'Tiny' ? 'Small' : 'Large') }); expect(offers(H, S, readPicks(H, S, sp(''))).map((x) => x.title)).toEqual(['Company size', 'Sector', 'Below its all-time high', 'Profit'])
    const R = [{ who: 'M1', whoName: 'Ravi Verma', type: 'Fixed Deposit', days: 40, rate: 7.1, profit: 5 }, { who: 'M2', whoName: 'Ananya Verma', type: 'Recurring Deposit', days: 900, rate: 6.5, profit: 5 }], D = otherGroups('deposits', R); expect(offers(D, R, readPicks(D, R, sp(''))).map((x) => `${x.title}: ${x.rows.map((r) => r.name).join(', ')}`)).toEqual(['Family: Ananya, Ravi', 'Type: Fixed Deposit, Recurring Deposit', 'Matures: In 3 months, In a year, After a year', 'Interest a year: 7%+'])
  })
})
