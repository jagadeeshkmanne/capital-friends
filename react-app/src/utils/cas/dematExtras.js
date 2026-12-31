// Bonds, gold bonds and NPS read from a CDSL / NSDL statement (dematBonds.js) → what goes to Other Investments: a new
// entry, or the one the family already has (found by its ISIN, or the person's NPS account), brought up to date. What the
// person typed there (what they paid, the name, the notes) stays.
import { matchScheme } from '../nps'
import { kindOf } from '../otherKinds'
import { isHeld } from '../held'

const dynOf = (i) => { try { let d = i?.dynamicFields || {}; if (typeof d === 'string') d = JSON.parse(d); if (typeof d === 'string') d = JSON.parse(d); return d && typeof d === 'object' ? d : {} } catch { return {} } }
const SMALL = /^(Of|And|The|For)$/
/** "SAMMAAN CAPITAL LIMITED 10.03% SR-IV 2030" → "Sammaan Capital 10.03% SR-IV 2030" */
export const bondName = (s) => String(s || '').replace(/\b(LIMITED|LTD)\b\.?/gi, ' ').replace(/\s+/g, ' ').trim().toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (m) => m.toUpperCase()).split(' ').map((w, i) => (i && SMALL.test(w) ? w.toLowerCase() : /^(Ncd|Sr|Sgb|Nhai|Rec|Pfc|Irfc|Hudco|Sbi|Hdfc|Iifl|Lic|Nabard)\b/i.test(w) ? w.toUpperCase() : w)).join(' ').slice(0, 70)
const r2 = (v) => Math.round(v * 100) / 100, near = (a, b) => Math.abs((Number(a) || 0) - b) < 1

// is a bond typed by hand (no ISIN) this one of the statement? The company's first word, the rate, the maturity, how many, the value
const word = (s) => (String(s || '').toLowerCase().match(/[a-z]{3,}/g) || []).filter((w) => !['the', 'bond', 'bonds', 'ncd', 'limited', 'ltd', 'gold', 'sovereign', 'sgb'].includes(w))
function sameBond(i, b) {
  const d = dynOf(i), mine = word(i.investmentName), first = word(b.name)[0], year = (v) => (/\d{4}/.exec(String(v || '')) || [''])[0], typedYear = year(d.maturityDate) || (/\b20\d\d\b/.exec(i.investmentName || '') || [''])[0]
  let k = 0
  if (first && mine.includes(first)) k += 2
  if (b.rate && (Number(d.interestRate) === b.rate || String(i.investmentName || '').includes(`${b.rate}%`))) k += 2
  if (b.matures && typedYear && typedYear === b.matures.slice(0, 4)) k += 1
  if (Number(d.units || (b.kind === 'gold' ? d.weightGrams : 0)) === b.qty) k += 2
  if (Math.abs((Number(i.currentValue) || 0) / b.value - 1) < 0.1) k += 1
  return k
}

/** one entry for each: { key, kind: 'bond' | 'gov' | 'gold' | 'nps', name, value, had (the entry it updates), missing (what the
 *  statement does not say: 'rate', 'matures'), same (nothing new), older (the app has a later one), unknown (NPS schemes not in
 *  the list), ask (one typed by hand that looks like it: { id, name }), build(paid, { rate, matures }) }. links: { key: '' } says it is not that one */
