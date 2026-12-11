import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fakeLayout } from '../test/layout'
import { useSlidingIndicator } from './useSlidingIndicator'

function Bar({ selected, laidOut = true }: { selected: number; laidOut?: boolean }) {
  const ref = useSlidingIndicator()
  return <div ref={ref} data-testid="bar">
    {[0, 1].map((i) => <button key={i} type="button" aria-selected={selected === i}
      data-left={i * 100} data-top={4} data-width={laidOut ? 80 + i : undefined}>Tab {i}</button>)}
  </div>
}
const box = () => {
  const style = screen.getByTestId('bar').style
  return ['--ind-x', '--ind-y', '--ind-w', '--ind-h'].map((name) => style.getPropertyValue(name))
}

let restore: () => void
beforeEach(() => { restore = fakeLayout() })
afterEach(() => restore())

describe('useSlidingIndicator', () => {
  it('puts the indicator under the selected item', () => {
    render(<Bar selected={0} />)
    expect(screen.getByTestId('bar')).toHaveAttribute('data-indicator', 'on')
    expect(box()).toEqual(['0px', '4px', '80px', '40px'])
  })

  it('moves it when the selection changes', async () => {
    const view = render(<Bar selected={0} />)
    view.rerender(<Bar selected={1} />)
    await waitFor(() => expect(box()).toEqual(['100px', '4px', '81px', '40px']))
  })

  it('stays off while there is no layout, so the selected button keeps its own fill', () => {
    render(<Bar selected={0} laidOut={false} />)
    expect(screen.getByTestId('bar')).not.toHaveAttribute('data-indicator')
  })
})
