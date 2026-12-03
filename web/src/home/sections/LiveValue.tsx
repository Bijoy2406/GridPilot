import type { ReactNode } from 'react'
import type { HomeData } from '../useHomeData'

export const UNAVAILABLE = 'Live data unavailable'

/**
 * One number slot on the home page: a skeleton while loading, the backend value when ready, and a plain
 * "Live data unavailable" otherwise — never a placeholder or invented number.
 */
export function LiveValue({ status, value, className }: { status: HomeData['status']; value: ReactNode | null | undefined; className?: string }) {
  if (status === 'loading') {
    return <span className={`home-skeleton${className ? ` ${className}` : ''}`} aria-hidden="true" />
  }
  if (value === null || value === undefined || value === '') {
    return <span className="home-unavailable">{UNAVAILABLE}</span>
  }
  return <span className={className}>{value}</span>
}

export interface SectionProps {
  id: string
  headingId: string
  data: HomeData
}
