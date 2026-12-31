// Daily NAV history per mutual fund (AMFI scheme code), for the NAV, the journey line and the fund charts.
// Source: api.mfapi.in (free, public AMFI NAV history), downloaded by our Apps Script (gas-webapp NavHistory.js): that
// site does not always send the header that lets a web page read it, so the browser refused it ("blocked by CORS") and
// the NAV kept waiting. Google's side has no such limit, and keeps one shared copy of each fund for 6 hours. Only when
// our server cannot answer does the browser try the site itself, as it used to. Kept in this browser's IndexedDB (its
// own small database) and fetched again once a day. Best-effort: on any error yesterday's copy (or nothing) is used.
import { getNavHistoryBatch } from '../services/api'

const DB = 'cf-nav-history', STORE = 'nav', VERSION = 1
let dbp = null
function db() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB, VERSION)
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: 'code' }) }
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => { dbp = null; reject(r.error) }
    })
  }
  return dbp
}
async function idbGet(code) {
  try { const d = await db(); return await new Promise((res) => { const q = d.transaction(STORE).objectStore(STORE).get(code); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null) }) } catch { return null }
}
async function idbPut(rec) {
  try { const d = await db(); d.transaction(STORE, 'readwrite').objectStore(STORE).put(rec) } catch { /* ignore */ }
}
const today = () => new Date().toISOString().slice(0, 10)
const lastWeekday = () => {   // the weekday before today, in India
  const x = new Date(Date.now() + 5.5 * 3600e3); x.setUTCHours(0, 0, 0, 0)
  do { x.setUTCDate(x.getUTCDate() - 1) } while (x.getUTCDay() === 0 || x.getUTCDay() === 6)
  return x.toISOString().slice(0, 10)
}
const lastNavDay = (h) => (h?.times?.length ? new Date(h.times[h.times.length - 1] * 1000).toISOString().slice(0, 10) : '')
const okCode = (code) => /^\d+$/.test(code) && Number(code) < 900000000   // SIF codes: no history on mfapi.in
// a copy from today, unless the page wants the newest NAV (fresh) and the copy misses the last weekday's (at most every 2 hours)
const isFresh = (c, fresh) => !!c && c.day === today() && !(fresh && lastNavDay(c) < lastWeekday() && Date.now() - (c.at || 0) > 2 * 3600e3)

/** The server's short form { t0, dt, n, c } (days since 1970, days between NAVs, NAVs, oldest first; and AMFI's category
 *  for the fund, "Equity Scheme - Flexi Cap Fund") as { times, navs, cat }. */
function fromServer(code, h) {
  if (!h || !Array.isArray(h.n) || !h.n.length || !Array.isArray(h.dt) || h.dt.length !== h.n.length - 1) return null
  const times = new Array(h.n.length)
  let d = Number(h.t0) || 0
  times[0] = d * 86400
  for (let i = 1; i < h.n.length; i++) { d += Number(h.dt[i - 1]) || 0; times[i] = d * 86400 }
  return { code, day: today(), at: Date.now(), times, navs: h.n.map(Number), cat: String(h.c || '') }
}

// a few at a time: the server takes up to 12 funds a call, the site one fund a download
function lanes(n) {
  let busy = 0
  const wait = []
  return async (fn) => {
    if (busy >= n) await new Promise((r) => wait.push(r))
    busy++
    try { return await fn() } finally { busy--; const next = wait.shift(); if (next) next() }
  }
}
const serverLane = lanes(2), siteLane = lanes(4)

/** Straight from the site (only when our server could not answer). The site's quick copy first; when the browser refuses
 *  it ("blocked by CORS": the site's cache sometimes keeps a copy of a fund without the header a web page needs, and
 *  keeps giving that copy for hours), the same list under a dated address, which the site makes afresh. */
function fromSite(code) {
  return siteLane(async () => {
    for (const url of [`https://api.mfapi.in/mf/${code}`, `https://api.mfapi.in/mf/${code}?d=${today()}`]) {
      try {
        const r = await fetch(url)
        if (!r.ok) continue
        const j = await r.json()
        const rows = (j.data || []).map((x) => {
          const [dd, mm, yy] = String(x.date).split('-').map(Number)
          return [Date.UTC(yy, mm - 1, dd) / 1000, parseFloat(x.nav)]
        }).filter((x) => x[0] && x[1] > 0).sort((a, b) => a[0] - b[0])
        if (rows.length) return { code, day: today(), at: Date.now(), times: rows.map((x) => x[0]), navs: rows.map((x) => x[1]), cat: String(j.meta?.scheme_category || '') }
      } catch { /* refused (CORS) or offline */ }
    }
    return null
  })
}

