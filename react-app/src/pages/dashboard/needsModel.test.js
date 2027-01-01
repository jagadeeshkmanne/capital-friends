import { describe, it, expect } from 'vitest'
import { buildNeeds } from './needsModel'

const keys = (rows) => rows.map((r) => r.key)

describe("Home's Needs you", () => {
  it('splits the Action Items into To do and To decide, most important first', () => {
    const actions = [
      { key: 'goal:add-money', group: 'goals', kind: 'alert', r: 3, title: 'Your goals need more money', description: 'All goals together', action: 'See options', to: '/goals?tab=month' },
      { key: 'budget:check', group: 'checkup', kind: 'todo', r: 4, title: 'Check your income and expenses', description: '3 amounts', action: 'Check', to: '/accounts/budget?check=1' },
      { key: 'ins:term', group: 'insurance', kind: 'todo', r: 1, title: 'Add your term life insurance', action: 'Add', to: '/accounts/insurance' },
    ]
    const n = buildNeeds({ actions })
    expect(keys(n.todo)).toEqual(['ins:term', 'budget:check'])
    expect(keys(n.decide)).toEqual(['goal:add-money'])
    // each line takes the icon and colour of its page's tile
    expect(n.todo[0]).toMatchObject({ icon: 'ShieldCheck', title: 'Add your term life insurance', action: 'Add', to: '/accounts/insurance' })
    expect(n.todo[1]).toMatchObject({ icon: 'HandCoins' })
    expect(n.decide[0]).toMatchObject({ icon: 'Target', detail: 'All goals together' })
  })

  it('one line for the safety plan, only once its checks are worked out', () => {
    expect(buildNeeds({ plan: { ready: false, items: [{}, {}], pct: 40 } }).todo).toEqual([])
    const n = buildNeeds({ plan: { ready: true, items: [{}, {}, {}], pct: 64 } })
    expect(n.todo[0]).toMatchObject({ key: 'safety', title: '3 things only you can add', detail: 'Safety plan · your family is 64% protected', to: '/accounts/safety?tab=act' })
    expect(buildNeeds({ plan: { ready: true, items: [{}], pct: 90 } }).todo[0].title).toBe('1 thing only you can add')
  })

  it('portfolios off their split: one line for all of them, opening the split window', () => {
    const split = (id, name) => ({ key: `mf:split:${id}`, group: 'funds', kind: 'alert', r: 2, title: `${name} is off its target split`, description: 'x', action: 'View split', dialog: 'rebalance' })
    const one = buildNeeds({ actions: [split('P1', 'Ravi · Long-term')] }).decide
    expect(one).toHaveLength(1)
    expect(one[0]).toMatchObject({ key: 'mf:split:P1', title: 'Ravi · Long-term is off its target split', dialog: 'rebalance' })
    const three = buildNeeds({ actions: [split('P1', 'Ravi · Long-term'), split('P2', 'Ananya · Growth'), split('P3', "Ravi's Kids · Education")] }).decide
    expect(three).toHaveLength(1)
    expect(three[0]).toMatchObject({ key: 'mf:split', title: '3 portfolios are off their target split', detail: "Ravi · Long-term, Ananya · Growth, Ravi's Kids · Education", dialog: 'rebalance', icon: 'PieChart' })
  })

  it('funds below their high: a fact to decide on, only when funds are held', () => {
    const below = [{ fundName: 'UTI Nifty 50 Index Fund - Direct Growth', belowATHPct: 11.84 }, { fundName: 'Parag Parikh Flexi Cap Fund', belowATHPct: 11.5 }, { fundName: 'A', belowATHPct: 7 }, { fundName: 'B', belowATHPct: 6 }]
    expect(buildNeeds({ below, hasMF: false }).decide).toEqual([])
    const d = buildNeeds({ below, hasMF: true }).decide[0]
    expect(d).toMatchObject({ key: 'mf:below', title: '4 funds 5% or more below their high', to: '/investments/mutual-funds?v=below', icon: 'TrendingDown' })
    expect(d.detail).toMatch(/−11\.8% · .* −11\.5% · 2 more$/)
    expect(buildNeeds({ below: below.slice(0, 1), hasMF: true }).decide[0].title).toBe('1 fund 5% or more below its high')
  })

  it('nothing waiting: both groups empty', () => {
    expect(buildNeeds({})).toEqual({ todo: [], decide: [] })
  })
  it('RBI or SEBI news about what they hold: a line each, two at most', () => {
    const x = (id) => ({ id, by: 'RBI', title: `RBI has put limits on ${id}`, about: 'Your bank' }), n = buildNeeds({ news: [x('A Bank'), x('B Bank'), x('C Bank')] })
    expect(n.todo).toEqual([]); expect(n.decide.map((l) => [l.title, l.detail, l.to, l.action])).toEqual([['RBI has put limits on A Bank', 'Your bank · RBI', '/news', 'Read'], ['RBI has put limits on B Bank', 'Your bank · RBI', '/news', 'Read']])
  })
})
