import { pointInPolygon, signedArea, type Building, type BuildingKind, type CampusData, type Point } from '../campusData'

// Pure shape helpers for the 3D campus (no Three.js here, so they are unit-tested in jsdom).
// World axes follow campusData: +x east, +z south, y up. A Three.js Shape lives in its own (X, Y) plane, so we
// build it from (x, -z) and rotate the extruded geometry -90 deg about X: shape Y = -z maps back to world z, and
// the extrusion depth becomes the height.

export type Quality = 'high' | 'low'
export type LandmarkKind = 'curved' | 'mosque' | 'round'

export interface BuildingDescriptor {
  id: string
  name: string
  kind: BuildingKind
  /** Footprint used for the body (round buildings are smoothed into a fine ring). World (x, z). */
  footprint: Point[]
  /** Same footprint in Three.js shape space (x, -z). */
  shapePoints: [number, number][]
  heightM: number
  floors: number
  floorHeightM: number
  centroid: Point
  landmark: LandmarkKind | null
  /** Centre and radius for round buildings, otherwise null. */
  round: { centre: Point; radius: number } | null
  solarRoof: boolean
  critical: boolean
}

export function toShapePoints(footprint: Point[]): [number, number][] {
  return footprint.map(([x, z]) => [x, -z])
}

export function floorHeight(b: Pick<Building, 'heightM' | 'floors'>): number {
  return b.heightM / b.floors
}

/** Area-weighted centroid; falls back to the vertex average for degenerate rings. */
export function centroidOf(polygon: Point[]): Point {
  const area = signedArea(polygon)
  if (Math.abs(area) < 1e-9) {
    const n = polygon.length
    return [polygon.reduce((s, p) => s + p[0], 0) / n, polygon.reduce((s, p) => s + p[1], 0) / n]
  }
  let cx = 0
  let cz = 0
  for (let i = 0; i < polygon.length; i++) {
    const [x1, z1] = polygon[i]
    const [x2, z2] = polygon[(i + 1) % polygon.length]
    const f = x1 * -z2 - x2 * -z1
    cx += (x1 + x2) * f
    cz += (z1 + z2) * f
  }
  return [cx / (6 * area), cz / (6 * area)]
}

/** Counter-clockwise ring (seen from above, north up) around `centre`. */
export function circlePolygon([cx, cz]: Point, radius: number, segments: number): Point[] {
  const ring: Point[] = []
  for (let i = 0; i < segments; i++) {
    const t = (2 * Math.PI * i) / segments
    ring.push([cx + radius * Math.cos(t), cz - radius * Math.sin(t)])
  }
  return ring
}

/** Fits a circle to a footprint; round when it has many corners at nearly equal distance from the centre. */
export function roundFit(polygon: Point[]): { centre: Point; radius: number; isRound: boolean } {
  const centre = centroidOf(polygon)
  const dists = polygon.map(([x, z]) => Math.hypot(x - centre[0], z - centre[1]))
  const radius = dists.reduce((s, d) => s + d, 0) / dists.length
  const spread = Math.sqrt(dists.reduce((s, d) => s + (d - radius) ** 2, 0) / dists.length)
  return { centre, radius, isRound: polygon.length >= 10 && radius > 0 && spread / radius < 0.08 }
}

function landmarkOf(b: Building, round: boolean): LandmarkKind | null {
  if (b.kind === 'mosque') return 'mosque'
  if (round) return 'round'
  if (b.id === 'main-curved') return 'curved'
  return null
}

/** One render/picking descriptor per building, in data order. */
export function buildingDescriptors(data: CampusData): BuildingDescriptor[] {
  return data.buildings.map((b) => {
    const fit = roundFit(b.footprint)
    const footprint = fit.isRound ? circlePolygon(fit.centre, fit.radius, 48) : b.footprint
    return {
      id: b.id,
      name: b.name,
      kind: b.kind,
      footprint,
      shapePoints: toShapePoints(footprint),
      heightM: b.heightM,
      floors: b.floors,
      floorHeightM: floorHeight(b),
      centroid: centroidOf(b.footprint),
      landmark: landmarkOf(b, fit.isRound),
      round: fit.isRound ? { centre: fit.centre, radius: fit.radius } : null,
      solarRoof: b.solarRoof,
      critical: b.critical,
    }
  })
}

