// What a locked goal holds (utils/goalSetAside.js), for its Withdraw step and its Locked tab: one table per place
// where it is sold (fund platform or broker, in one person's name; deposits at the bank), safest money first.
import { splitFundName } from '../data/familyData'

const split = (id) => { const s = String(id || ''), i = s.indexOf('::'); return i < 0 ? [s, ''] : [s.slice(0, i), s.slice(i + 2)] }

/**
 * @param rows  the lock's rows (pool aside.rows: { id, kind: 'units' | 'other', units, value, eq, moved }), or, before
 *              the lock is saved, the 'ready' step's rows ({ kind: 'mf' | 'stock' | 'other', portfolioId, units, value, holding })
 * @param moved lockStatus moves ({ to, date }): a row the lock moved to says since when
 * @returns { groups: [{ key, kind, platform, owner, how, total, rows: [{ id, kind, name, portfolio, units, unitsAt (the whole holding's units now), value, total, eq, moved }] }], eq: ₹ in equity, total }
 */
export function lockGroups({ rows, moved = [], mfHoldings = [], stockHoldings = [], otherInvList = [], mfPortfolios = [], stockPortfolios = [], investmentAccounts = [] }) {
  const groups = new Map()
  const placeOf = (kind, pid) => {
    const p = (kind === 'stock' ? stockPortfolios : mfPortfolios).find((x) => x.portfolioId === pid) || {}
    const a = investmentAccounts.find((x) => x.accountId === p.investmentAccountId) || {}
    const platform = a.platformBroker || a.accountName || ''
    const owner = p.ownerName || a.memberName || ''
    return { key: `${kind}:${platform}:${owner}`, kind, platform, owner, portfolio: String(p.portfolioName || '').replace(/^PFL-/, '') }
  }
  const add = (place, how, row) => {
    let g = groups.get(place.key)
    if (!g) { g = { ...place, how, rows: [], total: 0 }; groups.set(place.key, g) }
    g.rows.push(row); g.total += row.value
  }
  for (const r of rows || []) {
    if (!(r.value > 0.5)) continue
    if (r.kind === 'other') {
      const inv = r.holding || otherInvList.find((x) => x.investmentId === r.id) || {}
      const owner = inv.familyMemberName || ''
      add({ key: `other:${owner}`, kind: 'other', platform: 'Deposits & cash', owner, portfolio: '' }, 'close it at the bank, then update it in Other Investments',
        { id: r.id || inv.investmentId, kind: 'other', name: inv.investmentName || inv.investmentType || 'Deposit', portfolio: inv.investmentType || '', units: 0, value: r.value, total: Number(inv.currentValue) || r.value, eq: 0, moved: null, topUp: !!r.topUp })
      continue
    }
    const [pid, code] = r.portfolioId ? [r.portfolioId, String(r.holding?.schemeCode || r.holding?.fundCode || r.holding?.symbol || '')] : split(r.id)
    const stock = r.kind === 'stock' || (r.kind === 'units' && !mfPortfolios.some((x) => x.portfolioId === pid) && stockPortfolios.some((x) => x.portfolioId === pid))
    const h = r.holding || (stock ? stockHoldings.find((x) => x.portfolioId === pid && String(x.symbol) === code)
      : mfHoldings.find((x) => x.portfolioId === pid && String(x.schemeCode || x.fundCode) === code))
    const place = placeOf(stock ? 'stock' : 'mf', pid)
    const mv = moved.filter((m) => m.to === `${pid}::${code}`).pop()
    add(place, stock ? 'sell on your broker' : 'redeem on your fund platform', {
      id: `${pid}::${code}`, kind: stock ? 'stock' : 'mf', name: stock ? (h?.symbol || code) : splitFundName(h?.fundName || code).main, portfolio: place.portfolio,
      units: Number(r.units) || 0, unitsAt: Number(stock ? h?.quantity : h?.units) || 0, value: r.value, eq: Number(r.eq) || 0, moved: mv ? mv.date : null, topUp: !!r.topUp,
    })
  }
  const list = [...groups.values()]
  for (const g of list) g.rows.sort((a, b) => a.eq - b.eq || b.value - a.value)
  // deposits first, then the places with the safest money
  const minEq = (g) => Math.min(...g.rows.map((r) => r.eq))
  list.sort((a, b) => (a.kind === 'other' ? 0 : 1) - (b.kind === 'other' ? 0 : 1) || minEq(a) - minEq(b) || b.total - a.total)
  return {
    groups: list,
    eq: Math.round(list.reduce((t, g) => t + g.rows.reduce((s, r) => s + r.value * r.eq, 0), 0)),
    total: Math.round(list.reduce((t, g) => t + g.total, 0)),
  }
}

// Before a statement import (pages/goals/GoalsImportGate.jsx)
/** What of a goal's locked units this statement shows sold (the preview's units before and after, fund by fund):
 *  { rs: ₹, units: { id: units } }. A sale comes off the locked units first. */
export function soldInStatement(aside, preview) {
  let rs = 0
  const units = {}
  for (const r of aside?.rows || []) {
    if (r.kind !== 'units' || !(r.units > 0)) continue
    const [pid, code] = split(r.id)
    const f = (preview?.funds || []).find((x) => x.portfolioId === pid && String(x.code) === code)
    if (!f) continue
    const gone = Math.min(r.units, Math.max(0, (Number(f.before?.units) || 0) - (Number(f.after?.units) || 0)))
    if (gone > 0) { units[r.id] = gone; rs += gone * (r.value / r.units) }
  }
  return { rs: Math.round(rs), units }
}

// a yyyy-mm-dd date as the person's own day: a goal due today counts from midnight, not from 5:30 am (UTC)
const localDay = (s) => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(s) }

/** Which goals to ask about: every goal whose date has come (today or before), at each import until it is closed;
 *  and a goal still in its last month only when this statement shows its locked money sold (paid early). */
export function goalsToAsk(todo, aside, preview, now = new Date()) {
  return (todo?.steps || []).filter((s) => s.t === 'ready').map((s) => ({ s, sold: soldInStatement(aside?.[s.goal.goalId], preview) }))
    .filter((x) => localDay(x.s.goal.targetDate) <= now || x.sold.rs >= 1000)
}
