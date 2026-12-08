import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DotFieldProps } from '../fx/DotField'
import DotBackdrop from './DotBackdrop'

// The shader cannot run in jsdom; the stub keeps its settings observable.
vi.mock('../fx/DotField', () => ({
  default: (p: DotFieldProps) => <div data-testid="dot-field" data-interactive={String(p.interactive)}
    data-hold={String(p.holdToZoom)} data-intro={String(p.intro)} data-ratio={p.maxDevicePixelRatio} data-light={String(p.lightMode)} />,
}))

function narrowScreen(narrow: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    matches: narrow && query.includes('640px'), media: query, onchange: null,
    addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false,
  }) as unknown as MediaQueryList)
}

beforeEach(() => { vi.stubGlobal('WebGL2RenderingContext', class {}) })
afterEach(() => { delete document.documentElement.dataset.theme })

describe('DotBackdrop', () => {
  it('draws a sharp, decorative dot field that follows the cursor but never zooms on a click', async () => {
    narrowScreen(false)
    document.documentElement.dataset.theme = 'dark'
    const { container } = render(<DotBackdrop place="dashboard" />)
    const dots = await screen.findByTestId('dot-field')
    expect([dots.dataset.interactive, dots.dataset.hold, dots.dataset.intro, dots.dataset.ratio, dots.dataset.light])
      .toEqual(['true', 'false', 'false', '1', 'false'])
    expect(container.firstChild).toHaveClass('dot-backdrop')
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true')
  })

  it.each(['dashboard', 'home', 'hero'] as const)('marks the layer with its place: %s', async (place) => {
    narrowScreen(false)
    const { container } = render(<DotBackdrop place={place} />)
    await screen.findByTestId('dot-field')
    expect(container.firstChild).toHaveClass('dot-backdrop', `dot-backdrop--${place}`)
  })

  it('uses the light-page variant on the light theme', async () => {
    narrowScreen(false)
    render(<DotBackdrop place="dashboard" />)
    expect((await screen.findByTestId('dot-field')).dataset.light).toBe('true')
  })

  it.each([
    ['without WebGL', () => { vi.stubGlobal('WebGL2RenderingContext', undefined); narrowScreen(false) }],
    ['on phones', () => narrowScreen(true)],
  ])('draws nothing %s', (_name, arrange) => {
    arrange()
    const { container } = render(<DotBackdrop place="dashboard" />)
    expect(container).toBeEmptyDOMElement()
  })
})
