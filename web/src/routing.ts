export type Page = 'home' | 'dashboard'

const LEGACY_HASHES = ['#campus', '#tradeoff', '#backtest', '#limits', '#ask']

export function resolveRoute(pathname: string, hash: string): { page: Page; redirectTo?: string } {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  if (path === '/dashboard') return { page: 'dashboard' }
  if (path === '/' && LEGACY_HASHES.includes(hash)) return { page: 'dashboard', redirectTo: `/dashboard${hash}` }
  return { page: 'home' }
}
