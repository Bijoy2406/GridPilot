import type { PlanResponse } from '../../api/client'
import { buildScheduleRows, outageBlocks, peakSlots } from '../../chart/scheduleData'

/** The plan's highest-tariff windows, found the same way the dashboard's schedule chart shades them. */
export function peakWindow(plan: PlanResponse | null): string | null {
  if (!plan) return null
  const rows = buildScheduleRows(plan)
  const peak = new Set(peakSlots(rows).map((row) => row.time))
  const blocks = outageBlocks(rows.map((row) => ({ ...row, outage: peak.has(row.time) })))
  return blocks.length ? blocks.map(([from, to]) => `${from}–${to}`).join(', ') : null
}
