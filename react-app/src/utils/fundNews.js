// The daily news of the family's funds for a phone notification (gas-webapp/Push.js): how much they rose or fell, and a fund
// that is well below its high. One message for a day of NAVs (Tuesday to Saturday), sent when almost all the money has that
// day's NAV: overseas funds get theirs later, so the 10 am run may wait for the one at 1 pm, and the last one goes with what
// is in. Every fund is compared with the NAV of the last message, so a late one is counted the next time and nothing is lost.
//   holdings: [{ fundCode, fundName, units, currentNav, navDate, belowATHPct, athNav }] of all open portfolios
//   seen: what was told: { day: the NAV day, nav: { code: [day, nav] }, low: { code: the level told }, lowAt: the day of the last such line }
const num = (v) => Number(v) || 0
const DAY = 864e5, LEVELS = [10, 15, 20, 25, 30, 40, 50], IN = 0.9
/** 'yyyy-mm-dd' from that, 'dd/mm/yyyy' or a date; '' when it is none */
export function dayKey(v) {
  if (v instanceof Date) return isNaN(v.getTime()) ? '' : `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`
  const s = String(v || ''), a = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(s), b = /^(\d{4})-(\d{2})-(\d{2})/.exec(s)
  return a ? `${a[3]}-${a[2].padStart(2, '0')}-${a[1].padStart(2, '0')}` : b ? b[0].slice(0, 10) : ''
}
const at = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d) }
const HOUSE = [[/^aditya birla sun life/i, 'ABSL'], [/^icici prudential/i, 'ICICI Pru'], [/^motilal oswal/i, 'Motilal'], [/^nippon india/i, 'Nippon'], [/^mirae asset/i, 'Mirae'], [/^canara robeco/i, 'Canara'], [/^franklin (templeton|india)/i, 'Franklin'], [/^invesco india/i, 'Invesco'],
  [/^baroda bnp paribas/i, 'Baroda BNP'], [/^mahindra manulife/i, 'Mahindra'], [/^whiteoak capital/i, 'WhiteOak'], [/^pgim india/i, 'PGIM'], [/^jm financial/i, 'JM'], [/^lic mf/i, 'LIC MF'], [/^bank of india/i, 'BOI'], [/^parag parikh/i, 'Parag Parikh']]
/** "Motilal Oswal Midcap Fund - Direct Plan - Growth" → "Motilal Midcap" */
export function shortFund(name) {
  let s = String(name || '').replace(/\s*\(.*?(formerly|erstwhile).*?\)/i, '').split(/\s+-\s+|\s*\((?=g\)|growth|direct)/i)[0].replace(/\b(direct|regular)\b.*$/i, '').replace(/\bfund of funds?\b/i, 'FoF').replace(/\bfund\b.*$/i, (m) => (/FoF/i.test(m) ? m.replace(/\bfund\b\s*/i, '') : '')).replace(/\s+/g, ' ').trim()
  for (const [re, to] of HOUSE) if (re.test(s)) { s = s.replace(re, to); break }
  return s.length > 26 ? `${s.slice(0, 25).replace(/\s+\S*$/, '')}…` : s || 'A fund'
}
export const pctText = (v) => `${v < 0 ? '−' : '+'}${Math.abs(v) < 10 ? Math.abs(v).toFixed(1) : Math.round(Math.abs(v))}%`
const level = (below) => LEVELS.filter((l) => below >= l).pop() || 0

/** one line for each fund, whatever the number of portfolios it is in */
function funds(holdings) {
  const m = new Map()
  for (const h of holdings || []) {
    const code = String(h.fundCode || h.schemeCode || ''), nav = num(h.currentNav), units = num(h.units), day = dayKey(h.navDate); if (!code || !(nav > 0) || !(units > 0) || !day) continue
    const o = m.get(code) || { code, name: shortFund(h.fundName), nav, day, units: 0, below: 0 }; o.units += units; if (day > o.day) { o.day = day; o.nav = nav }
    const b = num(h.belowATHPct); if (b > 0 && b < 95) o.below = Math.max(o.below, b); m.set(code, o)
  }
  return [...m.values()]
}

/**
 * last: the last run of the day. what: { day, low } (which of the two are wanted). Returns { msg, seen, why }:
 * msg null or { kind: 'up' | 'down' | 'low', title, body, url, bars: [[name, %]], pct, amount, day }; seen to keep for the next time.
 */
