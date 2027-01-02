// What the tax harvesting page shows (utils/taxHarvest.js), from the family's funds and shares. Gains booked outside the
// app this year are typed in by the family and kept in the setting TaxOutside: { '2026-27': { [member]: { long, short } } }.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useData } from '../context/DataContext'
import { useFamily } from '../context/FamilyContext'
import { parseDate } from '../utils/mfMetrics'
import { isKid } from '../utils/safetyPlan'
import { getNavHistories } from '../utils/navHistory'
import { undated } from '../utils/stockReturns'
import { fundRows, fundTax, harvest, shareRows, shareTax, totalOf, yearOf } from '../utils/taxHarvest'
import { nameParts } from '../pages/investments/mf/model'
import { useFundKinds } from '../pages/investments/mf/useFundExtras'

const NO = [], num = (v) => Number(v) || 0
const read = (v) => { try { const o = typeof v === 'string' ? JSON.parse(v) : v; return o && typeof o === 'object' ? o : {} } catch { return {} } }
const group = (list, key) => { const m = new Map(); for (const t of list || NO) { const k = key(t); if (!m.has(k)) m.set(k, []); m.get(k).push(t) } return m }

const soldSince = (t, from) => String(t.type || '').toUpperCase() !== 'BUY' && parseDate(t.date) >= from

// each fund's NAV on 31 January 2018, for units bought before (utils/taxHarvest.js): Map(code → NAV). It never changes, so a copy of any day will do
const FMV_DAY = Date.UTC(2018, 0, 31) / 1000, navThen = (h) => { let v = 0; for (let i = 0; i < (h?.times || NO).length && h.times[i] <= FMV_DAY; i++) if (h.times[i] > FMV_DAY - 10 * 86400) v = h.navs[i]; return v }
function useOldPrices(txns, codes, ask) {
  const old = useMemo(() => { const has = new Set(codes); return ask ? [...new Set((txns || NO).filter((t) => has.has(String(t.fundCode)) && parseDate(t.date) < new Date(2018, 1, 1) && parseDate(t.date)).map((t) => String(t.fundCode)))].sort().join(',') : '' }, [txns, codes, ask])
  const [at, setAt] = useState(() => new Map())
  useEffect(() => {
    if (!old) return undefined
    let on = true; const list = old.split(','), put = (m) => on && setAt((was) => new Map([...was, ...[...m].map(([c, h]) => [c, navThen(h)])]))
    getNavHistories(list, 1, { cachedOnly: true }).then((m) => { put(m); const rest = list.filter((c) => !m.has(c)); return rest.length ? getNavHistories(rest).then(put) : null }).catch(() => { /* they stay out of the plan */ })
    return () => { on = false }
  }, [old])
  return at
}

/** the family's funds and shares as utils/taxHarvest.js wants them */
function itemsOf({ mfPortfolios, mfHoldings, mfTransactions, stockPortfolios, stockHoldings, stockTransactions }, kinds, oldPrices, year, now) {
  const items = [], pf = new Map((mfPortfolios || NO).map((p) => [p.portfolioId, p])), sp = new Map((stockPortfolios || NO).map((p) => [p.portfolioId, p])), key = (a, b) => `${a}::${b}`
  const held = new Map((mfHoldings || NO).filter((h) => num(h.units) > 0).map((h) => [key(h.portfolioId, h.schemeCode || h.fundCode), h])), rows = group(mfTransactions, (t) => key(t.portfolioId, t.fundCode))
  for (const k of new Set([...held.keys(), ...[...rows].filter(([, l]) => l.some((t) => soldSince(t, year.from))).map(([x]) => x)])) {
    const h = held.get(k), l = rows.get(k) || NO, pid = (h || l[0]).portfolioId, p = pf.get(pid); if (!p) continue
    const code = String(h ? h.schemeCode || h.fundCode : l[0].fundCode), name = (h || l[0]).fundName || '', kind = kinds.get(code)
    items.push({ key: k, who: p.ownerId, kind: 'fund', code, name: nameParts(name).base || name, where: p.portfolioName || '', units: num(h?.units), price: num(h?.currentNav) || (num(h?.units) ? num(h?.currentValue) / num(h.units) : 0), tax: fundTax(kind, kind?.held, name), lock: kind?.sub === 'ELSS' ? 3 : 0, stop: !!h?.lumpsumRestricted, high: num(h?.athNav) > 0 ? Math.max(0, num(h.belowATHPct)) : null, home: kind?.known && kind.held ? Math.round(kind.held.equity - kind.held.abroad) : null, fmv: oldPrices.get(code) || 0, rows: fundRows(l) })
  }
  const own = new Map((stockHoldings || NO).filter((h) => num(h.quantity) > 0).map((h) => [key(h.portfolioId, h.symbol), h])), trades = group(stockTransactions, (t) => key(t.portfolioId, t.symbol)), noDate = undated(stockTransactions || NO, now)
  for (const k of new Set([...own.keys(), ...[...trades].filter(([, l]) => l.some((t) => soldSince(t, year.from))).map(([x]) => x)])) {
    const h = own.get(k), l = trades.get(k) || NO, p = sp.get((h || l[0]).portfolioId); if (!p) continue
    const sym = (h || l[0]).symbol || '', name = (h || l[0]).companyName || sym
    items.push({ key: `s:${k}`, who: p.ownerId, kind: 'share', code: sym, name, where: p.portfolioName || '', units: num(h?.quantity), price: num(h?.currentPrice) || (num(h?.quantity) ? num(h?.currentValue) / num(h.quantity) : 0), tax: shareTax(h?.gfSymbol || sym, name), lock: 0, rows: shareRows(l, noDate) })
  }
  return items
}

