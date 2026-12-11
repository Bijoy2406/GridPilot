import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { outageDay, scheduleDay } from '../test/scheduleRows'
import OutageTimeline from './OutageTimeline'

describe('OutageTimeline', () => {
  it('lists each step with its time and real figure', () => {
    render(<OutageTimeline rows={outageDay} />)
    const steps = within(screen.getByRole('region', { name: 'Outage timeline' })).getAllByRole('listitem')
    expect(steps.map((step) => step.textContent)).toEqual([
      '18:00Grid outage starts',
      '18:00Battery takes over300 kW, from 900 kWh',
      '19:00Generator starts120 kW',
      '19:45Battery at its lowest100 kWh',
      '20:00Grid returns',
    ])
    expect(steps[0]).toHaveClass('outage-step--grid', 'outage-step--hollow')
    expect(steps[1]).toHaveClass('outage-step--battery')
    expect(steps[2]).toHaveClass('outage-step--generator')
    expect(steps[3]).toHaveClass('outage-step--battery')
    expect(steps[4]).toHaveClass('outage-step--grid')
    expect(steps[4]).not.toHaveClass('outage-step--hollow')
  })

  it('says so when the grid stays up, instead of leaving an empty card', () => {
    render(<OutageTimeline rows={scheduleDay()} />)
    expect(screen.getByText('The grid stays up all day on this plan.')).toBeInTheDocument()
    expect(screen.queryByRole('listitem')).toBeNull()
  })

  it('reminds that the outage is synthetic', () => {
    render(<OutageTimeline rows={outageDay} />)
    expect(screen.getByText(/synthetic/i)).toBeInTheDocument()
  })
})
