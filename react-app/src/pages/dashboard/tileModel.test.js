import { describe, it, expect } from 'vitest'
import { buildTiles, tileOfAction, compactINR, vsIndexOf } from './tileModel'

const byKey = (groups) => Object.fromEntries(groups.flatMap((g) => g.tiles).map((t) => [t.key, t]))
const isoIn = (years) => { const d = new Date(); d.setFullYear(d.getFullYear() + years); return d.toISOString().slice(0, 10) }

// a plan for one goal, the shape the goals engine gives Home (only what the tiles read)
const goalPlan = ({ id, type = 'Education', isRet = false, has, need, years = 10 }) => ({
  goal: { goalId: id, goalName: id, goalType: type, targetDate: isoIn(years), targetAmount: need * 2 },
  isRet, has, target: need * 2, years, need, att: { equity: 0 },
  ...(has < need ? { state: 'short', gap: has - need } : { state: 'ok', gap: 0 }),
})

describe('Home tiles', () => {
  it('always gives four groups of four, in the order of the menu', () => {
    const g = buildTiles({})
    expect(g.map((x) => x.title)).toEqual(['Family', 'Investments', 'Goals', 'Tools'])
    expect(g.map((x) => x.tiles.length)).toEqual([4, 4, 4, 4])
    expect(g.flatMap((x) => x.tiles).map((t) => t.key)).toEqual(['insurance', 'loans', 'income', 'safety', 'mf', 'stocks', 'other', 'vs', 'goals', 'ef', 'retire', 'mix', 'need', 'reminders', 'checkup', 'import'])
  })

  it('every tile opens its own page', () => {
    const t = byKey(buildTiles({ data: { mfCurrentValue: 100 }, plan: { ready: true, items: [{}], counts: {}, pct: 50 } }))
    expect(t.insurance.to).toBe('/accounts/insurance')
    expect(t.loans.to).toBe('/accounts/loans')
    expect(t.income.to).toBe('/accounts/budget')
    expect(t.safety.to).toBe('/accounts/safety?tab=act')
    expect(t.mf.to).toBe('/investments/mutual-funds')
    expect(t.stocks.to).toBe('/investments/stocks')
    expect(t.other.to).toBe('/investments/other')
    expect(t.import.to).toBe('/import')
    expect(t.goals.to).toBe('/goals')
    expect(t.mix.to).toBe('/goals')
    expect(t.vs.to).toBe('/investments/mutual-funds?tab=perf')
    expect(t.need.to).toBe('/need-money')
    expect(t.reminders.to).toBe('/reminders')
    expect(t.checkup.to).toBe('/health-check')
  })

  it('the Checkup tile: its score; a wait while the saved answers are read; an invitation before it is taken', () => {
    expect(byKey(buildTiles({ checkup: { yes: 6, total: 7, score: 86 } })).checkup).toMatchObject({ value: '86% score', sub: '6 of 7 checks passed', tone: 'up' })
    expect(byKey(buildTiles({ checkup: { wait: true } })).checkup).toMatchObject({ value: '…', sub: 'Reading your answers' })
    expect(byKey(buildTiles({})).checkup).toMatchObject({ value: 'Take the checkup', sub: '7 quick questions' })
  })

  it('Need money waits until there is something to take money from', () => {
    expect(byKey(buildTiles({})).need).toMatchObject({ value: '—', muted: true, sub: 'Shows once money is added' })
    expect(byKey(buildTiles({ data: { otherCurrentValue: 500000 } })).need).toMatchObject({ value: 'What to sell first', act: true })
  })

  it('other investments with no gain recorded say what they are, not +₹0 · 0.0%', () => {
    const flat = byKey(buildTiles({ data: { otherCurrentValue: 32100000, otherInvested: 32100000, otherPL: 0, otherKinds: ['Property', 'EPF', 'PPF', 'Fixed Deposit'] } })).other
    expect(flat.sub).toBe('Property, EPF, PPF +1 more')
    expect(flat.sub).not.toMatch(/0\.0%/)
    const grew = byKey(buildTiles({ data: { otherCurrentValue: 1200000, otherInvested: 1000000, otherPL: 200000, otherKinds: ['Gold'] } })).other
    expect(grew.sub).toMatch(/20\.0%/)
  })

  it('a new family: nothing added says so, and Mutual Funds opens Import', () => {
    const t = byKey(buildTiles({ plan: { ready: true, items: [], counts: {}, pct: 0 } }))
    for (const k of ['insurance', 'income', 'mf', 'stocks', 'other']) expect(t[k].value).toBe('Not added')
    expect(t.loans.value).toBe('No loans')
    expect(t.mf.to).toBe('/import')
    expect(t.goals.value).toBe('No goals yet')
    expect(t.ef.value).toBe('Not set')
    expect(t.retire.value).toBe('Not set')
    expect(t.import.value).toBe('Import')
    expect(t.safety.to).toBe('/accounts/safety')   // nothing to add: the plan itself
    expect(Object.values(t).every((x) => x.badge === 0)).toBe(true)
  })

  it('counts each Action Item on the tile of the page where it is done, and the plan details on theirs', () => {
    const actions = [
      { group: 'funds', key: 'mf:split:P1' }, { group: 'funds', key: 'mf:split:P2' },
      { group: 'goals', key: 'goal:add-money' }, { group: 'goals', key: 'goal:ef:G5' }, { group: 'goals', key: 'ret:refill:G1:critical' },
      { group: 'checkup', key: 'budget:check', to: '/accounts/budget?check=1' }, { group: 'checkup', key: 'chk:will', to: '/health-check' },
      { group: 'insurance', key: 'ins:none' }, { group: 'reminders', key: 'rem:x' }, { group: 'other', key: 'oi:stale' },
    ]
    const plan = { ready: true, items: Array(9).fill({}), counts: { insurance: 1, budget: 1, goals: 1, loans: 2, other: 1, family: 3 }, pct: 64 }
    const t = byKey(buildTiles({ actions, plan }))
    expect(t.mf.badge).toBe(2)
    expect(t.goals.badge).toBe(2)       // add money + the goals page's own detail
    expect(t.ef.badge).toBe(1)
    expect(t.retire.badge).toBe(1)
    expect(t.income.badge).toBe(2)      // check the amounts + its detail
    expect(t.checkup.badge).toBe(1)
    expect(t.insurance.badge).toBe(2)
    expect(t.loans.badge).toBe(2)
    expect(t.other.badge).toBe(2)
    expect(t.reminders.badge).toBe(1)
    expect(t.safety.badge).toBe(9)      // everything only you can add
    expect(t.safety.value).toBe('64% protected')
    expect(tileOfAction({ group: 'nothing' })).toBe(null)
  })

  it('the family tiles read like their pages', () => {
    const data = {
      activeInsurance: [
        { policyType: 'Term Life', sumAssured: 20000000, premium: 21500, premiumFrequency: 'Annual' },
        { policyType: 'Health', sumAssured: 1500000, premium: 32800, premiumFrequency: 'Annual' },
      ],
      activeLiabilities: [{ outstandingBalance: 3150000, emiAmount: 38500, interestRate: 8.4 }], totalLiabilities: 3150000, totalEMI: 38500,
    }
    const budget = { has: true, t: { income: 277000, out: 125525, spare: 71475 } }
    const t = byKey(buildTiles({ data, budget }))
    expect(t.insurance.value).toBe('₹2.00 Cr life cover')
    expect(t.insurance.short).toBe('₹2 Cr')
    expect(t.insurance.sub).toBe('₹15.00 L health · ₹54K a year')
    expect(t.loans.value).toBe('₹31.50 L')
    expect(t.loans.neg).toBe(true)
    expect(t.loans.sub).toMatch(/^EMI ₹38,500 · ends [A-Z][a-z]{2} \d{4}$/)
    expect(t.income.value).toBe('₹2.77 L in a month')
    expect(t.income.sub).toBe('Spends ₹1.26 L · ₹71K left')
    // spending more than comes in
    const short = byKey(buildTiles({ budget: { has: true, t: { income: 100000, out: 120000, spare: -20000 } } }))
    expect(short.income.sub).toBe('Spends ₹1.20 L · ₹20K short')
    expect(short.income.tone).toBe('warn')
  })

  it('the investment tiles: value, profit and XIRR (funds below their high are in Needs you, not a tile)', () => {
    const data = { mfCurrentValue: 8478000, mfPL: 2993000, mfInvested: 5485000, stkCurrentValue: 484000, stkPL: 63000, stkInvested: 421000,
      otherCurrentValue: 5101000, otherPL: 1501000, otherInvested: 3600000, buyOpportunities: [{ fundName: 'UTI Nifty 50 Index Fund', belowATHPct: 11.84 }, { fundName: 'X', belowATHPct: 6 }] }
    const t = byKey(buildTiles({ data, xirr: 0.162 }))
    expect(t.mf.value).toBe('₹84.78 L')
    expect(t.mf.sub).toBe('+₹29.93 L · XIRR 16.2%')
    expect(t.mf.tone).toBe('up')
    expect(t.stocks.sub).toBe('+₹63K · 15.0%')
    expect(t.other.sub).toBe('+₹15.01 L · 41.7%')
    expect(t.below).toBeUndefined()
    const loss = byKey(buildTiles({ data: { stkCurrentValue: 90000, stkPL: -10000, stkInvested: 100000 } }))
    expect(loss.stocks.sub).toBe('−₹10K · −10.0%')
    expect(loss.stocks.tone).toBe('down')
  })

  it('goals: all together, the emergency fund, retirement, and debt against equity', () => {
    const ef = goalPlan({ id: 'EF', type: 'Emergency Fund', has: 0, need: 600000, years: 0.5 })
    const ret = goalPlan({ id: 'RET', type: 'Retirement', isRet: true, has: 3914000, need: 4059000, years: 19.5 })
    const todo = { steps: [{ t: 'short', lump: 745000, sip: 39000, efSip: 38000 }] }
    const t = byKey(buildTiles({ goals: { plans: [ef, ret], todo } }))
    expect(t.goals.value).toBe('₹39.14 L of ₹46.59 L')
    expect(t.goals.short).toBe('84%')
    expect(t.goals.sub).toBe('₹39K a month more in SIPs')
    expect(t.goals.tone).toBe('warn')
    expect(t.ef.to).toBe('/goals/plan/EF')
    expect(t.ef.value).toBe('₹0 of ₹6.00 L')
    expect(t.ef.short).toBe('0%')
    expect(t.ef.sub).toBe('Refills slowly, ₹38K a month')
    expect(t.retire.to).toBe('/goals/plan/RET')
    expect(t.retire.name).toMatch(/^Retirement · [A-Z][a-z]{2} \d{4}$/)
    expect(t.retire.value).toBe('₹39.14 L of ₹40.59 L')
    expect(t.retire.short).toBe('96%')
    expect(t.retire.sub).toBe('96% of what it needs today')
    expect(t.mix.to).toBe('/goals')
    expect(t.mix.value).toBe('Debt ₹7.45 L short')
    expect(t.mix.sub).toBe('Equity has enough')
    // all covered: on track, and the debt-equity split as planned
    const ok = byKey(buildTiles({ goals: { plans: [goalPlan({ id: 'H', has: 500000, need: 500000, years: 2 })], todo: { steps: [] } } }))
    expect(ok.goals.short).toBe('On track')
    expect(ok.goals.sub).toBe('All they need today')
    expect(ok.mix.value).toBe('On target')
    expect(ok.ef.value).toBe('Not set')
  })

  it('a phone amount stays short', () => {
    expect(compactINR(1615000)).toBe('₹16 L')
    expect(compactINR(460000)).toBe('₹4.6 L')
    expect(compactINR(500000)).toBe('₹5 L')
    expect(compactINR(13100000)).toBe('₹1.3 Cr')
    expect(compactINR(38400)).toBe('₹38K')
    expect(compactINR(-870000)).toBe('₹8.7 L')
    expect(compactINR(0)).toBe('₹0')
  })

  it('vs index: waits for the NAV line and the indexes, then counts the indexes beaten', () => {
    expect(vsIndexOf(null, null)).toBe(null)
    const day = 86400, t0 = 1600000000
    const series = Array.from({ length: 900 }, (_, i) => ({ t: t0 + i * day, nav: 10 * Math.pow(1.0005, i) }))   // about 20% a year
    expect(vsIndexOf({ series }, null)).toEqual({ state: 'wait' })
    const idx = (rate) => ({ times: series.map((p) => p.t), navs: series.map((_, i) => 100 * Math.pow(1 + rate, i)) })
    const hs = new Map([['120716', idx(0.0003)], ['147625', idx(0.0003)], ['147622', idx(0.0007)], ['147623', idx(0.0002)]])
    const r = vsIndexOf({ series }, hs)
    expect(r.state).toBe('ok')
    expect(r.of).toBe(4)
    expect(r.beat).toBe(3)
    expect(r.byYear).toBe(true)
    expect(r.n50).toBeLessThan(r.you)
    const t = byKey(buildTiles({ data: { mfCurrentValue: 1 }, vs: r }))
    expect(t.vs.value).toBe('Beat 3 of 4')
    expect(t.vs.name).toBe('vs index · % a year')
    expect(vsIndexOf({ series }, new Map())).toEqual({ state: 'none' })
  })

  it('Import statements: when the last CAMS statement came in, and a nudge after a month', () => {
    const now = new Date(2026, 11, 19)
    expect(byKey(buildTiles({ now })).import).toMatchObject({ value: 'Import', sub: 'CAMS statement · broker trades', tone: '' })
    expect(byKey(buildTiles({ now, lastImport: new Date(2026, 11, 12) })).import).toMatchObject({ value: 'Last on 12 Dec', short: '12 Dec', tone: '' })
    expect(byKey(buildTiles({ now, lastImport: new Date(2026, 9, 30) })).import).toMatchObject({ value: 'Last on 30 Oct', sub: 'Over a month ago · import again', tone: 'warn' })
  })
})
