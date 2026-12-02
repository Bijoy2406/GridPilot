import { useEffect, useMemo } from 'react'
import type { BuildingDescriptor } from './geometry'
import type { ScenePalette } from './palette'
import { pickHandlers, type Interaction } from './picking'
import { extrudeShape } from './shapes'

// Extra detail on the recognisable buildings. The bodies (and their picking) come from Buildings.tsx; these
// meshes sit on top and share the same pointer handlers, so clicking the dome selects the mosque.

interface LandmarkProps { d: BuildingDescriptor; palette: ScenePalette; interaction: Interaction }

/** Curved main building: a slim crown band along the top of the arc. */
function CurvedMain({ d, palette, interaction }: LandmarkProps) {
  const crown = useMemo(() => extrudeShape(d.shapePoints, 1.6, d.heightM), [d])
  useEffect(() => () => crown.dispose(), [crown])
  const handlers = pickHandlers(d.id, interaction)
  return <group>
    <mesh geometry={crown} castShadow {...handlers}>
      <meshStandardMaterial color={palette.accent} roughness={0.7} />
    </mesh>
  </group>
}

/** Mosque: drum and dome in the middle of the roof, a small finial and one slender minaret at a corner. */
function Mosque({ d, palette, interaction }: LandmarkProps) {
  const xs = d.footprint.map((p) => p[0])
  const zs = d.footprint.map((p) => p[1])
  const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  const cx = (minX + maxX) / 2
  const cz = (minZ + maxZ) / 2
  const r = Math.min(maxX - minX, maxZ - minZ) * 0.36
  const top = d.heightM
  const handlers = pickHandlers(d.id, interaction)
  const minaret: [number, number] = [maxX - 1.3, minZ + 1.3]
  const minaretH = 24
  return <group>
    <mesh position={[cx, top + 1, cz]} castShadow {...handlers}>
      <cylinderGeometry args={[r * 1.02, r * 1.02, 2, 40]} />
      <meshStandardMaterial color={palette.mosqueWall} roughness={0.8} />
    </mesh>
    <mesh position={[cx, top + 2, cz]} castShadow {...handlers}>
      <sphereGeometry args={[r, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2]} />
      <meshStandardMaterial color={palette.dome} roughness={0.55} />
    </mesh>
    <mesh position={[cx, top + 2 + r + 0.9, cz]} castShadow {...handlers}>
      <coneGeometry args={[0.35, 1.8, 12]} />
      <meshStandardMaterial color={palette.dome} roughness={0.5} />
    </mesh>
    {/* Minaret: shaft, balcony and a pointed cap. */}
    <mesh position={[minaret[0], minaretH / 2, minaret[1]]} castShadow {...handlers}>
      <cylinderGeometry args={[0.85, 1.05, minaretH, 16]} />
      <meshStandardMaterial color={palette.mosqueWall} roughness={0.8} />
    </mesh>
    <mesh position={[minaret[0], minaretH * 0.72, minaret[1]]} castShadow {...handlers}>
      <cylinderGeometry args={[1.45, 1.45, 0.6, 16]} />
      <meshStandardMaterial color={palette.accent} roughness={0.7} />
    </mesh>
    <mesh position={[minaret[0], minaretH + 1.6, minaret[1]]} castShadow {...handlers}>
      <coneGeometry args={[1.05, 3.2, 16]} />
      <meshStandardMaterial color={palette.dome} roughness={0.55} />
    </mesh>
  </group>
}

/** Round buildings: a projecting roof rim and a smaller glazed upper drum (or a shallow dome on the small one). */
function RoundBuilding({ d, palette, interaction }: LandmarkProps) {
  if (!d.round) return null
  const { centre: [cx, cz], radius: r } = d.round
  const top = d.heightM
  const handlers = pickHandlers(d.id, interaction)
  const big = r > 6
  return <group>
    <mesh position={[cx, top + 0.3, cz]} castShadow {...handlers}>
      <cylinderGeometry args={[r + 0.6, r + 0.6, 0.6, 48]} />
      <meshStandardMaterial color={palette.accent} roughness={0.7} />
    </mesh>
    {big
      ? <>
        <mesh position={[cx, top + 0.6 + 1.6, cz]} castShadow {...handlers}>
          <cylinderGeometry args={[r * 0.6, r * 0.6, 3.2, 40]} />
          <meshStandardMaterial color={palette.glass} roughness={0.35} metalness={0.2} />
        </mesh>
        <mesh position={[cx, top + 0.6 + 3.4, cz]} castShadow {...handlers}>
          <cylinderGeometry args={[r * 0.66, r * 0.66, 0.4, 40]} />
          <meshStandardMaterial color={palette.accent} roughness={0.7} />
        </mesh>
      </>
      : <mesh position={[cx, top + 0.6, cz]} scale={[1, 0.4, 1]} castShadow {...handlers}>
        <sphereGeometry args={[r * 0.9, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={palette.roof} roughness={0.8} />
      </mesh>}
  </group>
}

export interface LandmarksProps { descriptors: BuildingDescriptor[]; palette: ScenePalette; interaction: Interaction }

export default function Landmarks({ descriptors, palette, interaction }: LandmarksProps) {
  return <group name="landmarks">
    {descriptors.map((d) => {
      const props = { d, palette, interaction }
      if (d.landmark === 'curved') return <CurvedMain key={d.id} {...props} />
      if (d.landmark === 'mosque') return <Mosque key={d.id} {...props} />
      if (d.landmark === 'round') return <RoundBuilding key={d.id} {...props} />
      return null
    })}
  </group>
}
