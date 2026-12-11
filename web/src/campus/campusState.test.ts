import { describe, expect, it } from 'vitest'
import type { PlanResponse } from '../api/client'
import { planFixture } from '../test/fixtures'
import type { Building, CampusData } from './campusData'
import { campus } from './campusData'
import { campusSlotState, slotCount } from './campusState'
import { daylightAt, sunTimes } from './sun'

const square: Building['footprint'] = [[0, 0], [1, 0], [1, -1], [0, -1]]
const mk = (id: string, loadShare: number, hvacShare: number, solarRoof: boolean): Building => ({
  id, name: id, kind: 'academic', footprint: square, floors: 1, heightM: 3,
  loadShare, hvacShare, critical: id === 'a', solarRoof,
})
const data: CampusData = {
  ...campus,
  buildings: [mk('a', 0.75, 0.5, true), mk('b', 0.25, 0.5, false)],
}

type Sched = Partial<Record<keyof PlanResponse['plan']['schedule'], Record<number, number>>>
function plan(sched: Sched, outage: number[] = []): PlanResponse {
  const base = planFixture()
  const schedule = { ...base.plan.schedule }
  for (const [key, values] of Object.entries(sched)) {
    const k = key as keyof typeof schedule
    const arr = [...schedule[k]]
    for (const [i, v] of Object.entries(values)) arr[Number(i)] = v
    schedule[k] = arr
  }
  const flags = [...base.signals.outage]
  outage.forEach((i) => { flags[i] = true })
  return { ...base, plan: { ...base.plan, schedule }, signals: { ...base.signals, outage: flags } }
}

