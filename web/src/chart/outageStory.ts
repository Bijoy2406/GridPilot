import { outageBlocks, type ScheduleRow } from './scheduleData'

export interface OutageEvent {
  time: string
  title: string
  detail?: string
  source: 'grid' | 'battery' | 'generator'
  hollow?: boolean
}
export interface OutageSummary {
  /** "18:00–20:00", several windows joined by commas, or null when the grid stays up all day. */
  window: string | null
  /** The sources that actually supplied power while the grid was out. */
  sources: ('solar' | 'battery' | 'generator')[]
}

const minutes = (time: string) => { const [h, m] = time.split(':').map(Number); return h * 60 + m }
const round = (value: number) => Math.round(value)

/** Row index range [first, end) of one outage block (its end is exclusive; 24:00 means the end of the day). */
function span(rows: readonly ScheduleRow[], [from, to]: [string, string]): [number, number] {
  const end = to === '24:00' ? rows.length : rows.findIndex((row) => row.time === to)
  return [rows.findIndex((row) => row.time === from), end < 0 ? rows.length : end]
}

export function outageSummary(rows: readonly ScheduleRow[]): OutageSummary {
  const blocks = outageBlocks(rows)
  const during = blocks.flatMap((block) => { const [a, b] = span(rows, block); return rows.slice(a, b) })
  const sources = (['solar', 'battery', 'generator'] as const).filter((source) =>
    during.some((row) => (source === 'battery' ? row.batteryDischarge : row[source]) > 0))
  return { window: blocks.length ? blocks.map(([from, to]) => `${from}–${to}`).join(', ') : null, sources }
}

/**
 * The outage as a short story, from the plan's own rows: when the grid goes, which source takes over and how much
 * it supplies, when the battery is lowest, and when the grid returns. Nothing is estimated.
 */
export function outageEvents(rows: readonly ScheduleRow[]): OutageEvent[] {
  const events: OutageEvent[] = []
  for (const block of outageBlocks(rows)) {
    const [from, to] = block
    const [start, end] = span(rows, block)
    const inside = rows.slice(start, end)
    events.push({ time: from, title: 'Grid outage starts', source: 'grid', hollow: true })

    const battery = inside.findIndex((row) => row.batteryDischarge > 0)
    if (battery >= 0) {
      const at = start + battery
      events.push({
        time: rows[at].time, title: 'Battery takes over', source: 'battery',
        detail: `${round(rows[at].batteryDischarge)} kW${at > 0 ? `, from ${round(rows[at - 1].soc)} kWh` : ''}`,
      })
    }
    const generator = inside.find((row) => row.generator > 0)
    if (generator) events.push({ time: generator.time, title: 'Generator starts', source: 'generator', detail: `${round(generator.generator)} kW` })
    if (battery >= 0) {
      const lowest = inside.reduce((low, row) => (row.soc < low.soc ? row : low), inside[0])
      events.push({ time: lowest.time, title: 'Battery at its lowest', source: 'battery', detail: `${round(lowest.soc)} kWh` })
    }
    events.push(to === '24:00'
      ? { time: to, title: 'Outage lasts to midnight', source: 'grid', hollow: true }
      : { time: to, title: 'Grid returns', source: 'grid' })
  }
  return events.sort((a, b) => minutes(a.time) - minutes(b.time))
}
