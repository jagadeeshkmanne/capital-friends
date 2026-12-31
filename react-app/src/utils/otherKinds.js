// Every investment besides mutual funds and stocks belongs to one kind, and each kind has a page of its own
// (/investments/epf, /investments/gold …) with its icon in the row on top of the investment pages. A kind is worked out from
// the investment's type (its category for a type the family typed itself), so nothing new is kept in the sheet.
export const KINDS = [
  { key: 'epf', name: 'EPF', full: 'Employees’ Provident Fund', color: '#34d399', noun: ['account', 'accounts'], types: ['EPF'], put: 'You and your employer put in' },
  { key: 'ppf', name: 'PPF', full: 'Public Provident Fund', color: '#2dd4bf', noun: ['account', 'accounts'], types: ['PPF'], put: 'You put in' },
  { key: 'nps', name: 'NPS', full: 'National Pension System', color: '#60a5fa', noun: ['account', 'accounts'], types: ['NPS'], put: 'You put in' },
  { key: 'deposits', name: 'Deposits', full: 'FD, RD and other deposits', color: '#38bdf8', noun: ['deposit', 'deposits'], types: ['Fixed Deposit', 'Recurring Deposit', 'Sweep-in FD'], put: 'You put in' },
  { key: 'bonds', name: 'Bonds', full: 'Company and government bonds', color: '#818cf8', noun: ['bond', 'bonds'], types: ['Bonds'], put: 'You put in' },
  { key: 'gold', name: 'Gold & silver', full: 'Jewellery, coins, digital and gold bonds', color: '#fbbf24', noun: ['item', 'items'], types: ['Physical Gold', 'Digital Gold', 'Sovereign Gold Bond', 'Physical Silver', 'Digital Silver'], put: 'You paid' },
  { key: 'property', name: 'Real estate', full: 'House, flat, plot or land', color: '#fb923c', noun: ['property', 'properties'], types: ['Real Estate'], put: 'You paid' },
  { key: 'cash', name: 'Cash', full: 'Savings account and cash', color: '#94a3b8', noun: ['account', 'accounts'], types: ['Cash / Savings'], put: 'You put in' },
  { key: 'shares', name: 'Other shares', full: 'ESOP, unlisted and foreign shares', color: '#a78bfa', noun: ['holding', 'holdings'], types: ['ESOP / RSU', 'Unlisted Shares', 'Equity'], put: 'You put in' },
  { key: 'crypto', name: 'Crypto', full: 'Bitcoin and other coins', color: '#f472b6', noun: ['holding', 'holdings'], types: ['Crypto'], put: 'You put in' },
  { key: 'lent', name: 'Money lent', full: 'To family or friends', color: '#a3e635', noun: ['person', 'people'], types: ['Money lent'], put: 'You gave' },
  { key: 'more', name: 'Others', full: 'Anything else', color: '#cbd5e1', noun: ['investment', 'investments'], types: ['Other'], put: 'You put in' },
]
const BY_KEY = Object.fromEntries(KINDS.map((k) => [k.key, k]))
export const kindByKey = (key) => BY_KEY[key] || null
export const kindPath = (key) => `/investments/${key}`
export const KIND_PATHS = KINDS.map((k) => kindPath(k.key))
export const ALL_PATH = '/investments/all'   // every investment together (/investments/other is its old address)
export const at = (path, p) => path === p || path.startsWith(`${p}/`)
/** the pages that carry the row of icons (not the step-by-step import) */
export const hasInvestTabs = (path) => !path.includes('/import') && [ALL_PATH, '/investments/other', '/investments/mutual-funds', '/investments/funds', '/investments/stocks', ...KIND_PATHS].some((p) => at(path, p))

// the first that matches the type wins: gold bonds are gold, a Public Provident Fund is not an EPF
const RULES = [
  ['lent', /^money lent$/i], ['gold', /gold|silver|jewel/i], ['ppf', /\bppf\b|public provident/i], ['epf', /\b(epf|vpf|epfo|gpf|pf)\b|provident fund/i], ['nps', /\bnps\b|pension/i],
  ['deposits', /deposit|\bfd\b|\brd\b|sweep|\b(nsc|kvp|scss|ssy)\b|sukanya|post office|savings certificate|chit/i], ['bonds', /bond|debenture|\bncd\b|g-?sec|treasury|t-?bill/i],
  ['property', /real estate|property|\bland\b|\bplot\b|house|\bflat\b|apartment|villa|\bshop\b/i], ['crypto', /crypto|bitcoin|\bbtc\b|ethereum/i], ['shares', /esop|\brsu\b|unlisted|equity|shares|\bpms\b|\baif\b/i], ['cash', /cash|saving|bank balance/i],
]
const BY_CATEGORY = { gold: 'gold', silver: 'gold', property: 'property', cash: 'cash', equity: 'shares', lent: 'lent' }

/** the kind of one investment: a key of KINDS */
export function kindOf(i) {
  const type = String(i?.investmentType || '').trim()
  const hit = RULES.find(([, re]) => re.test(type))
  return hit ? hit[0] : BY_CATEGORY[String(i?.investmentCategory || '').trim().toLowerCase()] || 'more'
}

/** the kinds the family holds now, in the order above */
export const kindsHeld = (list, held = () => true) => { const s = new Set((list || []).filter(held).map(kindOf)); return KINDS.filter((k) => s.has(k.key)) }
