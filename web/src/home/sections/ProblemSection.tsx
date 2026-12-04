import { useMemo, type ReactNode } from 'react'
import { Clock, Fuel, ZapOff } from 'lucide-react'
import { LiveValue } from './LiveValue'
import { peakWindow } from './peakWindow'
import type { SectionProps } from './types'
import SpotlightCard from '../../fx/SpotlightCard'
import { useDocumentTheme } from '../../hooks/useDocumentTheme'
import Title from './Title'

/** A problem card lit by a soft pointer-following spotlight (React Bits SpotlightCard). */
function Card({ theme, children }: { theme: 'light' | 'dark'; children: ReactNode }) {
  return <li className="home-card-item home-reveal">
    <SpotlightCard className="home-card home-spot" theme={theme} spotlightColor="rgba(245, 166, 35, 0.22)" intensity={0.9} borderGlow={0.6}>
      {children}
    </SpotlightCard>
  </li>
}

export default function ProblemSection({ id, headingId, data }: SectionProps) {
  const peak = useMemo(() => peakWindow(data.plan), [data.plan])
  const { status, facts } = data
  const theme = useDocumentTheme()
  return <section id={id} className="home-section home-problem" aria-labelledby={headingId}>
    <div className="home-inner">
      <header className="home-head home-reveal">
        <p className="home-kicker">01 · The problem</p>
        <Title id={headingId} text="The problem: power cuts and peak prices" />
        <p className="home-sub">A factory in Dhaka loses power and money on many days — and today it is run by fixed rules.</p>
      </header>
      <ul className="home-cards home-cards--3">
        <Card theme={theme}>
          <span className="home-icon home-icon--orange"><ZapOff aria-hidden="true" /></span>
          <h3>Frequent load-shedding</h3>
          <p>The grid cuts out for hours and work stops.</p>
          <p className="home-card-fact"><span className="home-card-label">Demo day outage</span>
            <LiveValue status={status} value={facts?.outageWindow} className="home-card-value" /></p>
        </Card>
        <Card theme={theme}>
          <span className="home-icon home-icon--amber"><Clock aria-hidden="true" /></span>
          <h3>Expensive peak hours</h3>
          <p>Grid power costs the most in the evening, exactly when the factory still needs it.</p>
          <p className="home-card-fact"><span className="home-card-label">Peak-price hours</span>
            <LiveValue status={status} value={status === 'ready' ? peak : null} className="home-card-value" /></p>
        </Card>
        <Card theme={theme}>
          <span className="home-icon home-icon--navy"><Fuel aria-hidden="true" /></span>
          <h3>Diesel generators</h3>
          <p>Backup generators burn money and CO₂ every hour they run — often longer than needed.</p>
          <p className="home-card-fact"><span className="home-card-label">Run by</span>
            <span className="home-card-value home-card-value--text">fixed rules, not a plan</span></p>
        </Card>
      </ul>
    </div>
  </section>
}
