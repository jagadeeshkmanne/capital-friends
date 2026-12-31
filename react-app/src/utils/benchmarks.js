// The indexes the funds are measured against (Performance, and the row under the summary card), each followed through a
// low-cost index fund's daily NAV (direct plan, growth). Index funds include dividends and their own small costs, as the
// family's funds do, so the comparison is fair; the plain index numbers on the news leave dividends out.
// AMFI codes (direct plan, growth) checked against the fund houses' own lists (capital-friends-india-mf-data).
// Each index has spare index funds (alt), oldest first: when the first one's prices do not come (the price service can
// fail for one fund and not another), the next one is used, so an index is never left empty for that reason.
import { useEffect, useState } from 'react'
import { getNavHistories } from './navHistory'

export const BENCH = [
  // UTI (2013); spares: HDFC, Bandhan, Aditya Birla Sun Life
  { code: '120716', alt: ['119063', '118482', '119648'], name: 'Nifty 50', what: 'the 50 biggest companies' },
  // Motilal Oswal (Sep 2019); spares: Axis, SBI
  { code: '147625', alt: ['152731', '152908'], name: 'Nifty 500', what: 'large, mid and small together' },
  // Motilal Oswal (Sep 2019); spares: Nippon India, Aditya Birla Sun Life
  { code: '147622', alt: ['148726', '148807'], name: 'Midcap 150', what: 'the 150 after the top 100' },
  // Motilal Oswal (Sep 2019); spares: Nippon India, ICICI Prudential
  { code: '147623', alt: ['148519', '149283'], name: 'Smallcap 250', what: 'the 250 after the top 250' },
]
export const DAY = 86400

