import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { PowerSource } from '../campusState'
import { flowInterval, nextFrameDelay } from '../perf'
import { BATTERY_POINT, GENERATOR_POINT, GRID_POINT, arcPoints, type FlowRoute, type Vec3 } from './flows'
import type { Quality } from './geometry'
import type { ScenePalette } from './palette'

// Animated light trails along raised arcs from each source to the buildings it powers. One line batch per
// source and one instanced mesh for every moving light, so the cost stays a handful of draw calls.

// 'low' quality: shorter arcs, one light per route with one spark behind it, a rougher sphere, ~30 fps updates.
interface Detail { segments: number; heads: number; trail: number[]; sphere: [number, number] }
const DETAIL: Record<Quality, Detail> = {
  high: { segments: 32, heads: 3, trail: [1, 0.62, 0.38], sphere: [10, 8] }, // head and two trailing sparks (scale)
  low: { segments: 20, heads: 2, trail: [1, 0.55], sphere: [6, 4] },
}
const TRAIL_GAP = 0.025
const SPEED = 0.32 // route lengths per second
const SOURCES: PowerSource[] = ['grid', 'solar', 'battery', 'generator']

interface Track { source: PowerSource; points: Vec3[]; phase: number }

function pointAt(points: Vec3[], t: number, out: THREE.Vector3) {
  const f = ((t % 1) + 1) % 1 * (points.length - 1)
  const i = Math.floor(f)
  const k = f - i
  const a = points[i]
  const b = points[Math.min(points.length - 1, i + 1)]
  return out.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k)
}

function hash01(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return ((h >>> 0) % 1000) / 1000
}

export interface EnergyFlowsProps {
  routes: FlowRoute[]; palette: ScenePalette; dark: boolean
  /** False when the tab is hidden, the canvas is off-screen or motion is reduced: the lights stand still. */
  animate: boolean
  quality?: Quality
}

/** Half a display frame: a timer that fires this early lets the next vsync land on the target interval. */
const VSYNC_SLACK_MS = 8

export default function EnergyFlows({ routes, palette, dark, animate, quality = 'high' }: EnergyFlowsProps) {
  const invalidate = useThree((s) => s.invalidate)
  const { segments, heads: HEADS, trail: TRAIL, sphere } = DETAIL[quality]
  const interval = flowInterval(quality)
  const tracks = useMemo<Track[]>(() => routes.map((r) => ({
    source: r.source, points: arcPoints(r.from, r.to, segments), phase: hash01(r.id),
  })), [routes, segments])

  const lines = useMemo(() => SOURCES.map((source) => {
    const positions: number[] = []
    for (const t of tracks) {
      if (t.source !== source) continue
      for (let i = 0; i < t.points.length - 1; i++) positions.push(...t.points[i], ...t.points[i + 1])
    }
    if (positions.length === 0) return null
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    return { source, geometry }
  }).filter((l): l is { source: PowerSource; geometry: THREE.BufferGeometry } => l !== null), [tracks])
  useEffect(() => () => lines.forEach((l) => l.geometry.dispose()), [lines])

  const mesh = useRef<THREE.InstancedMesh>(null)
  const count = tracks.length * HEADS * TRAIL.length
  const place = useMemo(() => {
    const m = new THREE.Matrix4()
    const p = new THREE.Vector3()
    const q = new THREE.Quaternion()
    const s = new THREE.Vector3()
    return (time: number) => {
      const im = mesh.current
      if (!im) return
      let n = 0
      for (const track of tracks) {
        for (let h = 0; h < HEADS; h++) {
          const head = track.phase + h / HEADS + time * SPEED
          TRAIL.forEach((scale, k) => {
            pointAt(track.points, head - k * TRAIL_GAP, p)
            s.setScalar(scale)
            m.compose(p, q, s)
            im.setMatrixAt(n++, m)
          })
        }
      }
      im.instanceMatrix.needsUpdate = true
    }
  }, [tracks, HEADS, TRAIL])

  useLayoutEffect(() => {
    const im = mesh.current
    if (!im) return
    const c = new THREE.Color()
    let n = 0
    for (const track of tracks) {
      c.set(palette.source[track.source])
      for (let i = 0; i < HEADS * TRAIL.length; i++) im.setColorAt(n++, c)
    }
    if (im.instanceColor) im.instanceColor.needsUpdate = true
    place(0)
    im.computeBoundingSphere()
    invalidate()
  }, [tracks, palette, place, invalidate, HEADS, TRAIL])

  // Frames are requested on demand: each rendered frame moves the lights and asks for the next one, after a
  // short pause on 'low' so the scene redraws at ~30 fps. Nothing is requested while paused.
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (animate) invalidate() // restart the loop after a pause
    return () => window.clearTimeout(timer.current)
  }, [animate, invalidate])
  useFrame((state) => {
    if (!animate || count === 0) return
    place(state.clock.elapsedTime)
    const start = performance.now()
    window.clearTimeout(timer.current)
    if (interval === 0) invalidate()
    else {
      const wait = Math.max(0, nextFrameDelay(performance.now(), start, interval) - VSYNC_SLACK_MS)
      timer.current = window.setTimeout(invalidate, wait)
    }
  })

  if (tracks.length === 0) return null
  return <group name="energy-flows">
    {lines.map((l) => <lineSegments key={l.source} geometry={l.geometry} raycast={() => null}>
      <lineBasicMaterial color={palette.source[l.source]} transparent opacity={dark ? 0.55 : 0.7} depthWrite={false}
        toneMapped={false} />
    </lineSegments>)}
    <instancedMesh key={count} ref={mesh} args={[undefined, undefined, count]} raycast={() => null}
      frustumCulled={false}>
      <sphereGeometry args={[1.25, sphere[0], sphere[1]]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  </group>
}

