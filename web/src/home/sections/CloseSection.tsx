import { lazy, Suspense } from 'react'
import { ArrowRight, MessageCircleQuestion } from 'lucide-react'
import StarBorder from '../../fx/StarBorder'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import Title from './Title'

// Flowing threads of light behind the call to action (React Bits Threads); its own chunk, never with reduced motion.
const Threads = lazy(() => import('../../fx/Threads'))

const HONESTY = 'Simulated factory data · historical replay · illustrative model of the DIU campus'

export default function CloseSection({ id, headingId }: { id: string; headingId: string }) {
  const reduced = useReducedMotion()
  return <section id={id} className="home-section home-close" aria-labelledby={headingId}>
    {!reduced && <div className="home-close-fx" aria-hidden="true">
      <Suspense fallback={null}>
        <Threads color="#F5A623" accentColor="#5B8DEF" amplitude={1.1} distance={0.25} lineCount={24} opacity={0.6} enableMouseInteraction />
      </Suspense>
    </div>}
    <div className="home-inner home-close-inner home-reveal">
      <p className="home-kicker">05 · Try it</p>
      <Title id={headingId} text="See it live" className="home-title home-close-title" />
      <p className="home-sub">Open the dashboard, move the cost and CO₂ slider, and ask the AI why it made each choice.</p>
      <div className="home-actions home-actions--center">
        <StarBorder as="a" href="/dashboard" className="home-button home-button--primary home-star"
          backgroundColor="var(--c-amber)" textColor="var(--c-navy)" color="#FFFFFF" radius={26} thickness={1.5} stars={1} hover="lap">
          Open the live dashboard <ArrowRight aria-hidden="true" size={18} />
        </StarBorder>
        <a className="home-button home-button--ghost" href="/dashboard#ask">
          <MessageCircleQuestion aria-hidden="true" size={18} /> Ask the AI why
        </a>
      </div>
      <p className="home-honesty">{HONESTY}</p>
      <p className="home-credit">Built for the International AI Builders Congress 2026, hosted by Daffodil International University</p>
    </div>
  </section>
}
