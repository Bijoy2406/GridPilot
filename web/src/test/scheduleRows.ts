import type { ScheduleRow } from '../chart/scheduleData'

const label = (hour: number) => `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`

/** A 24-hour day in 15-minute rows like the planner's; `patch` edits each row (hour = 0..23.75). */
export function scheduleDay(patch: (row: ScheduleRow, hour: number) => void = () => {}): ScheduleRow[] {
  return Array.from({ length: 96 }, (_, i) => {
    const hour = i / 4
    const row: ScheduleRow = { time: label(hour), solar: 0, batteryDischarge: 0, grid: 100, generator: 0, demand: 100, soc: 900, tariff: 10, outage: false }
    patch(row, hour)
    return row
  })
}

/** The grid is out 18:00-20:00; the battery carries it, the generator joins at 19:00. */
export const outageDay = scheduleDay((row, hour) => {
  if (hour >= 18 && hour < 20) { row.outage = true; row.grid = 0; row.batteryDischarge = 300; row.soc = 900 - (hour - 18 + 0.25) * 400 } // end-of-slot charge: 800 at 18:00 down to 100 at 19:45
  if (hour >= 19 && hour < 20) row.generator = 120
})
