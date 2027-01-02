import { describe, expect, it } from 'vitest'
import { KEEP_DAYS, mayOpen } from './savedCopy'

const now = new Date(2027, 0, 10, 10).getTime(), day = 864e5, ok = { own: true, signedOut: false, email: 'ravi@example.com', owner: 'ravi@example.com', at: now - 2 * day, now }
describe('the app opens with the copy kept on this device', () => {
  it('on the person’s own device, with their own copy, up to 30 days old', () => { expect(mayOpen(ok)).toBe(true); expect(mayOpen({ ...ok, at: now - KEEP_DAYS * day + 1 })).toBe(true); expect(mayOpen({ ...ok, at: now })).toBe(true) })
  it('never anywhere else, after Sign out, with another person’s copy, without one, or with an old one', () => {
    for (const x of [{ own: false }, { signedOut: true }, { email: '' }, { email: undefined, owner: undefined }, { owner: 'someone@example.com' }, { owner: null }, { at: 0 }, { at: undefined }, { at: now - KEEP_DAYS * day }]) expect(mayOpen({ ...ok, ...x })).toBe(false)
  })
})