/** ask: also look up, where they are missing, a fund's kind and its price of 31 January 2018 */
export function useTaxHarvest(ask = true) {
  const { mfPortfolios, mfHoldings, mfTransactions, stockPortfolios, stockHoldings, stockTransactions, publishedHoldings, settings, updateSettings, goalList } = useData()
  const { familyMembers, selectedMember } = useFamily()
  const [now] = useState(() => new Date()), year = useMemo(() => yearOf(now), [now]), ready = !!(mfHoldings && mfTransactions && familyMembers)
  // the funds held, and the ones sold this year (they may be gone by now)
  const funds = useMemo(() => {
    const m = new Map(); for (const h of mfHoldings || NO) if (num(h.units) > 0) m.set(String(h.schemeCode || h.fundCode), h.fundName)
    for (const t of mfTransactions || NO) if (soldSince(t, year.from) && !m.has(String(t.fundCode))) m.set(String(t.fundCode), t.fundName)
    return [...m].map(([code, name]) => ({ code, name }))
  }, [mfHoldings, mfTransactions, year])
  const codes = useMemo(() => funds.map((f) => f.code), [funds]), kinds = useFundKinds(funds, ask), oldPrices = useOldPrices(mfTransactions, codes, ask)
  const outside = useMemo(() => read(settings?.TaxOutside), [settings?.TaxOutside]), more = outside[year.name]
  const model = useMemo(() => {
    const people = (familyMembers || NO).map((m) => ({ id: m.memberId, name: m.memberName || '', kid: isKid(m, now) }))
    // Home and every page's bell use it too: a row it cannot read must never stop a page
    try { return harvest({ people, items: itemsOf({ mfPortfolios, mfHoldings, mfTransactions, stockPortfolios, stockHoldings, stockTransactions }, kinds, oldPrices, year, now), more: more || {}, now }) } catch (e) { console.warn('Tax harvesting:', e); return { year, people: [] } }
  }, [mfPortfolios, stockPortfolios, mfHoldings, mfTransactions, stockHoldings, stockTransactions, kinds, oldPrices, familyMembers, more, now, year])
  // the whole family is worked out; shown is the person picked on top
  const people = useMemo(() => model.people.filter((p) => selectedMember === 'all' || p.id === selectedMember), [model, selectedMember])
  // a goal due within a year: its money should not start a new year now
  const soon = useMemo(() => (goalList || NO).filter((g) => { const d = parseDate(g.targetDate), n = d ? (d - now) / 864e5 : -1; return n > 0 && n <= 366 && g.isActive !== false && !/emergency/i.test(String(g.goalType || g.goalName)) && !/achieved|archived/i.test(String(g.status || '')) }).map((g) => ({ name: g.goalName, months: Math.max(1, Math.round((parseDate(g.targetDate) - now) / 864e5 / 30.4)) })), [goalList, now])
  const setOutside = useCallback((id, v) => updateSettings({ TaxOutside: JSON.stringify({ [year.name]: { ...(outside[year.name] || {}), [id]: v } }) }), [updateSettings, outside, year])
  return { ready, known: !!publishedHoldings, year: model.year, people, total: totalOf(people), everyone: model.people, soon, setOutside }
}
