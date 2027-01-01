// The family's reports (/reports). One set of rows for the page, the PDF and the Excel file, so all three always say the
// same thing. Plain data in, plain data out: the values are the ones Home and the investment pages show.
import { KINDS } from './otherKinds'
import { loanLabel } from './moneyLent'
import { CLASSES, classesOf } from './assetClasses'
import { coversOf, coversPerson, dueOf, endOf, paidUp } from './insurance'

const num = (v) => Number(v) || 0
const sum = (xs, f) => xs.reduce((s, x) => s + num(f(x)), 0)
export const CATS = [{ key: 'mf', name: 'Mutual funds', color: '#9b8cf8' }, { key: 'stocks', name: 'Stocks', color: '#f472b6' }, ...KINDS.map((k) => (k.key === 'crypto' ? { ...k, color: '#e879f9' } : k))]
const NONE = ''   // money that no family member is named for
const by = (rows, f = (r) => r.value) => { const o = {}; for (const r of rows) o[r.who] = (o[r.who] || 0) + num(f(r)); return o }
/** a yearly rate for several, by how much money is in each; null when one of them has none */
const blend = (rows) => { const v = sum(rows, (r) => r.value); return rows.length && v > 0 && rows.every((r) => r.xirr != null) ? sum(rows, (r) => r.xirr * r.value) / v : null }

/**
 * members: the active ones, in the family's order; pick: the ids asked for (null: everyone).
 * mf, stocks: what Mutual Funds and Stocks work out (useMFView, buildStocks) for these people's portfolios; others: buildOthers.
 * src: only these investments (see picked): the loans are then left out, a net worth of some investments is none.
 * sub: { 'k:gold': [types], loan, lender, cover (policy types), insurer }, only these. capSplits: fund code -> { Large, Mid, Small, Others } of its
 * stocks; capOf(company name): its size.
 * sub.capIn: the market cap of funds only, or of shares only. Returns { people, holdings, cats, persons, statement, ports, classes, classEach, caps, capEach,
 * loans, policies, total, picks }: ports, classEach, capEach are the same figures for each portfolio, each fund and type, each fund and
 * share (classPorts, capPorts: by portfolio and type); picks is what those parts can be narrowed by ({ cls, size, capIn }: [{ id, name, value }])
 */
