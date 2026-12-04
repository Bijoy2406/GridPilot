import type { PlanResponse } from '../api/client'
import { slotTimeLabel } from '../chart/scheduleData'
import { campus } from './campusData'
import type { CampusData } from './campusData'

export type PowerSource = 'grid' | 'solar' | 'battery' | 'generator'
export type CampusMode = 'grid-only' | 'plan'

/** Power per source, kW. */
export interface SupplyMix { grid: number; solar: number; battery: number; generator: number }

export interface BuildingState {
  id: string
  powered: boolean
  loadKw: number
  mix: SupplyMix
  dominant: PowerSource | null
  solarRoofActive: boolean
  critical: boolean
}

export interface CampusSlotState {
  slot: number
  time: string
  outage: boolean
  mode: CampusMode
  siteDemandKw: number
  siteSupply: SupplyMix
  evChargeKw: number
  batterySocKwh: number
  daylight: number
  buildings: BuildingState[]
}

// Tie-break order for the dominant source.
const SOURCES: readonly PowerSource[] = ['grid', 'solar', 'battery', 'generator']

const zeroMix = (): SupplyMix => ({ grid: 0, solar: 0, battery: 0, generator: 0 })

export function slotCount(plan: PlanResponse): number {
  return plan.plan.schedule.base_load_kw.length
}

const SUNRISE_MIN = 5 * 60 + 45
const SUNSET_MIN = 18 * 60 + 15

/**
 * Day/night factor in [0, 1] from the slot's local clock time (minutes since midnight): 0 before 05:45 and
 * from 18:15, otherwise a half sine peaking at 1 at 12:00. Presentation only; not a solar forecast.
 */
function daylightAt(minutes: number): number {
  if (minutes <= SUNRISE_MIN || minutes >= SUNSET_MIN) return 0
  return Math.sin((Math.PI * (minutes - SUNRISE_MIN)) / (SUNSET_MIN - SUNRISE_MIN))
}

function dominantOf(mix: SupplyMix): PowerSource | null {
  let best: PowerSource | null = null
  let bestKw = 0
  for (const source of SOURCES) {
    if (mix[source] > bestKw) { best = source; bestKw = mix[source] }
  }
  return best
}

/**
 * Per-building power status for one 15-minute slot. Pure; no rounding. 'plan' follows the plan's own supply
 * arrays; 'grid-only' is the "Without Gridpilot AI" counterfactual (grid only, dark during outages).
 */
export function campusSlotState(
  plan: PlanResponse, slot: number, mode: CampusMode, data: CampusData = campus,
): CampusSlotState {
  const count = slotCount(plan)
  if (!Number.isInteger(slot) || slot < 0 || slot >= count) {
    throw new RangeError(`slot ${slot} is outside the plan (0-${count - 1})`)
  }
  const s = plan.plan.schedule
  const outage = plan.signals.outage[slot] === true
  const base = s.base_load_kw[slot]
  const hvac = s.hvac_kw[slot]
  const ev = s.ev_charge_kw[slot]
  const siteDemandKw = base + hvac + ev

  let siteSupply: SupplyMix
  if (mode === 'plan') {
    siteSupply = {
      grid: s.grid_import_kw[slot], solar: s.solar_used_kw[slot],
      battery: s.battery_discharge_kw[slot], generator: s.generator_kw[slot],
    }
  } else {
    siteSupply = outage ? zeroMix() : { ...zeroMix(), grid: siteDemandKw }
  }
  const supplyTotal = siteSupply.grid + siteSupply.solar + siteSupply.battery + siteSupply.generator
  const solarActive = mode === 'plan' && s.solar_used_kw[slot] > 0
  const gridOnlyDark = mode === 'grid-only' && outage

  const buildings = data.buildings.map((b): BuildingState => {
    const loadKw = b.loadShare * base + b.hvacShare * hvac
    let mix = zeroMix()
    if (mode === 'grid-only') {
      if (!gridOnlyDark) mix = { ...mix, grid: loadKw }
    } else if (supplyTotal > 0) {
      mix = {
        grid: loadKw * (siteSupply.grid / supplyTotal),
        solar: loadKw * (siteSupply.solar / supplyTotal),
        battery: loadKw * (siteSupply.battery / supplyTotal),
        generator: loadKw * (siteSupply.generator / supplyTotal),
      }
    }
    const powered = gridOnlyDark ? false : loadKw === 0 || supplyTotal > 0
    return {
      id: b.id, powered, loadKw, mix,
      dominant: powered ? dominantOf(mix) : null,
      solarRoofActive: b.solarRoof && solarActive,
      critical: b.critical,
    }
  })

  const time = slotTimeLabel(plan.plan.start, slot)
  const [hours, minutes] = time.split(':').map(Number)
  return {
    slot, time, outage, mode, siteDemandKw, siteSupply,
    evChargeKw: ev,
    batterySocKwh: mode === 'plan' ? s.battery_soc_kwh[slot] : 0,
    daylight: daylightAt(hours * 60 + minutes),
    buildings,
  }
}
