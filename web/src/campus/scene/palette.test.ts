import { describe, expect, it } from 'vitest'
import { scenePalette } from './palette'

const HEX = /^#[0-9A-F]{6}$/

function allColours(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(allColours)
  if (value && typeof value === 'object') return Object.values(value).flatMap(allColours)
  return []
}

describe('scenePalette', () => {
  it('uses the app power-source tokens verbatim in light mode', () => {
    expect(scenePalette('light').source).toEqual({
      grid: '#2F6FDB', solar: '#F5A623', battery: '#14A38B', generator: '#C2410C',
    })
  })

  it('uses the app power-source tokens verbatim in dark mode', () => {
    expect(scenePalette('dark').source).toEqual({
      grid: '#5B8DEF', solar: '#F5A623', battery: '#2DBFA5', generator: '#E2622B',
    })
  })

  it('matches the page backgrounds and the brand navy', () => {
    expect(scenePalette('light').background).toBe('#F4F7FB')
    expect(scenePalette('dark').background).toBe('#07111F')
    expect(scenePalette('light').navy).toBe('#0B2545')
    expect(scenePalette('dark').navy).toBe('#0B2545')
  })

  it('gives every colour as an upper-case six-digit hex string', () => {
    for (const theme of ['light', 'dark'] as const) {
      const colours = allColours({ ...scenePalette(theme), light: undefined })
      expect(colours.length).toBeGreaterThan(20)
      for (const colour of colours) expect(colour).toMatch(HEX)
    }
  })

  it('has distinct ground, grass, field, road, wall, window and tree colours per theme', () => {
    for (const theme of ['light', 'dark'] as const) {
      const p = scenePalette(theme)
      const picks = [p.background, p.grass, p.field, p.road, p.wall, p.glass, p.trees[0]]
      expect(new Set(picks).size).toBe(picks.length)
      expect(p.trees.length).toBeGreaterThanOrEqual(3)
    }
  })

  it('returns a fresh object so callers cannot mutate the shared palette', () => {
    const a = scenePalette('light')
    a.source.grid = '#000000'
    expect(scenePalette('light').source.grid).toBe('#2F6FDB')
  })
})
