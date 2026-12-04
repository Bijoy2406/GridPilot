import { describe, expect, it } from 'vitest'
import { campus } from '../campusData'
import type { BuildingState, CampusSlotState } from '../campusState'
import { BATTERY_POINT, GENERATOR_POINT, GRID_POINT, arcPoints, clearAround, flowRoutes } from './flows'
import { buildingDescriptors } from './geometry'

const descriptors = buildingDescriptors(campus)
const byId = new Map(descriptors.map((d) => [d.id, d]))
const mix = (grid = 0, solar = 0, battery = 0, generator = 0) => ({ grid, solar, battery, generator })

function state(build: (id: string) => Partial<BuildingState>): CampusSlotState {
  return {
    slot: 0, time: '00:00', outage: false, mode: 'plan', siteDemandKw: 0, siteSupply: mix(), evChargeKw: 0,
    batterySocKwh: 0, daylight: 1,
    buildings: campus.buildings.map((b) => ({
      id: b.id, powered: true, loadKw: 10, mix: mix(10), dominant: 'grid', solarRoofActive: false,
      critical: b.critical, ...build(b.id),
    })),
  }
}

describe('energy flow routes', () => {
  it('draws one grid route per powered building from the grid connection to its roof', () => {
    const routes = flowRoutes(state(() => ({})), descriptors)
    expect(routes).toHaveLength(campus.buildings.length)
    for (const r of routes) {
      expect(r.source).toBe('grid')
      expect(r.from).toEqual(GRID_POINT)
      const d = byId.get(r.buildingId)!
      expect(r.to[0]).toBeCloseTo(d.centroid[0])
      expect(r.to[2]).toBeCloseTo(d.centroid[1])
      expect(r.to[1]).toBeGreaterThan(d.heightM)
    }
    expect(new Set(routes.map((r) => r.id)).size).toBe(routes.length)
  })

  it('skips unpowered buildings and sources below the minimum share', () => {
    const routes = flowRoutes(state((id) => (id === 'mosque'
      ? { powered: false, dominant: null, mix: mix() }
      : { mix: mix(1, 0, 8, 1), dominant: 'battery' })), descriptors)
    expect(routes.some((r) => r.buildingId === 'mosque')).toBe(false)
    expect(routes.every((r) => r.source === 'battery')).toBe(true)
    expect(routes.every((r) => r.from === BATTERY_POINT)).toBe(true)
  })

  it('keeps a secondary source above the share and sends generator power from the yard', () => {
    const routes = flowRoutes(state(() => ({ mix: mix(0, 0, 6, 4), dominant: 'battery' })), descriptors)
    const gen = routes.filter((r) => r.source === 'generator')
    expect(gen).toHaveLength(campus.buildings.length)
    expect(gen[0].from).toEqual(GENERATOR_POINT)
  })

  it('sends solar from the nearest other solar roof, and none from a building to itself', () => {
    const routes = flowRoutes(state(() => ({ mix: mix(0, 10), dominant: 'solar' })), descriptors)
    const roofs = descriptors.filter((d) => d.solarRoof)
    for (const r of routes) {
      expect(r.source).toBe('solar')
      const origin = roofs.find((d) => Math.abs(d.centroid[0] - r.from[0]) < 1e-9 && Math.abs(d.centroid[1] - r.from[2]) < 1e-9)
      expect(origin).toBeDefined()
      expect(origin!.id).not.toBe(r.buildingId)
    }
    expect(routes.some((r) => r.buildingId === 'main-north-wing')).toBe(false)
    expect(routes.some((r) => r.buildingId === 'mosque')).toBe(true)
  })

  it('returns no routes without a state', () => {
    expect(flowRoutes(null, descriptors)).toEqual([])
  })
})

describe('arc and clearing helpers', () => {
  it('arcs from start to end and rises above both ends', () => {
    const pts = arcPoints([0, 2, 0], [100, 10, 0], 16)
    expect(pts).toHaveLength(17)
    expect(pts[0]).toEqual([0, 2, 0])
    expect(pts[16][0]).toBeCloseTo(100)
    expect(pts[16][1]).toBeCloseTo(10)
    expect(Math.max(...pts.map((p) => p[1]))).toBeGreaterThan(10)
  })

  it('removes trees around the source yard', () => {
    const trees: [number, number][] = [[0, 0], [5, 0], [20, 0]]
    expect(clearAround(trees, [[0, 0]], 6)).toEqual([[20, 0]])
  })

  it('places the grid connection and yard clear of every building', () => {
    for (const p of [GRID_POINT, BATTERY_POINT, GENERATOR_POINT]) {
      for (const d of descriptors) {
        const r = Math.max(...d.footprint.map(([x, z]) => Math.hypot(x - d.centroid[0], z - d.centroid[1])))
        expect(Math.hypot(p[0] - d.centroid[0], p[2] - d.centroid[1])).toBeGreaterThan(r + 4)
      }
    }
  })
})
