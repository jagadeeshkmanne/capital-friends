/**
 * What each mutual fund holds, from the open data at
 * https://github.com/jagadeeshkmanne/capital-friends-india-mf-data
 *
 * It reads the published files straight from the browser, so a family never has to type a fund's split in. The files
 * are plain JSON on GitHub Pages: no key, no sign-up, readable from any site. Nothing is written to the family's own
 * sheet - their sheet is for their own figures, and a fund's split is a public fact, the same as a NAV.
 *
 * It is cheap. One small index says which fund houses have published something new; a fund's own file is fetched once
 * and then kept in this browser until that fund house publishes again, which is once a month.
 */

const BASE = 'https://jagadeeshkmanne.github.io/capital-friends-india-mf-data/v1'
const STORE = 'cf.holdings.v2'   // v2: with AMFI's category, gold and silver
const OLD_STORE = 'cf.holdings.v1'
// How long a look at the index is trusted. The index is one small file that says which fund houses have published
// something new, so it is read on just about every load: that way a correction to the data reaches a family on their
// next load instead of a day later, while a fund's own file is still fetched only when its fund house has moved on.
const FRESH = 5 * 60 * 1000

// Arbitrage counts with debt: a stock bought and sold forward at the same time earns a short-term interest return,
// not a stock return.
const round = (v) => Math.round((Number(v) || 0) * 100) / 100
const keep = (o) => {
  const out = {}
  Object.keys(o).forEach((k) => { if (Math.abs(o[k]) > 0.004) out[k] = round(o[k]) })
  return out
}

/**
 * Market cap, in the only buckets India actually has: AMFI's half-yearly list, which every fund house must classify
 * against, has large (top 100 companies), mid (101-250) and small (251 onwards) and nothing else. "Others" is equity
 * that is not on that list - a company that listed after it was drawn up, an unlisted holding, a foreign stock.
 *
 * Giant and Micro, which this app used to ask for, are Morningstar's labels and cannot be worked out from any
 * disclosure a fund house makes, so a family's older rows are folded into the buckets above: Giant is the top of
 * large, Micro the tail of small.
 */
export const CAP_FIELDS = ['Large', 'Mid', 'Small', 'Others']
const CAP_FOLD = {
  Giant: 'Large', 'Giant Cap': 'Large', 'Large Cap': 'Large', Large: 'Large',
  Mid: 'Mid', 'Mid Cap': 'Mid', Midcap: 'Mid',
  Small: 'Small', 'Small Cap': 'Small', Micro: 'Small', 'Micro Cap': 'Small',
  Others: 'Others', Other: 'Others', Unclassified: 'Others',
}

/** Any market cap split - a family's own row or a published one - in the four buckets above. */
export function foldCaps(equityAllocation) {
  if (!equityAllocation) return equityAllocation
  const out = {}
  Object.keys(equityAllocation).forEach((k) => {
    const to = CAP_FOLD[k] || CAP_FOLD[String(k).trim()] || 'Others'
    out[to] = round((out[to] || 0) + (Number(equityAllocation[k]) || 0))
  })
  return keep(out)
}

/** One published fund file -> the shape the app uses everywhere. */
export function splitOf(doc) {
  const s = doc.lookThrough || doc   // a fund of funds: what the funds it holds actually hold
  const a = s.assets, c = s.marketCap
  // The published market cap is a share of the whole fund: an aggressive hybrid with 74% in stocks has cap slices
  // adding up to 74. Every chart here reads a market cap split as a share of the stocks themselves, the way a
  // factsheet's cap table reads, so it is rescaled to add up to 100.
  const capSum = (c.large || 0) + (c.mid || 0) + (c.small || 0) + (c.others || 0)
  const eq = (a.equityIndia || 0) + (a.equityAbroad || 0)
  // A stock AMFI's list does not place in large, mid or small still belongs in the split - a foreign one above all,
  // since the list only covers Indian companies. Without this a fund holding only US stocks would vanish from the
  // market cap chart instead of showing as Others.
  const others = (c.others || 0) + Math.max(0, eq - capSum)
  const capBase = Math.max(capSum, eq)
  const ofCap = (v) => (capBase > 0 ? ((v || 0) / capBase) * 100 : 0)
  // Geography the same way. The published block covers every asset a fund holds, so a plain debt fund is India 100;
  // what the app shows is where the stocks are, which is equity in India against equity abroad.
  const ofEquity = (v) => (eq > 0 ? ((v || 0) / eq) * 100 : 0)
  return {
    fundCode: String(doc.amfiCode),
    fundName: doc.name || '',
    scheme: (doc.scheme && doc.scheme.name) || '',
    fundHouse: (doc.fundHouse && doc.fundHouse.name) || '',
    category: doc.category || '',      // AMFI's own, "Equity Scheme - Flexi Cap Fund" (utils/fundKind.js)
    gold: round(a.gold), silver: round(a.silver),
    month: (doc.scheme && doc.scheme.month) || '',
    lookThrough: !!doc.lookThrough,
    assetAllocation: keep({
      Equity: a.equityIndia + a.equityAbroad,
      Debt: a.debt + a.moneyMarket + a.arbitrage,
      Cash: a.cash,
      'Real Estate': a.reit,
      Commodities: a.gold + a.silver,
      Other: a.other + a.fundUnits,
    }),
    equityAllocation: keep({ Large: ofCap(c.large), Mid: ofCap(c.mid), Small: ofCap(c.small), Others: ofCap(others) }),
    geoAllocation: keep({ India: ofEquity(a.equityIndia), Global: ofEquity(a.equityAbroad) }),
  }
}

