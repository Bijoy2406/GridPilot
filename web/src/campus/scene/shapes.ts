import * as THREE from 'three'

/** Extrudes shape-space points (x, -z) upwards: rotated -90 deg about X so +z stays south and roofs face up. */
export function extrudeShape(points: [number, number][], depth: number, baseY = 0): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 })
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(0, baseY, 0)
  return geometry
}

/** Flat polygon lying on the ground at height y (shape-space points, same orientation as extrudeShape). */
export function flatShape(points: [number, number][], y: number): THREE.ShapeGeometry {
  const shape = new THREE.Shape(points.map(([x, py]) => new THREE.Vector2(x, py)))
  const geometry = new THREE.ShapeGeometry(shape)
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(0, y, 0)
  return geometry
}
