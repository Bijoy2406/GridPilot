import type { ReactNode } from 'react'
import BrandLogo from './BrandLogo'
import './site-nav.css'

export interface SiteNavProps {
  /** The controls at the right end of the bar (theme toggle, Dashboard link, dashboard status pills…). */
  children?: ReactNode
  /** Shown under the bar, inside the same sticky header (the dashboard's demo guide). */
  below?: ReactNode
  className?: string
}

/** The top bar shared by the home page and the dashboard: the brand lockup at one end, the page's controls at the other. */
export default function SiteNav({ children, below, className }: SiteNavProps) {
  return <header className={`site-nav${className ? ` ${className}` : ''}`}>
    <div className="site-nav-bar">
      <BrandLogo />
      <div className="site-nav-actions">{children}</div>
    </div>
    {below}
  </header>
}
