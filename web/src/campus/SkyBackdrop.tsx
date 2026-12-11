import type { CSSProperties } from 'react'
import RainCanvas from './RainCanvas'
import type { SkyLook } from './skyLook'
import './sky-backdrop.css'

export interface SkyBackdropProps {
  look: SkyLook
  /** Pause every animation (tab hidden, off screen, or reduced motion). */
  paused: boolean
  quality: 'high' | 'low'
  /** 'front' draws only the rain, over the campus, so it falls in front of the buildings too. */
  layer?: 'back' | 'front'
}

// Fixed shapes so the sky looks the same on every render (no random positions).
const CLOUDS = [
  { x: -6, y: 6, w: 46, d: 0 }, { x: 34, y: 16, w: 40, d: -40 }, { x: 68, y: 4, w: 44, d: -80 },
  { x: 12, y: 26, w: 36, d: -20 }, { x: 54, y: 30, w: 42, d: -60 },
]
const BIRDS = [
  { y: 18, s: 1, d: 0, t: 26 }, { y: 22, s: 0.8, d: -4, t: 30 }, { y: 15, s: 0.9, d: -9, t: 28 },
  { y: 27, s: 0.7, d: -15, t: 34 }, { y: 20, s: 0.75, d: -21, t: 32 },
]

function Cloud({ color }: { color: string }) {
  return <svg viewBox="0 0 200 70" preserveAspectRatio="none" aria-hidden="true">
    <g fill={color}>
      <ellipse cx="60" cy="44" rx="52" ry="22" /><ellipse cx="108" cy="32" rx="46" ry="28" />
      <ellipse cx="150" cy="46" rx="44" ry="20" /><ellipse cx="96" cy="52" rx="80" ry="16" />
    </g>
  </svg>
}

/**
 * The painted sky behind the 3D campus (the camera looks down, so it never sees the real horizon): gradient,
 * sun or moon, stars, drifting clouds, birds and rain, from `skyLook`. Decorative: hidden from screen readers.
 */
export default function SkyBackdrop({ look, paused, quality, layer = 'back' }: SkyBackdropProps) {
  const low = quality === 'low'
  if (layer === 'front') {
    return <div className={`sky-backdrop sky-front${paused ? ' is-paused' : ''}`} aria-hidden="true">
      <RainCanvas layer="front" paused={paused} low={low} />
    </div>
  }
  const clouds = CLOUDS.slice(0, look.cloud > 0.6 ? 5 : look.cloud > 0.25 ? 4 : look.cloud > 0.05 ? 2 : 0)
  const birds = BIRDS.slice(0, low ? Math.min(2, look.birds) : look.birds)
  const style = { '--sky-top': look.top, '--sky-bottom': look.bottom } as CSSProperties
  return <div className={`sky-backdrop${paused ? ' is-paused' : ''}`} style={style} aria-hidden="true"
    data-phase={look.phase} data-rain={look.rain || undefined}>
    <div className="sky-stars" style={{ opacity: look.stars }} />
    {look.moon.visible && <div className="sky-moon" style={{ left: `${look.moon.x}%`, top: `${look.moon.y}%`, opacity: look.moon.opacity }} />}
    {look.sun.visible && <div className="sky-sun" style={{
      left: `${look.sun.x}%`, top: `${look.sun.y}%`, opacity: look.sun.opacity,
      '--sun': look.sun.color, '--sun-size': look.sun.size,
    } as CSSProperties} />}
    {/* An overcast sky is one soft grey veil plus a few darker cloud banks. */}
    {look.cloud > 0.5 && <div className="sky-veil" style={{ opacity: (look.cloud - 0.5) * 1.6, background: look.cloudColor }} />}
    {clouds.map((c, i) => <div key={i} className="sky-cloud" style={{
      left: `${c.x}%`, top: `${c.y}%`, width: `${c.w}%`, animationDelay: `${c.d}s`,
      opacity: 0.35 + 0.6 * look.cloud,
    }}><Cloud color={look.cloudColor} /></div>)}
    {birds.map((b, i) => <div key={i} className="sky-bird" style={{
      top: `${b.y}%`, animationDelay: `${b.d}s`, animationDuration: `${b.t}s`, '--bird-scale': b.s,
    } as CSSProperties}>
      <svg viewBox="0 0 24 10" aria-hidden="true"><path d="M1 7 Q6 1 12 7 Q18 1 23 7" /></svg>
    </div>)}
    {look.rain && <RainCanvas layer="back" paused={paused} low={low} />}
  </div>
}
