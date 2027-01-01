// Opening a locked statement. A bank makes the password from things the person knows, each bank in its own way (and it changes them), so the
// app first tries what the family has typed in already: names, birth dates, mobile and account numbers. That happens on this device, and
// nothing that is typed or tried is kept or sent. When none fits, hintFor says what the bank usually takes.
import { birthOf } from '../safetyPlan.js'

const digits = (s) => String(s ?? '').replace(/\D/g, ''), two = (n) => String(n).padStart(2, '0')
/** every password worth trying, the likely ones first. people: members; accounts: bank accounts; file: its name (it often has the card's last digits) */
export function guesses({ people = [], accounts = [], file = '' }) {
  const out = new Set(), add = (...l) => { for (const x of l) if (x && String(x).length > 3) out.add(String(x)) }, ends = [...new Set((String(file).match(/\d{4,}/g) || []).map((x) => x.slice(-4)))].slice(0, 3)
  for (const a of accounts) { add(digits(a.accountNumber)); for (const [k, v] of Object.entries(a.dynamicFields || {})) if (/customer|crn|cif|user ?id|client/i.test(k)) add(String(v).trim()) }
  for (const p of people) {
    const b = birthOf(p), days = b ? [...new Map([[b.getDate(), b.getMonth(), b.getFullYear()], [b.getUTCDate(), b.getUTCMonth(), b.getUTCFullYear()]].map(([x, m, y]) => [`${x}-${m}-${y}`, { dm: two(x) + two(m + 1), y: String(y) }])).values()] : [], name = String(p.memberName || '').replace(/^(mr|mrs|ms|dr|shri|smt)\.? /i, ''), mob = digits(p.mobile).slice(-10), pan = String(p.pan || '').trim()
    const fours = [...new Set([name.replace(/[^a-z]/gi, '').slice(0, 4), ...name.split(/\s+/).map((w) => w.replace(/[^a-z]/gi, '').slice(0, 4))])].filter((x) => x.length === 4)
    for (const d of days) { add(d.dm + d.y, d.dm + d.y.slice(2)); if (mob.length === 10) add(mob.slice(-5) + d.dm + d.y.slice(2), `${d.dm}@${mob.slice(-4)}`) } if (mob.length === 10) add(mob)
    for (const f of fours) for (const n of [f.toUpperCase(), f.toLowerCase(), f[0].toUpperCase() + f.slice(1).toLowerCase()]) { for (const d of days) add(n + d.dm, n + d.dm + d.y, n + d.dm + d.y.slice(2), n + d.y); for (const e of ends) add(n + e) }
    for (const d of days) for (const e of ends) add(d.dm + d.y + e, d.dm + e); if (pan.length === 10) add(pan.toUpperCase(), pan.toLowerCase())
  }
  return [...out]
}

const NAME4 = 'the first 4 letters of your name in capitals, then the day and month you were born (RAVI1508)', BORN = 'your date of birth (15081988)', CUST = 'your Customer ID', ACC = 'your account number'
/** bank → [an account's statement, a card's]. What guides say and people report: banks change it, so the page says "usually" */
const HINT = {
  HDFC: [CUST, `${NAME4}, or the 4 letters and the card's last 4 digits`], ICICI: ['the first 4 letters of your name in small letters, then the day and month you were born (ravi1508)', 'the first 4 letters of your name in small letters, then the day and month you were born (ravi1508)'],
  SBI: [`the last 5 digits of your mobile and your date of birth as DDMMYY. From net banking: ${ACC}`], 'SBI Card': ['', 'your date of birth as DDMMYYYY, then the card\'s last 4 digits'], Axis: [NAME4, NAME4], Kotak: ['your CRN (customer number)', 'your CRN (customer number)'], 'IDFC FIRST': [BORN, 'the day and month you were born (1508)'],
  'Yes Bank': [CUST, NAME4], IndusInd: [NAME4, NAME4], Federal: [NAME4, NAME4], 'Union Bank': [NAME4], 'Bank of Baroda': [`${CUST} or your mobile number`, NAME4], Canara: [CUST], PNB: [`${ACC} or ${CUST}`], 'Indian Bank': [ACC], 'Bank of India': [ACC], IDBI: [CUST], AU: [CUST, NAME4], KVB: [CUST], UCO: ['your mobile number'], RBL: [CUST, NAME4],
  HSBC: [BORN], StanChart: [BORN], Amex: ['', NAME4], OneCard: ['', NAME4],
}
export const HINT_BANKS = Object.keys(HINT)
export const hintFor = (short) => { const h = HINT[short]; return h ? { account: h[0] || '', card: h[1] || '' } : null }
const IN_NAME = [['SBI Card', /sbi.?card/i], ['HDFC', /hdfc/i], ['ICICI', /icici/i], ['SBI', /\bsbi|state.?bank/i], ['Axis', /axis/i], ['Kotak', /kotak/i], ['IDFC FIRST', /idfc/i], ['Yes Bank', /yes.?bank/i], ['IndusInd', /indus/i], ['Federal', /federal/i], ['Union Bank', /union/i], ['Bank of Baroda', /baroda|\bbob/i], ['Canara', /canara/i], ['PNB', /\bpnb|punjab/i], ['Indian Bank', /indian.?bank/i], ['Bank of India', /bank.?of.?india|\bboi\b/i], ['IDBI', /idbi/i], ['KVB', /\bkvb|karur/i], ['UCO', /\buco/i], ['RBL', /\brbl/i], ['HSBC', /hsbc/i], ['StanChart', /standard.?chartered|\bscb/i], ['Amex', /amex|american.?express/i], ['OneCard', /one.?card/i]]
/** the bank a file's name speaks of */
export const bankInName = (file) => IN_NAME.find(([, re]) => re.test(String(file).replace(/_/g, ' ')))?.[0] || ''
