import { afterEach, describe, expect, it, vi } from 'vitest'
import { saveFile } from './saveFile'

// a browser that can share files, as Chrome on an Android phone can; standalone: the app on an iPhone's Home Screen
const browser = ({ standalone, share = async () => {} } = {}) => {
  const a = { click: vi.fn(), remove: vi.fn() }, shared = vi.fn(share)
  vi.stubGlobal('navigator', { standalone, canShare: () => true, share: shared })
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) })   // a touch screen
  vi.stubGlobal('document', { createElement: () => a, body: { appendChild: vi.fn() } })
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:1', revokeObjectURL: vi.fn() })
  return { a, shared }
}
const pdf = () => new Blob(['%PDF'], { type: 'application/pdf' }), no = (name) => async () => { throw Object.assign(new Error(name), { name }) }

describe('saving a file made in the app', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('goes to the downloads on an Android phone and on a laptop, even where the browser could share it', async () => {
    const { a, shared } = browser()
    expect(await saveFile(pdf(), 'Report 1 Jan.pdf')).toBe('saved')
    expect([a.download, a.href, a.click.mock.calls.length, shared.mock.calls.length]).toEqual(['Report 1 Jan.pdf', 'blob:1', 1, 0])
  })
  it('opens the share sheet only in the app on an iPhone’s Home Screen', async () => {
    const { a, shared } = browser({ standalone: true })
    expect(await saveFile(pdf(), 'Report.pdf')).toBe('shared')
    expect([shared.mock.calls[0][0].files[0].name, a.click.mock.calls.length]).toEqual(['Report.pdf', 0])
  })
  it('there, closing the sheet saves nothing; a browser that refuses to share downloads it', async () => {
    browser({ standalone: true, share: no('AbortError') }); expect(await saveFile(pdf(), 'Report.pdf')).toBe('closed')
    const { a } = browser({ standalone: true, share: no('NotAllowedError') }); expect(await saveFile(pdf(), 'Report.pdf')).toBe('saved'); expect(a.click).toHaveBeenCalledTimes(1)
  })
})
