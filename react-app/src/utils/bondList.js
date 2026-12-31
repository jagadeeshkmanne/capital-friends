// A bond's facts by its ISIN (company, interest rate, how often it pays, face value, maturity date), from the open list this
// project publishes every weekday out of NSDL's own (github.com/jagadeeshkmanne/capital-friends-india-mf-data, v1/bonds).
// A bond's file is characters 4 and 5 of its ISIN, so one small file is read, once a session, and nothing about the family is sent.
// By name: companies.json has every company with bonds and the first seven characters of their ISINs.
import Fuse from 'fuse.js'

const BASE = 'https://jagadeeshkmanne.github.io/capital-friends-india-mf-data/v1/bonds'
const files = new Map()

export const isBondIsin = (s) => /^IN[A-Z0-9]{9}\d$/.test(String(s || '').trim().toUpperCase())
function file(k) {
  if (!files.has(k)) {
    const p = fetch(`${BASE}/${k}.json`).then((r) => { if (r.status === 404) return {}; if (!r.ok) throw new Error('bond list'); return r.json().then((d) => d.bonds || {}) })
    p.catch(() => files.delete(k))   // offline now: asked again next time
    files.set(k, p)
  }
  return files.get(k)
}
/** { isin, name, rate, payout, faceValue, maturityDate, perpetual } or null when the list does not have it; throws when it can't be read */
export async function lookupBond(isin) {
  const id = String(isin || '').trim().toUpperCase()
  if (!isBondIsin(id)) return null
  const b = (await file(id.slice(3, 5)))[id]
  return b ? facts(id, b) : null
}
const facts = (isin, b) => ({ isin, name: b.name || '', rate: b.rate ?? null, payout: b.pays || '', faceValue: b.face || 0, maturityDate: b.matures || '', perpetual: !!b.perpetual })

let companies = null
/** every company with bonds: [{ name, codes, n }]; throws when the list can't be read */
export function bondCompanies() {
  if (!companies) {
    companies = fetch(`${BASE}/companies.json`).then((r) => { if (!r.ok) throw new Error('company list'); return r.json() }).then((d) => {
      const by = new Map()
      for (const [name, code, n] of d.companies || []) { const c = by.get(name) || { name, codes: [], n: 0 }; c.codes.push(code); c.n += n; by.set(name, c) }
      return [...by.values()]
    })
    companies.catch(() => { companies = null })
  }
  return companies
}
let fuse = null, fuseOf = null
/** companies whose name has every word typed (from the start of a word): the ones that begin with it first, then the bigger. None: the
 *  nearest names, so a small spelling mistake still finds the company (Fuse.js, as in the fund and stock search) */
export function searchCompanies(list, q, max = 8) {
  const words = String(q || '').toLowerCase().match(/[a-z&]{2,}/g) || []
  if (!words.length) return []
  const at = (name) => { const parts = name.toLowerCase().split(/[^a-z0-9&]+/); return words.every((w) => parts.some((x) => x.startsWith(w))) ? (name.toLowerCase().startsWith(words[0]) ? 0 : 1) : -1 }
  const exact = list.map((c) => ({ c, k: at(c.name) })).filter((x) => x.k >= 0).sort((a, b) => a.k - b.k || b.c.n - a.c.n || a.c.name.localeCompare(b.c.name)).slice(0, max).map((x) => x.c)
  if (exact.length || words.join('').length < 4) return exact
  if (fuseOf !== list) { fuse = new Fuse(list, { keys: ['name'], threshold: 0.3, ignoreLocation: true, minMatchCharLength: 3 }); fuseOf = list }
  return fuse.search(words.join(' '), { limit: max }).map((r) => r.item)
}
/** what was typed: companies to open, or, with a rate or year beside the name ("Sammaan Capital 10.03% 2030"), the bonds themselves */
export async function searchBonds(q, today) {
  const list = await bondCompanies(), numbers = (String(q).match(/\d[\d.]*/g) || []).join(' ')
  if (!numbers) return { companies: searchCompanies(list, q), bonds: [] }
  const found = (await Promise.all(searchCompanies(list, q, 5).map((c) => bondsOf(c, today, numbers)))).flat()
  return { companies: found.length ? [] : searchCompanies(list, q), bonds: found.slice(0, 60) }
}
/** a company's bonds that are still running, the first to mature on top; q narrows by rate ("8.75"), year ("2028") or part of the ISIN */
export async function bondsOf(company, today, q = '') {
  const out = []
  for (const k of new Set(company.codes.map((c) => c.slice(3, 5)))) for (const [isin, b] of Object.entries(await file(k))) if (company.codes.some((c) => isin.startsWith(c)) && (b.perpetual || b.matures >= today)) out.push(facts(isin, b))
  const want = String(q).toUpperCase().match(/[A-Z0-9.]+/g) || []
  return out.filter((b) => want.every((w) => (b.rate != null && String(b.rate).startsWith(w)) || b.maturityDate.startsWith(w) || (w.length >= 3 && b.isin.includes(w)))).sort((a, b) => (a.maturityDate || '9999').localeCompare(b.maturityDate || '9999') || (a.rate || 0) - (b.rate || 0))
}
/** bonds read from a statement, with what it does not say filled in from the list (the statement's own words stay) */
export async function fillBonds(bonds) {
  return Promise.all((bonds || []).map(async (b) => {
    if (b.kind !== 'bond' || (b.rate && b.matures && b.pays && b.face)) return b
    const f = await lookupBond(b.isin).catch(() => null)
    return f ? { ...b, name: b.name || f.name, rate: b.rate || f.rate || 0, matures: b.matures || f.maturityDate, pays: b.pays || f.payout, face: b.face || f.faceValue, filled: !b.rate || !b.matures } : b
  }))
}
