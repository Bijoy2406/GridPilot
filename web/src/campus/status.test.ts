import { describe, expect, it } from 'vitest'
import type { BuildingState, CampusSlotState } from './campusState'
import {
  KIND_LABEL, STATUS_ICON, STATUS_LABEL, STATUS_ORDER, buildingStatus, formatKw, poweredCount,
} from './status'

const mix = (grid = 0, solar = 0, battery = 0, generator = 0) => ({ grid, solar, battery, generator })
const building = (over: Partial<BuildingState> = {}): BuildingState => ({
  id: 'a', powered: true, loadKw: 10, mix: mix(10), dominant: 'grid', solarRoofActive: false, critical: false,
  ...over,
})
const site = (over: Partial<CampusSlotState> = {}): CampusSlotState => ({
  slot: 0, time: '00:00', outage: false, mode: 'plan', siteDemandKw: 10, siteSupply: mix(10),
  evChargeKw: 0, batterySocKwh: 0, daylight: 0, buildings: [], ...over,
})

describe('campus status labels', () => {
  it('has a text label and an icon for every status, in legend order', () => {
    expect(STATUS_ORDER).toEqual(['grid', 'solar', 'battery', 'generator', 'none'])
    expect(STATUS_ORDER.map((s) => STATUS_LABEL[s])).toEqual(['Grid', 'Solar', 'Battery', 'Generator', 'No power'])
    const icons = STATUS_ORDER.map((s) => STATUS_ICON[s])
    expect(new Set(icons).size).toBe(5)
    icons.forEach((icon) => expect(icon).toBeTruthy())
  })

  it('uses the dominant source, and No power for an unpowered building', () => {
    expect(buildingStatus(building({ dominant: 'battery' }), site())).toBe('battery')
    expect(buildingStatus(building({ powered: false, dominant: null, mix: mix() }), site({ outage: true }))).toBe('none')
  })

  it('falls back to the site source for a powered building with no load', () => {
    const idle = building({ loadKw: 0, mix: mix(), dominant: null })
    expect(buildingStatus(idle, site({ siteSupply: mix(0, 5) }))).toBe('solar')
    expect(buildingStatus(idle, site({ siteSupply: mix() }))).toBe('grid')
    expect(buildingStatus(idle, site({ siteSupply: mix(), outage: true }))).toBe('none')
  })

  it('formats kW with one decimal and never shows -0.0', () => {
    expect(formatKw(17.752)).toBe('17.8 kW')
    expect(formatKw(0)).toBe('0.0 kW')
    expect(formatKw(-0.00001)).toBe('0.0 kW')
    expect(formatKw(1234.56)).toBe('1234.6 kW')
  })

  it('names every building kind and counts powered buildings', () => {
    expect(KIND_LABEL.admin).toBe('Administration')
    expect(KIND_LABEL.hall).toBe('Residential hall')
    const s = site({ buildings: [building(), building({ id: 'b', powered: false }), building({ id: 'c' })] })
    expect(poweredCount(s)).toBe(2)
  })
})
