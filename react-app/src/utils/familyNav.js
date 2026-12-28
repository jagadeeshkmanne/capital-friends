// The NAV engine: money followed like one fund. The app uses it for the family's mutual funds (Mutual Funds → Insights →
// NAV, hooks/useFundNav.js); the server rows below (stocks, gold, fixed income) are no longer sent and stay empty.
//
// Like a mutual fund's NAV it starts at 10 on the first day. Money put in buys units at that day's NAV and money taken
// out sells units, so a SIP or a withdrawal changes the units, never the NAV: only the market moves it.
//   NAV(t)   = (value(t) − new money(t)) ÷ units(t−1)
//   units(t) = units(t−1) + new money(t) ÷ NAV(t)
// Mutual funds: units from the CAMS transactions × each day's NAV (AMFI's history, utils/navHistory.js); new money is the
// units bought or sold that day × that day's NAV. Stocks and gold: the server keeps one row a day (quantity × price, and
// what came in or went out) from the day it began (gas-webapp FamilyNav.js).
// The server's rows also carry fixed income with complete details (FDs at their rate, EPF/PPF/VPF/Sukanya balance plus
// the interest waiting to be credited). Left out: NPS, property, cash, and anything without the details its value needs.
// A dividend reinvested is not new money: the fund's NAV falls by the dividend that day and the new units make up for it,
// so they add units but no money in.

export const START_NAV = 10
const DAY = 86400

/** A calendar date (Date, ms, 'dd/mm/yyyy', 'yyyy-mm-dd') as UTC midnight seconds, the way AMFI's history counts days. */
export function daySec(d) {
  if (d == null || d === '') return 0
  if (typeof d === 'number') { const x = new Date(d); return Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 1000 }
  if (d instanceof Date) return isNaN(d) ? 0 : Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 1000
  const s = String(d).trim()
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]) / 1000
  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/)
  if (m) return Date.UTC(+m[3], +m[2] - 1, +m[1]) / 1000
  const x = new Date(s)
  return isNaN(x) ? 0 : Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 1000
}
export const todaySec = (now = new Date()) => daySec(now)
const iso = (t) => new Date(t * 1000).toISOString().slice(0, 10)

/** The app's fund transactions, as the NAV needs them: [{ day, code, units (+ bought, − sold), price, money }] by day.
    money: false for a dividend reinvested (units in, but no new money). */
export function fundMoves(mfTransactions) {
  return (mfTransactions || []).map((t) => {
    const units = Number(t.units) || 0
    const out = /^sell|redeem|switch.?out/i.test(String(t.type || ''))
    const reinvest = !out && /dividend|idcw|reinvest/i.test(String(t.transactionType || ''))
    return { day: daySec(t.date), code: String(t.fundCode || '').trim(), units: out ? -units : units, price: Number(t.price) || 0, money: !reinvest }
  }).filter((t) => t.day && t.code && t.units).sort((a, b) => a.day - b.day)
}

/** When one fund was held, from its moves (by day): [[from, to]]; to is the day its units went back to zero, Infinity while held. */
export function heldSpans(list) {
  const out = []
  let units = 0, from = null
  for (let i = 0; i < list.length;) {
    const day = list[i].day
    let du = 0
    while (i < list.length && list[i].day === day) du += list[i++].units
    units += du
    if (Math.abs(units) < 1e-6) units = 0
    if (units > 0 && from == null) from = day
    else if (units <= 0 && from != null) { out.push([from, day]); from = null }
  }
  if (from != null) out.push([from, Infinity])
  return out
}

/** The days the line has: every day a fund held that day has a NAV, a fund was bought or sold, or the server kept a row;
 *  up to today. A fund sold long ago adds no days (its weekend NAVs would only repeat the day before). */