export function extrasOf({ bonds = [], nps = null }, { list = [], owner = '', ownerName = '', asOf = '', source = 'statement', npsRows = null, links = {} }) {
  const mine = list.filter((i) => isHeld(i) && i.familyMemberId === owner), from = `From ${source}`
  const byIsin = (b) => mine.find((i) => dynOf(i).isin === b.isin || String(i.notes || '').includes(b.isin)) || null, known = new Set(bonds.map(byIsin).filter(Boolean).map((i) => i.investmentId))
  const typed = mine.filter((i) => !dynOf(i).isin && !known.has(i.investmentId) && (kindOf(i) === 'bonds' || /gold bond|sgb/i.test(i.investmentType || ''))), taken = new Set()
  const out = bonds.map((b) => {
    const gold = b.kind === 'gold', exact = byIsin(b)
    const like = exact ? null : typed.filter((i) => !taken.has(i.investmentId) && (kindOf(i) === 'gold') === gold).map((i) => ({ i, k: sameBond(i, b) })).filter((x) => x.k >= 3).sort((x, y) => y.k - x.k)[0]?.i || null
    if (like) taken.add(like.investmentId)
    const had = exact || (like && links[b.isin] !== '' ? like : null), dyn = had ? dynOf(had) : {}
    const type = gold ? 'Sovereign Gold Bond' : 'Bonds', name = had && kindOf(had) !== 'shares' ? had.investmentName : bondName(b.name) || b.isin
    const fields = { ...dyn, isin: b.isin, units: b.qty, price: b.price, priceOn: asOf, ...(b.face ? { faceValue: b.face } : {}), ...(b.rate ? { interestRate: b.rate } : {}), ...(b.pays ? { payout: b.pays } : {}), ...(b.matures ? { maturityDate: b.matures } : {}), ...(gold ? { weightGrams: b.qty, purity: '24K' } : {}) }
    const missing = gold ? [] : [!fields.interestRate && 'rate', !fields.maturityDate && 'matures'].filter(Boolean)
    const same = !!had && Number(dyn.units) === b.qty && near(had.currentValue, b.value) && !(b.rate && !dyn.interestRate) && !(b.matures && !dyn.maturityDate), older = !!had && !!dyn.priceOn && !!asOf && String(dyn.priceOn) > asOf
    return { key: b.isin, kind: b.kind, name, qty: b.qty, price: b.price, value: b.value, rate: fields.interestRate || 0, matures: fields.maturityDate || '', pays: fields.payout || '', had, ask: like ? { id: like.investmentId, name: like.investmentName } : null, missing, same, older,
      build: (paid, fix = {}) => ({ ...(had || {}), investmentType: type, investmentCategory: gold ? 'Gold' : 'Debt', investmentName: name, investedAmount: Number(paid) > 0 ? Number(paid) : Number(had?.investedAmount) || 0, currentValue: r2(b.value), dynamicFields: { ...fields, ...(Number(fix.rate) > 0 ? { interestRate: Number(fix.rate) } : {}), ...(fix.matures ? { maturityDate: fix.matures } : {}) }, notes: had?.notes || from }) }
  })
  if (nps?.schemes?.length) {
    const had = mine.find((i) => kindOf(i) === 'nps') || null, dyn = had ? dynOf(had) : {}
    const found = nps.schemes.map((s) => ({ ...s, row: npsRows ? matchScheme(npsRows, s.name, '', s.nav) : null })), all = found.every((s) => s.row), value = r2(nps.schemes.reduce((t, s) => t + s.value, 0))
    out.push({ key: 'nps', kind: 'nps', name: had?.investmentName || `NPS${ownerName ? ` – ${ownerName.split(' ')[0]}` : ''}`, value, had, schemes: found, unknown: found.filter((s) => !s.row).length, missing: [], same: !!had && near(had.currentValue, value) && JSON.stringify((dyn.schemes || []).map((s) => [s.id, s.units])) === JSON.stringify(found.map((s) => [s.row?.id, s.units])), older: !!had && !!dyn.unitsOn && !!asOf && String(dyn.unitsOn) > asOf,
      // units only when every scheme is known: half of them would show half the value
      build: (paid) => ({ ...(had || {}), investmentType: 'NPS', investmentCategory: 'Debt', investmentName: had?.investmentName || `NPS${ownerName ? ` – ${ownerName.split(' ')[0]}` : ''}`, investedAmount: Number(paid) > 0 ? Number(paid) : Number(had?.investedAmount) || 0, currentValue: value,
        dynamicFields: { ...dyn, ...(all ? { schemes: found.map((s) => ({ id: s.row.id, units: s.units })), unitsOn: asOf } : {}) }, notes: had?.notes || from }) })
  }
  return out
}

/** bonds this person has from an earlier statement that are not in this one: matured or sold. A statement covers every demat
 *  account of a PAN, so a bond that is still held is in it. Bonds typed by hand and never seen in a statement are left alone,
 *  and so is everything when this statement is older than the one they came from. */
export function goneFrom({ bonds = [], nps = null }, { list = [], owner = '', asOf = '' }) {
  const here = new Set(bonds.map((b) => b.isin)), mine = list.filter((i) => isHeld(i) && i.familyMemberId === owner)
  // NPS typed as more than one entry (Tier 1, Tier 2): the statement has all of it, and it goes to the first; the others would count it twice
  const more = nps?.schemes?.length ? mine.filter((i) => kindOf(i) === 'nps').slice(1) : []
  return more.map((i) => ({ key: `gone:${i.investmentId}`, i, name: i.investmentName, value: Number(i.currentValue) || 0, matures: '', matured: false, merged: true, build: () => ({ ...i, familyMember: i.familyMemberId, status: 'Inactive', notes: [i.notes, `Joined with the other NPS entry, statement of ${asOf}`].filter(Boolean).join(' · ') }) })).concat(mine.flatMap((i) => {
    const d = dynOf(i)
    if (!d.isin || !d.priceOn || here.has(d.isin) || !asOf || String(d.priceOn) >= asOf || !['bonds', 'gold'].includes(kindOf(i))) return []
    const matured = !!d.maturityDate && String(d.maturityDate).slice(0, 10) <= asOf
    return [{ key: `gone:${i.investmentId}`, i, name: i.investmentName, value: Number(i.currentValue) || 0, matures: d.maturityDate || '', matured, build: () => ({ ...i, familyMember: i.familyMemberId, status: matured ? 'Matured' : 'Sold', notes: [i.notes, `Not in the statement of ${asOf}`].filter(Boolean).join(' · ') }) }]
  }))
}
