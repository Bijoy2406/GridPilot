import { fireEvent, render, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { usePresenterKeys } from './usePresenterKeys'

it('moves next and previous within bounds', () => {
  const go = vi.fn()
  const { rerender } = renderHook(({ current }) => usePresenterKeys(5, go, current), { initialProps: { current: 2 } })
  for (const key of ['ArrowRight', 'ArrowDown', 'PageDown', ' ']) { fireEvent.keyDown(window, { key }); expect(go).toHaveBeenLastCalledWith(3) }
  for (const key of ['ArrowLeft', 'ArrowUp', 'PageUp']) { fireEvent.keyDown(window, { key }); expect(go).toHaveBeenLastCalledWith(1) }
  fireEvent.keyDown(window, { key: 'Home' }); expect(go).toHaveBeenLastCalledWith(0)
  fireEvent.keyDown(window, { key: 'End' }); expect(go).toHaveBeenLastCalledWith(4)
  go.mockClear()
  rerender({ current: 4 })
  fireEvent.keyDown(window, { key: 'ArrowRight' })
  rerender({ current: 0 })
  fireEvent.keyDown(window, { key: 'ArrowLeft' })
  expect(go).not.toHaveBeenCalled()
})

it('ignores keys from editable elements', () => {
  const go = vi.fn()
  renderHook(() => usePresenterKeys(5, go, 1))
  const { container } = render(<div><input aria-label="i" /><textarea aria-label="t" /><select aria-label="s"><option>a</option></select><div contentEditable suppressContentEditableWarning aria-label="c" /></div>)
  for (const el of container.querySelectorAll('input,textarea,select,[contenteditable]')) fireEvent.keyDown(el, { key: 'ArrowRight' })
  expect(go).not.toHaveBeenCalled()
})

it('ignores modified keys and prevents default scrolling on handled keys', () => {
  const go = vi.fn()
  renderHook(() => usePresenterKeys(5, go, 1))
  fireEvent.keyDown(window, { key: 'ArrowRight', ctrlKey: true })
  fireEvent.keyDown(window, { key: 'ArrowRight', altKey: true })
  expect(go).not.toHaveBeenCalled()
  expect(fireEvent.keyDown(window, { key: ' ' })).toBe(false)
})
