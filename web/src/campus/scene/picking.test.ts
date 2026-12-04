import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHoverGate, pickHandlers } from './picking'

describe('hover gate', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('ignores the brief null between two meshes of the same building', () => {
    const emit = vi.fn()
    const gate = createHoverGate(emit, 60)
    gate.set('mosque')
    gate.set(null)
    gate.set('mosque')
    vi.advanceTimersByTime(200)
    expect(emit.mock.calls).toEqual([['mosque']])
  })

  it('clears hover after the pointer really leaves', () => {
    const emit = vi.fn()
    const gate = createHoverGate(emit, 60)
    gate.set('mosque')
    gate.set(null)
    vi.advanceTimersByTime(59)
    expect(emit.mock.calls).toEqual([['mosque']])
    vi.advanceTimersByTime(1)
    expect(emit.mock.calls).toEqual([['mosque'], [null]])
  })

  it('switches straight to another building and cancels pending work on dispose', () => {
    const emit = vi.fn()
    const gate = createHoverGate(emit, 60)
    gate.set('a')
    gate.set(null)
    gate.set('b')
    gate.set(null)
    gate.dispose()
    vi.advanceTimersByTime(200)
    expect(emit.mock.calls).toEqual([['a'], ['b']])
  })
})

describe('pick handlers cursor', () => {
  const over = { stopPropagation() {} } as never
  afterEach(() => { document.body.style.cursor = '' })

  it('shows a pointer cursor only when the building can be selected', () => {
    pickHandlers('mosque', { selectedId: null, hoveredId: null, onSelect: vi.fn() }).onPointerOver(over)
    expect(document.body.style.cursor).toBe('pointer')
    document.body.style.cursor = ''
    pickHandlers('mosque', { selectedId: null, hoveredId: null }).onPointerOver(over)
    expect(document.body.style.cursor).toBe('')
  })
})
