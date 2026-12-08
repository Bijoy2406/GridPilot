import { lazy, Suspense, useEffect, useState } from 'react'
import { ArrowDown, ArrowRight } from 'lucide-react'
import type { PlanResponse } from '../../api/client'
import MaskedHeading from '../../fx/MaskedHeading'
import StarBorder from '../../fx/StarBorder'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { useSplashDone } from '../../hooks/useSplashDone'
import DotBackdrop from '../../components/DotBackdrop'

const CampusHero = lazy(() => import('../../campus/CampusHero'))

interface Props { id: string; headingId: string; plan: PlanResponse | null; theme: 'light' | 'dark'; onNext: () => void }

/** The picture that shows through the headline letters: solar amber, battery teal and grid blue with grid lines. */
const MASK_SRC = { light: '/hero-mask-light.svg', dark: '/hero-mask-dark.svg' } as const

/**
 * One headline line with the energy picture showing through its letters (React Bits MaskedHeading), rising in word by
 * word. Before it plays, the same component holds the line's exact space invisibly, so nothing jumps; the key change
 * remounts it to replay the reveal in view.
 */
function Line({ text, theme, play }: { text: string; theme: 'light' | 'dark'; play: boolean }) {
  return <MaskedHeading key={play ? 'play' : 'wait'} tag="span" text={text} src={MASK_SRC[theme]} align="left"
    reveal="rise" trigger="mount" duration={1} stagger={0.1} textScale={0.1} weight={700} tracking={-0.04} lineHeight={1.04}
    fillScale={1.3} drift={24} parallax={18} className={`home-mask-line${play ? '' : ' home-mask-wait'}`} />
}

export default function HeroSection({ id, headingId, plan, theme, onNext }: Props) {
  const reduced = useReducedMotion()
  // The intro splash covers the page on first load; the headline waits for it, so the reveal happens in view.
  const ready = useSplashDone() || reduced
  // The second line rises in shortly after the first.
  const [second, setSecond] = useState(reduced)
  useEffect(() => {
    if (!ready || second) return undefined
    const timer = window.setTimeout(() => setSecond(true), 550)
    return () => window.clearTimeout(timer)
  }, [ready, second])
  return <section id={id} className={`home-section home-hero${ready ? ' home-hero--play' : ''}`} aria-labelledby={headingId}>
    <div className="home-hero-scene">
      <Suspense fallback={<img className="home-hero-poster" src="/campus-fallback.webp" alt="" />}>
        <CampusHero plan={plan} theme={theme} className="home-hero-campus" />
      </Suspense>
    </div>
    <DotBackdrop place="hero" />
    <div className="home-hero-copy home-reveal">
      <p className="home-eyebrow">AI energy planner for factories</p>
      <h1 id={headingId} className="home-hero-title">
        <span className="home-hero-line"><Line text="Keep the lights on." theme={theme} play={ready} /></span>{' '}
        <span className="home-hero-line"><Line text="Cut the energy bill." theme={theme} play={second} /></span>
      </h1>
      <p className="home-hero-lede">
        Gridpilot AI plans solar, battery and generator for tomorrow — so outages don't stop work and every taka is spent wisely.
      </p>
      <div className="home-actions">
        <StarBorder as="a" href="/dashboard" className="home-button home-button--primary home-star"
          backgroundColor="var(--c-amber)" textColor="var(--c-navy)" color="#FFFFFF" radius={26} thickness={1.5} stars={1} hover="lap">
          Open the live dashboard <ArrowRight aria-hidden="true" size={18} />
        </StarBorder>
        <button type="button" className="home-button home-button--ghost" onClick={onNext}>
          Next <ArrowDown aria-hidden="true" size={18} />
        </button>
      </div>
    </div>
  </section>
}
