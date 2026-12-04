import data from './campus.json'

// Illustrative DIU campus model. Footprints, floor counts and heights are approximate estimates traced from a
// satellite screenshot (scale calibrated on the football pitch) and an aerial photo; they are not survey data.
//
// Coordinates are metres in the ground plane: origin (0, 0) = centre of the football pitch, +x = east,
// +z = south (Three.js convention: y is up, so north is -z). Polygons list each corner once; the closing edge
// back to the first point is implicit.
//
// Winding: every footprint and ground polygon is counter-clockwise seen from above with north up (e.g. east,
// then north). `signedArea` is the standard shoelace formula on (east, north) = (x, -z), so CCW rings have a
// positive area. A Three.js Shape built from (x, -z) and rotated -90 deg about X keeps this winding.

export type BuildingKind = 'academic' | 'admin' | 'mosque' | 'hall' | 'sports' | 'library' | 'other'

export type Point = [number, number]

export interface Building {
  id: string
  name: string
  kind: BuildingKind
  footprint: Point[]
  floors: number
  heightM: number
  loadShare: number
  hvacShare: number
  critical: boolean
  solarRoof: boolean
  label?: [number, number, number]
}

export interface GroundFeature {
  id: string
  kind: 'field' | 'court' | 'road' | 'path' | 'plaza' | 'water' | 'parking'
  polygon: Point[]
}

export interface CampusData {
  name: string
  metresPerPixel: number
  buildings: Building[]
  ground: GroundFeature[]
  trees: Point[]
}

const EPS = 1e-9
const SHARE_TOLERANCE = 1e-6

/** Shoelace area on (x, north = -z); positive when counter-clockwise seen from above. */
export function signedArea(polygon: Point[]): number {
  let twice = 0
  for (let i = 0; i < polygon.length; i++) {
    const [x1, z1] = polygon[i]
    const [x2, z2] = polygon[(i + 1) % polygon.length]
    twice += x1 * -z2 - x2 * -z1
  }
  return twice / 2
}

export function isCounterClockwise(polygon: Point[]): boolean {
  return signedArea(polygon) > EPS
}

function cross(o: Point, a: Point, b: Point): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
}

function onSegment(p: Point, a: Point, b: Point): boolean {
  return Math.min(a[0], b[0]) - EPS <= p[0] && p[0] <= Math.max(a[0], b[0]) + EPS
    && Math.min(a[1], b[1]) - EPS <= p[1] && p[1] <= Math.max(a[1], b[1]) + EPS
}

/** True when segments ab and cd share any point (touching counts). */
export function segmentsIntersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const d1 = cross(c, d, a)
  const d2 = cross(c, d, b)
  const d3 = cross(a, b, c)
  const d4 = cross(a, b, d)
  if (((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS))
    && ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS))) return true
  return (Math.abs(d1) <= EPS && onSegment(a, c, d)) || (Math.abs(d2) <= EPS && onSegment(b, c, d))
    || (Math.abs(d3) <= EPS && onSegment(c, a, b)) || (Math.abs(d4) <= EPS && onSegment(d, a, b))
}

/** True when segments ab and cd cross at a single interior point (touching or sharing a wall does not count). */
function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const d1 = cross(c, d, a)
  const d2 = cross(c, d, b)
  const d3 = cross(a, b, c)
  const d4 = cross(a, b, d)
  return ((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS))
    && ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS))
}

/** Even-odd ray test; points exactly on the boundary may go either way. */
export function pointInPolygon([x, z]: Point, polygon: Point[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, zi] = polygon[i]
    const [xj, zj] = polygon[j]
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

function centroid(polygon: Point[]): Point {
  const area = signedArea(polygon)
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

function selfIntersects(polygon: Point[]): boolean {
  const n = polygon.length
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const adjacent = j === i + 1 || (i === 0 && j === n - 1)
      if (adjacent) continue
      if (segmentsIntersect(polygon[i], polygon[(i + 1) % n], polygon[j], polygon[(j + 1) % n])) return true
    }
  }
  return false
}

