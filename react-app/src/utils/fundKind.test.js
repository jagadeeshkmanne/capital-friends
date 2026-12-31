import { describe, it, expect } from 'vitest'
import { kindOf, heldOf, indexesFor, whyNoIndex, TYPES } from './fundKind'

const k = (o, h) => { const r = kindOf(o, h); return `${r.type} / ${r.sub}` }
const EQ = { equity: 97, abroad: 0, debt: 3, gold: 0, silver: 0 }, DT = { equity: 0, abroad: 0, debt: 99, gold: 0, silver: 0 }
const MX = { equity: 50, abroad: 0, debt: 40, gold: 10, silver: 0 }, AU = { equity: 0, abroad: 0, debt: 1, gold: 98, silver: 0 }, AG = { equity: 0, abroad: 0, debt: 1, gold: 0, silver: 98 }, BOTH = { equity: 0, abroad: 0, debt: 1, gold: 55, silver: 44 }
const US = { equity: 98, abroad: 98, debt: 2, gold: 0, silver: 0 }, BLIND = { equity: 0, abroad: 0, debt: 2, gold: 0, silver: 0 }

describe('fundKind', () => {
  it("every category in AMFI's list whose name says what it is (both wordings, 4 Dec 2026)", () => {
    const want = {
      'Equity Scheme - Large Cap Fund': 'Equity / Large Cap', 'Equity Schemes - Large Cap Fund': 'Equity / Large Cap', 'Equity Scheme - Large & Mid Cap Fund': 'Equity / Large & Mid Cap', 'Equity Schemes - Large & Mid Cap Fund': 'Equity / Large & Mid Cap',
      'Equity Scheme - Mid Cap Fund': 'Equity / Mid Cap', 'Equity Schemes - Mid Cap Fund': 'Equity / Mid Cap', 'Equity Scheme - Small Cap Fund': 'Equity / Small Cap', 'Equity Schemes - Small Cap Fund': 'Equity / Small Cap',
      'Equity Scheme - Multi Cap Fund': 'Equity / Multi Cap', 'Equity Schemes - Multi Cap Fund': 'Equity / Multi Cap', 'Equity Scheme - Flexi Cap Fund': 'Equity / Flexi Cap', 'Equity Schemes - Flexi Cap Fund': 'Equity / Flexi Cap',
      'Equity Scheme - Focused Fund': 'Equity / Focused', 'Equity Schemes - Focused Fund': 'Equity / Focused', 'Equity Scheme - Value Fund': 'Equity / Value', 'Equity Schemes - Value Fund': 'Equity / Value',
      'Equity Scheme - Contra Fund': 'Equity / Contra', 'Equity Schemes - Contra Fund': 'Equity / Contra', 'Equity Scheme - Dividend Yield Fund': 'Equity / Dividend Yield', 'Equity Schemes - Dividend Yield Fund': 'Equity / Dividend Yield',
      'Equity Scheme - ELSS': 'Equity / ELSS', 'Equity Schemes - ELSS- Tax Saver Fund': 'Equity / ELSS', ELSS: 'Equity / ELSS',
      'Equity Scheme - Sectoral/ Thematic': 'Equity / Sectoral / Thematic', 'Equity Schemes - Sectoral Fund': 'Equity / Sectoral', 'Equity Schemes - Thematic Fund': 'Equity / Thematic', Growth: 'Equity / Closed-end',
      'Debt Scheme - Overnight Fund': 'Debt / Overnight', 'Income/Debt Oriented Schemes - Overnight Fund': 'Debt / Overnight', 'Debt Scheme - Liquid Fund': 'Debt / Liquid', 'Income/Debt Oriented Schemes - Liquid Fund': 'Debt / Liquid',
      'Debt Scheme - Ultra Short Duration Fund': 'Debt / Ultra Short Term', 'Income/Debt Oriented Schemes - Ultra Short Term Fund': 'Debt / Ultra Short Term',
      'Debt Scheme - Low Duration Fund': 'Debt / Ultra Short to Short Term', 'Income/Debt Oriented Schemes - Ultra Short to Short Term Fund': 'Debt / Ultra Short to Short Term',
      'Debt Scheme - Money Market Fund': 'Debt / Money Market', 'Income/Debt Oriented Schemes - Money Market Fund': 'Debt / Money Market', 'Debt Scheme - Short Duration Fund': 'Debt / Short Term', 'Income/Debt Oriented Schemes - Short Term Fund': 'Debt / Short Term',
      'Debt Scheme - Medium Duration Fund': 'Debt / Medium Term', 'Income/Debt Oriented Schemes - Medium Term Fund': 'Debt / Medium Term', 'Debt Scheme - Medium to Long Duration Fund': 'Debt / Medium to Long Term', 'Income/Debt Oriented Schemes - Medium to Long Term Fund': 'Debt / Medium to Long Term',
      'Debt Scheme - Long Duration Fund': 'Debt / Long Term', 'Income/Debt Oriented Schemes - Long Term Fund': 'Debt / Long Term', 'Debt Scheme - Dynamic Bond': 'Debt / Dynamic Term', 'Income/Debt Oriented Schemes - Dynamic Term Fund': 'Debt / Dynamic Term',
      'Debt Scheme - Corporate Bond Fund': 'Debt / Corporate Bond', 'Income/Debt Oriented Schemes - Corporate Bond Fund': 'Debt / Corporate Bond', 'Debt Scheme - Credit Risk Fund': 'Debt / Credit Risk', 'Income/Debt Oriented Schemes - Credit Risk Fund': 'Debt / Credit Risk',
      'Debt Scheme - Banking and PSU Fund': 'Debt / Banking & PSU', 'Income/Debt Oriented Schemes - Banking and PSU Debt Fund': 'Debt / Banking & PSU', 'Debt Scheme - Gilt Fund': 'Debt / Gilt', 'Income/Debt Oriented Schemes - Gilt Fund': 'Debt / Gilt', Gilt: 'Debt / Gilt',
      'Debt Scheme - Gilt Fund with 10 year constant duration': 'Debt / 10-year Gilt', 'Income/Debt Oriented Schemes - 10-year Constant Maturity Gilt Fund': 'Debt / 10-year Gilt', 'Debt Scheme - Floater Fund': 'Debt / Floating Rate', 'Income/Debt Oriented Schemes - Floating Interest Rates Fund': 'Debt / Floating Rate',
      'Income/Debt Oriented Schemes - Fixed Term Plan': 'Debt / Fixed Term Plan', 'Income/Debt Oriented Schemes - Sectoral Fund': 'Debt / Sectoral Debt', 'Income/Debt Oriented Schemes - Other Debt Scheme': 'Debt / Other Debt', Income: 'Debt / Closed-end',
      'Hybrid Scheme - Conservative Hybrid Fund': 'Hybrid / Conservative Hybrid', 'Hybrid Schemes - Conservative Hybrid Fund': 'Hybrid / Conservative Hybrid', 'Hybrid Scheme - Balanced Hybrid Fund': 'Hybrid / Balanced Hybrid', 'Hybrid Schemes - Balanced Hybrid Fund': 'Hybrid / Balanced Hybrid',
      'Hybrid Scheme - Aggressive Hybrid Fund': 'Hybrid / Aggressive Hybrid', 'Hybrid Schemes - Aggressive Hybrid Fund': 'Hybrid / Aggressive Hybrid', 'Hybrid Scheme - Dynamic Asset Allocation or Balanced Advantage': 'Hybrid / Balanced Advantage', 'Hybrid Schemes - Balanced Advantage Fund/ Dynamic Asset Allocation': 'Hybrid / Balanced Advantage',
      'Hybrid Scheme - Multi Asset Allocation': 'Hybrid / Multi Asset', 'Hybrid Schemes - Multi Asset Allocation Fund': 'Hybrid / Multi Asset', 'Hybrid Scheme - Arbitrage Fund': 'Hybrid / Arbitrage', 'Hybrid Schemes - Arbitrage Fund': 'Hybrid / Arbitrage',
      'Hybrid Scheme - Equity Savings': 'Hybrid / Equity Savings', 'Hybrid Schemes - Equity Savings Fund': 'Hybrid / Equity Savings',
    }
    for (const [o, w] of Object.entries(want)) { expect(k(o), o).toBe(w); expect(k(o, MX), o + ' (the category decides, not the portfolio)').toBe(w); expect(kindOf(o).known).toBe(true) }
    expect(k('Equity Schemes - Moonshot Fund')).toBe('Equity / Moonshot')   // one AMFI may add: its own words
  })
  it('index funds, ETFs, funds of funds, retirement, children and life cycle: what the fund holds decides', () => {
    const old = 'Other Scheme - Index Funds'; expect(k(old, EQ)).toBe('Equity / Index'); expect(k(old, DT)).toBe('Debt / Index'); expect(k(old, MX)).toBe('Hybrid / Index')
    // AMFI's words win where they say it: a gold ETF whose file shows only its cash is still gold
    expect(k('Exchange Traded Funds (ETFs) - Gold ETF', DT)).toBe('Gold & silver / Gold'); expect(k('Index Funds - Debt Funds', EQ)).toBe('Debt / Index')
    expect(k('Other Scheme - Other  ETFs', EQ)).toBe('Equity / ETF')
    expect(k('Exchange Traded Funds (ETFs) - Other ETF', DT)).toBe('Debt / ETF')
    expect(k('Fund of Funds Scheme (Domestic) - Fund of Funds Scheme (Domestic)', AU)).toBe('Gold & silver / Gold')
    expect(k('Other Scheme - FoF Domestic', AG)).toBe('Gold & silver / Silver')
    expect(k('Other Scheme - FoF Domestic', BOTH)).toBe('Gold & silver / Gold & Silver')
    expect(k('Other Scheme - FoF Domestic', EQ)).toBe('Equity / Fund of Funds')
    expect(k('Other Scheme - FoF Domestic', US)).toBe('Equity / Overseas')
    expect(k('Other Scheme - FoF Overseas', US)).toBe('Equity / Overseas')
    // an "asset allocation" fund of funds holds stocks, bonds and gold: multi asset, however much is in stocks
    for (const h of [{ equity: 50, abroad: 10, debt: 35, gold: 15, silver: 0 }, { equity: 70, abroad: 15, debt: 18, gold: 12, silver: 0 }, { equity: 40, abroad: 0, debt: 40, gold: 10, silver: 10 }]) expect(k('Fund of Funds Scheme (Domestic) - Fund of Funds Scheme (Domestic)', h)).toBe('Hybrid / Multi Asset')
    expect(k('Other Scheme - FoF Domestic', { equity: 60, abroad: 0, debt: 40, gold: 0, silver: 0 })).toBe('Hybrid / Fund of Funds')
    expect(k('Overseas Fund of Funds - Fund of Funds investing overseas', AU)).toBe('Equity / Overseas')   // a gold-mining shares fund read as gold
    expect(k('Other Scheme - FoF Overseas', DT)).toBe('Debt / Overseas')
    expect(k('Solution Oriented Scheme - Retirement Fund', EQ)).toBe('Equity / Retirement')
    expect(k('Solution Oriented Schemes ** - Retirement Fund', DT)).toBe('Debt / Retirement')
    expect(k('Solution Oriented Scheme - Children’s Fund', MX)).toBe("Hybrid / Children's")
    expect(k('Children’s Fund - Childrens\' Fund', EQ)).toBe("Equity / Children's")
    expect(k('Life Cycle Funds - Life Cycle Fund with Maturity of 30 Years', EQ)).toBe('Equity / Life Cycle')
  })
  it("its portfolio not known: AMFI's words where they say it, else Other. Never the fund's name", () => {
    expect(k('Index Funds - Equity Funds')).toBe('Equity / Index'); expect(k('Index Funds - Debt Funds')).toBe('Debt / Index'); expect(k('Index Funds - Hybrid Fund')).toBe('Hybrid / Index')
    expect(k('Exchange Traded Funds (ETFs) - Gold ETF')).toBe('Gold & silver / Gold'); expect(k('Exchange Traded Funds (ETFs) - Silver ETF')).toBe('Gold & silver / Silver'); expect(k('Other Scheme - Gold ETF')).toBe('Gold & silver / Gold')
    expect(k('Exchange Traded Funds (ETFs) - Equity ETF')).toBe('Equity / ETF'); expect(k('Exchange Traded Funds (ETFs) - Debt ETF')).toBe('Debt / ETF')
    expect(k('Exchange Traded Funds (ETFs) - ETFs investing overseas')).toBe('Equity / Overseas'); expect(k('Overseas Fund of Funds - Fund of Funds investing overseas')).toBe('Equity / Overseas')
    for (const o of ['Other Scheme - Index Funds', 'Other Scheme - Other  ETFs', 'Other Scheme - FoF Domestic', 'Solution Oriented Scheme - Retirement Fund', 'Life Cycle Funds - Life Cycle Fund with Maturity of 5 Years']) {
      expect(kindOf(o)).toMatchObject({ type: 'Other', known: false }); expect(kindOf(o, BLIND)).toMatchObject({ type: 'Other', known: false })
    }
    for (const o of ['', undefined, null]) { expect(kindOf(o)).toEqual({ type: 'Other', sub: '', known: false }); expect(kindOf(o, EQ)).toEqual({ type: 'Equity', sub: '', known: true }) }
    expect(TYPES).toContain('Other')
  })
  it('reads what a fund holds from its published split only', () => {
    expect(heldOf({ source: 'api', assetAllocation: { Equity: 60, Debt: 30, Cash: 5, Commodities: 5 }, geoAllocation: { India: 90, Global: 10 }, gold: 4, silver: 1 })).toEqual({ equity: 60, abroad: 6, debt: 35, gold: 4, silver: 1 })
    expect(heldOf({ source: 'manual', assetAllocation: { Equity: 60 } })).toBe(null)   // typed by the family: not used for the type
    expect(heldOf(undefined)).toBe(null)
  })
  it("each category's own index: AMFI's first benchmark, then the ones with older prices", () => {
    const N50 = '120716', N100 = '147666', N500 = '147625', M150 = '147622', S250 = '147623', LM = '149343', MC = '152778'
    const ix = (o, n = '', h = null) => indexesFor(kindOf(o, h), n)
    expect(ix('Equity Schemes - Large Cap Fund')).toEqual([N100, N50])
    expect(ix('Equity Scheme - Large & Mid Cap Fund')).toEqual([LM, N500, N50])
    expect(ix('Equity Scheme - Mid Cap Fund')).toEqual([M150, N50])
    expect(ix('Equity Scheme - Small Cap Fund')).toEqual([S250, N50])
    expect(ix('Equity Scheme - Multi Cap Fund')).toEqual([MC, N500, N50])
    for (const o of ['Flexi Cap Fund', 'Focused Fund', 'ELSS', 'Value Fund', 'Contra Fund', 'Dividend Yield Fund', 'Sectoral/ Thematic']) expect(ix('Equity Scheme - ' + o), o).toEqual([N500, N50])
    expect(ix('Hybrid Scheme - Aggressive Hybrid Fund')).toEqual(['mix:65'])
    expect(ix('Hybrid Schemes - Balanced Hybrid Fund')).toEqual(['mix:50'])
    expect(ix('Hybrid Schemes - Balanced Advantage Fund/ Dynamic Asset Allocation')).toEqual(['mix:50'])
    expect(ix('Hybrid Scheme - Conservative Hybrid Fund')).toEqual(['mix:15'])
    expect(ix('Hybrid Scheme - Equity Savings')).toEqual(['mix:es'])
    expect(ix('Hybrid Scheme - Multi Asset Allocation')).toEqual(['mix:ma'])
    // an index fund against the nearest index to the one its name states
    const I = 'Index Funds - Equity Funds'
    expect(ix(I, 'UTI Nifty 50 Index Fund')).toEqual([N50]); expect(ix(I, 'HDFC BSE Sensex Index Fund')).toEqual([N50]); expect(ix(I, 'HDFC NIFTY 100 Index Fund')).toEqual([N100, N50]); expect(ix(I, 'UTI Nifty Next 50 Index Fund')).toEqual([N100, N50])
    expect(ix(I, 'Motilal Oswal Nifty Midcap 150 Index Fund')).toEqual([M150, N50]); expect(ix(I, 'Nippon India Nifty Smallcap 250 Index Fund')).toEqual([S250, N50]); expect(ix(I, 'Zerodha Nifty LargeMidcap 250 Index Fund')).toEqual([LM, N500, N50])
    expect(ix(I, 'HDFC NIFTY500 Multicap 50:25:25 Index Fund')).toEqual([MC, N500, N50]); expect(ix(I, 'UTI Nifty200 Momentum 30 Index Fund')).toEqual([N500, N50]); expect(ix(I, 'HDFC Nifty MidSmallcap 400 Index Fund')).toEqual([N500, N50])
  })
  it('a hybrid fund of funds, retirement or index fund: the mix nearest to what it holds', () => {
    const of = (o, h) => indexesFor(kindOf(o, h), '', h), F = 'Other Scheme - FoF Domestic', x = (equity, debt, gold = 0, silver = 0) => ({ equity, abroad: 0, debt, gold, silver })
    expect(of(F, x(60, 40))).toEqual(['mix:65']); expect(of(F, x(45, 55))).toEqual(['mix:50']); expect(of(F, x(40, 60))).toEqual(['mix:50'])
    expect(of(F, x(50, 25, 15, 10))).toEqual(['mix:ma']); expect(of(F, x(30, 60, 10))).toEqual(['mix:ma']); expect(of('Solution Oriented Scheme - Retirement Fund', x(20, 64))).toEqual(['mix:15'])
    expect(of('Index Funds - Hybrid Fund', x(62, 35))).toEqual(['mix:65']); expect(indexesFor(kindOf('Index Funds - Hybrid Fund'), '')).toEqual([])   // its portfolio not known
    expect(of('Hybrid Scheme - Arbitrage Fund', x(0, 99))).toEqual([]); expect(of('Hybrid Scheme - Aggressive Hybrid Fund', x(40, 60))).toEqual(['mix:65'])   // AMFI's own mix, whatever it holds today
  })
  it('no index: says why, and says nothing for a fund it does not know', () => {
    for (const [o, h, re] of [['Debt Scheme - Liquid Fund', null, /not free/], ['Hybrid Scheme - Arbitrage Fund', null, /Arbitrage index/], ['Exchange Traded Funds (ETFs) - Gold ETF', null, /price of gold/], ['Other Scheme - FoF Overseas', US, /foreign/]]) {
      expect(indexesFor(kindOf(o, h), ''), o).toEqual([]); expect(whyNoIndex(kindOf(o, h)), o).toMatch(re)
    }
    expect(whyNoIndex(kindOf(''))).toBe(''); expect(whyNoIndex(kindOf('Equity Scheme - Mid Cap Fund'))).toBe(''); expect(indexesFor(kindOf(''), '')).toEqual([])
  })
})
