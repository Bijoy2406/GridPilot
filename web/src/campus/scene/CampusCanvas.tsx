import { useEffect, useMemo, useRef, type ComponentRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { campus } from '../campusData'
import type { BuildingState, CampusSlotState, PowerSource } from '../campusState'
import Buildings from './Buildings'
import EnergyFlows, { SourceYard } from './EnergyFlows'
import { BATTERY_POINT, GENERATOR_POINT, GRID_POINT, clearAround, flowRoutes } from './flows'
import {
  buildingDescriptors, cameraPosition, campusBounds, fitDistance, plinthCorners, type BuildingDescriptor, type Quality,
} from './geometry'
import Ground from './Ground'
import Landmarks from './Landmarks'
import { scenePalette } from './palette'
import { createHoverGate, type Interaction } from './picking'
import { useAnimating } from '../useAnimating'
import Sky from './SkyLight'
import { lightPosition, sceneTheme, skyAt } from './sky'
import type { WeatherResponse } from '../../api/client'
import SkyBackdrop from '../SkyBackdrop'
import { skyLook } from '../skyLook'
import { sunTimes } from '../sun'
import { weatherAt } from '../weather'
import Trees from './Trees'

export interface CampusCanvasProps {
  state?: CampusSlotState | null
  selectedId?: string | null
  hoveredId?: string | null
  onSelect?: (id: string | null) => void
  onHover?: (id: string | null) => void
  /** The page theme: the model's colours with `classicSky`. Otherwise the scene follows the sky (day colours while the sun is up). */
  theme: 'light' | 'dark'
  autoRotate?: boolean
  quality?: 'high' | 'low'
  className?: string
  /** The plan's date (YYYY-MM-DD): real sunrise and sunset for the sky. */
  date?: string | null
  /** Observed weather for that date (GET /weather), or null for a plain sky. */
  weather?: WeatherResponse | null
  /** The original look (the home page hero): a flat background and model colours from the page theme, with no
   * painted sky, sun path or weather. `date` and `weather` are then not used. */
  classicSky?: boolean
}

const FOV = 32
const AZIMUTH = 45 // from south towards east: the camera stands south-east of the campus
const ELEVATION = 40
// The whole plinth (rectangle with its margin) must stay in view at every canvas aspect, so the camera backs off
// until its four corners fit, with a small border. Phones (portrait) are limited by width, desktops by height.
const FILL = 0.96
const CORNERS = plinthCorners(campus)

interface Framing { target: [number, number, number]; radius: number }
type Vec3 = [number, number, number]

const FLY_MS = 900
const FOCUS_ELEVATION = 34

/** Camera target and distance for a close look at one building. */
function focusOn(d: BuildingDescriptor): { target: Vec3; distance: number } {
  const r = Math.max(...d.footprint.map(([x, z]) => Math.hypot(x - d.centroid[0], z - d.centroid[1])))
  const distance = Math.min(320, Math.max(170, r * 3.6 + d.heightM * 2))
  return { target: [d.centroid[0], d.heightM * 0.45, d.centroid[1]], distance }
}

interface Flight {
  fromPos: THREE.Vector3; toPos: THREE.Vector3; fromTarget: THREE.Vector3; toTarget: THREE.Vector3; t0: number
}

/**
 * Frames the campus for the current aspect until the user takes over the camera, and flies to the selected
 * building (back to the overview when the selection clears). Instant under reduced motion.
 */
function CameraRig({ framing, background, autoRotate, focus, reduced }: {
  framing: Framing; background: string; autoRotate: boolean; focus: BuildingDescriptor | null; reduced: boolean
}) {
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const invalidate = useThree((s) => s.invalidate)
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height))
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const touched = useRef(false)
  const flight = useRef<Flight | null>(null)
  const lastFocus = useRef<string | null>(null)
  const distance = fitDistance(CORNERS, framing.target, AZIMUTH, ELEVATION, FOV, aspect, FILL)

  useEffect(() => {
    scene.fog = new THREE.Fog(background, distance * 0.95, distance * 2.6)
    invalidate()
  }, [scene, background, distance, invalidate])

  useEffect(() => {
    if (touched.current) return
    camera.position.set(...cameraPosition(framing.target, distance, AZIMUTH, ELEVATION))
    camera.lookAt(...framing.target)
    controls.current?.target.set(...framing.target)
    controls.current?.update()
    invalidate()
  }, [camera, framing, distance, invalidate])

  const focusId = focus?.id ?? null
  useEffect(() => {
    const c = controls.current
    if (!c || focusId === lastFocus.current) return
    lastFocus.current = focusId
    let toTarget: THREE.Vector3
    let toPos: THREE.Vector3
    if (focus) {
      const f = focusOn(focus)
      // Keep the current compass direction, at a calm elevation.
      const azRad = Math.atan2(camera.position.x - c.target.x, camera.position.z - c.target.z)
      // On wide screens the details panel covers the right of the view: aim a little to the building's right
      // (camera right = (cos az, -sin az)) so the building sits left of centre.
      const shift = aspect > 1.2 ? f.distance * 0.16 : 0
      f.target = [f.target[0] + Math.cos(azRad) * shift, f.target[1], f.target[2] - Math.sin(azRad) * shift]
      toTarget = new THREE.Vector3(...f.target)
      toPos = new THREE.Vector3(...cameraPosition(f.target, f.distance, (azRad * 180) / Math.PI, FOCUS_ELEVATION))
      touched.current = true
    } else {
      toTarget = new THREE.Vector3(...framing.target)
      toPos = new THREE.Vector3(...cameraPosition(framing.target, distance, AZIMUTH, ELEVATION))
      touched.current = false
    }
    if (reduced) {
      flight.current = null
      camera.position.copy(toPos)
      c.target.copy(toTarget)
      c.update()
    } else {
      flight.current = {
        fromPos: camera.position.clone(), toPos, fromTarget: c.target.clone(), toTarget, t0: performance.now(),
      }
    }
    invalidate()
  }, [focusId, focus, camera, framing, distance, reduced, invalidate, aspect])

  useFrame(() => {
    const f = flight.current
    const c = controls.current
    if (!f || !c) return
    const k = Math.min(1, (performance.now() - f.t0) / FLY_MS)
    const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2
    camera.position.lerpVectors(f.fromPos, f.toPos, e)
    c.target.lerpVectors(f.fromTarget, f.toTarget, e)
    c.update()
    if (k >= 1) flight.current = null
    invalidate()
  })

  return <OrbitControls ref={controls} makeDefault target={framing.target} enableDamping dampingFactor={0.08}
    enableRotate enablePan enableZoom screenSpacePanning
    minDistance={70} maxDistance={Math.max(900, distance * 1.6)} minPolarAngle={0.12} maxPolarAngle={1.36}
    autoRotate={autoRotate} autoRotateSpeed={0.35}
    onStart={() => { touched.current = true; flight.current = null }} />
}

