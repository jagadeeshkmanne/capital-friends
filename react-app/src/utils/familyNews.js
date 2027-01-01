// The RBI and SEBI news that concerns this family. The list is public (capital-friends-india-mf-data, v1/news, read six times a day);
// what they hold is compared with it here, on their own device or in their own server copy, so nobody learns what they hold:
//   gold bonds by their series · banks where they have money · a home loan and deposits, for RBI's rate decision · companies whose
//   shares or bonds they have · the fund houses of their funds
// Plain data in, plain data out: the News page, Home and the notification (server/push.js) use the same.
import { kindOf } from './otherKinds.js'
import { isHeld } from './held.js'
import { goldBondOf } from './goldBonds.js'
import { shortOf, BANK_NAMES } from './statement/banks.js'
import { dynOf } from './autoReminders.js'

const txt = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const KNOWN = new Set(BANK_NAMES.map((n) => shortOf(n)))
const PLAIN = new Set(['the', 'ltd', 'limited', 'pvt', 'private', 'company', 'co', 'corporation', 'corp', 'india', 'indian', 'of', 'and', 'for', 'inc', 'plc', 'ms'])
const COOP = new Set(['bank', 'coop', 'urban', 'sahakari', 'maryadit', 'niyamit', 'nagari', 'nagrik', 'credit', 'society'])
const words = (s, drop) => txt(s).toLowerCase().split(',')[0].replace(/\([^)]*\)/g, ' ').replace(/co-?\s?operative|\bco-?op\b/g, 'coop').replace(/&/g, ' and ').replace(/[^a-z0-9 ]/g, ' ').split(' ').filter((w) => w && !PLAIN.has(w) && !drop?.has(w))
/** the same company: the longer name begins with the words of the shorter one; one word alone must be the whole name */
export function sameCompany(a, b, drop) {
  const x = words(a, drop), y = words(b, drop), [s, l] = x.length <= y.length ? [x, y] : [y, x]
  return s.length > 0 && (s.length > 1 || l.length === 1) && s.every((w, i) => l[i] === w)
}
/** the same bank, by the names people use (SBI, State Bank of India), or by its words for the small ones */
export function sameBank(a, b) { const x = shortOf(txt(a).split(',')[0]), y = shortOf(txt(b).split(',')[0]); return KNOWN.has(x) || KNOWN.has(y) ? x === y : sameCompany(a, b, COOP) }