export function buildReport({ members = [], pick = null, mf, closed = [], stocks, others = [], loans = [], policies = [], splits = {}, capSplits = {}, capOf = () => 'Others', src = {}, sub = {}, now = new Date() }) {
  const known = new Set(members.map((m) => m.memberId)), who = (id) => (known.has(id) ? id : NONE), want = (id) => !pick || pick.includes(id)
  const ports = (mf?.ports || []).filter((q) => want(who(q.p.ownerId))), sports = (stocks?.ports || []).filter((q) => want(who(q.p.ownerId)) && q.pos.length), oth = others.filter((r) => want(who(r.who)) && picked(src, r.kind, r.id) && (!sub[`k:${r.kind}`] || sub[`k:${r.kind}`].includes(r.type)))
  const gone = closed.filter((p) => want(who(p.ownerId)) && Math.abs(num(p.realizedPL)) >= 1)
  const row = (o) => ({ cost: o.invested, real: 0, unr: num(o.value) - num(o.cost ?? o.invested), profit: num(o.value) - num(o.invested), xirr: null, cagr: null, vs: null, ...o })
  const holdings = [
    ...ports.flatMap((q) => q.pos.map((x) => row({ id: `mf:${x.key}`, pid: q.id, cat: 'mf', name: x.base, tag: x.tag, sub: q.name, who: who(q.p.ownerId), value: x.value, invested: x.moneyIn, cost: x.cost, unr: x.value - x.cost, real: x.realised, xirr: x.xirr, cagr: x.cagr, vs: x.vs || null, units: x.units, price: x.nav, code: x.code }))),
    ...sports.flatMap((q) => q.pos.map((x) => row({ id: `st:${x.key}`, pid: q.id, cat: 'stocks', name: x.name, tag: '', sub: q.name, who: who(q.p.ownerId), value: x.value, invested: x.cost, cost: x.cost, real: x.realised, xirr: x.xirr, cagr: x.cagr, vs: x.vs || null, units: x.units, price: x.price, code: x.code }))),
    ...oth.map((r) => row({ id: `o:${r.id}`, cat: r.kind, name: r.name, tag: r.type !== r.name ? r.type : '', sub: '', who: who(r.who), value: r.value, invested: r.invested, xirr: r.xirr ?? (r.dep?.t?.rate ? r.dep.t.rate / 100 : r.rate ? r.rate / 100 : null), noCost: r.noCost, matures: r.matures || null })),
  ].sort((a, b) => b.value - a.value)
  // profit already booked: funds sold inside a portfolio that is still open, and portfolios where everything is sold
  const booked = [...ports.map((q) => ({ id: `sold:${q.id}`, pid: q.id, cat: 'mf', name: 'Sold earlier', sub: q.name, who: who(q.p.ownerId), value: 0, invested: q.moneyIn - sum(q.pos, (x) => x.moneyIn) })).filter((x) => Math.abs(x.invested) >= 1).map((x) => ({ ...x, profit: -x.invested, real: -x.invested, sold: true })),
    ...gone.map((p) => ({ id: `closed:${p.portfolioId}`, cat: 'mf', name: 'Closed portfolio', sub: p.portfolioName, who: who(p.ownerId), value: 0, invested: 0, profit: num(p.realizedPL), real: num(p.realizedPL), sold: true }))]
  const all = [...holdings, ...booked], assets = sum(holdings, (r) => r.value)
  const totals = (rows) => { const invested = sum(rows, (r) => r.invested), value = sum(rows, (r) => r.value), profit = sum(rows, (r) => r.profit); return { invested, value, profit, pct: invested > 0 ? (profit / invested) * 100 : null, unr: sum(rows.filter((r) => !r.sold), (r) => r.unr), real: sum(rows, (r) => r.real), share: assets > 0 ? (value / assets) * 100 : 0, n: rows.filter((r) => !r.sold).length } }
  const cats = CATS.map((c) => { const rows = all.filter((r) => r.cat === c.key); return { ...c, rows, ...totals(rows), noCost: rows.every((r) => r.noCost),
    xirr: c.key === 'mf' ? mf?.tot?.xirr ?? null : c.key === 'stocks' ? stocks?.tot?.xirr ?? null : blend(rows), cagr: c.key === 'mf' ? mf?.tot?.cagr ?? null : c.key === 'stocks' ? stocks?.tot?.cagr ?? null : null } }).filter((c) => c.rows.length)

  // each portfolio of funds and of stocks: how it has done, with what was sold inside it
  const portRows = [...ports.map((q) => ['mf', q]), ...sports.map((q) => ['stocks', q])].map(([cat, q]) => ({ id: q.id, cat, name: q.name, who: who(q.p.ownerId), ...totals(all.filter((r) => r.pid === q.id)), xirr: q.xirr ?? null, vs: q.vs?.xirr ?? null })).sort((a, b) => b.value - a.value)

  // what is owed
  const some = Object.keys(src).length > 0
  const debts = loans.filter((l) => l.status === 'Active' && num(l.outstandingBalance) > 0 && want(who(l.familyMemberId)) && (!sub.loan || sub.loan.includes(loanLabel(l))) && (!sub.lender || sub.lender.includes(l.lenderName || 'Other'))).map((l) => ({ id: l.liabilityId, l, name: loanLabel(l), sub: l.lenderName || '', who: who(l.familyMemberId), value: num(l.outstandingBalance), emi: num(l.emiAmount), rate: num(l.interestRate) })).sort((a, b) => b.value - a.value)
  const owed = some ? 0 : sum(debts, (d) => d.value)

  // the columns: the people asked for, or everyone who has something
  const has = new Set([...holdings, ...(some ? [] : debts)].map((r) => r.who)), names = members.map((m) => ({ id: m.memberId, name: m.memberName || '', first: String(m.memberName || '').trim().split(/\s+/)[0] || 'Member' }))
  const people = [...names.filter((m) => (pick ? pick.includes(m.id) : has.has(m.id))), ...(has.has(NONE) ? [{ id: NONE, name: 'No name given', first: 'No name' }] : [])]

  // the statement: a line for each type, its value for each person, and what is inside it
  const inside = { mf: ports.map((q) => ({ name: q.name, sub: q.platform, who: who(q.p.ownerId), value: q.value })), stocks: sports.map((q) => ({ name: q.name, sub: q.platform, who: who(q.p.ownerId), value: q.value })) }
  const line = (key, name, color, rows) => ({ key, name, color, by: by(rows), total: sum(rows, (r) => r.value), items: [...rows].filter((r) => r.value > 0).sort((a, b) => b.value - a.value) })
  const assetLines = cats.filter((c) => c.value > 0).map((c) => line(c.key, c.name, c.color, inside[c.key] || holdings.filter((r) => r.cat === c.key).map((r) => ({ name: r.name, sub: r.tag, who: r.who, value: r.value }))))
  const loanLines = some ? [] : [...new Set(debts.map((d) => d.name))].map((n) => line(`loan:${n}`, n, '#fb7185', debts.filter((d) => d.name === n).map((d) => ({ name: d.sub || n, sub: d.rate ? `${d.rate}%` : '', who: d.who, value: d.value }))))
  const a = by(holdings), o = some ? {} : by(debts), net = Object.fromEntries(people.map((p) => [p.id, num(a[p.id]) - num(o[p.id])]))
  const statement = { assets: assetLines, loans: loanLines, totals: { assets: { by: a, total: assets }, loans: { by: o, total: owed }, net: { by: net, total: assets - owed } } }

  // each person's money by category, and by what it is in
  const persons = people.map((p) => { const rows = all.filter((r) => r.who === p.id); return { ...p, rows, ...totals(rows), net: net[p.id] } }).filter((p) => p.rows.length)
  const split = (id) => classesOf({ funds: ports.filter((q) => id == null || who(q.p.ownerId) === id).flatMap((q) => q.pos.map((x) => x.h)), stocks: sum(sports.filter((q) => id == null || who(q.p.ownerId) === id), (q) => q.value), others: oth.filter((r) => id == null || who(r.who) === id).map((r) => ({ ...r.i, currentValue: r.value })), splits })
  const cls = split(null), each = Object.fromEntries(people.map((p) => [p.id, split(p.id)]))
  const classes = CLASSES.filter((c) => cls[c] > 0.5).map((c) => ({ name: c, value: cls[c], pct: assets > 0 ? (cls[c] / assets) * 100 : 0, by: Object.fromEntries(people.map((p) => [p.id, each[p.id][c]])) })).sort((x, y) => y.value - x.value)

  // one line for each fund, share and type of investment, from lines of each holding: { key, cat, name, n, total, by: { Equity: …, Debt: … } }
  const merge = (l) => { const m = new Map(); for (const x of l) { const key = `${x.cat}:${x.id}`, o = m.get(key) || { key, cat: x.cat, name: x.name, n: 0, total: 0, by: {} }; o.n++; for (const [c, v] of Object.entries(x.by)) if (v > 0) { o.by[c] = (o.by[c] || 0) + v; o.total += v } m.set(key, o) } return [...m.values()].filter((o) => o.total > 0.5).sort((a, b) => b.total - a.total) }
  const types = oth.map((r) => ({ cat: r.kind, id: '', name: CATS.find((c) => c.key === r.kind)?.name || r.name, by: classesOf({ others: [{ ...r.i, currentValue: r.value }] }) }))
  const both = new Set(ports.map((q) => q.name).filter((n) => sports.some((q) => q.name === n))), named = (q, cat) => (both.has(q.name) ? `${q.name} · ${cat === 'mf' ? 'Funds' : 'Stocks'}` : q.name)
  const classEach = merge([...ports.flatMap((q) => q.pos.map((x) => ({ cat: 'mf', id: x.code, name: x.base, by: classesOf({ funds: [x.h], splits }) }))), ...sports.map((q) => ({ cat: 'stocks', id: '', name: 'Stocks', by: { Equity: q.value } })), ...types])
  const classPorts = merge([...ports.map((q) => ({ cat: 'mf', id: q.id, name: named(q, 'mf'), by: classesOf({ funds: q.pos.map((x) => x.h), splits }) })), ...sports.map((q) => ({ cat: 'stocks', id: q.id, name: named(q, 'stocks'), by: { Equity: q.value } })), ...types])

  // large, mid and small: the stocks inside each fund, and the shares held directly
  const SIZES = ['Large', 'Mid', 'Small', 'Others'], sizeOf = (c) => (SIZES.includes(c) ? c : 'Others')
  const sized = [...ports.flatMap((q) => q.pos.map((x) => {
    const eq = classesOf({ funds: [x.h], splits }).Equity, cs = capSplits[x.code], t = cs ? sum(Object.values(cs), (v) => v) : 0, by = {}
    if (eq > 0) { if (t > 0) for (const [c, v] of Object.entries(cs)) by[sizeOf(c)] = (by[sizeOf(c)] || 0) + (eq * num(v)) / t; else by.Others = eq }
    return { cat: 'mf', id: x.code, name: x.base, who: who(q.p.ownerId), pid: q.id, port: named(q, 'mf'), by }
  })), ...sports.flatMap((q) => q.pos.map((x) => ({ cat: 'stocks', id: x.code, name: x.name, who: who(q.p.ownerId), pid: q.id, port: named(q, 'stocks'), by: { [sizeOf(capOf(x.name))]: x.value } })))]
  const inCap = sized.filter((x) => !sub.capIn || sub.capIn.includes(x.cat)), caps = Object.fromEntries(SIZES.map((c) => [c, {}]))
  for (const x of inCap) for (const [c, v] of Object.entries(x.by)) { const o = caps[c]; for (const k of [x.who, `:${x.cat}`, 'all']) o[k] = (o[k] || 0) + v }
  const allOf = (l, c) => sum(l, (x) => x.by[c]), SAY = { Large: 'Large cap', Mid: 'Mid cap', Small: 'Small cap', Others: 'Not classified' }, held = (l) => l.filter((x) => x.value > 0.5)
  const picks = { cls: classes.map((c) => ({ id: c.name, name: c.name === 'Real Estate' ? 'Real estate' : c.name, value: c.value })), size: held(SIZES.map((c) => ({ id: c, name: SAY[c], value: allOf(inCap, c) }))),
    capIn: held([['mf', 'Mutual funds'], ['stocks', 'Stocks']].map(([id, name]) => ({ id, name, value: sum(sized.filter((x) => x.cat === id), (x) => sum(Object.values(x.by), (v) => v)) }))) }
  const eqAll = sum(Object.values(caps), (o) => o.all), capRows = Object.entries(caps).filter(([, o]) => o.all > 0.5).map(([name, o]) => ({ name, value: o.all, pct: (o.all / eqAll) * 100, by: o }))
  const cover = policies.filter((p) => (p.status || 'Active') === 'Active' && (!pick || pick.some((id) => coversPerson(p, id))) && (!sub.cover || sub.cover.includes(p.policyType || 'Policy')) && (!sub.insurer || sub.insurer.includes(p.company || 'Other'))).map((p) => { const due = dueOf(p, now), end = endOf(p, now); return { id: p.policyId, p, type: p.policyType || 'Policy', name: p.policyName || '', company: p.company || '', covers: coversOf(p).map(who), cover: num(p.sumAssured), premium: num(p.premium), every: p.premiumFrequency || '', due: due?.date || null, late: !!due?.late, end: end?.date || null, paidUp: paidUp(p, now) } })
  return { people, holdings, booked, cats, persons, statement, ports: portRows, classes, classEach, classPorts, caps: capRows, capEach: merge(inCap), capPorts: merge(inCap.map((x) => ({ ...x, id: x.pid, name: x.port }))), picks, some, loans: debts, policies: cover, total: { ...totals(all), assets, owed, net: assets - owed, emi: sum(debts, (d) => d.emi) }, everyone: !pick, now }
}

