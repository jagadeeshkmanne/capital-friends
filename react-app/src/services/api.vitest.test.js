import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest'

// A call made after Google's sign-in has ended waits for "Sign in again", then carries on; signing out instead fails it.
const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
}
let api
beforeAll(async () => { api = await import('./api') })

const ok = (data) => ({ json: async () => ({ response: { result: { success: true, data } } }) })
const expired = () => ({ json: async () => ({ error: { code: 401, status: 'UNAUTHENTICATED', message: 'Request had invalid authentication credentials.' } }) })

describe('a call after the sign-in has ended', () => {
  beforeEach(() => {
    store.clear()
    api.setTokenRefreshFn(null)
    api.setReauthHandler(null)
    api.setSessionEndedHandler(null)
  })

  it('waits for Sign in again, then carries on', async () => {
    const fetch = vi.fn(async () => ok(42))
    globalThis.fetch = fetch
    const ask = vi.fn(async () => { api.storeToken('new-token', 3600) })
    api.setSessionEndedHandler(ask)
    await expect(api.callAPI('x')).resolves.toBe(42)
    expect(ask).toHaveBeenCalledTimes(1)
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer new-token')
  })

  it('fails as before when they sign out instead', async () => {
    globalThis.fetch = vi.fn(async () => ok(42))
    api.setSessionEndedHandler(async () => { throw new Error('Signed out') })
    await expect(api.callAPI('x')).rejects.toThrow('Not authenticated')
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('a token Google no longer accepts (401): asks to sign in again, not for a permission', async () => {
    api.storeToken('old-token', 3600)
    const fetch = vi.fn().mockResolvedValueOnce(expired()).mockResolvedValueOnce(ok('done'))
    globalThis.fetch = fetch
    api.setTokenRefreshFn(async () => { throw new Error('popup_failed_to_open') })   // no click: Google's window is blocked
    const consent = vi.fn(async () => {})
    api.setReauthHandler(consent)
    const ask = vi.fn(async () => { api.storeToken('new-token', 3600) })
    api.setSessionEndedHandler(ask)
    await expect(api.callAPI('x')).resolves.toBe('done')
    expect(ask).toHaveBeenCalledTimes(1)
    expect(consent).not.toHaveBeenCalled()
    expect(fetch.mock.calls[1][1].headers.Authorization).toBe('Bearer new-token')
  })

  it('several calls at once share one window', async () => {
    globalThis.fetch = vi.fn(async () => ok(1))
    let open = null
    const ask = vi.fn(() => open || (open = new Promise((res) => setTimeout(() => { api.storeToken('t', 3600); res() }, 10))))
    api.setSessionEndedHandler(ask)
    await expect(Promise.all([api.callAPI('a'), api.callAPI('b'), api.callAPI('c')])).resolves.toEqual([1, 1, 1])
    expect(new Set(ask.mock.results.map((r) => r.value)).size).toBe(1)
  })
})