const YARD: [number, number][] = [GRID_POINT, BATTERY_POINT, GENERATOR_POINT].map((p) => [p[0], p[2]])
const SOURCES: PowerSource[] = ['grid', 'solar', 'battery', 'generator']

/** The 3D campus: ground, buildings, landmarks and trees with an orbit camera, lit and coloured by the slot state. */
export default function CampusCanvas({
  state = null, selectedId = null, hoveredId = null, onSelect, onHover, theme,
  autoRotate = false, quality = 'high', className, date = null, weather = null, classicSky = false,
}: CampusCanvasProps) {
  // The model's colours follow the sky (day colours while the sun is up, night colours after sunset), not the
  // page theme, so it always matches the painted sky behind it. The classic look keeps the page theme.
  const look3d = classicSky ? theme : sceneTheme(state ? state.daylight : null)
  const palette = useMemo(() => scenePalette(look3d), [look3d])
  const descriptors = useMemo(() => buildingDescriptors(campus), [])
  const framing = useMemo<Framing>(() => {
    const { centre, radius } = campusBounds(campus)
    // Aim slightly south-east of the centre: perspective makes the near (south-east) side look bigger.
    const shift = 16 * Math.SQRT1_2
    return { target: [centre[0] + shift, 0, centre[1] + shift], radius }
  }, [])
  const states = useMemo(() => (state
    ? new Map<string, BuildingState>(state.buildings.map((b) => [b.id, b]))
    : null), [state])
  const reduced = useReducedMotion()
  // One gate for every mesh, so hover does not flicker between the parts of one building.
  const onHoverRef = useRef(onHover)
  useEffect(() => { onHoverRef.current = onHover }, [onHover])
  const gate = useMemo(() => createHoverGate((id) => onHoverRef.current?.(id)), [])
  useEffect(() => () => gate.dispose(), [gate])
  const interaction: Interaction = { selectedId, hoveredId, onSelect, onHover: gate.set }
  const trees = useMemo(() => clearAround(campus.trees, YARD, 10), [])
  // The clock time of the slot (midday without one) drives the sky; the weather is the observed day's, if any.
  const minutes = state ? Number(state.time.slice(0, 2)) * 60 + Number(state.time.slice(3, 5)) : 12 * 60
  const times = useMemo(() => sunTimes(date ?? new Date().toISOString().slice(0, 10)), [date])
  const slotWeather = classicSky ? null : weatherAt(weather, minutes)
  const look = skyLook(minutes, times, slotWeather)
  const live = skyAt(palette, state ? state.daylight : null, slotWeather?.cloud ?? 0, slotWeather?.rain ?? false)
  // The home hero keeps one constant daylight look (flat page-coloured background, no dusk tint); only the window glow follows the story.
  const sky = classicSky ? { ...skyAt(palette, null), night: live.night } : live
  const light = classicSky ? undefined : lightPosition(state ? minutes : 12 * 60, times.sunrise, times.sunset)
  const routes = useMemo(() => flowRoutes(state, descriptors), [state, descriptors])
  const active = useMemo(() => Object.fromEntries(SOURCES.map((src) => [src, (state?.siteSupply[src] ?? 0) > 0])) as
    Record<PowerSource, boolean>, [state])
  const focus = descriptors.find((d) => d.id === selectedId) ?? null
  const wrap = useRef<HTMLDivElement>(null)
  // Everything that moves on its own (flows, auto-rotate) stops when the tab is hidden, the canvas is off-screen
  // or motion is reduced; the frame loop then only draws on demand.
  const animating = useAnimating(wrap, reduced)
  const rotate = autoRotate && animating
  const q: Quality = quality
  const shadows = q === 'high'
  const initial = cameraPosition(framing.target, fitDistance(CORNERS, framing.target, AZIMUTH, ELEVATION, FOV, 1.6, FILL),
    AZIMUTH, ELEVATION)

  // A hovered mesh can unmount (theme or quality change) without a pointer-out; never leave the cursor stuck.
  useEffect(() => () => { document.body.style.cursor = '' }, [])

  return <div ref={wrap} className={className} style={{ position: 'relative', width: '100%', height: '100%' }}>
    {!classicSky && <SkyBackdrop look={look} paused={!animating} quality={q} />}
    <Canvas flat shadows={shadows ? 'soft' : false} dpr={q === 'low' ? 1 : [1, 1.5]}
      frameloop={rotate ? 'always' : 'demand'}
      gl={{ antialias: q === 'high', powerPreference: 'high-performance', alpha: !classicSky }}
      camera={{ fov: FOV, near: 2, far: 4000, position: initial }}
      onPointerMissed={() => onSelect?.(null)}
      // Classic: the original in-flow canvas on its own background. Otherwise it is layered over the painted sky.
      style={classicSky ? { background: sky.background } : { position: 'absolute', inset: 0, zIndex: 1 }}>
      {classicSky && <color attach="background" args={[sky.background]} />}
      <Sky palette={palette} sky={sky} shadows={shadows} radius={framing.radius} position={light} />
      <Ground data={campus} palette={palette} shadows={shadows} />
      <Buildings descriptors={descriptors} palette={palette} dark={look3d === 'dark'} states={states}
        interaction={interaction} night={sky.night} reduced={reduced} quality={q} />
      <Landmarks descriptors={descriptors} palette={palette} interaction={interaction} />
      <Trees trees={trees} palette={palette} quality={q} />
      <SourceYard palette={palette} active={active} />
      <EnergyFlows routes={routes} palette={palette} dark={look3d === 'dark'} animate={animating} quality={q} />
      <CameraRig framing={framing} background={classicSky ? sky.background : look.bottom} autoRotate={rotate} focus={focus} reduced={reduced} />
    </Canvas>
    {!classicSky && look.rain && <SkyBackdrop look={look} paused={!animating} quality={q} layer="front" />}
  </div>
}
