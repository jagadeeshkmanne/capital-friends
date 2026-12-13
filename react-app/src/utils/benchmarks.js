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

// up to date: a NAV in the last 10 days (weekends and holidays have none)
const current = (h) => !!h?.times?.length && Date.now() / 1000 - h.times[h.times.length - 1] < 10 * 86400
/** Each index's daily NAVs, keyed by its first fund's code: that fund's, or the first spare's that came. */
async function loadIndexes() {
  const first = await getNavHistories(BENCH.map((b) => b.code)).catch(() => new Map())
  const out = new Map()
  await Promise.all(BENCH.map(async (b) => {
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