// ── each fund against its own category's index (Mutual Funds → Funds): AMFI's first benchmark for the category ──
// Loaded only when the family holds such a fund. Codes and plans checked in AMFI's list of funds (4 Dec 2026).
export const MORE = [
  // Axis (Oct 2019); spares: HDFC, Bandhan
  { code: '147666', alt: ['149868', '149832'], name: 'Nifty 100' },
  // Edelweiss (Dec 2021); spares: Zerodha, ICICI Prudential
  { code: '149343', alt: ['152156', '152482'], name: 'LargeMidcap 250' },
  // HDFC (Aug 2024); spare: Navi
  { code: '152778', alt: ['152751'], name: 'Multicap 50:25:25' },
  // what the mixes below hold besides the Nifty 50 (all since Jan 2013). Corporate bonds: HDFC; spares ICICI Prudential, Aditya Birla
  { code: '118987', alt: ['120692', '119533'], name: 'Corporate bonds', what: 'in a corporate bond fund' },
  // short-term debt: HDFC; spares ICICI Prudential, SBI
  { code: '119016', alt: ['120754', '119816'], name: 'short-term debt' },
  // arbitrage: Kotak; spares SBI, ICICI Prudential
  { code: '119771', alt: ['119574', '120364'], name: 'arbitrage' },
  // gold: Nippon India; spares HDFC, SBI
  { code: '118663', alt: ['119132', '119788'], name: 'Gold', what: 'in a gold fund' },
  // Debt, arbitrage, silver and US funds: their own indexes are not free or no index fund follows them, so these stand in.
  // (Only plans without unit splits: an ETF's NAV fell to a tenth or a hundredth on the day of its split.)
  // The overnight rate, money lent for one day at a time: HDFC (since 2013); spares SBI, ICICI Prudential
  { code: '119110', alt: ['119833', '145536'], name: 'Overnight rate', what: 'in an overnight fund, which lends money for one day at a time' },
  // 10-year government bonds, the second benchmark fund houses show for their debt funds: ICICI Prudential (Sep 2014); spares DSP, SBI
  { code: '131061', alt: ['131301', '120137'], name: '10-year govt bonds', what: 'in a fund of 10-year government bonds' },
  // silver: Nippon India (Feb 2022); spares ICICI Prudential, Aditya Birla
  { code: '149760', alt: ['149775', '149780'], name: 'Silver', what: 'in a silver fund' },
  // Nasdaq 100: Kotak (Feb 2021); spare ICICI Prudential. For money that went in earlier: Motilal Oswal (Nov 2018)
  { code: '148662', alt: ['149219'], name: 'Nasdaq 100' },
  { code: '145552', alt: ['145551'], name: 'Nasdaq 100' },
  // S&P 500: Motilal Oswal (Apr 2020), the only one in India
  { code: '148381', alt: [], name: 'S&P 500' },
]
// Hybrid funds are measured against a mix. No fund follows these mixes, and NSE gives their daily values only for a fee,
// so each is put together from the funds above in NSE's own shares, set back to them every month:
//   NIFTY 50 Hybrid Composite Debt 65:35 (aggressive hybrid), 50:50 (balanced hybrid, balanced advantage), 15:85
//   (conservative hybrid), and NIFTY Equity Savings (35% Nifty 50, 30% arbitrage, 35% short-term debt).
// Multi asset: AMFI sets no mix and each fund house uses its own. This is the usual one (HDFC's: 65% Nifty 50, 22.5%
// debt, 10% gold, 2.5% silver).
export const MIXES = {
  'mix:65': { name: 'Nifty 50 + bonds 65:35', what: '65% in a Nifty 50 index fund and 35% in a bond fund', set: 'the mix AMFI sets for this category', parts: [['120716', 65], ['118987', 35]] },
  'mix:50': { name: 'Nifty 50 + bonds 50:50', what: 'half in a Nifty 50 index fund and half in a bond fund', set: 'the mix AMFI sets for this category', parts: [['120716', 50], ['118987', 50]] },
  'mix:15': { name: 'Nifty 50 + bonds 15:85', what: '15% in a Nifty 50 index fund and 85% in a bond fund', set: 'the mix AMFI sets for this category', parts: [['120716', 15], ['118987', 85]] },
  'mix:es': { name: 'Nifty 50 + arbitrage + debt 35:30:35', what: '35% in a Nifty 50 index fund, 30% in an arbitrage fund and 35% in a short-term debt fund', set: 'the mix AMFI sets for this category', parts: [['120716', 35], ['119771', 30], ['119016', 35]] },
  'mix:ma': { name: 'Nifty 50 + bonds + gold 65:25:10', what: '65% in a Nifty 50 index fund, 25% in a bond fund and 10% in gold', set: 'the usual mix (AMFI sets none for this category)', parts: [['120716', 65], ['118987', 25], ['118663', 10]] },
  // a fund that holds both metals
  'mix:gs': { name: 'Gold + silver 50:50', what: 'half in a gold fund and half in a silver fund', set: 'as such funds hold both', parts: [['118663', 50], ['149760', 50]] },
}
/** the name an index goes by, and what the same money would have been put in */
const entry = (id) => MIXES[id] || BENCH.find((b) => b.code === id) || MORE.find((b) => b.code === id)
export const benchName = (id) => entry(id)?.name || ''
export const benchWhat = (id, near = false) => (MIXES[id] ? `${MIXES[id].what}, ${near ? 'the mix closest to what this fund holds' : MIXES[id].set}` : MORE.find((b) => b.code === id)?.what || `in a ${benchName(id)} index fund`)

/** A mix of price histories as one: parts [[history, share], …], back to those shares on the first day of each month.
 *  It has a price on every day any part has one, from the day they all began; null when a part is missing. */
export function mixOf(parts) {
  if (!parts.length || parts.some(([h]) => !h?.times?.length)) return null
  const from = Math.max(...parts.map(([h]) => h.times[0])), to = Math.min(...parts.map(([h]) => h.times[h.times.length - 1]))
  const days = [...new Set(parts.flatMap(([h]) => h.times))].filter((t) => t >= from && t <= to).sort((a, b) => a - b)
  if (!days.length) return null
  const all = parts.reduce((s, [, w]) => s + w, 0), at = parts.map(() => 0)
  const price = (k, t) => { const h = parts[k][0]; while (at[k] + 1 < h.times.length && h.times[at[k] + 1] <= t) at[k]++; return h.navs[at[k]] }
  let units = null, month = -1
  const navs = days.map((t) => {
    const px = parts.map((_, k) => price(k, t))
    const v = units ? units.reduce((s, u, k) => s + u * px[k], 0) : 100
    const m = new Date(t * 1000).getUTCMonth()
    if (m !== month) { units = parts.map(([, w], k) => (v * w) / all / px[k]); month = m }
    return v
  })
  return { times: days, navs }
}

