// One filter for every list of investments (funds, stocks, deposits, bonds, transactions), shown in the same panel as Reports
// (ListFilter.jsx). A list says what it can be filtered by, in groups; what is picked is kept in the page's address, so Back, a
// refresh and a link keep it. Plain data in, plain data out. Tests: model.test.js. A group is one of three:
//   { key, title, of(item) → id or [ids], name(id), order? }   ticks: what is ticked is shown, all of it at first (utils/ticks.js)
//   { key, title, one: [[id, label, keep(item)]] }             one of a few, or none
//   { key, title, day(item) → '2026-12-09' }                   from one day to another, both counted: ?key=2026-04-01..2027-03-31
// Both of two groups must be true. An empty pick means everything.
import { NONE, isOn, tagsFor, tapTick } from '../../../utils/ticks'

const text = (v) => { try { return decodeURIComponent(v) } catch { return v } }
const idsOf = (g, x) => [].concat(g.of(x) ?? []).filter((v) => v !== '' && v != null).map(String)

const RANGE = /^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/
/** the picked days of a day group: { from, to } ('' both: all) */
export const daysOf = (l) => { const m = RANGE.exec(l?.[0] || ''); return { from: m?.[1] || '', to: m?.[2] || '' } }

/** everything a group of ticks has in the list, in its order */
export function idsIn(g, items) { const l = [...new Set(items.flatMap((x) => idsOf(g, x)))]; return g.order ? l.sort((a, b) => g.order.indexOf(a) - g.order.indexOf(b)) : l }

/** what is picked, from the address: { [key]: [ids] }. Something the list does not have (sold since, an old link) is ignored */
export function readPicks(groups, items, sp) {
  return Object.fromEntries(groups.map((g) => {
    const l = [...new Set(String(sp.get(g.key) || '').split(',').map(text).filter(Boolean))]
    if (g.day) return [g.key, l.filter((v) => RANGE.test(v)).slice(0, 1)]
    if (g.one) return [g.key, l.filter((v) => g.one.some(([id]) => id === v)).slice(0, 1)]
    if (l.includes(NONE)) return [g.key, [NONE]]
    const has = idsIn(g, items), some = has.filter((v) => l.includes(v)); return [g.key, some.length === has.length ? [] : some]
  }))
}
/** … and back into the address (null takes it out) */
export const param = (l) => (l?.length ? l.map(encodeURIComponent).join(',') : null)

/** item → is it shown? but: a group that is left out (to count what it offers) */
export function keeper(groups, picks, but = '') {
  const tests = groups.filter((g) => g.key !== but && picks[g.key]?.length).map((g) => { if (g.day) { const { from, to } = daysOf(picks[g.key]); return (x) => { const d = g.day(x); return d >= from && d <= to } } if (g.one) return g.one.find(([id]) => id === picks[g.key][0])[2]; const s = new Set(picks[g.key]); return (x) => idsOf(g, x).some((v) => s.has(v)) })
  return (x) => tests.every((t) => t(x))
}

/** one tap: a tick on or off, or one of a few (again: none of them) */
export const tapPick = (g, l = [], id, items = []) => (g.one ? (l.includes(id) ? [] : [id]) : tapTick(l, id, idsIn(g, items)))

/**
 * The groups worth showing, each with what it offers: [{ ...g, rows: [{ id, name, n, on, odd }] }] (odd: one of the few that are in, or left out). n counts the items a tap would show, with the other
 * groups' picks in force (also: and another filter's, the fund types'). A group with one choice for the whole list is left out.
 */
export function offers(groups, items, picks, also = () => true) {
  return groups.map((g) => {
    const on = picks[g.key] || [], pool = items.filter((x) => also(x) && keeper(groups, picks, g.key)(x))
    if (g.day) return on.length || new Set(items.map((x) => g.day(x).slice(0, 7))).size > 1 ? { ...g, rows: [] } : null
    if (g.one) { const rows = g.one.map(([id, name, keep]) => ({ id, name, n: pool.filter(keep).length, on: on.includes(id), all: items.filter(keep).length })); return rows.some((r) => r.on || (r.all > 0 && r.all < items.length)) ? { ...g, rows: rows.filter((r) => r.on || r.all > 0) } : null }
    const n = new Map(), all = idsIn(g, items), odd = new Set((tagsFor(on, all) || []).map((t) => t.id)); for (const x of pool) for (const id of idsOf(g, x)) n.set(id, (n.get(id) || 0) + 1)
    if (all.length < 2) return null
    const at = (id) => (g.order ? g.order.indexOf(id) : 0)
    return { ...g, rows: all.filter((id) => n.get(id) || odd.has(id)).map((id) => ({ id, name: g.name ? g.name(id) : id, n: n.get(id) || 0, on: isOn(on, id), odd: odd.has(id) })).sort((a, b) => at(a.id) - at(b.id) || b.n - a.n || String(a.name).localeCompare(String(b.name))) }
  }).filter(Boolean)
}

// ── the groups the lists share ──
/** the sum is up or down (a profit, or a fund against its benchmark) */
export const upDown = (key, title, [up, down], of, flat = 0) => ({ key, title, one: [['up', up, (x) => of(x) != null && of(x) > flat], ['down', down, (x) => of(x) != null && of(x) < -flat]] })
/** at least so much: 5% or more below its high */
export const atLeast = (key, title, steps, of, label = (v) => `${v}%+`) => ({ key, title, one: steps.map((v) => [String(v), label(v), (x) => of(x) != null && of(x) >= v]) })
/** whose it is. whoOf(item) → [[id, name]] */
export const family = (items, whoOf, mv) => { const names = new Map(items.flatMap(whoOf).filter(([id]) => id)); return { key: 'who', title: 'Family', face: true, of: (x) => whoOf(x).map(([id]) => id), name: (id) => mv(String(names.get(id) || '').trim().split(/\s+/)[0], 'name') || 'Someone' } }
