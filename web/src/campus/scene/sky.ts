import type { ScenePalette } from './palette'

// Day/night look from campusState's `daylight` factor (0 at night, 1 at noon). Presentation only.

export interface Sky {
  background: string
  hemiIntensity: number
  sunIntensity: number
  sun: string
  /** 0 by day, 1 at night: windows glow brighter as it gets dark. */
  night: number
}

const NIGHT_BACKGROUND = { light: '#CBD5E4', dark: '#050C17' }
const LOW_SUN = '#FFC48A'
const MOON = '#9FB4D9'

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hex(a)
  const [br, bg, bb] = hex(b)
  const ch = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, '0')
  return `#${ch(ar, br)}${ch(ag, bg)}${ch(ab, bb)}`.toUpperCase()
}

/**
 * Sky colour and light levels for a slot; `null` (no state) is plain daylight. Cloud cover (0..1) softens the sun
 * (overcast light is mostly diffuse) and rain dims the fill a little more.
 */
export function skyAt(palette: ScenePalette, daylight: number | null, cloud = 0, rain = false): Sky {
  const d = daylight === null ? 1 : Math.min(1, Math.max(0, daylight))
  const night = 1 - d
  const nightBg = palette.background.toUpperCase() === '#07111F' ? NIGHT_BACKGROUND.dark : NIGHT_BACKGROUND.light
  return {
    background: mixHex(palette.background, nightBg, night),
    hemiIntensity: palette.hemiIntensity * (0.62 + 0.38 * d) * (1 - 0.12 * cloud) * (rain ? 0.9 : 1),
    sunIntensity: palette.sunIntensity * (0.2 + 0.8 * d) * (1 - 0.7 * cloud),
    sun: d > 0 ? mixHex(LOW_SUN, palette.sun, Math.min(1, d * 1.6)) : MOON,
    night,
  }
}

/**
 * Light direction for a clock time: the sun rises in the east (+x), is highest at solar noon and sets in the west
 * (-x), always a little south (+z) so shadows stay visible from the camera; the moon lights from a fixed high west.
 */
export function lightPosition(minutes: number, sunrise: number, sunset: number): [number, number, number] {
  if (minutes <= sunrise || minutes >= sunset) return [-90, 280, 190]
  const p = (minutes - sunrise) / (sunset - sunrise)
  // Kept at least ~30 degrees high so shadows swing through the day without stretching off the model base.
  return [260 * Math.cos(Math.PI * p), 170 + 190 * Math.sin(Math.PI * p), 150]
}

/** Hemisphere fill and a directional sun whose strength and colour follow the slot's daylight. */

/**
 * Which colour set the 3D model uses: its daytime colours while the sun is up (or with no slot), its night colours
 * after sunset, whatever the page theme, so the model always matches the painted sky behind it.
 */
export function sceneTheme(daylight: number | null): 'light' | 'dark' {
  return daylight === null || daylight > 0 ? 'light' : 'dark'
}
