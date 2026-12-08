import { describe, expect, it } from 'vitest'
import { scenePalette } from './palette'
import { lightPosition, sceneTheme, skyAt } from './sky'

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

describe('lightPosition', () => {
  it('rises in the east (+x), is highest at solar noon, sets in the west (-x) and uses moonlight at night', () => {
    const [rise, set] = [300, 1140]
    const morning = lightPosition(360, rise, set)
    const noon = lightPosition(720, rise, set)
    const evening = lightPosition(1080, rise, set)
    expect(morning[0]).toBeGreaterThan(0)
    expect(evening[0]).toBeLessThan(0)
    expect(noon[1]).toBeGreaterThan(morning[1])
    expect(noon[1]).toBeGreaterThan(evening[1])
    expect(lightPosition(60, rise, set)).toEqual(lightPosition(1300, rise, set))
  })
})

describe('sceneTheme', () => {
  it('uses the day colours while the sun is up and the night colours after sunset', () => {
    expect(sceneTheme(0.6)).toBe('light')
    expect(sceneTheme(0.01)).toBe('light')
    expect(sceneTheme(0)).toBe('dark')
    expect(sceneTheme(null)).toBe('light')
  })
})
