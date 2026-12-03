import { useMemo } from 'react'
import { Clock, Fuel, ZapOff } from 'lucide-react'
import type { PlanResponse } from '../../api/client'
import { buildScheduleRows, outageBlocks, peakSlots } from '../../chart/scheduleData'
import { LiveValue } from './LiveValue'
import type { SectionProps } from './LiveValue'

/** The plan's highest-tariff windows, found the same way the dashboard's schedule chart shades them. */
function peakWindow(plan: PlanResponse | null): string | null {
  if (!plan) return null
  const rows = buildScheduleRows(plan)
  const peak = new Set(peakSlots(rows).map((row) => row.time))
  const blocks = outageBlocks(rows.map((row) => ({ ...row, outage: peak.has(row.time) })))
  return blocks.length ? blocks.map(([from, to]) => `${from}–${to}`).join(', ') : null
}

export default function ProblemSection({ id, headingId, data }: SectionProps) {
  const peak = useMemo(() => peakWindow(data.plan), [data.plan])
  const { status, facts } = data
  return <section id={id} className="home-section home-problem" aria-labelledby={headingId}>
    <div className="home-inner">
      <header className="home-head home-reveal">
        <p className="home-kicker">01 · The problem</p>
        <h2 id={headingId} className="home-title">The problem: power cuts and peak prices</h2>
        <p className="home-sub">A factory in Dhaka loses power and money every day — and today it is run by fixed rules.</p>
      </header>
      <ul className="home-cards home-cards--3">
        <li className="home-card home-reveal">
          <span className="home-icon home-icon--orange"><ZapOff aria-hidden="true" /></span>
          <h3>Daily load-shedding</h3>
          <p>The grid cuts out for hours and work stops.</p>
          <p className="home-card-fact"><span className="home-card-label">Demo day outage</span>
            <LiveValue status={status} value={facts?.outageWindow} className="home-card-value" /></p>
        </li>
        <li className="home-card home-reveal">
          <span className="home-icon home-icon--amber"><Clock aria-hidden="true" /></span>
          <h3>Expensive peak hours</h3>
          <p>Grid power costs the most in the evening, exactly when the factory still needs it.</p>
          <p className="home-card-fact"><span className="home-card-label">Demo day peak price</span>
            <LiveValue status={status} value={status === 'ready' ? peak : null} className="home-card-value" /></p>
        </li>
        <li className="home-card home-reveal">
          <span className="home-icon home-icon--navy"><Fuel aria-hidden="true" /></span>
          <h3>Diesel generators</h3>
          <p>Backup generators burn money and CO₂ every hour they run — often longer than needed.</p>
          <p className="home-card-fact"><span className="home-card-label">Run by</span>
            <span className="home-card-value home-card-value--text">fixed rules, not a plan</span></p>
        </li>
      </ul>
    </div>
  </section>
}
