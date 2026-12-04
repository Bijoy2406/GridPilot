import { describe, expect, it } from 'vitest'
import {
  campus, validateCampus, signedArea, isCounterClockwise, segmentsIntersect, pointInPolygon,
  type Building, type CampusData,
} from './campusData'

// A 10 m square, counter-clockwise seen from above with north up (+x east, -z north): east first, then north.
const square: [number, number][] = [[0, 0], [10, 0], [10, -10], [0, -10]]

function building(id: string, footprint: [number, number][], extra: Partial<Building> = {}): Building {
  return {
    id, name: id, kind: 'academic', footprint, floors: 2, heightM: 7,
    loadShare: 0.5, hvacShare: 0.5, critical: false, solarRoof: false, ...extra,
  }
}

function shift(points: [number, number][], dx: number, dz: number): [number, number][] {
  return points.map(([x, z]) => [x + dx, z + dz])
}

function fixture(): CampusData {
  return {
    name: 'Test campus',
    metresPerPixel: 0.25,
    buildings: [building('a', square), building('b', shift(square, 20, 0))],
    ground: [{ id: 'field', kind: 'field', polygon: shift(square, 0, 30) }],
    trees: [[50, 50]],
  }
}

describe('geometry helpers', () => {
  it('signed area is positive for counter-clockwise (east, then north) rings', () => {
    expect(signedArea(square)).toBeCloseTo(100)
    expect(signedArea([...square].reverse())).toBeCloseTo(-100)
    expect(isCounterClockwise(square)).toBe(true)
    expect(isCounterClockwise([...square].reverse())).toBe(false)
  })

  it('detects crossing and non-crossing segments', () => {
    expect(segmentsIntersect([0, 0], [10, 10], [0, 10], [10, 0])).toBe(true)
    expect(segmentsIntersect([0, 0], [10, 0], [0, 5], [10, 5])).toBe(false)
    expect(segmentsIntersect([0, 0], [10, 0], [10, 0], [10, 5])).toBe(true)
  })

  it('point in polygon', () => {
    expect(pointInPolygon([5, -5], square)).toBe(true)
    expect(pointInPolygon([15, -5], square)).toBe(false)
  })
})

describe('the real campus', () => {
  it('passes validation', () => {
    expect(validateCampus(campus)).toEqual([])
  })

  it('has a calibrated scale, 12-20 buildings, the landmarks and the ground features', () => {
    expect(campus.metresPerPixel).toBeGreaterThan(0.2)
    expect(campus.metresPerPixel).toBeLessThan(0.3)
    expect(campus.buildings.length).toBeGreaterThanOrEqual(12)
    expect(campus.buildings.length).toBeLessThanOrEqual(20)
    expect(campus.buildings.some((b) => b.kind === 'mosque')).toBe(true)
    const tallest = [...campus.buildings].sort((a, b) => b.floors - a.floors)[0]
    expect(tallest.floors).toBe(14)
    expect(campus.ground.some((g) => g.kind === 'field')).toBe(true)
    expect(campus.ground.some((g) => g.kind === 'court')).toBe(true)
    expect(campus.ground.some((g) => g.kind === 'road')).toBe(true)
    expect(campus.trees.length).toBeGreaterThanOrEqual(150)
  })

  it('puts the origin at the centre of the football field', () => {
    const field = campus.ground.find((g) => g.kind === 'field')!
    expect(pointInPolygon([0, 0], field.polygon)).toBe(true)
  })
})

describe('validateCampus rules', () => {
  it('accepts the valid fixture', () => {
    expect(validateCampus(fixture())).toEqual([])
  })

  it('rejects a polygon with fewer than 3 points', () => {
    const data = fixture()
    data.buildings[0].footprint = [[0, 0], [10, 0]]
    expect(validateCampus(data).join('\n')).toMatch(/a.*at least 3/)
  })

  it('rejects a polygon that repeats its first point or has duplicate points', () => {
    const data = fixture()
    data.buildings[0].footprint = [...square, [0, 0]]
    expect(validateCampus(data).join('\n')).toMatch(/a.*duplicate/)
  })

  it('rejects a clockwise polygon', () => {
    const data = fixture()
    data.buildings[0].footprint = [...square].reverse()
    expect(validateCampus(data).join('\n')).toMatch(/a.*counter-clockwise/)
    const ground = fixture()
    ground.ground[0].polygon = [...ground.ground[0].polygon].reverse()
    expect(validateCampus(ground).join('\n')).toMatch(/field.*counter-clockwise/)
  })

  it('rejects a self-intersecting polygon', () => {
    const data = fixture()
    // Bow tie: edges (0,0)-(10,-10) and (10,0)-(0,-10) cross.
    data.buildings[0].footprint = [[0, 0], [10, -10], [10, 0], [0, -10]]
    expect(validateCampus(data).join('\n')).toMatch(/a.*self-intersect/)
  })

  it('rejects two overlapping building footprints', () => {
    const data = fixture()
    data.buildings[1].footprint = shift(square, 5, -5)
    expect(validateCampus(data).join('\n')).toMatch(/overlap/)
  })

  it('rejects a footprint fully inside another', () => {
    const data = fixture()
    data.buildings[1].footprint = [[2, -2], [8, -2], [8, -8], [2, -8]]
    expect(validateCampus(data).join('\n')).toMatch(/overlap/)
  })

  it('allows buildings that only share a wall', () => {
    const data = fixture()
    data.buildings[1].footprint = shift(square, 10, 0)
    expect(validateCampus(data)).toEqual([])
  })

  it('rejects height <= 0 and floors <= 0', () => {
    const data = fixture()
    data.buildings[0].heightM = 0
    data.buildings[1].floors = 0
    const problems = validateCampus(data).join('\n')
    expect(problems).toMatch(/a.*height/)
    expect(problems).toMatch(/b.*floors/)
  })

  it('rejects loadShare and hvacShare sums that are not 1', () => {
    const data = fixture()
    data.buildings[0].loadShare = 0.4
    expect(validateCampus(data).join('\n')).toMatch(/loadShare.*sum/)
    const hvac = fixture()
    hvac.buildings[0].hvacShare = 0.6
    expect(validateCampus(hvac).join('\n')).toMatch(/hvacShare.*sum/)
  })

  it('accepts share sums within 1e-6', () => {
    const data = fixture()
    data.buildings[0].loadShare = 0.5 + 4e-7
    expect(validateCampus(data)).toEqual([])
  })

  it('rejects duplicate ids across buildings and ground features', () => {
    const data = fixture()
    data.buildings[1].id = 'a'
    expect(validateCampus(data).join('\n')).toMatch(/duplicate id.*a/)
    const mixed = fixture()
    mixed.ground[0].id = 'b'
    expect(validateCampus(mixed).join('\n')).toMatch(/duplicate id.*b/)
  })

  // Decision: trees are scattered over open ground, so a tree point inside a building footprint is a data error.
  it('rejects a tree inside a building footprint', () => {
    const data = fixture()
    data.trees.push([5, -5])
    expect(validateCampus(data).join('\n')).toMatch(/tree.*inside.*a/)
  })
})
