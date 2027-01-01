// What the money is in: equity, debt, gold, property, cash. A fund is split by what it holds (its published portfolio, or
// the family's own split); without one, by its type. The same sums for Home and for the reports.
import { kindOf } from './otherKinds'

export const CLASS_COLOR = { Equity: '#8b5cf6', Debt: '#60a5fa', Gold: '#fbbf24', Commodities: '#eab308', 'Real Estate': '#f97316', Hybrid: '#818cf8', Cash: '#94a3b8', Other: '#94a3b8' }
export const CLASSES = ['Equity', 'Debt', 'Gold', 'Hybrid', 'Commodities', 'Real Estate', 'Cash', 'Other']
const num = (v) => Number(v) || 0

/** a fund's type from its name, when the sheet has none */
export function inferCategory(name) {
  const n = String(name || '').toLowerCase(), has = (...w) => w.some((x) => n.includes(x))
  if (!n) return 'Other'
  if (has('gold', 'silver', 'commodity')) return 'Commodity'
  if (has('liquid', 'money market', 'overnight')) return 'Liquid'
  if (has('gilt', 'government securities', 'constant maturity')) return 'Gilt'
  if (has('elss', 'tax saver')) return 'ELSS'
  if (has('debt', 'bond', 'income fund', 'corporate bond', 'banking & psu', 'short duration', 'medium duration', 'long duration', 'short term', 'medium term', 'floater', 'floating rate', 'credit', 'accrual', 'savings fund', 'ultra short')) return 'Debt'
  if (has('multi asset')) return 'Multi-Asset'
  if (has('hybrid', 'balanced', 'dynamic asset', 'arbitrage', 'retirement', 'children', 'pension')) return 'Hybrid'
  if (has('equity', 'flexi cap', 'large cap', 'mid cap', 'small cap', 'multi cap', 'focused', 'contra', 'value fund', 'thematic', 'sectoral', 'consumption', 'infrastructure', 'pharma', 'healthcare', 'technology', 'fmcg', 'mnc', 'opportunities fund', 'midcap', 'smallcap', 'largecap', 'large & mid')) return 'Equity'
  if (has('index', 'etf', 'nifty', 'sensex')) return 'Index'
  if (has('fund of fund', 'fof', 'aggressive', 'conservative')) return 'Hybrid'
  return 'Other'
}
const BY_TYPE = { Equity: { Equity: 1 }, ELSS: { Equity: 1 }, Index: { Equity: 1 }, Debt: { Debt: 1 }, Gilt: { Debt: 1 }, Liquid: { Cash: 1 }, Commodity: { Commodities: 1 },
  'Multi-Asset': { Equity: 0.5, Debt: 0.3, Commodities: 0.2 }, Hybrid: { Equity: 0.65, Debt: 0.35 }, FoF: { Equity: 0.65, Debt: 0.35 } }
const BY_KIND = { epf: 'Debt', ppf: 'Debt', nps: 'Debt', deposits: 'Debt', bonds: 'Debt', property: 'Real Estate', cash: 'Cash', shares: 'Equity' }

/** fund code -> { Equity: 72, Debt: 28 … } from the asset splits the app keeps */
export const splitsOf = (assetAllocations) => Object.fromEntries((assetAllocations || []).filter((a) => a.assetAllocation).map((a) => [a.fundCode, a.assetAllocation]))

/** { Equity: rupees, Debt: … } of these fund holdings, stocks (their value) and other investments */
export function classesOf({ funds = [], stocks = 0, others = [], splits = {} }) {
  const out = Object.fromEntries(CLASSES.map((c) => [c, 0])), add = (c, v) => { out[c in out ? c : 'Other'] += v }
  for (const h of funds) {
    const v = num(h.currentValue), own = splits[h.schemeCode || h.fundCode]
    const whole = own ? Object.values(own).reduce((s, p) => s + num(p), 0) : 0   // a split that adds up to 99.98 or 101 is still the whole fund
    if (whole > 0) { for (const [c, p] of Object.entries(own)) add(c, (v * num(p)) / whole); continue }
    const cat = h.category && h.category !== 'Other' ? h.category : inferCategory(h.fundName)
    for (const [c, p] of Object.entries(BY_TYPE[cat] || { Other: 1 })) add(c, v * p)
  }
  out.Equity += num(stocks)
  for (const i of others) {
    const kind = kindOf(i), t = String(i.investmentType || '')
    add(kind === 'gold' ? (/silver/i.test(t) ? 'Commodities' : 'Gold') : /commodity/i.test(t) ? 'Commodities' : BY_KIND[kind] || 'Other', num(i.currentValue))
  }
  return out
}
