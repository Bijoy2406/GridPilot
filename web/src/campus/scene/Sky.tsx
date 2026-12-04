import type { Sky as SkyLevels } from './sky'
import type { ScenePalette } from './palette'

export interface SkyProps { palette: ScenePalette; sky: SkyLevels; shadows: boolean; radius: number }

/** Hemisphere fill and a directional sun whose strength and colour follow the slot's daylight. */
export default function Sky({ palette, sky, shadows, radius }: SkyProps) {
  const s = radius * 1.45
  return <>
    <hemisphereLight args={[palette.hemiSky, palette.hemiGround, sky.hemiIntensity]} />
    {/* Sun from the south-south-west, so south faces are lit and shadows fall north-east, visible from the camera. */}
    <directionalLight position={[-110, 300, 160]} intensity={sky.sunIntensity} color={sky.sun}
      castShadow={shadows} shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.6}
      shadow-camera-left={-s} shadow-camera-right={s} shadow-camera-top={s} shadow-camera-bottom={-s}
      shadow-camera-near={20} shadow-camera-far={900} />
  </>
}