export function dayList(moves, navMap, rows, today = todaySec()) {
  const set = new Set()
  const first = Math.min(moves.length ? moves[0].day : Infinity, ...(rows || []).map((r) => daySec(r.d)).filter(Boolean))
  if (!Number.isFinite(first)) return []
  const byCode = new Map()
  moves.forEach((m) => { if (!byCode.has(m.code)) byCode.set(m.code, []); byCode.get(m.code).push(m) })
  byCode.forEach((list, c) => {
    const h = navMap?.get(c)
    if (!h) return
    const spans = heldSpans(list)
    let si = 0
    h.times.forEach((t) => {
      if (t < first || t > today) return
      while (si < spans.length && spans[si][1] < t) si++
      if (si < spans.length && spans[si][0] <= t) set.add(t)
    })
  })
  moves.forEach((m) => { if (m.day <= today) set.add(m.day) })
  ;(rows || []).forEach((r) => { const t = daySec(r.d); if (t && t <= today) set.add(t) })
  return [...set].sort((a, b) => a - b)
}

/**
 * Mutual funds on each day: value (units × that day's NAV) and new money (units bought or sold that day × that day's NAV).
 * A fund with no NAV yet that day (a new fund, or a gap in AMFI's history) is valued at its last transaction price.
 * priced: the part of that value in funds whose NAV is of that very day (the rest carries an earlier day's NAV).
 * Returns { value: [], flow: [], priced: [], missing: [codes without any NAV history] }.
 */
export function mfOnDays(days, moves, navMap) {
  const value = days.map(() => 0), flow = days.map(() => 0), priced = days.map(() => 0), missing = []
  const byCode = new Map()
  moves.forEach((m) => { if (!byCode.has(m.code)) byCode.set(m.code, []); byCode.get(m.code).push(m) })
  byCode.forEach((list, code) => {
    const h = navMap?.get(code)
    if (!h) missing.push(code)
    let mi = 0, units = 0, last = 0, ni = 0, nav = 0
    days.forEach((day, k) => {
      if (h) while (ni < h.times.length && h.times[ni] <= day) { nav = h.navs[ni]; ni++ }
      let du = 0, dm = 0   // units that came in or went out; dm: only those that were money (not a dividend reinvested)
      while (mi < list.length && list[mi].day <= day) { const m = list[mi++]; du += m.units; if (m.money !== false) dm += m.units; if (m.price > 0) last = m.price }
      const px = nav || last
      if (du) { units += du; if (Math.abs(units) < 1e-6) units = 0; flow[k] += dm * px }
      if (units > 0 && px > 0) {
        value[k] += units * px
        if (nav && ni > 0 && h.times[ni - 1] === day) priced[k] += units * px
      }
    })
  })
  return { value, flow, priced, missing }
}

/** Stocks, gold and fixed income from the server's rows: on a day without a row the last value carries on, with no new money. */
export function rowsOnDays(days, rows) {
  const byDay = new Map()   // one row a day: a later copy of the same day wins
  ;(rows || []).forEach((r) => { const t = daySec(r.d); if (t) byDay.set(t, { t, v: (Number(r.s) || 0) + (Number(r.g) || 0) + (Number(r.f) || 0), f: (Number(r.sf) || 0) + (Number(r.gf) || 0) + (Number(r.ff) || 0) }) })
  const sorted = [...byDay.values()].sort((a, b) => a.t - b.t)
  const value = days.map(() => 0), flow = days.map(() => 0), priced = days.map(() => 0)
  let ri = 0, cur = 0
  days.forEach((day, k) => {
    while (ri < sorted.length && sorted[ri].t <= day) { const r = sorted[ri++]; cur = r.v; flow[k] += r.f }
    value[k] = cur
    if (ri > 0 && sorted[ri - 1].t === day) priced[k] = cur   // a row of that very day
  })
  return { value, flow, priced, first: sorted.length ? sorted[0].t : 0 }
}

/** The NAV line: [{ t, nav, value, units, flow, share }] from each day's value and new money (flow: the money that came in
 *  that day; share: 0 to 1, how much of the value got a new price that day; 1 when priced is not given). */
export function unitize(days, value, flow, priced) {
  const out = []
  let units = 0, nav = START_NAV
  days.forEach((t, k) => {
    const V = value[k], F = flow[k]
    if (units <= 1e-9) {
      if (V > 0) units = V / nav   // the first day (or money back in after everything was sold): units at the NAV it stood at
      else return                  // nothing held yet
    } else {
      const before = V - F         // what yesterday's units are worth at today's prices
      if (before > 0) nav = before / units
      units = Math.max(0, units + F / nav)
    }
    out.push({ t, nav, value: V, units, flow: F, share: !priced ? 1 : V > 0 ? Math.round(Math.min(1, Math.max(0, priced[k] / V)) * 1000) / 1000 : 0 })
  })
  return out
}

