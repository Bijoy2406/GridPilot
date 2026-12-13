import { useCallback, useEffect, useRef, useState } from 'react'
import DotBackdrop from '../components/DotBackdrop'
import { useDocumentTheme } from '../hooks/useDocumentTheme'
import { useReducedMotion } from '../hooks/useReducedMotion'
import HomeNav from './HomeNav'
import BusinessSection from './sections/BusinessSection'
import CloseSection from './sections/CloseSection'
import HeroSection from './sections/HeroSection'
import ProblemSection from './sections/ProblemSection'
import ProofSection from './sections/ProofSection'
import SolutionSection from './sections/SolutionSection'
import { useHomeData } from './useHomeData'
import { usePresenterKeys } from './usePresenterKeys'
import './home.css'

/** Six full-screen "slides", in the order of the 3-minute pitch. */
const SECTIONS = [
  { id: 'home', label: 'Start' },
  { id: 'problem', label: 'The problem' },
  { id: 'solution', label: 'What Gridpilot AI does' },
  { id: 'proof', label: 'The proof' },
  { id: 'business', label: 'Business model' },
  { id: 'live', label: 'See it live' },
] as const

export default function HomePage() {
  const data = useHomeData()
  const theme = useDocumentTheme()
  const reduced = useReducedMotion()
  const [current, setCurrent] = useState(0)
  const root = useRef<HTMLElement>(null)
  const animate = !reduced && typeof IntersectionObserver !== 'undefined'
  // While a key or dot press is scrolling, the target stays current; the observer must not flicker through the sections in between.
  const navigating = useRef(false)
  const settle = useRef<number | undefined>(undefined)

  const sectionAt = (index: number) => root.current?.querySelectorAll<HTMLElement>(':scope > section')[index]

  const go = useCallback((index: number) => {
    setCurrent(index)
    navigating.current = true
    window.clearTimeout(settle.current)
    settle.current = window.setTimeout(() => { navigating.current = false }, reduced ? 100 : 900)
    const target = sectionAt(index)
    target?.setAttribute('data-seen', '')
    target?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
  }, [reduced])

  usePresenterKeys(SECTIONS.length, go, current)

  useEffect(() => { document.title = 'Gridpilot AI' }, [])

  // The section crossing the middle of the screen is the current one; a section once seen stays revealed (fade-in).
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined
    const sections = Array.from(root.current?.querySelectorAll<HTMLElement>(':scope > section') ?? [])
    const center = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const index = sections.indexOf(entry.target as HTMLElement)
        if (index >= 0 && !navigating.current) setCurrent(index)
      }
    }, { rootMargin: '-45% 0px -45% 0px' })
    const reveal = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        // Set directly on the element: React never renders this attribute, so it is not overwritten.
        if (entry.isIntersecting) entry.target.closest('section')?.setAttribute('data-seen', '')
      }
    }, { threshold: 0, rootMargin: '0px 0px -10% 0px' })
    sections.forEach((section) => {
      center.observe(section)
      reveal.observe(section.querySelector('h1, h2') ?? section)
    })
    return () => { center.disconnect(); reveal.disconnect(); window.clearTimeout(settle.current) }
  }, [])

  const next = useCallback(() => go(1), [go])
  const ids = (i: number) => ({ id: SECTIONS[i].id, headingId: `${SECTIONS[i].id}-title` })

  return <div className={`home${animate ? ' home--motion' : ''}`} data-slide={SECTIONS[current].id}>
    <DotBackdrop place="home" />
    <HomeNav />
    <nav className="home-dots" aria-label="Sections">
      <ol>
        {SECTIONS.map((section, i) => <li key={section.id}>
          <button type="button" aria-label={`Go to section: ${section.label}`} aria-current={current === i ? 'step' : undefined}
            onClick={() => go(i)}><span aria-hidden="true">{section.label}</span></button>
        </li>)}
      </ol>
    </nav>
    <main ref={root} className="home-main">
      <HeroSection {...ids(0)} plan={data.plan} theme={theme} onNext={next} />
      <ProblemSection {...ids(1)} data={data} />
      <SolutionSection {...ids(2)} />
      <ProofSection {...ids(3)} data={data} />
      <BusinessSection {...ids(4)} />
      <CloseSection {...ids(5)} />
    </main>
  </div>
}