const BATCH = 12
const onTheWay = new Map()   // code -> Promise(history | null): a download already going, shared by every page that asks
function download(codes, fresh) {
  const go = codes.filter((c) => !onTheWay.has(c))
  for (let i = 0; i < go.length; i += BATCH) {
    const chunk = go.slice(i, i + BATCH)
    const answer = serverLane(() => getNavHistoryBatch(chunk, fresh)).catch(() => null)   // null: our server could not answer
    chunk.forEach((c) => {
      const one = answer
        .then(async (res) => fromServer(c, res && res[c]) || (await fromSite(c)))
        .then((rec) => { if (rec?.times?.length) idbPut(rec); return rec?.times?.length ? rec : null })
        .catch(() => null)
        .finally(() => onTheWay.delete(c))
      onTheWay.set(c, one)
    })
  }
  return Promise.all(codes.map((c) => onTheWay.get(c) || Promise.resolve(null)))
}

/** Load many codes: today's copies from this browser, the rest from our server in one or two calls.
 *  Returns Map(code -> { times: [UTC day seconds ascending], navs: [number], cat: AMFI's category or '' }); a fund with nothing at all is left out.
 *  opts.fresh: also fetch again while the copy misses the last weekday's NAV, for pages that act on the newest NAV
 *  (Fund rule, Stock rule): Monday's NAV shows up the next morning instead of a day later. */
export async function getNavHistories(codes, ...more) {
  const opts = more[1] || {}   // (codes, concurrency, opts): the server takes them a dozen at a time, so the old concurrency is not needed
  const list = [...new Set((codes || []).map((c) => String(c || '').trim()))].filter(okCode)
  const out = new Map()
  const cached = new Map()
  const need = []
  await Promise.all(list.map(async (c) => {
    const h = await idbGet(c)
    if (h) cached.set(c, h)
    if (isFresh(h, opts.fresh) || (opts.cachedOnly && h)) out.set(c, h)
    else need.push(c)
  }))
  // cachedOnly: this browser's copies only, even yesterday's, without downloading (to show something at once)
  if (need.length && !opts.cachedOnly) {
    const got = await download(need, !!opts.fresh)
    need.forEach((c, k) => { const h = got[k] || cached.get(c); if (h) out.set(c, h) })   // yesterday's copy is better than nothing
  }
  return out
}

/** One fund: { times, navs } or null. */
export async function getNavHistory(code, opts = {}) {
  const c = String(code || '').trim()
  return (await getNavHistories([c], 1, opts)).get(c) || null
}

/**
 * Value of the holdings on each of the given days (UTC day seconds, ascending).
 * txns: [{ date (ms), fundCode, type: 'BUY'|'SELL', units, price }]
 * Units held come from the transactions; price = that day's NAV (or, if a fund has no NAV
 * history, the last transaction price). Returns { values: [number], missing: [codes] }.
 */
export function valueOnDays(days, txns, navMap) {
  const byCode = new Map()
  ;(txns || []).forEach((t) => {
    const c = String(t.fundCode || '')
    if (!c || !(t.units > 0)) return
    if (!byCode.has(c)) byCode.set(c, [])
    byCode.get(c).push(t)
  })
  const values = days.map(() => 0)
  const missing = []
  byCode.forEach((list, code) => {
    list.sort((a, b) => a.date - b.date)
    const nav = navMap.get(code)
    if (!nav) missing.push(code)
    let ti = 0, units = 0, lastPrice = 0, ni = 0, curNav = 0
    days.forEach((day, k) => {
      const dayEndMs = (day + 86400) * 1000
      while (ti < list.length && list[ti].date < dayEndMs) {
        const t = list[ti++]
        units += t.type === 'SELL' ? -t.units : t.units
        if (t.price > 0) lastPrice = t.price
      }
      if (nav) {
        while (ni < nav.times.length && nav.times[ni] <= day) { curNav = nav.navs[ni]; ni++ }
      }
      const px = curNav || lastPrice
      if (units > 0.0001 && px > 0) values[k] += units * px
    })
  })
  return { values, missing }
}
