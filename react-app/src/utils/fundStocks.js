/**
 * The stocks inside each mutual fund, from the same open data as publishedHoldings.js
 * (https://github.com/jagadeeshkmanne/capital-friends-india-mf-data): each fund house's own monthly portfolio.
 *
 * A fund of funds is looked through: its stocks are the stocks of the funds it holds, at their share of it.
 * A hedged position (a stock bought and sold forward at the same time, as arbitrage and balanced advantage funds do)
 * is not a stock bet, so each fund's stocks are scaled to its unhedged equity.
 *
 * Read straight from the browser, like the splits: plain JSON on GitHub Pages, no key. A file is fetched once a visit
 * and the browser's own cache keeps it between visits. Nothing is written to the family's sheet.
 *
 * loadFundStocks(codes) -> {
 *   funds: { [code]: { month, house, look, eq, w: Map(key -> % of the fund's money) } },
 *   info: Map(key -> { name, sector, cap: 'Large' | 'Mid' | 'Small' | 'Foreign' | 'Others' }),
 *   missing: [codes the data does not cover],
 * }
 */
import { PUBLISHED_SOURCE } from './publishedHoldings'

const base = () => (typeof window !== 'undefined' && window.__CF_MFDATA) || PUBLISHED_SOURCE.base
const files = new Map()
function get(path) {
  if (!files.has(path)) {
    files.set(path, fetch(`${base()}/${path}`).then((r) => (r.ok ? r.json() : null)).catch(() => { files.delete(path); return null }))
  }
  return files.get(path)
}

/** "HDFC Bank Ltd." -> "HDFC Bank", "State Bank Of India" -> "State Bank of India" */
export function cleanStock(name) {
  let s = String(name || '').replace(/[£$#*^]+/g, '').replace(/\s+/g, ' ').trim()
  s = s.replace(/[,.]?\s*\b(Ltd|Limited|Inc|Corporation|Corp|Plc|N\.?V|S\.?A|AG)\b\.?$/i, '').replace(/[,.]\s*$/, '').trim()
  return s.replace(/\b(Of|And|The|For|In)\b/g, (w, _x, i) => (i ? w.toLowerCase() : w))
}
const caps = (s) => s === s.toUpperCase() && /[A-Z]{3,}.*\s.*[A-Z]{3,}/.test(s)
const keyOf = (h) => (h.isin && /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(h.isin) ? h.isin : `n:${cleanStock(h.name).toLowerCase()}`)

/** What one scheme holds in stocks, looked through: Map(key -> % of the scheme). ctx: { info, memo } for one load. */
function exposure(path, ctx, up = []) {
  if (up.includes(path) || up.length > 3) return Promise.resolve(null)   // a loop, or too deep
  if (!ctx.memo.has(path)) ctx.memo.set(path, (async () => {
    const s = await get(path)
    if (!s || !Array.isArray(s.holdings)) return null
    const w = new Map()
    const add = (k, v) => w.set(k, (w.get(k) || 0) + v)
    const a = s.assets || {}
    for (const [kind, foreign, allowed] of [['Equity', false, a.equityIndia], ['Foreign Equity', true, a.equityAbroad]]) {
      const hs = s.holdings.filter((h) => h.asset === kind && h.weight > 0)
      const sum = hs.reduce((t, h) => t + h.weight, 0)
      const k = sum > 0 ? Math.min(1, (allowed ?? sum) / sum) : 0   // the hedged part is taken out
      if (!(k > 0)) continue
      hs.forEach((h) => {
        const key = keyOf(h)
        const had = ctx.info.get(key), nm = cleanStock(h.name)
        if (!had) ctx.info.set(key, { name: nm, sector: h.industry && h.industry !== 'N.A.' ? h.industry : '', foreign })
        else if (caps(had.name) && !caps(nm)) had.name = nm   // some fund houses write names in capitals; keep a proper one
        add(key, h.weight * k)
      })
    }
    const subs = ((s.lookThrough && s.lookThrough.funds) || []).filter((f) => f.scheme && f.weight > 0)
    const got = await Promise.all(subs.map((f) => exposure(`latest/${f.scheme}.json`, ctx, [...up, path]).then((x) => [f, x])))
    got.forEach(([f, x]) => { if (x) x.forEach((v, key) => add(key, (v * f.weight) / 100)) })
    return w
  })())
  return ctx.memo.get(path)
}

let capList = null
async function master() {
  if (!capList) capList = get('latest/stocks.json').then((d) => new Map(((d && d.stocks) || []).map((x) => [x.isin, x])))
  return capList
}

/** AMFI's size for shares held directly, by the company's name: Map('hdfc bank' -> 'Large') */
export const loadStockCaps = async () => new Map([...(await master()).values()].filter((x) => /^(Large|Mid|Small)$/.test(x.cap)).map((x) => [cleanStock(x.name).toLowerCase(), x.cap]))

export async function loadFundStocks(codes) {
  const info = new Map()
  const ctx = { info, memo: new Map() }
  const out = { funds: {}, info, missing: [] }
  const list = [...new Set((codes || []).map(String))]
  const [listed] = await Promise.all([master(), ...list.map(async (code) => {
    const f = await get(`latest/funds/${code}.json`)
    const path = f && f.scheme && f.scheme.path
    const w = path ? await exposure(path, ctx) : null
    if (!w) { out.missing.push(code); return }
    const eq = [...w.values()].reduce((t, v) => t + v, 0)
    out.funds[code] = { month: f.scheme.month || '', house: (f.fundHouse && f.fundHouse.name) || '', look: !!f.lookThrough, eq, w }
  })])
  info.forEach((x, key) => {
    const m = listed && listed.get(key)
    if (m && m.name && !caps(m.name)) x.name = cleanStock(m.name)   // the list's spelling, unless it is in capitals
    x.cap = x.foreign ? 'Foreign' : m && /^(Large|Mid|Small)$/.test(m.cap) ? m.cap : 'Others'
    // the list's industry first: fund houses spell them differently ("Diversified Fmcg"), which would split a sector
    x.sector = (m && m.industry && m.industry !== 'N.A.' && m.industry) || x.sector || (x.foreign ? 'Foreign stocks' : 'Other')
  })
  return out
}
