/**
 * MF portfolios carry no owner of their own (the backend sends ownerId: ''): the owner is the investment account's
 * member. Every portfolio is kept, and an owner already set wins. Used by the app's data store (DataContext) and by
 * the family email's goals (src/server/goalsForEmail.js), so both see the same owners.
 */
export function withPortfolioOwners(mfPortfolios, investmentAccounts, members) {
  if (!mfPortfolios) return mfPortfolios
  const accounts = investmentAccounts || [], people = members || []
  return mfPortfolios.map((p) => {
    if (p.ownerId) return p
    let a = accounts.find((x) => x.accountId === p.investmentAccountId)
    if (!a && p.investmentAccountId) a = accounts.find((x) => `${x.accountName} - ${x.platformBroker}` === p.investmentAccountId)
    if (!a) return p
    const m = people.find((x) => x.memberId === a.memberId)
    return { ...p, ownerId: a.memberId || '', ownerName: p.ownerName || m?.memberName || '' }
  })
}
