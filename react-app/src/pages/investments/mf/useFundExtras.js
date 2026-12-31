// What the Funds list knows about each fund besides its money: its type and sub-type, from AMFI's own category and what
// the fund holds (utils/fundKind.js), and what the same money would have made in its category's index (utils/
// fundVsIndex.js, utils/benchmarks.js). Both come a moment after the page: until then neither is shown.
import { useEffect, useMemo, useState } from 'react'
import { useData } from '../../../context/DataContext'
import { getNavHistories } from '../../../utils/navHistory'
import { useIndexes, benchName, benchWhat } from '../../../utils/benchmarks'
import { kindOf, heldOf, indexesFor, byHolding, whyNoIndex, standIn } from '../../../utils/fundKind'
import { vsIndex, together, rowsOf } from '../../../utils/fundVsIndex'

const key = (code, pid) => `${pid || ''}::${code}`
const NONE = { type: 'Other', sub: '', known: false }
const LATE = 'The funds that follow its benchmark began after your first purchase, so there is no comparison here.'

/** v: useMFView's; returns { kind(code), vs(code, pid?), group(items) }
 *   kind: { type, sub, known, why } (why: in words, when its kind has no index)
 *   vs:   { name, what, xirr, ahead, first, want, from } (fractions) or null: a fund of a kind with no index, too new for
 *         an XIRR, or prices not loaded. first: false when another index stands in for one that began later (want)
 *   group: the funds shown, taken together: { xirr, index }
 *   port:  a portfolio against its funds' own indexes, in vs's shape (for its row), or null */
export function useFundExtras(v, mfTransactions) {
  const { funds, ports } = v
  const { assetAllocations } = useData()
  // AMFI's category and the portfolio come with each fund's published file (also kept in this browser)
  const pub = useMemo(() => new Map((assetAllocations || []).map((a) => [String(a.fundCode), a])), [assetAllocations])
  // a fund without a published category: AMFI's, as its price history gives it
  const ask = funds.filter((f) => !pub.get(f.code)?.category).map((f) => f.code).join(',')
  const [cats, setCats] = useState({})
  useEffect(() => {
    if (!ask) return undefined
    let on = true
    getNavHistories(ask.split(',')).then((m) => {
      if (on) setCats(Object.fromEntries([...m].filter(([, h]) => h.cat).map(([c, h]) => [c, h.cat])))
    }).catch(() => { /* it stays under Other */ })
    return () => { on = false }
  }, [ask])
  const kinds = useMemo(() => new Map(funds.map((f) => {
    const a = pub.get(f.code), held = heldOf(a), k = kindOf(a?.category || cats[f.code], held)
    return [f.code, { ...k, held, near: byHolding(k, held), why: whyNoIndex(k, f.name, held) }]
  })), [funds, pub, cats])
  const chains = useMemo(() => new Map(funds.map((f) => [f.code, indexesFor(kinds.get(f.code), f.name, kinds.get(f.code).held)])), [funds, kinds])
  const bench = useIndexes(useMemo(() => [...new Set([...chains.values()].flat())].sort().join(','), [chains]))
  return useMemo(() => {
    const now = new Date()
    const byFund = {}
    for (const t of mfTransactions || []) (byFund[String(t.fundCode || '')] ||= []).push(t)
    const open = new Set(ports.map((q) => q.id))
    const of = (code, pid) => (byFund[code] || []).filter((t) => (pid ? t.portfolioId === pid : open.has(t.portfolioId)))
    const all = new Map(), late = new Set(), names = new Map(funds.map((f) => [f.code, f.name]))
    const put = (code, pid, own) => {
      const indexes = chains.get(code) || []
      const r = indexes.length ? vsIndex({ txns: of(code, pid), own, indexes, bench, now }) : null
      if (r) all.set(key(code, pid), { ...r, name: benchName(r.code), what: benchWhat(r.code, kinds.get(code)?.near), first: r.code === indexes[0] || benchName(r.code) === benchName(indexes[0]), want: benchName(indexes[0]), note: standIn(kinds.get(code), names.get(code), r.code) })
      else if (own != null && !pid) {   // its prices came, and begin after the first purchase
        const at = rowsOf(of(code))[0]?.t, had = indexes.filter((x) => bench.has(x))
        if (at && had.length && had.every((x) => bench.get(x).times[0] - at > 5 * 86400)) late.add(code)
      }
    }
    if (bench) for (const f of funds) { put(f.code, null, f.xirr); for (const x of f.pos) put(f.code, x.pid, x.xirr) }
    return {
      kind: (code) => { const k = kinds.get(String(code)) || NONE; return late.has(String(code)) ? { ...k, why: LATE } : k },
      vs: (code, pid) => { const r = all.get(key(String(code), pid)); return r?.ahead != null ? r : null },
      // items: [{ code, pid?, value, xirr }]. A fund whose own history is not complete would make the total wrong: then none
      group: (items) => {
        if (!items.length || items.some((x) => x.xirr == null && x.why !== 'too-new')) return { xirr: null, index: null }
        return together(items.map((x) => ({ txns: of(x.code, x.pid), value: x.value, vs: all.get(key(x.code, x.pid)) })), now)
      },
      port: (q) => {
        if (!bench || q.xirr == null || !q.pos.length) return null
        const held = new Set(q.pos.map((x) => x.code)), mine = (mfTransactions || []).filter((t) => t.portfolioId === q.id)
        const g = together([...q.pos.map((x) => ({ txns: of(x.code, q.id), value: x.value, vs: all.get(key(x.code, q.id)) })), { txns: mine.filter((t) => !held.has(String(t.fundCode || ''))), value: 0, vs: null }], now)
        // the portfolio's own XIRR must come out the same from these rows, or the two could not be compared
        if (g.index == null || g.xirr == null || Math.abs(g.xirr - q.xirr) > 0.003) return null
        return { xirr: g.index, ahead: q.xirr - g.index, first: true, name: 'the benchmarks', what: "with each fund's money in its own benchmark (a fund without one, or one you have sold, stays as it is)", who: 'this portfolio' }
      },
    }
  }, [funds, ports, kinds, chains, bench, mfTransactions])
}

