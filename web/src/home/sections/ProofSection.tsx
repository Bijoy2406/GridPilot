import type { ComparisonFact } from '../homeFacts'
import AnimatedValue from '../../components/AnimatedValue'
import { formatBdt, formatHours, formatKg } from '../../formatting'
import { LiveValue } from './LiveValue'
import type { SectionProps } from './types'
import Title from './Title'

/** Friendly names for the backend's baseline rules; the dashboard name stays available as a tooltip. */
const FRIENDLY: Record<string, string> = {
  'solar-first / charge-on-arrival rule': "Today's fixed rules (solar first)",
  'simple time-of-use rule': 'A simple cheap-hours timer',
}
const friendly = (name: string) => FRIENDLY[name] ?? name.charAt(0).toUpperCase() + name.slice(1)

function Change({ fact, kind }: { fact: ComparisonFact | undefined; kind: 'cost' | 'co2' }) {
  if (!fact) return <span className="home-unavailable">—</span>
  // Lower cost or CO2 is the good direction; anything else is shown neutrally, never as a win.
  const tone = fact.direction === 'lower' ? 'good' : 'neutral'
  return <span className={`home-change home-change--${tone}`} data-kind={kind}>
    {fact.direction === 'same' ? 'about the same' : `${fact.percent} ${fact.direction}`}
  </span>
}

export default function ProofSection({ id, headingId, data }: SectionProps) {
  const { status, facts } = data
  // The same plan totals homeFacts formats; counting up ends on exactly the dashboard's formatted value.
  const totals = facts ? data.plan?.plan.totals ?? null : null
  const powered = facts?.buildingsPoweredInOutage ?? null
  const dayCost = facts?.dayDeltas.cost
  const dayCo2 = facts?.dayDeltas.co2
  const year = facts?.backtestYear
  const period = facts?.backtestPeriod
  const rows = facts?.yearCostVsBaseline.map((cost) => ({
    baseline: cost.baseline, cost, co2: facts.yearCo2VsBaseline.find((c) => c.baseline === cost.baseline),
  })) ?? []
  return <section id={id} className="home-section home-proof" aria-labelledby={headingId}>
    <div className="home-inner">
      <header className="home-head">
        <p className="home-kicker">03 · Proof</p>
        <Title id={headingId} text="The proof" />
        <p className="home-sub">
          The same numbers the live dashboard shows{facts?.outageWindow ? <> — demo day, grid down <strong>{facts.outageWindow}</strong></> : null}.
        </p>
      </header>

      <div className="home-proof-grid">
        <div className="home-day home-reveal">
          <h3 className="home-card-label">Buildings powered during the outage</h3>
          <div className="home-outage-compare">
            <div className="home-outage-side home-outage-side--with">
              <span className="home-outage-tag">With Gridpilot AI</span>
              <LiveValue status={status} value={powered ? `${powered.plan} of ${powered.total}` : null} className="home-big" />
            </div>
            <div className="home-outage-side home-outage-side--without">
              <span className="home-outage-tag">If the site relied on the grid alone</span>
              <LiveValue status={status} value={powered ? `${powered.gridOnly} of ${powered.total}` : null} className="home-big" />
            </div>
          </div>
          {powered && <p className="home-proof-note">Gridpilot AI's plan covers the outage with battery and generator.</p>}
          <h3 className="home-card-label home-day-title">{facts?.dayLabel ?? 'Demo day'}</h3>
          <dl className="home-stats">
            <div>
              <dt>Energy cost for the day</dt>
              <dd><LiveValue status={status} value={totals ? <AnimatedValue value={totals.cost_bdt} format={formatBdt} /> : facts?.dayCostBdt} className="home-stat" /> {facts && <span className="home-unit">BDT</span>}</dd>
              {dayCost && <dd className="home-day-delta"><span className={`home-change home-change--${dayCost.tone}`}>{dayCost.text}</span></dd>}
            </div>
            <div>
              <dt>CO₂ for the day</dt>
              <dd><LiveValue status={status} value={totals ? <AnimatedValue value={totals.co2_kg} format={formatKg} /> : facts?.dayCo2Kg} className="home-stat" /> {facts && <span className="home-unit">kg</span>}</dd>
              {dayCo2 && <dd className="home-day-delta"><span className={`home-change home-change--${dayCo2.tone}`}>{dayCo2.text}</span></dd>}
            </div>
            <div>
              <dt>Generator running</dt>
              <dd><LiveValue status={status} value={totals ? <AnimatedValue value={totals.generator_hours} format={formatHours} /> : facts?.generatorHours} className="home-stat" /> {facts && <span className="home-unit">hours</span>}</dd>
            </div>
          </dl>
          {(dayCost || dayCo2) && <p className="home-proof-note">Compared with the solar-first rule on this day (settled).</p>}
          <p className="home-source">Demo day · simulated Dhaka site data</p>
        </div>

        <div className="home-year home-reveal">
          <h3 className="home-card-label">{period === `every day of ${year}` ? `Across all of ${year}` : period ? `Across ${period}` : 'Historical replay'}</h3>
          {status === 'ready' && rows.length > 0
            ? <table className="home-year-table">
              <thead><tr><th scope="col"><span className="home-sr-only">Rule</span></th><th scope="col">Energy cost</th><th scope="col">CO₂</th></tr></thead>
              <tbody>
                {rows.map((row) => <tr key={row.baseline}>
                  <th scope="row" title={`Called “${row.baseline}” in the dashboard`}>{friendly(row.baseline)}</th>
                  <td data-label="Energy cost"><Change fact={row.cost} kind="cost" /></td>
                  <td data-label="CO₂"><Change fact={row.co2} kind="co2" /></td>
                </tr>)}
              </tbody>
            </table>
            : <LiveValue status={status} value={null} />}
          {status === 'ready' && rows.length > 0 && <p className="home-year-note">Lower is better for both. Every result is shown with its real direction.</p>}
          <p className="home-source">Historical replay{facts?.backtestYear ? ` of ${facts.backtestYear}` : ''} on simulated factory data</p>
        </div>
      </div>
    </div>
  </section>
}
