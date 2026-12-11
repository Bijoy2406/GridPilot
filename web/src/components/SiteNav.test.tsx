import { render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import BrandLogo from './BrandLogo'
import SiteNav from './SiteNav'

afterEach(() => { delete document.documentElement.dataset.theme })

describe('SiteNav and BrandLogo', () => {
  it('puts the whole lockup in one link to the home page, with the page controls beside it', () => {
    render(<SiteNav><button type="button">Demo mode</button></SiteNav>)
    const nav = screen.getByRole('banner')
    const logo = within(nav).getByRole('link', { name: 'Gridpilot AI home' })
    expect(logo).toHaveAttribute('href', '/')
    expect(logo.querySelector('img')).toHaveAttribute('width', '30')
    expect(logo).toHaveTextContent('Gridpilot AI')
    expect(within(nav).getByRole('button', { name: 'Demo mode' })).toBeInTheDocument()
  })

  it('follows the theme, or stays white for dark surfaces', () => {
    const { rerender } = render(<BrandLogo />)
    expect(screen.getByRole('link').querySelector('img')).toHaveAttribute('src', '/logo-mark.png')
    document.documentElement.dataset.theme = 'dark'
    rerender(<BrandLogo key="dark" />)
    expect(screen.getByRole('link').querySelector('img')).toHaveAttribute('src', '/logo-mark-light.png')
    delete document.documentElement.dataset.theme
    rerender(<BrandLogo key="light" tone="light" />)
    expect(screen.getByRole('link').querySelector('img')).toHaveAttribute('src', '/logo-mark-light.png')
  })
})
