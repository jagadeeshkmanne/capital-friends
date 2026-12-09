// The Mutual Funds screens' numbers in one place. Every portfolio, fund and position gets the same figures:
//   value, money in (invested), current cost, unrealised, realised, total profit, XIRR / CAGR, target, drift, stops, SIP.
// Built from what the page already has (portfolioData) and the app's own rules (buildFundsModel, detectSips).
import { useMemo } from 'react'
import { useData } from '../../../context/DataContext'
import { buildFundsModel } from '../../../utils/fundsDashboard'
import { detectSips } from '../../../utils/sipDetect'
import { sipLine } from '../../../utils/sipView'
import { splitFundName } from '../../../data/familyData'
import { splitHouse, fundTitle } from '../../../utils/fundLabel'
import { inferCategory } from '../../../utils/fundCategory'

const num = (v) => Number(v) || 0
export const DAY = 864e5
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function parseD(s) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(s || '').trim())
  const d = m ? new Date(+m[3], +m[2] - 1, +m[1]) : new Date(s)
  return Number.isNaN(d.getTime()) ? null : d
}
export const isSell = (t) => String(t.type || '').toUpperCase() !== 'BUY'

/** Total profit = unrealised + realised. Its % is of the money put in; unrealised % is of what the units held cost. */
export function profitOf(o) {
  const unr = num(o.value) - num(o.cost), real = num(o.realised), tot = unr + real
  return {
    tot, totPct: o.moneyIn > 0 ? (tot / o.moneyIn) * 100 : null,
    unr, unrPct: o.cost > 0 ? (unr / o.cost) * 100 : null,
    real, realPct: real && o.moneyIn > 0 ? (o.realisedPct ?? (real / o.moneyIn) * 100) : null,
  }
}

// The words a fund's plan and option are written with: "- Direct Plan - Growth", "Growth Option - Direct Plan",
// "- Regular Plan - Monthly IDCW", "Fund-Direct Plan-Growth".
const PLAN_WORDS = new Set(['direct', 'dir', 'regular', 'reg', 'plan', 'growth', 'gr', 'option', 'opt', 'idcw', 'dividend', 'div', 'payout', 'pay', 'out',
  'reinvestment', 'reinvest', 're', 'investment', 'bonus', 'cumulative', 'cum', 'income', 'distribution', 'capital', 'withdrawal',
  'daily', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'half', 'yearly', 'annual', 'of', 'and', 'transfer'])
const PLAN_LEAD = /^(direct|dir|regular|reg|growth|gr|idcw|dividend|div|payout|reinvest|reinvestment|bonus|cumulative|daily|weekly|fortnightly|monthly|quarterly|half|annual)$/
/**
 * A fund's name up to its plan, exactly as the sheet has it, and the plan in short:
 * "Parag Parikh Flexi Cap Fund - Direct Plan - Growth" -> { base: 'Parag Parikh Flexi Cap Fund', tag: 'Direct · Growth' }.
 * The cut is made only where nothing but plan words is left, so "... Fund of Fund - Conservative - Direct Plan - Growth"
 * keeps "Conservative" and a name with no plan words stays whole (tag '').
 */
