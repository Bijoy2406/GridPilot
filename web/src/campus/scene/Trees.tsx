import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Point } from '../campusData'
import { treeInstances, type Quality } from './geometry'
import type { ScenePalette } from './palette'

// Low-poly instanced trees: one trunk mesh and one canopy mesh for the whole campus (two draw calls).
// 'low' quality keeps every other tree and drops the second canopy lobe.

const TRUNK_H = 2.6
const CANOPY_R = 3.4

export interface TreesProps { trees: Point[]; palette: ScenePalette; quality: Quality }

export default function Trees({ trees, palette, quality }: TreesProps) {
  const trunks = useRef<THREE.InstancedMesh>(null)
  const canopies = useRef<THREE.InstancedMesh>(null)
  const instances = useMemo(() => treeInstances(trees, quality, palette.trees.length), [trees, quality, palette])
  const lobes = quality === 'high' ? 2 : 1

  useLayoutEffect(() => {
    const trunkMesh = trunks.current
    const canopyMesh = canopies.current
    if (!trunkMesh || !canopyMesh) return
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    const colour = new THREE.Color()
    instances.forEach((t, i) => {
      const s = t.scale
      q.setFromAxisAngle(up, t.rotation)
      m.compose(new THREE.Vector3(t.x, (TRUNK_H * s) / 2, t.z), q, new THREE.Vector3(s, s, s))
      trunkMesh.setMatrixAt(i, m)
      colour.set(palette.trees[t.colorIndex])
      for (let k = 0; k < lobes; k++) {
        // Main canopy, plus a smaller offset lobe on high quality for a fuller, less uniform crown.
        const r = CANOPY_R * s * (k === 0 ? 1 : 0.68)
        const off = k === 0 ? 0 : CANOPY_R * s * 0.55
        const pos = new THREE.Vector3(
          t.x + Math.cos(t.rotation) * off,
          TRUNK_H * s + r * (k === 0 ? 0.75 : 1.25),
          t.z + Math.sin(t.rotation) * off,
        )
        m.compose(pos, q, new THREE.Vector3(r, r * 0.88, r))
        canopyMesh.setMatrixAt(i * lobes + k, m)
        canopyMesh.setColorAt(i * lobes + k, k === 0 ? colour : colour.clone().offsetHSL(0, 0, 0.04))
      }
    })
    trunkMesh.instanceMatrix.needsUpdate = true
    canopyMesh.instanceMatrix.needsUpdate = true
    if (canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true
    trunkMesh.computeBoundingSphere()
    canopyMesh.computeBoundingSphere()
  }, [instances, palette, lobes])

  return <group name="trees">
    <instancedMesh key={`t-${instances.length}`} ref={trunks} args={[undefined, undefined, instances.length]}
      castShadow raycast={() => null}>
      <cylinderGeometry args={[0.22, 0.32, TRUNK_H, 5]} />
      <meshStandardMaterial color={palette.trunk} roughness={1} />
    </instancedMesh>
    <instancedMesh key={`c-${instances.length * lobes}`} ref={canopies}
      args={[undefined, undefined, instances.length * lobes]} castShadow receiveShadow raycast={() => null}>
      <icosahedronGeometry args={[1, 1]} />
      <meshStandardMaterial roughness={0.95} flatShading />
    </instancedMesh>
  </group>
}
