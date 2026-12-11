import { describe, expect, it } from 'vitest'
import type { WeatherResponse } from '../api/client'
import { weatherAt } from './weather'

const day = (date: string, cloud: (h: number) => number, humidity: (h: number) => number): WeatherResponse => ({
  date, available: true, source: 'processed', note: '',
  hours: Array.from({ length: 24 }, (_, hour) => ({ hour, cloud_cover_pct: cloud(hour), relative_humidity_pct: humidity(hour) })),
})

describe('weatherAt', () => {
  it('is null without observed hours', () => {
    expect(weatherAt(null, 600)).toBeNull()
    expect(weatherAt({ date: '2026-01-01', available: false, source: 'none', hours: [], note: '' }, 600)).toBeNull()
  })
  it('blends between the observed hours around the slot', () => {
    const w = day('2024-01-10', (h) => h * 4, () => 50)
    expect(weatherAt(w, 10 * 60)!.cloud).toBeCloseTo(0.4, 9)
    expect(weatherAt(w, 10 * 60 + 30)!.cloud).toBeCloseTo(0.42, 9)
    expect(weatherAt(w, 23 * 60 + 45)!.cloud).toBeCloseTo(0.92, 9)
  })
  it('shows rain only in monsoon months with very heavy cloud and humid air', () => {
    const wet = (date: string) => day(date, () => 98, () => 95)
    expect(weatherAt(wet('2024-07-02'), 18 * 60)!.rain).toBe(true)
    expect(weatherAt(wet('2024-01-10'), 18 * 60)!.rain).toBe(false) // not monsoon
    expect(weatherAt(day('2024-07-02', () => 98, () => 70), 18 * 60)!.rain).toBe(false) // drier air
    expect(weatherAt(day('2024-07-02', () => 60, () => 95), 18 * 60)!.rain).toBe(false) // broken cloud
  })
})
