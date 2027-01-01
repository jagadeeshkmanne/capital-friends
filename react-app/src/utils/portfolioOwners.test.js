import { describe, expect, it } from 'vitest'
import { accountOf, withPortfolioOwners } from './portfolioOwners'
import { resolvePortfolioOwners } from './fundsDashboard'

const members = [{ memberId: 'FM-001', memberName: 'Ravi Kumar Verma' }, { memberId: 'FM-002', memberName: 'Ananya Verma' }, { memberId: 'FM-003', memberName: 'Diya Verma' }]
const accounts = [
  { accountId: 'IA-001', accountName: 'Ravi', platformBroker: 'Zerodha Coin', memberId: 'FM-001', accountClientId: 'IHJ411' }, { accountId: 'IA-002', accountName: 'Ananya CAMS', platformBroker: '', memberId: 'FM-002' },
  { accountId: 'IA-003', accountName: 'Ravi HUF', platformBroker: 'Groww', memberId: 'FM-001' }, { accountId: 'IA-004', accountName: 'Diya kids', platformBroker: 'Groww', memberId: 'FM-003' }, { accountId: 'IA-005', accountName: 'Old sheet', platformBroker: 'MFU', memberId: 'ananya verma', memberName: 'Ananya Verma' }]
const who = (v, more) => withPortfolioOwners([{ portfolioId: 'P', ownerId: '', investmentAccountId: v, ...more }], accounts, members)[0].ownerId

describe('whose is a portfolio', () => {
  it('finds the account by its id, its name with the platform, its client id or its name, whatever the spaces and capitals', () => {
    for (const v of ['IA-001', ' ia-001 ', 'Ravi - Zerodha Coin', 'ravi  -  ZERODHA COIN', 'IHJ411', 'Ravi']) expect(accountOf({ investmentAccountId: v }, accounts)?.accountId, v).toBe('IA-001')
    for (const v of ['Ananya CAMS - ', 'Ananya CAMS -', 'Ananya CAMS', 'Ananya CAMS - undefined']) expect(who(v), v).toBe('FM-002')
  })
  it('still finds it when the platform or the account’s name was changed later', () => {
    expect(who('Ravi HUF - ET Money')).toBe('FM-001'); expect(accountOf({ investmentAccountId: 'Ravi HUF - ET Money' }, accounts).accountId).toBe('IA-003')   // the longest name, not "Ravi"
    expect(who('Coin of papa - Zerodha Coin')).toBe('FM-001')   // the only account on that platform
    expect(who('Something - Groww')).toBe('')                     // two persons have one there: not guessed
    expect(who('Diya SIP - Closed App')).toBe('FM-003')           // named after one member only
    expect(who('Verma family - Closed App')).toBe('')
  })
  it('understands a member’s name in place of an id, and keeps an owner that is right', () => {
    expect(who('IA-005')).toBe('FM-002'); expect(who('IA-001', { ownerId: 'FM-002' })).toBe('FM-002'); expect(who('IA-001', { ownerId: 'Ananya Verma' })).toBe('FM-002'); expect(who('IA-001', { ownerId: 'gone' })).toBe('FM-001')
    const p = withPortfolioOwners([{ portfolioId: 'P', ownerId: 'FM-001', ownerName: 'Ravi', investmentAccountId: '' }], accounts, members)[0]; expect(p).toEqual({ portfolioId: 'P', ownerId: 'FM-001', ownerName: 'Ravi', investmentAccountId: '' })
  })
  it('keeps every portfolio, also without an account or before the lists are loaded', () => {
    expect(who('')).toBe(''); expect(who(null)).toBe(''); expect(withPortfolioOwners(null, accounts, members)).toBe(null); expect(withPortfolioOwners([{ portfolioId: 'P', ownerId: '', investmentAccountId: 'IA-001' }], null, null)[0].ownerId).toBe(''); expect(withPortfolioOwners([{ portfolioId: 'P', ownerId: '', investmentAccountId: 'IA-001' }], accounts, null)[0].ownerId).toBe('FM-001')
    expect(resolvePortfolioOwners([{ portfolioId: 'P', ownerId: '', investmentAccountId: 'Ravi - ET Money' }], accounts, members)[0]).toMatchObject({ ownerId: 'FM-001', ownerName: 'Ravi Kumar Verma' })
  })
})
