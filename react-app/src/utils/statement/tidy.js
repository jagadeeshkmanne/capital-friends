// From the bank's own words to a name a person knows, and what it was for: "UPI/DR/4123…/SWIGGY/ICIC/swiggy@icici/Pay" → Swiggy, eating
// out. What was picked by hand before for the same name comes first (learned), then the shops we know (names.js), then the words in it.
// What stays unknown says so ('other'): nothing is guessed silently.
import { catOf } from '../spending.js'
import { FILLER, SHOPS, WORDS } from './names.js'

const caps = (s) => s.toLowerCase().replace(/(^|[\s.&'(-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Ltd|Pvt|Private|Limited|India|Technologies|Services?|Solutions?)\b\.?/g, (m) => m).replace(/\b(Hdfc|Icici|Sbi|Lic|Atm|Upi|Ppf|Nps|Epf|Emi|Ii|Iii|Rtc|Kfc)\b/g, (m) => m.toUpperCase())
const flat = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9@]+/g, ' ').replace(/\s+/g, ' ').trim()
/** what was picked for a name is kept apart for money paid to it and money that came from it ("arjunrao", "arjunrao+"): a friend who pays back is not
 *  groceries. Own transfers, investing and lending go both ways */
export const ruleKey = (name, into) => { const k = nameKey(name); return k && into ? `${k}+` : k }
const bothWays = (r) => ['inv', 'skip'].includes(catOf(String(r || '').split('|')[0]).is)
/** the key a name is remembered by: letters and digits only, so "Sri Balaji Ent." and "SRI BALAJI ENT" are the same */
export const nameKey = (s) => String(s || '').toLowerCase().replace(/\b(pvt|ltd|private|limited|india|mr|mrs|ms|shri|smt)\b/g, '').replace(/[^a-z0-9]/g, '').slice(0, 40)

/** who was paid or paid us, out of a UPI, NEFT, IMPS, card or ACH line */
export function partyOf(text) {
  let s = String(text || '').replace(/[\u2010-\u2015]/g, '-').replace(/\s+/g, ' ').trim()
  const vpa = /([a-z0-9][a-z0-9._-]{2,40})@([a-z][a-z0-9]{1,20})/i.exec(s.replace(/ (?=[a-z0-9._-]*@)/gi, ' '))
  s = s.replace(/^(by|to) (transfer|debit|credit|clearing)[ -]*/i, '').replace(/^(transfer|trf|fund transfer|ft|sent|received) (to|from|by)\b:? ?\d*/i, '').replace(/value d(t|ate) ?[\d/.-]+( ref ?\w+)?/gi, ' ').replace(/\bref ?(no)?\.?:? ?\w*\d\w*/gi, ' ').replace(/^(pos|pur|pcd|pca|ecom(?: pur)?|vps|vin|debit card purchase|purchase)[ /-]+(?:\d{4,6}[x*]+\d{4}|\d{4,}|[x*]{4,}\d{4})?[ /-]*/i, '')
    .replace(/(\d{2}[-/ ]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-/ ]?\d{2,4}|\d{2}[/-]\d{2}[/-]\d{2,4}|\b\d{2}:\d{2}(:\d{2})?( ?(am|pm))?)/gi, ' ')
  const parts = s.split(/\s*[/|:]\s*|\s*-{1,2}\s*(?=[A-Z0-9@])|\*|_/i).map((p) => p.trim().replace(/^[.,\s]+|[.,\s]+$/g, '')).filter(Boolean)
  const good = parts.map((p) => p.replace(/^(mr|mrs|ms|m\/s|shri|smt|dr)\.? /i, '').replace(/\b(upi|neft|imps|rtgs|nach|ach) ?(cr|dr)?\b/gi, ' ').replace(/\b[a-z]*\d[a-z0-9]{6,}\b/gi, ' ').replace(/\b[x*]{2,}\d+\b/gi, ' ').replace(/\s+/g, ' ').trim()).filter((p) => p.length > 2 && !/@/.test(p) && !FILLER.test(p) && !/^[\d\s.,#x*-]+$/i.test(p) && (p.match(/[a-z]/gi) || []).length >= 3 && !/^[a-z]{0,4}\d[a-z\d]*$/i.test(p))
  return { name: good[0] || (vpa && !/^\d+$/.test(vpa[1]) && !/^(paytmqr|bharatpe|q\d|gpay-|vyapar)/i.test(vpa[1]) ? vpa[1].replace(/[._-]?\d+$/, '').replace(/[._-]+/g, ' ') : ''), vpa: vpa ? `${vpa[1]}@${vpa[2]}`.toLowerCase() : '', rest: good.slice(1) }
}

/**
 * row: { text, amount, card (from a card's statement) }; learned: { nameKey: category }; people: the family's own names (a transfer to one is
 * an own transfer). Returns { name, cat, sure } — sure: false when nobody said it and no shop matched.
 */
export function tidy({ text, amount, card }, { learned = {}, people = [] } = {}) {
  const t = flat(text), out = amount < 0, p = partyOf(text), clean = (n) => caps(String(n).replace(/\b(bangalore|bengaluru|hyderabad|mumbai|chennai|delhi|new delhi|pune|gurgaon|gurugram|noida|kolkata|secunderabad|ind|in|blr|hyd)$/i, '').replace(/\b(356|www\.?|com)\b/gi, ' ').replace(/\+? ?\d+ [be]$/i, '').replace(/\s+/g, ' ').trim()).slice(0, 48)
  const own = (name, cat, sure = true) => ({ name, cat, sure }), rule = (n) => learned[ruleKey(n, !out)] || (bothWays(learned[ruleKey(n, out)]) ? learned[ruleKey(n, out)] : null), said = (name) => { const r = nameKey(name) && rule(name); if (!r) return null; const [cat, to] = String(r).split('|'), next = to && rule(to); return { cat: next ? String(next).split('|')[0] : cat, name: to || name } }
  // some banks cut a name after eight or ten letters ("BIGBASKE"): then it is the start of a name we know
  const cutName = flat(p.name), shop = SHOPS.find((s) => s.re.test(t)) || (cutName.length > 5 && cutName.length < 11 ? SHOPS.find((s) => s.words.some((w) => w.length > cutName.length && w.startsWith(cutName))) : undefined), name = shop?.name || clean(p.name || text.replace(/\d{6,}/g, ' ')) || 'Bank entry', by = said(name) || (p.vpa && learned[p.vpa])
  if (by) return own(by.name, by.cat)
  // what the bank itself does
  if (/\bINT(EREST)?\b ?(PD|PAID|CREDIT|CR)|^(CREDIT |SB |SAVINGS )?INTEREST\b|INT PD|CREDIT INTEREST/.test(t) && !out) return own('Savings interest', 'interest')
  if (/\bDIVIDEND\b|\bDIV\b.{0,20}(NACH|ACH|ECS)|(NACH|ACH|ECS).{0,40}\b(DIV|DIVIDEND)\b/.test(t) && !out) return own('Dividend', 'interest')
  if (out && !card && /\bATM\b|\bATW\b|\bNWD\b|\bAWB\b|\bEAW\b|CASH W(DL|ITHDRAWAL)|\bNFS\b|\bSELF CHQ\b|CARDLESS CASH/.test(t) && !/CHARGE|CHG|FEE/.test(t)) return own('Cash withdrawn', 'cash')
  if (!out && /\bSALARY\b|\bPAYROLL\b|\bSAL (CR|CREDIT|FOR)\b|\bWAGES\b|\bSTIPEND\b|\bPENSION\b/.test(t)) return own(/PENSION/.test(t) ? 'Pension' : 'Salary', 'salary')
  if (card && !out) return /PAYMENT|THANK|BBPS|AUTOPAY|REPAYMENT|NETBANKING|NEFT|IMPS|UPI/.test(t) && !/REFUND|REVERSAL|CASHBACK/.test(t) ? own('Card bill paid', 'card') : own(/CASHBACK|CASH BACK/.test(t) ? 'Cashback' : `${shop?.name || clean(p.name || text).replace(/^refund (from |of )?/i, '')} refund`, 'refund')
  if (out && !card && /CREDIT ?CARD|\bCC (BILL|PAYMENT)|CARD (BILL|PAYMENT)|\bCRED\b|CRED CLUB|BILLDK.{0,12}CARD|\bSBI ?CARDS?\b|AUTOPAY.{0,10}CARD|^CC \w+ AUTOPAY|AUTOPAY SI|\bONECARD\b|\bCHEQ\b/.test(t) && !/CHARGE|FEE/.test(t)) return own('Card bill', 'card')
  if (out && /\b(CHARGES?|CHGS?|CHRG|FEES?|PENALTY|GST|IGST|CGST|MIN ?BAL|AMC|ANNUAL FEE|FINANCE CHARGE|LATE PAYMENT|MARK ?UP|SURCHARGE)\b/.test(t) && !/SCHOOL|COLLEGE|TUITION|ACADEMY|EDUCATION|EXAM|CLASS|HOSPITAL|PASSPORT|PARKING/.test(t) && Math.abs(amount) < 6000) return own(shop?.cat === 'tax' ? shop.name : 'Bank charges', 'tax')
  const kin = people.find((n) => { const w = flat(n).split(' ').filter((x) => x.length > 2); return w.length && w.every((x) => new RegExp(`(^| )${x}( |$)`).test(t)) }); if (kin && !card) return own(out ? `To ${caps(flat(kin))}` : `From ${caps(flat(kin))}`, 'self')
  if (out && !shop && /\b(ACH|NACH|ECS)\b/.test(t) && /\b(FINANCE|FINSERV|FINCORP|FIN LTD|CAPITAL LTD|CREDIT LTD|HOUSING)\b/.test(t)) return own(clean(p.name) || 'Loan EMI', 'emi')
  if (out && /\bEMI\b|\bLOAN\b|HOUSING FIN|HOME ?LOAN|CAR ?LOAN|\bLAI\b/.test(t) && !/INSUR/.test(t)) return own(shop?.cat === 'emi' ? shop.name : /HOME|HOUSING/.test(t) ? 'Home loan EMI' : clean(p.name) || 'Loan EMI', 'emi')
  if (/\bSIP\b|\bMUTUAL\b|\bMF\b|\bFD\b|FIXED DEPOSIT|TERM DEPOSIT|\bRD\b|RECURRING DEP|\bPPF\b|SUKANYA|\bNPS\b|\bTDR\b|\bSTDR\b|SWEEP|STOCK BROK|SECURITIES|\bSGB\b|DEMAT/.test(t) && !/CHARGE|FEE/.test(t) && (!shop || shop.cat === 'invest')) return own(shop?.name || (/\bRD\b|RECURRING/.test(t) ? 'Recurring deposit' : /\bFD\b|DEPOSIT|TDR|SWEEP/.test(t) ? (out ? 'Fixed deposit' : 'Deposit matured') : /SGB/.test(t) ? 'Gold bond' : 'Mutual fund SIP'), 'invest')
  if (shop) return own(!out && shop.cat !== 'invest' ? `${shop.name} refund` : shop.name, !out ? (shop.cat === 'invest' ? 'invest' : 'refund') : shop.cat)
  if (/\bINSURANCE\b|\bPREMIUM\b|\bPOLICY\b/.test(t) && out) return own(clean(p.name) || 'Insurance premium', 'insurance')
  if (!out) return /REFUND|REVERSAL|REVERSED|CASH ?BACK|RETURN(ED)?\b/.test(t) ? own(`${clean(p.name) || 'Refund'}`, 'refund') : own(name, 'income', false)
  const said2 = flat([p.name, ...p.rest].join(' ')), word = WORDS.find(([, re]) => re.test(said2)) || WORDS.find(([, re]) => re.test(t.replace(/@|\b(DR|CR|UPI|UPIAR|UPIAB|P2M|P2A|TO|BY|TRANSFER)\b/g, ' '))); return word ? own(name, word[0]) : own(name, 'other', false)
}

/** a one-off: a big spend of a kind that is not the same every month, from a name that is not there in another month */
export function oneOffs(rows, known = []) {
  const months = new Map(); for (const e of [...known, ...rows]) { const k = nameKey(e.name); if (!months.has(k)) months.set(k, new Set()); months.get(k).add(e.date.slice(0, 7)) }
  return rows.map((e) => ({ ...e, one: e.one ?? (e.amount < 0 && ((e.cat === 'trips' && -e.amount >= 3000) || (-e.amount >= 15000 && ['shopping', 'health', 'fun', 'eating', 'other', 'bills', 'fuel', 'insurance', 'tax', 'kids'].includes(e.cat))) && months.get(nameKey(e.name)).size < 2) }))
}
