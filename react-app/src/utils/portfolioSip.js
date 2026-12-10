// The SIP running in each fund, for the goal numbers: the same SIPs as the Mutual Funds page.
//   1. A portfolio whose imported statement has SIP instalments (CAMS marks each one): each fund's SIP is the one
//      found there (sipDetect), so nothing is typed and a stopped SIP (no instalment for 45 days) stops counting.
//   2. A portfolio with no SIP in its statement (funds added by hand, or lumpsum only): the typed "Ongoing SIP" of
//      each fund (column K of the portfolio tab); when no fund has one but the portfolio has a SIP target, that
//      target is shared by the funds' current value (funds with SIP stopped are skipped).
// The server mirrors this for the emails (gas-webapp/GoalAttribution.js goalHoldingsWithSip_): change both together.
import { detectSips } from './sipDetect'

const keyOf = (h) => `${h.portfolioId}::${String(h.schemeCode || h.fundCode || '')}`

/** @returns mfHoldings with ongoingSIP set as above (the same array when nothing changes) */
export function withPortfolioSip(mfHoldings, mfPortfolios, mfTransactions) {
  if (!Array.isArray(mfHoldings) || !mfHoldings.length) return mfHoldings
  const found = Array.isArray(mfTransactions) && mfTransactions.length ? detectSips(mfTransactions).funds : {}
  const fromStatement = new Set(Object.keys(found).map((k) => k.split('::')[0]))
  let out = mfHoldings
  if (fromStatement.size) {
    out = mfHoldings.map((h) => {
      if (!fromStatement.has(h.portfolioId)) return h
      const f = found[keyOf(h)]
      const v = f && f.running ? f.perMonth : 0
      return (Number(h.ongoingSIP) || 0) === v ? h : { ...h, ongoingSIP: v }
    })
    if (out.every((h, i) => h === mfHoldings[i])) out = mfHoldings
  }
  if (!Array.isArray(mfPortfolios)) return out
  const fill = {}
  for (const p of mfPortfolios) {
    const sipTarget = Number(p.sipTarget) || 0
    if (sipTarget < 100 || p.status === 'Inactive' || fromStatement.has(p.portfolioId)) continue
    const hs = out.filter((h) => h.portfolioId === p.portfolioId && Number(h.units) > 0)
    if (!hs.length || hs.some((h) => (Number(h.ongoingSIP) || 0) > 0)) continue
    const takers = hs.filter((h) => !h.sipRestricted)
    const total = takers.reduce((t, h) => t + (Number(h.currentValue) || 0), 0)
    if (!takers.length) continue
    for (const h of takers) fill[keyOf(h)] = total > 0 ? sipTarget * (Number(h.currentValue) || 0) / total : sipTarget / takers.length
  }
  if (!Object.keys(fill).length) return out
  return out.map((h) => { const v = fill[keyOf(h)]; return v != null ? { ...h, ongoingSIP: Math.round(v) } : h })
}

// Monthly money going into an Other Investment (EPF, PPF, NPS, VPF, Sukanya, RD): saved as
// dynamicFields.monthlyContribution. It counts like a SIP for the goal that investment belongs to.
export const CONTRIB_TYPES_RE = /^(epf|vpf|ppf|nps|sukanya|ssy|recurring deposit|rd)\b/i
export function monthlyContribution(inv) {
  if (!inv) return 0
  let d = inv.dynamicFields
  if (typeof d === 'string') { try { d = JSON.parse(d || '{}') } catch { d = {} } }
  const v = Number(d && d.monthlyContribution) || 0
  return v > 0 ? v : 0
}
/** a goal's monthly money: its share of the MF SIPs + of the monthly contributions to its Other Investments */
export function itemsMonthly(items) {
  return (items || []).reduce((t, it) => {
    if (it.kind === 'mf') return t + (Number(it.holding?.ongoingSIP) || 0) * (it.fraction || 0)   // same as before
    if (it.kind !== 'other') return t
    const c = monthlyContribution(it.holding)
    if (!c) return t
    const cur = Number(it.holding?.currentValue) || 0
    return t + c * (it.fraction ?? (cur > 0 ? Math.min(1, (Number(it.value) || 0) / cur) : 1))   // its share of the investment
  }, 0)
}