export function fundNews(holdings, seen, { now = new Date(), last = false, what = { day: 1, low: 1 }, rupees = null } = {}) {
  const list = funds(holdings), old = seen && seen.nav ? seen : null, keep = (day, low, lowAt) => ({ day, nav: Object.fromEntries(list.map((f) => [f.code, [f.day, f.nav]])), low, lowAt: lowAt || '' })
  if (!list.length) return { msg: null, seen: old, why: 'no funds' }
  const newest = list.reduce((d, f) => (f.day > d ? f.day : d), ''), today = dayKey(now); if (newest > today) return { msg: null, seen: old, why: 'a date in the future' }
  // the first time there is nothing to compare with; what is already below its high is known, not news
  if (!old) return { msg: null, seen: keep(newest, Object.fromEntries(list.filter((f) => level(f.below)).map((f) => [f.code, level(f.below)])), ''), why: 'first time' }
  if (newest <= old.day) return { msg: null, seen: old, why: 'no new NAV' }
  const value = (l) => l.reduce((s, f) => s + f.units * f.nav, 0), share = value(list.filter((f) => f.day === newest)) / value(list)
  if (share < IN && !last) return { msg: null, seen: old, why: `waiting: ${Math.round(share * 100)}% is in` }

  const moved = list.filter((f) => old.nav[f.code] && f.day > old.nav[f.code][0] && old.nav[f.code][1] > 0).map((f) => { const was = old.nav[f.code][1]; return { ...f, was: f.units * was, by: f.units * (f.nav - was), pct: (f.nav / was - 1) * 100 } }).sort((a, b) => b.pct - a.pct)
  const was = moved.reduce((s, f) => s + f.was, 0), amount = moved.reduce((s, f) => s + f.by, 0), pct = was > 0 ? (amount / was) * 100 : 0

  // below the high: a fund is told once at each level, and again only after it has been back near its high
  const low = {}, passed = []
  for (const f of list) { const told = f.below < 3 ? 0 : num((old.low || {})[f.code]), l = level(f.below); if (l > told) passed.push({ ...f, l }); if (told) low[f.code] = told }
  for (const [c, l] of Object.entries(old.low || {})) if (!list.some((f) => f.code === c)) low[c] = l
  const deep = list.filter((f) => f.below >= LEVELS[0]), since = old.lowAt ? (at(today) - at(old.lowAt)) / DAY : 99, sat = now.getDay() === 6
  let line = '', one = null
  if (what.low && passed.length && since >= 6) { one = passed.length === 1 ? passed[0] : null; line = one ? `${one.name}: ${one.l}% below its high` : `${passed.length} funds are now ${Math.min(...passed.map((f) => f.l))}% or more below their highs`; for (const f of passed) low[f.code] = f.l }
  else if (what.low && sat && deep.length && since >= 6) line = deep.length === 1 ? `${deep[0].name} is ${Math.floor(deep[0].below)}% below its high` : `${deep.length} funds are ${LEVELS[0]}% or more below their highs`
  const next = keep(newest, low, line ? today : old.lowAt)

  const show = what.day && moved.length > 0 && Math.abs(pct) >= 0.05, LOW = { kind: 'low', url: '/investments/mutual-funds?v=below' }
  if (!show) return { msg: line && (!what.day || one || sat) ? { ...LOW, title: line, body: 'Tap to see them in Mutual Funds', bars: [] } : null, seen: next, why: line ? 'below high' : what.day ? 'hardly moved' : 'switched off' }
  const up = pct > 0, best = moved[0], weak = moved[moved.length - 1], gap = [...Array(Math.round((at(newest) - at(old.day)) / DAY) - 1)].filter((_, i) => { const d = new Date(at(old.day).getTime() + (i + 1) * DAY + 36e5).getDay(); return d > 0 && d < 6 }).length
  const size = `${Math.abs(pct) < 10 ? Math.abs(pct).toFixed(1) : Math.round(Math.abs(pct))}%`, title = `Your funds are ${up ? 'up' : 'down'} ${rupees ? `${rupees(Math.abs(amount))} (${size})` : size}${gap > 1 ? ` since ${at(old.day).getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][at(old.day).getMonth()]}` : ''}`
  const mover = moved.length > 1 ? (up ? `Best: ${best.name} ${pctText(best.pct)}` : `Weakest: ${weak.name} ${pctText(weak.pct)}`) : ''
  const bars = moved.length > 1 ? (moved.length <= 4 ? moved : [...moved.slice(0, 2), ...moved.slice(-2)]).map((f) => [f.name, Math.round(f.pct * 10) / 10]) : []
  return { msg: { kind: up ? 'up' : 'down', title, body: [mover, line].filter(Boolean).join('\n'), url: '/investments/mutual-funds', bars, pct, amount, day: newest }, seen: next, why: 'sent' }
}
