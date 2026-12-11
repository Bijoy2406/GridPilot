import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { CampusData, GroundFeature } from '../campusData'
import { PLINTH_MARGIN, fieldFrame, plinthCorners, toShapePoints, type Frame } from './geometry'
import type { ScenePalette } from './palette'
import { flatShape } from './shapes'
import { courtTexture, pitchTexture } from './textures'

// The model base: a rounded lawn plinth (like an architect's model on a table) with roads, paths, plazas,
// the football field (mowing stripes + markings) and courts drawn as flat layers just above it.

const PLINTH_DEPTH = 3
const MARGIN = PLINTH_MARGIN
const CORNER = 18

// Small vertical offsets keep coplanar layers from flickering.
const LAYER_Y: Record<GroundFeature['kind'], number> = {
  water: 0.02, field: 0.03, parking: 0.04, road: 0.05, path: 0.06, plaza: 0.07, court: 0.06,
}

function plinthGeometry(data: CampusData): THREE.ExtrudeGeometry {
  const pts = [...data.buildings.flatMap((b) => b.footprint), ...data.ground.flatMap((g) => g.polygon), ...data.trees]
  const minX = Math.min(...pts.map((p) => p[0])) - MARGIN
  const maxX = Math.max(...pts.map((p) => p[0])) + MARGIN
  // Shape space y = -z.
  const minY = Math.min(...pts.map((p) => -p[1])) - MARGIN
  const maxY = Math.max(...pts.map((p) => -p[1])) + MARGIN
  const r = CORNER
  const shape = new THREE.Shape()
  shape.moveTo(minX + r, minY)
  shape.lineTo(maxX - r, minY)
  shape.absarc(maxX - r, minY + r, r, -Math.PI / 2, 0, false)
  shape.lineTo(maxX, maxY - r)
  shape.absarc(maxX - r, maxY - r, r, 0, Math.PI / 2, false)
  shape.lineTo(minX + r, maxY)
  shape.absarc(minX + r, maxY - r, r, Math.PI / 2, Math.PI, false)
  shape.lineTo(minX, minY + r)
  shape.absarc(minX + r, minY + r, r, Math.PI, Math.PI * 1.5, false)
  const bevel = 0.8
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: PLINTH_DEPTH, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3,
    curveSegments: 10,
  })
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(0, -(PLINTH_DEPTH + bevel), 0)
  return geometry
}

function featureColour(kind: GroundFeature['kind'], palette: ScenePalette): string {
  switch (kind) {
    case 'field': return palette.field
    case 'court': return palette.court
    case 'road': return palette.road
    case 'path': return palette.path
    case 'plaza': return palette.plaza
    case 'parking': return palette.parking
    case 'water': return palette.water
  }
}

function Feature({ feature, palette }: { feature: GroundFeature; palette: ScenePalette }) {
  const geometry = useMemo(() => flatShape(toShapePoints(feature.polygon), LAYER_Y[feature.kind]), [feature])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh geometry={geometry} receiveShadow raycast={() => null}>
    <meshStandardMaterial color={featureColour(feature.kind, palette)} roughness={1} />
  </mesh>
}

/** A textured rectangle laid on the frame of a field or court, slightly above its base polygon. */
function Markings({ frame, texture, y }: { frame: Frame; texture: THREE.Texture; y: number }) {
  useEffect(() => () => texture.dispose(), [texture])
  return <group position={[frame.cx, y, frame.cz]} rotation={[0, frame.angle, 0]}>
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={() => null}>
      <planeGeometry args={[frame.width, frame.length]} />
      <meshStandardMaterial map={texture} roughness={1} />
    </mesh>
  </group>
}

function FieldMarkings({ feature, palette }: { feature: GroundFeature; palette: ScenePalette }) {
  const frame = useMemo(() => fieldFrame(feature.polygon), [feature])
  const texture = useMemo(() => pitchTexture(frame, palette), [frame, palette])
  return <Markings frame={frame} texture={texture} y={LAYER_Y.field + 0.03} />
}

function CourtMarkings({ feature, surface, palette }: { feature: GroundFeature; surface: string; palette: ScenePalette }) {
  const frame = useMemo(() => fieldFrame(feature.polygon), [feature])
  const texture = useMemo(() => courtTexture(frame, surface, palette), [frame, surface, palette])
  return <Markings frame={frame} texture={texture} y={LAYER_Y.court + 0.03} />
}

export interface GroundProps { data: CampusData; palette: ScenePalette; shadows: boolean }

export default function Ground({ data, palette, shadows }: GroundProps) {
  const plinth = useMemo(() => plinthGeometry(data), [data])
  useEffect(() => () => plinth.dispose(), [plinth])
  const plinthMaterials = useMemo(() => [
    new THREE.MeshStandardMaterial({ color: palette.grass, roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: palette.plinthSide, roughness: 0.9 }),
  ], [palette])
  useEffect(() => () => plinthMaterials.forEach((m) => m.dispose()), [plinthMaterials])
  const courts = data.ground.filter((g) => g.kind === 'court')
  // The shadow catcher under the base only reaches a little past it: enough for the soft "floating model" shadow,
  // never so far that a low sun's building shadows land on the painted sky.
  const apron = useMemo(() => {
    const c = plinthCorners(data)
    const w = c[1][0] - c[0][0]
    const l = c[2][2] - c[1][2]
    return { w: w * 1.18, l: l * 1.18, x: (c[0][0] + c[1][0]) / 2, z: (c[1][2] + c[2][2]) / 2 }
  }, [data])
  return <group name="ground">
    {/* ExtrudeGeometry groups: 0 = top/bottom caps (lawn), 1 = sides (model base edge). */}
    <mesh geometry={plinth} receiveShadow raycast={() => null}
      material={plinthMaterials} />
    {shadows && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[apron.x, -PLINTH_DEPTH - 1.7, apron.z]} receiveShadow
      raycast={() => null}>
      <planeGeometry args={[apron.w, apron.l]} />
      <shadowMaterial transparent opacity={0.14} />
    </mesh>}
    {data.ground.map((g) => <Feature key={g.id} feature={g} palette={palette} />)}
    {data.ground.map((g) => {
      if (g.kind === 'field') return <FieldMarkings key={`m-${g.id}`} feature={g} palette={palette} />
      if (g.kind === 'court') {
        const surface = courts.indexOf(g) === 0 ? palette.court : palette.courtAlt
        return <CourtMarkings key={`m-${g.id}`} feature={g} surface={surface} palette={palette} />
      }
      return null
    })}
  </group>
}
