// Which bank a statement is from, by what is printed above its table (the lines of the table name other people's banks too).
// Credits. The layouts our reader (read.js) copes with were learned from these open source projects, with thanks:
//   karcha (Md. Rayhan), bank-statement-parser and cc-parser (Akhil Narang), Card-Statement-Analyser / StmtForge (Madhav), Bank_statement_analysis
//   (sakuninfinix), indian-bank-statement-parser (Parth Devariya) and (Ketan Pundir), all MIT; indian-bank-statement-parser (raptar231), Apache 2.0.

/** [name, its short name, in the text, its IFSC letters] */
const BANKS = [
  ['OneCard', 'OneCard', /\bone ?card\b|one credit card statement/i], ['Scapia', 'Scapia', /\bscapia\b/i], ['Jupiter', 'Jupiter', /\bjupiter\b|\bedge\b.{0,30}\bcsb\b/i], ['slice', 'slice', /\bslice\b/i, 'NESF'], ['American Express', 'Amex', /american express|\bamex\b/i],
  ['SBI Card', 'SBI Card', /\bsbi ?cards?\b|sbicard/i], ['State Bank of India', 'SBI', /state bank of india|\bsbi\b|onlinesbi|\byono\b/i, 'SBIN'], ['HDFC Bank', 'HDFC', /hdfc ?bank/i, 'HDFC'], ['ICICI Bank', 'ICICI', /icici ?bank/i, 'ICIC'], ['Axis Bank', 'Axis', /axis ?bank/i, 'UTIB'],
  ['Kotak Mahindra Bank', 'Kotak', /kotak/i, 'KKBK'], ['IDFC FIRST Bank', 'IDFC FIRST', /idfc ?first/i, 'IDFB'], ['YES Bank', 'Yes Bank', /\byes ?bank\b/i, 'YESB'], ['IndusInd Bank', 'IndusInd', /indus ?ind/i, 'INDB'], ['Federal Bank', 'Federal', /federal bank/i, 'FDRL'],
  ['Union Bank of India', 'Union Bank', /union bank of india/i, 'UBIN'], ['Union Bank of India', 'Union Bank', /andhra bank|corporation bank/i, 'ANDB'], ['Bank of Baroda', 'Bank of Baroda', /bank of baroda|\bbobcard\b|bob world/i, 'BARB'], ['Canara Bank', 'Canara', /canara bank/i, 'CNRB'], ['Punjab National Bank', 'PNB', /punjab national bank|\bpnb\b/i, 'PUNB'],
  ['Bank of India', 'Bank of India', /(?<!union |state )\bbank of india\b/i, 'BKID'], ['Indian Bank', 'Indian Bank', /\bindian bank\b|allahabad bank/i, 'IDIB'], ['Indian Overseas Bank', 'IOB', /indian overseas bank/i, 'IOBA'], ['Central Bank of India', 'Central Bank', /central bank of india/i, 'CBIN'], ['UCO Bank', 'UCO', /\buco bank\b/i, 'UCBA'],
  ['Bank of Maharashtra', 'Maharashtra', /bank of maharashtra/i, 'MAHB'], ['IDBI Bank', 'IDBI', /\bidbi\b/i, 'IBKL'], ['RBL Bank', 'RBL', /\brbl bank\b/i, 'RATN'], ['AU Small Finance Bank', 'AU', /\bau small finance|au ?bank/i, 'AUBL'], ['Bandhan Bank', 'Bandhan', /bandhan bank/i, 'BDBL'], ['South Indian Bank', 'South Indian', /south indian bank/i, 'SIBL'],
  ['Karnataka Bank', 'Karnataka', /karnataka bank/i, 'KARB'], ['Karur Vysya Bank', 'KVB', /karur vysya/i, 'KVBL'], ['City Union Bank', 'City Union', /city union bank/i, 'CIUB'], ['Tamilnad Mercantile Bank', 'TMB', /tamil ?nad mercantile/i, 'TMBL'], ['DCB Bank', 'DCB', /\bdcb bank\b/i, 'DCBL'], ['CSB Bank', 'CSB', /\bcsb bank\b/i, 'CSBK'],
  ['Equitas Small Finance Bank', 'Equitas', /equitas/i, 'ESFB'], ['Ujjivan Small Finance Bank', 'Ujjivan', /ujjivan/i, 'UJVN'], ['Suryoday Small Finance Bank', 'Suryoday', /suryoday/i, 'SURY'], ['HSBC', 'HSBC', /\bhsbc\b/i, 'HSBC'], ['Standard Chartered Bank', 'StanChart', /standard chartered/i, 'SCBL'], ['DBS Bank', 'DBS', /\bdbs bank\b|digibank|digisavings/i, 'DBSS'], ['Citibank', 'Citi', /\bciti ?bank\b/i, 'CITI'],
  ['India Post Payments Bank', 'IPPB', /india post payments/i, 'IPOS'], ['Airtel Payments Bank', 'Airtel Bank', /airtel payments/i, 'AIRP'], ['Kerala Gramin Bank', 'Kerala Gramin', /kerala gramin/i, 'KLGB'], ['Telangana Grameena Bank', 'Telangana Grameena', /telangana gramee?na/i], ['Saraswat Bank', 'Saraswat', /saraswat/i, 'SRCB'], ['Paytm Payments Bank', 'Paytm Bank', /paytm payments/i, 'PYTM'],
].map(([name, short, re, ifsc]) => ({ name, short, re, ifsc }))
/** the short name an account's own name begins with: "HDFC ••1234" → HDFC, "SBI Card ••9876" → SBI Card. '' when it is called something else */
export const shortIn = (name) => { const n = String(name || '').toLowerCase(); return BANKS.map((b) => b.short).filter((s) => n.startsWith(s.toLowerCase()) && !/[a-z]/.test(n[s.length] || '')).sort((a, b) => b.length - a.length)[0] || '' }
/** a bank's short name from the name a person typed: "State Bank of India" → SBI, "hdfc" → HDFC, "My Co-op Bank" → My Co-op */
export const shortOf = (name) => { const n = String(name || '').trim(), b = BANKS.find((x) => x.short.toLowerCase() === n.toLowerCase()) || BANKS.find((x) => x.re.test(n) || x.re.test(`${n} bank`)); return b ? b.short : n.replace(/(?<!^)\s*\b(bank|ltd\.?|limited)\b/gi, '').trim() || 'Account' }
export const BANK_NAMES = [...new Set(BANKS.map((b) => b.name))]
/** top: what is printed above the table (and the page's foot); its own IFSC counts most, then the name that comes first */
export function bankOf(top) {
  const text = String(top || ''), code = /\b([A-Z]{4})0[A-Z0-9]{6}\b/.exec(text)?.[1], card = BANKS.slice(0, 6).find((b) => b.re.test(text)); if (card) return card
  const byCode = code && BANKS.find((b) => b.ifsc === code); if (byCode) return byCode
  return BANKS.map((b) => ({ b, at: text.search(b.re) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at)[0]?.b || null
}
/** a credit card's statement, not an account's */
export const isCardText = (t) => /credit card|card ?member|total (amount|payment) due|minimum (amount|payment) due|payment due date|credit limit/i.test(t) && !/statement of (account|transactions in saving)|savings? (account|a\/c)|account type|opening balance.{0,80}closing balance.{0,80}withdraw/i.test(String(t).slice(0, 1600))
/** the last four digits of the account or card */
export function lastFour(t, card) {
  const s = String(t || ''), at = card ? /card (?:no|number|ending)?[^\d*x]{0,14}((?:[\dx*]{2,}[ -]?){2,6}\d{2,5})\b/i.exec(s) : /(?:a\/c|account|acct)\.? ?(?:no|number|num)?[^\d*x]{0,22}([\dx*]{2,}[\dx* -]{2,24}\d{3,})\b/i.exec(s)
  const any = at || /\b((?:[\dx*]{2,6}[ -])*(?:[x*]{2,}[ -]?)+(?:[\dx*]{4}[ -])?\d{3,5})\b/i.exec(s); return any ? any[1].replace(/\D/g, '').slice(-4) : ''
}
