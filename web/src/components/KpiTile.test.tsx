import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import KpiTile from './KpiTile'

const tile = (props: Partial<React.ComponentProps<typeof KpiTile>> = {}) =>
  render(<dl><KpiTile label="Cost · BDT" value="152,703" {...props} /></dl>).container.querySelector('.kpi-tile') as HTMLElement

describe('KpiTile', () => {
  it('is one focusable group: the label with its unit, then the value', () => {
    const el = tile()
    expect(el).toHaveAttribute('tabindex', '0')
    expect(el.querySelector('dt')).toHaveTextContent('Cost · BDT')
    expect(el.querySelector('dd')).toHaveTextContent('152,703')
  })

  it('says in words whether a change is an improvement, so colour is never the only cue', () => {
    tile({ delta: { text: '9.5 % lower', versus: 'vs solar-first rule', tone: 'good', direction: 'down' } })
    expect(screen.getByText('Improvement:', { exact: false })).toHaveClass('sr-only')
    expect(screen.getByText('9.5 % lower')).toBeInTheDocument()
    expect(screen.getByText('vs solar-first rule')).toBeInTheDocument()
  })

  it('marks a worse result as worse', () => {
    tile({ delta: { text: '3.0 % higher', versus: 'vs rule', tone: 'bad', direction: 'up' } })
    expect(screen.getByText('Worse:', { exact: false })).toBeInTheDocument()
  })

  it('draws a decorative trend line only when given a series, and flags the featured tile', () => {
    const plain = tile()
    expect(plain.querySelector('svg')).toBeNull()
    expect(plain).not.toHaveClass('kpi-tile--featured')
    const rich = tile({ trend: [0, 0, 50, 50, 0], featured: true, note: 'Generator output over the day' })
    expect(rich.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(rich).toHaveClass('kpi-tile--featured')
    expect(rich).toHaveTextContent('Generator output over the day')
  })
})
