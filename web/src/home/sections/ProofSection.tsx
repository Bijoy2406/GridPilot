import type { ComparisonFact } from '../homeFacts'
import AnimatedValue from '../../components/AnimatedValue'
import BorderGlow from '../../fx/BorderGlow'
import { formatBdt, formatHours, formatKg } from '../../formatting'
import { useDocumentTheme } from '../../hooks/useDocumentTheme'
import { useReducedMotion } from '../../hooks/useReducedMotion'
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
  const theme = useDocumentTheme()
  const reduced = useReducedMotion()
  // The same plan totals homeFacts formats; counting up ends on exactly the dashboard's formatted value.
  const totals = facts ? data.plan?.plan.totals ?? null : null
  const powered = facts?.buildingsPoweredInOutage ?? null
  const rows = facts?.yearCostVsBaseline.map((cost) => ({
    baseline: cost.baseline, cost, co2: facts.yearCo2VsBaseline.find((c) => c.baseline === cost.baseline),
  })) ?? []
  return <section id={id} className="home-section home-proof" aria-labelledby={headingId}>
    <div className="home-inner">
      <header className="home-head home-reveal">
        <p className="home-kicker">03 · Proof</p>
        <Title id={headingId} text="The proof" />
        <p className="home-sub">
          The same numbers the live dashboard shows{facts?.outageWindow ? <> — demo day, grid down <strong>{facts.outageWindow}</strong></> : null}.
        </p>
      </header>

      <div className="home-proof-grid">
        <div className="home-outage-wrap home-reveal">
        <BorderGlow className="home-outage-glow" backgroundColor={theme === 'dark' ? '#0E1B2E' : '#FFFFFF'} borderRadius={20}
          glowColor="38 92 62" colors={['#F5A623', '#14A38B', '#5B8DEF']} glowIntensity={0.9} fillOpacity={0.3} animated={!reduced}>
        <div className="home-outage">
          <p className="home-card-label">Buildings powered during the outage</p>
          <div className="home-outage-compare">
            <div className="home-outage-side home-outage-side--with">
              <span className="home-outage-tag">With Gridpilot AI</span>
              <LiveValue status={status} value={powered ? `${powered.plan} of ${powered.total}` : null} className="home-big home-big--good" />
            </div>
            <div className="home-outage-side home-outage-side--without">
              <span className="home-outage-tag">Without (grid only)</span>
              <LiveValue status={status} value={powered ? `${powered.gridOnly} of ${powered.total}` : null} className="home-big home-big--dark" />
            </div>
          </div>
        </div>
        </BorderGlow>
        </div>

        <dl className="home-stats home-reveal">
          <div><dt>Energy cost for the day</dt><dd><LiveValue status={status} value={totals ? <AnimatedValue value={totals.cost_bdt} format={formatBdt} /> : facts?.dayCostBdt} className="home-stat" /> {facts && <span className="home-unit">BDT</span>}</dd></div>
          <div><dt>CO₂ for the day</dt><dd><LiveValue status={status} value={totals ? <AnimatedValue value={totals.co2_kg} format={formatKg} /> : facts?.dayCo2Kg} className="home-stat" /> {facts && <span className="home-unit">kg</span>}</dd></div>
          <div><dt>Generator running</dt><dd><LiveValue status={status} value={totals ? <AnimatedValue value={totals.generator_hours} format={formatHours} /> : facts?.generatorHours} className="home-stat" /> {facts && <span className="home-unit">hours</span>}</dd></div>
        </dl>

        <div className="home-year home-reveal">
          <div>
            <p className="home-card-label">A whole year replayed: Gridpilot AI compared with</p>
            {facts?.backtestPeriod && <p className="home-year-period">Covers {facts.backtestPeriod}</p>}
          </div>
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
