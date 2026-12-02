import { Component, lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { PlanResponse } from '../api/client'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { campusSlotState } from './campusState'
import { heroStory } from './heroStory'
import { detectQuality } from './perf'
import { useAnimating } from './useAnimating'
import './campus-hero.css'

const CampusCanvas = lazy(() => import('./scene/CampusCanvas'))

export interface CampusHeroProps {
  plan: PlanResponse | null
  theme: 'light' | 'dark'
  className?: string
}

const HONESTY = 'Illustrative model of the DIU campus · simulated energy data'
/** How long each story step stays on screen: about 12 s for the loop. */
const STEP_MS = 4000

function webglAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.WebGL2RenderingContext !== 'undefined'
}

function HeroImage() {
  return <img className="campus-hero-image" src="/campus-fallback.webp" width={1280} height={800} decoding="async"
    alt="Illustrative 3D model of the DIU campus seen from the south-east: main building, mosque, football field and round halls" />
}

class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

/**
 * Landing-page hero: the 3D campus, slowly rotating, with a short scripted outage story (grid only goes dark,
 * the GridPilot plan keeps it lit). No panel or timeline; the scene cannot be selected, only dragged.
 */
export default function CampusHero({ plan, theme, className }: CampusHeroProps) {
  const reduced = useReducedMotion()
  const [webgl] = useState(webglAvailable)
  const [quality] = useState(() => detectQuality())
  const wrap = useRef<HTMLDivElement>(null)
  const animating = useAnimating(wrap, reduced)
  const steps = useMemo(() => heroStory(plan), [plan])
  const [pos, setPos] = useState({ steps, i: 0, manual: false })
  const cur = pos.steps === steps ? pos : { steps, i: 0, manual: false }
  const last = steps.length - 1
  // Reduced motion (or a static image, which cannot change) shows the final (lit) step until the visitor asks to step through the story.
  const still = reduced || !webgl
  const index = still && !cur.manual ? last : Math.min(cur.i, last)
  const step = steps[index]

  useEffect(() => {
    if (still || !animating || steps.length < 2) return
    const id = window.setTimeout(() => setPos({ steps, i: (cur.i + 1) % steps.length, manual: false }), STEP_MS)
    return () => window.clearTimeout(id)
  }, [still, animating, steps, cur.i])

  const state = useMemo(
    () => (plan && step.slot !== null ? campusSlotState(plan, step.slot, step.mode) : null),
    [plan, step.slot, step.mode],
  )
  const go = (i: number) => setPos({ steps, i: Math.max(0, Math.min(last, i)), manual: true })
  const image = <HeroImage />

  return <div ref={wrap} className={`campus-hero${className ? ` ${className}` : ''}`} data-outage={step.outage || undefined}>
    <div className="campus-hero-stage">
      {webgl
        ? <SceneBoundary fallback={image}>
          <Suspense fallback={null}>
            <CampusCanvas state={state} theme={theme} autoRotate={!reduced} quality={quality} className="campus-hero-canvas" />
          </Suspense>
        </SceneBoundary>
        : image}
    </div>
    <div className="campus-hero-overlay">
      <p className={`campus-hero-caption${step.outage ? ' campus-hero-caption--outage' : ''}`} aria-hidden="true">{step.caption}</p>
      {reduced && webgl && steps.length > 1 && <div className="campus-hero-controls">
        {!cur.manual
          ? <button type="button" onClick={() => go(0)}>Show the outage story</button>
          : <>
            <button type="button" onClick={() => go(index - 1)} disabled={index === 0}>Previous step</button>
            <span aria-hidden="true">Step {index + 1} of {steps.length}</span>
            <button type="button" onClick={() => go(index + 1)} disabled={index === last}>Next step</button>
          </>}
      </div>}
      <p className="campus-hero-honesty">{HONESTY}</p>
    </div>
    <div className="campus-hero-sr" aria-live="polite" aria-atomic="true">{step.caption}</div>
  </div>
}