/** The point on or before a day (the line's first point when the day is earlier). */
function pointAt(series, t) {
  let lo = 0, hi = series.length - 1, best = -1
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (series[mid].t <= t) { best = mid; lo = mid + 1 } else hi = mid - 1 }
  return best
}

/**
 * The newest day's change: the last day on which most of the money got a new price, against the point before it.
 * A weekend or a holiday with only a liquid fund's NAV is not that day, nor an evening with a few funds' NAVs in: the
 * change shown would be next to nothing. "Most": at least half of what the best day of the last ten had priced (so a
 * family with most of its money in a fund without NAV history still gets its last market day).
 * { t, pct, gain (what the market added or took that day, in rupees), share, from, to } or null.
 */
const DAY_WINDOW = 10 * DAY, DAY_SHARE = 0.5
export function dayChange(series) {
  const n = series?.length || 0
  if (n < 2) return null
  const since = series[n - 1].t - DAY_WINDOW
  const sh = (p) => (p.share == null ? 1 : p.share)
  let top = 0
  for (let k = n - 1; k >= 1 && series[k].t >= since; k--) top = Math.max(top, sh(series[k]))
  let at = n - 1   // nothing priced in those days (only purchases, say): the newest point against the one before
  if (top > 0) for (let k = n - 1; k >= 1 && series[k].t >= since; k--) if (sh(series[k]) >= top * DAY_SHARE) { at = k; break }
  const to = series[at], from = series[at - 1]
  if (!(from.nav > 0)) return null
  return { t: to.t, pct: to.nav / from.nav - 1, gain: from.units * (to.nav - from.nav), share: sh(to), from, to }
}

export const PERIODS = [['1D', 1], ['1W', 7], ['1M', 30], ['3M', 91], ['6M', 182], ['1Y', 365], ['2Y', 730], ['3Y', 1095], ['5Y', 1826], ['All', 0]]

/** Change over each period: { key, from: point, pct, perYear (2 years and more) } or null when the line is shorter. */
export function periodChanges(series) {
  const n = series.length
  if (n < 2) return PERIODS.map(([key]) => ({ key, pct: null }))
  const end = series[n - 1]
  return PERIODS.map(([key, days]) => {
    if (key === '1D') { const d = dayChange(series); return d ? { key, from: d.from, to: d.to, pct: d.pct, perYear: null } : { key, pct: null } }
    let i
    if (key === 'All') i = 0
    else { i = pointAt(series, end.t - days * DAY); if (i < 0 || series[0].t > end.t - days * DAY + 3 * DAY) return { key, pct: null } }
    const from = series[i]
    const pct = from.nav > 0 ? end.nav / from.nav - 1 : null
    const yrs = (end.t - from.t) / (365.25 * DAY)
    return { key, from, to: end, pct, perYear: yrs >= 1.9 && pct != null ? Math.pow(1 + pct, 1 / yrs) - 1 : null }
  })
}

/** Year by year, newest first: { year, open, high, low, close, change, from, to, partial, moneyIn, units, unitsAdded }
    (change from last year's close; moneyIn: what came in less what went out; units: held at the year's end). */
