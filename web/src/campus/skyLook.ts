import { mixHex } from './scene/sky'
import type { SunTimes } from './sun'
import type { SlotWeather } from './weather'

// What the painted sky behind the campus looks like at a clock time: colours through dawn, day, golden hour,
// dusk and night, where the sun and moon are, and how much cloud, rain, stars and birds to draw. Pure.

export type SkyPhase = 'night' | 'dawn' | 'day' | 'golden' | 'dusk'

export interface Body { visible: boolean; x: number; y: number; opacity: number }

export interface SkyLook {
  phase: SkyPhase
  top: string
  bottom: string
  /** Sun and moon positions in percent of the backdrop (x from the left, y from the top). */
  sun: Body & { color: string; size: number }
  moon: Body
  stars: number
  /** 0 = clear, 1 = fully overcast. */
  cloud: number
  cloudColor: string
  rain: boolean
  birds: number
}

interface Key { at: number; top: string; bottom: string }

const NIGHT = { top: '#060F21', bottom: '#14284A' }
const OVERCAST_DAY = { top: '#7D8896', bottom: '#B9C1CA' }
const OVERCAST_NIGHT = { top: '#0E1521', bottom: '#222C3B' }

/** Colour keyframes around sunrise (R) and sunset (S), in minutes after midnight. */
function keys({ sunrise: R, sunset: S }: SunTimes): Key[] {
  return [
    { at: R - 70, ...NIGHT },
    { at: R - 20, top: '#25366A', bottom: '#C8737A' },
    { at: R + 15, top: '#5E8FCF', bottom: '#F4B98A' },
    { at: R + 90, top: '#3F8AD6', bottom: '#BFE0F6' },
    { at: S - 120, top: '#3F8AD6', bottom: '#BFE0F6' },
    { at: S - 40, top: '#5576B5', bottom: '#F6A75C' },
    { at: S + 10, top: '#2D3262', bottom: '#D86D63' },
    { at: S + 60, ...NIGHT },
  ]
}

function gradientAt(minutes: number, times: SunTimes): { top: string; bottom: string } {
  const k = keys(times)
  if (minutes <= k[0].at || minutes >= k[k.length - 1].at) return NIGHT
  for (let i = 1; i < k.length; i += 1) {
    if (minutes <= k[i].at) {
      const t = (minutes - k[i - 1].at) / (k[i].at - k[i - 1].at)
      return { top: mixHex(k[i - 1].top, k[i].top, t), bottom: mixHex(k[i - 1].bottom, k[i].bottom, t) }
    }
  }
  return NIGHT
}

function phaseAt(minutes: number, { sunrise: R, sunset: S }: SunTimes): SkyPhase {
  if (minutes < R - 60 || minutes > S + 60) return 'night'
  if (minutes < R + 60) return 'dawn'
  if (minutes > S) return 'dusk'
  if (minutes > S - 90) return 'golden'
  return 'day'
}

export function skyLook(minutes: number, times: SunTimes, weather: SlotWeather | null): SkyLook {
  const cloud = weather?.cloud ?? 0
  const rain = weather?.rain ?? false
  const { sunrise: R, sunset: S } = times
  const phase = phaseAt(minutes, times)
  const clear = gradientAt(minutes, times)
  const dayness = minutes > R && minutes < S ? Math.sin((Math.PI * (minutes - R)) / (S - R)) : 0
  // Overcast washes the sky towards grey (lighter by day, darker at night); rain darkens it a little more.
  const grey = dayness > 0.05 ? OVERCAST_DAY : OVERCAST_NIGHT
  const wash = Math.min(0.92, cloud ** 1.4 * 0.85 + (rain ? 0.12 : 0))
  const top = mixHex(clear.top, rain ? mixHex(grey.top, '#4A5563', dayness > 0.05 ? 0.35 : 0) : grey.top, wash)
  const bottom = mixHex(clear.bottom, grey.bottom, wash)

  const sunUp = minutes >= R - 12 && minutes <= S + 12
  const p = Math.min(1, Math.max(0, (minutes - R) / (S - R)))
  const lowSun = 1 - Math.sin(Math.PI * p)
  const sun = {
    visible: sunUp,
    // The camera looks north-west, so east (sunrise) is on the right of the screen and west on the left.
    x: 92 - 84 * p,
    y: 74 - 60 * Math.sin(Math.PI * p),
    opacity: sunUp ? Math.max(0.12, 1 - 0.88 * cloud) : 0,
    color: mixHex('#FFF4C9', '#FF9A4D', lowSun ** 2),
    size: 1 + 0.45 * lowSun ** 2,
  }
  // The moon crosses the sky between sunset and the next sunrise (one simple arc; no lunar phase).
  const nightLen = 1440 - (S - R)
  const sinceSunset = (minutes - S + 1440) % 1440
  const q = Math.min(1, Math.max(0, sinceSunset / nightLen))
  const moonUp = minutes >= S + 20 || minutes <= R - 20
  const moon = {
    visible: moonUp,
    x: 90 - 80 * q,
    y: 70 - 52 * Math.sin(Math.PI * q),
    opacity: moonUp ? Math.max(0.1, 1 - 0.85 * cloud) : 0,
  }
  const stars = phase === 'night' ? Math.max(0, 1 - cloud * 1.15) : phase === 'dusk' || phase === 'dawn'
    ? Math.max(0, (1 - dayness * 4) * (1 - cloud)) * 0.6 : 0
  const cloudColor = dayness > 0.05 ? mixHex('#FFFFFF', '#8D97A3', cloud ** 1.2 * (rain ? 1 : 0.8)) : mixHex('#3A4A66', '#1C2533', cloud)
  // Birds only fly in daylight and never in rain; fewer under heavy cloud.
  const birds = dayness > 0.12 && !rain ? (cloud < 0.6 ? 5 : 3) : 0
  return { phase, top, bottom, sun, moon, stars, cloud, cloudColor, rain, birds }
}