export function nameParts(full) {
  const s = String(full || '').trim()
  const toks = [...s.matchAll(/[A-Za-z0-9]+/g)], low = toks.map((m) => m[0].toLowerCase())
  let i = toks.length
  while (i > 0 && PLAN_WORDS.has(low[i - 1])) i--
  // start at a word that names the plan or option, so a "Plan" or "of" that belongs to the name stays in it
  while (i < toks.length && !PLAN_LEAD.test(low[i]) && !(low[i] === 'income' && low[i + 1] === 'distribution')) i++
  if (i >= toks.length || i < 2) return { base: s, tag: '' }
  const base = s.slice(0, toks[i].index).replace(/[\s\-–—(,:/|]+$/, '').trim()
  const w = low.slice(i), has = (re) => w.some((x) => re.test(x))
  const kind = has(/^(direct|dir)$/) ? 'Direct' : has(/^(regular|reg)$/) ? 'Regular' : ''
  const fq = w.includes('half') ? 'Half-yearly' : (w.find((x) => /^(daily|weekly|fortnightly|monthly|quarterly|annual)$/.test(x)) || '')
  const opt = has(/^(idcw|dividend|div|payout|reinvest|reinvestment|distribution|withdrawal)$/) ? `${fq ? fq[0].toUpperCase() + fq.slice(1) + ' ' : ''}IDCW`
    : has(/^(growth|gr|cumulative)$/) ? 'Growth' : has(/^bonus$/) ? 'Bonus' : ''
  return { base: base || s, tag: [kind, opt].filter(Boolean).join(' · ') }
}

/** Units still held, first in first out, and how much of them has been held for over a year (by units). */
export function heldOverYear(txns, today = new Date()) {
  const lots = []
  ;[...txns].map((t) => ({ d: parseD(t.date), u: num(t.units), sell: isSell(t) })).filter((t) => t.d && t.u > 0)
    .sort((a, b) => a.d - b.d).forEach((t) => {
      if (!t.sell) { lots.push({ d: t.d, u: t.u }); return }
      let u = t.u
      while (u > 1e-6 && lots.length) { const l = lots[0], k = Math.min(u, l.u); l.u -= k; u -= k; if (l.u <= 1e-6) lots.shift() }
    })
  const all = lots.reduce((s, l) => s + l.u, 0), old = lots.filter((l) => (today - l.d) / DAY >= 365).reduce((s, l) => s + l.u, 0)
  return all > 0 ? { share: old / all } : null
}

/**
 * { tot, ports, closed, funds, portBy, fundBy, sips }
 *   port: { id, p, name (raw: show with dn), owner (raw: show with mv), platform, value, moneyIn, cost, realised, realisedPct, xirr, cagr, why, sip, pos, tsum, off, th,
 *           planned (funds with a target, not bought yet), zero (every row with no units: planned and sold) }
 *   pos:  { key, h, pid, code, name (the sheet's), base + tag (name up to its plan, and 'Direct · Growth'), dup, value, cost, realised, moneyIn, units, nav, avgNav, below, ath, now, target, sipStop, lsStop, sip, xirr, cagr, why, since }
 *   fund: { code, name, base, tag, dup, full, house, cat, plan, value, cost, realised, moneyIn, units, nav, below, ath, xirr, cagr, why, since, pos, asOf, source }
 */
export function useMFView({ portfolioData }) {
  const { mfHoldings, mfTransactions, assetAllocations } = useData()
  return useMemo(() => {
    const txns = mfTransactions || []
    const sips = detectSips(txns)
    const open = (portfolioData || []).filter((p) => !p.closed), closed = (portfolioData || []).filter((p) => p.closed)
    // a name two of your funds share (a fund's Direct and Regular plans): rows that show only the name show the plan as well
    const tagsOf = new Map()
    const note = (n) => { const { base, tag } = nameParts(n); if (!tagsOf.has(base)) tagsOf.set(base, new Set()); tagsOf.get(base).add(tag) }
    ;(portfolioData || []).forEach((p) => (p.holdings || []).forEach((h) => note(h.fundName)))
    txns.forEach((t) => note(t.fundName))
    const dupBase = new Set([...tagsOf].filter(([, t]) => t.size > 1).map(([b]) => b))
    const parts = (n) => { const r = nameParts(n); return { ...r, dup: dupBase.has(r.base) } }
    let model = { funds: [], totals: {} }
    try { model = buildFundsModel({ portfolios: open, holdings: mfHoldings || [], transactions: txns, withBreakdown: false }) } catch { /* returns are extra */ }
    const posRet = {}, fundRet = {}
    for (const f of model.funds || []) { fundRet[f.schemeCode] = f; for (const x of f.positions || []) posRet[`${x.portfolioId}::${f.schemeCode}`] = x }
    const realBy = {}
    for (const t of txns) if (isSell(t)) { const k = `${t.portfolioId}::${t.fundCode}`; realBy[k] = (realBy[k] || 0) + num(t.gainLoss) }
    const alloc = {}
    ;(assetAllocations || []).forEach((a) => { alloc[String(a.fundCode)] = a })

    const ports = open.map((p) => {
      const hs = (p.holdings || []).filter((h) => num(h.units) > 0)
      const value = hs.reduce((s, h) => s + num(h.currentValue), 0), cost = hs.reduce((s, h) => s + num(h.investment), 0)
      let r = null
      try { r = buildFundsModel({ portfolios: [p], holdings: mfHoldings || [], transactions: txns, withBreakdown: false }).totals } catch { r = null }
      const th = num(p.rebalanceThreshold || 0.05) * 100
      const pos = hs.map((h) => {
        const code = String(h.schemeCode || h.fundCode || ''), k = `${p.portfolioId}::${code}`, x = posRet[k] || {}
        const hcost = num(h.investment), real = realBy[k] || 0
        return {
          key: h.holdingId || k, h, pid: p.portfolioId, code, name: String(h.fundName || '').trim(), ...parts(h.fundName), short: fundTitle(h.fundName), value: num(h.currentValue), cost: hcost,
          realised: real, moneyIn: hcost - real, units: num(h.units), nav: num(h.currentNav), avgNav: num(h.avgNav) || (num(h.units) ? hcost / num(h.units) : 0),
          below: num(h.belowATHPct), ath: num(h.athNav), navDate: h.navDate, now: value > 0 ? (num(h.currentValue) / value) * 100 : 0,
          target: num(h.targetAllocationPct), sipStop: !!h.sipRestricted, lsStop: !!h.lumpsumRestricted, sip: sips.funds[k],
          xirr: x.xirr ?? null, cagr: x.cagr ?? null, why: x.returnsReason || null, since: x.since || null,
        }
      }).sort((a, b) => b.value - a.value)
      // a fund in the sheet with no units: planned (never bought here, usually with a target) or sold (has transactions)
      const traded = new Set(txns.filter((t) => t.portfolioId === p.portfolioId).map((t) => String(t.fundCode || '')))
      const zero = (p.holdings || []).filter((h) => !(num(h.units) > 0)).map((h) => {
        const code = String(h.schemeCode || h.fundCode || '')
        return { key: h.holdingId || `${p.portfolioId}::${code}`, h, pid: p.portfolioId, code, name: String(h.fundName || '').trim(), ...parts(h.fundName), short: fundTitle(h.fundName), target: num(h.targetAllocationPct), sold: traded.has(code) }
      })
      const planned = zero.filter((y) => !y.sold)
      const tsum = pos.reduce((s, x) => s + x.target, 0) + planned.reduce((s, y) => s + y.target, 0)
      const off = tsum && !p.skipRebalance ? pos.filter((x) => (x.target > 0 ? Math.abs(x.now - x.target) > th : x.value >= 500)) : []
      const realised = num(p.realizedPL)
      return {
        id: p.portfolioId, p, name: p.portfolioName || '', owner: p.ownerName || '', platform: p.platform && p.platform !== '—' ? p.platform : '',
        value, moneyIn: num(p.totalInvestment), cost, realised, xirr: r?.xirr ?? null, cagr: r?.cagr ?? null, why: r?.returnsReason || null,
        sip: sipLine(sips, pos.map((x) => `${x.pid}::${x.code}`)), pos, planned, zero, tsum, off, th,
      }
    })

    const byCode = {}
    ports.forEach((q) => q.pos.forEach((x) => { (byCode[x.code] = byCode[x.code] || []).push(x) }))
    const funds = Object.entries(byCode).map(([code, ps]) => {
      const fr = fundRet[code] || {}, h = ps[0].h, a = alloc[code], sh = splitHouse(h.fundName)
      const value = ps.reduce((s, x) => s + x.value, 0), cost = ps.reduce((s, x) => s + x.cost, 0), realised = ps.reduce((s, x) => s + x.realised, 0)
      const units = ps.reduce((s, x) => s + x.units, 0)
      return {
        code, name: String(h.fundName || '').trim(), ...parts(h.fundName), short: fundTitle(h.fundName), full: splitFundName(h.fundName || '').main, house: (a && a.fundHouse) || sh.house || '', plan: /regular/i.test(h.fundName) ? 'Regular' : 'Direct',
        cat: h.category || inferCategory(h.fundName), value, cost, realised, moneyIn: cost - realised, units,
        nav: ps[0].nav, navDate: ps[0].navDate, below: Math.max(...ps.map((x) => x.below)), ath: Math.max(...ps.map((x) => x.ath)),
        xirr: fr.xirr ?? null, cagr: fr.cagr ?? null, why: fr.returnsReason || null, since: fr.since || null, pos: ps,
        asOf: a?.asOf || '', source: a?.source || '',
      }
    }).sort((a, b) => b.value - a.value)

    const value = ports.reduce((s, q) => s + q.value, 0)
    const tot = {
      value, moneyIn: ports.reduce((s, q) => s + q.moneyIn, 0), cost: ports.reduce((s, q) => s + q.cost, 0),
      realised: ports.reduce((s, q) => s + q.realised, 0), xirr: model.totals?.xirr ?? null, cagr: model.totals?.cagr ?? null,
      why: model.totals?.returnsReason || null, sip: sipLine(sips, ports.flatMap((q) => q.pos.map((x) => `${x.pid}::${x.code}`))),
    }
    return { tot, ports, closed, funds, sips, parts, portBy: (id) => ports.find((q) => q.id === id), fundBy: (c) => funds.find((f) => f.code === String(c)) }
  }, [portfolioData, mfHoldings, mfTransactions, assetAllocations])
}
