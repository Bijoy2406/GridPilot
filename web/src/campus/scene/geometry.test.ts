import { describe, expect, it } from 'vitest'
import { campus, pointInPolygon, signedArea, type Point } from '../campusData'
import {
  buildingDescriptors, cameraPosition, campusBounds, fitDistance, plinthCorners, circlePolygon, fieldFrame, floorHeight, frameDistance,
  roundFit, solarPanelLayout, toShapePoints, treeInstances,
} from './geometry'

describe('toShapePoints', () => {
  it('maps footprint (x, z) to Three.js shape space (x, -z) so south stays south after the -90 deg X rotation', () => {
    expect(toShapePoints([[1, 2], [3, -4]])).toEqual([[1, -2], [3, 4]])
  })

  it('keeps counter-clockwise footprints counter-clockwise in shape space (positive 2D area)', () => {
    const fp: Point[] = [[0, 0], [10, 0], [10, -10], [0, -10]]
    const pts = toShapePoints(fp)
    let twice = 0
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i]
      const [x2, y2] = pts[(i + 1) % pts.length]
      twice += x1 * y2 - x2 * y1
    }
    expect(twice / 2).toBeCloseTo(signedArea(fp))
    expect(twice).toBeGreaterThan(0)
  })
})

describe('floorHeight', () => {
  it('divides the building height evenly between floors', () => {
    expect(floorHeight({ heightM: 49, floors: 14 })).toBeCloseTo(3.5)
    expect(floorHeight({ heightM: 7, floors: 2 })).toBeCloseTo(3.5)
  })
})

describe('circlePolygon and roundFit', () => {
  it('builds a counter-clockwise ring of the requested radius', () => {
    const ring = circlePolygon([5, -3], 10, 32)
    expect(ring).toHaveLength(32)
    expect(signedArea(ring)).toBeGreaterThan(0)
    for (const [x, z] of ring) expect(Math.hypot(x - 5, z + 3)).toBeCloseTo(10)
  })

  it('recognises a ring as round and a rectangle as not round', () => {
    const fit = roundFit(circlePolygon([2, 2], 6, 16))
    expect(fit.isRound).toBe(true)
    expect(fit.centre[0]).toBeCloseTo(2)
    expect(fit.centre[1]).toBeCloseTo(2)
    expect(fit.radius).toBeCloseTo(6, 0)
    expect(roundFit([[0, 0], [40, 0], [40, -10], [0, -10]]).isRound).toBe(false)
  })
})

describe('buildingDescriptors', () => {
  const descriptors = buildingDescriptors(campus)

  it('produces exactly one pickable descriptor per building id, in data order', () => {
    expect(descriptors.map((d) => d.id)).toEqual(campus.buildings.map((b) => b.id))
    expect(new Set(descriptors.map((d) => d.id)).size).toBe(campus.buildings.length)
  })

  it('carries the height, floors and flags from the data', () => {
    for (const d of descriptors) {
      const b = campus.buildings.find((x) => x.id === d.id)!
      expect(d.heightM).toBe(b.heightM)
      expect(d.floors).toBe(b.floors)
      expect(d.floorHeightM).toBeCloseTo(b.heightM / b.floors)
      expect(d.solarRoof).toBe(b.solarRoof)
      expect(d.shapePoints.length).toBeGreaterThanOrEqual(3)
    }
  })

  it('marks the landmarks: curved main building, mosque and the two round buildings', () => {
    const landmark = Object.fromEntries(descriptors.map((d) => [d.id, d.landmark]))
    expect(landmark['main-curved']).toBe('curved')
    expect(landmark['mosque']).toBe('mosque')
    expect(landmark['round-hall']).toBe('round')
    expect(landmark['round-pavilion']).toBe('round')
    expect(descriptors.filter((d) => d.landmark !== null)).toHaveLength(4)
  })

  it('smooths round buildings into a finer counter-clockwise ring', () => {
    const round = descriptors.find((d) => d.id === 'round-hall')!
    expect(round.footprint.length).toBeGreaterThanOrEqual(40)
    expect(signedArea(round.footprint)).toBeGreaterThan(0)
  })
})

describe('solarPanelLayout', () => {
  it('places panels only inside the roof, aligned to its longest edge', () => {
    const roof = campus.buildings.find((b) => b.id === 'main-north-wing')!.footprint
    const layout = solarPanelLayout(roof)
    expect(layout.centres.length).toBeGreaterThan(20)
    for (const c of layout.centres) expect(pointInPolygon(c, roof)).toBe(true)
  })

  it('returns no panels for a roof smaller than one panel plus margins', () => {
    expect(solarPanelLayout([[0, 0], [2, 0], [2, -2], [0, -2]]).centres).toEqual([])
  })
})

describe('treeInstances', () => {
  it('keeps every tree on high quality and roughly half on low', () => {
    const high = treeInstances(campus.trees, 'high')
    const low = treeInstances(campus.trees, 'low')
    expect(high).toHaveLength(campus.trees.length)
    expect(low.length).toBe(Math.ceil(campus.trees.length / 2))
  })

  it('is deterministic with bounded scale and colour index', () => {
    const a = treeInstances(campus.trees, 'high')
    expect(treeInstances(campus.trees, 'high')).toEqual(a)
    for (const t of a) {
      expect(t.scale).toBeGreaterThanOrEqual(0.75)
      expect(t.scale).toBeLessThanOrEqual(1.3)
      expect(Number.isInteger(t.colorIndex)).toBe(true)
      expect(t.colorIndex).toBeGreaterThanOrEqual(0)
      expect(t.colorIndex).toBeLessThan(4)
    }
  })
})

