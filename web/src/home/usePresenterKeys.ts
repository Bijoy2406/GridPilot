import { useEffect, useRef } from 'react'

function isEditable(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  return Boolean(target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) || target.isContentEditable
}

const ACTIVATABLE = 'button, a[href], [role="button"], summary, input, select, textarea, [contenteditable]'

/** Space and Enter activate a focused control; they must not also move the slide. */
function isActivatable(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest(ACTIVATABLE))
}

/** Presenter keys: next / previous / first / last slide. Never hijacks typing or modified shortcuts. */
export function usePresenterKeys(count: number, onGo: (index: number) => void, current: number): void {
  const latest = useRef({ count, onGo, current })
  latest.current = { count, onGo, current }
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented || isEditable(event.target)) return
      if ((event.key === ' ' || event.key === 'Enter') && isActivatable(event.target)) return
      const { count: total, onGo: go, current: index } = latest.current
      let target: number
      switch (event.key) {
        case 'ArrowRight': case 'ArrowDown': case 'PageDown': case ' ': target = index + 1; break
        case 'ArrowLeft': case 'ArrowUp': case 'PageUp': target = index - 1; break
        case 'Home': target = 0; break
        case 'End': target = total - 1; break
        default: return
      }
      event.preventDefault()
      if (total > 0 && target >= 0 && target < total && target !== index) go(target)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
