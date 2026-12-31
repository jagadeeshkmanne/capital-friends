// What kind of fund it is: its type (Equity, Debt, Hybrid, Gold & silver) and sub-type (Flexi Cap, Liquid, Arbitrage…),
// for the filter on Mutual Funds → Funds, and the index it is measured against.
//   • AMFI's own category for the fund decides, never the fund's name. It comes with the fund's published file
//     (utils/publishedHoldings.js), or with its price history when that file has none. AMFI renamed its categories in
//     2026 ("Debt Scheme - Low Duration Fund" is now "Income/Debt Oriented Schemes - Ultra Short to Short Term Fund") and
//     both wordings are in use, so each has its line here and both give the same sub-type.
//   • Index funds, ETFs, funds of funds, retirement, children's and life cycle funds can hold anything. AMFI's words say
//     it for some ("Index Funds - Debt Funds", "Gold ETF"); for the rest the type is what the fund holds (its published
//     portfolio, looked through): 65% or more in stocks is Equity, and so on. A fund of funds that holds stocks, bonds
//     and gold together is Hybrid, Multi Asset, as AMFI calls the plain funds that do.
//   • Nothing known: Other. Nothing is guessed.
// Tests: fundKind.test.js (every category in AMFI's list of 14,492 funds, 4 Dec 2026).
export const TYPES = ['Equity', 'Debt', 'Hybrid', 'Gold & silver', 'Other']

const EQUITY = {
  'large cap': 'Large Cap', 'large & mid cap': 'Large & Mid Cap', 'mid cap': 'Mid Cap', 'small cap': 'Small Cap', 'multi cap': 'Multi Cap', 'flexi cap': 'Flexi Cap',
  focused: 'Focused', value: 'Value', contra: 'Contra', 'dividend yield': 'Dividend Yield', elss: 'ELSS', 'elss- tax saver': 'ELSS',
  'sectoral/ thematic': 'Sectoral / Thematic', sectoral: 'Sectoral', thematic: 'Thematic',
}
const DEBT = {
  overnight: 'Overnight', liquid: 'Liquid', 'money market': 'Money Market',
  'ultra short duration': 'Ultra Short Term', 'ultra short term': 'Ultra Short Term',
  'low duration': 'Ultra Short to Short Term', 'ultra short to short term': 'Ultra Short to Short Term',
  'short duration': 'Short Term', 'short term': 'Short Term', 'medium duration': 'Medium Term', 'medium term': 'Medium Term',
  'medium to long duration': 'Medium to Long Term', 'medium to long term': 'Medium to Long Term', 'long duration': 'Long Term', 'long term': 'Long Term',
  'dynamic bond': 'Dynamic Term', 'dynamic term': 'Dynamic Term', 'corporate bond': 'Corporate Bond', 'credit risk': 'Credit Risk',
  'banking and psu': 'Banking & PSU', 'banking and psu debt': 'Banking & PSU', gilt: 'Gilt',
  'gilt fund with 10 year constant duration': '10-year Gilt', '10-year constant maturity gilt': '10-year Gilt',
  floater: 'Floating Rate', 'floating interest rates': 'Floating Rate', 'floating rate': 'Floating Rate',
  'fixed term plan': 'Fixed Term Plan', sectoral: 'Sectoral Debt', 'other debt': 'Other Debt',
}
const HYBRID = {
  'conservative hybrid': 'Conservative Hybrid', 'balanced hybrid': 'Balanced Hybrid', 'aggressive hybrid': 'Aggressive Hybrid',
  'dynamic asset allocation or balanced advantage': 'Balanced Advantage', 'balanced advantage fund/ dynamic asset allocation': 'Balanced Advantage',
  'multi asset allocation': 'Multi Asset', arbitrage: 'Arbitrage', 'equity savings': 'Equity Savings',
}
// closed funds keep AMFI's one-word categories from before 2018
const ONE_WORD = { elss: ['Equity', 'ELSS'], growth: ['Equity', 'Closed-end'], income: ['Debt', 'Closed-end'], gilt: ['Debt', 'Gilt'], liquid: ['Debt', 'Liquid'], 'money market': ['Debt', 'Money Market'], 'floating rate': ['Debt', 'Floating Rate'], balanced: ['Hybrid', 'Balanced Hybrid'] }

