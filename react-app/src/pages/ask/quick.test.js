import { describe, expect, it, vi } from 'vitest'
vi.mock('../../services/api', () => ({ askForget: vi.fn(), askKey: vi.fn(), askSay: vi.fn(), askStatus: vi.fn() }))
import { quick } from './askStore'

const after = (ms, v) => () => new Promise((ok, no) => setTimeout(() => (v instanceof Error ? no(v) : ok(v)), ms)), by = (slow, light) => { const calls = []; return [calls, (m) => { calls.push(m.light ? 'light' : 'best'); return (m.light ? light : slow)() }] }
describe('the first good answer counts', () => {
  it('asks only once when the better model is quick', async () => { const [c, f] = by(after(5, { ok: true, text: 'best' }), after(5, { ok: true, text: 'light' })); expect(await quick({}, f, 40)).toEqual({ ok: true, text: 'best' }); await new Promise((r) => setTimeout(r, 60)); expect(c).toEqual(['best']) })
  it('asks the quicker one too when it takes long, and takes whichever is first', async () => {
    const [c, f] = by(after(200, { ok: true, text: 'best' }), after(10, { ok: true, text: 'light' })); expect((await quick({}, f, 20)).text).toBe('light'); expect(c).toEqual(['best', 'light'])
    const [, g] = by(after(50, { ok: true, text: 'best' }), after(200, { ok: true, text: 'light' })); expect((await quick({}, g, 20)).text).toBe('best')
  })
  it('waits for the other when one fails, and says why when both do', async () => {
    const [, f] = by(after(60, { ok: true, text: 'best' }), after(5, { ok: false, why: 'limit' })); expect((await quick({}, f, 20)).text).toBe('best'); const [, g] = by(after(40, { ok: false, why: 'busy' }), after(40, { ok: false, why: 'limit' })); expect((await quick({}, g, 10)).ok).toBe(false)
    const [c, h] = by(after(5, { ok: false, why: 'key' }), after(5, { ok: true })); expect(await quick({}, h, 30)).toEqual({ ok: false, why: 'key' }); expect(c).toEqual(['best']); const [, k] = by(after(5, new Error('net')), after(5, { ok: true })); await expect(quick({}, k, 30)).rejects.toThrow('net')
  })
})
