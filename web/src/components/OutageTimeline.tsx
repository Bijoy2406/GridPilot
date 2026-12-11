import type { ScheduleRow } from '../chart/scheduleData'
import { outageEvents } from '../chart/outageStory'

/** The outage as a short, real story from the plan's schedule: who takes over, when, and when the grid is back. */
export default function OutageTimeline({ rows }: { rows: readonly ScheduleRow[] }) {
  const events = outageEvents(rows)
  return <section className="outage-card" aria-label="Outage timeline">
    <h3>Outage timeline</h3>
    {events.length === 0
      ? <p className="muted">The grid stays up all day on this plan.</p>
      : <ol className="outage-steps">
        {events.map((event) => <li key={`${event.time}-${event.title}`} className={`outage-step outage-step--${event.source}${event.hollow ? ' outage-step--hollow' : ''}`}>
          <time>{event.time}</time>
          <span className="outage-what"><strong>{event.title}</strong>{event.detail && <span>{event.detail}</span>}</span>
        </li>)}
      </ol>}
    <p className="muted outage-source">From the plan's own schedule. Synthetic outage.</p>
  </section>
}
