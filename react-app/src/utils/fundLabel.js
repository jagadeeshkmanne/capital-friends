import { splitFundName } from '../data/familyData'

// A fund's house and a short name for one-line rows (Home, Action Items), read from the fund's own name; the sheet
// keeps no fund house. "ICICI Prudential NASDAQ 100 Index Fund - Direct Plan - Growth" -> ICICI Prudential, NASDAQ 100 Index.
const HOUSES = [
  'ICICI Prudential', 'HDFC', 'SBI', 'Motilal Oswal', 'Nippon India', 'Axis', 'Kotak', 'Mirae Asset', 'UTI', 'Parag Parikh', 'DSP',
  'Edelweiss', 'Tata', 'Aditya Birla Sun Life', 'Franklin India', 'Quant', 'Navi', 'Bandhan', 'Invesco India', 'HSBC', 'Canara Robeco',
  'PGIM India', 'Sundaram', 'LIC', 'Baroda BNP Paribas', 'WhiteOak Capital', 'Zerodha', 'Groww', '360 ONE', 'Mahindra Manulife', 'Union',
  'JM', 'ITI', 'Bajaj Finserv', 'Helios', 'Old Bridge', 'Samco', 'Shriram', 'Quantum', 'NJ', 'Angel One', 'Unifi',
]
// how some statements spell them
const ALIAS = {
  'ICICI Pru': 'ICICI Prudential', 'Kotak Mahindra': 'Kotak', 'Franklin Templeton': 'Franklin India', 'LIC MF': 'LIC',
  'JM Financial': 'JM', PPFAS: 'Parag Parikh', 'Aditya Birla SL': 'Aditya Birla Sun Life', ABSL: 'Aditya Birla Sun Life',
}
const NAMES = [...HOUSES, ...Object.keys(ALIAS)].sort((a, b) => b.length - a.length)
const HOUSE_RE = new RegExp(`^(${NAMES.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?:\\s+Mutual\\s+Fund)?\\b[\\s-]*`, 'i')

/** { house: 'ICICI Prudential', name: 'NASDAQ 100 Index Fund' } (house '' when it is not one we know) */
export function splitHouse(fundName) {
  const main = splitFundName(String(fundName || '')).main.trim()
  const m = main.match(HOUSE_RE)
  if (!m || m[0].length >= main.length) return { house: '', name: main }
  const hit = NAMES.find((n) => n.toLowerCase() === m[1].toLowerCase()) || m[1]
  return { house: ALIAS[hit] || hit, name: main.slice(m[0].length).trim() }
}
/** a row's title: "NASDAQ 100 Index", "Flexi Cap", "Multi Asset Passive FoF" */
export function fundTitle(fundName) {
  const { name } = splitHouse(fundName)
  return name.replace(/\s+Fund\s+of\s+Funds?$/i, ' FoF').replace(/\s+Fund$/i, '').trim() || name
}
/** shortest, for several funds in one line: "NASDAQ 100", "Flexi Cap", "Multi Asset Passive" */
export function shortFund(fundName) {
  const { name } = splitHouse(fundName)
  return name.replace(/\s+(Index Fund|Fund of Funds?|FoF|Fund)\b.*$/i, '').trim() || name
}

// a round badge with two letters, like a fund house's logo: ICICI Prudential IC, Motilal Oswal MO, HDFC HD, UTI UT
const HOUSE_HEX = {
  'ICICI Prudential': '#f97316', 'Motilal Oswal': '#f59e0b', 'Parag Parikh': '#22c55e', HDFC: '#3b82f6', 'Nippon India': '#ef4444',
  UTI: '#38bdf8', Quant: '#a855f7', 'Canara Robeco': '#06b6d4', SBI: '#60a5fa', Axis: '#f43f5e', Kotak: '#f87171', 'Mirae Asset': '#fb923c',
  DSP: '#94a3b8', Tata: '#818cf8', 'Aditya Birla Sun Life': '#facc15', Navi: '#2dd4bf', Bandhan: '#ec4899', Edelweiss: '#22d3ee',
  'Franklin India': '#93c5fd', HSBC: '#fb7185',
}
const SPARE = ['#8b5cf6', '#f472b6', '#2dd4bf', '#fb923c', '#a3e635', '#e879f9', '#22d3ee', '#facc15']
const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
/** { ab: 'IC', color } for a fund house (or, when the house is not known, the fund's own name) */
export function houseBadge(house, name) {
  // no known house: the first two words of the fund's name that start with a letter ("Midcap 150 Index" -> MI)
  const words = String(house || name || '?').split(/[\s-]+/).filter((w) => (house ? w : /^[A-Za-z]/.test(w)))
  const w = words[0] || '?'
  const ab = (/^[A-Z0-9]{2,}$/.test(w) || words.length < 2 ? w.slice(0, 2) : w[0] + words[1][0]).toUpperCase()
  return { ab, color: HOUSE_HEX[house] || SPARE[hash(house || name) % SPARE.length] }
}
