import { describe, expect, it } from 'vitest'
import { outageEvents, outageSummary } from './outageStory'
import { outageDay, scheduleDay as day } from '../test/scheduleRows'

describe('outageSummary', () => {
  it('names the window and the sources that carried it', () => {
    expect(outageSummary(outageDay)).toEqual({ window: '18:00–20:00', sources: ['battery', 'generator'] })
  })
  it('has no window and no sources on a day without an outage', () => {
    expect(outageSummary(day())).toEqual({ window: null, sources: [] })
  })
  it('joins several outages with a comma', () => {
    const rows = day((row, hour) => { if (hour === 3 || hour === 9) { row.outage = true; row.grid = 0; row.batteryDischarge = 50 } })
    expect(outageSummary(rows)).toEqual({ window: '03:00–03:15, 09:00–09:15', sources: ['battery'] })
  })
})

describe('outageEvents', () => {
  it('tells the outage in order: grid out, battery takes over, generator, lowest charge, grid back', () => {
    expect(outageEvents(outageDay).map((e) => [e.time, e.title])).toEqual([
      ['18:00', 'Grid outage starts'],
      ['18:00', 'Battery takes over'],
      ['19:00', 'Generator starts'],
      ['19:45', 'Battery at its lowest'],
      ['20:00', 'Grid returns'],
    ])
  })

  it('reports real figures, not estimates', () => {
    const events = outageEvents(outageDay)
    expect(events.find((e) => e.title === 'Battery takes over')?.detail).toBe('300 kW, from 900 kWh')
    expect(events.find((e) => e.title === 'Generator starts')?.detail).toBe('120 kW')
    expect(events.find((e) => e.title === 'Battery at its lowest')?.detail).toBe('100 kWh')
  })

  it('says the outage runs to midnight instead of inventing a return', () => {
    const rows = day((row, hour) => { if (hour >= 23) { row.outage = true; row.grid = 0; row.batteryDischarge = 80 } })
    const events = outageEvents(rows)
    expect(events.at(-1)).toMatchObject({ time: '24:00', title: 'Outage lasts to midnight', source: 'grid', hollow: true })
    expect(events.some((e) => e.title === 'Grid returns')).toBe(false)
  })

  it('is empty on a day without an outage', () => {
    expect(outageEvents(day())).toEqual([])
  })
})