/** what the family holds, as far as news is about it */
export function heldBy({ otherInvestments = [], stockHoldings = [], bankAccounts = [], liabilities = [], mfHoldings = [] }) {
  const other = (otherInvestments || []).filter(isHeld), of = (k) => other.filter((i) => kindOf(i) === k), live = (x) => !x?.status || x.status === 'Active'
  const gold = other.filter((i) => /gold bond|\bsgb\b/i.test(i.investmentType || '')).map((i) => { const d = dynOf(i), b = goldBondOf(d.isin), m = /(\d{4}-\d{2})\s*(?:Series)?\s*([IVX]+)\b/i.exec(`${i.investmentName} ${i.notes || ''}`); return { series: b?.series || (m ? `${m[1]} ${m[2].toUpperCase()}` : ''), grams: Number(d.weightGrams || d.units) || 0, who: i.familyMemberName || '' } }).filter((g) => g.series)
  const inBank = (i) => txt(i.investmentName).replace(/\b(fd|rd|fds|fixed deposit|recurring deposit|deposits?|ppf|savings?|account|a\/c|bank fd)\b/gi, ' ').replace(/[-–·].*$/, (m) => (/[a-z]/i.test(txt(m).replace(/^[-–·]\s*/, '')) && /^[-–·]?\s*$/.test(txt(i.investmentName).split(/[-–·]/)[0].replace(/\b(fd|rd|ppf)\b/gi, '')) ? m.replace(/^[-–·]/, '') : ''))
  return {
    gold, banks: [...(bankAccounts || []).filter(live).map((b) => ({ name: txt(b.bankName), what: 'account' })), ...of('deposits').map((i) => ({ name: txt(inBank(i)), what: 'deposit' })), ...other.filter((i) => /^ppf|cash|saving/i.test(i.investmentType || '') && !/scheme|samriddhi|certificate/i.test(i.investmentType || '')).map((i) => ({ name: txt(inBank(i)), what: 'account' }))].filter((b) => b.name),
    companies: [...(stockHoldings || []).filter((s) => Number(s.quantity) > 0).map((s) => ({ name: txt(s.companyName || s.stockName || s.symbol), what: 'shares' })), ...of('bonds').map((i) => ({ name: txt(i.investmentName).replace(/\s*\d+(\.\d+)?\s*%.*$/, '').replace(/\b(19|20)\d{2}\b/g, ' ').replace(/\b(ncd|bonds?|debentures?)\b/gi, ' '), what: 'bond' }))].filter((c) => c.name),
    houses: [...new Set((mfHoldings || []).filter((h) => Number(h.units) > 0).map((h) => txt(h.fundName || h.schemeName)))].filter(Boolean),
    homeLoan: (liabilities || []).some((l) => live(l) && Number(l.outstandingBalance) > 0 && /home|housing|mortgage|property/i.test(`${l.liabilityType || ''} ${l.loanType || ''}`)),
    deposits: of('deposits').length > 0, savingsBonds: other.some((i) => /floating rate|rbi (savings )?bond|\bfrsb\b/i.test(`${i.investmentType} ${i.investmentName}`)), funds: (mfHoldings || []).some((h) => Number(h.units) > 0),
  }
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], day = (iso) => (iso ? `${Number(iso.slice(8))} ${MON[Number(iso.slice(5, 7)) - 1]}` : '')
const rupees = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`, pct = (n) => `${Number(n).toFixed(2)}%`
const short = (name) => txt(name).split(',')[0].replace(/^the\s+/i, '').replace(/\s+(ltd|limited)\.?$/i, '')
/** one release in plain words for this family: { title, text, about, act (it needs a look), worth (rupees, for the page only) }, or null */
function inWords(x, h) {
  if (x.kind === 'gold') {
    const mine = h.gold.filter((g) => x.series?.includes(g.series)); if (!mine.length) return null
    const grams = mine.reduce((s, g) => s + g.grams, 0), name = `Gold bond ${mine[0].series.replace(' ', ' Series ')}`, at = x.price ? `: ${rupees(x.price)} a gram` : ''
    return x.what === 'final' ? { act: true, about: 'Your gold bond', title: `${name} is paid out${at}`, text: `${x.due ? `On ${day(x.due)}, ` : ''}${x.due ? 'into' : 'Into'} the bank account linked to the bond. It earns nothing after that.`, worth: x.price * grams || 0, grams }
      : { act: false, about: 'Your gold bond', title: `${name}, early exit${at}`, text: 'RBI’s price for those who asked to be paid early. The next chance comes in six months.', worth: x.price * grams || 0, grams }
  }
  if (x.kind === 'bank') {
    const bank = h.banks.find((b) => sameBank(b.name, x.name)), firm = bank ? null : h.companies.find((c) => sameCompany(c.name, x.name)), who = short(x.name); if (!bank && !firm) return null
    const about = bank ? (h.banks.some((b) => b.what === 'deposit' && sameBank(b.name, x.name)) ? 'A bank where you have a deposit' : 'Your bank') : `You have its ${firm.what}`
    return { fined: { act: false, about, title: `RBI fined ${who}`, text: bank ? 'It broke one of RBI’s rules. A fine like this does not touch your money there.' : 'It broke one of RBI’s rules. Read what it was.' },
      limits: { act: true, about, title: `RBI has put limits on ${who}`, text: 'Taking money out may be restricted. Read RBI’s order, and check your money there.' },
      closed: { act: true, about, title: `RBI cancelled the licence of ${who}`, text: 'Deposits are insured by DICGC up to a limit. Read RBI’s order for what to do next.' },
      lifted: { act: false, about, title: `RBI removed its limits on ${who}`, text: 'The bank can work as usual again.' } }[x.act] || null
  }
  if (x.kind === 'rate') {
    if (!h.homeLoan && !h.deposits) return null
    const loan = h.homeLoan, at = x.repo ? ` ${x.move === 'same' ? 'at' : 'to'} ${pct(x.repo)}` : ''
    return { down: { act: loan, about: loan ? 'Your home loan' : 'Your deposits', title: `RBI cut the repo rate${at}`, text: loan ? 'A home loan linked to the repo rate gets cheaper, usually within three months.' : 'Banks may pay less on new deposits. A running FD keeps its own rate.' },
      up: { act: loan, about: loan ? 'Your home loan' : 'Your deposits', title: `RBI raised the repo rate${at}`, text: loan ? 'A home loan linked to the repo rate gets costlier, usually within three months.' : 'Banks may pay more on new deposits. A running FD keeps its own rate.' },
      same: { act: false, about: loan ? 'Your home loan' : 'Your deposits', title: `RBI kept the repo rate${at}`, text: loan ? 'Nothing changes for a loan linked to it.' : 'Nothing changes for your deposits.' } }[x.move] || { act: false, about: loan ? 'Your home loan' : 'Your deposits', title: 'RBI’s rate decision is out', text: 'Read what it decided on the repo rate.' }
  }
  if (x.kind === 'savings') return h.savingsBonds ? { act: false, about: 'Your RBI savings bonds', title: `RBI savings bonds pay ${x.rate ? pct(x.rate) : 'a new rate'}`, text: 'The interest of Floating Rate Savings Bonds for the next six months.' } : null
  if (x.kind === 'order') {
    let firm = null; const name = (x.names || []).find((n) => { firm = h.companies.find((c) => sameCompany(c.name, n)); return firm || (/asset management|mutual fund|trustee/i.test(n) && h.houses.some((f) => words(f)[0] === words(n)[0])) })
    return name ? { act: true, about: firm ? `You have its ${firm.what}` : 'The fund house of your fund', title: `SEBI order about ${short(name)}`, text: 'Read what SEBI decided, on its own page.' } : null
  }
  return null
}

/** items: the public list; held: heldBy(…). { mine: about what they hold, all: everything else, as RBI and SEBI wrote it }, the newest first */
export function newsFor(items, held) {
  const mine = [], all = []
  for (const x of items || []) { const w = inWords(x, held); if (w) mine.push({ id: x.id, by: x.by, on: x.on, kind: x.kind, url: x.url, said: x.title, ...w }); else all.push({ id: x.id, by: x.by, on: x.on, kind: x.kind, url: x.url, title: x.title }) }
  return { mine, all }
}

/** The notification, at most one a day: what came in the last four days about what they hold and was not sent yet. seen: the ids already
 *  sent. { msg: null or { title, body, url, kind }, seen }: what needs a look comes first */
export function newsPush(mine, seen = [], now = new Date()) {
  const had = new Set(seen), from = new Date(+now - 4 * 864e5 + 5.5 * 3600e3).toISOString().slice(0, 10), fresh = mine.filter((x) => x.on >= from && !had.has(x.id)).sort((a, b) => Number(b.act) - Number(a.act) || (a.on < b.on ? 1 : -1))
  if (!fresh.length) return { msg: null, seen }
  const next = [...fresh.map((x) => x.id), ...seen].slice(0, 200), one = fresh.length === 1 ? fresh[0] : null
  return { msg: { kind: 'news', url: '/news', title: one ? one.title : `${fresh.length} things about what you hold`, body: one ? one.text : fresh.slice(0, 4).map((x) => `• ${x.title}`).join('\n') }, seen: next }
}
