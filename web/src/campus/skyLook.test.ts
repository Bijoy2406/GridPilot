import { describe, expect, it } from 'vitest'
import { skyLook } from './skyLook'

const t = { sunrise: 5 * 60 + 15, sunset: 18 * 60 + 50 }
const clear = { cloud: 0, humidity: 60, rain: false }
const overcastRain = { cloud: 0.98, humidity: 95, rain: true }

describe('skyLook', () => {
  it('moves through night, dawn, day, golden hour and dusk', () => {
    expect(skyLook(2 * 60, t, clear).phase).toBe('night')
    expect(skyLook(5 * 60 + 30, t, clear).phase).toBe('dawn')
    expect(skyLook(12 * 60, t, clear).phase).toBe('day')
    expect(skyLook(18 * 60, t, clear).phase).toBe('golden')
    expect(skyLook(19 * 60 + 10, t, clear).phase).toBe('dusk')
    expect(skyLook(23 * 60, t, clear).phase).toBe('night')
  })
  it('shows the sun by day (low and warm near sunrise/sunset, high at noon) and the moon at night', () => {
    const noon = skyLook((t.sunrise + t.sunset) / 2, t, clear)
    const evening = skyLook(18 * 60 + 40, t, clear)
    expect(noon.sun.visible && !noon.moon.visible).toBe(true)
    expect(noon.sun.y).toBeLessThan(evening.sun.y) // higher at noon (y from the top)
    expect(evening.sun.x).toBeLessThan(noon.sun.x) // sets in the west: the left of the screen (camera looks north-west)
    expect(evening.sun.size).toBeGreaterThan(noon.sun.size)
    const night = skyLook(23 * 60, t, clear)
    expect(night.moon.visible && !night.sun.visible).toBe(true)
    expect(night.stars).toBeGreaterThan(0.9)
  })
  it('hides most of the sun and the stars behind heavy cloud, and stops the birds in rain', () => {
    const day = skyLook(12 * 60, t, overcastRain)
    expect(day.sun.opacity).toBeLessThan(0.2)
    expect(day.rain).toBe(true)
    expect(day.birds).toBe(0)
    expect(skyLook(12 * 60, t, clear).birds).toBe(5)
    expect(skyLook(23 * 60, t, overcastRain).stars).toBe(0)
    expect(skyLook(23 * 60, t, null).birds).toBe(0) // no birds at night
  })
  it('turns the sky greyer when overcast', () => {
    const blue = skyLook(12 * 60, t, clear).top
    const grey = skyLook(12 * 60, t, overcastRain).top
    const sat = (hex: string) => { const n = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return Math.max(...n) - Math.min(...n) }
    expect(sat(grey)).toBeLessThan(sat(blue) / 2)
  })
})