/** Interiors overlap: edges cross, a vertex lies strictly inside the other, or one contains the other's centroid. */
function polygonsOverlap(a: Point[], b: Point[]): boolean {
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      if (segmentsCross(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length])) return true
    }
  }
  const strictlyInside = (p: Point, poly: Point[]) => pointInPolygon(p, poly)
    && !poly.some((q, k) => {
      const r = poly[(k + 1) % poly.length]
      return Math.abs(cross(q, r, p)) <= 1e-6 && onSegment(p, q, r)
    })
  return a.some((p) => strictlyInside(p, b)) || b.some((p) => strictlyInside(p, a))
    || pointInPolygon(centroid(a), b) || pointInPolygon(centroid(b), a)
}

function checkPolygon(label: string, polygon: Point[], problems: string[]): boolean {
  const keys = polygon.map(([x, z]) => `${x},${z}`)
  if (new Set(keys).size !== keys.length) problems.push(`${label}: has duplicate points (do not repeat the first point)`)
  if (new Set(keys).size < 3) {
    problems.push(`${label}: needs at least 3 distinct points`)
    return false
  }
  if (polygon.some((p) => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) {
    problems.push(`${label}: has non-numeric coordinates`)
    return false
  }
  let ok = true
  if (selfIntersects(polygon)) {
    problems.push(`${label}: polygon self-intersects`)
    ok = false
  }
  if (!isCounterClockwise(polygon)) {
    problems.push(`${label}: polygon must be counter-clockwise seen from above (positive shoelace area on x, -z)`)
    ok = false
  }
  return ok
}

/** Human-readable problems with the campus data; an empty array means it is valid. */
export function validateCampus(campusData: CampusData): string[] {
  const problems: string[] = []
  if (!(campusData.metresPerPixel > 0)) problems.push('metresPerPixel must be > 0')

  const seen = new Set<string>()
  for (const id of [...campusData.buildings.map((b) => b.id), ...campusData.ground.map((g) => g.id)]) {
    if (seen.has(id)) problems.push(`duplicate id "${id}"`)
    seen.add(id)
  }

  const goodFootprints: Building[] = []
  for (const b of campusData.buildings) {
    const label = `building "${b.id}"`
    if (checkPolygon(label, b.footprint, problems)) goodFootprints.push(b)
    if (!(b.floors > 0) || !Number.isInteger(b.floors)) problems.push(`${label}: floors must be a whole number > 0`)
    if (!(b.heightM > 0)) problems.push(`${label}: heightM must be > 0`)
    if (!(b.loadShare >= 0 && b.loadShare <= 1)) problems.push(`${label}: loadShare must be between 0 and 1`)
    if (!(b.hvacShare >= 0 && b.hvacShare <= 1)) problems.push(`${label}: hvacShare must be between 0 and 1`)
  }
  for (const g of campusData.ground) checkPolygon(`ground "${g.id}"`, g.polygon, problems)

  for (let i = 0; i < goodFootprints.length; i++) {
    for (let j = i + 1; j < goodFootprints.length; j++) {
      const [a, b] = [goodFootprints[i], goodFootprints[j]]
      if (polygonsOverlap(a.footprint, b.footprint)) problems.push(`buildings "${a.id}" and "${b.id}" overlap`)
    }
  }

  for (const key of ['loadShare', 'hvacShare'] as const) {
    const sum = campusData.buildings.reduce((total, b) => total + b[key], 0)
    if (Math.abs(sum - 1) > SHARE_TOLERANCE) problems.push(`${key} values sum to ${sum}, expected 1 ± ${SHARE_TOLERANCE}`)
  }

  // Trees stand on open ground, so a tree point inside a building footprint is a data error.
  campusData.trees.forEach((tree, index) => {
    const host = goodFootprints.find((b) => pointInPolygon(tree, b.footprint))
    if (host) problems.push(`tree ${index} at (${tree[0]}, ${tree[1]}) is inside building "${host.id}"`)
  })
  return problems
}

function loadCampus(raw: unknown): CampusData {
  const parsed = raw as CampusData
  const problems = validateCampus(parsed)
  if (problems.length > 0) throw new Error(`campus.json is invalid:\n${problems.join('\n')}`)
  return parsed
}

export const campus: CampusData = loadCampus(data)
