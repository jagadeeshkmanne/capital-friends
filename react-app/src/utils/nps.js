// NPS schemes: NPS Trust's list (gas-webapp/Nps.js) has a code, the pension fund, a long scheme name and a price for each.
// This says what each one is in words people use: HDFC · Equity (E) · Tier 1 · direct, and finds the code of a scheme named
// in a statement. An NPS account keeps its schemes as [{ id, units }], valued at the latest price of that code.
const HOUSES = [[/\bSBI(PF)?\b/i, 'SBI'], [/\bHDFC\b/i, 'HDFC'], [/\bICICI\b/i, 'ICICI Prudential'], [/\bKOTAK\b/i, 'Kotak'], [/\bLIC\b/i, 'LIC'], [/\bUTI(PF)?\b/i, 'UTI'], [/BIRLA|\bABSL(PF)?\b/i, 'Aditya Birla'], [/\bTATA\b/i, 'Tata'], [/\bAXIS\b/i, 'Axis'], [/\bDSP\b/i, 'DSP']]
export const NPS_CLASS = { E: ['Equity', '#a78bfa'], C: ['Company bonds', '#60a5fa'], G: ['Government bonds', '#34d399'], A: ['Alternative', '#fbbf24'], X: ['Mixed', '#94a3b8'] }
const SPECIAL = [[/tax\s*saver/i, 'Tax Saver'], [/vatsalya/i, 'Vatsalya'], [/sanchay/i, 'Sanchay'], [/swasthya/i, 'Swasthya'], [/\bAPY FUND/i, 'APY Fund'], [/atal pension|\(APY\)/i, 'Atal Pension (APY)'], [/UPS POOL/i, 'UPS Pool'], [/\bUPS\b/i, 'UPS (Central Govt)'],
  [/NPS LITE/i, 'NPS Lite'], [/CORPORATE\s*-?\s*CG/i, 'Corporate CG'], [/CENTRAL GOVT/i, 'Central Govt'], [/STATE GOVT/i, 'State Govt'], [/COMPOSITE/i, 'Composite']]
const title = (s) => s.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase()).replace(/\bNps\b/g, 'NPS')

/** what a scheme's name says: { house, cls: 'E' | 'C' | 'G' | 'A' | 'X', tier: 1 | 2, plan: 'direct' | 'gs' | 'regular', name } */
export function readScheme(name, fund = '') {
  const s = String(name || '').replace(/\s+/g, ' ').trim(), both = `${s} ${fund}`
  const house = (HOUSES.find(([re]) => re.test(s)) || HOUSES.find(([re]) => re.test(both)) || [null, ''])[1]
  const tier = /TIER\s*-?\s*(II|2)\b/i.test(s) ? 2 : 1
  const plan = /\bDIRECT\b/i.test(s) ? 'direct' : /\bGS\b/.test(s) ? 'gs' : 'regular'
  const cls = (/\bSCHEME\s*-?\s*([ECGA])\b(?!\w)/i.exec(s) || [])[1]?.toUpperCase()
  const special = !cls && SPECIAL.find(([re]) => re.test(s))
  // the funds' own schemes since 2025 ("HDFC NPS EQUITY ADVANTAGE FUND - POP"): their name without the fund house and the plan
  const own = !cls && !special ? title(s.replace(/TIER\s*-?\s*(II|I|2|1)\b/ig, ' ').replace(/\b(DIRECT|POP|GS)\b/ig, ' ').replace(/NPS TRUST\s*-?\s*A\/C|PENSION FUND|\bPF[LM]?\b|ABSLPF|SBIPF|UTIPF/ig, ' ').replace(new RegExp(HOUSES.map(([re]) => re.source).join('|'), 'ig'), ' ').replace(/^\W*NPS\b/i, ' ').replace(/[-–]\s*$/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\W]+|[\s\W]+$/g, '')) : ''
  return { house, cls: cls || 'X', tier, plan, name: cls ? `${NPS_CLASS[cls][0]} (${cls})` : special ? special[1] : own || title(s) }
}
export const PLAN_WORDS = { regular: 'through a bank or broker', direct: 'direct (eNPS)', gs: 'government staff' }

/** the server's list → rows to pick from and to price: { id, nav, on, house, cls, tier, plan, name } */
export function npsRows(answer) {
  return (answer?.list || []).map(([id, fund, name, nav, on]) => ({ id, nav, on, full: name, ...readScheme(name, fund) }))
}
export const npsHouses = (rows) => [...new Set(rows.map((r) => r.house))].filter(Boolean).sort((a, b) => a.localeCompare(b))

/** the scheme a statement names (its price then helps when several fit): a row, or null when it is not certain */
export function matchScheme(rows, name, fund = '', nav = 0) {
  const w = readScheme(name, fund)
  const fit = rows.filter((r) => r.house === w.house && r.tier === w.tier && r.cls === w.cls && (w.cls !== 'X' || r.name.toLowerCase() === w.name.toLowerCase()))
  const plan = fit.filter((r) => r.plan === w.plan), near = (r) => (nav > 0 ? Math.abs(r.nav / nav - 1) : 0)
  const best = (plan.length ? plan : fit).sort((a, b) => near(a) - near(b))[0]
  return best && near(best) < 0.25 ? best : null
}

/** an account's schemes with their price and value today; total: 0 when a price is missing (the saved value then stays) */
export function npsHolding(schemes, rows) {
  const by = new Map(rows.map((r) => [r.id, r]))
  const list = (Array.isArray(schemes) ? schemes : []).map((s) => { const r = by.get(s.id), units = Number(s.units) || 0; return { ...s, units, row: r || null, value: r && units > 0 ? units * r.nav : 0 } })
  const whole = list.length > 0 && list.every((s) => s.row || !(s.units > 0))
  return { list, total: whole ? list.reduce((t, s) => t + s.value, 0) : 0, on: list.reduce((d, s) => (s.row && s.row.on > d ? s.row.on : d), '') }
}
