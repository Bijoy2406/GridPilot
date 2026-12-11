import { lazy, Suspense } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { ArrowDown, ArrowRight } from 'lucide-react'
import type { PlanResponse } from '../../api/client'
import StarBorder from '../../fx/StarBorder'
import DotBackdrop from '../../components/DotBackdrop'

const CampusHero = lazy(() => import('../../campus/CampusHero'))

interface Props { id: string; headingId: string; plan: PlanResponse | null; theme: 'light' | 'dark'; onNext: () => void }

function MaskedWord({ index, children }: { index: number; children: ReactNode }) {
  return <span className="home-mask">
    <span className="home-mask-word" style={{ '--i': index } as CSSProperties}>{children}</span>
  </span>
}

export default function HeroSection({ id, headingId, plan, theme, onNext }: Props) {
  return <section id={id} className="home-section home-hero" aria-labelledby={headingId}>
    <div className="home-hero-scene">
      <Suspense fallback={<img className="home-hero-poster" src="/campus-fallback.webp" alt="" />}>
        <CampusHero plan={plan} theme={theme} className="home-hero-campus" />
      </Suspense>
    </div>
    <DotBackdrop place="hero" />
    <div className="home-hero-copy">
      <p className="home-eyebrow">AI energy planner for factories, hospitals and campuses</p>
      <h1 id={headingId} className="home-hero-title" aria-label="Keep the lights on. Cut the energy bill.">
        <span className="home-hero-line">
          <MaskedWord index={0}>Keep</MaskedWord>{' '}
          <MaskedWord index={1}>the</MaskedWord>{' '}
          <MaskedWord index={2}><span className="home-hero-accent">lights</span></MaskedWord>
          <span className="home-hero-accent home-hero-accent-space">{' '}</span>
          <MaskedWord index={3}><span className="home-hero-accent">on</span>.</MaskedWord>
        </span>{' '}
        <span className="home-hero-line">
          <MaskedWord index={4}>Cut</MaskedWord>{' '}
          <MaskedWord index={5}>the</MaskedWord>{' '}
          <MaskedWord index={6}>energy</MaskedWord>{' '}
          <MaskedWord index={7}>bill.</MaskedWord>
        </span>
      </h1>
      <p className="home-hero-lede">
        Gridpilot AI plans solar, battery, grid and generator for tomorrow — so outages don't stop work and every taka is spent wisely.
      </p>
      <div className="home-actions">
        <StarBorder as="a" href="/dashboard" className="home-button home-button--primary home-star"
          backgroundColor="var(--c-amber)" textColor="var(--c-navy)" radius={26} thickness={1.5} glow={0} clickPulse={false} hover="lap">
          Open the live dashboard <ArrowRight aria-hidden="true" size={18} />
        </StarBorder>
        <button type="button" className="home-button home-button--ghost" onClick={onNext}>
          Next <ArrowDown aria-hidden="true" size={18} />
        </button>
      </div>
    </div>
  </section>
}
