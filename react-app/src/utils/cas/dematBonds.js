// The part of a CDSL / NSDL statement (CAS) that is not shares: company bonds, government securities, gold bonds, and NPS.
// Input: the same text lines the shares reader gets (cells of a row are 3 spaces apart). NSDL prints a table for each with
// the rate, how often interest comes, the maturity date, how many and the face value; CDSL lists them among the shares with
// how many, the price and the value only. An ISIN says what it is: INE……07 / 08 a company's bond, IN + a number the
// government's, and a government one with GOLD in its name a gold bond.
const ISIN_RE = /\b(IN[A-Z0-9]{10})\b/
const NUM_RE = /^-?\d[\d,]*(\.\d+)?$/
const DATE_RE = /\b(\d{1,2})[-/ ](\d{1,2}|[A-Za-z]{3})[-/ ](\d{4})\b/
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }
const num = (s) => parseFloat(String(s).replace(/,/g, ''))
const p2 = (n) => String(n).padStart(2, '0')
/** "09-Nov-2030" or "09/11/2030" → "2030-11-09", '' when it is no date */
export function isoDate(s) {
  const m = DATE_RE.exec(String(s || '')), mm = m && (/\d/.test(m[2]) ? +m[2] : MON[m[2].toLowerCase()])
  return m && mm >= 1 && mm <= 12 && +m[1] >= 1 && +m[1] <= 31 ? `${m[3]}-${p2(mm)}-${p2(+m[1])}` : ''
}
/** 'bond' (a company's), 'gov' (the government's), 'gold' (a gold bond), or '' for shares, funds and the rest */
export function bondKind(isin, name = '') {
  if (/^IN\d/.test(isin)) return /\bGOLD\b|\bSGB/i.test(name) ? 'gold' : 'gov'
  return /^INE[A-Z0-9]{4}0[78]/.test(isin) ? 'bond' : ''
}
const OFTEN = [[/month|twelve times/i, 'Monthly'], [/quarter|four times/i, 'Quarterly'], [/half|twice|semi/i, 'Half-yearly'], [/on maturity|at maturity|cumulative|zero/i, 'At maturity'], [/year|annual|once/i, 'Yearly']]
const often = (s) => (OFTEN.find(([re]) => re.test(s)) || [null, ''])[1]
const isOften = (s) => /^\(?\s*(once|twice|(four|six|twelve) times)\b|^(monthly|quarterly|half[- ]?yearly|semi[- ]?annual(ly)?|annual(ly)?|yearly|on maturity|at maturity|cumulative)\b/i.test(s)

// a heading (no amounts on it: the summary page repeats these names with their totals)
const IN_BONDS = /^\s*(Corporate Bonds?|Government Securities|Sovereign Gold Bonds?|Zero Coupon|Debentures?)\b[^\d]*$/i
const OUT = /^\s*(Equit(y|ies)|Preference Shares|Mutual Funds?|Money Market|Securitised|Alternat(e|ive)|Postal|National Pension|Total|Sub ?Total|Portfolio Value|HOLDING STATEMENT|STATEMENT OF|Summary|NSDL Demat|CDSL Demat|DP Name|DP ?ID)/i
const HEAD = /ISIN|Coupon|Maturity Date|Face Value|No\.? of|Market Price|^\s*Value|^\s*\(?in\b|₹|[\u0900-\u097F]|^Page \d|Current Bal|Security\b/i

/** the cells of one bond (its line and the lines under it) → its numbers, date and words; null when they do not add up */
export function readBondCells(cells) {
  const nums = [], words = []
  let matures = '', pays = ''
  for (const c of cells) {
    const t = c.trim()
    if (!t || t === '--' || t === '-') continue
    if (NUM_RE.test(t)) nums.push({ n: num(t), t })
    else if (!matures && t.length <= 14 && isoDate(t)) matures = isoDate(t)
    else if (!pays && isOften(t)) pays = often(t)
    else words.push(t)
  }
  // the rate first, wherever its line fell: the one the name carries too, else a small number with decimals beside three others
  const said = rateIn(words.join(' ')), at = nums.findIndex((x) => said > 0 && x.n === said), small = nums.length > 3 ? nums.findIndex((x) => x.n > 0 && x.n <= 20 && x.t.includes('.')) : -1
  const rate = at >= 0 ? nums.splice(at, 1)[0].n : small >= 0 ? nums.splice(small, 1)[0].n : 0
  // how many × each = the value: the first three in the printed order that agree; at the market price they need not, and
  // then the last three are how many, the face value and the value
  const v = nums.map((x) => x.n)
  let hit = null
  for (let c = v.length - 1; c >= 2 && !hit; c--) for (let a = 0; a < c - 1 && !hit; a++) for (let b = a + 1; b < c && !hit; b++) {
    if (v[a] > 0 && v[b] > 0 && v[c] > 0 && Math.abs(v[a] * v[b] - v[c]) <= Math.max(1, v[c] * 0.002)) hit = [a, b, c]
  }
  if (!hit && v.length >= 3 && v.slice(-3).every((x) => x > 0)) hit = [v.length - 3, v.length - 2, v.length - 1]
  if (!hit) return null
  return { qty: v[hit[0]], each: v[hit[1]], value: v[hit[2]], rate, matures, pays, words }
}

export function readBondsAndNps(lines, { accounts = [] } = {}) {
  const bonds = new Map()
  const add = (b) => { const had = bonds.get(b.isin); if (!had) bonds.set(b.isin, b); else { had.qty += b.qty; had.value += b.value; for (const k of ['rate', 'matures', 'pays', 'face']) had[k] = had[k] || b[k] } }
  // CDSL: the shares reader has them already, with how many, the price and the value
  for (const a of accounts) for (const h of a.holdings || []) { const kind = bondKind(h.isin, h.name); if (kind) add({ isin: h.isin, name: h.name, kind, qty: h.qty, price: h.price, value: h.value, face: 0, rate: rateIn(h.name), matures: '', pays: '' }) }

  // NSDL: their own tables
  let on = false, isin = '', cells = []
  const flush = () => {
    if (isin) {
      const r = readBondCells(cells)
      if (r) {
        const name = r.words.join(' ').replace(/\s+/g, ' ').trim(), kind = bondKind(isin, name) || 'bond'
        add({ isin, name, kind, qty: r.qty, price: r.qty > 0 ? Math.round((r.value / r.qty) * 1e4) / 1e4 : 0, value: r.value, face: r.each, rate: r.rate || rateIn(name), matures: r.matures, pays: r.pays })
      }
    }
    isin = ''; cells = []
  }
  for (const raw of lines) {
    const line = String(raw || '')
    if (IN_BONDS.test(line)) { flush(); on = true; continue }
    if (!on) continue
    if (OUT.test(line)) { flush(); on = false; continue }
    const m = ISIN_RE.exec(line)
    if (m) { flush(); isin = m[1]; cells = line.slice(line.indexOf(isin) + isin.length).split(/\s{2,}/) } else if (isin && !HEAD.test(line)) cells.push(...line.split(/\s{2,}/))
  }
  flush()
  const nps = readNps(lines)
  // the summary page has a line for NPS with its total: true when there is money in it and its table could not be read
  const npsSeen = !nps && lines.some((l) => { const m = /^\s*National Pension (?:System|Scheme)\b.*?([\d,]+\.\d{2})\s*$/i.exec(String(l || '')); return m && num(m[1]) > 0 })
  return { bonds: [...bonds.values()], nps, npsSeen }
}
/** "10.03% SAMMAAN CAPITAL 2030": the rate a name carries */
const rateIn = (name) => { const m = /(\d{1,2}(?:\.\d{1,4})?)\s*%/.exec(String(name || '')); return m && +m[1] > 0 && +m[1] <= 30 ? +m[1] : 0 }

/** NPS in a CDSL statement: each scheme with its units and price; the PRAN only as printed (often masked) */
export function readNps(lines) {
  const schemes = []
  let on = false, buf = null, pran = ''
  const flush = () => {
    if (buf) {
      const nums = buf.cells.filter((c) => NUM_RE.test(c)).map(num), text = buf.cells.filter((c) => !NUM_RE.test(c)).join(' ').replace(/\s+/g, ' ').trim()
      if (nums.length >= 2 && nums[0] > 0 && nums[1] > 0) schemes.push({ name: text, units: nums[0], nav: nums[1], value: Math.round(nums[0] * nums[1] * 100) / 100 })
    }
    buf = null
  }
  for (const raw of lines) {
    const line = String(raw || '')
    const p = /PRAN\s*(?:ID|No\.?)?\s*:\s*([A-Z0-9*]{4,})/i.exec(line)
    if (p && !pran) pran = p[1]
    if (/STATEMENT OF TRANSACTIONS|NPS INVESTMENT SUMMARY|Portfolio Value/i.test(line)) { flush(); on = false; continue }
    if (/HOLDING STATEMENT/i.test(line)) { flush(); on = true; continue }
    if (!on) continue
    const cells = line.split(/\s{2,}/).map((c) => c.trim()).filter(Boolean)
    if (/^NPS TRUST\b/i.test(line.trim()) || (buf && /^NPS TRUST\b/i.test(cells[0] || ''))) { flush(); buf = { cells } } else if (buf && (cells.every((c) => NUM_RE.test(c)) || /PENSION FUND|MANAGEMENT|SCHEME|TIER|LIMITED|DIRECT|\bGS\b/i.test(line))) buf.cells.push(...cells)
  }
  flush()
  return schemes.length ? { pran, schemes } : null
}