export function yearTable(series) {
  const years = new Map()
  series.forEach((p) => {
    const y = new Date(p.t * 1000).getUTCFullYear()
    const r = years.get(y)
    if (!r) years.set(y, { year: y, open: p.nav, high: p.nav, low: p.nav, close: p.nav, from: p.t, to: p.t, highAt: p.t, lowAt: p.t, moneyIn: p.flow || 0, units: p.units })
    else { r.close = p.nav; r.to = p.t; r.units = p.units; r.moneyIn += p.flow || 0; if (p.nav > r.high) { r.high = p.nav; r.highAt = p.t } if (p.nav < r.low) { r.low = p.nav; r.lowAt = p.t } }
  })
  const list = [...years.values()].sort((a, b) => a.year - b.year)
  list.forEach((r, i) => {
    const base = i ? list[i - 1].close : r.open
    r.change = base > 0 ? r.close / base - 1 : null
    r.unitsAdded = r.units - (i ? list[i - 1].units : 0)
    const start = Date.UTC(r.year, 0, 1) / 1000, end = Date.UTC(r.year, 11, 31) / 1000
    r.partial = (i === 0 && r.from > start + 7 * DAY) || r.to < end - 7 * DAY
  })
  return list.reverse()
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** One year month by month, newest first: { month, label, open, high, low, close, change } (change from last month's close). */
export function monthTable(series, year) {
  const months = new Map()
  let before = null   // the last point before this year: the base for January's change
  series.forEach((p) => {
    const d = new Date(p.t * 1000), y = d.getUTCFullYear()
    if (y < year) { before = p; return }
    if (y > year) return
    const m = d.getUTCMonth(), r = months.get(m)
    if (!r) months.set(m, { month: m, label: MONTHS[m], open: p.nav, high: p.nav, low: p.nav, close: p.nav, from: p.t, to: p.t, moneyIn: p.flow || 0, units: p.units })
    else { r.close = p.nav; r.to = p.t; r.units = p.units; r.moneyIn += p.flow || 0; if (p.nav > r.high) r.high = p.nav; if (p.nav < r.low) r.low = p.nav }
  })
  const list = [...months.values()].sort((a, b) => a.month - b.month)
  list.forEach((r, i) => { const base = i ? list[i - 1].close : before ? before.nav : r.open; r.change = base > 0 ? r.close / base - 1 : null })
  return list.reverse()
}

/** What stands out: the high and how far below it now, the biggest fall, growth since the start, best and worst years. */
export function highlights(series, years = yearTable(series)) {
  if (series.length < 2) return null
  const first = series[0], last = series[series.length - 1]
  let high = first, peak = first, fall = null
  series.forEach((p) => {
    if (p.nav > high.nav) high = p
    if (p.nav > peak.nav) peak = p
    const dd = p.nav / peak.nav - 1
    if (!fall || dd < fall.pct) fall = { pct: dd, peak, bottom: p }
  })
  // when the biggest fall was made good again (the NAV back at that peak)
  if (fall && fall.pct < 0) {
    const back = series.find((p) => p.t > fall.bottom.t && p.nav >= fall.peak.nav)
    fall.recovered = back || null
  } else fall = null
  const yrs = (last.t - first.t) / (365.25 * DAY)
  const full = years.filter((y) => !y.partial && y.change != null)
  const best = full.length ? full.reduce((a, b) => (b.change > a.change ? b : a)) : null
  const worst = full.length ? full.reduce((a, b) => (b.change < a.change ? b : a)) : null
  return {
    high, below: last.nav / high.nav - 1, fall, first, last,
    total: last.nav / first.nav - 1, perYear: yrs >= 1 ? Math.pow(last.nav / first.nav, 1 / yrs) - 1 : null, years: yrs,
    best: full.length >= 2 ? best : null, worst: full.length >= 2 ? worst : null,
  }
}

/**
 * Everything the page and the header need, from the app's data.
 * mfTransactions: the app's fund transactions; navMap: Map(code -> { times, navs }); rows: the server's stocks & gold rows
 * [{ d: 'yyyy-mm-dd', s, sf, g, gf }]. Returns null when there is nothing to follow yet.
 */
export function buildFamilyNav({ mfTransactions, navMap, rows, today = todaySec() }) {
  const moves = fundMoves(mfTransactions)
  const days = dayList(moves, navMap, rows, today)
  if (!days.length) return null
  const mf = mfOnDays(days, moves, navMap)
  const sg = rowsOnDays(days, rows)
  const value = days.map((_, k) => mf.value[k] + sg.value[k])
  const flow = days.map((_, k) => mf.flow[k] + sg.flow[k])
  const series = unitize(days, value, flow, days.map((_, k) => mf.priced[k] + sg.priced[k]))
  if (series.length < 1) return null
  const years = yearTable(series)
  return {
    series, years, changes: periodChanges(series), highlights: highlights(series, years),
    last: series[series.length - 1], prev: series.length > 1 ? series[series.length - 2] : null, day: dayChange(series),
    start: series[0].t, othersFrom: sg.first || 0, missing: mf.missing, asOf: iso(series[series.length - 1].t),
  }
}
