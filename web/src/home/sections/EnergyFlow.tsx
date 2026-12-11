import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { Factory } from 'lucide-react'
import type { PowerSource } from '../../campus/campusState'
import { STATUS_ICON, STATUS_LABEL } from '../../campus/status'
import { useDocumentTheme } from '../../hooks/useDocumentTheme'
import { beamPaths } from './beamPaths'

const SOURCES: readonly PowerSource[] = ['solar', 'battery', 'grid', 'generator']
const CAPTION = 'Every 15 minutes, Gridpilot AI picks which of solar, battery, grid and generator powers the factory.'

/** Phones: the diagram runs top to bottom (must match the breakpoint in home.css). */
function useNarrow() {
  const media = useMemo(() => window.matchMedia?.('(max-width: 640px)'), [])
  const subscribe = useCallback((notify: () => void) => {
    media?.addEventListener('change', notify)
    return () => media?.removeEventListener('change', notify)
  }, [media])
  return useSyncExternalStore(subscribe, () => media?.matches ?? false, () => false)
}

/** The lines between two columns of the diagram, each with a light that travels along it. Decorative. */
function Beams({ tones, vertical }: { tones: readonly string[]; vertical: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 100, height: 100 })

  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    const read = () => {
      const { clientWidth: width, clientHeight: height } = element
      if (width && height) setSize({ width, height })
    }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)
    observer.observe(element)
    return () => observer.disconnect()
  }, [vertical])

  return <div ref={box} className="home-flow-beams" aria-hidden="true">
    <svg viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none">
      {beamPaths(tones.length, size.width, size.height, vertical).map((d, i) =>
        <g key={tones[i]} className={`home-flow--${tones[i]}`} style={{ '--turn': i } as CSSProperties}>
          <path className="home-flow-track" d={d} />
          <path className="home-flow-glow" d={d} pathLength={100} />
          <path className="home-flow-beam" d={d} pathLength={100} />
        </g>)}
    </svg>
  </div>
}

/**
 * The product in one picture: four sources, the planner that chooses between them, and the factory. An
 * illustration, not live data, so it carries no numbers. The lights are drawn in CSS (still under reduced
 * motion). The idea follows Magic UI's "Animated Beam".
 */
export default function EnergyFlow() {
  const vertical = useNarrow()
  const theme = useDocumentTheme()
  const caption = useId()

  return <figure className="home-flow home-reveal" aria-labelledby={caption}>
    <ul className="home-flow-sources" aria-label="Power sources">
      {SOURCES.map((source) => {
        const Icon = STATUS_ICON[source]
        return <li key={source} className={`home-flow--${source}`}>
          <Icon aria-hidden="true" />
          <span>{STATUS_LABEL[source]}</span>
        </li>
      })}
    </ul>
    <Beams tones={SOURCES} vertical={vertical} />
    <p className="home-flow-node home-flow-node--planner">
      <img src={theme === 'dark' ? '/logo-mark-light.png' : '/logo-mark.png'} alt="" width={34} height={34} />
      <strong>Gridpilot AI</strong>
      <span>picks every 15 minutes</span>
    </p>
    <Beams tones={['plan']} vertical={vertical} />
    <p className="home-flow-node">
      <Factory aria-hidden="true" />
      <strong>Factory</strong>
      <span>keeps working</span>
    </p>
    <figcaption id={caption} className="home-sr-only">{CAPTION}</figcaption>
  </figure>
}
