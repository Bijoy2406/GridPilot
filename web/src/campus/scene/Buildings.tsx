import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Edges, Line } from '@react-three/drei'
import * as THREE from 'three'
import type { BuildingState } from '../campusState'
import { pointInPolygon } from '../campusData'
import { solarPanelLayout, type BuildingDescriptor, type Quality } from './geometry'
import type { ScenePalette } from './palette'
import { mixHex } from './sky'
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
  night: number
  reduced: boolean
  interaction: Interaction
}

const FLICKER_MS = 700

/** Wall colour and window glow for a building at the current slot. */
function buildingLook(d: BuildingDescriptor, palette: ScenePalette, state: BuildingState | null, hasState: boolean,
  dark: boolean, night: number) {
  const base = d.kind === 'mosque' ? palette.mosqueWall : palette.wall
  if (!hasState) {
    return { wall: base, emissive: dark ? '#FFE2A8' : '#000000', intensity: dark ? 0.18 : 0 }
  }
  if (!state?.powered || !state.dominant) return { wall: palette.wallOff, emissive: '#000000', intensity: 0 }
  // Walls take a clear tint of the dominant source and the windows glow in it, brighter at night.
  const source = palette.source[state.dominant]
  return {
    wall: mixHex(base, source, dark ? 0.42 : 0.34),
    emissive: source,
    intensity: (dark ? 0.95 : 0.6) + night * (dark ? 0.55 : 0.9),
  }
}

function Building({ d, palette, textures, state, hasState, dark, night, reduced, interaction }: BuildingProps) {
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
  const look = buildingLook(d, palette, state, hasState, dark, night)
  const powered = !hasState || Boolean(state?.powered)
  const wasPowered = useRef(powered)
  const flicker = useRef<{ until: number; intensity: number; emissive: string } | null>(null)

  useLayoutEffect(() => {
    const wall = materials[1]
    // Hover lifts the walls towards white; selection uses its own tint. The outline below does the heavy lifting.
    wall.color.set(selected ? mixHex(look.wall, palette.wallSelected, 0.35) : hovered ? mixHex(look.wall, '#FFFFFF', 0.3) : look.wall)
    wall.emissive.set(look.emissive)
    wall.emissiveIntensity = look.intensity + (hovered || selected ? 0.25 : 0)
    // Power just went out: the windows stutter briefly before going dark (skipped under reduced motion).
    if (wasPowered.current && !powered && !reduced) {
      flicker.current = { until: performance.now() + FLICKER_MS, intensity: 1.1, emissive: '#FFE2A8' }
    }
    wasPowered.current = powered
    invalidate()
  }, [materials, hovered, selected, look.wall, look.emissive, look.intensity, palette, powered, reduced, state, invalidate])

  useFrame(() => {
    const f = flicker.current
    if (!f) return
    const wall = materials[1]
    const left = f.until - performance.now()
    if (left <= 0) {
      flicker.current = null
      wall.emissive.set(look.emissive)
      wall.emissiveIntensity = look.intensity
    } else {
      const on = Math.sin(left * 0.06) > 0.2 && Math.random() > 0.3
      wall.emissive.set(f.emissive)
      wall.emissiveIntensity = on ? f.intensity * (left / FLICKER_MS) : 0
    }
    invalidate()
  })

  return <mesh name={d.id} geometry={geometry} material={materials as unknown as THREE.Material[]}
    castShadow receiveShadow {...pickHandlers(d.id, interaction)}>
    {(hovered || selected) && <Edges threshold={20} color={palette.highlight} lineWidth={selected ? 3.2 : 2}
      transparent opacity={selected ? 1 : 0.8} depthTest={false} renderOrder={5} />}
  </mesh>
}

