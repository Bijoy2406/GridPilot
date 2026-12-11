import { useEffect, useState } from 'react'
import { api, type WeatherResponse } from '../api/client'

// Observed weather for the campus sky (GET /weather/{date}): hourly cloud cover and humidity, no rainfall.
// Presentation only; the planner never reads it.

export interface SlotWeather {
  /** Cloud cover 0..1, blended between the observed hours around the slot. */
  cloud: number
  humidity: number
  /** Illustrative rain: monsoon months with very heavy cloud and very humid air (rainfall is not recorded). */
  rain: boolean
}

export const RAIN_NOTE = 'Rain is an illustration: the weather data records cloud and humidity, not rainfall.'
const MONSOON_MONTHS = new Set([6, 7, 8, 9])
const RAIN_CLOUD_PCT = 90
const RAIN_HUMIDITY_PCT = 85

/** Weather at a clock time (minutes after midnight), or null when the day has no observed hours. */
export function weatherAt(weather: WeatherResponse | null | undefined, minutes: number): SlotWeather | null {
  if (!weather?.available || weather.hours.length === 0) return null
  const byHour = new Map(weather.hours.map((h) => [h.hour, h]))
  const h = minutes / 60
  const lo = Math.floor(h)
  const a = byHour.get(lo) ?? byHour.get(lo + 1)
  const b = byHour.get(Math.min(23, lo + 1)) ?? a
  if (!a || !b) return null
  const t = h - lo
  const cloudPct = a.cloud_cover_pct + (b.cloud_cover_pct - a.cloud_cover_pct) * t
  const humidity = a.relative_humidity_pct + (b.relative_humidity_pct - a.relative_humidity_pct) * t
  const month = Number(weather.date.slice(5, 7))
  return {
    cloud: Math.min(1, Math.max(0, cloudPct / 100)),
    humidity,
    rain: MONSOON_MONTHS.has(month) && cloudPct >= RAIN_CLOUD_PCT && humidity >= RAIN_HUMIDITY_PCT,
  }
}

const cache = new Map<string, Promise<WeatherResponse | null>>()

/** Fetches a day's weather once per date (shared by the dashboard and the home hero); null until it arrives. */
export function useWeather(date: string | null | undefined): WeatherResponse | null {
  const [state, setState] = useState<{ date: string; data: WeatherResponse | null } | null>(null)
  useEffect(() => {
    if (!date) return
    let active = true
    let pending = cache.get(date)
    if (!pending) {
      pending = api.weather(date).then((r) => (r.ok ? r.data : null)).catch(() => null)
      cache.set(date, pending)
      // A failed request is not remembered, so a later visit can try again.
      void pending.then((d) => { if (d === null) cache.delete(date) })
    }
    void pending.then((data) => { if (active) setState({ date, data }) })
    return () => { active = false }
  }, [date])
  return state && state.date === date ? state.data : null
}