/**
 * What the Investments filter offers: each type these people hold, its value, and what is inside it to pick from
 * (the portfolios of funds and stocks, each FD, each house). src keeps what is ticked: {} is everything,
 * { mf: 1, deposits: ['OI-3'] } is every fund portfolio and one deposit.
 */
const FINER = { mf: [['kind', 'Fund type'], ['type', 'Category'], ['plan', 'Direct or regular'], ['house', 'Fund house']], stocks: [['cap', 'Company size'], ['sector', 'Sector']] }
export const picked = (src, cat, id) => { const s = src || {}; return !Object.keys(s).length || s[cat] === 1 || (Array.isArray(s[cat]) && s[cat].includes(id)) }
export function facetsOf({ mfPortfolios = [], mfHoldings = [], stockPortfolios = [], stockHoldings = [], rows = [], want = () => true }) {
  const box = (ports, holdings) => ports.filter((p) => p.status !== 'Inactive' && want(p.ownerId)).map((p) => ({ id: p.portfolioId, name: p.portfolioName, who: p.ownerId, value: sum(holdings.filter((h) => h.portfolioId === p.portfolioId), (h) => h.currentValue) })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value)
  const of = { mf: box(mfPortfolios, mfHoldings), stocks: box(stockPortfolios, stockHoldings) }
  for (const r of rows) if (want(r.who)) (of[r.kind] ||= []).push({ id: r.id, name: r.name, who: r.who, value: r.value })
  return CATS.filter((c) => of[c.key]?.length).map((c) => ({ ...c, subs: FINER[c.key] || [[`k:${c.key}`, 'Type']], items: of[c.key].sort((a, b) => b.value - a.value), value: sum(of[c.key], (x) => x.value) }))
}