describe('fieldFrame', () => {
  it('finds the centre, long axis and inner size of the football field', () => {
    const field = campus.ground.find((g) => g.kind === 'field')!.polygon
    const f = fieldFrame(field)
    expect(Math.abs(f.cx)).toBeLessThan(3)
    expect(Math.abs(f.cz)).toBeLessThan(3)
    expect(f.length).toBeGreaterThan(f.width)
    expect(f.length).toBeGreaterThan(100)
    expect(f.length).toBeLessThan(110)
    expect(Math.abs(f.angle)).toBeLessThan(0.1)
  })

  it('reports an axis-aligned rectangle exactly', () => {
    const f = fieldFrame([[0, 0], [20, 0], [20, -40], [0, -40]])
    expect(f).toMatchObject({ cx: 10, cz: -20, width: 20, length: 40 })
    expect(f.angle).toBeCloseTo(0)
  })
})

describe('camera framing', () => {
  it('bounds the whole campus', () => {
    const { centre, radius } = campusBounds(campus)
    for (const b of campus.buildings) {
      for (const [x, z] of b.footprint) expect(Math.hypot(x - centre[0], z - centre[1])).toBeLessThanOrEqual(radius + 1e-9)
    }
  })

  it('backs the camera off further on a narrow portrait screen', () => {
    expect(frameDistance(100, 35, 390 / 844)).toBeGreaterThan(frameDistance(100, 35, 1440 / 900))
    expect(frameDistance(100, 35, 1.6)).toBeCloseTo(100 / Math.sin((17.5 * Math.PI) / 180))
  })

  it('places the camera south-east of the target at the requested elevation', () => {
    const [x, y, z] = cameraPosition([0, 0, 0], 100, 45, 40)
    expect(x).toBeGreaterThan(0)
    expect(z).toBeGreaterThan(0)
    expect(x).toBeCloseTo(z)
    expect(Math.hypot(x, y, z)).toBeCloseTo(100)
    expect((Math.asin(y / 100) * 180) / Math.PI).toBeCloseTo(40)
  })
})

describe('fitDistance (plinth fits every aspect)', () => {
  const FOV = 32
  const target: [number, number, number] = [10, 0, 10]
  /** NDC (-1..1) of a world point for a camera at `distance` looking at `target` from az/el. */
  function ndc(p: [number, number, number], distance: number, az: number, el: number, aspect: number) {
    const cam = cameraPosition(target, distance, az, el)
    const fwd = [target[0] - cam[0], target[1] - cam[1], target[2] - cam[2]]
    const fl = Math.hypot(...fwd)
    const f = fwd.map((v) => v / fl)
    const right = [-f[2], 0, f[0]]
    const rl = Math.hypot(...right)
    const r = right.map((v) => v / rl)
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]
    const rel = [p[0] - cam[0], p[1] - cam[1], p[2] - cam[2]]
    const depth = rel[0] * f[0] + rel[1] * f[1] + rel[2] * f[2]
    const t = Math.tan((FOV * Math.PI) / 360)
    const x = (rel[0] * r[0] + rel[1] * r[1] + rel[2] * r[2]) / (depth * t * aspect)
    const y = (rel[0] * u[0] + rel[1] * u[1] + rel[2] * u[2]) / (depth * t)
    return { x, y }
  }

  it('keeps every corner inside the view, and is tight (the farthest corner touches the margin)', () => {
    const box = plinthCorners(campus)
    for (const aspect of [390 / 520, 360 / 460, 1, 1.6]) {
      const d = fitDistance(box, target, 45, 40, FOV, aspect, 1)
      let worst = 0
      for (const c of box) {
        const { x, y } = ndc(c, d, 45, 40, aspect)
        worst = Math.max(worst, Math.abs(x), Math.abs(y))
      }
      expect(worst).toBeGreaterThan(0.999)
      expect(worst).toBeLessThan(1.001)
    }
  })

  it('backs off further for a margin and for a narrower view', () => {
    const box = plinthCorners(campus)
    expect(fitDistance(box, target, 45, 40, FOV, 0.75, 0.92)).toBeGreaterThan(fitDistance(box, target, 45, 40, FOV, 0.75, 1))
    expect(fitDistance(box, target, 45, 40, FOV, 0.5, 1)).toBeGreaterThan(fitDistance(box, target, 45, 40, FOV, 1.6, 1))
  })

  it('plinthCorners spans every building with the plinth margin', () => {
    const box = plinthCorners(campus)
    const xs = box.map((c) => c[0])
    const zs = box.map((c) => c[2])
    for (const b of campus.buildings) {
      for (const [x, z] of b.footprint) {
        expect(x).toBeGreaterThan(Math.min(...xs))
        expect(x).toBeLessThan(Math.max(...xs))
        expect(z).toBeGreaterThan(Math.min(...zs))
        expect(z).toBeLessThan(Math.max(...zs))
      }
    }
  })
})
