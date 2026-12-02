import { describe, expect, it } from 'vitest'
import { scenePalette } from './palette'
import { skyAt } from './sky'

describe('day/night sky', () => {
  for (const theme of ['light', 'dark'] as const) {
    const p = scenePalette(theme)
    it(`keeps the palette at full daylight and without a state (${theme})`, () => {
      for (const sky of [skyAt(p, 1), skyAt(p, null)]) {
        expect(sky.background.toUpperCase()).toBe(p.background.toUpperCase())
        expect(sky.hemiIntensity).toBeCloseTo(p.hemiIntensity)
        expect(sky.sunIntensity).toBeCloseTo(p.sunIntensity)
        expect(sky.night).toBe(0)
      }
    })

    it(`dims the lights and tints the sky at night (${theme})`, () => {
      const night = skyAt(p, 0)
      const dusk = skyAt(p, 0.4)
      expect(night.background).toMatch(/^#[0-9A-F]{6}$/i)
      expect(night.background.toUpperCase()).not.toBe(p.background.toUpperCase())
      expect(night.sunIntensity).toBeLessThan(dusk.sunIntensity)
      expect(dusk.sunIntensity).toBeLessThan(p.sunIntensity)
      expect(night.hemiIntensity).toBeLessThan(p.hemiIntensity)
      expect(night.night).toBe(1)
      expect(dusk.night).toBeCloseTo(0.6)
    })
  }

  it('clamps daylight outside [0, 1]', () => {
    const p = scenePalette('light')
    expect(skyAt(p, 2)).toEqual(skyAt(p, 1))
    expect(skyAt(p, -1)).toEqual(skyAt(p, 0))
  })
})