/** the holdings that made the most and the least, as % of what they cost (funds and stocks held for real money) */
export function bestWorst(holdings, n = 5) {
  const rows = holdings.filter((r) => (r.cat === 'mf' || r.cat === 'stocks') && r.cost > 1).map((r) => ({ ...r, gain: (r.unr / r.cost) * 100 })).sort((a, b) => b.gain - a.gain)
  const k = Math.min(n, Math.ceil(rows.length / 2)); return { best: rows.slice(0, k), worst: rows.slice(k).slice(-n).reverse() }
}

/** the names a kind of transaction goes by */
const KIND = { SIP: 'SIP', LUMPSUM: 'Lump sum', INITIAL: 'Opening balance', WITHDRAWAL: 'Withdrawal', REDEMPTION: 'Withdrawal', SWITCH: 'Switch', DIVIDEND: 'Dividend', SELL: 'Sell', BUY: 'Buy' }
/** 2026-27 for a date in Apr 2026 to Mar 2027 */
export const fyOf = (d) => { const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-${String(y + 1).slice(2)}` }
/** fund and stock buys and sells in one list, the newest first: { d, fy, kind, buy, what, name, who, sub, units, price, amount, gain } */
export function buildTxns({ mfTransactions = [], stockTransactions = [], ports = [], sports = [], parse, known }) {
  const own = new Map([...ports, ...sports].map((q) => [q.id, { who: known(q.p.ownerId), sub: q.name }]))
  const pack = (t, kind) => { const o = own.get(t.portfolioId), d = parse(t.date); if (!o || !d) return null; const buy = String(t.type || '').toUpperCase() === 'BUY'
    return { id: `${kind}:${t.transactionId || `${t.portfolioId}${t.date}${t.fundCode || t.symbol}${t.units || t.quantity}`}`, d, fy: fyOf(d), kind, buy, what: kind === 'mf' ? (KIND[String(t.transactionType || '').toUpperCase()] || (buy ? 'Purchase' : 'Withdrawal')) + (/^switch$/i.test(t.transactionType || '') ? (buy ? ' in' : ' out') : '') : buy ? 'Stock buy' : 'Stock sell', code: String(t.fundCode || t.symbol || ''), name: kind === 'mf' ? t.fundName : t.companyName || t.symbol, ...o, units: num(kind === 'mf' ? t.units : t.quantity), price: num(kind === 'mf' ? t.price : t.pricePerShare || t.price), amount: num(t.totalAmount) || num(t.netAmount), gain: buy ? null : num(t.gainLoss ?? t.realizedPL) } }
  return [...mfTransactions.map((t) => pack(t, 'mf')), ...stockTransactions.map((t) => pack(t, 'stocks'))].filter(Boolean).sort((a, b) => b.d - a.d)
}
/** the transactions of the years picked ('': the latest, 'all', or a list of years), and what to call them */
export function yearsOf(txns, fy) {
  const all = [...new Set(txns.map((t) => t.fy))], cur = fy === 'all' ? all : Array.isArray(fy) && fy.some((y) => all.includes(y)) ? all.filter((y) => fy.includes(y)) : all.slice(0, 1)
  return { all, cur, rows: cur.length === all.length ? txns : txns.filter((t) => cur.includes(t.fy)), label: cur.length === all.length && all.length > 1 ? 'All years' : `FY ${cur.join(', ')}` }
}
