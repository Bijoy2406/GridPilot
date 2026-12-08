import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { beamPaths } from './beamPaths'
import SolutionSection from './SolutionSection'

const NAME = 'Every 15 minutes, Gridpilot AI picks which of solar, battery, grid and generator powers the factory.'

describe('energy-flow diagram on the solution slide', () => {
  const diagram = () => {
    render(<SolutionSection id="solution" headingId="solution-title" />)
    return screen.getByRole('figure', { name: NAME })
  }

  it('says in words what it draws, and names the four sources, the planner and the factory', () => {
    const figure = diagram()
    const sources = within(figure).getByRole('list', { name: 'Power sources' })
    expect(within(sources).getAllByRole('listitem').map((item) => item.textContent))
      .toEqual(['Solar', 'Battery', 'Grid', 'Generator'])
    expect(within(figure).getByText('Gridpilot AI')).toBeInTheDocument()
    expect(within(figure).getByText('Factory')).toBeInTheDocument()
  })

  it('draws a line from each source into the planner and one on to the factory', () => {
    expect(diagram().querySelectorAll('.home-flow-beam')).toHaveLength(5)
  })
})

describe('beamPaths', () => {
  it('runs left to right from evenly spaced rows into the middle of the right edge', () => {
    const paths = beamPaths(4, 300, 200, false)
    expect(paths).toHaveLength(4)
    expect(paths[0]).toBe('M 0 25 C 150 25 150 100 300 100')
    expect(paths[3]).toBe('M 0 175 C 150 175 150 100 300 100')
  })

  it('runs top to bottom from evenly spaced columns on narrow screens', () => {
    expect(beamPaths(4, 400, 40, true)[3]).toBe('M 350 0 C 350 20 200 20 200 40')
  })

  it('is a straight line when there is a single source', () => {
    expect(beamPaths(1, 100, 80, false)).toEqual(['M 0 40 C 50 40 50 40 100 40'])
  })
})