/** A floating marker over the selected building and an outline of its footprint on the ground. */
function SelectionMarker({ d, palette }: { d: BuildingDescriptor; palette: ScenePalette }) {
  const top = d.heightM + (d.landmark === 'mosque' ? 15 : 9)
  const ring = useMemo(() => [...d.footprint, d.footprint[0]].map(([x, z]) => [x, 0.45, z] as [number, number, number]),
    [d])
  return <group raycast={() => null}>
    <mesh position={[d.centroid[0], top, d.centroid[1]]} rotation={[Math.PI, 0, 0]} raycast={() => null}>
      <coneGeometry args={[2.4, 5.5, 20]} />
      <meshBasicMaterial color={palette.highlight} toneMapped={false} />
    </mesh>
    <mesh position={[d.centroid[0], top + 3.6, d.centroid[1]]} raycast={() => null}>
      <sphereGeometry args={[2.2, 20, 12]} />
      <meshBasicMaterial color={palette.highlight} toneMapped={false} />
    </mesh>
    <Line points={ring} color={palette.highlight} lineWidth={3} raycast={() => null} />
  </group>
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

interface Panel { id: string; x: number; y: number; z: number; angle: number }

// On 'low' quality (dpr 1, no antialiasing) the 0.4 m gaps between panels shrink below a pixel and shimmer, so
// the panels grow to fill their grid cell and use a flat, unlit colour: each array reads as one clean slab.
const PANEL_SOLID_SCALE = 1.2

function PanelMesh({ panels, palette, glow, solid }: {
  panels: Panel[]; palette: ScenePalette; glow: boolean; solid: boolean
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const k = solid ? PANEL_SOLID_SCALE : 1
    panels.forEach((p, i) => {
      e.set(-0.18, p.angle, 0, 'YXZ')
      q.setFromEuler(e)
      m.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(k, 1, k))
      mesh.setMatrixAt(i, m)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [panels, solid])
  if (panels.length === 0) return null
  return <instancedMesh key={panels.length} ref={ref} args={[undefined, undefined, panels.length]} castShadow
    raycast={() => null}>
    <boxGeometry args={[2.2, 0.12, 1.9]} />
    {solid
      ? <meshBasicMaterial color={glow ? mixHex(palette.solarPanel, palette.source.solar, 0.6) : palette.solarPanel}
        toneMapped={false} />
      : glow
      ? <meshStandardMaterial color={mixHex(palette.solarPanel, palette.source.solar, 0.35)}
        emissive={palette.source.solar} emissiveIntensity={0.85} roughness={0.35} metalness={0.2} />
      : <meshStandardMaterial color={palette.solarPanel} roughness={0.35} metalness={0.35} />}
  </instancedMesh>
}

/** Rooftop solar panels, tilted slightly south; the arrays producing in this slot glow amber. */
function SolarPanels({ descriptors, palette, active, solid }: {
  descriptors: BuildingDescriptor[]; palette: ScenePalette; active: ReadonlySet<string>; solid: boolean
}) {
  const panels = useMemo<Panel[]>(() => descriptors.filter((d) => d.solarRoof).flatMap((d) => {
    const layout = solarPanelLayout(d.footprint)
    return layout.centres.map(([x, z]) => ({ id: d.id, x, z, y: d.heightM + 0.55, angle: layout.angle }))
  }), [descriptors])
  const key = [...active].sort().join(',')
  const [on, off] = useMemo(() => {
    const ids = new Set(key ? key.split(',') : [])
    return [panels.filter((p) => ids.has(p.id)), panels.filter((p) => !ids.has(p.id))]
  }, [panels, key])
  return <>
    <PanelMesh panels={on} palette={palette} glow solid={solid} />
    <PanelMesh panels={off} palette={palette} glow={false} solid={solid} />
  </>
}

export interface BuildingsProps {
  descriptors: BuildingDescriptor[]
  palette: ScenePalette
  dark: boolean
  states: Map<string, BuildingState> | null
  interaction: Interaction
  /** 0 by day, 1 at night (windows glow brighter). */
  night?: number
  reduced?: boolean
  quality?: Quality
}

/** Extruded campus buildings with window bands; each body mesh carries its building id for picking. */
export default function Buildings({
  descriptors, palette, dark, states, interaction, night = 0, reduced = false, quality = 'high',
}: BuildingsProps) {
  const textures = useFacadeTextures(palette)
  const activeRoofs = useMemo(() => new Set(states
    ? [...states.values()].filter((b) => b.solarRoofActive).map((b) => b.id)
    : []), [states])
  const selected = descriptors.find((d) => d.id === interaction.selectedId) ?? null
  return <group name="buildings">
    {descriptors.map((d) => <Building key={d.id} d={d} palette={palette} textures={textures} dark={dark}
      night={night} reduced={reduced} state={states?.get(d.id) ?? null} hasState={states !== null}
      interaction={interaction} />)}
    {quality === 'high' && <RoofCores descriptors={descriptors} palette={palette} />}
    <SolarPanels descriptors={descriptors} palette={palette} active={activeRoofs} solid={quality === 'low'} />
    {selected && <SelectionMarker d={selected} palette={palette} />}
  </group>
}