export interface SourceYardProps { palette: ScenePalette; active: Record<PowerSource, boolean> }

/** The grid connection (pole + transformer) and the battery / generator yard where the flows start. */
export function SourceYard({ palette, active }: SourceYardProps) {
  const glow = (source: PowerSource) => (active[source] ? palette.source[source] : '#000000')
  const [gx, , gz] = GRID_POINT
  const [bx, , bz] = BATTERY_POINT
  const [ex, , ez] = GENERATOR_POINT
  return <group name="source-yard">
    {/* Grid: a transformer on a pad and a utility pole carrying the line in. */}
    <mesh position={[gx, 0.2, gz]} receiveShadow raycast={() => null}>
      <boxGeometry args={[11, 0.4, 9]} />
      <meshStandardMaterial color={palette.plaza} roughness={0.95} />
    </mesh>
    <mesh position={[gx + 2, 1.9, gz]} castShadow raycast={() => null}>
      <boxGeometry args={[4.5, 3.4, 3.4]} />
      <meshStandardMaterial color={palette.roofDetail} emissive={glow('grid')} emissiveIntensity={0.55} roughness={0.7} />
    </mesh>
    <mesh position={[gx - 2.5, 4.6, gz]} castShadow raycast={() => null}>
      <cylinderGeometry args={[0.35, 0.45, 9.2, 10]} />
      <meshStandardMaterial color={palette.trunk} roughness={0.9} />
    </mesh>
    <mesh position={[gx - 2.5, 8.8, gz]} castShadow raycast={() => null}>
      <boxGeometry args={[0.4, 0.4, 5]} />
      <meshStandardMaterial color={palette.trunk} roughness={0.9} />
    </mesh>
    {/* Yard: a paved pad with the battery container and the diesel generator. */}
    <mesh position={[(bx + ex) / 2, 0.2, bz]} receiveShadow raycast={() => null}>
      <boxGeometry args={[26, 0.4, 11]} />
      <meshStandardMaterial color={palette.plaza} roughness={0.95} />
    </mesh>
    <mesh position={[bx, 1.9, bz]} castShadow raycast={() => null}>
      <boxGeometry args={[9, 3.4, 4.4]} />
      <meshStandardMaterial color={palette.wall} emissive={glow('battery')} emissiveIntensity={0.6} roughness={0.6} />
    </mesh>
    <mesh position={[bx, 3.75, bz]} raycast={() => null}>
      <boxGeometry args={[9.1, 0.3, 4.5]} />
      <meshStandardMaterial color={palette.source.battery} roughness={0.6} />
    </mesh>
    <mesh position={[ex, 1.7, ez]} castShadow raycast={() => null}>
      <boxGeometry args={[6.5, 3, 4]} />
      <meshStandardMaterial color={palette.roofDetail} emissive={glow('generator')} emissiveIntensity={0.6} roughness={0.7} />
    </mesh>
    <mesh position={[ex + 2, 4.2, ez]} castShadow raycast={() => null}>
      <cylinderGeometry args={[0.3, 0.3, 2.2, 8]} />
      <meshStandardMaterial color={palette.source.generator} roughness={0.6} />
    </mesh>
  </group>
}