const squash = (s) => String(s || '').replace(/[’`]/g, "'").replace(/\*/g, '').replace(/\s+/g, ' ').trim()
const bare = (s) => s.toLowerCase().replace(/\s*\b(funds?|schemes?)$/, '').trim()   // "Large Cap Fund" -> "large cap"
/** AMFI's text in two parts: ["equity schemes", "Large Cap Fund"] */
const parts = (o) => { const i = o.search(/ - ?/); return i < 0 ? [o.toLowerCase(), ''] : [o.slice(0, i).toLowerCase(), o.slice(i).replace(/^ - ?/, '')] }

/** What a fund holds, as its type: h = { equity, abroad, debt, gold, silver, rest } in % of the fund, or null when its
 *  portfolio is not known (or is mostly other funds that could not be looked through). */
function typeOf(h) {
  if (!h) return null
  const metals = (h.gold || 0) + (h.silver || 0)
  if (!((h.equity || 0) + (h.debt || 0) + metals >= 50)) return null
  return h.equity >= 65 ? 'Equity' : h.debt >= 65 ? 'Debt' : metals >= 65 ? 'Gold & silver' : 'Hybrid'
}
const metalOf = (h) => (h.silver >= 0.65 * (h.gold + h.silver) ? 'Silver' : h.gold >= 0.65 * (h.gold + h.silver) ? 'Gold' : 'Gold & Silver')

/** stocks, bonds and gold or silver together, each at least 7.5% (SEBI asks a multi asset fund for 10% of three) */
const manyAssets = (h) => !!h && h.equity >= 7.5 && h.debt >= 7.5 && (h.gold || 0) + (h.silver || 0) >= 7.5
/** Kinds that can hold anything: [the sub-type, the type AMFI's words give, or null when they do not say] */
function anything(group, rest) {
  const r = rest.toLowerCase()
  if (/^(solution oriented|children)/.test(group)) return [/child/.test(group + r) ? "Children's" : 'Retirement', null]
  if (/^life cycle/.test(group)) return ['Life Cycle', null]
  if (/overseas/.test(group + r)) return ['Overseas', 'Equity']
  if (/^fund of funds/.test(group) || /^fof/.test(r)) return ['Fund of Funds', null]
  if (/^index funds/.test(group)) return ['Index', /^equity/.test(r) ? 'Equity' : /^debt/.test(r) ? 'Debt' : /^hybrid/.test(r) ? 'Hybrid' : null]
  if (/^exchange traded/.test(group) || /etf/.test(r)) {
    return /gold/.test(r) ? ['Gold', 'Gold & silver'] : /silver/.test(r) ? ['Silver', 'Gold & silver'] : ['ETF', /^equity/.test(r) ? 'Equity' : /^debt/.test(r) ? 'Debt' : /^hybrid/.test(r) ? 'Hybrid' : null]
  }
  if (/^other scheme/.test(group) && /index/.test(r)) return ['Index', null]
  return null
}

/** { type, sub, known } of a fund. official: AMFI's category for it; held: what it holds (heldOf below), or null. */
export function kindOf(official, held = null) {
  const o = squash(official), [group, rest] = parts(o), t = typeOf(held)
  const own = (type, table) => ({ type, sub: table[rest.toLowerCase()] || table[bare(rest)] || rest.replace(/\s*\b(Fund|Scheme)s?$/i, '').trim(), known: true })   // a category AMFI adds later: its own words
  if (/^equity scheme/.test(group)) return own('Equity', EQUITY)
  if (/^(income\/)?debt( oriented)? scheme/.test(group)) return own('Debt', DEBT)
  if (/^hybrid scheme/.test(group)) return own('Hybrid', HYBRID)
  const any = o ? anything(group, rest) : null
  if (any) {
    if (any[0] === 'Fund of Funds' && manyAssets(held)) return { type: 'Hybrid', sub: 'Multi Asset', known: true }
    const type = any[0] === 'Overseas' ? (t === 'Debt' ? t : 'Equity') : any[1] || t   // AMFI's words first; an overseas fund holds foreign shares, or bonds
    if (!type) return { type: 'Other', sub: any[0], known: false }
    if (type === 'Gold & silver') return { type, sub: /^(Gold|Silver)$/.test(any[0]) ? any[0] : metalOf(held), known: true }
    if (type === 'Equity' && t && held.abroad > held.equity / 2) return { type, sub: 'Overseas', known: true }
    return { type, sub: any[0], known: true }
  }
  const one = ONE_WORD[group]
  if (one) return { type: one[0], sub: one[1], known: true }
  return t ? { type: t, sub: '', known: true } : { type: 'Other', sub: '', known: false }
}
/** What a fund holds, from its published split (utils/publishedHoldings.js): debt with money market, arbitrage and cash */
export function heldOf(a) {
  const x = a?.source === 'api' ? a.assetAllocation : null
  if (!x) return null
  const n = (v) => Number(v) || 0
  return { equity: n(x.Equity), abroad: (n(x.Equity) * n(a.geoAllocation?.Global)) / 100, debt: n(x.Debt) + n(x.Cash), gold: n(a.gold), silver: n(a.silver) }
}

// ── the index a fund is measured against: AMFI's first benchmark for each category (codes of utils/benchmarks.js) ──
const OVERNIGHT = '119110', GILT10 = '131061', BONDS = '118987', GOLD = '118663', SILVER = '149760', NASDAQ = ['148662', '145552'], SP500 = '148381'
const N50 = '120716', N100 = '147666', N500 = '147625', M150 = '147622', S250 = '147623', LM250 = '149343', MC = '152778'
const MIX = { 'Aggressive Hybrid': 'mix:65', 'Balanced Hybrid': 'mix:50', 'Balanced Advantage': 'mix:50', 'Conservative Hybrid': 'mix:15', 'Equity Savings': 'mix:es', 'Multi Asset': 'mix:ma' }
const BY_SUB = { 'Large Cap': N100, 'Large & Mid Cap': LM250, 'Mid Cap': M150, 'Small Cap': S250, 'Multi Cap': MC }   // every other equity category: the Nifty 500
// an index fund, ETF or fund of funds follows an index: the nearest of these to the one its name states
function followed(name) {
  const n = String(name || '').toLowerCase()
  if (/large[\s-]*mid/.test(n)) return LM250
  if (/multi[\s-]*cap/.test(n)) return MC
  if (/mid[\s-]*small/.test(n)) return N500
  if (/small[\s-]*cap/.test(n)) return S250
  if (/mid[\s-]*cap/.test(n)) return M150
  if (/nifty\s*50\b|sensex|nifty\s*top\s*\d/.test(n)) return N50
  if (/nifty\s*100\b|bse\s*100\b|next\s*50|top\s*100\b/.test(n)) return N100
  return N500
}
/** a hybrid fund of a kind AMFI gives no mix for: its mix is told by what it holds */
export const byHolding = (kind, held) => kind?.type === 'Hybrid' && !MIX[kind.sub] && kind.sub !== 'Arbitrage' && !!held
const nearest = (h) => (h.gold + h.silver >= 7.5 ? 'mix:ma' : h.equity >= 57.5 ? 'mix:65' : h.equity >= 32.5 ? 'mix:50' : 'mix:15')
// Debt funds: the ones that lend for up to about a year against the overnight rate, the others against 10-year government
// bonds. Index funds, ETFs and funds of funds say which in their name.
const LENDS_SHORT = /^(Overnight|Liquid|Money Market|Ultra Short Term|Ultra Short to Short Term|Floating Rate)$/
const SHORT_NAME = /overnight|liquid|\b1d\b|money market|t-?bill|treasury bill|ultra short|low duration|\b(3-6|6-9|9-12) months?\b/i
const shortDebt = (kind, name) => LENDS_SHORT.test(kind.sub) || (/^(Index|ETF|Fund of Funds)$/.test(kind.sub) && SHORT_NAME.test(name || ''))
/** a fund of US shares, by its name: the Nasdaq 100, or the S&P 500 for every other one; null: not one */
function american(name) {
  const n = String(name || '')
  if (/nasdaq|\bUS (specific )?equity passive/i.test(n)) return NASDAQ
  return /s ?& ?p ?500|\bU\.? ?S\.?(?= |$)|\bamerica/i.test(n) ? [SP500] : null
}
// shares from abroad: AMFI's overseas funds, and any other fund that holds more of them than of Indian ones
const abroad = (kind, held) => kind.sub === 'Overseas' || (!!held && held.abroad > held.equity / 2)
/** The indexes for a fund, best first. An index is followed through an index fund, and some of those began only in 2019,
 *  2021 or 2024: for money that went in earlier the Nifty 500 (2019) or the Nifty 50 (2013) stands in, and the screen
 *  names the one used. A hybrid fund's is a mix (MIXES in utils/benchmarks.js): AMFI's for its category, and for the
 *  kinds that can hold anything (a fund of funds, a retirement fund) the one nearest to what it holds (held). Debt,
 *  arbitrage and US funds have a stand-in (standIn says so). []: whyNoIndex says why. */
export function indexesFor(kind, name, held = null) {
  if (kind?.sub === 'Arbitrage') return [OVERNIGHT]
  if (kind?.type === 'Hybrid') return MIX[kind.sub] ? [MIX[kind.sub]] : byHolding(kind, held) ? [nearest(held)] : []
  if (kind?.type === 'Debt') return kind.sub === 'Overseas' ? [] : shortDebt(kind, name) ? [OVERNIGHT] : [GILT10, BONDS]
  if (kind?.type === 'Gold & silver') return [kind.sub === 'Silver' ? SILVER : kind.sub === 'Gold' ? GOLD : 'mix:gs']
  if (kind?.type !== 'Equity') return []
  const us = american(name)
  if (us) return us
  if (abroad(kind, held)) return []
  const c = ['Index', 'ETF', 'Fund of Funds'].includes(kind.sub) ? followed(name) : BY_SUB[kind.sub] || N500
  return [...new Set(c === LM250 || c === MC ? [c, N500, N50] : [c, N50])]
}
/** Why a fund has no index beside it, in words for its page */
export function whyNoIndex(kind, name = '', held = null) {
  if (!kind?.known || indexesFor(kind, name, held).length) return ''
  if (kind.type === 'Debt' ? kind.sub === 'Overseas' : kind.type === 'Equity') return `It holds ${kind.type === 'Debt' ? 'foreign bonds' : 'foreign shares'}, and no index fund in India follows its market.`
  return ''
}
/** The words beside a benchmark that stands in for the fund's own (code: the one used); '' when it is the fund's own */
export function standIn(kind, name, code) {
  if (kind?.sub === 'Arbitrage') return 'No fund follows the Nifty 50 Arbitrage index, so the overnight rate stands in for it.'
  if (kind?.type === 'Debt') return code === OVERNIGHT ? (kind.sub === 'Overnight' ? '' : 'The index of its category is not free, so the overnight rate stands in for it.') : 'The index of its category is not free, so government bonds stand in for it: fund houses show them as the second benchmark of their debt funds.'
  if (code === SP500 && !/s ?& ?p ?500/i.test(name || '')) return 'The S&P 500, the 500 biggest US companies, stands for its market.'
  return ''
}