describe('campusSlotState', () => {
  it('reports slot count and rejects slots outside the plan', () => {
    const p = plan({})
    expect(slotCount(p)).toBe(96)
    expect(() => campusSlotState(p, -1, 'plan', data)).toThrow(RangeError)
    expect(() => campusSlotState(p, 96, 'plan', data)).toThrow(RangeError)
    expect(() => campusSlotState(p, 1.5, 'plan', data)).toThrow(RangeError)
  })

  it('builds site supply, demand, EV and SoC from the plan arrays', () => {
    const p = plan({
      grid_import_kw: { 4: 60 }, solar_used_kw: { 4: 30 }, battery_discharge_kw: { 4: 10 },
      generator_kw: { 4: 0 }, base_load_kw: { 4: 80 }, hvac_kw: { 4: 20 }, ev_charge_kw: { 4: 5 },
      battery_soc_kwh: { 4: 42 },
    })
    const s = campusSlotState(p, 4, 'plan', data)
    expect(s.slot).toBe(4)
    expect(s.time).toBe('01:00')
    expect(s.mode).toBe('plan')
    expect(s.siteSupply).toEqual({ grid: 60, solar: 30, battery: 10, generator: 0 })
    expect(s.siteDemandKw).toBe(105)
    expect(s.evChargeKw).toBe(5)
    expect(s.batterySocKwh).toBe(42)
  })

  it('splits building loads by share and they sum to base + hvac', () => {
    const p = plan({ base_load_kw: { 8: 80 }, hvac_kw: { 8: 20 }, ev_charge_kw: { 8: 7 }, grid_import_kw: { 8: 107 } })
    const s = campusSlotState(p, 8, 'plan', data)
    expect(s.buildings.map((b) => b.loadKw)).toEqual([0.75 * 80 + 0.5 * 20, 0.25 * 80 + 0.5 * 20])
    expect(s.buildings.reduce((t, b) => t + b.loadKw, 0)).toBeCloseTo(100, 9)
    const real = campusSlotState(p, 8, 'plan')
    expect(real.buildings).toHaveLength(campus.buildings.length)
    expect(real.buildings.reduce((t, b) => t + b.loadKw, 0)).toBeCloseTo(100, 9)
  })

  it('gives each building the site supply shares scaled to its load', () => {
    const p = plan({
      grid_import_kw: { 8: 50 }, solar_used_kw: { 8: 30 }, battery_discharge_kw: { 8: 20 },
      base_load_kw: { 8: 80 }, hvac_kw: { 8: 20 },
    })
    const [a] = campusSlotState(p, 8, 'plan', data).buildings
    expect(a.loadKw).toBe(70)
    expect(a.mix.grid).toBeCloseTo(35, 9)
    expect(a.mix.solar).toBeCloseTo(21, 9)
    expect(a.mix.battery).toBeCloseTo(14, 9)
    expect(a.mix.generator).toBe(0)
    expect(a.powered).toBe(true)
    expect(a.dominant).toBe('grid')
    expect(a.critical).toBe(true)
  })

  it('picks the dominant source and breaks ties in order grid, solar, battery, generator', () => {
    const base = { base_load_kw: { 0: 10, 1: 10, 2: 10, 3: 10 } }
    const dom = (i: number, sched: Sched) => campusSlotState(plan({ ...base, ...sched }), i, 'plan', data).buildings[0].dominant
    expect(dom(0, { solar_used_kw: { 0: 5 }, generator_kw: { 0: 4 } })).toBe('solar')
    expect(dom(1, { battery_discharge_kw: { 1: 6 }, generator_kw: { 1: 6 } })).toBe('battery')
    expect(dom(2, { grid_import_kw: { 2: 5 }, solar_used_kw: { 2: 5 } })).toBe('grid')
    expect(dom(3, { generator_kw: { 3: 10 } })).toBe('generator')
  })

  it('treats zero supply with load as unpowered, and zero load as powered with no dominant', () => {
    const dark = campusSlotState(plan({ base_load_kw: { 5: 10 } }), 5, 'plan', data)
    expect(dark.buildings.every((b) => !b.powered && b.dominant === null)).toBe(true)
    expect(dark.buildings[0].mix).toEqual({ grid: 0, solar: 0, battery: 0, generator: 0 })
    const idle = campusSlotState(plan({}), 5, 'plan', data)
    expect(idle.buildings.every((b) => b.powered && b.loadKw === 0 && b.dominant === null)).toBe(true)
  })

  it('grid-only: an outage slot leaves every building dark', () => {
    const p = plan({ base_load_kw: { 10: 100 }, hvac_kw: { 10: 40 }, battery_discharge_kw: { 10: 90 },
      generator_kw: { 10: 50 }, battery_soc_kwh: { 10: 30 } }, [10])
    const s = campusSlotState(p, 10, 'grid-only', data)
    expect(s.outage).toBe(true)
    expect(s.mode).toBe('grid-only')
    expect(s.siteSupply).toEqual({ grid: 0, solar: 0, battery: 0, generator: 0 })
    expect(s.batterySocKwh).toBe(0)
    for (const b of s.buildings) {
      expect(b.powered).toBe(false)
      expect(b.dominant).toBeNull()
      expect(b.mix).toEqual({ grid: 0, solar: 0, battery: 0, generator: 0 })
    }
  })

  it('plan mode: the same outage slot is lit by battery and generator', () => {
    const p = plan({ base_load_kw: { 10: 100 }, hvac_kw: { 10: 40 }, battery_discharge_kw: { 10: 90 },
      generator_kw: { 10: 50 } }, [10])
    const s = campusSlotState(p, 10, 'plan', data)
    expect(s.outage).toBe(true)
    expect(s.siteSupply).toEqual({ grid: 0, solar: 0, battery: 90, generator: 50 })
    expect(s.buildings.every((b) => b.powered && b.dominant === 'battery')).toBe(true)
  })

  it('grid-only without an outage runs everything on grid, ignoring solar/battery/generator', () => {
    const p = plan({ base_load_kw: { 12: 80 }, hvac_kw: { 12: 20 }, ev_charge_kw: { 12: 10 },
      solar_used_kw: { 12: 50 }, battery_discharge_kw: { 12: 30 }, generator_kw: { 12: 5 },
      battery_soc_kwh: { 12: 99 } })
    const s = campusSlotState(p, 12, 'grid-only', data)
    expect(s.siteSupply).toEqual({ grid: 110, solar: 0, battery: 0, generator: 0 })
    expect(s.siteDemandKw).toBe(110)
    expect(s.batterySocKwh).toBe(0)
    for (const b of s.buildings) {
      expect(b.powered).toBe(true)
      expect(b.dominant).toBe('grid')
      expect(b.mix).toEqual({ grid: b.loadKw, solar: 0, battery: 0, generator: 0 })
      expect(b.solarRoofActive).toBe(false)
    }
  })

  it('solar roofs are active only in plan mode with solar_used > 0', () => {
    const p = plan({ solar_used_kw: { 40: 25 }, base_load_kw: { 40: 10, 41: 10 }, grid_import_kw: { 41: 10 } })
    const roofs = (i: number, mode: 'plan' | 'grid-only') =>
      campusSlotState(p, i, mode, data).buildings.map((b) => b.solarRoofActive)
    expect(roofs(40, 'plan')).toEqual([true, false])
    expect(roofs(41, 'plan')).toEqual([false, false])
    expect(roofs(40, 'grid-only')).toEqual([false, false])
  })

  it('daylight follows a sine between the real sunrise and sunset of the plan date', () => {
    const p = plan({})
    const { sunrise, sunset } = sunTimes(p.date)
    const d = (i: number) => campusSlotState(p, i, 'plan', data).daylight
    const slotAt = (minutes: number) => Math.floor(minutes / 15)
    expect(d(0)).toBe(0)
    expect(d(slotAt(sunrise))).toBe(0) // the slot that starts before sunrise
    expect(d(slotAt(sunrise) + 1)).toBeGreaterThan(0)
    expect(d(slotAt(sunset) + 1)).toBe(0)
    expect(d(95)).toBe(0)
    const noon = slotAt((sunrise + sunset) / 2)
    expect(d(noon)).toBeGreaterThan(0.99)
    expect(d(24)).toBeCloseTo(daylightAt(360, { sunrise, sunset }), 12) // 06:00
    expect(campusSlotState(p, 48, 'plan', data).time).toBe('12:00')
  })

  it('does not mutate its inputs', () => {
    const p = plan({ base_load_kw: { 3: 10 }, grid_import_kw: { 3: 10 } }, [3])
    const before = JSON.stringify(p)
    const dataBefore = JSON.stringify(data)
    campusSlotState(p, 3, 'plan', data)
    campusSlotState(p, 3, 'grid-only', data)
    expect(JSON.stringify(p)).toBe(before)
    expect(JSON.stringify(data)).toBe(dataBefore)
  })
})
