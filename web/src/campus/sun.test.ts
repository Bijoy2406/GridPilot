import { describe, expect, it } from 'vitest'
import { daylightAt, sunTimes } from './sun'

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`

describe('sunTimes', () => {
  it('matches published Dhaka times within a few minutes', () => {
    // Dhaka (timeanddate.com): 2 Jul ~05:13 / 18:50; 21 Dec ~06:38 / 17:15. The site is ~20 km north-west.
    const july = sunTimes('2024-07-02')
    expect(Math.abs(july.sunrise - (5 * 60 + 13))).toBeLessThan(6)
    expect(Math.abs(july.sunset - (18 * 60 + 50))).toBeLessThan(6)
    const dec = sunTimes('2024-12-21')
    expect(Math.abs(dec.sunrise - (6 * 60 + 38))).toBeLessThan(6)
    expect(Math.abs(dec.sunset - (17 * 60 + 15))).toBeLessThan(6)
    expect(hhmm(july.sunrise) < hhmm(dec.sunrise)).toBe(true)
  })
  it('gives longer days in summer than in winter', () => {
    const len = (d: string) => { const t = sunTimes(d); return t.sunset - t.sunrise }
    expect(len('2024-06-21')).toBeGreaterThan(len('2024-12-21') + 120)
  })
})

describe('daylightAt', () => {
  const t = { sunrise: 300, sunset: 1140 }
  it('is 0 at night and peaks at 1 halfway between sunrise and sunset', () => {
    expect(daylightAt(200, t)).toBe(0)
    expect(daylightAt(300, t)).toBe(0)
    expect(daylightAt(720, t)).toBeCloseTo(1, 12)
    expect(daylightAt(1140, t)).toBe(0)
    expect(daylightAt(400, t)).toBeCloseTo(Math.sin((Math.PI * 100) / 840), 12)
  })
})