// up to date: a NAV in the last 10 days (weekends and holidays have none)
const current = (h) => !!h?.times?.length && Date.now() / 1000 - h.times[h.times.length - 1] < 10 * 86400
/** Each index's daily NAVs, keyed by its first fund's code: that fund's, or the first spare's that came. */
async function loadIndexes(list = BENCH) {
  const first = await getNavHistories(list.map((b) => b.code)).catch(() => new Map())
  const out = new Map()
  await Promise.all(list.map(async (b) => {
    let h = first.get(b.code)
    if (!current(h)) {
      for (const c of b.alt) {
        const m = await getNavHistories([c]).catch(() => new Map())
        if (current(m.get(c))) { h = { ...m.get(c), via: c }; break }
      }
    }
    if (h?.times?.length) out.set(b.code, h)
  }))
  return out
}

let shared = null   // one load a page visit, shared by every place that shows the indexes
const load = () => { shared = loadIndexes(); return shared }
/** [Map(code -> { times, navs }) or null while loading, again()]: again() loads the ones that did not come, once more. */
export function useBenchHistories() {
  const [map, setMap] = useState(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let on = true
    ;(shared || load()).then((m) => {
      if (on) setMap(m)
      if (m.size < BENCH.length) shared = null   // some did not load: the next page that asks tries again
    })
    return () => { on = false }
  }, [tick])
  return [map, () => { shared = null; setMap(null); setTick((t) => t + 1) }]
}

const more = new Map()   // code -> its history (a promise), one load a page visit
const loadMore = (code) => {
  if (!more.has(code)) more.set(code, loadIndexes(MORE.filter((b) => b.code === code)).then((m) => { if (!m.has(code)) more.delete(code); return m.get(code) || null }))
  return more.get(code)
}
/** The indexes and mixes asked for (their ids, comma-separated), each as one price history: Map(id -> { times, navs }),
 *  null until they have come. One that did not come is left out, and the Nifty 50 or 500 stands in where it can. */
export function useIndexes(ids) {
  const [base] = useBenchHistories()
  const [got, setGot] = useState(null)
  useEffect(() => {
    if (!base) return undefined
    let on = true
    const want = ids.split(',').filter(Boolean)
    const codes = [...new Set(want.flatMap((id) => (MIXES[id] ? MIXES[id].parts.map(([c]) => c) : [id])))].filter((c) => !BENCH.some((b) => b.code === c))
    Promise.all(codes.map((c) => loadMore(c).then((h) => [c, h]))).then((rows) => {
      if (!on) return
      const all = new Map([...base, ...rows.filter(([, h]) => h)])
      for (const id of want) if (MIXES[id]) { const m = mixOf(MIXES[id].parts.map(([c, w]) => [all.get(c), w])); if (m) all.set(id, m) }
      setGot(all)
    })
    return () => { on = false }
  }, [base, ids])
  return got
}

/** The last point on or before day t in a sorted list (timeOf(i) gives the i-th day), or -1. */
export function lastOnOrBefore(n, timeOf, t) {
  let lo = 0, hi = n - 1, best = -1
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (timeOf(mid) <= t) { best = mid; lo = mid + 1 } else hi = mid - 1 }
  return best
}
export const atT = (series, t) => lastOnOrBefore(series.length, (i) => series[i].t, t)
export const hAt = (h, t) => lastOnOrBefore(h.times.length, (i) => h.times[i], t)
/** A change as a rate a year, for two years or more (shorter ones stay as they are). */
export const yearly = (p, yrs) => (yrs >= 1.9 && p != null ? Math.pow(1 + p, 1 / yrs) - 1 : null)

/** The NAV line (series: [{ t, nav }]) and one index over the same dates: from `from` (or the index's first NAV, when its
 *  index fund began later) to `to` (or the index's newest NAV, when it is a day behind). { start, late, yrs, idx, you,
 *  idxYr, youYr } or null. */
export function against(h, series, from, to) {
  if (!h?.times?.length || series.length < 2) return null
  const start = Math.max(from, h.times[0])
  const end = Math.min(to, h.times[h.times.length - 1])
  if (end - start < 5 * DAY) return null
  const i0 = hAt(h, start), i1 = hAt(h, end), s0 = atT(series, start), s1 = atT(series, end)
  if (i0 < 0 || i1 < 0 || s0 < 0 || s1 < 0) return null
  const yrs = (series[s1].t - series[s0].t) / (365.25 * DAY)
  const idx = h.navs[i1] / h.navs[i0] - 1, you = series[s1].nav / series[s0].nav - 1
  return { start, late: start > from + 7 * DAY, yrs, idx, you, idxYr: yearly(idx, yrs), youYr: yearly(you, yrs) }
}
