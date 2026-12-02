import { useEffect, useMemo, useRef, type ComponentRef } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { campus } from '../campusData'
import type { BuildingState, CampusSlotState } from '../campusState'
import Buildings from './Buildings'
import { buildingDescriptors, cameraPosition, campusBounds, frameDistance, type Quality } from './geometry'
import Ground from './Ground'
import Landmarks from './Landmarks'
import { scenePalette, type ScenePalette } from './palette'
import type { Interaction } from './picking'
import Trees from './Trees'

export interface CampusCanvasProps {
  state?: CampusSlotState | null
  selectedId?: string | null
  hoveredId?: string | null
  onSelect?: (id: string | null) => void
  onHover?: (id: string | null) => void
  theme: 'light' | 'dark'
  autoRotate?: boolean
  quality?: 'high' | 'low'
  className?: string
}

const FOV = 32
const AZIMUTH = 45 // from south towards east: the camera stands south-east of the campus
const ELEVATION = 40
// The bounding circle is conservative for a flat campus seen at 40 deg, so frame a little tighter on wide
// screens; on portrait screens the plinth's diagonal spans the width, so use more of the circle.
function fitFor(aspect: number): number {
  return Math.min(1.22, Math.max(0.97, 0.97 + (1.1 - aspect) * 0.4))
}

interface Framing { target: [number, number, number]; radius: number }

/** Frames the campus for the current aspect until the user takes over the camera. */
function CameraRig({ framing, palette, autoRotate }: { framing: Framing; palette: ScenePalette; autoRotate: boolean }) {
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const invalidate = useThree((s) => s.invalidate)
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height))
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const touched = useRef(false)
  const distance = frameDistance(framing.radius * fitFor(aspect), FOV, aspect)

  useEffect(() => {
    scene.fog = new THREE.Fog(palette.background, distance * 0.95, distance * 2.6)
    invalidate()
  }, [scene, palette, distance, invalidate])

  useEffect(() => {
    if (touched.current) return
    camera.position.set(...cameraPosition(framing.target, distance, AZIMUTH, ELEVATION))
    camera.lookAt(...framing.target)
    controls.current?.target.set(...framing.target)
    controls.current?.update()
    invalidate()
  }, [camera, framing, distance, invalidate])

  return <OrbitControls ref={controls} makeDefault target={framing.target} enableDamping dampingFactor={0.08}
    minDistance={70} maxDistance={Math.max(900, distance * 1.6)} minPolarAngle={0.12} maxPolarAngle={1.36}
    autoRotate={autoRotate} autoRotateSpeed={0.35} onStart={() => { touched.current = true }} />
}

function Lights({ palette, shadows, radius }: { palette: ScenePalette; shadows: boolean; radius: number }) {
  const s = radius * 1.45
  return <>
    <hemisphereLight args={[palette.hemiSky, palette.hemiGround, palette.hemiIntensity]} />
    {/* Sun from the south-south-west, so south faces are lit and shadows fall north-east, visible from the camera. */}
    <directionalLight position={[-110, 300, 160]} intensity={palette.sunIntensity} color={palette.sun}
      castShadow={shadows} shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.6}
      shadow-camera-left={-s} shadow-camera-right={s} shadow-camera-top={s} shadow-camera-bottom={-s}
      shadow-camera-near={20} shadow-camera-far={900} />
  </>
}

/** The static 3D campus: ground, buildings, landmarks and trees with an orbit camera. */
export default function CampusCanvas({
  state = null, selectedId = null, hoveredId = null, onSelect, onHover, theme,
  autoRotate = false, quality = 'high', className,
}: CampusCanvasProps) {
  const palette = useMemo(() => scenePalette(theme), [theme])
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
  const interaction: Interaction = { selectedId, hoveredId, onSelect, onHover }
  const q: Quality = quality
  const shadows = q === 'high'
  const initial = cameraPosition(framing.target, frameDistance(framing.radius * fitFor(1.6), FOV, 1.6), AZIMUTH, ELEVATION)

  // A hovered mesh can unmount (theme or quality change) without a pointer-out; never leave the cursor stuck.
  useEffect(() => () => { document.body.style.cursor = '' }, [])

  return <div className={className} style={{ position: 'relative', width: '100%', height: '100%' }}>
    <Canvas flat shadows={shadows ? 'soft' : false} dpr={q === 'low' ? 1 : [1, 1.5]}
      frameloop={autoRotate ? 'always' : 'demand'}
      gl={{ antialias: q === 'high', powerPreference: 'high-performance' }}
      camera={{ fov: FOV, near: 2, far: 4000, position: initial }}
      onPointerMissed={() => onSelect?.(null)}
      style={{ background: palette.background }}>
      <color attach="background" args={[palette.background]} />
      <Lights palette={palette} shadows={shadows} radius={framing.radius} />
      <Ground data={campus} palette={palette} shadows={shadows} />
      <Buildings descriptors={descriptors} palette={palette} dark={theme === 'dark'} states={states}
        interaction={interaction} />
      <Landmarks descriptors={descriptors} palette={palette} interaction={interaction} />
      <Trees trees={campus.trees} palette={palette} quality={q} />
      <CameraRig framing={framing} palette={palette} autoRotate={autoRotate} />
    </Canvas>
  </div>
}
