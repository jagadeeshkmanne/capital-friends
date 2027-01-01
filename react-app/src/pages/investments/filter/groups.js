// What each list can be filtered by (the groups of model.js): funds, stocks, and the other investments.
import { profitOf } from '../mf/model'
import { atLeast, family, upDown } from './model'

const LEVEL = 0.0005   // within 0.05% a year a fund is level with its index (../mf/useFundExtras.js)
const profit = (title = 'Profit') => upDown('pr', title, ['In profit', 'In loss'], (x) => profitOf(x).tot, 0.5)
const ahead = (title) => upDown('ah', title, ['Ahead of it', 'Behind it'], (x) => x.vs?.ahead, LEVEL)
const first = (q) => [q?.p?.ownerId || q?.owner || '', q?.owner || '']

/** funds over every portfolio, or those of one (q). pos: a fund's rows in each portfolio */
export function fundGroups(v, items, { q = null, dn = (t) => t, mv = (t) => t } = {}) {
  const rows = (x) => x.pos || [x], port = { key: 'po', title: 'Portfolio', of: (x) => rows(x).map((y) => y.pid), name: (id) => dn(v.portBy(id)?.name || '') }
  return [
    ...(q ? [] : [port, family(items, (x) => rows(x).map((y) => first(v.portBy(y.pid))), mv)]),
    { key: 'fh', title: 'Fund house', of: (x) => x.house, name: (id) => id.replace(/\s+(mutual fund|mf)$/i, '') },
    atLeast('bh', 'Below its highest price', [5, 10, 20], (x) => x.below), ahead('Against its benchmark'), profit(),
    { key: 'si', title: 'SIP', one: [['on', 'Running', (x) => rows(x).some((y) => y.sip?.running)], ['no', 'None', (x) => !rows(x).some((y) => y.sip?.running)]], say: 'SIP: ' },
    { key: 'pl', title: 'Plan', one: [['direct', 'Direct', (x) => !/regular/i.test(x.tag)], ['regular', 'Regular', (x) => /regular/i.test(x.tag)]] },
    ...(q?.tsum ? [{ key: 'tg', title: 'Target', one: [['off', 'Off target', (x) => x.isOff], ['in', 'On target', (x) => !x.isOff]] }] : []),
  ].map((g) => (g.key === 'bh' ? { ...g, say: 'Below high: ' } : g.key === 'ah' ? { ...g, say: 'Benchmark: ' } : g))
}

const SIZES = { Large: 'Large cap', Mid: 'Mid cap', Small: 'Small cap', Others: 'Not classified' }
/** sizeOf(name): Large, Mid, Small or Others, or null while it is not loaded */
export function stockGroups(v, items, { q = null, mv = (t) => t, sizeOf = null } = {}) {
  const rows = (x) => x.pos || [x]
  return [
    ...(q ? [] : [{ key: 'po', title: 'Portfolio', of: (x) => rows(x).map((y) => y.pid), name: (id) => v.portBy(id)?.name || '' }, family(items, (x) => rows(x).map((y) => first(v.portBy(y.pid))), mv)]),
    ...(sizeOf ? [{ key: 'cs', title: 'Company size', of: (x) => sizeOf(x.name), name: (id) => SIZES[id] || id, order: Object.keys(SIZES) }] : []),
    { key: 'se', title: 'Sector', of: (x) => x.sector },
    { ...atLeast('bh', 'Below its all-time high', [10, 20, 40], (x) => x.below), say: 'Below high: ' }, { ...ahead('Against the Nifty 500'), say: 'Nifty 500: ' }, profit(),
  ]
}

/** deposits, bonds, gold, real estate and the rest, each with the groups that say something about it. r: a row of ../others/model.js */
export function otherGroups(kind, rows, { mv = (t) => t } = {}) {
  const due = { key: 'ma', title: 'Matures', one: [['3m', 'In 3 months', (r) => r.days != null && r.days >= 0 && r.days <= 92], ['1y', 'In a year', (r) => r.days != null && r.days >= 0 && r.days <= 366], ['late', 'After a year', (r) => r.days > 366], ['past', 'Matured', (r) => r.days != null && r.days < 0]], say: 'Matures: ' }
  const interest = { ...atLeast('rt', 'Interest a year', [7, 8, 9, 10], (r) => r.rate || null), say: 'Interest ' }
  return [
    family(rows, (r) => [[r.who, r.whoName]], mv), { key: 'kt', title: 'Type', of: (r) => r.type },
    ...(['deposits', 'bonds', 'more'].includes(kind) ? [due, interest] : []),
    ...(kind === 'bonds' ? [{ key: 'py', title: 'Pays interest', of: (r) => r.payout }] : []),
    upDown('pr', 'Profit', ['In profit', 'In loss'], (r) => (r.noCost ? null : r.profit), 0.5),
    { key: 'ol', title: 'Its value', one: [['old', 'Not updated lately', (r) => r.stale]] },
  ]
}

const BIG = [[10000, '₹10,000+'], [50000, '₹50,000+'], [100000, '₹1 lakh+'], [500000, '₹5 lakh+']]
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
/**
 * transactions of funds or stocks. x: { d: its Date, a: its amount, pid }. kinds: [[id, label]] with kindOf(x); what: [title, id(x), name(id)] (the fund or
 * the stock), or null on its own page; portBy: names its portfolio and person, or null inside one
 */
export function txnGroups(items, { kinds, kindOf, what = null, portBy = null, dn = (t) => t, mv = (t) => t }) {
  const names = new Map(what ? items.map((x) => [what[1](x), what[2](x)]) : [])
  return [
    { key: 'when', title: 'When', day: (x) => ymd(x.d) },
    { key: 'tt', title: 'Type', of: kindOf, name: (id) => kinds.find(([k]) => k === id)?.[1] || id, order: kinds.map(([k]) => k) },
    ...(portBy ? [{ key: 'po', title: 'Portfolio', of: (x) => x.pid, name: (id) => dn(portBy(id)?.name || 'Closed portfolio') }, family(items, (x) => [first(portBy(x.pid))], mv)] : []),
    ...(what ? [{ key: 'fu', title: what[0], of: what[1], name: (id) => names.get(id) || id }] : []),
    { key: 'am', title: 'Amount', one: BIG.map(([v, label]) => [String(v), label, (x) => x.a >= v]) },
  ]
}