/** Angle (radians, about +y) that turns world +z onto the polygon's longest edge, folded into [-pi/2, pi/2]. */
function longestEdgeAngle(polygon: Point[]): number {
  let best = 0
  let angle = 0
  for (let i = 0; i < polygon.length; i++) {
    const [x1, z1] = polygon[i]
    const [x2, z2] = polygon[(i + 1) % polygon.length]
    const len = Math.hypot(x2 - x1, z2 - z1)
    if (len > best + 1e-9) {
      best = len
      angle = Math.atan2(x2 - x1, z2 - z1)
    }
  }
  if (angle > Math.PI / 2) angle -= Math.PI
  if (angle < -Math.PI / 2) angle += Math.PI
  return Math.abs(angle) < 1e-12 ? 0 : angle
}

export interface Frame {
  cx: number
  cz: number
  /** Rotation about +y that maps world +z onto the long axis. */
  angle: number
  /** Size across the long axis. */
  width: number
  /** Size along the long axis. */
  length: number
}

/**
 * A rectangle inscribed in a near-rectangular polygon (field, court), aligned to its longest edge. Uses the
 * second-smallest and second-largest projections on each axis so slightly skewed quads stay inside.
 */
export function fieldFrame(polygon: Point[]): Frame {
  const angle = longestEdgeAngle(polygon)
  const u: Point = [Math.sin(angle), Math.cos(angle)]
  const v: Point = [Math.cos(angle), -Math.sin(angle)]
  const inner = (axis: Point) => {
    const proj = polygon.map(([x, z]) => x * axis[0] + z * axis[1]).sort((a, b) => a - b)
    const lo = proj.length >= 4 ? proj[1] : proj[0]
    const hi = proj.length >= 4 ? proj[proj.length - 2] : proj[proj.length - 1]
    return { lo, hi }
  }
  const pu = inner(u)
  const pv = inner(v)
  const mu = (pu.lo + pu.hi) / 2
  const mv = (pv.lo + pv.hi) / 2
  const clean = (n: number) => (Math.abs(n) < 1e-9 ? 0 : n)
  return {
    cx: clean(u[0] * mu + v[0] * mv),
    cz: clean(u[1] * mu + v[1] * mv),
    angle,
    width: pv.hi - pv.lo,
    length: pu.hi - pu.lo,
  }
}

/** Rooftop solar panel centres on a grid aligned to the roof's longest edge, kept fully inside the roof. */
export function solarPanelLayout(
  roof: Point[], options: { pitch?: number; margin?: number; size?: number } = {},
): { centres: Point[]; angle: number; size: number } {
  const pitch = options.pitch ?? 2.6
  const margin = options.margin ?? 2
  const size = options.size ?? 2
  const angle = longestEdgeAngle(roof)
  const u: Point = [Math.sin(angle), Math.cos(angle)]
  const v: Point = [Math.cos(angle), -Math.sin(angle)]
  const pu = roof.map(([x, z]) => x * u[0] + z * u[1])
  const pv = roof.map(([x, z]) => x * v[0] + z * v[1])
  const toWorld = (a: number, b: number): Point => [u[0] * a + v[0] * b, u[1] * a + v[1] * b]
  const half = size / 2 + margin
  const centres: Point[] = []
  for (let a = Math.min(...pu) + half; a <= Math.max(...pu) - half + 1e-9; a += pitch) {
    for (let b = Math.min(...pv) + half; b <= Math.max(...pv) - half + 1e-9; b += pitch) {
      const corners = [[-half, -half], [half, -half], [half, half], [-half, half]]
        .map(([da, db]) => toWorld(a + da, b + db))
      if (corners.every((c) => pointInPolygon(c, roof))) centres.push(toWorld(a, b))
    }
  }
  return { centres, angle, size }
}

export interface TreeInstance { x: number; z: number; scale: number; rotation: number; colorIndex: number }

/** Small deterministic hash in [0, 1) so tree variety is stable between renders and tests. */
function hash01(n: number): number {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453
  return s - Math.floor(s)
}

