// The market strip's prices: plain values the master script writes to the public Market_Ticker tab of the master sheet
// every 10 minutes (master-mf-db/MarketTicker.js). The browser reads them straight from the sheet, the way the landing
// page reads the families count, so the family's own script is never called for the strip.
const MASTER_DB_ID = '1pSvGDFTgcCkW6Fk9P2mZ5FSpROVClz7Vu0sW9JnPz9s'   // the public master sheet (also in LandingPage.jsx)
// 'limit 60' keeps the reply a few KB whatever happens: when the Market_Ticker tab is missing, the sheet answers with its
// first tab instead (6,500 stocks, over 1 MB), and no phone should download that for a strip that will not show.
export const MARKET_FEED_URL = `https://docs.google.com/spreadsheets/d/${MASTER_DB_ID}/gviz/tq?tqx=out:json&sheet=Market_Ticker&headers=1&tq=${encodeURIComponent('select A,B,C,D,E,F limit 60')}`

const DAY = 24 * 60 * 60 * 1000
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** The sheet's reply as rows: [{ key, name, type, price, changePct, asOf }]. [] when it is not the Market_Ticker tab. */
export function parseMarketFeed(text) {
  let j = null
  try { const t = String(text || ''); j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)) } catch { return [] }
  const cols = (j?.table?.cols || []).map((c) => String(c?.label || '').trim().toLowerCase())
  const at = (name) => cols.indexOf(name)
  const iKey = at('key'), iName = at('name'), iType = at('type'), iPrice = at('price'), iChange = at('changepct'), iAsOf = at('asof')
  // the sheet answers with its first tab when the named one is missing: only the right headings count
  if ([iKey, iName, iType, iPrice, iChange, iAsOf].some((i) => i < 0)) return []
  return (j.table.rows || []).map((r) => {
    const v = (i) => r?.c?.[i]?.v
    return { key: String(v(iKey) ?? '').trim(), name: String(v(iName) ?? '').trim(), type: String(v(iType) ?? '').trim(), price: num(v(iPrice)), changePct: num(v(iChange)), asOf: num(v(iAsOf)) }
  }).filter((r) => r.key && r.name && r.price > 0 && r.asOf > 0)
}

/** Rows fit to show: none once the feed has stopped (nothing new for a day), and never a row that stopped a day before the rest. */
export function freshRows(rows, now = Date.now()) {
  const list = Array.isArray(rows) ? rows.filter((r) => r && r.price > 0 && r.asOf > 0) : []
  const newest = list.reduce((m, r) => Math.max(m, r.asOf), 0)
  if (!newest || now - newest > DAY) return []
  return list.filter((r) => newest - r.asOf <= DAY)
}

const inr = (n, d) => n.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d })
/** An index as it is quoted (24,812.35); gold and silver in rupees a gram; Bitcoin in lakh. */
export function priceText(r) {
  if (r.type === 'index') return inr(r.price, 2)
  const p = r.price >= 100000 ? `₹${inr(r.price / 100000, 2)} L` : `₹${inr(r.price, r.price >= 1000 ? 0 : 2)}`
  return r.type === 'metal' ? `${p}/g` : p
}

/** What the strip draws for each row. dir: up, down, flat, or '' when there is no change figure yet. */
export function tickerItems(rows) {
  return (rows || []).map((r) => {
    const c = r.changePct
    const dir = c == null ? '' : c >= 0.005 ? 'up' : c <= -0.005 ? 'down' : 'flat'
    return { key: r.key, name: r.name, price: priceText(r), change: c == null ? '' : `${Math.abs(c).toFixed(2)}%`, dir }
  })
}

/** NSE trading hours: Monday to Friday, 9:15 am to 3:30 pm India time (market holidays are not known here). */
export function nseOpen(now = Date.now()) {
  const i = new Date(now + 5.5 * 60 * 60 * 1000)
  const mins = i.getUTCHours() * 60 + i.getUTCMinutes()
  return i.getUTCDay() >= 1 && i.getUTCDay() <= 5 && mins >= 9 * 60 + 15 && mins <= 15 * 60 + 30
}
/** The plain line that travels with the prices, so nobody takes them for live ones. */
export const feedNote = (now = Date.now()) => (nseOpen(now) ? 'Prices delayed about 15 minutes' : 'Indexes at their last close')
