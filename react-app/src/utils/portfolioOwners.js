/**
 * Whose is a portfolio? A mutual fund portfolio carries no owner of its own (the backend sends ownerId: ''): it is the member of its investment
 * account. The sheet names that account by its id or, for portfolios made in the app and by the statement import, by its name of that day:
 * "Ravi Coin - Zerodha". The account may have another name or platform by now, so the text is matched in several ways, the surest first.
 * Used by the app's data store (DataContext), the pages, and the family email's goals and safety plan (src/server), so all see the same owners.
 */
const flat = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim().replace(/ -$/, '')

/** the investment account a portfolio belongs to, or null */
export function accountOf(p, accounts) {
  const key = flat(p?.investmentAccountId), l = accounts || []; if (!key) return null
  const named = l.filter((a) => flat(a.accountName)), best = (q) => q.sort((x, y) => flat(y.accountName).length - flat(x.accountName).length)[0]
  const sure = l.find((a) => flat(a.accountId) === key) || named.find((a) => flat(`${a.accountName} - ${a.platformBroker || ''}`) === key) || l.find((a) => a.accountClientId && flat(a.accountClientId) === key)
    || named.find((a) => flat(a.accountName) === key) || best(named.filter((a) => key.startsWith(`${flat(a.accountName)} - `)))
  if (sure) return sure
  // the account has a new name: the ones on the same platform, when they are all the same person's
  const at = key.lastIndexOf(' - '), same = at > 0 ? l.filter((a) => flat(a.platformBroker) === key.slice(at + 3)) : []
  return same.length && same.every((a) => a.memberId === same[0].memberId) ? same[0] : null
}

/** the member an id or a name means, or null */
const memberOf = (v, people) => { const k = flat(v); return k ? people.find((m) => flat(m.memberId) === k) || people.find((m) => flat(m.memberName) === k) || null : null }
/** the only member whose first name is in a text, or null: an account is mostly called after its person */
function personIn(text, people) {
  const said = new Set(flat(text).split(/[^\p{L}\p{N}]+/u)), hit = people.filter((m) => { const w = flat(m.memberName).split(' ')[0]; return w.length > 2 && said.has(w) })
  return hit.length === 1 ? hit[0] : null
}

/** the portfolios with ownerId and ownerName. An owner already set wins when it is a member of the family; every portfolio is kept */
export function withPortfolioOwners(portfolios, investmentAccounts, members) {
  if (!portfolios) return portfolios
  const people = members || []
  return portfolios.map((p) => {
    const own = memberOf(p.ownerId, people); if (own) return own.memberId === p.ownerId && p.ownerName ? p : { ...p, ownerId: own.memberId, ownerName: p.ownerName || own.memberName || '' }
    const a = accountOf(p, investmentAccounts), m = (a && (memberOf(a.memberId, people) || memberOf(a.memberName, people))) || (a?.memberId ? null : personIn(p.investmentAccountId, people))
    if (m) return { ...p, ownerId: m.memberId, ownerName: p.ownerName || m.memberName || '' }
    return p.ownerId || !a?.memberId ? p : { ...p, ownerId: a.memberId, ownerName: p.ownerName || a.memberName || '' }
  })
}
