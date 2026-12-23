import type { Sky as SkyLevels } from './sky'
import type { ScenePalette } from './palette'

export interface SkyProps {
  palette: ScenePalette; sky: SkyLevels; shadows: boolean; radius: number
  /** Where the light comes from; defaults to the old fixed south-south-west sun. */
  position?: [number, number, number]
}

export default function SkyLight({ palette, sky, shadows, radius, position = [-110, 300, 160] }: SkyProps) {
  const s = radius * 1.45
  return <>
    <hemisphereLight args={[palette.hemiSky, palette.hemiGround, sky.hemiIntensity]} />
    <directionalLight position={position} intensity={sky.sunIntensity} color={sky.sun}
      castShadow={shadows} shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.6}
      shadow-camera-left={-s} shadow-camera-right={s} shadow-camera-top={s} shadow-camera-bottom={-s}
      shadow-camera-near={20} shadow-camera-far={900} />
  </>
}