function read() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) || '{}')
    return { checkedAt: 0, houses: {}, funds: {}, ...s }
  } catch { return { checkedAt: 0, houses: {}, funds: {} } }
}
function write(state) {
  try { localStorage.removeItem(OLD_STORE); localStorage.setItem(STORE, JSON.stringify(state)) } catch { /* a full or blocked store: this month's figures simply are not kept */ }
}

async function getJson(path, signal) {
  const res = await fetch(BASE + path, { signal })
  if (!res.ok) { const e = new Error('HTTP ' + res.status); e.status = res.status; throw e }
  return res.json()
}

/** Fetches in parallel, a few at a time, and never throws: a fund that cannot be read is simply missing. */
async function getFunds(codes, signal) {
  const out = {}
  for (let i = 0; i < codes.length; i += 12) {
    const part = codes.slice(i, i + 12)
    const got = await Promise.all(part.map((c) =>
      getJson('/latest/funds/' + c + '.json', signal).then((d) => [c, d]).catch((e) => [c, e.status === 404 ? null : undefined])))
    got.forEach(([c, d]) => { if (d !== undefined) out[c] = d })   // undefined = could not be read; try again next time
  }
  return out
}

/** What this browser already has for these funds, at once, without the network: the first screen shows it while the
 *  newest is being checked. null when it has nothing yet. */
export function keptHoldings(fundCodes) {
  const state = read(), byCode = {}
  let month = ''
  ;(fundCodes || []).forEach((c) => { const f = state.funds[c]; if (f && f.d) { byCode[c] = f.d; if (f.d.month > month) month = f.d.month } })
  return Object.keys(byCode).length ? { byCode, notCovered: [], month, checkedAt: state.checkedAt || 0, offline: false } : null
}

/**
 * The published split for each fund code given.
 * Returns { byCode, notCovered, month, checkedAt, offline } - byCode holds only the funds that are covered.
 * Anything already in this browser is returned straight away; the network is only used for what is new or has moved.
 */
export async function loadPublishedHoldings(fundCodes, opt = {}) {
  const codes = [...new Set((fundCodes || []).map((c) => String(c).trim()).filter(Boolean))]
  const state = read()
  const result = { byCode: {}, notCovered: [], month: '', checkedAt: state.checkedAt || 0, offline: false }
  if (!codes.length) return result

  const fresh = !opt.force && state.checkedAt && Date.now() - state.checkedAt < FRESH
  let index = null
  if (!fresh) {
    try { index = await getJson('/index.json', opt.signal) } catch { result.offline = true }
  }
  if (index) {
    state.houses = {}
    ;(index.fundHouses || []).forEach((h) => { state.houses[h.id] = h.v })
    state.checkedAt = Date.now()
    result.checkedAt = state.checkedAt
  }

  // what must be fetched: never seen, or its fund house has published since we last looked
  const ask = codes.filter((c) => {
    const f = state.funds[c]
    if (!f) return true
    if (!f.h) return !!index && f.i !== index.version      // not covered last time: look again when the data moves
    return !!index && state.houses[f.h] !== f.v
  })
  if (ask.length) {
    const docs = await getFunds(ask, opt.signal)
    Object.keys(docs).forEach((c) => {
      const doc = docs[c]
      if (!doc) { state.funds[c] = { h: '', i: (index && index.version) || '' }; return }
      state.funds[c] = { h: doc.fundHouse.id, v: state.houses[doc.fundHouse.id] || '', d: splitOf(doc) }
    })
    write(state)
  } else if (index) write(state)

  codes.forEach((c) => {
    const f = state.funds[c]
    if (f && f.d) { result.byCode[c] = f.d; if (f.d.month > result.month) result.month = f.d.month }
    else result.notCovered.push(c)
  })
  return result
}

/**
 * The published splits and the family's own rows as one list, in the shape the rest of the app already expects.
 *
 * The published one comes first, because it is the fund house's own monthly disclosure of what the scheme actually
 * held, and it keeps itself up to date every month. A row the family typed in is used for a fund the data does not
 * cover, which is the only case where there is anything to type.
 */
export function mergeAllocations(own, published) {
  const byCode = {}
  const pub = (published && published.byCode) || {}
  Object.keys(pub).forEach((code) => {
    const p = pub[code]
    byCode[code] = {
      fundCode: code, fundName: p.fundName, assetAllocation: p.assetAllocation, equityAllocation: p.equityAllocation,
      geoAllocation: p.geoAllocation, updatedAt: null, source: 'api', asOf: p.month, scheme: p.scheme,
      fundHouse: p.fundHouse, lookThrough: p.lookThrough, category: p.category || '', gold: p.gold || 0, silver: p.silver || 0,
    }
  })
  ;(own || []).forEach((a) => {
    if (!a || !a.fundCode) return
    const code = String(a.fundCode)
    if (byCode[code]) return   // the data covers this fund
    byCode[code] = { ...a, equityAllocation: foldCaps(a.equityAllocation), source: 'manual' }
  })
  return Object.keys(byCode).map((c) => byCode[c])
}

/** How many of a family's own rows the published data has taken over. */
export function supersededCount(own, published) {
  const pub = (published && published.byCode) || {}
  return (own || []).filter((a) => a && a.fundCode && pub[String(a.fundCode)]).length
}

/** Forgets everything kept in this browser, so the next load fetches again. */
export function clearPublishedCache() {
  try { localStorage.removeItem(STORE) } catch { /* nothing to clear */ }
}

export const PUBLISHED_SOURCE = {
  name: 'Capital Friends open mutual fund data',
  site: 'https://jagadeeshkmanne.github.io/capital-friends-india-mf-data/',
  base: BASE,
}
