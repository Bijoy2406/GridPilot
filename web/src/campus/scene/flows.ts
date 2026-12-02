import type { Point } from '../campusData'
import type { CampusSlotState, PowerSource } from '../campusState'
import type { BuildingDescriptor } from './geometry'

// Energy-flow routes for the 3D campus (pure; no Three.js). Grid power enters at a connection on the west edge;
// battery and generator sit in a yard south of the field; solar flows from the rooftop arrays.

export type Vec3 = [number, number, number]

export const GRID_POINT: Vec3 = [-127, 9, 18]
export const BATTERY_POINT: Vec3 = [-17, 3.5, 82]
export const GENERATOR_POINT: Vec3 = [-4, 3.5, 82]

export interface FlowRoute { id: string; buildingId: string; source: PowerSource; from: Vec3; to: Vec3 }

const ORDER: readonly PowerSource[] = ['grid', 'solar', 'battery', 'generator']

function nearestRoof(target: BuildingDescriptor, roofs: BuildingDescriptor[]): BuildingDescriptor | null {
  let best: BuildingDescriptor | null = null
  let bestD = Infinity
  for (const r of roofs) {
    if (r.id === target.id) continue
    const d = Math.hypot(r.centroid[0] - target.centroid[0], r.centroid[1] - target.centroid[1])
    if (d < bestD) { best = r; bestD = d }
  }
  return best
}

/**
 * One route per powered building and source that carries at least `minShare` of its load (the dominant source
 * always gets one). A building that is itself a solar roof shows its solar on the roof, not as a line.
 */
export function flowRoutes(
  state: CampusSlotState | null, descriptors: BuildingDescriptor[], minShare = 0.2,
): FlowRoute[] {
  if (!state) return []
  const byId = new Map(descriptors.map((d) => [d.id, d]))
  const roofs = descriptors.filter((d) => d.solarRoof)
  const routes: FlowRoute[] = []
  for (const b of state.buildings) {
    const d = byId.get(b.id)
    if (!d || !b.powered || b.loadKw <= 0) continue
    const to: Vec3 = [d.centroid[0], d.heightM + 1.5, d.centroid[1]]
    for (const source of ORDER) {
      if (source !== b.dominant && b.mix[source] < minShare * b.loadKw) continue
      if (b.mix[source] <= 0) continue
      let from: Vec3
      if (source === 'grid') from = GRID_POINT
      else if (source === 'battery') from = BATTERY_POINT
      else if (source === 'generator') from = GENERATOR_POINT
      else {
        if (d.solarRoof) continue
        const roof = nearestRoof(d, roofs)
        if (!roof) continue
        from = [roof.centroid[0], roof.heightM + 1.5, roof.centroid[1]]
      }
      routes.push({ id: `${source}:${b.id}`, buildingId: b.id, source, from, to })
    }
  }
  return routes
}

/** Points on a raised quadratic arc from `from` to `to` (segments + 1 points). */
export function arcPoints(from: Vec3, to: Vec3, segments = 24): Vec3[] {
  const span = Math.hypot(to[0] - from[0], to[2] - from[2])
  const mid: Vec3 = [(from[0] + to[0]) / 2, Math.max(from[1], to[1]) + 6 + span * 0.22, (from[2] + to[2]) / 2]
  const pts: Vec3[] = []
  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    const a = (1 - t) ** 2
    const b = 2 * (1 - t) * t
    const c = t ** 2
    pts.push([
      a * from[0] + b * mid[0] + c * to[0],
      a * from[1] + b * mid[1] + c * to[1],
      a * from[2] + b * mid[2] + c * to[2],
    ])
  }
  return pts
}

/** Trees outside `radius` of every centre (keeps the grid connection and the yard visible). */
export function clearAround(trees: Point[], centres: Point[], radius: number): Point[] {
  return trees.filter(([x, z]) => centres.every(([cx, cz]) => Math.hypot(x - cx, z - cz) > radius))
}