/** Instanced tree placements; 'low' keeps every other tree (the canopy still reads as lush, at half the cost). */
export function treeInstances(trees: Point[], quality: Quality, colours = 4): TreeInstance[] {
  return trees
    .filter((_, i) => quality === 'high' || i % 2 === 0)
    .map(([x, z]) => {
      const seed = x * 3.17 + z * 7.31
      return {
        x, z,
        scale: 0.75 + 0.55 * hash01(seed),
        rotation: 2 * Math.PI * hash01(seed + 1),
        colorIndex: Math.min(colours - 1, Math.floor(hash01(seed + 2) * colours)),
      }
    })
}

/** Bounding circle of every building, ground feature and tree. */
export function campusBounds(data: CampusData): { centre: Point; radius: number } {
  const points: Point[] = [
    ...data.buildings.flatMap((b) => b.footprint),
    ...data.ground.flatMap((g) => g.polygon),
    ...data.trees,
  ]
  const xs = points.map((p) => p[0])
  const zs = points.map((p) => p[1])
  const centre: Point = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2]
  const radius = Math.max(...points.map(([x, z]) => Math.hypot(x - centre[0], z - centre[1])))
  return { centre, radius }
}

/** Margin (metres) the model base extends beyond the outermost building, ground feature or tree. */
export const PLINTH_MARGIN = 16

/** The four ground corners of the model base (y = 0), with its margin. */
export function plinthCorners(data: CampusData): [number, number, number][] {
  const pts: Point[] = [...data.buildings.flatMap((b) => b.footprint), ...data.ground.flatMap((g) => g.polygon), ...data.trees]
  const minX = Math.min(...pts.map((p) => p[0])) - PLINTH_MARGIN
  const maxX = Math.max(...pts.map((p) => p[0])) + PLINTH_MARGIN
  const minZ = Math.min(...pts.map((p) => p[1])) - PLINTH_MARGIN
  const maxZ = Math.max(...pts.map((p) => p[1])) + PLINTH_MARGIN
  return [[minX, 0, minZ], [maxX, 0, minZ], [maxX, 0, maxZ], [minX, 0, maxZ]]
}

/**
 * Smallest camera distance from `target` (looking at it from `azimuthDeg` / `elevationDeg`, see cameraPosition)
 * at which every point stays inside the view. `fill` is the fraction of the half-width / half-height the
 * outermost point may use (1 = touching the edge, 0.92 = a small border).
 */
export function fitDistance(
  points: [number, number, number][], target: [number, number, number], azimuthDeg: number, elevationDeg: number,
  fovDeg: number, aspect: number, fill = 1,
): number {
  const az = (azimuthDeg * Math.PI) / 180
  const el = (elevationDeg * Math.PI) / 180
  const f = [-Math.sin(az) * Math.cos(el), -Math.sin(el), -Math.cos(az) * Math.cos(el)]
  const rl = Math.hypot(f[2], f[0])
  const r = [-f[2] / rl, 0, f[0] / rl]
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]
  const tanV = Math.tan((fovDeg * Math.PI) / 360) * fill
  const tanH = tanV * aspect
  let distance = 0
  for (const p of points) {
    const q = [p[0] - target[0], p[1] - target[1], p[2] - target[2]]
    const along = q[0] * f[0] + q[1] * f[1] + q[2] * f[2]
    const x = Math.abs(q[0] * r[0] + q[1] * r[1] + q[2] * r[2])
    const y = Math.abs(q[0] * u[0] + q[1] * u[1] + q[2] * u[2])
    distance = Math.max(distance, x / tanH - along, y / tanV - along)
  }
  return distance
}

/** Camera distance that fits a sphere of `radius` in a perspective view (`fovDeg` vertical) at this aspect. */
export function frameDistance(radius: number, fovDeg: number, aspect: number): number {
  const vHalf = (fovDeg * Math.PI) / 360
  const hHalf = Math.atan(Math.tan(vHalf) * aspect)
  return radius / Math.sin(Math.min(vHalf, hHalf))
}

/**
 * Camera position around `target`: `azimuthDeg` is measured from south (+z) towards east (+x), so 45 is
 * south-east; `elevationDeg` is the angle above the ground plane.
 */
export function cameraPosition(
  target: [number, number, number], distance: number, azimuthDeg: number, elevationDeg: number,
): [number, number, number] {
  const az = (azimuthDeg * Math.PI) / 180
  const el = (elevationDeg * Math.PI) / 180
  const flat = distance * Math.cos(el)
  return [target[0] + flat * Math.sin(az), target[1] + distance * Math.sin(el), target[2] + flat * Math.cos(az)]
}