// ── words and picks shared by the screens ──
const pct = (x) => `${x < 0 ? '−' : ''}${Math.abs(x * 100).toFixed(1)}%`
/** within 0.05% a year a fund is level with its index (an index fund against its own index): no colour, no arrow */
export const level = (vs) => Math.abs(vs.ahead) < 0.0005
export const aheadText = (vs) => (level(vs) ? 'level' : `${Math.abs(vs.ahead * 100).toFixed(1)}% ${vs.ahead > 0 ? 'ahead' : 'behind'}`)
export const aheadTone = (vs) => (level(vs) ? '' : vs.ahead > 0 ? 'up' : 'down')
export const aheadMark = (vs) => (level(vs) ? '' : vs.ahead > 0 ? '▲ ' : '▼ ')
/** its benchmark's name; short: a mix without its shares (its hover text has them); a portfolio's is each fund's own */
export const vsName = (vs, short) => (!vs.code ? 'Benchmark' : short ? vs.name.replace(/^Nifty 50 (\+.*?) [\d:]+$/, 'Nifty $1') : vs.name)
const later = (vs) => (vs.first ? '' : ` The funds that follow its own benchmark (${vs.want}) began after your first purchase, so ${vs.name} is used.`) + (vs.note ? ` ${vs.note}` : '')
/** a fund against its index in words: on its page, and as the hover text in the lists */
export const sameMoney = (vs, since) => `The same money, on the same dates${since ? ` since ${since}` : ''}, ${vs.what}.${later(vs)}`
export const vsText = (vs) => `${sameMoney(vs)} It made ${pct(vs.xirr)} a year; ${vs.who || 'this fund'} is ${level(vs) ? 'level with it' : aheadText(vs)}.`

/**
 * The kinds of funds picked in the Filter, from the page's address: ?ty=Equity,Hybrid (whole types) and
 * ?st=Equity/Flexi Cap,Equity/Mid Cap (only these sub-types of a type). A kind not held is ignored.
 * @returns { pick: Map(type → Set of its sub-types; empty: all of it), n (how many are picked), keep(item) }
 */
export function pickedKind(items, sp) {
  const held = kindsHeld(items), pick = new Map()
  const list = (k) => String(sp.get(k) || '').split(',').map((x) => x.trim()).filter(Boolean)
  for (const t of list('ty')) if (held.has(t)) pick.set(t, new Set())
  for (const x of list('st')) {
    // an older link has the sub-type alone (?ty=Equity&st=Flexi Cap)
    const at = x.indexOf('/'), sub = x.slice(at + 1), type = at > 0 ? x.slice(0, at) : [...pick.keys()][0]
    if (!held.get(type)?.has(sub)) continue
    if (!pick.has(type)) pick.set(type, new Set())
    pick.get(type).add(sub)
  }
  for (const [t, subs] of pick) if (subs.size && subs.size === held.get(t).size) subs.clear()   // all of its sub-types: the type
  const n = [...pick.values()].reduce((a, subs) => a + (subs.size || 1), 0)
  return { pick, n, keep: (x) => { const subs = pick.get(x.kind?.type); return !pick.size || (!!subs && (!subs.size || subs.has(x.kind.sub))) } }
}
const kindsHeld = (items) => {
  const m = new Map()
  for (const { kind } of items) if (kind?.type) { if (!m.has(kind.type)) m.set(kind.type, new Set()); if (kind.sub) m.get(kind.type).add(kind.sub) }
  return m
}
/** One tap in the filter. A type: all of it, or off again. A sub-type: on or off; when its whole type is on, every sub-type is
 *  ticked, so a tap takes that one out and the others stay (all: the sub-types of the type that are held). */
export function tapKind(pick, type, sub, all = []) {
  const next = new Map([...pick].map(([t, subs]) => [t, new Set(subs)])), had = next.get(type)
  if (!sub) { if (had && !had.size) next.delete(type); else next.set(type, new Set()); return next }
  const subs = had && !had.size ? new Set(all) : had || new Set()
  if (!subs.delete(sub)) subs.add(sub)
  if (subs.size) next.set(type, subs); else next.delete(type)
  return next
}
/** the picked kinds as they are kept in the page's address */
export const kindParams = (pick) => ({ ty: [...pick].filter(([, subs]) => !subs.size).map(([t]) => t).join(',') || null, st: [...pick].flatMap(([t, subs]) => [...subs].map((x) => `${t}/${x}`)).join(',') || null })
