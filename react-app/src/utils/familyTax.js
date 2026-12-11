// Tax on selling mutual fund units for goals (India, FY 2026-27). Fund houses redeem the oldest units first (FIFO).
// Equity-oriented funds: units held over a year pay 12.5% on gains above ₹1.25 lakh a year for each person;
// units held a year or less pay 20%. The goals plan uses this to sell, for each person, units held over a year first,
// and to spread sales so each person's long-term gains stay within their own ₹1.25 lakh where it can.
// Only an estimate: other sales this year, slab-rate funds and clubbing between spouses are not known to the app.
export const LTCG_FREE = 125000
export const LTCG_RATE = 0.125
export const STCG_RATE = 0.2
const DAY = 864e5

function parseD(s) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(s || '').trim())
  const d = m ? new Date(+m[3], +m[2] - 1, +m[1]) : new Date(s)
  return Number.isNaN(d.getTime()) ? null : d
}

/**
 * The units of one fund still held (FIFO), split into held over a year and under, with their cost.
 * @returns { units, oldUnits, cost, oldCost }
 */
export function lotsOf(txns, today = new Date()) {
  const lots = []
  ;[...(txns || [])]
    .map((t) => {
      const u = Number(t.units) || 0
      const p = Number(t.price) || (u > 0 && Number(t.totalAmount || t.amount) ? Number(t.totalAmount || t.amount) / u : 0)
      return { d: parseD(t.date), u, p, sell: String(t.type || '').toUpperCase() !== 'BUY' }
    })
    .filter((t) => t.d && t.u > 0)
    .sort((a, b) => a.d - b.d)
    .forEach((t) => {
      if (!t.sell) { lots.push({ d: t.d, u: t.u, p: t.p }); return }
      let u = t.u
      while (u > 1e-6 && lots.length) { const l = lots[0], k = Math.min(u, l.u); l.u -= k; u -= k; if (l.u <= 1e-6) lots.shift() }
    })
  const old = lots.filter((l) => (today - l.d) / DAY >= 365)
  const sum = (ls, f) => ls.reduce((t, l) => t + f(l), 0)
  return { units: sum(lots, (l) => l.u), oldUnits: sum(old, (l) => l.u), cost: sum(lots, (l) => l.u * l.p), oldCost: sum(old, (l) => l.u * l.p) }
}

/**
 * For each holding (`portfolioId::schemeCode`): the share of its units held over a year, and the gain in each ₹ sold
 * from the old units and from the newer ones. Without transactions: all units count as old, gain from the average cost.
 * @returns { [key]: { oldShare, gOld, gNew } }
 */
export function taxInfo({ mfHoldings, mfTransactions, today = new Date() }) {
  const byKey = {}
  for (const t of mfTransactions || []) (byKey[`${t.portfolioId}::${t.fundCode}`] = byKey[`${t.portfolioId}::${t.fundCode}`] || []).push(t)
  const out = {}
  for (const h of mfHoldings || []) {
    const code = String(h.schemeCode || h.fundCode || ''), key = `${h.portfolioId}::${code}`
    const nav = Number(h.currentNav) || ((Number(h.currentValue) || 0) / (Number(h.units) || 1)) || 0
    const avg = Number(h.avgNav) || ((Number(h.units) || 0) > 0 ? (Number(h.investment) || 0) / Number(h.units) : 0)
    const gain = (cost, units) => (nav > 0 && units > 0 ? Math.max(0, (units * nav - cost) / (units * nav)) : 0)
    const L = byKey[key] ? lotsOf(byKey[key], today) : null
    if (!L || !(L.units > 0)) { out[key] = { oldShare: 1, gOld: avg > 0 && nav > 0 ? Math.max(0, 1 - avg / nav) : 0, gNew: 0 }; continue }
    const young = L.units - L.oldUnits
    out[key] = { oldShare: Math.min(1, L.oldUnits / L.units), gOld: gain(L.oldCost, L.oldUnits), gNew: gain(L.cost - L.oldCost, young) }
  }
  return out
}

/** Tax on one person's sales: long-term gains above their ₹1.25 lakh at 12.5%, short-term gains at 20%. */
export function taxOn({ ltGain = 0, stGain = 0 }) {
  return Math.max(0, ltGain - LTCG_FREE) * LTCG_RATE + Math.max(0, stGain) * STCG_RATE
}
