import { BatteryCharging, Fuel, PowerOff, Sun, UtilityPole, type LucideIcon } from 'lucide-react'
import type { BuildingKind } from './campusData'
import type { BuildingState, CampusSlotState, PowerSource } from './campusState'

// Status vocabulary shared by the legend, building list and panel: every status has a text label and an icon,
// so colour is never the only cue.

export type CampusStatus = PowerSource | 'none'

export const STATUS_ORDER: readonly CampusStatus[] = ['grid', 'solar', 'battery', 'generator', 'none']
export const SOURCE_ORDER: readonly PowerSource[] = ['grid', 'solar', 'battery', 'generator']

export const STATUS_LABEL: Record<CampusStatus, string> = {
  grid: 'Grid', solar: 'Solar', battery: 'Battery', generator: 'Generator', none: 'No power',
}

export const STATUS_ICON: Record<CampusStatus, LucideIcon> = {
  grid: UtilityPole, solar: Sun, battery: BatteryCharging, generator: Fuel, none: PowerOff,
}

export const KIND_LABEL: Record<BuildingKind, string> = {
  academic: 'Academic', admin: 'Administration', mosque: 'Mosque', hall: 'Residential hall',
  sports: 'Sports', library: 'Library', other: 'Other',
}

/** Status shown for a building; a powered building with no load of its own takes the site's main source. */
export function buildingStatus(b: BuildingState, site: CampusSlotState): CampusStatus {
  if (!b.powered) return 'none'
  if (b.dominant) return b.dominant
  let best: PowerSource | null = null
  for (const source of SOURCE_ORDER) {
    if (site.siteSupply[source] > (best ? site.siteSupply[best] : 0)) best = source
  }
  return best ?? (site.outage ? 'none' : 'grid')
}

/** kW with one decimal, e.g. "17.8 kW"; tiny negatives from floating point never show as "-0.0". */
export function formatKw(kw: number): string {
  const text = kw.toFixed(1)
  return `${text === '-0.0' ? '0.0' : text} kW`
}

export function poweredCount(state: CampusSlotState): number {
  return state.buildings.filter((b) => b.powered).length
}
