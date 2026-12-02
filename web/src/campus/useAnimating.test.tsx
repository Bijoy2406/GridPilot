import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useRef } from 'react'
import { useAnimating } from './useAnimating'

type IoCallback = (entries: { isIntersecting: boolean }[]) => void
let callback: IoCallback | null = null
const disconnect = vi.fn()

function Probe({ reduced = false }: { reduced?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const animating = useAnimating(ref, reduced)
  return <div ref={ref} data-testid="probe">{animating ? 'running' : 'paused'}</div>
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
}

afterEach(() => {
  callback = null
  disconnect.mockClear()
  setHidden(false)
  vi.unstubAllGlobals()
})

describe('useAnimating', () => {
  it('runs without IntersectionObserver (treated as on screen)', () => {
    render(<Probe />)
    expect(screen.getByTestId('probe')).toHaveTextContent('running')
  })

  it('pauses when the tab is hidden and resumes when it is visible again', () => {
    render(<Probe />)
    act(() => setHidden(true))
    expect(screen.getByTestId('probe')).toHaveTextContent('paused')
    act(() => setHidden(false))
    expect(screen.getByTestId('probe')).toHaveTextContent('running')
  })

  it('pauses while the canvas is off-screen and disconnects on unmount', () => {
    vi.stubGlobal('IntersectionObserver', class {
      constructor(cb: IoCallback) { callback = cb }
      observe() {}
      disconnect = disconnect
    })
    const { unmount } = render(<Probe />)
    act(() => callback?.([{ isIntersecting: false }]))
    expect(screen.getByTestId('probe')).toHaveTextContent('paused')
    act(() => callback?.([{ isIntersecting: true }]))
    expect(screen.getByTestId('probe')).toHaveTextContent('running')
    unmount()
    expect(disconnect).toHaveBeenCalled()
  })

  it('never runs under reduced motion', () => {
    render(<Probe reduced />)
    expect(screen.getByTestId('probe')).toHaveTextContent('paused')
  })
})
