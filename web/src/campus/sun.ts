// Sunrise and sunset for the site (NOAA solar equations), so the campus sky follows the real day length.
// Site from config/site.yaml (rounded): Ashulia/Savar, Dhaka district; site time is UTC+6 (no daylight saving).

export const SITE_LATITUDE = 23.9
export const SITE_LONGITUDE = 90.32
const UTC_OFFSET_MIN = 6 * 60

export interface SunTimes { sunrise: number; sunset: number }

const rad = (deg: number) => (deg * Math.PI) / 180

function dayOfYear(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number)
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86_400_000) + 1
}

/** Sunrise and sunset in site-local minutes after midnight for an ISO date (YYYY-MM-DD). */
export function sunTimes(isoDate: string, lat = SITE_LATITUDE, lon = SITE_LONGITUDE): SunTimes {
  const g = (2 * Math.PI / 365) * (dayOfYear(isoDate) - 1)
  const eqTime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
    - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g))
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g)
    + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g)
  const cosHa = Math.cos(rad(90.833)) / (Math.cos(rad(lat)) * Math.cos(decl)) - Math.tan(rad(lat)) * Math.tan(decl)
  const ha = (Math.acos(Math.min(1, Math.max(-1, cosHa))) * 180) / Math.PI
  const noonUtc = 720 - 4 * lon - eqTime
  return { sunrise: noonUtc - 4 * ha + UTC_OFFSET_MIN, sunset: noonUtc + 4 * ha + UTC_OFFSET_MIN }
}

/** Day/night factor in [0, 1]: 0 outside sunrise–sunset, otherwise a half sine peaking at solar noon. */
export function daylightAt(minutes: number, { sunrise, sunset }: SunTimes): number {
  if (minutes <= sunrise || minutes >= sunset) return 0
  return Math.sin((Math.PI * (minutes - sunrise)) / (sunset - sunrise))
}
