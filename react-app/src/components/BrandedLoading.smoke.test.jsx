import { describe, it, expect } from 'vitest'
import { renderToString } from 'react-dom/server'
import BrandedLoading from './BrandedLoading'

describe('the loading screen', () => {
  it('shows the logo in its turning ring while it loads', () => {
    const html = renderToString(<BrandedLoading />)
    expect(html).toContain('class="cfl-logo"')
    expect(html).toContain('class="cfl-arc"')
    expect(html).not.toContain('class="cfl-fillarc"')
  })
  it('fills the ring as a new sheet is set up, with the share done', () => {
    const html = renderToString(<BrandedLoading phase="data" />)
    expect(html).toContain('class="cfl-fillarc"')
    expect(html).toContain('5%')
    expect(html).toContain('Signing you in')
  })
})
