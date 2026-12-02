import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { BuildingState } from '../campusState'
import { pointInPolygon } from '../campusData'
import { solarPanelLayout, type BuildingDescriptor } from './geometry'
import type { ScenePalette } from './palette'
import { pickHandlers, type Interaction } from './picking'
import { extrudeShape } from './shapes'
import { facadeRepeat, facadeTexture, windowMaskTexture, type FacadeStyle } from './textures'

interface Textures {
  facade: Record<FacadeStyle, THREE.CanvasTexture>
  mask: Record<FacadeStyle, THREE.CanvasTexture>
}

function useFacadeTextures(palette: ScenePalette): Textures {
  const textures = useMemo<Textures>(() => ({
    facade: { band: facadeTexture(palette, 'band'), glass: facadeTexture(palette, 'glass') },
    mask: { band: windowMaskTexture('band'), glass: windowMaskTexture('glass') },
  }), [palette])
  useEffect(() => () => {
    for (const t of [...Object.values(textures.facade), ...Object.values(textures.mask)]) t.dispose()
  }, [textures])
  return textures
}

interface BuildingProps {
  d: BuildingDescriptor
  palette: ScenePalette
  textures: Textures
  state: BuildingState | null
  hasState: boolean
  dark: boolean
  interaction: Interaction
}

function Building({ d, palette, textures, state, hasState, dark, interaction }: BuildingProps) {
  const invalidate = useThree((s) => s.invalidate)
  const style: FacadeStyle = d.landmark === 'curved' || d.landmark === 'round' ? 'glass' : 'band'
  const geometry = useMemo(() => extrudeShape(d.shapePoints, d.heightM), [d])
  const materials = useMemo(() => {
    const map = facadeRepeat(textures.facade[style], d.floorHeightM)
    const emissiveMap = facadeRepeat(textures.mask[style], d.floorHeightM)
    const roof = new THREE.MeshStandardMaterial({ color: palette.roof, roughness: 0.95 })
    const wall = new THREE.MeshStandardMaterial({ map, emissiveMap, roughness: 0.82, metalness: 0 })
    return [roof, wall] as const
  }, [d, palette, textures, style])
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => {
    for (const m of materials) {
      m.map?.dispose()
      m.emissiveMap?.dispose()
      m.dispose()
    }
  }, [materials])

  const hovered = interaction.hoveredId === d.id
  const selected = interaction.selectedId === d.id
  const base = d.kind === 'mosque' ? palette.mosqueWall : palette.wall
  useLayoutEffect(() => {
    const wall = materials[1]
    wall.color.set(selected ? palette.wallSelected : hovered ? palette.wallHover : base)
    // Windows glow in the dominant source colour when a slot state is given; neutral (faint warm in the dark
    // theme, none in light) without one. Unpowered buildings stay dark.
    if (hasState && state?.powered && state.dominant) {
      wall.emissive.set(palette.source[state.dominant])
      wall.emissiveIntensity = dark ? 0.75 : 0.45
    } else if (!hasState && dark) {
      wall.emissive.set('#FFE2A8')
      wall.emissiveIntensity = 0.18
    } else {
      wall.emissive.set('#000000')
      wall.emissiveIntensity = 0
    }
    invalidate()
  }, [materials, hovered, selected, base, palette, state, hasState, dark, invalidate])

  return <mesh name={d.id} geometry={geometry} material={materials as unknown as THREE.Material[]}
    castShadow receiveShadow {...pickHandlers(d.id, interaction)} />
}

/** Lift/stair core boxes on taller roofs, placed at the centroid when it lies on the roof. */
function RoofCores({ descriptors, palette }: { descriptors: BuildingDescriptor[]; palette: ScenePalette }) {
  const cores = descriptors.filter((d) => d.floors >= 5 && d.landmark === null && !d.solarRoof
    && pointInPolygon(d.centroid, d.footprint))
  return <>
    {cores.map((d) => <mesh key={d.id} position={[d.centroid[0], d.heightM + 1.4, d.centroid[1]]} castShadow
      raycast={() => null}>
      <boxGeometry args={[5, 2.8, 4]} />
      <meshStandardMaterial color={palette.roofDetail} roughness={0.95} />
    </mesh>)}
  </>
}

/** All rooftop solar panels in one instanced mesh, tilted slightly towards the south. */
function SolarPanels({ descriptors, palette }: { descriptors: BuildingDescriptor[]; palette: ScenePalette }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const panels = useMemo(() => descriptors.filter((d) => d.solarRoof).flatMap((d) => {
    const layout = solarPanelLayout(d.footprint)
    return layout.centres.map(([x, z]) => ({ x, z, y: d.heightM + 0.55, angle: layout.angle }))
  }), [descriptors])
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    panels.forEach((p, i) => {
      e.set(-0.18, p.angle, 0, 'YXZ')
      q.setFromEuler(e)
      m.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(1, 1, 1))
      mesh.setMatrixAt(i, m)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [panels])
  if (panels.length === 0) return null
  return <instancedMesh ref={ref} args={[undefined, undefined, panels.length]} castShadow raycast={() => null}>
    <boxGeometry args={[2.2, 0.12, 1.9]} />
    <meshStandardMaterial color={palette.solarPanel} roughness={0.35} metalness={0.35} />
  </instancedMesh>
}

export interface BuildingsProps {
  descriptors: BuildingDescriptor[]
  palette: ScenePalette
  dark: boolean
  states: Map<string, BuildingState> | null
  interaction: Interaction
}

/** Extruded campus buildings with window bands; each body mesh carries its building id for picking. */
export default function Buildings({ descriptors, palette, dark, states, interaction }: BuildingsProps) {
  const textures = useFacadeTextures(palette)
  return <group name="buildings">
    {descriptors.map((d) => <Building key={d.id} d={d} palette={palette} textures={textures} dark={dark}
      state={states?.get(d.id) ?? null} hasState={states !== null} interaction={interaction} />)}
    <RoofCores descriptors={descriptors} palette={palette} />
    <SolarPanels descriptors={descriptors} palette={palette} />
  </group>
}
