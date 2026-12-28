// @vitest-environment jsdom
// The market strip: it reads the public Market_Ticker tab (the sheet is a pretend one here), shows nothing until it has
// prices, never asks before the page is up, and keeps what it has when the sheet does not answer.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, act, cleanup } from '@testing-library/react'
import MarketTicker from './MarketTicker'

const NOW = Date.parse('2026-12-28T05:00:00Z')   // Monday 10:30 am India time
const HEAD = ['key', 'name', 'type', 'price', 'changePct', 'asOf']
const reply = (rows) => 'google.visualization.Query.setResponse(' + JSON.stringify({ status: 'ok', table: { cols: HEAD.map((label) => ({ label })), rows: rows.map((r) => ({ c: r.map((v) => (v == null ? null : { v })) })) } }) + ');'
const ROWS = [['NIFTY50', 'Nifty 50', 'index', 24812.35, 0.42, NOW - 240000], ['GOLD', 'Gold 24K', 'metal', 15232, -0.3, NOW - 240000], ['BTC', 'Bitcoin', 'crypto', 8413000, null, NOW - 240000]]
const saved = (rows, at) => localStorage.setItem('cf_ticker_v1', JSON.stringify({ rows: rows.map(([key, name, type, price, changePct, asOf]) => ({ key, name, type, price, changePct, asOf })), at }))

describe('MarketTicker', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); localStorage.clear() })
  afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals() })

  it('shows nothing until prices are in hand, and asks only after the page is up', async () => {
    const fetchMock = vi.fn(() => Promise.resolve({ ok: true, text: () => Promise.resolve(reply(ROWS)) }))
    vi.stubGlobal('fetch', fetchMock)
    const { container } = render(<MarketTicker />)
    expect(container.firstChild).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
    await act(async () => { await vi.advanceTimersByTimeAsync(1300) })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0][0])).toContain('sheet=Market_Ticker')
    const strip = screen.getByRole('group', { name: 'Market prices. Prices delayed about 15 minutes.' })
    expect(strip.textContent).toContain('Nifty 5024,812.350.42%')
    expect(strip.textContent).toContain('Gold 24K₹15,232/g0.30%')
    expect(strip.textContent).toContain('Bitcoin₹84.13 L')
    expect(strip.querySelector('.mkt-c.up').textContent).toBe('0.42%')
    expect(strip.querySelector('.mkt-c.down').textContent).toBe('0.30%')
    // two copies, for the endless move; the second is hidden from screen readers
    const sets = strip.querySelectorAll('.mkt-set')
    expect(sets).toHaveLength(2)
    expect(sets[0].getAttribute('aria-hidden')).toBeNull(); expect(sets[1].getAttribute('aria-hidden')).toBe('true')
    expect(JSON.parse(localStorage.getItem('cf_ticker_v1')).rows).toHaveLength(3)
  })

  it('shows the prices last seen at once, and reads again only when they are 5 minutes old', async () => {
    saved(ROWS, NOW - 60000)
    const fetchMock = vi.fn(() => Promise.resolve({ ok: true, text: () => Promise.resolve(reply([['NIFTY50', 'Nifty 50', 'index', 24900, 0.77, NOW + 200000]])) }))
    vi.stubGlobal('fetch', fetchMock)
    render(<MarketTicker phone />)
    const strip = screen.getByRole('group')
    expect(strip.className).toBe('mkt mkt-phone')
    expect(strip.textContent).toContain('24,812.35')
    await act(async () => { await vi.advanceTimersByTimeAsync(3 * 60000) })
    expect(fetchMock).not.toHaveBeenCalled()
    await act(async () => { await vi.advanceTimersByTimeAsync(61000) })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('group').textContent).toContain('24,900.00')
    await act(async () => { await vi.advanceTimersByTimeAsync(5 * 60000) })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('keeps what it has when the sheet does not answer, answers nonsense, or the network is down', async () => {
    saved(ROWS, NOW - 10 * 60000)
    const answers = [() => Promise.resolve({ ok: false, text: () => Promise.resolve('') }), () => Promise.resolve({ ok: true, text: () => Promise.resolve('<html>error</html>') }), () => Promise.reject(new Error('offline'))]
    const fetchMock = vi.fn(() => answers.shift()())
    vi.stubGlobal('fetch', fetchMock)
    render(<MarketTicker />)
    for (const ms of [1300, 5 * 60000, 5 * 60000]) await act(async () => { await vi.advanceTimersByTimeAsync(ms) })   // the first try, then two more, 5 minutes apart
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(screen.getByRole('group').textContent).toContain('24,812.35')
  })

  it('hides itself when the saved prices are more than a day old and nothing newer comes', async () => {
    saved(ROWS.map((r) => [...r.slice(0, 5), NOW - 30 * 3600000]), NOW - 30 * 3600000)
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))))
    const { container } = render(<MarketTicker />)
    expect(container.firstChild).toBeNull()
    await act(async () => { await vi.advanceTimersByTimeAsync(2000) })
    expect(container.firstChild).toBeNull()
  })

  it('stops while a finger is on it and moves again shortly after', async () => {
    saved(ROWS, NOW - 60000)
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, text: () => Promise.resolve('') })))
    render(<MarketTicker />)
    const strip = screen.getByRole('group')
    await act(async () => { strip.dispatchEvent(new Event('pointerdown', { bubbles: true })) })
    expect(strip.className).toContain('held')
    await act(async () => { strip.dispatchEvent(new Event('pointerup', { bubbles: true })); await vi.advanceTimersByTimeAsync(1000) })
    expect(strip.className).toContain('held')
    await act(async () => { await vi.advanceTimersByTimeAsync(600) })
    expect(strip.className).not.toContain('held')
  })

  it('does not ask for prices while the page is out of view', async () => {
    saved(ROWS, NOW - 10 * 60000)
    const fetchMock = vi.fn(() => Promise.resolve({ ok: true, text: () => Promise.resolve(reply(ROWS)) }))
    vi.stubGlobal('fetch', fetchMock)
    const vis = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    render(<MarketTicker />)
    await act(async () => { await vi.advanceTimersByTimeAsync(12 * 60000) })
    expect(fetchMock).not.toHaveBeenCalled()
    vis.mockReturnValue('visible')
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); await vi.advanceTimersByTimeAsync(10) })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    vis.mockRestore()
  })
})
