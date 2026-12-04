import { describe, expect, it } from 'vitest'
import { resolveRoute } from './routing'

describe('resolveRoute', () => {
  it('resolves root to home', () => {
    expect(resolveRoute('/', '')).toEqual({ page: 'home' })
  })
  it('resolves /dashboard and /dashboard/ to dashboard', () => {
    expect(resolveRoute('/dashboard', '')).toEqual({ page: 'dashboard' })
    expect(resolveRoute('/dashboard/', '#tradeoff')).toEqual({ page: 'dashboard' })
  })
  it('redirects legacy hash links to the dashboard', () => {
    for (const hash of ['#campus', '#tradeoff', '#backtest', '#limits', '#ask']) {
      expect(resolveRoute('/', hash)).toEqual({ page: 'dashboard', redirectTo: `/dashboard${hash}` })
    }
  })
  it('unknown paths go home', () => {
    expect(resolveRoute('/nope', '')).toEqual({ page: 'home' })
    expect(resolveRoute('/', '#other')).toEqual({ page: 'home' })
  })
})
