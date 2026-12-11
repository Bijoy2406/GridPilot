import { useMemo } from 'react'
import { Clock, Fuel, ZapOff } from 'lucide-react'
import { LiveValue } from './LiveValue'
import { peakWindow } from './peakWindow'
import type { SectionProps } from './types'
import Title from './Title'

export default function ProblemSection({ id, headingId, data }: SectionProps) {
  const peak = useMemo(() => peakWindow(data.plan), [data.plan])
  const { status, facts } = data
  return <section id={id} className="home-section home-problem" aria-labelledby={headingId}>
    <div className="home-inner">
      <header className="home-head">
        <p className="home-kicker">01 · The problem</p>
        <Title id={headingId} text="The problem: power cuts and peak prices" />
        <p className="home-sub">A factory in Dhaka loses power and money on many days — and today it is run by fixed rules.</p>
      </header>
      <ul className="home-cards home-cards--3">
        <li className="home-card home-reveal">
          <span className="home-icon"><ZapOff aria-hidden="true" /></span>
          <h3>Frequent load-shedding</h3>
          <p>The grid cuts out for hours and work stops.</p>
          <p className="home-card-fact"><span className="home-card-label">Demo day outage</span>
            <LiveValue status={status} value={facts?.outageWindow} className="home-card-value" /></p>
        </li>
        <li className="home-card home-reveal">
          <span className="home-icon home-icon--navy"><Clock aria-hidden="true" /></span>
          <h3>Expensive peak hours</h3>
          <p>Grid power costs the most in the evening, exactly when the factory still needs it.</p>
          <p className="home-card-fact"><span className="home-card-label">Peak-price hours</span>
            <LiveValue status={status} value={status === 'ready' ? peak : null} className="home-card-value" /></p>
        </li>
        <li className="home-card home-reveal">
          <span className="home-icon home-icon--orange"><Fuel aria-hidden="true" /></span>
          <h3>Diesel generators</h3>
          <p>Backup generators burn money and CO₂ every hour they run — often longer than needed.</p>
          <p className="home-card-fact"><span className="home-card-label">Run by</span>
            <span className="home-card-value home-card-value--text">fixed rules, not a plan</span></p>
        </li>
      </ul>
      <p className="home-source">Demo day · simulated Dhaka site data</p>
    </div>
  </section>
}
