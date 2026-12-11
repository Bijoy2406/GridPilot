import { useDocumentTheme } from '../hooks/useDocumentTheme'
import './site-nav.css'

export interface BrandLogoProps {
  /** `auto` follows the page theme; `light` is the white mark for dark surfaces (the footer). */
  tone?: 'auto' | 'light'
  className?: string
}

/** The one Gridpilot AI lockup (mark + wordmark), the same size everywhere. The whole lockup links to the home page. */
export default function BrandLogo({ tone = 'auto', className }: BrandLogoProps) {
  const theme = useDocumentTheme()
  const light = tone === 'light' || theme === 'dark'
  return <a className={`brand-logo-link${className ? ` ${className}` : ''}`} href="/" aria-label="Gridpilot AI home">
    <img src={light ? '/logo-mark-light.png' : '/logo-mark.png'} alt="" width={30} height={30} />
    <span aria-hidden="true">Gridpilot <strong>AI</strong></span>
  </a>
}
