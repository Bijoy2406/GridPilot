import type { ApiResult, DayInfo } from '../api/client'
import { SelectSkeleton } from './Skeleton'

/** The planning day: one choice that every view follows. Lives in the sidebar, so it is always in reach. */
export default function DaySelector({ days, selectedDate, onChange }: { days: ApiResult<DayInfo[]> | null; selectedDate: string; onChange: (date: string) => void }) {
  const selected = days?.ok ? days.data.find((day) => day.date === selectedDate) : undefined
  return <section className="day-selector" aria-label="Day selection">
    {!days && <div className="day-field"><p role="status" className="skeleton-status">Loading days…</p><SelectSkeleton /></div>}
    {days && !days.ok && days.error.kind !== 'aborted' && <p className="warning" role="alert">{days.error.message}</p>}
    {days?.ok && (days.data.length > 0 ? (
      <div className="day-field">
        <label htmlFor="planning-day">Planning day</label>
        <select id="planning-day" value={selectedDate} title={selected && `${selected.date} — ${selected.label}`}
          onChange={(event) => onChange(event.target.value)}>
          {days.data.map((day) => <option key={day.date} value={day.date}>{day.date} — {day.label}</option>)}
        </select>
        <p className="muted">{selected ? selected.label : 'Pick a day to see the planner\'s cost and carbon.'}</p>
      </div>
    ) : <p>No planning days available.</p>)}
  </section>
}
